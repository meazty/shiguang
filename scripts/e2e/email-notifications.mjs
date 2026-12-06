import { decodeBody, decodeSubject, startSmtpSink } from "./smtp-sink.mjs";
import {
  makeChecker,
  installOwner,
  login,
  req,
  startServer,
  tempDb,
  sleep,
} from "./harness.mjs";

const checker = makeChecker();
const db = tempDb();
const server = await startServer({ dbPath: db.dbPath, port: 3299 });
const sink = await startSmtpSink();
const { base } = server;
try {
  const install = await installOwner(base, {
    username: "mailowner",
    password: "Mail-owner-123",
    displayName: "邮件管理员",
  });
  checker.check("安装管理员", install.status === 200, `status=${install.status}`);
  const auth = await login(base, "mailowner", "Mail-owner-123");
  checker.check("管理员登录", auth.ok, `status=${auth.status}`);
  const headers = { cookie: auth.pair, "content-type": "application/json" };

  const workspaces = await req(base, "/api/workspaces", {
    headers: { cookie: auth.pair },
  });
  const workspaceId = workspaces.json()?.activeId;

  const memberName = "emailmember";
  const member = await req(base, "/api/accounts", {
    method: "POST",
    headers,
    body: JSON.stringify({
      username: memberName,
      password: "Mail-member-123",
      displayName: "邮件成员",
    }),
  });
  const addMember = await req(base, `/api/workspaces/${workspaceId}/members`, {
    method: "POST",
    headers,
    body: JSON.stringify({ username: memberName, role: "editor" }),
  });
  checker.check(
    "预置成员并加入工作空间",
    member.status === 201 && addMember.status === 201,
    `account=${member.status} member=${addMember.status}`,
  );
  const memberAuth = await login(base, memberName, "Mail-member-123");
  checker.check("成员登录", memberAuth.ok, `status=${memberAuth.status}`);
  const memberHeaders = {
    cookie: memberAuth.pair,
    "content-type": "application/json",
  };

  const initialSmtp = await req(base, "/api/settings/smtp", {
    headers: { cookie: auth.pair },
  });
  checker.check(
    "默认未配置 SMTP",
    initialSmtp.status === 200 && initialSmtp.json()?.smtp?.configured === false,
    `status=${initialSmtp.status}`,
  );
  const memberSmtpRead = await req(base, "/api/settings/smtp", {
    headers: { cookie: memberAuth.pair },
  });
  const memberSmtpWrite = await req(base, "/api/settings/smtp", {
    method: "PUT",
    headers: memberHeaders,
    body: JSON.stringify({ host: "127.0.0.1", port: sink.port, from: "x@y.z" }),
  });
  checker.check(
    "成员不能读写 SMTP 配置",
    memberSmtpRead.status === 403 && memberSmtpWrite.status === 403,
    `read=${memberSmtpRead.status} write=${memberSmtpWrite.status}`,
  );

  const ownerEmail = await req(base, "/api/account/notifications", {
    method: "PUT",
    headers,
    body: JSON.stringify({ email: "owner@example.com" }),
  });
  checker.check(
    "管理员填写接收邮箱",
    ownerEmail.status === 200 &&
      ownerEmail.json()?.email === "owner@example.com" &&
      ownerEmail.json()?.emailNotifications === true,
    `status=${ownerEmail.status}`,
  );
  const memberEmail = await req(base, "/api/account/notifications", {
    method: "PUT",
    headers: memberHeaders,
    body: JSON.stringify({ email: "member@example.com" }),
  });
  const badEmail = await req(base, "/api/account/notifications", {
    method: "PUT",
    headers: memberHeaders,
    body: JSON.stringify({ email: "not-an-email" }),
  });
  checker.check(
    "成员邮箱保存并拒绝非法地址",
    memberEmail.status === 200 && badEmail.status === 400,
    `ok=${memberEmail.status} bad=${badEmail.status}`,
  );

  const configured = await req(base, "/api/settings/smtp", {
    method: "PUT",
    headers,
    body: JSON.stringify({
      host: "127.0.0.1",
      port: sink.port,
      secure: false,
      user: "",
      password: "",
      from: "notify@example.com",
    }),
  });
  const configuredBody = configured.json()?.smtp ?? {};
  checker.check(
    "保存 SMTP 配置且不回显密码",
    configured.status === 200 &&
      configuredBody.configured === true &&
      !("password" in configuredBody),
    `status=${configured.status} keys=${Object.keys(configuredBody).join(",")}`,
  );

  const testMail = await req(base, "/api/settings/smtp/test", {
    method: "POST",
    headers: { cookie: auth.pair },
  });
  const gotTest = await sink.waitForCount(1);
  const testMessage = sink.messages[0];
  checker.check(
    "测试邮件送达管理员邮箱",
    testMail.status === 200 &&
      gotTest &&
      testMessage?.rcptTo?.some((rcpt) => rcpt.includes("owner@example.com")) &&
      decodeSubject(testMessage.raw).includes("邮件服务测试"),
    `status=${testMail.status} count=${sink.messages.length} subject=${decodeSubject(testMessage?.raw ?? "")}`,
  );

  const page = await req(base, "/api/pages", {
    method: "POST",
    headers,
    body: JSON.stringify({ title: "Email Page" }),
  });
  const pageId = page.json()?.page?.id;
  const mention = await req(base, `/api/pages/${pageId}/comments`, {
    method: "POST",
    headers,
    body: JSON.stringify({ body: `@${memberName} hello email page` }),
  });
  const gotMention = await sink.waitForCount(2);
  const mentionMessage = sink.messages[1];
  checker.check(
    "提及成员发送 mention 邮件",
    mention.status === 201 &&
      gotMention &&
      mentionMessage?.rcptTo?.some((rcpt) => rcpt.includes("member@example.com")) &&
      decodeSubject(mentionMessage.raw).includes("提到你") &&
      decodeSubject(mentionMessage.raw).includes("Email Page") &&
      decodeBody(mentionMessage.raw).includes("hello email page"),
    `status=${mention.status} count=${sink.messages.length} subject=${decodeSubject(mentionMessage?.raw ?? "")}`,
  );

  const reply = await req(base, `/api/pages/${pageId}/comments`, {
    method: "POST",
    headers: memberHeaders,
    body: JSON.stringify({ body: "reply from member" }),
  });
  const gotReply = await sink.waitForCount(3);
  const replyMessage = sink.messages[2];
  checker.check(
    "成员回复发送 reply 邮件给管理员",
    reply.status === 201 &&
      gotReply &&
      replyMessage?.rcptTo?.some((rcpt) => rcpt.includes("owner@example.com")) &&
      decodeSubject(replyMessage.raw).includes("新回复") &&
      decodeBody(replyMessage.raw).includes("reply from member"),
    `status=${reply.status} count=${sink.messages.length} subject=${decodeSubject(replyMessage?.raw ?? "")}`,
  );

  const quietDefault = await req(base, "/api/account/notifications", {
    headers: { cookie: memberAuth.pair },
  });
  const badQuiet = await req(base, "/api/account/notifications", {
    method: "PUT",
    headers: memberHeaders,
    body: JSON.stringify({
      quietHours: { enabled: true, start: "25:00", end: "08:00", timezone: "UTC" },
    }),
  });
  checker.check(
    "免打扰默认关闭且拒绝非法时段",
    quietDefault.status === 200 &&
      quietDefault.json()?.quietHours?.enabled === false &&
      badQuiet.status === 400,
    `default=${quietDefault.json()?.quietHours?.enabled} bad=${badQuiet.status}`,
  );

  const pad = (value) => String(value).padStart(2, "0");
  const hhmm = (date) =>
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
  const quietNow = Date.now();
  const quietStart = hhmm(new Date(quietNow - 5 * 60 * 1000));
  const quietEnd = hhmm(new Date(quietNow + 5 * 60 * 1000));
  const quietOn = await req(base, "/api/account/notifications", {
    method: "PUT",
    headers: memberHeaders,
    body: JSON.stringify({
      quietHours: {
        enabled: true,
        start: quietStart,
        end: quietEnd,
        timezone: "UTC",
      },
    }),
  });
  checker.check(
    "成员开启免打扰时段",
    quietOn.status === 200 && quietOn.json()?.quietHours?.enabled === true,
    `status=${quietOn.status} start=${quietStart} end=${quietEnd}`,
  );

  const quietBefore = sink.messages.length;
  const quietMention = await req(base, `/api/pages/${pageId}/comments`, {
    method: "POST",
    headers,
    body: JSON.stringify({ body: `@${memberName} quiet hour mention` }),
  });
  await sleep(1_500);
  checker.check(
    "免打扰时段内不发送邮件",
    quietMention.status === 201 && sink.messages.length === quietBefore,
    `comment=${quietMention.status} before=${quietBefore} after=${sink.messages.length}`,
  );

  const quietOff = await req(base, "/api/account/notifications", {
    method: "PUT",
    headers: memberHeaders,
    body: JSON.stringify({
      quietHours: {
        enabled: false,
        start: quietStart,
        end: quietEnd,
        timezone: "UTC",
      },
    }),
  });
  const awakeBefore = sink.messages.length;
  const awakeMention = await req(base, `/api/pages/${pageId}/comments`, {
    method: "POST",
    headers,
    body: JSON.stringify({ body: `@${memberName} awake mention` }),
  });
  const gotAwake = await sink.waitForCount(awakeBefore + 1);
  checker.check(
    "结束免打扰后恢复发送",
    quietOff.status === 200 &&
      awakeMention.status === 201 &&
      gotAwake &&
      sink.messages[awakeBefore]?.rcptTo?.some((rcpt) =>
        rcpt.includes("member@example.com"),
      ) &&
      decodeSubject(sink.messages[awakeBefore]?.raw ?? "").includes("提到你"),
    `status=${quietOff.status} comment=${awakeMention.status} count=${sink.messages.length}`,
  );

  const optOut = await req(base, "/api/account/notifications", {
    method: "PUT",
    headers: memberHeaders,
    body: JSON.stringify({ emailNotifications: false }),
  });
  const before = sink.messages.length;
  const mutedMention = await req(base, `/api/pages/${pageId}/comments`, {
    method: "POST",
    headers,
    body: JSON.stringify({ body: `@${memberName} muted mention` }),
  });
  await sleep(1_500);
  checker.check(
    "关闭邮件提醒后不再发送",
    optOut.status === 200 && mutedMention.status === 201 && sink.messages.length === before,
    `optOut=${optOut.status} comment=${mutedMention.status} before=${before} after=${sink.messages.length}`,
  );

  const clear = await req(base, "/api/settings/smtp", {
    method: "PUT",
    headers,
    body: JSON.stringify({ clear: true }),
  });
  const afterClear = sink.messages.length;
  const clearComment = await req(base, `/api/pages/${pageId}/comments`, {
    method: "POST",
    headers: memberHeaders,
    body: JSON.stringify({ body: "comment without smtp" }),
  });
  await sleep(1_200);
  checker.check(
    "停用 SMTP 后评论正常且不发信",
    clear.status === 200 &&
      clear.json()?.smtp?.configured === false &&
      clearComment.status === 201 &&
      sink.messages.length === afterClear,
    `clear=${clear.status} comment=${clearComment.status} count=${sink.messages.length}`,
  );
} finally {
  await sink.close();
  server.stop();
  await sleep(300);
  db.cleanup();
}
checker.summary();
process.exit(checker.failed() ? 1 : 0);

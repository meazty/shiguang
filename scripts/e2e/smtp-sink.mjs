import net from "node:net";

/**
 * Minimal plaintext SMTP sink for local E2E only.
 * Supports EHLO/HELO, MAIL, RCPT, DATA, RSET, NOOP and QUIT; no TLS/AUTH.
 */
export async function startSmtpSink() {
  const messages = [];
  const server = net.createServer((socket) => {
    let buffer = "";
    let inData = false;
    let data = "";
    let mailFrom = "";
    let rcptTo = [];

    socket.setEncoding("utf8");
    socket.write("220 shiguang-sink ESMTP\r\n");

    const handleLine = (line) => {
      const upper = line.toUpperCase();
      if (inData) {
        if (line === ".") {
          inData = false;
          messages.push({ mailFrom, rcptTo, raw: data });
          data = "";
          mailFrom = "";
          rcptTo = [];
          socket.write("250 OK queued\r\n");
        } else {
          data += `${line}\r\n`;
        }
        return;
      }
      if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
        socket.write("250 shiguang-sink\r\n");
      } else if (upper.startsWith("MAIL FROM:")) {
        mailFrom = line.slice(line.indexOf(":") + 1).trim();
        socket.write("250 OK\r\n");
      } else if (upper.startsWith("RCPT TO:")) {
        rcptTo.push(line.slice(line.indexOf(":") + 1).trim());
        socket.write("250 OK\r\n");
      } else if (upper.startsWith("DATA")) {
        inData = true;
        data = "";
        socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
      } else if (upper.startsWith("RSET") || upper.startsWith("NOOP")) {
        socket.write("250 OK\r\n");
      } else if (upper.startsWith("QUIT")) {
        socket.write("221 Bye\r\n");
        socket.end();
      } else {
        socket.write("250 OK\r\n");
      }
    };

    socket.on("data", (chunk) => {
      buffer += chunk;
      let index = buffer.indexOf("\r\n");
      while (index >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        handleLine(line);
        index = buffer.indexOf("\r\n");
      }
    });
    socket.on("error", () => undefined);
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const port = server.address().port;

  return {
    port,
    messages,
    async waitForCount(count, timeoutMs = 8_000) {
      const deadline = Date.now() + timeoutMs;
      while (messages.length < count && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return messages.length >= count;
    },
    async close() {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

export function decodeBody(raw) {
  const split = raw.indexOf("\r\n\r\n");
  if (split < 0) return raw;
  const headers = raw.slice(0, split);
  const body = raw.slice(split + 4);
  if (/^Content-Transfer-Encoding:\s*base64/im.test(headers)) {
    return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  }
  if (/^Content-Transfer-Encoding:\s*quoted-printable/im.test(headers)) {
    return body
      .replace(/=\r?\n/g, "")
      .replace(/=([0-9A-Fa-f]{2})/g, (_, hex) =>
        String.fromCharCode(parseInt(hex, 16)),
      );
  }
  return body;
}

export function decodeSubject(raw) {
  const match = raw.match(/^Subject:\s*(.*(?:\r?\n[ \t].*)*)/im);
  const joined = (match?.[1] ?? "").replace(/\r?\n[ \t]+/g, " ");
  // Adjacent encoded words are concatenated without the separating space.
  const merged = joined.replace(
    /(=\?UTF-8\?[QB]\?[^?]*\?=)\s+(?==\?UTF-8\?[QB]\?)/gi,
    "$1",
  );
  return merged.replace(/=\?UTF-8\?(B|Q)\?([^?]+)\?=/gi, (_, enc, text) => {
    if (String(enc).toUpperCase() === "B") {
      return Buffer.from(text, "base64").toString("utf8");
    }
    const bytes = [];
    for (let index = 0; index < text.length; index += 1) {
      const char = text[index];
      if (char === "_") {
        bytes.push(0x20);
      } else if (
        char === "=" &&
        /^[0-9A-Fa-f]{2}$/.test(text.slice(index + 1, index + 3))
      ) {
        bytes.push(parseInt(text.slice(index + 1, index + 3), 16));
        index += 2;
      } else {
        bytes.push(char.charCodeAt(0));
      }
    }
    return Buffer.from(bytes).toString("utf8");
  });
}

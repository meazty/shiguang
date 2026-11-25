const base = "http://localhost:3210";

const workspaces = await (await fetch(`${base}/api/workspaces`)).json();
const pages = await (await fetch(`${base}/api/pages`)).json();
const target = pages.pages.find((page) => page.title !== "块样式总览");

const id = () => crypto.randomUUID();
const text = (value, styles = {}) => ({ type: "text", text: value, styles });
const block = (type, content = [], props = {}, children = []) => ({
  id: id(),
  type,
  props,
  content,
  children,
});

const p = (content, props = {}) =>
  block("paragraph", content, {
    backgroundColor: "default",
    textColor: "default",
    textAlignment: "left",
    ...props,
  });
const heading = (level, value, toggleable = false) =>
  block(
    "heading",
    [text(value)],
    { backgroundColor: "default", textColor: "default", textAlignment: "left", level, isToggleable: toggleable },
  );

const cells = (rows) =>
  rows.map((row) => ({
    cells: row.map((cell) => ({
      type: "tableCell",
      content: [text(cell)],
      props: {
        colspan: 1,
        rowspan: 1,
        backgroundColor: "default",
        textColor: "default",
        textAlignment: "left",
      },
    })),
  }));

const doc = [
  heading(1, "块样式总览"),
  p([text("这一页把斜杠菜单里的块依次排开，用来检查字号、间距、配色和交互状态。", {})]),
  heading(2, "标题层级"),
  heading(1, "一级标题：页面主标题"),
  heading(2, "二级标题：章节"),
  heading(3, "三级标题：小节"),
  heading(4, "四级标题：更细的分组"),
  heading(5, "五级标题：低频层级"),
  heading(6, "六级标题：最低层级"),
  heading(2, "正文与内联样式"),
  p([
    text("普通正文。"),
    text("加粗", { bold: true }),
    text("、"),
    text("斜体", { italic: true }),
    text("、"),
    text("下划线", { underline: true }),
    text("、"),
    text("删除线", { strike: true }),
    text("、"),
    text("行内代码", { code: true }),
    text("、"),
    text("高亮", { backgroundColor: "#FBF3DB" }),
    text("、"),
    text("彩色文字", { textColor: "#E03E3E" }),
    text("，以及一个"),
    { type: "link", href: "https://example.com", content: [text("外部链接")] },
    text("和一个"),
    {
      type: "pageLink",
      props: { pageId: target?.id ?? "", title: target?.title ?? "另一篇笔记" },
    },
    text("。"),
  ]),
  heading(2, "列表"),
  block("bulletListItem", [text("无序列表第一项")], { backgroundColor: "default", textColor: "default", textAlignment: "left" }),
  block("bulletListItem", [text("无序列表第二项，带子项")], { backgroundColor: "default", textColor: "default", textAlignment: "left" }, [
    block("bulletListItem", [text("嵌套子项")], { backgroundColor: "default", textColor: "default", textAlignment: "left" }),
  ]),
  block("numberedListItem", [text("有序列表第一项")], { backgroundColor: "default", textColor: "default", textAlignment: "left" }),
  block("numberedListItem", [text("有序列表第二项")], { backgroundColor: "default", textColor: "default", textAlignment: "left" }),
  block("checkListItem", [text("已完成待办")], { backgroundColor: "default", textColor: "default", textAlignment: "left", checked: true }),
  block("checkListItem", [text("未完成待办")], { backgroundColor: "default", textColor: "default", textAlignment: "left", checked: false }),
  block("toggleListItem", [text("折叠列表（toggleListItem）")], { backgroundColor: "default", textColor: "default", textAlignment: "left" }, [
    p([text("折叠列表里的子内容。")]),
  ]),
  heading(2, "引用与代码"),
  block("quote", [text("引用用来强调一段外部观点或摘录，应比正文更轻，而不是更重。")], {
    backgroundColor: "default",
    textColor: "default",
  }),
  block("codeBlock", [text("function greet(name) {\n  return `你好，${name}`;\n}\n\nconsole.log(greet(\"拾光\"));")], { language: "javascript" }),
  heading(2, "标注与折叠"),
  block("callout", [text("标注块适合放提示、注意事项或补充说明。")], { emoji: "💡", variant: "info" }),
  block("callout", [text("也可以换成警示语气。")], { emoji: "⚠️", variant: "warning" }),
  block("toggle", [text("折叠块标题")], { open: true }, [
    p([text("折叠块里的第一段内容。")]),
    p([text("折叠块里的第二段内容。")]),
  ]),
  heading(2, "分栏"),
  block("columns", [], {}, [
    block("column", [], {}, [
      p([text("左栏", { bold: true })]),
      p([text("分栏适合并排比较两段内容，或左文右图。")]),
    ]),
    block("column", [], {}, [
      p([text("右栏", { bold: true })]),
      p([text("两栏之间应有一条清晰但克制的分隔线。")]),
    ]),
  ]),
  heading(2, "表格"),
  block("table", {
    type: "tableContent",
    columnWidths: [null, null, null],
    headerRows: 1,
    rows: cells([
      ["能力", "状态", "说明"],
      ["块样式", "已完成", "统一字号与间距"],
      ["媒体", "进行中", "图片 / 视频 / 音频 / 文件"],
    ]),
  }, { textColor: "default" }),
  heading(2, "媒体与文件"),
  block("image", [], {
    textAlignment: "left",
    backgroundColor: "default",
    name: "",
    url: "/icon.svg",
    caption: "图片块：图标与说明文字",
    showPreview: true,
    previewWidth: 420,
  }),
  block("video", [], {
    textAlignment: "left",
    backgroundColor: "default",
    name: "Dragon-Samurai-Meditate-4K.mp4",
    url: "/api/files/s3/shiguang/uploads/f30325c4-498d-4d37-ac64-08d55a8ac00f.mp4",
    caption: "视频块",
    showPreview: true,
  }),
  block("audio", [], {
    textAlignment: "left",
    backgroundColor: "default",
    name: "",
    url: "",
    caption: "音频块（空状态）",
    showPreview: true,
  }),
  block("file", [], {
    backgroundColor: "default",
    name: "附件示例.pdf",
    url: "/icon.svg",
    caption: "文件块",
  }),
  heading(2, "分割线"),
  block("divider"),
  p([text("分割线之后又是一段正文，用来观察段落间距是否一致。", {})]),
];

const created = await (
  await fetch(`${base}/api/pages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ title: "块样式总览", icon: "🎨", workspaceId: workspaces.activeId }),
  })
).json();
const pageId = created.page.id;
await fetch(`${base}/api/pages/${pageId}/doc`, {
  method: "PUT",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ doc }),
});
console.log(JSON.stringify({ pageId, url: `${base}/p/${pageId}` }));

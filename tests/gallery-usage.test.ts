import { describe, expect, it, vi } from "vitest";

const rows = {
  pages: [
    {
      id: "p1",
      title: "页面一",
      cover: "/api/files/abc.png",
      icon: null,
      doc: "普通正文",
    },
  ],
  versions: [{ page_id: "p1", title: "页面一", doc: "历史正文" }],
  comments: [{ page_id: "p1", title: "页面一", body: "评论正文" }],
  workspaces: [{ name: "空间一", icon: null }],
};

const fakeAdapter = {
  async all(sql: string) {
    if (sql.includes("FROM pages p LEFT JOIN page_docs")) return rows.pages;
    if (sql.includes("FROM page_versions")) return rows.versions;
    if (sql.includes("FROM comments")) return rows.comments;
    if (sql.includes("FROM workspaces")) return rows.workspaces;
    if (sql.includes("SELECT id, title, cover, icon FROM pages")) {
      return rows.pages.map(({ id, title, cover, icon }) => ({
        id,
        title,
        cover,
        icon,
      }));
    }
    return [];
  },
};

vi.mock("@/lib/db/client", () => ({
  getAsyncDbAdapter: () => fakeAdapter,
}));

const { galleryReferenceDetails, galleryUsageDetailRefs } = await import(
  "@/lib/gallery-usage"
);

describe("gallery usage matching", () => {
  it("空 url 不再把任意页面当作引用", async () => {
    const refs = await galleryReferenceDetails("", "missing-key");
    expect(refs).toEqual([]);
  });

  it("空 url 时仍可按 key 命中历史版本", async () => {
    const refs = await galleryReferenceDetails("", "历史正文");
    expect(refs).toHaveLength(1);
    expect(refs[0]).toMatchObject({ pageId: "p1", kind: "历史版本" });
  });

  it("按 url 命中封面引用", async () => {
    const refs = await galleryReferenceDetails("/api/files/abc.png", "");
    expect(refs).toHaveLength(1);
    expect(refs[0]).toMatchObject({ pageId: "p1", kind: "页面" });
  });

  it("详情引用在空 url 时同样不返回全部页面", async () => {
    const refs = await galleryUsageDetailRefs("", "missing-key");
    expect(refs).toEqual([]);
  });

  it("详情引用可按 key 命中历史版本", async () => {
    const refs = await galleryUsageDetailRefs("", "历史正文");
    expect(refs).toEqual([
      { label: "历史版本", pageId: "p1", title: "页面一" },
    ]);
  });

  it("详情引用可按 url 命中封面", async () => {
    const refs = await galleryUsageDetailRefs("/api/files/abc.png", "");
    expect(refs).toEqual([
      { label: "封面 / 图标", pageId: "p1", title: "页面一" },
    ]);
  });
});

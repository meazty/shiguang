export type Page = {
  id: string;
  parentId: string | null;
  title: string;
  icon: string | null;
  cover: string | null;
  coverY: number;
  position: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
};

export type PageVersion = {
  id: string;
  pageId: string;
  createdAt: string;
};

export type Comment = {
  id: string;
  pageId: string;
  blockId: string | null;
  anchorText: string | null;
  body: string;
  resolvedAt: string | null;
  createdAt: string;
};

export type Share = {
  token: string;
  pageId: string;
  role: "viewer";
  createdAt: string;
};

export type TreePage = Page & { children: TreePage[] };

export type Backlink = {
  id: string;
  title: string;
  icon: string | null;
  updatedAt: string;
};

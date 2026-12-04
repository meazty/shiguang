export type Page = {
  workspaceId: string | null;
  id: string;
  parentId: string | null;
  title: string;
  icon: string | null;
  cover: string | null;
  coverY: number;
  position: string;
  pinned: boolean;
  tags: string[];
  locked: boolean;
  lockHint: string | null;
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
  authorName: string | null;
  authorUsername: string | null;
};

export type Share = {
  token: string;
  pageId: string;
  role: "viewer";
  createdAt: string;
};

export type TreePage = Page & { children: TreePage[] };

export type Workspace = {
  id: string;
  name: string;
  icon: string | null;
  description: string;
  createdAt: string;
};

export type Backlink = {
  id: string;
  title: string;
  icon: string | null;
  updatedAt: string;
  snippet?: string | null;
};

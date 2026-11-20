import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageClient } from "@/components/page/page-client";
import {
  getAncestors,
  getDoc,
  getPage,
  listBacklinks,
  listComments,
} from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { pageId } = await params;
  const page = getPage(pageId);
  return { title: page?.title.trim() || "未命名" };
}

export default async function PageRoute({ params }: Params) {
  const { pageId } = await params;
  const page = getPage(pageId);
  if (!page) notFound();

  const data = {
    page,
    doc: getDoc(pageId),
    ancestors: getAncestors(pageId),
    backlinks: listBacklinks(pageId),
    openComments: listComments(pageId).filter((c) => !c.resolvedAt).length,
  };

  return <PageClient data={data} />;
}

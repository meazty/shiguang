import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ShareClient } from "@/components/share/share-client";
import { PageShareComments } from "@/components/share/share-comments";
import { ShareFallback } from "@/components/share/share-fallback";
import { accountForTokenAsync } from "@/lib/accounts";
import { inheritedMemberShareAsync, markMemberShareSeenAsync } from "@/lib/page-member-shares";
import { sanitizeShareDocAsync } from "@/lib/share-doc";
import {
  asyncGetDoc,
  asyncGetPage,
  asyncListChildPages,
  asyncPageAncestorChain,
} from "@/lib/pages-async";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { pageId } = await params;
  const page = await asyncGetPage(pageId);
  return {
    title: page?.title.trim() || "分享页面",
    robots: { index: false, follow: false },
  };
}

export default async function MemberSharedPage({ params }: Params) {
  const { pageId } = await params;
  const token = (await cookies()).get("sg_session")?.value;
  const account = await accountForTokenAsync(token);
  if (!account) redirect("/login");

  const shared = await inheritedMemberShareAsync(pageId, account.id);
  if (!shared) notFound();
  await markMemberShareSeenAsync(shared.sharedPageId, account.id);
  if (shared.role === "editor") redirect(`/p/${pageId}`);

  const page = await asyncGetPage(pageId);
  if (!page || page.archivedAt) notFound();

  if (page.locked) {
    return (
      <ShareFallback
        title="页面已锁定"
        description="分享者锁定了这个页面，暂时无法查看其内容。"
      />
    );
  }

  const doc = await sanitizeShareDocAsync(await asyncGetDoc(page.id), account);
  const canComment = shared.role === "commenter";
  const crumbs = (
    await asyncPageAncestorChain(shared.sharedPageId, page.id)
  ).map((ancestor) => ({ pageId: ancestor.id, title: ancestor.title }));
  const childPages = (await asyncListChildPages(page.id)).map((child) => ({
    pageId: child.id,
    title: child.title,
    icon: child.icon,
  }));

  return (
    <div className="relative">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-10 flex justify-center pt-3">
        <Link
          href="/"
          className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 text-[12px] text-muted backdrop-blur transition-colors hover:text-ink"
        >
          拾光 · 与我分享（{canComment ? "可评论" : "只读"}）
        </Link>
      </div>
      <ShareClient
        title={page.title}
        icon={page.icon}
        cover={page.cover}
        coverY={page.coverY}
        doc={doc}
        updatedAt={page.updatedAt}
        label={canComment ? "拾光 · 可评论分享" : "拾光 · 只读分享"}
        commentable={canComment}
        memberShare
        crumbs={crumbs}
        childPages={childPages}
      />
      {canComment && <PageShareComments pageId={page.id} />}
    </div>
  );
}

import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ShareClient } from "@/components/share/share-client";
import { ShareComments } from "@/components/share/share-comments";
import { ShareFallback } from "@/components/share/share-fallback";
import { ShareUnlock } from "@/components/share/share-unlock";
import { accountForTokenAsync } from "@/lib/accounts";
import { inheritedMemberShareAsync } from "@/lib/page-member-shares";
import { sanitizeShareDocAsync } from "@/lib/share-doc";
import { shareMetadata } from "@/lib/share-metadata";
import {
  asyncGetDoc,
  asyncGetPage,
  asyncGetShareByToken,
  asyncGetSharedPage,
  asyncListChildPages,
  asyncPageAncestorChain,
  asyncPageIsWithin,
  asyncShareCookieValue,
  shareCookieName,
} from "@/lib/pages-async";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string; pageId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { token, pageId } = await params;
  const shared = await asyncGetSharedPage(token);
  let title = "分享页面";
  if (shared) {
    const store = await cookies();
    const lockedByKey =
      !!shared.share.hasKey &&
      store.get(shareCookieName(token))?.value !==
        (await asyncShareCookieValue(token));
    const page = (await asyncPageIsWithin(shared.page.id, pageId))
      ? await asyncGetPage(pageId)
      : null;
    if (!lockedByKey && page && !page.archivedAt && !page.locked) {
      title = page.title.trim() || "分享页面";
    }
  }
  return shareMetadata(title);
}

export default async function SharedChildPage({ params }: Params) {
  const { token, pageId } = await params;
  const share = await asyncGetShareByToken(token);
  if (!share) notFound();

  const account = await accountForTokenAsync(
    (await cookies()).get("sg_session")?.value,
  );
  if (account) {
    const member = await inheritedMemberShareAsync(pageId, account.id);
    if (member?.role === "editor") redirect(`/p/${pageId}`);
  }

  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return (
      <ShareFallback
        title="分享链接已过期"
        description="请联系分享者重新生成链接，或调整有效期。"
      />
    );
  }

  if (share.hasKey) {
    const store = await cookies();
    if (
      store.get(shareCookieName(token))?.value !==
      (await asyncShareCookieValue(token))
    ) {
      return <ShareUnlock token={token} />;
    }
  }

  if (!(await asyncPageIsWithin(share.pageId, pageId))) notFound();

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

  const commentable = share.permission === "commenter";
  const crumbs = (await asyncPageAncestorChain(share.pageId, page.id)).map(
    (ancestor) => ({ pageId: ancestor.id, title: ancestor.title }),
  );
  const childPages = (await asyncListChildPages(page.id)).map((child) => ({
    pageId: child.id,
    title: child.title,
    icon: child.icon,
  }));

  return (
    <>
      <ShareClient
        title={page.title}
        icon={page.icon}
        cover={page.cover}
        coverY={page.coverY}
        doc={await sanitizeShareDocAsync(await asyncGetDoc(page.id), account)}
        updatedAt={page.updatedAt}
        commentable={commentable}
        shareToken={token}
        crumbs={crumbs}
        childPages={childPages}
      />
      {commentable && <ShareComments token={token} pageId={page.id} />}
    </>
  );
}

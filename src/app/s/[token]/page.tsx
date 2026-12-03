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
  asyncGetShareByToken,
  asyncGetSharedPage,
  asyncListChildPages,
  asyncShareCookieValue,
  shareCookieName,
} from "@/lib/pages-async";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { token } = await params;
  const shared = await asyncGetSharedPage(token);
  const store = await cookies();
  const lockedByKey =
    !!shared?.share.hasKey &&
    store.get(shareCookieName(token))?.value !==
      (await asyncShareCookieValue(token));
  const title =
    !shared || lockedByKey
      ? "分享页面"
      : shared.page.locked
        ? "已锁定 · 分享页面"
        : shared.page.title.trim() || "分享页面";
  return shareMetadata(title);
}

export default async function SharedPage({ params }: Params) {
  const { token } = await params;
  const share = await asyncGetShareByToken(token);
  if (!share) notFound();

  const account = await accountForTokenAsync(
    (await cookies()).get("sg_session")?.value,
  );
  if (account) {
    const member = await inheritedMemberShareAsync(share.pageId, account.id);
    if (member?.role === "editor") redirect(`/p/${share.pageId}`);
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
    const value = store.get(shareCookieName(token))?.value;
    if (value !== (await asyncShareCookieValue(token))) {
      return <ShareUnlock token={token} />;
    }
  }

  const shared = await asyncGetSharedPage(token);
  if (!shared) notFound();

  if (shared.page.locked) {
    return (
      <ShareFallback
        title="页面已锁定"
        description="分享者锁定了这个页面，暂时无法查看其内容。"
      />
    );
  }

  const childPages = (await asyncListChildPages(shared.page.id)).map(
    (child) => ({ pageId: child.id, title: child.title, icon: child.icon }),
  );

  return (
    <>
      <ShareClient
        title={shared.page.title}
        icon={shared.page.icon}
        cover={shared.page.cover}
        coverY={shared.page.coverY}
        doc={await sanitizeShareDocAsync(shared.doc, account)}
        updatedAt={shared.page.updatedAt}
        commentable={shared.share.permission === "commenter"}
        shareToken={token}
        childPages={childPages}
      />
      {shared.share.permission === "commenter" && (
        <ShareComments token={token} />
      )}
    </>
  );
}

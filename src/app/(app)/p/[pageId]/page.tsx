import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { PageClient } from "@/components/page/page-client";
import { PageLockScreen } from "@/components/page/page-lock-screen";
import {
  asyncGetAncestors,
  asyncGetDoc,
  asyncGetDocUpdatedAt,
  asyncGetPage,
  asyncListBacklinks,
} from "@/lib/pages-async";
import { asyncListComments } from "@/lib/comments-async";
import {
  pageUnlockCookieName,
  verifyPageUnlockAsync,
} from "@/lib/page-lock";
import { accountForTokenAsync } from "@/lib/accounts";
import { markMemberShareSeenAsync } from "@/lib/page-member-shares";
import { roleForPageAsync } from "@/lib/permissions";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ pageId: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { pageId } = await params;
  const page = await asyncGetPage(pageId);
  return {
    title: page?.locked
      ? `已锁定 · ${page.title.trim() || "未命名"}`
      : page?.title.trim() || "未命名",
  };
}

export default async function PageRoute({ params }: Params) {
  const { pageId } = await params;
  const page = await asyncGetPage(pageId);
  if (!page) notFound();
  const account = await accountForTokenAsync((await cookies()).get("sg_session")?.value);
  if (account && !(await roleForPageAsync(account, pageId))) notFound();
  if (account) await markMemberShareSeenAsync(pageId, account.id);

  if (page.locked) {
    const store = await cookies();
    const unlocked = await verifyPageUnlockAsync(
      pageId,
      store.get(pageUnlockCookieName(pageId))?.value,
    );
    if (!unlocked) {
      return (
        <PageLockScreen
          pageId={page.id}
          title={page.title}
          icon={page.icon}
          hint={page.lockHint}
        />
      );
    }
  }

  const [doc, docUpdatedAt, ancestors, backlinks, comments] = await Promise.all([
    asyncGetDoc(pageId),
    asyncGetDocUpdatedAt(pageId),
    asyncGetAncestors(pageId),
    asyncListBacklinks(pageId),
    asyncListComments(pageId),
  ]);
  const lazyDoc = (doc?.length ?? 0) > 120_000;
  const data = {
    page,
    doc: lazyDoc ? null : doc,
    docLazy: lazyDoc,
    docUpdatedAt,
    ancestors,
    backlinks,
    openComments: comments.filter((c) => !c.resolvedAt).length,
  };

  return <PageClient data={data} />;
}

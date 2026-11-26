import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ShareClient } from "@/components/share/share-client";
import { ShareComments } from "@/components/share/share-comments";
import { ShareUnlock } from "@/components/share/share-unlock";
import {
  getShareByToken,
  getSharedPage,
  shareCookieName,
  shareCookieValue,
} from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { token } = await params;
  const shared = getSharedPage(token);
  return {
    title: shared?.page.locked
      ? "已锁定 · 分享页面"
      : shared?.page.title.trim() || "分享页面",
    robots: { index: false, follow: false },
  };
}

export default async function SharedPage({ params }: Params) {
  const { token } = await params;
  const share = getShareByToken(token);
  if (!share) notFound();

  if (share.expiresAt && new Date(share.expiresAt).getTime() < Date.now()) {
    return (
      <main className="mx-auto flex min-h-screen max-w-[520px] flex-col items-center justify-center px-6 text-center">
        <h1 className="text-[22px] font-semibold">分享链接已过期</h1>
        <p className="mt-2 text-[13px] text-faint">
          请联系分享者重新生成链接，或调整有效期。
        </p>
      </main>
    );
  }

  if (share.hasKey) {
    const store = await cookies();
    const value = store.get(shareCookieName(token))?.value;
    if (value !== shareCookieValue(token)) {
      return <ShareUnlock token={token} />;
    }
  }

  const shared = getSharedPage(token);
  if (!shared) notFound();

  if (shared.page.locked) {
    return (
      <main className="mx-auto flex min-h-screen max-w-[520px] flex-col items-center justify-center px-6 text-center">
        <h1 className="text-[22px] font-semibold">页面已锁定</h1>
        <p className="mt-2 text-[13px] text-faint">
          分享者锁定了这个页面，暂时无法查看其内容。
        </p>
      </main>
    );
  }

  return (
    <>
      <ShareClient
        title={shared.page.title}
        icon={shared.page.icon}
        cover={shared.page.cover}
        coverY={shared.page.coverY}
        doc={shared.doc}
        updatedAt={shared.page.updatedAt}
      />
      {shared.share.permission === "commenter" && (
        <ShareComments token={token} />
      )}
    </>
  );
}

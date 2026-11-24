import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShareClient } from "@/components/share/share-client";
import { getSharedPage } from "@/lib/pages";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { token } = await params;
  const shared = getSharedPage(token);
  return {
    title: shared?.page.title.trim() || "分享页面",
    robots: { index: false, follow: false },
  };
}

export default async function SharedPage({ params }: Params) {
  const { token } = await params;
  const shared = getSharedPage(token);
  if (!shared) notFound();

  return (
    <ShareClient
      title={shared.page.title}
      icon={shared.page.icon}
      cover={shared.page.cover}
      coverY={shared.page.coverY}
      doc={shared.doc}
      updatedAt={shared.page.updatedAt}
    />
  );
}

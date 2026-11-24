"use client";

import dynamic from "next/dynamic";

const ShareView = dynamic(
  () => import("@/components/share/share-view").then((mod) => mod.ShareView),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto w-full max-w-[760px] px-10 py-16">
        <div className="h-8 w-1/2 animate-pulse rounded bg-hover" />
      </div>
    ),
  },
);

export function ShareClient(props: {
  title: string;
  icon: string | null;
  cover: string | null;
  coverY: number;
  doc: string | null;
  updatedAt: string;
}) {
  return <ShareView {...props} />;
}

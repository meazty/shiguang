"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { PageViewData } from "./page-view";

const PageView = dynamic(
  () => import("./page-view").then((mod) => mod.PageView),
  {
    ssr: false,
    loading: () => <PageSkeleton />,
  },
);

function PageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[780px] px-10 py-16">
      <div className="h-8 w-1/2 animate-pulse rounded bg-hover" />
      <div className="mt-6 space-y-3">
        <div className="h-4 w-full animate-pulse rounded bg-hover" />
        <div className="h-4 w-5/6 animate-pulse rounded bg-hover" />
        <div className="h-4 w-2/3 animate-pulse rounded bg-hover" />
      </div>
    </div>
  );
}

export function PageClient({ data }: { data: PageViewData }) {
  const [doc, setDoc] = useState(data.doc);
  const [loading, setLoading] = useState(
    data.docLazy === true && data.doc === null,
  );

  useEffect(() => {
    if (!loading) return;
    let alive = true;
    fetch(`/api/pages/${data.page.id}/doc`)
      .then((response) => response.json())
      .then((body: { doc?: string | null }) => {
        if (alive) setDoc(body.doc ?? "[]");
      })
      .catch(() => {
        if (alive) setDoc("[]");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [data.page.id, loading]);

  if (loading) return <PageSkeleton />;
  return <PageView data={{ ...data, doc }} />;
}

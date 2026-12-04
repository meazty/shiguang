"use client";

import { useEffect, useState, type ComponentType } from "react";
import type { PageViewData } from "./page-view";

type PageViewComponent = ComponentType<{ data: PageViewData }>;

let cachedView: PageViewComponent | null = null;
let loadingView: Promise<PageViewComponent> | null = null;

function loadPageView(): Promise<PageViewComponent> {
  if (cachedView) return Promise.resolve(cachedView);
  loadingView ??= import("./page-view")
    .then((mod) => {
      cachedView = mod.PageView;
      return mod.PageView;
    })
    .catch((error: unknown) => {
      loadingView = null;
      throw error;
    });
  return loadingView;
}

/** Warm the editor chunk before the user commits to opening a page. */
export function preloadPageView(): void {
  void loadPageView().catch(() => {
    /* the next navigation retries */
  });
}

function PageSkeleton({
  title,
  icon,
}: {
  title?: string;
  icon?: string | null;
}) {
  return (
    <div className="mx-auto w-full max-w-[780px] px-9 py-16 md:px-12">
      {icon ? (
        <div className="mb-1 text-[60px] leading-none">{icon}</div>
      ) : null}
      {title ? (
        <h1 className="page-title mt-2 truncate text-[26px] font-bold leading-[1.18] tracking-[-0.02em] md:text-[40px]">
          {title}
        </h1>
      ) : (
        <div className="h-8 w-1/2 animate-pulse rounded bg-hover" />
      )}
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
  const [docUpdatedAt, setDocUpdatedAt] = useState(data.docUpdatedAt ?? null);
  const [lazyLoading, setLazyLoading] = useState(
    data.docLazy === true && data.doc === null,
  );
  const [View, setView] = useState<PageViewComponent | null>(() => cachedView);

  useEffect(() => {
    let alive = true;
    void loadPageView()
      .then((component) => {
        if (alive) setView(() => component);
      })
      .catch(() => {
        /* retried on the next navigation */
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!lazyLoading) return;
    let alive = true;
    fetch(`/api/pages/${data.page.id}/doc`)
      .then((response) => response.json())
      .then((body: { doc?: string | null; updatedAt?: string | null }) => {
        if (alive) {
          setDoc(body.doc ?? "[]");
          setDocUpdatedAt(body.updatedAt ?? null);
        }
      })
      .catch(() => {
        if (alive) setDoc("[]");
      })
      .finally(() => {
        if (alive) setLazyLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [data.page.id, lazyLoading]);

  if (!View || lazyLoading) {
    return <PageSkeleton title={data.page.title} icon={data.page.icon} />;
  }
  return <View data={{ ...data, doc, docUpdatedAt }} />;
}

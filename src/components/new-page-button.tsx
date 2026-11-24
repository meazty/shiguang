"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "@/components/ui/icons";
import { getActiveWorkspaceId } from "@/lib/active-workspace";

export function NewPageButton({ parentId = null }: { parentId?: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function create() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/pages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          parentId,
          title: "",
          workspaceId: getActiveWorkspaceId(),
        }),
      });
      const data = (await res.json()) as { page: { id: string } };
      router.push(`/p/${data.page.id}`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={create}
      disabled={busy}
      className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-medium text-white shadow-[0_1px_2px_rgba(35,131,226,0.35)] transition-opacity hover:opacity-90 disabled:opacity-50"
    >
      <Plus size={14} />
      新建页面
    </button>
  );
}

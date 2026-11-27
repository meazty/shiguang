"use client";

import { useParams, useRouter } from "next/navigation";
import { LocalPageEditor } from "@/components/local-page-editor";

export default function LocalPageRoute() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  if (!id) {
    return (
      <div className="flex h-full items-center justify-center text-[13px] text-faint">
        本地草稿不存在
      </div>
    );
  }

  return (
    <LocalPageEditor
      pageId={id}
      onClose={() => router.push("/")}
      onMigrated={() => undefined}
    />
  );
}

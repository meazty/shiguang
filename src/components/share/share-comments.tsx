"use client";

import { useEffect, useState } from "react";
import { MessageSquare } from "@/components/ui/icons";

type ShareComment = { id: string; body: string; createdAt: string };

export function ShareComments({ token }: { token: string }) {
  const [comments, setComments] = useState<ShareComment[]>([]);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const response = await fetch(`/api/share/${token}/comments`);
    if (!response.ok) return;
    const data = (await response.json()) as { comments?: ShareComment[] };
    setComments(data.comments ?? []);
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/share/${token}/comments`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body }),
      });
      if (!response.ok) throw new Error("发送失败");
      setBody("");
      await load();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto mt-10 w-full max-w-[760px] px-6 pb-20">
      <h2 className="flex items-center gap-2 text-[13px] font-medium text-muted">
        <MessageSquare size={15} />
        评论
      </h2>
      <div className="mt-3 space-y-2">
        {comments.map((comment) => (
          <div
            key={comment.id}
            className="rounded-md border border-line bg-bg px-3 py-2 text-[13px] leading-relaxed"
          >
            <p className="whitespace-pre-wrap">{comment.body}</p>
          </div>
        ))}
        {comments.length === 0 && (
          <p className="text-[12px] text-faint">还没有评论，来说两句。</p>
        )}
      </div>
      <form onSubmit={submit} className="mt-3">
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          rows={3}
          placeholder="写下你的评论…"
          className="lm-field w-full resize-none rounded-md px-3 py-2 text-[13px] outline-none placeholder:text-faint"
        />
        {error && <p className="mt-1 text-[12px] text-danger">{error}</p>}
        <div className="mt-2 flex justify-end">
          <button
            type="submit"
            disabled={busy || !body.trim()}
            className="h-8 rounded-md bg-ink px-3 text-[12.5px] font-medium text-canvas transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            发表评论
          </button>
        </div>
      </form>
    </section>
  );
}

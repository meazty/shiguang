"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Modal } from "@/components/page/modal";
import { Sparkles } from "@/components/ui/icons";
import { ProBadge } from "@/components/ui/pro-badge";
import { MarkdownAnswer } from "@/components/page/markdown-answer";

type Message = { role: "user" | "assistant"; content: string };
type Source = { id: string; title: string; snippet?: string };

function CitationText({
  text,
  sources,
}: {
  text: string;
  sources: Source[];
}) {
  const byTitle = new Map(
    sources.map((source) => [source.title.trim(), source.id]),
  );
  const parts: React.ReactNode[] = [];
  const pattern = /\[([^\[\]\n]{1,80})\]/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) parts.push(text.slice(cursor, match.index));
    const title = match[1].trim();
    const pageId = byTitle.get(title);
    parts.push(
      pageId ? (
        <Link
          key={`${match.index}-${title}`}
          href={`/p/${pageId}`}
          title={`打开「${title}」`}
          className="rounded-[2px] font-medium text-accent underline decoration-accent/35 decoration-dotted underline-offset-2 transition-colors hover:bg-accent-soft hover:decoration-accent"
        >
          {title}
        </Link>
      ) : (
        match[0]
      ),
    );
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

export function AskPage({
  open,
  pageId,
  pageTitle,
  onClose,
}: {
  open: boolean;
  pageId: string;
  pageTitle: string;
  onClose: () => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<"page" | "all">("page");
  const [sources, setSources] = useState<Source[]>([]);
  const [questions, setQuestions] = useState<string[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setMessages([]);
    setInput("");
    setError(null);
    setScope("page");
    setSources([]);
    setQuestions([]);
    fetch("/api/ai/questions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pageId }),
    })
      .then((response) => response.json())
      .then((body: { questions?: string[] }) => {
        if (Array.isArray(body.questions)) setQuestions(body.questions);
      })
      .catch(() => undefined);
  }, [open, pageId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  async function send() {
    const question = input.trim();
    if (!question || busy) return;
    const history = messages.slice(-6);
    setSources([]);
    setMessages([...messages, { role: "user", content: question }, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    setError(null);

    try {
      const response = await fetch("/api/ai/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pageId, question, history, scope }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(data.error ?? "AI 请求失败");
      }
      if (!response.body) throw new Error("AI 没有返回内容");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let answer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (payload === "[DONE]") continue;
          try {
            const data = JSON.parse(payload) as {
              sources?: Array<{ id: string; title: string }>;
              choices?: Array<{ delta?: { content?: string } }>;
            };
            if (data.sources) setSources(data.sources);
            const delta = data.choices?.[0]?.delta?.content ?? "";
            if (delta) {
              answer += delta;
              setMessages((current) => {
                const next = [...current];
                next[next.length - 1] = {
                  role: "assistant",
                  content: answer,
                };
                return next;
              });
            }
          } catch {
            /* ignore malformed chunk */
          }
        }
      }
      if (!answer) {
        throw new Error("模型没有返回正文，请换一个模型或重试。");
      }
    } catch (cause) {
      setError((cause as Error).message);
      setMessages((current) => current.slice(0, -1));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={scope === "all" ? "问所有笔记" : `问这篇 · ${pageTitle.trim() || "未命名"}`}
      titleBadge={<ProBadge />}
      width={640}
    >
      <div className="flex h-[440px] flex-col">
        <div className="mb-3 flex shrink-0 items-center gap-1 rounded-[var(--lm-radius-control)] bg-surface p-1">
          {[
            { key: "page" as const, label: "当前页" },
            { key: "all" as const, label: "全部笔记" },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setScope(item.key);
                setSources([]);
              }}
              className={`flex-1 rounded-[var(--lm-radius-control)] px-2 py-1 text-[11.5px] transition-colors ${
                scope === item.key
                  ? "bg-canvas font-medium text-ink shadow-sm"
                  : "text-faint hover:text-muted"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Sparkles size={18} />
              </span>
              <p className="mt-3 text-[13px] text-muted">
                {scope === "all"
                  ? "从全部笔记中检索相关内容，并标注来源页面"
                  : "基于当前页面内容提问，不会读取其他页面"}
              </p>
              <p className="mt-1 text-[11.5px] text-faint">
                {scope === "all"
                  ? "例如：上周的会议结论是什么？有哪些未完成事项？"
                  : "例如：这篇的核心结论是什么？还有哪些待办？"}
              </p>
              {questions.length > 0 && (
                <div className="mt-4 flex max-w-[420px] flex-wrap justify-center gap-1.5">
                  {questions.map((question) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => setInput(question)}
                      className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted transition-colors hover:border-accent hover:text-accent"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {messages.map((message, index) => (
            <div
              key={index}
              className={
                message.role === "user"
                  ? "ml-auto max-w-[85%] rounded-[var(--lm-radius-card)] lm-btn-accent px-3 py-2 text-[12.5px] leading-relaxed"
                  : "mr-auto max-w-[92%] rounded-[var(--lm-radius-card)] bg-surface px-3 py-2 text-[12.5px] leading-relaxed text-ink"
              }
            >
              {message.role === "assistant" && message.content ? (
                <MarkdownAnswer text={message.content} sources={sources} />
              ) : (
                message.content ||
                (busy && index === messages.length - 1 ? "正在思考…" : "")
              )}
            </div>
          ))}
          {sources.length > 0 && (
            <div className="flex flex-wrap gap-1 border-t border-line pt-2">
              {sources.map((source) => (
                <div key={source.id} className="group relative">
                  <Link
                    href={`/p/${source.id}`}
                    className="block max-w-[180px] truncate rounded-full border border-line px-2 py-0.5 text-[10.5px] text-faint transition-colors hover:border-accent hover:text-accent"
                  >
                    {source.title}
                  </Link>
                  <div className="lm-popover pointer-events-none absolute bottom-full left-0 z-20 mb-1.5 hidden w-[240px] p-2.5 group-hover:block">
                    <p className="truncate text-[11.5px] font-medium text-ink">
                      {source.title}
                    </p>
                    <p className="mt-1 line-clamp-3 text-[10.5px] leading-relaxed text-faint">
                      {source.snippet || "暂无预览"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
          {error && (
            <p className="text-[11.5px] leading-relaxed text-danger">{error}</p>
          )}
        </div>

        <div className="mt-3 flex items-end gap-2 border-t border-line pt-3">
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
            rows={2}
            placeholder={
              scope === "all"
                ? "问所有笔记中的内容…"
                : "问关于这篇页面的问题…"
            }
            className="lm-field min-h-[54px] flex-1 resize-none px-2.5 py-2 text-[12.5px] outline-none placeholder:text-faint"
          />
          <button
            type="button"
            disabled={busy || !input.trim()}
            onClick={() => void send()}
            className="h-8 shrink-0 rounded-[var(--lm-radius-control)] lm-btn-accent px-3 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {busy ? "回答中…" : "发送"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

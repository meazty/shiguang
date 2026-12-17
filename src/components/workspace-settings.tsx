"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PageIcon } from "@/components/page-icon";
import { Trash } from "@/components/ui/icons";
import { IconPicker } from "@/components/page/pickers";
import { WorkspaceMembers } from "@/components/workspace-members";

import {
  getActiveWorkspaceId,
  setActiveWorkspaceId,
} from "@/lib/active-workspace";
import type { Workspace } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm";

export function WorkspaceSettings() {
  const router = useRouter();
  const confirm = useConfirm();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [iconOpen, setIconOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const active = workspaces.find((workspace) => workspace.id === activeId) ?? null;

  useEffect(() => {
    fetch("/api/workspaces")
      .then((response) => response.json())
      .then((data: { workspaces?: Workspace[]; activeId?: string | null }) => {
        const list = data.workspaces ?? [];
        setWorkspaces(list);
        const stored = getActiveWorkspaceId();
        const preferred = data.activeId ?? stored;
        const id = list.some((workspace) => workspace.id === preferred)
          ? preferred!
          : (list[0]?.id ?? null);
        setActiveId(id);
        const workspace = list.find((item) => item.id === id);
        if (workspace) {
          setName(workspace.name);
          setDescription(workspace.description);
          setIcon(workspace.icon);
        }
      })
      .catch(() => setMessage("读取工作空间失败"));
  }, []);

  async function select(id: string) {
    setActiveId(id);
    setActiveWorkspaceId(id);
    try {
      const response = await fetch("/api/workspaces/active", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspaceId: id }),
      });
      if (response.ok) router.refresh();
    } catch {
      /* keep local selection */
    }
    const workspace = workspaces.find((item) => item.id === id);
    if (workspace) {
      setName(workspace.name);
      setDescription(workspace.description);
      setIcon(workspace.icon);
    }
    setMessage(null);
  }

  async function save() {
    if (!active) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/workspaces/${active.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, description, icon }),
      });
      const data = (await response.json()) as { workspace?: Workspace };
      if (!response.ok || !data.workspace) throw new Error("保存失败");
      setWorkspaces((list) =>
        list.map((item) => (item.id === data.workspace!.id ? data.workspace! : item)),
      );
      setMessage("已保存");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, name: string) {
    if (workspaces.length <= 1) return;
    const ok = await confirm({
      title: "删除工作空间",
      description: `删除「${name}」？空间内的页面也会一并删除，且无法恢复。`,
      confirmLabel: "删除",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const response = await fetch(
        `/api/workspaces/${id}?confirm=delete`,
        { method: "DELETE" },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "删除失败");
      setWorkspaces((list) => list.filter((item) => item.id !== id));
      setMessage("已删除工作空间");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    if (!newName.trim()) {
      setMessage("请输入空间名称");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const data = (await response.json()) as { workspace?: Workspace };
      if (!response.ok || !data.workspace) throw new Error("创建失败");
      setWorkspaces((list) => [...list, data.workspace!]);
      setNewName("");
      await select(data.workspace.id);
      setMessage("已创建并切换");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 pt-4">
      <div className="overflow-hidden rounded-[var(--lm-radius-card)] border border-line">
        {workspaces.map((workspace) => (
          <div
            key={workspace.id}
            className={cn(
              "flex w-full items-center gap-2 border-b border-line px-4 py-3 last:border-0 transition-colors",
              workspace.id === activeId ? "bg-surface" : "hover:bg-hover",
            )}
          >
            <button
              type="button"
              onClick={() => void select(workspace.id)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[var(--lm-radius-control)] bg-surface text-[15px]">
                {workspace.icon ? (
                  <PageIcon icon={workspace.icon} size={28} />
                ) : (
                  workspace.name.slice(0, 1)
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium text-ink">
                  {workspace.name}
                </span>
                <span className="block truncate text-[11.5px] text-faint">
                  {workspace.description || "没有简介"}
                </span>
              </span>
            </button>
            {workspace.id === activeId ? (
              <span className="shrink-0 text-[11px] text-muted">当前</span>
            ) : (
              <>
                <span className="shrink-0 text-[11px] text-accent">切换</span>
                {workspaces.length > 1 && (
                  <button
                    type="button"
                    onClick={() => void remove(workspace.id, workspace.name)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--lm-radius-control)] text-faint transition-colors hover:bg-danger/10 hover:text-danger"
                    title="删除空间"
                  >
                    <Trash size={14} />
                  </button>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      {active && <WorkspaceMembers workspaceId={active.id} />}

      {active && (
        <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
          <p className="text-[13.5px] font-medium text-ink">当前空间</p>
          <p className="mt-0.5 text-[12px] text-faint">
            名称、图标与简介会显示在左上角和空间切换菜单里
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
            <label className="col-span-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIconOpen(true)}
                className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-[var(--lm-radius-control)] border border-line bg-surface text-[20px]"
                title="设置图标"
              >
                {icon ? <PageIcon icon={icon} size={32} /> : "拾"}
              </button>
              <span className="text-[12px] text-muted">
                点击更换图标
                <span className="mt-0.5 block text-[11px] text-faint">
                  支持 emoji、线性图标与图片
                </span>
              </span>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] text-faint">名称</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="lm-field h-8 w-full px-2.5 text-[12.5px] outline-none"
              />
            </label>
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-[11.5px] text-faint">简介</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                placeholder="这个空间用来做什么？给未来的自己留一句说明。"
                className="lm-field w-full resize-none px-2.5 py-2 text-[12.5px] leading-relaxed outline-none placeholder:text-faint"
              />
            </label>
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={save}
              disabled={busy}
              className="h-8 whitespace-nowrap rounded-[var(--lm-radius-control)] lm-btn-accent px-3 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              保存
            </button>
          </div>
        </div>
      )}

      <div className="rounded-[var(--lm-radius-card)] border border-line p-4">
        <p className="text-[13.5px] font-medium text-ink">新建工作空间</p>
        <div className="mt-3 flex items-center gap-2">
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="空间名称"
            className="lm-field h-8 flex-1 px-2.5 text-[12.5px] outline-none placeholder:text-faint"
          />
          <button
            type="button"
            onClick={create}
            disabled={busy}
            className="h-8 shrink-0 whitespace-nowrap rounded-[var(--lm-radius-control)] lm-btn-accent px-3 text-[12.5px] font-medium transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            创建
          </button>
        </div>
      </div>

      {message && <p className="text-[11.5px] text-faint">{message}</p>}

      <IconPicker
        open={iconOpen}
        onClose={() => setIconOpen(false)}
        onChange={(next) => setIcon(next)}
      />
    </div>
  );
}

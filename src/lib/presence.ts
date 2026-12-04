import type { Account } from "@/lib/accounts";

export type PresenceCursor = {
  blockId: string;
  offset: number;
  end?: number;
};

export type PresenceViewer = {
  accountId: string;
  username: string;
  name: string;
  editing: boolean;
  cursor: PresenceCursor | null;
};

type Entry = PresenceViewer & { at: number };
type Store = Map<string, Map<string, Entry>>;

export const PRESENCE_TTL_MS = 45_000;

// 单实例内的短生命周期状态；重启即清空，符合“谁在线”的语义。
const store: Store = ((globalThis as { __sgPresence?: Store }).__sgPresence ??=
  new Map());

function prune(pageId: string, now: number): Map<string, Entry> {
  const page = store.get(pageId);
  if (!page) return new Map();
  for (const [accountId, entry] of page) {
    if (now - entry.at > PRESENCE_TTL_MS) page.delete(accountId);
  }
  if (page.size === 0) store.delete(pageId);
  return page;
}

/** Pass `undefined` for cursor to keep the previous one; `null` clears it. */
export function touchPresence(
  pageId: string,
  account: Pick<Account, "id" | "username" | "displayName">,
  editing: boolean,
  now = Date.now(),
  cursor: PresenceCursor | null | undefined = undefined,
): PresenceViewer[] {
  let page = store.get(pageId);
  if (!page) {
    page = new Map();
    store.set(pageId, page);
  }
  page.set(account.id, {
    accountId: account.id,
    username: account.username,
    name: account.displayName || account.username,
    editing,
    cursor: cursor === undefined ? page.get(account.id)?.cursor ?? null : cursor,
    at: now,
  });
  return listPresence(pageId, now);
}

export function leavePresence(pageId: string, accountId: string): void {
  const page = store.get(pageId);
  if (!page) return;
  page.delete(accountId);
  if (page.size === 0) store.delete(pageId);
}

export function listPresence(
  pageId: string,
  now = Date.now(),
): PresenceViewer[] {
  return [...prune(pageId, now).values()].map(
    ({ accountId, username, name, editing, cursor }) => ({
      accountId,
      username,
      name,
      editing,
      cursor,
    }),
  );
}

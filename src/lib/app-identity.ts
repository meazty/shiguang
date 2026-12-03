import { getDb } from "@/lib/db";
import { getAccountSetting, getAccountSettingAsync, setAccountSetting } from "@/lib/account-settings";
import { getAsyncDbAdapter } from "@/lib/db/client";

export type AppIdentity = {
  name: string;
  logo: string | null;
  description: string;
};

const KEY = "app_identity";

export const DEFAULT_APP_IDENTITY: AppIdentity = {
  name: "拾光",
  logo: null,
  description: "把散落的片刻收进一页纸",
};

export function readAppIdentity(accountId?: string): AppIdentity {
  if (accountId) {
    const scoped = getAccountSetting(accountId, KEY);
    if (scoped) {
      try {
        return {
          ...DEFAULT_APP_IDENTITY,
          ...(JSON.parse(scoped) as Partial<AppIdentity>),
        };
      } catch {
        /* fall through */
      }
    }
  }
  try {
    const row = getDb()
      .prepare("SELECT value FROM meta WHERE key = ?")
      .get(KEY) as { value?: string } | undefined;
    if (!row?.value) return { ...DEFAULT_APP_IDENTITY };
    return {
      ...DEFAULT_APP_IDENTITY,
      ...(JSON.parse(row.value) as Partial<AppIdentity>),
    };
  } catch {
    return { ...DEFAULT_APP_IDENTITY };
  }
}

export function writeAppIdentity(patch: Partial<AppIdentity>): AppIdentity {
  const next = { ...readAppIdentity(), ...patch };
  getDb()
    .prepare(
      "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    )
    .run(KEY, JSON.stringify(next));
  return next;
}

export async function asyncWriteAppIdentity(
  patch: Partial<AppIdentity>,
): Promise<AppIdentity> {
  const current = await asyncReadAppIdentity();
  const next = { ...current, ...patch };
  await getAsyncDbAdapter().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [KEY, JSON.stringify(next)],
  );
  return next;
}

export async function asyncReadAppIdentity(
  accountId?: string,
): Promise<AppIdentity> {
  if (accountId) {
    const scoped = await getAccountSettingAsync(accountId, KEY);
    if (scoped) {
      try {
        return {
          ...DEFAULT_APP_IDENTITY,
          ...(JSON.parse(scoped) as Partial<AppIdentity>),
        };
      } catch {
        /* fall through */
      }
    }
  }
  const row = await getAsyncDbAdapter().get<{ value?: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [KEY],
  );
  if (!row?.value) return { ...DEFAULT_APP_IDENTITY };
  try {
    return {
      ...DEFAULT_APP_IDENTITY,
      ...(JSON.parse(row.value) as Partial<AppIdentity>),
    };
  } catch {
    return { ...DEFAULT_APP_IDENTITY };
  }
}
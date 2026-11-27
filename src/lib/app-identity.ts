import { getDb } from "@/lib/db";
import { getAccountSetting, setAccountSetting } from "@/lib/account-settings";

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

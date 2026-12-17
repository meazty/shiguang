import crypto from "node:crypto";
import { nowIso } from "./db";
import { getAsyncDbAdapter } from "@/lib/db/client";

export const TRIAL_DAYS = 7;
export const TRIAL_SEATS = 3;
export const FREE_SEATS = 1;

const DAY_MS = 24 * 60 * 60 * 1000;
const TOKEN_PATTERN = /^SGL1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/;
const ED25519_SPKI_PREFIX = Buffer.from(
  "302a300506032b6570032100",
  "hex",
);
const BUILT_IN_LICENSE_PUBLIC_KEY =
  "MCowBQYDK2VwAyEACxUgQvaDOKjhIJU6l6kmC7vpgYhEVr8dKhUZPRj_8fY";

export const ENTITLEMENT_FEATURES = [
  "ai.advanced",
  "remote_backup",
  "sync",
  "audit",
] as const;

export type EntitlementFeature = (typeof ENTITLEMENT_FEATURES)[number];
export type EntitlementState = "uninitialized" | "trial" | "licensed" | "expired";
export type EntitlementPlan = "free" | "trial" | "pro" | "team";
export type LicensedPlan = "pro" | "team";

export const PLAN_LABELS: Record<EntitlementPlan, string> = {
  free: "免费版",
  trial: "试用版",
  pro: "Pro",
  team: "Team",
};

export const FEATURE_LABELS: Record<EntitlementFeature, string> = {
  "ai.advanced": "AI 深度问答与回顾",
  remote_backup: "云端备份",
  sync: "页面同步",
  audit: "审计日志",
};

const PLAN_FEATURES: Record<EntitlementPlan, EntitlementFeature[]> = {
  free: [],
  trial: [...ENTITLEMENT_FEATURES],
  pro: [...ENTITLEMENT_FEATURES],
  team: [...ENTITLEMENT_FEATURES],
};

const DEFAULT_LICENSE_SEATS: Record<LicensedPlan, number> = {
  pro: 3,
  team: 20,
};

type LicensePayload = {
  v: 1;
  id: string | null;
  instance: string;
  plan: LicensedPlan;
  seats: number;
  customer: string;
  issuedAt: string | null;
  expiresAt: string | null;
};

export type LicenseInfo = {
  valid: boolean;
  plan: LicensedPlan | null;
  planLabel: string | null;
  seats: number | null;
  customer: string;
  issuedAt: string | null;
  expiresAt: string | null;
  error: string | null;
};

export type EntitlementStatus = {
  instanceId: string;
  state: EntitlementState;
  plan: EntitlementPlan;
  planLabel: string;
  features: EntitlementFeature[];
  seats: number;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  trialDaysLeft: number | null;
  license: LicenseInfo | null;
  licenseConfigured: boolean;
  serverTime: string;
};

type VerifyResult =
  | { valid: true; payload: LicensePayload }
  | { valid: false; error: string };

function metaDb() {
  return getAsyncDbAdapter();
}

async function readMeta(key: string): Promise<string | null> {
  const row = await metaDb().get<{ value?: unknown }>(
    "SELECT value FROM meta WHERE key = ?",
    [key],
  );
  return row?.value == null ? null : String(row.value);
}

async function writeMetaIfAbsent(key: string, value: string): Promise<void> {
  await metaDb().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING",
    [key, value],
  );
}

async function writeMeta(key: string, value: string): Promise<void> {
  await metaDb().run(
    "INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    [key, value],
  );
}

export async function getInstanceIdAsync(): Promise<string> {
  const existing = await readMeta("instance_id");
  if (existing) return existing;
  const generated = crypto.randomUUID();
  await writeMetaIfAbsent("instance_id", generated);
  return (await readMeta("instance_id")) ?? generated;
}

async function ensureTrialStartedAsync(): Promise<string | null> {
  const existing = await readMeta("trial_started_at");
  if (existing) return existing;
  const owner = await metaDb().get<{ ok?: unknown }>(
    "SELECT 1 AS ok FROM accounts WHERE role = 'owner' LIMIT 1",
  );
  if (!owner?.ok) return null;
  const startedAt = nowIso();
  await writeMetaIfAbsent("trial_started_at", startedAt);
  return (await readMeta("trial_started_at")) ?? startedAt;
}

function parseDate(value: string | null): number | null {
  if (!value) return null;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : null;
}

function trialWindow(startedAt: string | null): {
  endsAt: string | null;
  endsAtMs: number | null;
} {
  const startMs = parseDate(startedAt);
  if (startMs == null) return { endsAt: null, endsAtMs: null };
  const endsAtMs = startMs + TRIAL_DAYS * DAY_MS;
  return { endsAt: new Date(endsAtMs).toISOString(), endsAtMs };
}

function licensePublicKey(): crypto.KeyObject | null {
  const raw =
    process.env.SHIGUANG_LICENSE_PUBLIC_KEY?.trim() ||
    BUILT_IN_LICENSE_PUBLIC_KEY;
  try {
    if (raw.includes("BEGIN")) {
      return crypto.createPublicKey(raw.replace(/\\n/g, "\n"));
    }
    const compact = raw.replace(/\s+/g, "");
    const der = Buffer.from(
      compact.replace(/-/g, "+").replace(/_/g, "/"),
      "base64",
    );
    if (der.length === 32) {
      return crypto.createPublicKey({
        key: Buffer.concat([ED25519_SPKI_PREFIX, der]),
        format: "der",
        type: "spki",
      });
    }
    if (der.length === 44) {
      return crypto.createPublicKey({
        key: der,
        format: "der",
        type: "spki",
      });
    }
    return null;
  } catch {
    return null;
  }
}

export function licenseKeyConfigured(): boolean {
  return licensePublicKey() !== null;
}

function stringField(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function verifyLicenseToken(token: string, instanceId: string): VerifyResult {
  const match = token.trim().match(TOKEN_PATTERN);
  if (!match) {
    return { valid: false, error: "许可证格式不正确" };
  }
  const [, payloadSegment, signatureSegment] = match;
  const key = licensePublicKey();
  if (!key) {
    return {
      valid: false,
      error: "服务器许可证公钥配置无效（SHIGUANG_LICENSE_PUBLIC_KEY）",
    };
  }

  let payloadBytes: Buffer;
  let signature: Buffer;
  try {
    payloadBytes = Buffer.from(payloadSegment, "base64url");
    signature = Buffer.from(signatureSegment, "base64url");
  } catch {
    return { valid: false, error: "许可证内容无法解析" };
  }

  if (!crypto.verify(null, payloadBytes, key, signature)) {
    return { valid: false, error: "许可证签名无效" };
  }

  let parsed: Record<string, unknown>;
  try {
    const value = JSON.parse(payloadBytes.toString("utf8")) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { valid: false, error: "许可证内容无法解析" };
    }
    parsed = value as Record<string, unknown>;
  } catch {
    return { valid: false, error: "许可证内容无法解析" };
  }

  if (parsed.v !== 1) {
    return { valid: false, error: "许可证版本不受支持" };
  }
  const instance = stringField(parsed.instance, 200);
  if (!instance) {
    return { valid: false, error: "许可证缺少实例 ID" };
  }
  if (instance !== instanceId) {
    return { valid: false, error: "许可证不属于当前实例" };
  }

  const plan = parsed.plan === "pro" || parsed.plan === "team" ? parsed.plan : null;
  if (!plan) {
    return { valid: false, error: "许可证版本类型无效" };
  }

  const rawSeats = Number(parsed.seats);
  const seats =
    Number.isInteger(rawSeats) && rawSeats > 0
      ? Math.min(rawSeats, 10_000)
      : DEFAULT_LICENSE_SEATS[plan];

  const issuedAt = stringField(parsed.issuedAt, 40) || null;
  const expiresAt = stringField(parsed.expiresAt, 40) || null;
  if (issuedAt && parseDate(issuedAt) == null) {
    return { valid: false, error: "许可证签发时间无效" };
  }
  if (expiresAt) {
    const expiresAtMs = parseDate(expiresAt);
    if (expiresAtMs == null) {
      return { valid: false, error: "许可证有效期无效" };
    }
    if (Date.now() >= expiresAtMs) {
      return { valid: false, error: "许可证已过期" };
    }
  }

  return {
    valid: true,
    payload: {
      v: 1,
      id: stringField(parsed.id, 120) || null,
      instance,
      plan,
      seats,
      customer: stringField(parsed.customer, 120),
      issuedAt,
      expiresAt,
    },
  };
}

function licenseInfoFrom(result: VerifyResult): LicenseInfo {
  if (!result.valid) {
    return {
      valid: false,
      plan: null,
      planLabel: null,
      seats: null,
      customer: "",
      issuedAt: null,
      expiresAt: null,
      error: result.error,
    };
  }
  const { payload } = result;
  return {
    valid: true,
    plan: payload.plan,
    planLabel: PLAN_LABELS[payload.plan],
    seats: payload.seats,
    customer: payload.customer,
    issuedAt: payload.issuedAt,
    expiresAt: payload.expiresAt,
    error: null,
  };
}

export async function asyncReadEntitlement(): Promise<EntitlementStatus> {
  const instanceId = await getInstanceIdAsync();
  const token = await readMeta("license_token");
  const license = token
    ? licenseInfoFrom(verifyLicenseToken(token, instanceId))
    : null;
  const trialStartedAt = await ensureTrialStartedAsync();
  const { endsAt, endsAtMs } = trialWindow(trialStartedAt);
  const now = Date.now();
  const licenseValid = license?.valid === true;

  let state: EntitlementState;
  let plan: EntitlementPlan;
  let seats: number;
  let trialDaysLeft: number | null = null;

  if (licenseValid && license.plan) {
    state = "licensed";
    plan = license.plan;
    seats = license.seats ?? DEFAULT_LICENSE_SEATS[license.plan];
  } else if (endsAtMs != null && now < endsAtMs) {
    state = "trial";
    plan = "trial";
    seats = TRIAL_SEATS;
    trialDaysLeft = Math.max(1, Math.ceil((endsAtMs - now) / DAY_MS));
  } else if (trialStartedAt) {
    state = "expired";
    plan = "free";
    seats = FREE_SEATS;
    trialDaysLeft = 0;
  } else {
    state = "uninitialized";
    plan = "free";
    seats = FREE_SEATS;
  }

  return {
    instanceId,
    state,
    plan,
    planLabel: PLAN_LABELS[plan],
    features: [...PLAN_FEATURES[plan]],
    seats,
    trialStartedAt,
    trialEndsAt: endsAt,
    trialDaysLeft,
    license,
    licenseConfigured: licenseKeyConfigured(),
    serverTime: new Date(now).toISOString(),
  };
}

export async function asyncHasFeature(
  feature: EntitlementFeature,
): Promise<boolean> {
  const status = await asyncReadEntitlement();
  return status.features.includes(feature);
}

export async function denyEntitlementAsync(
  feature: EntitlementFeature,
): Promise<Response | null> {
  const status = await asyncReadEntitlement();
  if (status.features.includes(feature)) return null;
  const error =
    status.state === "expired"
      ? "试用已结束，此功能需要激活许可证"
      : "此功能需要激活许可证或有效的试用";
  return Response.json(
    {
      error,
      code: "ENTITLEMENT_REQUIRED",
      feature,
      state: status.state,
    },
    { status: 403 },
  );
}

async function seatUsageAsync(): Promise<number> {
  const row = await metaDb().get<{ n?: unknown }>(
    "SELECT COUNT(*) AS n FROM accounts WHERE disabled_at IS NULL",
  );
  return Number(row?.n ?? 0);
}

export async function asyncSeatUsage(): Promise<number> {
  return seatUsageAsync();
}

/** Seats count enabled accounts, including the owner. */
export async function denyNewSeatAsync(): Promise<Response | null> {
  const status = await asyncReadEntitlement();
  const used = await seatUsageAsync();
  if (used < status.seats) return null;

  return Response.json(
    {
      error: `当前方案最多支持 ${status.seats} 个账号席位，请激活许可证、禁用或删除其他账号`,
      code: "ENTITLEMENT_SEAT_LIMIT",
      seats: status.seats,
      used,
    },
    { status: 403 },
  );
}

export async function asyncActivateLicense(
  token: string,
): Promise<{ ok: true; status: EntitlementStatus } | { ok: false; error: string }> {
  const normalized = token.replace(/\s+/g, "");
  if (!normalized) return { ok: false, error: "请粘贴许可证" };
  if (normalized.length > 16_384) {
    return { ok: false, error: "许可证内容过长" };
  }
  const instanceId = await getInstanceIdAsync();
  const result = verifyLicenseToken(normalized, instanceId);
  if (!result.valid) return { ok: false, error: result.error };
  await writeMeta("license_token", normalized);
  return { ok: true, status: await asyncReadEntitlement() };
}

export async function asyncDeactivateLicense(): Promise<EntitlementStatus> {
  await metaDb().run("DELETE FROM meta WHERE key = 'license_token'");
  return asyncReadEntitlement();
}

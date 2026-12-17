import crypto from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

type Adapter = {
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
};

type Entitlement = typeof import("@/lib/entitlement");

const DAY = 24 * 60 * 60 * 1000;
let dir = "";
let db: Adapter;
let ent: Entitlement;
let privateKey: crypto.KeyObject;

function iso(offsetDays: number): string {
  return new Date(Date.now() + offsetDays * DAY).toISOString();
}

function sign(payload: Record<string, unknown>, key = privateKey): string {
  const payloadBytes = Buffer.from(JSON.stringify(payload));
  const body = payloadBytes.toString("base64url");
  const signature = crypto
    .sign(null, payloadBytes, key)
    .toString("base64url");
  return `SGL1.${body}.${signature}`;
}

async function addOwner(): Promise<void> {
  await db.run(
    "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at) VALUES ('owner-1', 'owner', 'Owner', 'x', 'x', 'owner', ?)",
    [new Date().toISOString()],
  );
}

async function setTrialStartedAt(value: string): Promise<void> {
  await db.run("UPDATE meta SET value = ? WHERE key = 'trial_started_at'", [
    value,
  ]);
}

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "shiguang-entitlement-"));
  process.env.SHIGUANG_DB = path.join(dir, "shiguang.db");
  delete process.env.DATABASE_URL;
  delete process.env.SHIGUANG_DB_PROVIDER;
  delete process.env.SHIGUANG_PG_ENABLE;
  const pair = crypto.generateKeyPairSync("ed25519");
  privateKey = pair.privateKey;
  process.env.SHIGUANG_LICENSE_PUBLIC_KEY = pair.publicKey
    .export({ type: "spki", format: "pem" })
    .toString();
  const { getAsyncDbAdapter } = await import("@/lib/db/client");
  db = getAsyncDbAdapter() as unknown as Adapter;
  ent = await import("@/lib/entitlement");
});

afterAll(() => {
  delete process.env.SHIGUANG_LICENSE_PUBLIC_KEY;
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* Windows file locks are best-effort */
  }
});

describe("entitlement", () => {
  it("stays uninitialized until an owner exists", async () => {
    const status = await ent.asyncReadEntitlement();
    expect(status.state).toBe("uninitialized");
    expect(status.trialStartedAt).toBeNull();
    expect(status.seats).toBe(1);
    expect(status.features).toEqual([]);
    expect(status.instanceId).toMatch(/[0-9a-f-]{36}/);
    expect(status.licenseConfigured).toBe(true);
  });

  it("starts a 7-day trial when the owner exists", async () => {
    await addOwner();
    const status = await ent.asyncReadEntitlement();
    expect(status.state).toBe("trial");
    expect(status.plan).toBe("trial");
    expect(status.trialDaysLeft).toBe(7);
    expect(ent.TRIAL_SEATS).toBe(3);
    expect(status.seats).toBe(3);
    expect(status.features).toEqual(
      expect.arrayContaining(["ai.advanced", "remote_backup", "sync", "audit"]),
    );
    expect(status.trialStartedAt).not.toBeNull();
    expect(status.trialEndsAt).not.toBeNull();

    expect(await ent.denyNewSeatAsync()).toBeNull();
    for (const id of ["trial-member-1", "trial-member-2"]) {
      await db.run(
        "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at) VALUES (?, ?, ?, 'x', 'x', 'member', ?)",
        [id, id, id, new Date().toISOString()],
      );
    }
    expect(await ent.asyncSeatUsage()).toBe(3);
    const full = await ent.denyNewSeatAsync();
    expect(full?.status).toBe(403);
    await db.run(
      "DELETE FROM accounts WHERE id IN ('trial-member-1', 'trial-member-2')",
    );
    expect(await ent.asyncSeatUsage()).toBe(1);
  });

  it("activates a signed license for this instance", async () => {
    const current = await ent.asyncReadEntitlement();
    const token = sign({
      v: 1,
      id: "lic-1",
      instance: current.instanceId,
      plan: "pro",
      seats: 3,
      customer: "Acme",
      issuedAt: iso(-1),
      expiresAt: iso(365),
    });
    const result = await ent.asyncActivateLicense(token);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.status.state).toBe("licensed");
    expect(result.status.plan).toBe("pro");
    expect(result.status.seats).toBe(3);
    expect(result.status.license?.valid).toBe(true);
    expect(result.status.license?.customer).toBe("Acme");
    expect(result.status.features).toContain("sync");
  });

  it("rejects licenses with a bad signature, wrong instance, or expiry", async () => {
    const current = await ent.asyncReadEntitlement();
    const other = crypto.generateKeyPairSync("ed25519");
    const base = {
      v: 1,
      instance: current.instanceId,
      plan: "pro",
      seats: 3,
      issuedAt: iso(-1),
      expiresAt: iso(365),
    };

    const wrongSignature = await ent.asyncActivateLicense(
      sign(base, other.privateKey),
    );
    expect(wrongSignature.ok).toBe(false);
    if (!wrongSignature.ok) {
      expect(wrongSignature.error).toContain("签名");
    }

    const wrongInstance = await ent.asyncActivateLicense(
      sign({ ...base, instance: "another-instance" }),
    );
    expect(wrongInstance.ok).toBe(false);
    if (!wrongInstance.ok) {
      expect(wrongInstance.error).toContain("不属于当前实例");
    }

    const expired = await ent.asyncActivateLicense(
      sign({ ...base, expiresAt: iso(-1) }),
    );
    expect(expired.ok).toBe(false);
    if (!expired.ok) {
      expect(expired.error).toContain("过期");
    }

    const validToken = sign(base);
    const [prefix, , signature] = validToken.split(".");
    const tampered = `${prefix}.${Buffer.from(
      JSON.stringify({ ...base, plan: "team", seats: 999 }),
    ).toString("base64url")}.${signature}`;
    const tamperedResult = await ent.asyncActivateLicense(tampered);
    expect(tamperedResult.ok).toBe(false);
    if (!tamperedResult.ok) {
      expect(tamperedResult.error).toContain("签名");
    }

    const malformed = `${prefix}.${Buffer.from("{not-json").toString(
      "base64url",
    )}.${signature}`;
    const malformedResult = await ent.asyncActivateLicense(malformed);
    expect(malformedResult.ok).toBe(false);
    if (!malformedResult.ok) {
      expect(malformedResult.error).toContain("签名");
    }

    const stillLicensed = await ent.asyncReadEntitlement();
    expect(stillLicensed.state).toBe("licensed");
    expect(stillLicensed.license?.customer).toBe("Acme");
  });

  it("uses the plan default seats when the payload omits seats", async () => {
    const current = await ent.asyncReadEntitlement();
    const pro = await ent.asyncActivateLicense(
      sign({
        v: 1,
        instance: current.instanceId,
        plan: "pro",
        issuedAt: iso(-1),
        expiresAt: iso(365),
      }),
    );
    expect(pro.ok).toBe(true);
    if (pro.ok) {
      expect(pro.status.seats).toBe(3);
    }

    const token = sign({
      v: 1,
      instance: current.instanceId,
      plan: "team",
      issuedAt: iso(-1),
      expiresAt: iso(365),
    });
    const result = await ent.asyncActivateLicense(token);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.status.seats).toBe(20);
      expect(result.status.planLabel).toBe("Team");
    }
  });

  it("falls back to the trial after the license is removed", async () => {
    const status = await ent.asyncDeactivateLicense();
    expect(status.state).toBe("trial");
    expect(status.seats).toBe(ent.TRIAL_SEATS);
    expect(status.license).toBeNull();
  });

  it("expires to free core features and denies premium APIs", async () => {
    await setTrialStartedAt(iso(-31));
    const status = await ent.asyncReadEntitlement();
    expect(status.state).toBe("expired");
    expect(status.plan).toBe("free");
    expect(status.seats).toBe(1);
    expect(status.features).toEqual([]);

    const denied = await ent.denyEntitlementAsync("sync");
    expect(denied).not.toBeNull();
    expect(denied?.status).toBe(403);
    const body = (await denied!.json()) as {
      code?: string;
      feature?: string;
    };
    expect(body.code).toBe("ENTITLEMENT_REQUIRED");
    expect(body.feature).toBe("sync");

    const notices = await import("@/lib/notifications-async");
    await notices.asyncEnsureTrialExpiredNotice("owner-1");
    const list = await notices.asyncListNotifications(10, "owner-1");
    const notice = list.find((item) => item.url === "settings:license");
    expect(notice?.title).toContain("试用已结束");
    await notices.asyncEnsureTrialExpiredNotice("owner-1");
    expect(
      (await notices.asyncListNotifications(10, "owner-1")).filter(
        (item) => item.url === "settings:license",
      ),
    ).toHaveLength(1);
    await notices.asyncMarkNotification(notice!.id, "delete", 10, "owner-1");
    await notices.asyncEnsureTrialExpiredNotice("owner-1");
    expect(
      (await notices.asyncListNotifications(10, "owner-1")).filter(
        (item) => item.url === "settings:license",
      ),
    ).toHaveLength(0);
  });

  it("restores premium features when a license is activated after expiry", async () => {
    const current = await ent.asyncReadEntitlement();
    const token = sign({
      v: 1,
      instance: current.instanceId,
      plan: "pro",
      seats: 2,
      issuedAt: iso(-1),
      expiresAt: iso(30),
    });
    const result = await ent.asyncActivateLicense(token);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.status.state).toBe("licensed");
    }
    expect(await ent.denyEntitlementAsync("sync")).toBeNull();
  });

  it("limits new account seats and frees disabled accounts", async () => {
    await ent.asyncDeactivateLicense();
    expect(await ent.asyncSeatUsage()).toBe(1);

    const denied = await ent.denyNewSeatAsync();
    expect(denied).not.toBeNull();
    expect(denied?.status).toBe(403);
    const body = (await denied!.json()) as {
      code?: string;
      seats?: number;
      used?: number;
    };
    expect(body.code).toBe("ENTITLEMENT_SEAT_LIMIT");
    expect(body.seats).toBe(1);
    expect(body.used).toBe(1);

    const current = await ent.asyncReadEntitlement();
    const token = sign({
      v: 1,
      instance: current.instanceId,
      plan: "pro",
      seats: 2,
      issuedAt: iso(-1),
      expiresAt: iso(30),
    });
    const activated = await ent.asyncActivateLicense(token);
    expect(activated.ok).toBe(true);
    expect(await ent.denyNewSeatAsync()).toBeNull();

    await db.run(
      "INSERT INTO accounts (id, username, display_name, password_hash, salt, role, created_at) VALUES ('member-2', 'member-2', 'Member', 'x', 'x', 'member', ?)",
      [new Date().toISOString()],
    );
    expect(await ent.asyncSeatUsage()).toBe(2);
    const full = await ent.denyNewSeatAsync();
    expect(full).not.toBeNull();
    expect(full?.status).toBe(403);

    await db.run("UPDATE accounts SET disabled_at = ? WHERE id = 'member-2'", [
      new Date().toISOString(),
    ]);
    expect(await ent.asyncSeatUsage()).toBe(1);
    expect(await ent.denyNewSeatAsync()).toBeNull();
  });
});

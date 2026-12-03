import { describe, expect, it } from "vitest";
import { shouldPullRemoteSync } from "@/lib/remote-sync";

const base = {
  remoteAt: "2026-12-03T10:00:00.000Z",
  baseAt: "2026-12-03T09:59:00.000Z",
  dirty: false,
  saving: false,
  conflicted: false,
};

describe("shouldPullRemoteSync", () => {
  it("pulls when the server has a newer version and the editor is idle", () => {
    expect(shouldPullRemoteSync(base)).toBe(true);
  });

  it("ignores the version we already based on", () => {
    expect(
      shouldPullRemoteSync({ ...base, baseAt: base.remoteAt }),
    ).toBe(false);
  });

  it("never pulls over unsynced local edits", () => {
    expect(shouldPullRemoteSync({ ...base, dirty: true })).toBe(false);
  });

  it("does not pull while a save is in flight", () => {
    expect(shouldPullRemoteSync({ ...base, saving: true })).toBe(false);
  });

  it("waits while a manual conflict needs user resolution", () => {
    expect(shouldPullRemoteSync({ ...base, conflicted: true })).toBe(false);
  });

  it("does nothing when the server version is unknown", () => {
    expect(shouldPullRemoteSync({ ...base, remoteAt: null })).toBe(false);
  });
});

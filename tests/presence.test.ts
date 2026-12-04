import { describe, expect, it } from "vitest";
import {
  leavePresence,
  listPresence,
  PRESENCE_TTL_MS,
  touchPresence,
} from "@/lib/presence";

const account = (id: string, name = "") => ({
  id,
  username: id,
  displayName: name,
});

describe("presence", () => {
  it("records a viewer and returns it", () => {
    const viewers = touchPresence("page-a", account("u1", "小明"), false, 1000);
    expect(viewers).toEqual([
      {
        accountId: "u1",
        username: "u1",
        name: "小明",
        editing: false,
        cursor: null,
      },
    ]);
  });

  it("keeps the cursor when a heartbeat omits it and clears it on null", () => {
    touchPresence("page-f", account("u1"), true, 1000, {
      blockId: "b1",
      offset: 3,
    });
    let viewers = touchPresence("page-f", account("u1"), true, 2000);
    expect(viewers[0]?.cursor).toEqual({ blockId: "b1", offset: 3 });
    viewers = touchPresence("page-f", account("u1"), true, 3000, null);
    expect(viewers[0]?.cursor).toBeNull();
  });

  it("replaces the cursor on a new update", () => {
    touchPresence("page-g", account("u1"), true, 1000, {
      blockId: "b1",
      offset: 1,
    });
    const viewers = touchPresence("page-g", account("u1"), true, 1500, {
      blockId: "b2",
      offset: 2,
      end: 5,
    });
    expect(viewers[0]?.cursor).toEqual({ blockId: "b2", offset: 2, end: 5 });
  });

  it("updates the same account instead of duplicating it", () => {
    touchPresence("page-b", account("u1"), false, 1000);
    const viewers = touchPresence("page-b", account("u1"), true, 2000);
    expect(viewers).toHaveLength(1);
    expect(viewers[0]?.editing).toBe(true);
  });

  it("falls back to the username when no display name is set", () => {
    const viewers = touchPresence("page-c", account("alice"), false, 1000);
    expect(viewers[0]?.name).toBe("alice");
  });

  it("drops viewers older than the ttl", () => {
    touchPresence("page-d", account("u1"), false, 1000);
    expect(listPresence("page-d", 1000 + PRESENCE_TTL_MS)).toHaveLength(1);
    expect(listPresence("page-d", 1000 + PRESENCE_TTL_MS + 1)).toHaveLength(0);
  });

  it("removes a viewer on leave", () => {
    touchPresence("page-e", account("u1"), false, 1000);
    touchPresence("page-e", account("u2"), true, 1000);
    leavePresence("page-e", "u1");
    const viewers = listPresence("page-e", 1000);
    expect(viewers.map((viewer) => viewer.accountId)).toEqual(["u2"]);
  });
});

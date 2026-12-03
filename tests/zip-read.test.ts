import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { createZip } from "@/lib/zip";
import { readZip } from "@/lib/zip-read";

function deflatedZip(name: string, data: Buffer): Buffer {
  const compressed = zlib.deflateRawSync(data);
  const nameBytes = Buffer.from(name, "utf8");
  const localSize = 30 + nameBytes.length + compressed.length;
  const centralSize = 46 + nameBytes.length;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0x0800, 8);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(compressed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(nameBytes.length, 28);
  central.writeUInt32LE(0, 42);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(localSize, 16);
  return Buffer.concat([local, nameBytes, compressed, central, nameBytes, end]);
}

describe("readZip", () => {
  it("round-trips archives produced by createZip", () => {
    const archive = readZip(
      createZip([{ name: "a.md", data: Buffer.from("hello") }]),
    );
    expect(archive.get("a.md")?.toString()).toBe("hello");
  });

  it("rejects too many entries before allocating", () => {
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(6000, 10);
    expect(() => readZip(end)).toThrow("ZIP 条目过多");
  });

  it("rejects an entry that inflates past the per-entry limit", () => {
    const huge = Buffer.alloc(65 * 1024 * 1024);
    expect(() => readZip(deflatedZip("bomb.bin", huge))).toThrow(
      "ZIP 解压内容超过限制",
    );
  });
});

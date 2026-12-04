import zlib from "node:zlib";

export type ZipArchive = Map<string, Buffer>;

const MAX_ENTRIES = 5000;
const MAX_ENTRY_BYTES = 64 * 1024 * 1024;
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;

function findEnd(buffer: Buffer): number {
  for (let offset = buffer.length - 22; offset >= 0; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) return offset;
  }
  return -1;
}

/** Read a ZIP archive produced by this app (store or deflate entries). */
export function readZip(buffer: Buffer): ZipArchive {
  const end = findEnd(buffer);
  if (end < 0) throw new Error("不是有效的 ZIP 文件");
  const count = buffer.readUInt16LE(end + 10);
  if (count > MAX_ENTRIES) throw new Error("ZIP 条目过多");
  const centralOffset = buffer.readUInt32LE(end + 16);
  const entries: ZipArchive = new Map();
  let cursor = centralOffset;
  let totalBytes = 0;

  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > buffer.length) throw new Error("ZIP 文件已损坏");
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer
      .subarray(cursor + 46, cursor + 46 + nameLength)
      .toString("utf8");

    if (localOffset + 30 > buffer.length) throw new Error("ZIP 文件已损坏");
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataOffset =
      localOffset + 30 + localNameLength + localExtraLength;
    if (dataOffset + compressedSize > buffer.length) {
      throw new Error("ZIP 文件已损坏");
    }
    const compressed = buffer.subarray(
      dataOffset,
      dataOffset + compressedSize,
    );
    let data: Buffer;
    try {
      data =
        method === 8
          ? zlib.inflateRawSync(compressed, {
              maxOutputLength: MAX_ENTRY_BYTES,
            })
          : Buffer.from(compressed);
    } catch {
      throw new Error("ZIP 解压内容超过限制");
    }
    if (data.byteLength > MAX_ENTRY_BYTES) {
      throw new Error("ZIP 单个条目超过限制");
    }
    totalBytes += data.byteLength;
    if (totalBytes > MAX_TOTAL_BYTES) {
      throw new Error("ZIP 解压总大小超过限制");
    }
    entries.set(name, data);

    cursor += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

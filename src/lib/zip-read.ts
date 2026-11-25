import zlib from "node:zlib";

export type ZipArchive = Map<string, Buffer>;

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
  const centralOffset = buffer.readUInt32LE(end + 16);
  const entries: ZipArchive = new Map();
  let cursor = centralOffset;

  for (let index = 0; index < count; index += 1) {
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

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataOffset =
      localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(
      dataOffset,
      dataOffset + compressedSize,
    );
    entries.set(
      name,
      method === 8 ? zlib.inflateRawSync(compressed) : Buffer.from(compressed),
    );

    cursor += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

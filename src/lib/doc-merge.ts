type Block = Record<string, unknown>;

export type MergeOutcome<T> = {
  blocks: T[];
  conflicts: string[];
};

const isObject = (value: unknown): value is Block =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** 与序列化顺序无关的深比较。 */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  if (isObject(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function eq(left: unknown, right: unknown): boolean {
  return stableStringify(left) === stableStringify(right);
}

function ownOf(block: Block): Block {
  const { children: _children, ...rest } = block;
  return rest;
}

function keyOf(block: unknown, index: number): string {
  if (isObject(block) && typeof block.id === "string" && block.id) {
    return `id:${block.id}`;
  }
  return `pos:${index}`;
}

function childrenOf(block: Block | undefined): unknown[] {
  return block && Array.isArray(block.children) ? block.children : [];
}

function labelFor(key: string): string {
  return key.startsWith("id:") ? key.slice(3) : key;
}

type Entry = { key: string; block: unknown };

function mergeBlock(
  base: Block,
  local: Block,
  remote: Block,
  conflicts: string[],
  label: string,
): Block {
  const localOwn = ownOf(local);
  const remoteOwn = ownOf(remote);
  const baseOwn = ownOf(base);
  let own: Block;
  if (eq(localOwn, remoteOwn)) {
    own = localOwn;
  } else if (eq(localOwn, baseOwn)) {
    own = remoteOwn;
  } else if (eq(remoteOwn, baseOwn)) {
    own = localOwn;
  } else {
    own = localOwn;
    conflicts.push(label);
  }
  const baseChildren = childrenOf(base);
  const localChildren = childrenOf(local);
  const remoteChildren = childrenOf(remote);
  const keepChildren =
    "children" in local ||
    "children" in remote ||
    localChildren.length > 0 ||
    remoteChildren.length > 0;
  if (!keepChildren) return own;
  return {
    ...own,
    children: mergeSequences(baseChildren, localChildren, remoteChildren, conflicts),
  };
}

function mergeSequences(
  base: unknown[],
  local: unknown[],
  remote: unknown[],
  conflicts: string[],
): unknown[] {
  const baseMap = new Map<string, Block>();
  base.forEach((block, index) => {
    if (isObject(block)) baseMap.set(keyOf(block, index), block);
  });
  const remoteMap = new Map<string, Block>();
  remote.forEach((block, index) => {
    if (isObject(block)) remoteMap.set(keyOf(block, index), block);
  });
  const localKeys = new Set(local.map((block, index) => keyOf(block, index)));

  const out: Entry[] = [];
  const placed = new Set<string>();
  const push = (key: string, block: unknown) => {
    out.push({ key, block });
    placed.add(key);
  };

  local.forEach((localBlock, index) => {
    const key = keyOf(localBlock, index);
    if (placed.has(key)) return;
    if (!isObject(localBlock)) {
      push(key, localBlock);
      return;
    }
    const baseBlock = baseMap.get(key);
    const remoteBlock = remoteMap.get(key);
    if (!baseBlock) {
      push(key, localBlock);
      return;
    }
    if (!remoteBlock) {
      if (!eq(localBlock, baseBlock)) {
        conflicts.push(labelFor(key));
        push(key, localBlock);
      }
      return;
    }
    const localChanged = !eq(localBlock, baseBlock);
    const remoteChanged = !eq(remoteBlock, baseBlock);
    if (!remoteChanged) {
      push(key, localBlock);
      return;
    }
    if (!localChanged) {
      push(key, remoteBlock);
      return;
    }
    push(key, mergeBlock(baseBlock, localBlock, remoteBlock, conflicts, labelFor(key)));
  });

  // 远端新增的块：按远端顺序插到最近的已存在前邻之后。
  remote.forEach((remoteBlock, index) => {
    const key = keyOf(remoteBlock, index);
    if (baseMap.has(key) || placed.has(key) || !isObject(remoteBlock)) return;
    let insertAt = 0;
    for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
      const anchor = keyOf(remote[cursor], cursor);
      const at = out.findIndex((entry) => entry.key === anchor);
      if (at >= 0) {
        insertAt = at + 1;
        break;
      }
    }
    out.splice(insertAt, 0, { key, block: remoteBlock });
    placed.add(key);
  });

  // 本地删除、远端又改过的块：保留远端版本，避免内容丢失。
  remote.forEach((remoteBlock, index) => {
    const key = keyOf(remoteBlock, index);
    if (placed.has(key) || !isObject(remoteBlock)) return;
    const baseBlock = baseMap.get(key);
    if (!baseBlock || localKeys.has(key)) return;
    if (!eq(remoteBlock, baseBlock)) {
      conflicts.push(labelFor(key));
      out.push({ key, block: remoteBlock });
      placed.add(key);
    }
  });

  return out.map((entry) => entry.block);
}

/**
 * 三方合并：以 base 为共同基线，合并 local（当前编辑器）与 remote（服务端最新）。
 * 改动互不相交时自动合并；同一块被双方修改时保留 local 并记录冲突。
 */
export function mergeDocs<T = unknown>(
  base: unknown[],
  local: unknown[],
  remote: unknown[],
): MergeOutcome<T> {
  const conflicts: string[] = [];
  const blocks = mergeSequences(base, local, remote, conflicts) as T[];
  return { blocks, conflicts };
}

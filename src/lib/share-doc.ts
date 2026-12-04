import type { Account } from "@/lib/accounts";
import { DENIED_FILE_URL } from "@/lib/file-download-client";
import { deniedFileKeysAsync, fileKeyFromUrl } from "@/lib/file-permissions";

type DocBlock = {
  type?: string;
  props?: Record<string, unknown>;
  children?: unknown[];
};

/** 文档根节点既可能是块数组，也可能是 {type:"doc",content:[...]}。 */
function rootBlocks(parsed: unknown): unknown[] | null {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === "object") {
    const content = (parsed as { content?: unknown }).content;
    if (Array.isArray(content)) return content;
  }
  return null;
}

function collectFileUrls(blocks: unknown[], urls: string[]): void {
  for (const raw of blocks) {
    if (!raw || typeof raw !== "object") continue;
    const block = raw as DocBlock;
    if (block.type === "file" && typeof block.props?.url === "string") {
      urls.push(block.props.url);
    }
    if (Array.isArray(block.children)) collectFileUrls(block.children, urls);
  }
}

function rewriteDeniedFiles(blocks: unknown[], deniedKeys: Set<string>): boolean {
  let changed = false;
  for (const raw of blocks) {
    if (!raw || typeof raw !== "object") continue;
    const block = raw as DocBlock;
    if (block.type === "file" && typeof block.props?.url === "string") {
      const key = fileKeyFromUrl(block.props.url);
      if (key && deniedKeys.has(key)) {
        block.props.url = DENIED_FILE_URL;
        changed = true;
      }
    }
    if (Array.isArray(block.children)) {
      changed = rewriteDeniedFiles(block.children, deniedKeys) || changed;
    }
  }
  return changed;
}

/**
 * 分享页文档脱敏：访客无下载权限的文件块不再携带真实地址。
 * 返回替换后的 JSON；无变化时原样返回。
 */
export async function sanitizeShareDocAsync(
  doc: string | null,
  account: Account | null,
): Promise<string | null> {
  if (!doc) return doc;
  let parsed: unknown;
  try {
    parsed = JSON.parse(doc);
  } catch {
    return doc;
  }
  const blocks = rootBlocks(parsed);
  if (!blocks || blocks.length === 0) return doc;

  const urls: string[] = [];
  collectFileUrls(blocks, urls);
  const keys = urls
    .map((url) => fileKeyFromUrl(url))
    .filter((key): key is string => Boolean(key));
  if (keys.length === 0) return doc;

  const denied = await deniedFileKeysAsync(account, keys);
  if (denied.size === 0) return doc;
  if (!rewriteDeniedFiles(blocks, denied)) return doc;
  return JSON.stringify(parsed);
}

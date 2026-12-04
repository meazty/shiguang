const cache = new Map<string, boolean>();

const PERMISSION_EVENT = "lm-file-permission-change";

/**
 * 分享页下发给无下载权限访客时，文件块的 url 会被替换成该占位符，
 * 避免真实下载地址出现在页面 DOM / 网络响应里。
 */
export const DENIED_FILE_URL = "#denied-file";

export function cachedFilePermission(url: string): boolean | undefined {
  return cache.get(url);
}

export function setCachedFilePermission(url: string, allow: boolean): void {
  cache.set(url, allow);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PERMISSION_EVENT));
  }
}

/** 权限变化时通知（工具条开关、批量读取结果都需要让徽标刷新）。 */
export function onFilePermissionChange(handler: () => void): () => void {
  const listener = () => handler();
  window.addEventListener(PERMISSION_EVENT, listener);
  return () => window.removeEventListener(PERMISSION_EVENT, listener);
}

/** 批量读取文件下载权限；结果写入本地缓存，默认允许下载。 */
export async function fetchFilePermissions(
  urls: string[],
): Promise<void> {
  const missing = [...new Set(urls)].filter((url) => !cache.has(url));
  if (missing.length === 0) return;
  const params = new URLSearchParams();
  for (const url of missing) params.append("url", url);
  try {
    const response = await fetch(`/api/files/permissions?${params.toString()}`);
    if (!response.ok) return;
    const payload = (await response.json()) as {
      files?: Record<string, boolean>;
    };
    let changed = false;
    for (const [url, allow] of Object.entries(payload.files ?? {})) {
      cache.set(url, Boolean(allow));
      changed = true;
    }
    if (changed && typeof window !== "undefined") {
      window.dispatchEvent(new Event(PERMISSION_EVENT));
    }
  } catch {
    /* 读取失败时按允许处理 */
  }
}

/** 收集文档中的文件块（含嵌套块），返回块 id 与 url；占位符不算文件。 */
export function collectFileBlocks(
  editor: {
    forEachBlock: (
      callback: (block: {
        id: string;
        type: string;
        props: Record<string, unknown>;
      }) => void,
    ) => void;
  },
): Array<{ id: string; url: string }> {
  const blocks: Array<{ id: string; url: string }> = [];
  editor.forEachBlock((block) => {
    if (block.type !== "file") return;
    const url = block.props.url;
    if (typeof url === "string" && url && url !== DENIED_FILE_URL) {
      blocks.push({ id: block.id, url });
    }
  });
  return blocks;
}

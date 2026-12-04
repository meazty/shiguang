const INLINE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/x-m4v",
  ogv: "video/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  json: "application/json",
};

/** 只有这些类型可以内联渲染；上传的 html/svg 等一律按下载处理，避免同源 XSS。 */
const SAFE_STORED =
  /^(image\/(png|jpeg|gif|webp|avif)|video\/(mp4|webm|quicktime|x-m4v|ogg)|audio\/(mpeg|wav|mp4|ogg)|application\/pdf|text\/plain|text\/markdown|application\/json)$/i;

function extensionOf(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

export function attachmentHeaders(
  name: string,
  storedType?: string | null,
): Record<string, string> {
  const type =
    INLINE_TYPES[extensionOf(name)] ??
    (storedType && SAFE_STORED.test(storedType) ? storedType : null);
  const headers: Record<string, string> = {
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  };
  if (type) {
    headers["content-type"] = type;
  } else {
    headers["content-type"] = "application/octet-stream";
    headers["content-disposition"] = `attachment; filename="${name.replace(
      /[^\w.-]/g,
      "_",
    )}"`;
  }
  return headers;
}

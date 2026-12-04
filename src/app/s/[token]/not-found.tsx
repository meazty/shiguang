import { ShareFallback } from "@/components/share/share-fallback";

export default function ShareNotFound() {
  return (
    <ShareFallback
      title="分享链接已失效"
      description="分享者可能已取消分享，或这个页面已被删除。"
    />
  );
}

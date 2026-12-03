import { ShareFallback } from "@/components/share/share-fallback";

export default function MemberShareNotFound() {
  return (
    <ShareFallback
      title="分享已失效"
      description="分享者可能已取消分享、删除了页面，或你的访问权限已被移除。"
    />
  );
}

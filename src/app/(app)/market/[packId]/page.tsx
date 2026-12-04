import { MarketPackDetail } from "@/components/market-pack-detail";

export const dynamic = "force-dynamic";

export default async function MarketPackPage({
  params,
}: {
  params: Promise<{ packId: string }>;
}) {
  const { packId } = await params;
  return <MarketPackDetail packId={packId} />;
}

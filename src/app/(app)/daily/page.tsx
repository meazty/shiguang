import { redirect } from "next/navigation";
import { getOrCreateDaily } from "@/lib/pages";
import { todayKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DailyPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const params = await searchParams;
  const date =
    params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)
      ? params.date
      : todayKey();
  const page = getOrCreateDaily(date);
  redirect(`/p/${page.id}?from=daily`);
}

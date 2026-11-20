import { redirect } from "next/navigation";
import { getOrCreateDaily } from "@/lib/pages";
import { todayKey } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default function DailyPage() {
  const page = getOrCreateDaily(todayKey());
  redirect(`/p/${page.id}`);
}

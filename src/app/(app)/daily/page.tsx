import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asyncGetOrCreateDaily } from "@/lib/pages-async";
import { accountForTokenAsync } from "@/lib/accounts";
import { activeWorkspaceForAsync } from "@/lib/isolation";
import { getActiveWorkspaceIdAsync } from "@/lib/workspaces";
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
  const account = await accountForTokenAsync(
    (await cookies()).get("sg_session")?.value,
  );
  const workspaceId = account
    ? await activeWorkspaceForAsync(account)
    : await getActiveWorkspaceIdAsync();
  const page = await asyncGetOrCreateDaily(date, workspaceId);
  redirect(`/p/${page.id}?from=daily`);
}

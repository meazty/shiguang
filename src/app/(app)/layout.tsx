import { cookies } from "next/headers";
import { AppShell } from "@/components/app-shell";
import { getDbPath } from "@/lib/db";
import { asyncListPages, asyncPurgeExpiredTrash } from "@/lib/pages-async";
import { accountForTokenAsync } from "@/lib/accounts";
import { activeWorkspacePagesAsync } from "@/lib/isolation";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await asyncPurgeExpiredTrash(30);
  const token = (await cookies()).get("sg_session")?.value;
  const account = await accountForTokenAsync(token);
  const pages = account
    ? await activeWorkspacePagesAsync(account)
    : await asyncListPages();
  return (
    <AppShell pages={pages} dbPath={getDbPath()}>
      {children}
    </AppShell>
  );
}

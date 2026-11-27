import { cookies } from "next/headers";
import { AppShell } from "@/components/app-shell";
import { getDbPath } from "@/lib/db";
import { purgeExpiredTrash } from "@/lib/pages";
import { asyncListPages } from "@/lib/pages-async";
import { accountForTokenAsync } from "@/lib/accounts";
import { visiblePagesAsync } from "@/lib/isolation";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  purgeExpiredTrash(30);
  const token = (await cookies()).get("sg_session")?.value;
  const account = await accountForTokenAsync(token);
  const pages = account ? await visiblePagesAsync(account) : await asyncListPages();
  return (
    <AppShell pages={pages} dbPath={getDbPath()}>
      {children}
    </AppShell>
  );
}

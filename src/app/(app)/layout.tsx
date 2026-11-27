import { cookies } from "next/headers";
import { AppShell } from "@/components/app-shell";
import { getDbPath } from "@/lib/db";
import { listPages, purgeExpiredTrash } from "@/lib/pages";
import { accountForToken } from "@/lib/accounts";
import { visiblePages } from "@/lib/isolation";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  purgeExpiredTrash(30);
  const token = (await cookies()).get("sg_session")?.value;
  const account = accountForToken(token);
  const pages = account ? visiblePages(account) : listPages();
  return (
    <AppShell pages={pages} dbPath={getDbPath()}>
      {children}
    </AppShell>
  );
}

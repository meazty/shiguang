import { AppShell } from "@/components/app-shell";
import { getDbPath } from "@/lib/db";
import { listPages, purgeExpiredTrash } from "@/lib/pages";

export const dynamic = "force-dynamic";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  purgeExpiredTrash(30);
  const pages = listPages();
  return (
    <AppShell pages={pages} dbPath={getDbPath()}>
      {children}
    </AppShell>
  );
}

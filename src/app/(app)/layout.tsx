import { AppShell } from "@/components/app-shell";
import { getDbPath } from "@/lib/db";
import { listPages } from "@/lib/pages";

export const dynamic = "force-dynamic";

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pages = listPages();
  return (
    <AppShell pages={pages} dbPath={getDbPath()}>
      {children}
    </AppShell>
  );
}

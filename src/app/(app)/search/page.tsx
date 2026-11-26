import { SearchView } from "@/components/search-view";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const params = await searchParams;
  return <SearchView initialQuery={params.q ?? ""} />;
}

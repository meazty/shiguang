export default function AppLoading() {
  return (
    <div className="flex h-full min-h-[50vh] items-center justify-center">
      <div className="flex items-center gap-2.5 text-faint">
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-accent"
          aria-hidden
        />
        <span className="text-[12.5px]">正在加载…</span>
      </div>
    </div>
  );
}

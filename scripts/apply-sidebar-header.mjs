import fs from "node:fs/promises";

const file = "src/components/sidebar.tsx";
const source = await fs.readFile(file, "utf8");
const start = source.indexOf(
  '<div className="flex items-center gap-1.5 px-2 pb-1 pt-2">',
);
const end = source.indexOf('<div className="px-2 pt-1">', start);
if (start < 0 || end < 0) throw new Error("header block not found");

const block = `      <div className="relative px-2 pb-1 pt-2">
        <div className="flex items-center gap-1">
          {prefs.showBrand ? (
            <Link
              href="/"
              onClick={onNavigate}
              className="flex min-w-0 flex-1 items-center gap-2 rounded-[var(--lm-radius-control)] px-1 py-1 transition-colors hover:bg-hover"
            >
              <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center overflow-hidden rounded-[8px] bg-ink text-[13px] font-semibold text-canvas shadow-sm">
                {app.logo ? (
                  <PageIcon icon={app.logo} size={30} />
                ) : (
                  app.name.slice(0, 1)
                )}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-[15px] font-semibold leading-tight tracking-tight">
                  {app.name}
                </span>
                <span className="mt-0.5 truncate text-[10.5px] leading-tight text-faint">
                  {app.description}
                </span>
              </span>
            </Link>
          ) : (
            <div className="flex-1" />
          )}
          <button
            onClick={() => setSettingsOpen(true)}
            className="ghost-btn h-7 w-7 shrink-0 justify-center p-0"
            aria-label="设置"
            title="设置"
          >
            <GearSix size={18} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setWorkspaceMenuOpen((value) => !value)}
          className="mt-1 flex h-7 w-full min-w-0 items-center gap-1.5 rounded-[var(--lm-radius-control)] px-1.5 text-left text-[12px] text-muted transition-colors hover:bg-hover hover:text-ink"
        >
          <span className="flex h-[16px] w-[16px] shrink-0 items-center justify-center overflow-hidden rounded-[4px] text-[12px]">
            {activeWorkspace?.icon ? (
              <PageIcon icon={activeWorkspace.icon} size={16} />
            ) : (
              activeWorkspace?.name.slice(0, 1)
            )}
          </span>
          <span className="min-w-0 flex-1 truncate">
            {activeWorkspace?.name ?? "默认空间"}
          </span>
          <ChevronDown size={12} className="shrink-0 text-faint" />
        </button>

        {workspaceMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setWorkspaceMenuOpen(false)}
            />
            <div className="lm-popover absolute left-2 top-[76px] z-40 w-[250px]">
              <p className="lm-popover-heading">工作空间</p>
              {workspaces.map((workspace) => (
                <button
                  key={workspace.id}
                  type="button"
                  onClick={() => void chooseWorkspace(workspace.id)}
                  className="lm-popover-item"
                >
                  <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center overflow-hidden rounded-[4px] text-[13px]">
                    {workspace.icon ? (
                      <PageIcon icon={workspace.icon} size={18} />
                    ) : (
                      workspace.name.slice(0, 1)
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {workspace.name}
                  </span>
                  {workspace.id === activeWorkspace?.id && (
                    <Check size={14} className="text-muted" />
                  )}
                </button>
              ))}
              <div className="lm-popover-sep" />
              <button
                type="button"
                onClick={() => {
                  setWorkspaceMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="lm-popover-item"
              >
                <GearSix size={18} />
                管理工作空间…
              </button>
            </div>
          </>
        )}
      </div>

      `;

await fs.writeFile(file, source.slice(0, start) + block + source.slice(end));
console.log("header replaced");

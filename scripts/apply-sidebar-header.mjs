import fs from "node:fs/promises";

const file = "src/components/sidebar.tsx";
const source = await fs.readFile(file, "utf8");
const start = source.indexOf('<div className="relative px-2 pb-1 pt-2">');
const end = source.indexOf('<div className="px-2 pt-1">', start);
if (start < 0 || end < 0) throw new Error("header block not found");

const block = `      <div className="relative px-2 pb-1 pt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setWorkspaceMenuOpen((value) => !value)}
            className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[var(--lm-radius-control)] px-1.5 text-left transition-colors hover:bg-hover"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-canvas text-[12px]">
              {activeWorkspace?.icon ? (
                <PageIcon icon={activeWorkspace.icon} size={24} />
              ) : (
                activeWorkspace?.name.slice(0, 1)
              )}
            </span>
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold tracking-tight">
              {activeWorkspace?.name ?? "默认空间"}
            </span>
            <ChevronDown size={13} className="shrink-0 text-faint" />
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            className="ghost-btn h-8 w-8 shrink-0 justify-center p-0"
            aria-label="设置"
            title="设置"
          >
            <GearSix size={18} />
          </button>
        </div>

        {workspaceMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setWorkspaceMenuOpen(false)}
            />
            <div className="lm-popover absolute left-2 top-12 z-40 w-[250px]">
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

"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "@/components/ui/icons";
import { useDialogFocus } from "@/components/ui/use-dialog-focus";
import { cn } from "@/lib/utils";

export function Modal({
  open,
  onClose,
  title,
  children,
  width = 520,
  footer,
  bordered = true,
  hideHeader = false,
  titleBadge,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: number;
  footer?: React.ReactNode;
  bordered?: boolean;
  hideHeader?: boolean;
  titleBadge?: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, panelRef, onClose);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 px-4 backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={cn(
          "surface animate-in relative flex max-h-[80vh] w-full flex-col overflow-hidden outline-none",
          !bordered && "border-0",
        )}
        style={{ maxWidth: width }}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        {!hideHeader && (
          <div
            className={cn(
              "flex items-center justify-between px-4 py-3",
              bordered && "border-b border-line",
            )}
          >
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-medium">{title}</h2>
              {titleBadge}
            </div>
            <button
              onClick={onClose}
              className="ghost-btn h-7 w-7 justify-center p-0"
              aria-label="关闭"
            >
              <X size={17} />
            </button>
          </div>
        )}
        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-4",
            hideHeader ? "pb-4 pt-3" : "py-4",
          )}
        >
          {children}
        </div>

        {footer && (
          <div className="border-t border-line px-4 py-3">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}

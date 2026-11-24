"use client";

import { useEffect } from "react";
import { X } from "@/components/ui/icons";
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
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: number;
  footer?: React.ReactNode;
  bordered?: boolean;
  hideHeader?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 px-4 backdrop-blur-[2px]"
      onMouseDown={onClose}
    >
      <div
        className={cn(
          "surface animate-in relative flex max-h-[80vh] w-full flex-col overflow-hidden",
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
            <h2 className="text-[14px] font-medium">{title}</h2>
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
        {hideHeader && (
          <button
            onClick={onClose}
            className="ghost-btn absolute right-2.5 top-2.5 z-10 h-7 w-7 justify-center p-0"
            aria-label="关闭"
          >
            <X size={16} />
          </button>
        )}
        {footer && (
          <div className="border-t border-line px-4 py-3">{footer}</div>
        )}
      </div>
    </div>
  );
}

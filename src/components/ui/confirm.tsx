"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { Modal } from "@/components/page/modal";

type ConfirmOptions = {
  title?: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

type ConfirmState = {
  options: ConfirmOptions;
  resolve: (value: boolean) => void;
};

const ConfirmContext = createContext<
  ((options: ConfirmOptions) => Promise<boolean>) | null
>(null);

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ConfirmState | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setState({ options, resolve })),
    [],
  );

  function finish(value: boolean) {
    if (!state) return;
    state.resolve(value);
    setState(null);
  }

  const value = useMemo(() => confirm, [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <Modal
        open={Boolean(state)}
        onClose={() => finish(false)}
        title={state?.options.title ?? "确认操作"}
        width={420}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => finish(false)}
              className="h-7 min-w-[88px] rounded-[var(--lm-radius-control)] border border-line bg-canvas px-3 text-[12px] text-muted transition-colors hover:bg-hover hover:text-fg"
            >
              {state?.options.cancelLabel ?? "取消"}
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => finish(true)}
              className={`h-7 min-w-[88px] rounded-[var(--lm-radius-control)] px-3 text-[12px] font-medium transition-opacity hover:opacity-90 ${
                state?.options.danger ? "bg-danger text-white" : "lm-btn-accent"
              }`}
            >
              {state?.options.confirmLabel ?? "确定"}
            </button>
          </div>
        }
      >
        <p className="whitespace-pre-wrap text-[13px] leading-[1.7] text-muted">
          {state?.options.description}
        </p>
      </Modal>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) {
    throw new Error("useConfirm must be used inside ConfirmProvider");
  }
  return context;
}

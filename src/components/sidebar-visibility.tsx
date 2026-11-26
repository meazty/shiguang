"use client";

import { createContext, useContext } from "react";

export type SidebarVisibility = {
  hidden: boolean;
  toggle: () => void;
};

export const SidebarVisibilityContext =
  createContext<SidebarVisibility | null>(null);

export function useSidebarVisibility(): SidebarVisibility {
  return (
    useContext(SidebarVisibilityContext) ?? {
      hidden: false,
      toggle: () => undefined,
    }
  );
}

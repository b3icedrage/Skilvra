"use client";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
export type LiquidTab = { id: string; label: string; icon?: ReactNode };
export function LiquidTabs({ tabs, value, onChange, ariaLabel = "Workspace navigation" }: { tabs: LiquidTab[]; value: string; onChange: (id: string) => void; ariaLabel?: string }) {
  return <div role="tablist" aria-label={ariaLabel} className="liquid-tabs">
    {tabs.map(tab => <button key={tab.id} role="tab" aria-selected={value === tab.id} onClick={() => onChange(tab.id)} className={"liquid-tab " + (value === tab.id ? "is-active" : "")}>
      {value === tab.id && <motion.span layoutId={"liquid-pill-" + ariaLabel.replace(/\\W/g,"")} className="liquid-pill" transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }} />}
      <span className="liquid-tab-content">{tab.icon}{tab.label}</span>
    </button>)}
  </div>;
}

"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

export type LiquidTabItem = {
  id: string;
  label: string;
  icon?: ReactNode;
};

export function LiquidTabs({
  tabs,
  value,
  onChange,
  ariaLabel = "Skilvra studio navigation",
}: {
  tabs: LiquidTabItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="liquid-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className={"liquid-tab " + (value === tab.id ? "is-active" : "")}
        >
          {value === tab.id && (
            <motion.span
              layoutId="skilvra-liquid-tab-indicator"
              className="liquid-pill"
              transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
            />
          )}
          <span className="liquid-tab-content">
            {tab.icon}
            <span>{tab.label}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

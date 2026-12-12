"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";

export type LiquidTabItem<T extends string = string> = {
  id: T;
  label: string;
  icon?: ReactNode;
};

export function LiquidTabs<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel = "Skilvra studio navigation",
}: {
  tabs: LiquidTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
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
            {tab.icon && (
              <motion.span
                className="liquid-tab-icon"
                animate={{
                  scale: value === tab.id ? 1.12 : 1,
                  rotate: value === tab.id ? 0 : -6,
                  y: value === tab.id ? -1 : 0,
                }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
              >
                {tab.icon}
              </motion.span>
            )}
            <motion.span
              animate={{ y: value === tab.id ? 0 : 1, opacity: value === tab.id ? 1 : 0.82 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
            >
              {tab.label}
            </motion.span>
          </span>
        </button>
      ))}
    </div>
  );
}

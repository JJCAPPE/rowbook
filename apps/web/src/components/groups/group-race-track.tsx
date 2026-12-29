"use client";

import { motion, useReducedMotion } from "framer-motion";

import type { GroupAccentKey } from "@/server/config/training-group-periods";

export type GroupSortMetric = "hours" | "distance" | "average";

export const LANE_COLORS: Record<
  GroupAccentKey,
  { fill: string; badgeBg: string; badgeText: string; shell: string }
> = {
  crimson: {
    fill: "#b82e3d",
    badgeBg: "#fdecee",
    badgeText: "#8c1d2a",
    shell: "#991f2d",
  },
  pine: {
    fill: "#176048",
    badgeBg: "#e6f5ef",
    badgeText: "#0f4534",
    shell: "#124c39",
  },
  frost: {
    fill: "#1d5b86",
    badgeBg: "#e7f3fb",
    badgeText: "#134263",
    shell: "#16496d",
  },
  gold: {
    fill: "#9c6d14",
    badgeBg: "#fdf5df",
    badgeText: "#6f4a07",
    shell: "#845a0c",
  },
  cedar: {
    fill: "#6a427a",
    badgeBg: "#f4ecf8",
    badgeText: "#4f2d5d",
    shell: "#573366",
  },
};

function RowingShellGlyph({
  color,
  isLeader,
}: {
  color: string;
  isLeader: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      width="36"
      height="16"
      viewBox="0 0 44 20"
      className="shrink-0"
    >
      <path d="M2 13 L10 10 L34 10 L42 13 L35 16 L9 16 Z" fill={color} />
      <line x1="15" y1="7" x2="13" y2="18" stroke={color} strokeWidth="1.5" />
      <line x1="22" y1="7" x2="20" y2="18" stroke={color} strokeWidth="1.5" />
      <line x1="29" y1="7" x2="27" y2="18" stroke={color} strokeWidth="1.5" />
      {isLeader ? (
        <g>
          <path d="M29 10 L33 3 L37 10 Z" fill="#c83745" />
          <circle
            cx="33"
            cy="2.5"
            r="1.8"
            fill="#ffffff"
            stroke="#c83745"
            strokeWidth="0.6"
          />
          <rect x="28.5" y="9" width="9" height="2" rx="1" fill="#ffffff" />
        </g>
      ) : null}
    </svg>
  );
}

type CrewRaceLaneProps = {
  accentKey: GroupAccentKey;
  ratio: number;
  isLeadBoat: boolean;
  animationsPaused: boolean;
};

export function CrewRaceLane({
  accentKey,
  ratio,
  isLeadBoat,
  animationsPaused,
}: CrewRaceLaneProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const disableMotion = prefersReduced || animationsPaused;
  const colors = LANE_COLORS[accentKey];
  const clampedPercent = Math.round(Math.max(0.05, Math.min(1, ratio)) * 100);

  return (
    <div
      aria-hidden="true"
      className="relative flex h-5 items-center overflow-hidden rounded-md bg-slate-200/70 px-1"
    >
      <motion.div
        className="flex h-2.5 items-center justify-end rounded-sm"
        style={{
          backgroundColor: colors.fill,
          originX: 0,
        }}
        initial={disableMotion ? false : { width: "6%" }}
        animate={{ width: `${clampedPercent}%` }}
        transition={
          disableMotion
            ? { duration: 0 }
            : { type: "spring", stiffness: 130, damping: 22 }
        }
      />
      <div className="-ml-1 shrink-0">
        <RowingShellGlyph color={colors.shell} isLeader={isLeadBoat} />
      </div>
    </div>
  );
}

"use client";

import { motion, useReducedMotion } from "framer-motion";

import { formatDistance, formatMinutes } from "@/lib/format";
import type { GroupAccentKey } from "@/server/config/training-group-periods";
import type { GroupChallengeStanding } from "@/server/services/training-groups-service";

export type GroupSortMetric = "hours" | "distance" | "average";

const LANE_COLORS: Record<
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
      width="44"
      height="20"
      viewBox="0 0 44 20"
      className="shrink-0"
    >
      <path
        d="M2 13 L10 10 L34 10 L42 13 L35 16 L9 16 Z"
        fill={color}
      />
      <line x1="15" y1="7" x2="13" y2="18" stroke={color} strokeWidth="1.5" />
      <line x1="22" y1="7" x2="20" y2="18" stroke={color} strokeWidth="1.5" />
      <line x1="29" y1="7" x2="27" y2="18" stroke={color} strokeWidth="1.5" />
      {isLeader ? (
        <g>
          <path d="M29 10 L33 3 L37 10 Z" fill="#c83745" />
          <circle cx="33" cy="2.5" r="1.8" fill="#ffffff" stroke="#c83745" strokeWidth="0.6" />
          <rect x="28.5" y="9" width="9" height="2" rx="1" fill="#ffffff" />
        </g>
      ) : null}
    </svg>
  );
}

type GroupRaceTrackProps = {
  groups: GroupChallengeStanding[];
  scope: "cumulative" | "weekly";
  metric: GroupSortMetric;
  viewerGroupId: string | null;
  viewerCoachGroupIds: string[];
  animationsPaused: boolean;
};

export function GroupRaceTrack({
  groups,
  scope,
  metric,
  viewerGroupId,
  viewerCoachGroupIds,
  animationsPaused,
}: GroupRaceTrackProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const disableMotion = prefersReduced || animationsPaused;

  const getValue = (group: GroupChallengeStanding) => {
    const data = group[scope];
    if (metric === "distance") return data.totalDistance;
    if (metric === "average") return data.avgMinutesPerMember;
    return data.totalMinutes;
  };

  const leaderValue = Math.max(1, ...groups.map(getValue));

  const formatMetricValue = (group: GroupChallengeStanding) => {
    const data = group[scope];
    if (metric === "distance") return formatDistance(data.totalDistance);
    if (metric === "average") return `${formatMinutes(data.avgMinutesPerMember)} / rower`;
    return formatMinutes(data.totalMinutes);
  };

  const formatGap = (group: GroupChallengeStanding, index: number) => {
    if (index === 0) return "Lead boat";
    const lead = getValue(groups[0]!);
    const diff = Math.max(0, lead - getValue(group));
    if (diff === 0) return "Tied for 1st";
    if (metric === "distance") return `${formatDistance(diff)} behind`;
    return `${formatMinutes(diff)} behind`;
  };

  return (
    <section
      aria-label="Holiday regatta crew race"
      className="rounded-2xl border border-divider/50 bg-content1 p-4 shadow-sm sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-semibold text-foreground sm:text-lg">
            Holiday Regatta Race
          </h3>
          <p className="text-xs text-default-500">
            Lane progress compares each crew against the #1 boat.
          </p>
        </div>
        <span className="text-xs font-semibold text-default-500">
          {scope === "cumulative" ? "Dec 21 – Jan 10" : "Selected week"}
        </span>
      </div>

      <ol className="space-y-3" aria-label="Crew race lanes">
        {groups.map((group, index) => {
          const val = getValue(group);
          const ratio = val > 0 ? Math.max(0.08, Math.min(1, val / leaderValue)) : 0.04;
          const colors = LANE_COLORS[group.accentKey];
          const isViewerGroup =
            group.id === viewerGroupId || viewerCoachGroupIds.includes(group.id);

          return (
            <li
              key={group.id}
              className="rounded-xl border border-divider/40 bg-content2/45 p-3"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span
                    className="inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums"
                    style={{
                      backgroundColor: colors.badgeBg,
                      color: colors.badgeText,
                    }}
                  >
                    #{index + 1}
                  </span>
                  <span className="break-words text-sm font-semibold text-foreground">
                    {group.shortName}
                  </span>
                  <span className="text-xs text-default-500">
                    Coach: {group.coachDisplayLabel}
                  </span>
                  {isViewerGroup ? (
                    <span className="rounded-full border border-emerald-700/30 bg-emerald-700/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                      Your group
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-baseline gap-2 text-right">
                  <span className="text-sm font-bold tabular-nums text-foreground">
                    {formatMetricValue(group)}
                  </span>
                  <span className="text-xs tabular-nums text-default-500">
                    {formatGap(group, index)}
                  </span>
                </div>
              </div>

              <div className="relative flex h-7 items-center overflow-hidden rounded-lg bg-slate-200/70 px-1.5">
                <motion.div
                  className="flex h-4 items-center justify-end rounded-md pr-1"
                  style={{
                    backgroundColor: colors.fill,
                    originX: 0,
                  }}
                  initial={disableMotion ? false : { width: "6%" }}
                  animate={{ width: `${Math.round(ratio * 100)}%` }}
                  transition={
                    disableMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 120, damping: 20 }
                  }
                />
                <div className="-ml-1 shrink-0">
                  <RowingShellGlyph
                    color={colors.shell}
                    isLeader={index === 0 && val > 0}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

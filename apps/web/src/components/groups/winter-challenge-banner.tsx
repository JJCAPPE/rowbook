"use client";

import type { CSSProperties } from "react";
import { Pause, Play, Snowflake, Trophy } from "lucide-react";

import { formatDistance, formatMinutes } from "@/lib/format";
import type { GroupChallengeData } from "@/server/services/training-groups-service";
import styles from "./winter-challenge.module.css";

const SNOWFLAKES = Array.from({ length: 16 }, (_, index) => {
  const layer = index % 3;
  const size = layer === 0 ? 3 : layer === 1 ? 4 : 6;
  const duration = layer === 0 ? 9.5 : layer === 1 ? 7.2 : 5.8;
  const drift = (index % 2 === 0 ? 1 : -1) * (8 + (index % 5) * 5);
  return {
    id: index,
    left: `${(index * 47 + 9) % 96}%`,
    size,
    duration: `${duration + (index % 4) * 0.7}s`,
    delay: `${-((index * 0.9) % duration)}s`,
    drift: `${drift}px`,
  };
});

const GARLAND_BULBS = [
  { cx: 56, cy: 13, color: "#f5c542" },
  { cx: 164, cy: 17, color: "#e85d6b" },
  { cx: 274, cy: 13, color: "#9ee6c8" },
  { cx: 384, cy: 17, color: "#f5c542" },
  { cx: 494, cy: 13, color: "#e85d6b" },
  { cx: 604, cy: 17, color: "#9ee6c8" },
  { cx: 714, cy: 13, color: "#f5c542" },
  { cx: 824, cy: 17, color: "#e85d6b" },
  { cx: 934, cy: 13, color: "#9ee6c8" },
];

type WinterChallengeBannerProps = {
  challenge: GroupChallengeData;
  scope: "cumulative" | "weekly";
  animationsPaused: boolean;
  onToggleAnimations: () => void;
  mode: "athlete" | "coach";
};

export function WinterChallengeBanner({
  challenge,
  scope,
  animationsPaused,
  onToggleAnimations,
  mode,
}: WinterChallengeBannerProps) {
  const isChristmas = challenge.theme === "christmas";
  const viewerGroup = challenge.viewerGroupId
    ? challenge.groups.find((g) => g.id === challenge.viewerGroupId) ?? null
    : null;

  const activeTotalMinutes =
    scope === "cumulative"
      ? challenge.totals.cumulativeMinutes
      : challenge.totals.weeklyMinutes;
  const activeTotalDistance =
    scope === "cumulative"
      ? challenge.totals.cumulativeDistance
      : challenge.totals.weeklyDistance;
  const activeMembers =
    scope === "cumulative"
      ? challenge.totals.cumulativeActiveMembers
      : challenge.totals.weeklyActiveMembers;

  const orderedByScope = [...challenge.groups].sort(
    (a, b) => a[scope].rank - b[scope].rank,
  );
  const viewerScope = viewerGroup ? viewerGroup[scope] : null;
  const viewerIndex = viewerGroup
    ? orderedByScope.findIndex((g) => g.id === viewerGroup.id)
    : -1;
  const aboveGroup = viewerIndex > 0 ? orderedByScope[viewerIndex - 1] : null;
  const runnerUp = viewerIndex === 0 ? orderedByScope[1] ?? null : null;

  const phaseLabel =
    challenge.phase === "ACTIVE"
      ? `Day ${challenge.currentDay}/${challenge.totalDays}`
      : challenge.phase === "UPCOMING"
        ? "Starts Dec 21"
        : "Final";

  const gapLabel =
    viewerScope && viewerScope.rank === 1
      ? runnerUp && viewerScope.totalMinutes > runnerUp[scope].totalMinutes
        ? `+${formatMinutes(
            viewerScope.totalMinutes - runnerUp[scope].totalMinutes,
          )} over ${runnerUp.shortName}`
        : "Tied for 1st"
      : viewerScope && aboveGroup
        ? `${formatMinutes(viewerScope.minutesToNextRank)} behind #${
            aboveGroup[scope].rank
          } ${aboveGroup.shortName}`
        : null;

  const motionLabel = animationsPaused ? "Play animations" : "Pause animations";

  return (
    <section
      aria-label={challenge.title}
      className={styles.banner}
      data-paused={animationsPaused ? "true" : "false"}
      data-festive-banner="true"
    >
      {isChristmas ? (
        <>
          <svg
            aria-hidden="true"
            className={styles.garland}
            viewBox="0 0 1000 24"
            preserveAspectRatio="none"
          >
            <path
              d="M0,8 Q110,22 220,10 T440,10 T660,10 T880,10 T1000,10"
              fill="none"
              stroke="rgba(252, 248, 240, 0.22)"
              strokeWidth="1.6"
            />
            {GARLAND_BULBS.map((bulb, idx) => (
              <circle
                key={bulb.cx}
                cx={bulb.cx}
                cy={bulb.cy}
                r="3.5"
                fill={bulb.color}
                className={`${styles.garlandBulb} ${
                  idx % 2 === 1 ? styles.garlandBulbAlt : ""
                }`}
              />
            ))}
          </svg>

          <div className={styles.snowLayer} aria-hidden="true">
            {SNOWFLAKES.map((flake) => (
              <span
                key={flake.id}
                className={styles.snowflake}
                style={
                  {
                    left: flake.left,
                    width: `${flake.size}px`,
                    height: `${flake.size}px`,
                    animationDuration: flake.duration,
                    animationDelay: flake.delay,
                    "--snow-drift": flake.drift,
                  } as CSSProperties
                }
              />
            ))}
          </div>

          <svg
            aria-hidden="true"
            className={styles.snowRidge}
            viewBox="0 0 1200 20"
            preserveAspectRatio="none"
          >
            <path
              d="M0,20 L0,12 Q180,2 360,11 T740,10 T1200,8 L1200,20 Z"
              fill="#fcf8f0"
            />
          </svg>
        </>
      ) : null}

      <div className={`${styles.bannerContent} px-3.5 py-3 sm:px-5 sm:py-3.5`}>
        <div className="grid items-center gap-2.5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <h2 className="font-display text-lg font-bold tracking-tight text-[#fcf8f0] sm:text-xl">
                    {challenge.title}
                  </h2>
                  <span className="inline-flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#c9f2e1]">
                    <Snowflake className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{challenge.periodLabel}</span>
                    <span className="rounded-full bg-[#fcf8f0]/14 px-2 py-0.5 text-[10px] font-bold text-[#fcf8f0]">
                      {phaseLabel}
                    </span>
                  </span>
                </div>
              </div>

              {isChristmas ? (
                <button
                  type="button"
                  onClick={onToggleAnimations}
                  aria-label={motionLabel}
                  title={motionLabel}
                  className="touch-target inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-lg border border-[#fcf8f0]/25 bg-[#081c16]/55 px-2 py-1 text-[11px] font-semibold text-[#fcf8f0] transition-colors hover:bg-[#081c16]/85"
                >
                  {animationsPaused ? (
                    <Play className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <Pause className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {animationsPaused ? "Play" : "Pause"}
                  </span>
                </button>
              ) : null}
            </div>

            {viewerGroup && viewerScope ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-[#f0c44d]/35 bg-[#f0c44d]/12 px-2.5 py-1.5 text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-[#f5d477]">
                  <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {mode === "coach" ? "Your assigned group" : "Your group"}
                </span>
                <span className="font-semibold text-[#fcf8f0]">
                  #{viewerScope.rank} {viewerGroup.shortName}
                </span>
                <span className="tabular-nums text-[#d9ebe4]">
                  {formatMinutes(viewerScope.totalMinutes)} ·{" "}
                  {formatDistance(viewerScope.totalDistance)}
                </span>
                {gapLabel ? (
                  <span className="font-semibold text-[#f5d477]">
                    {gapLabel}
                  </span>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-[#d9ebe4]">{challenge.subtitle}</p>
            )}
          </div>

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.25rem),1fr))] gap-2">
            <div className="min-w-0 rounded-lg border border-[#fcf8f0]/15 bg-[#081c16]/50 px-2.5 py-1.5 sm:px-3 sm:py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#b9dfd0]">
                {scope === "cumulative" ? "Hours" : "Wk hours"}
              </p>
              <p className="mt-0.5 font-display text-[15px] font-bold leading-tight tabular-nums text-[#fcf8f0] sm:text-lg">
                {formatMinutes(activeTotalMinutes)}
              </p>
            </div>

            <div className="min-w-0 rounded-lg border border-[#fcf8f0]/15 bg-[#081c16]/50 px-2.5 py-1.5 sm:px-3 sm:py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#b9dfd0]">
                {scope === "cumulative" ? "Distance" : "Wk dist"}
              </p>
              <p className="mt-0.5 font-display text-[15px] font-bold leading-tight tabular-nums text-[#fcf8f0] sm:text-lg">
                {formatDistance(activeTotalDistance)}
              </p>
            </div>

            <div className="min-w-0 rounded-lg border border-[#fcf8f0]/15 bg-[#081c16]/50 px-2.5 py-1.5 sm:px-3 sm:py-2">
              <div className="flex items-baseline justify-between gap-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#b9dfd0]">
                  Active
                </p>
                <span className="hidden text-[10px] font-medium text-[#c9e6db] sm:inline">
                  {challenge.groups.length} crews
                </span>
              </div>
              <p className="mt-0.5 font-display text-[15px] font-bold leading-tight tabular-nums text-[#fcf8f0] sm:text-lg">
                {activeMembers}/{challenge.totals.totalMembers}
              </p>
              <progress
                className={`${styles.bannerProgress} mt-1 block`}
                value={activeMembers}
                max={Math.max(1, challenge.totals.totalMembers)}
                aria-label="Challenge participation across all training groups"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

"use client";

import type { CSSProperties } from "react";
import { Pause, Play, Snowflake } from "lucide-react";

import { formatDistance, formatMinutes } from "@/lib/format";
import type { GroupChallengeData } from "@/server/services/training-groups-service";
import styles from "./winter-challenge.module.css";

const SNOWFLAKES = Array.from({ length: 22 }, (_, index) => {
  const layer = index % 3;
  const size = layer === 0 ? 3 : layer === 1 ? 5 : 7;
  const duration = layer === 0 ? 9.5 : layer === 1 ? 7.2 : 5.8;
  const drift = (index % 2 === 0 ? 1 : -1) * (10 + (index % 5) * 6);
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
  { cx: 56, cy: 19, color: "#f5c542" },
  { cx: 142, cy: 25, color: "#e85d6b" },
  { cx: 230, cy: 20, color: "#9ee6c8" },
  { cx: 318, cy: 26, color: "#f5c542" },
  { cx: 406, cy: 20, color: "#e85d6b" },
  { cx: 494, cy: 25, color: "#9ee6c8" },
  { cx: 582, cy: 19, color: "#f5c542" },
  { cx: 670, cy: 26, color: "#e85d6b" },
  { cx: 758, cy: 20, color: "#9ee6c8" },
  { cx: 846, cy: 25, color: "#f5c542" },
  { cx: 934, cy: 19, color: "#e85d6b" },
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
      ? `Day ${challenge.currentDay} of ${challenge.totalDays}`
      : challenge.phase === "UPCOMING"
        ? "Starts Mon, Dec 21"
        : "Final standings";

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
            viewBox="0 0 1000 36"
            preserveAspectRatio="none"
          >
            <path
              d="M0,12 Q100,32 200,14 T400,14 T600,14 T800,14 T1000,14"
              fill="none"
              stroke="rgba(252, 248, 240, 0.25)"
              strokeWidth="2"
            />
            {GARLAND_BULBS.map((bulb, idx) => (
              <circle
                key={bulb.cx}
                cx={bulb.cx}
                cy={bulb.cy}
                r="4.2"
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
            viewBox="0 0 1200 36"
            preserveAspectRatio="none"
          >
            <path
              d="M0,36 L0,22 Q180,4 360,20 T740,18 T1200,14 L1200,36 Z"
              fill="#fcf8f0"
            />
          </svg>
        </>
      ) : null}

      <div className={`${styles.bannerContent} space-y-5 p-5 sm:p-7`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#c9f2e1]">
              <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{challenge.periodLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{phaseLabel}</span>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#fcf8f0] sm:text-3xl">
              {challenge.title}
            </h2>
            <p className="max-w-2xl text-sm text-[#d9ebe4]">
              {challenge.subtitle}
            </p>
          </div>

          {isChristmas ? (
            <button
              type="button"
              onClick={onToggleAnimations}
              className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-[#fcf8f0]/30 bg-[#081c16]/60 px-3.5 py-2 text-left text-xs font-semibold text-[#fcf8f0] transition-colors hover:bg-[#081c16]/85 [overflow-wrap:anywhere]"
            >
              {animationsPaused ? (
                <>
                  <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Play animations</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Pause animations</span>
                </>
              )}
            </button>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="min-w-0 rounded-xl border border-[#fcf8f0]/15 bg-[#081c16]/45 px-4 py-3 [overflow-wrap:anywhere]">
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-[#b9dfd0]">
              {scope === "cumulative" ? "Combined hours" : "Week hours"}
            </p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#fcf8f0]">
              {formatMinutes(activeTotalMinutes)}
            </p>
            <p className="text-xs tabular-nums text-[#c9e6db]">
              {activeTotalMinutes.toLocaleString("en-US")} verified min
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-[#fcf8f0]/15 bg-[#081c16]/45 px-4 py-3 [overflow-wrap:anywhere]">
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-[#b9dfd0]">
              {scope === "cumulative" ? "Combined distance" : "Week distance"}
            </p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#fcf8f0]">
              {formatDistance(activeTotalDistance)}
            </p>
            <p className="text-xs text-[#c9e6db]">Across all {challenge.groups.length} crews</p>
          </div>

          <div className="min-w-0 rounded-xl border border-[#fcf8f0]/15 bg-[#081c16]/45 px-4 py-3 [overflow-wrap:anywhere]">
            <p className="text-[0.7rem] font-semibold uppercase tracking-[0.16em] text-[#b9dfd0]">
              Active rowers
            </p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#fcf8f0]">
              {activeMembers} / {challenge.totals.totalMembers}
            </p>
            <div className="mt-1.5">
              <progress
                className={styles.bannerProgress}
                value={activeMembers}
                max={Math.max(1, challenge.totals.totalMembers)}
                aria-label="Challenge participation across all training groups"
              />
            </div>
          </div>
        </div>

        {viewerGroup && viewerScope ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f0c44d]/40 bg-[#f0c44d]/12 px-4 py-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#f5d477]">
                {mode === "coach" ? "Your assigned group" : "Your training group"}
              </p>
              <p className="text-sm font-semibold text-[#fcf8f0]">
                #{viewerScope.rank} {viewerGroup.name} ·{" "}
                {formatMinutes(viewerScope.totalMinutes)} ·{" "}
                {formatDistance(viewerScope.totalDistance)}
              </p>
            </div>
            <p className="text-xs font-medium text-[#fcf8f0]">
              {viewerScope.rank === 1
                ? runnerUp && viewerScope.totalMinutes > runnerUp[scope].totalMinutes
                  ? `Leading ${runnerUp.shortName} by ${formatMinutes(
                      viewerScope.totalMinutes - runnerUp[scope].totalMinutes,
                    )}`
                  : "Tied at the top of the board"
                : aboveGroup
                  ? `${formatMinutes(viewerScope.minutesToNextRank)} behind #${
                      aboveGroup[scope].rank
                    } ${aboveGroup.shortName}`
                  : null}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

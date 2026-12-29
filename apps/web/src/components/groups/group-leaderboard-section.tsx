"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Crown } from "lucide-react";

import { ActivityIcon } from "@/components/ui/activity-icon";
import { WeeklyStatusBadge } from "@/components/ui/weekly-status-badge";
import { formatDistance, formatMinutes } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  GroupChallengeData,
  GroupChallengeStanding,
} from "@/server/services/training-groups-service";
import {
  CrewRaceLane,
  LANE_COLORS,
  type GroupSortMetric,
} from "./group-race-track";
import { WinterChallengeBanner } from "./winter-challenge-banner";
import styles from "./winter-challenge.module.css";

const MOTION_STORAGE_KEY = "rowbook:festive-motion-paused";

const RANK_BADGE_STYLES: Record<number, string> = {
  1: "bg-amber-400 text-amber-950 ring-1 ring-amber-600/30",
  2: "bg-sky-200 text-sky-950 ring-1 ring-sky-600/25",
  3: "bg-orange-200 text-orange-950 ring-1 ring-orange-600/25",
};

type GroupLeaderboardSectionProps = {
  challenge: GroupChallengeData;
  mode: "athlete" | "coach";
  teamId?: string;
  initialScope?: "cumulative" | "weekly";
  onSelectWeekStart?: (weekStartIso: string) => void;
};

export function GroupLeaderboardSection({
  challenge,
  mode,
  teamId,
  initialScope = "cumulative",
  onSelectWeekStart,
}: GroupLeaderboardSectionProps) {
  const [scope, setScope] = useState<"cumulative" | "weekly">(initialScope);
  const [pendingWeekNumber, setPendingWeekNumber] = useState<number | null>(
    null,
  );
  const [metric, setMetric] = useState<GroupSortMetric>("hours");
  const [coachFilter, setCoachFilter] = useState<string>("all");
  const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [animationsPaused, setAnimationsPaused] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(MOTION_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [expandedGroupIds, setExpandedGroupIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    if (challenge.viewerGroupId) {
      initial.add(challenge.viewerGroupId);
    } else if (challenge.groups[0]) {
      initial.add(challenge.groups[0].id);
    }
    return initial;
  });

  useEffect(() => {
    setPendingWeekNumber(null);
  }, [challenge.selectedWeekNumber]);

  useEffect(() => {
    if (challenge.viewerGroupId) {
      setExpandedGroupIds((prev) => {
        if (prev.has(challenge.viewerGroupId!)) return prev;
        const next = new Set(prev);
        next.add(challenge.viewerGroupId!);
        return next;
      });
    }
  }, [challenge.viewerGroupId]);

  const toggleAnimations = () => {
    setAnimationsPaused((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MOTION_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write restrictions.
      }
      return next;
    });
  };

  const coachFilterOptions = useMemo(
    () =>
      challenge.groups.map((group) => ({
        id: group.id,
        label: group.coachDisplayLabel,
      })),
    [challenge.groups],
  );

  const attentionCount = useMemo(
    () =>
      challenge.groups.filter(
        (g) =>
          (g.weekly.pendingProofCount ?? 0) > 0 ||
          (g.weekly.missingMinutesCount ?? 0) > 0,
      ).length,
    [challenge.groups],
  );

  const getCompareValue = (
    group: GroupChallengeStanding,
    activeScope: "cumulative" | "weekly",
    activeMetric: GroupSortMetric,
  ) => {
    const stats = group[activeScope];
    if (activeMetric === "distance") return stats.totalDistance;
    if (activeMetric === "average") return stats.avgMinutesPerMember;
    return stats.totalMinutes;
  };

  const allSortedForRace = useMemo(() => {
    return [...challenge.groups].sort(
      (left, right) =>
        getCompareValue(right, scope, metric) -
          getCompareValue(left, scope, metric) ||
        right[scope].totalMinutes - left[scope].totalMinutes ||
        right[scope].totalDistance - left[scope].totalDistance ||
        left.name.localeCompare(right.name),
    );
  }, [challenge.groups, metric, scope]);

  const trueRankByGroupId = useMemo(() => {
    const map = new Map<string, number>();
    allSortedForRace.forEach((group, idx) => {
      map.set(group.id, idx + 1);
    });
    return map;
  }, [allSortedForRace]);

  const sortedGroups = useMemo(() => {
    let filtered = [...allSortedForRace];
    if (mode === "coach") {
      if (coachFilter === "mine" && challenge.viewerCoachGroupIds.length > 0) {
        filtered = filtered.filter((g) =>
          challenge.viewerCoachGroupIds.includes(g.id),
        );
      } else if (coachFilter !== "all" && coachFilter !== "mine") {
        filtered = filtered.filter((g) => g.id === coachFilter);
      }

      if (needsAttentionOnly) {
        filtered = filtered.filter(
          (g) =>
            (g.weekly.pendingProofCount ?? 0) > 0 ||
            (g.weekly.missingMinutesCount ?? 0) > 0,
        );
      }
    }
    return filtered;
  }, [
    allSortedForRace,
    challenge.viewerCoachGroupIds,
    coachFilter,
    mode,
    needsAttentionOnly,
  ]);

  const leaderValue = Math.max(
    1,
    ...allSortedForRace.map((g) => getCompareValue(g, scope, metric)),
  );
  const leadGroup = allSortedForRace[0] ?? null;
  const displayedWeekNumber = pendingWeekNumber ?? challenge.selectedWeekNumber;

  const formatPrimaryMetric = (group: GroupChallengeStanding) => {
    const data = group[scope];
    if (metric === "distance") return formatDistance(data.totalDistance);
    if (metric === "average") {
      return `${formatMinutes(data.avgMinutesPerMember)}/rower`;
    }
    return formatMinutes(data.totalMinutes);
  };

  const formatGapToLead = (group: GroupChallengeStanding, trueRank: number) => {
    if (trueRank === 1 || !leadGroup) return "Lead boat";
    const leadVal = getCompareValue(leadGroup, scope, metric);
    const groupVal = getCompareValue(group, scope, metric);
    const diff = Math.max(0, leadVal - groupVal);
    if (diff === 0) return "Tied for 1st";
    if (metric === "distance") return `${formatDistance(diff)} back`;
    return `${formatMinutes(diff)} back`;
  };

  const handleScopeChange = (nextScope: "cumulative" | "weekly") => {
    if (nextScope === "cumulative") {
      setPendingWeekNumber(null);
    }
    setScope(nextScope);
    const scopeLabel =
      nextScope === "cumulative" ? "Full break" : `Week ${displayedWeekNumber}`;
    setStatusMessage(
      `Showing ${scopeLabel} standings ranked by ${metric}, ${sortedGroups.length} groups`,
    );
  };

  const handleMetricChange = (nextMetric: GroupSortMetric) => {
    setMetric(nextMetric);
    const metricLabel =
      nextMetric === "hours"
        ? "total hours"
        : nextMetric === "distance"
          ? "total distance"
          : "average per rower";
    setStatusMessage(
      `Ranked by ${metricLabel}, ${
        scope === "cumulative" ? "Full break" : `Week ${displayedWeekNumber}`
      }, ${sortedGroups.length} groups`,
    );
  };

  const toggleGroupExpanded = (groupId: string) => {
    setExpandedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const allExpanded =
    sortedGroups.length > 0 &&
    sortedGroups.every((group) => expandedGroupIds.has(group.id));

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedGroupIds(new Set());
    } else {
      setExpandedGroupIds(new Set(sortedGroups.map((g) => g.id)));
    }
  };

  const selectedWeekInfo =
    challenge.weeks.find((w) => w.weekNumber === displayedWeekNumber) ??
    challenge.weeks[0];

  const canSwitchAllWeeksInline =
    Boolean(onSelectWeekStart) && challenge.weeks.length > 1;

  return (
    <div className="space-y-3">
      <p role="status" className="sr-only">
        {statusMessage}
      </p>

      <WinterChallengeBanner
        challenge={challenge}
        scope={scope}
        animationsPaused={animationsPaused}
        onToggleAnimations={toggleAnimations}
        mode={mode}
      />

      <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-divider/50 bg-content1 px-3 py-2 shadow-sm sm:px-3.5">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Challenge time scope"
            className={styles.tablist}
          >
            <button
              type="button"
              role="tab"
              aria-selected={scope === "cumulative"}
              className={styles.tabButton}
              onClick={() => handleScopeChange("cumulative")}
            >
              Full break
            </button>
            {canSwitchAllWeeksInline ? (
              challenge.weeks.map((week) => {
                const iso = new Date(week.weekStartAt).toISOString();
                const isSelected =
                  scope === "weekly" && week.weekNumber === displayedWeekNumber;
                const dateSuffix = week.label.includes("·")
                  ? week.label.split("·")[1]?.trim()
                  : null;
                return (
                  <button
                    key={week.weekNumber}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={week.label}
                    className={styles.tabButton}
                    onClick={() => {
                      setPendingWeekNumber(week.weekNumber);
                      setScope("weekly");
                      onSelectWeekStart?.(iso);
                      setStatusMessage(`Switched to ${week.label}`);
                    }}
                  >
                    <span>Wk {week.weekNumber}</span>
                    {dateSuffix ? (
                      <span className="hidden text-xs font-normal text-default-500 md:inline">
                        · {dateSuffix}
                      </span>
                    ) : null}
                  </button>
                );
              })
            ) : (
              <button
                type="button"
                role="tab"
                aria-selected={scope === "weekly"}
                className={styles.tabButton}
                onClick={() => handleScopeChange("weekly")}
              >
                {selectedWeekInfo ? selectedWeekInfo.label : "Selected week"}
              </button>
            )}
          </div>

          <div className="flex min-w-0 w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:justify-end sm:gap-2">
            <div
              role="tablist"
              aria-label="Rank training groups by metric"
              className={styles.tablist}
            >
              <button
                type="button"
                role="tab"
                aria-selected={metric === "hours"}
                className={styles.tabButton}
                onClick={() => handleMetricChange("hours")}
              >
                Hours
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={metric === "distance"}
                className={styles.tabButton}
                onClick={() => handleMetricChange("distance")}
              >
                Distance
              </button>
              <button
                type="button"
                role="tab"
                aria-label="Avg / rower"
                aria-selected={metric === "average"}
                className={styles.tabButton}
                onClick={() => handleMetricChange("average")}
              >
                <span>Avg</span>
                <span className="hidden sm:inline">/ rower</span>
              </button>
            </div>

            {sortedGroups.length > 0 ? (
              <button
                type="button"
                aria-label={allExpanded ? "Collapse all" : "Expand all"}
                onClick={toggleExpandAll}
                className="touch-target inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-divider/60 bg-content2/50 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-content2"
              >
                {allExpanded ? "Collapse all" : "Expand all"}
              </button>
            ) : null}
          </div>
        </div>

        {mode === "coach" ? (
          <div
            role="group"
            aria-label="Filter training groups"
            className="flex flex-wrap items-center gap-1.5 border-t border-divider/40 pt-2"
          >
            <button
              type="button"
              aria-pressed={coachFilter === "all"}
              onClick={() => setCoachFilter("all")}
              className={cn(
                "touch-target inline-flex min-h-7 items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                coachFilter === "all"
                  ? "border-emerald-900 bg-emerald-950 text-[#fcf8f0]"
                  : "border-divider/60 bg-content2/45 text-default-700 hover:bg-content2",
              )}
            >
              All groups ({challenge.groups.length})
            </button>
            {challenge.viewerCoachGroupIds.length > 0 ? (
              <button
                type="button"
                aria-pressed={coachFilter === "mine"}
                onClick={() => setCoachFilter("mine")}
                className={cn(
                  "touch-target inline-flex min-h-7 items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                  coachFilter === "mine"
                    ? "border-emerald-900 bg-emerald-950 text-[#fcf8f0]"
                    : "border-divider/60 bg-content2/45 text-default-700 hover:bg-content2",
                )}
              >
                My group
              </button>
            ) : null}
            <button
              type="button"
              aria-pressed={needsAttentionOnly}
              onClick={() => setNeedsAttentionOnly((prev) => !prev)}
              className={cn(
                "touch-target inline-flex min-h-7 items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
                needsAttentionOnly
                  ? "border-amber-800 bg-amber-900 text-[#fcf8f0]"
                  : "border-divider/60 bg-content2/45 text-default-700 hover:bg-content2",
              )}
            >
              Needs attention{attentionCount > 0 ? ` (${attentionCount})` : ""}
            </button>

            <span
              aria-hidden="true"
              className="mx-0.5 hidden h-4 w-px bg-divider/70 sm:inline-block"
            />

            {coachFilterOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={coachFilter === option.id}
                onClick={() => setCoachFilter(option.id)}
                className={cn(
                  "touch-target inline-flex min-h-7 items-center rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                  coachFilter === option.id
                    ? "border-emerald-900 bg-emerald-950 font-semibold text-[#fcf8f0]"
                    : "border-divider/50 bg-transparent text-default-600 hover:bg-content2/70 hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <section aria-label="Holiday regatta standings">
        {sortedGroups.length === 0 ? (
          <div className="rounded-xl border border-divider/50 bg-content1 p-5 text-center">
            <p className="text-sm font-semibold text-foreground">
              No training groups match this filter.
            </p>
            <p className="mt-1 text-xs text-default-500">
              Reset the coach filter or turn off &ldquo;Needs attention&rdquo; to view all crews.
            </p>
          </div>
        ) : (
          <ol aria-label="Training group rankings" className="space-y-2">
            {sortedGroups.map((group) => {
              const stats = group[scope];
              const trueRank = trueRankByGroupId.get(group.id) ?? stats.rank;
              const isExpanded = expandedGroupIds.has(group.id);
              const isViewerGroup =
                group.id === challenge.viewerGroupId ||
                challenge.viewerCoachGroupIds.includes(group.id);
              const colors = LANE_COLORS[group.accentKey];
              const metricVal = getCompareValue(group, scope, metric);
              const laneRatio =
                metricVal > 0
                  ? Math.max(0.08, Math.min(1, metricVal / leaderValue))
                  : 0.04;
              const podiumBadgeClass = RANK_BADGE_STYLES[trueRank];
              const rosterId = `crew-roster-${group.id}`;

              const sortedMembers = [...group.members].sort((a, b) => {
                const aVal =
                  metric === "distance"
                    ? a[scope].totalDistance
                    : a[scope].totalMinutes;
                const bVal =
                  metric === "distance"
                    ? b[scope].totalDistance
                    : b[scope].totalMinutes;
                return (
                  bVal - aVal ||
                  (a.isLeader ? -1 : b.isLeader ? 1 : a.name.localeCompare(b.name))
                );
              });

              return (
                <li
                  key={group.id}
                  className={cn(
                    "overflow-hidden rounded-xl border bg-content1 shadow-sm transition-colors",
                    isViewerGroup
                      ? "border-emerald-700/45 ring-1 ring-emerald-700/20"
                      : "border-divider/55",
                  )}
                >
                  <div
                    onClick={(event) => {
                      const target = event.target as HTMLElement;
                      if (target.closest("a, button")) return;
                      toggleGroupExpanded(group.id);
                    }}
                    className="cursor-pointer px-3 py-2.5 transition-colors hover:bg-content2/30 sm:px-4 sm:py-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={cn(
                              "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums",
                              podiumBadgeClass,
                            )}
                            style={
                              podiumBadgeClass
                                ? undefined
                                : {
                                    backgroundColor: colors.badgeBg,
                                    color: colors.badgeText,
                                  }
                            }
                          >
                            #{trueRank}
                          </span>

                          <h3 className="min-w-0 break-words font-display text-sm font-bold text-foreground sm:text-base">
                            {group.name}
                          </h3>
                        </div>

                        {isViewerGroup ? (
                          <span className="rounded-full border border-emerald-700/30 bg-emerald-700/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            {mode === "coach" ? "Your assigned group" : "Your group"}
                          </span>
                        ) : null}

                        {stats.isFullBoatActive ? (
                          <span className="rounded-full border border-amber-600/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                            Full boat
                          </span>
                        ) : null}

                        <span className="hidden items-center gap-1.5 text-xs text-default-500 md:inline-flex">
                          <span>Coach {group.coachDisplayLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {stats.activeMemberCount}/{stats.memberCount} active
                          </span>
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <div className="flex items-baseline gap-1.5 text-right">
                          <span className="font-display text-sm font-bold tabular-nums text-foreground sm:text-base">
                            {formatPrimaryMetric(group)}
                          </span>
                          <span className="text-[11px] font-medium tabular-nums text-default-500">
                            {formatGapToLead(group, trueRank)}
                          </span>
                        </div>

                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={rosterId}
                          aria-label={`${isExpanded ? "Hide" : "View"} ${group.name} roster`}
                          onClick={() => toggleGroupExpanded(group.id)}
                          className="touch-target inline-flex min-h-7 items-center gap-1 rounded-lg border border-divider/60 bg-content2/60 px-2 py-1 text-xs font-semibold text-foreground transition-colors hover:bg-content2"
                        >
                          <span className="hidden sm:inline">
                            {isExpanded ? "Hide" : "Roster"}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="mt-1.5">
                      <CrewRaceLane
                        accentKey={group.accentKey}
                        ratio={laneRatio}
                        isLeadBoat={trueRank === 1 && metricVal > 0}
                        animationsPaused={animationsPaused}
                      />
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-default-600">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span className="md:hidden">
                          Coach{" "}
                          <strong className="font-semibold text-foreground">
                            {group.coachDisplayLabel}
                          </strong>
                        </span>

                        {metric !== "hours" ? (
                          <span className="tabular-nums">
                            <strong className="font-semibold text-foreground">
                              {formatMinutes(stats.totalMinutes)}
                            </strong>{" "}
                            <span className="text-default-500">
                              ({stats.sessions}s)
                            </span>
                          </span>
                        ) : (
                          <span className="tabular-nums text-default-500">
                            {stats.sessions}{" "}
                            {stats.sessions === 1 ? "session" : "sessions"}
                          </span>
                        )}

                        {metric !== "distance" ? (
                          <span className="tabular-nums font-semibold text-foreground">
                            {formatDistance(stats.totalDistance)}
                          </span>
                        ) : null}

                        {metric !== "average" ? (
                          <span className="tabular-nums">
                            <strong className="font-semibold text-foreground">
                              {formatMinutes(stats.avgMinutesPerMember)}
                            </strong>
                            /rower
                          </span>
                        ) : null}

                        <span className="tabular-nums md:hidden">
                          <strong className="font-semibold text-foreground">
                            {stats.activeMemberCount}/{stats.memberCount}
                          </strong>{" "}
                          active
                        </span>

                        {stats.activityTypes.length > 0 ? (
                          <span className="inline-flex items-center gap-1 text-default-500">
                            {stats.activityTypes.map((type) => (
                              <ActivityIcon
                                key={`${group.id}-${type}`}
                                type={type}
                                className="h-3.5 w-3.5"
                              />
                            ))}
                          </span>
                        ) : null}
                      </div>

                      {scope === "cumulative" && group.weekBreakdown.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-1 text-[11px] tabular-nums text-default-600">
                          {group.weekBreakdown.map((week) => (
                            <span
                              key={`${group.id}-wk-${week.weekNumber}`}
                              className="rounded bg-content2/75 px-1.5 py-0.5"
                            >
                              W{week.weekNumber}{" "}
                              <strong className="font-semibold text-foreground">
                                {formatMinutes(week.totalMinutes)}
                              </strong>
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    {mode === "coach" ? (
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-divider/40 pt-1.5 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-emerald-500/12 px-2 py-0.5 font-semibold text-emerald-800">
                            {group.weekly.metCount ?? 0} met
                          </span>
                          <span className="rounded-md bg-rose-500/12 px-2 py-0.5 font-semibold text-rose-800">
                            {group.weekly.missingMinutesCount ?? 0} missing
                          </span>
                          {(group.weekly.exemptCount ?? 0) > 0 ? (
                            <span className="rounded-md bg-content2 px-2 py-0.5 font-semibold text-default-600">
                              {group.weekly.exemptCount} exempt
                            </span>
                          ) : null}
                          {(group.weekly.pendingProofCount ?? 0) > 0 ? (
                            <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-semibold text-amber-900">
                              {group.weekly.pendingProofCount} pending
                            </span>
                          ) : null}
                        </div>

                        {(group.weekly.pendingProofCount ?? 0) > 0 ? (
                          <Link
                            href={`/coach/review?${new URLSearchParams({
                              ...(teamId ? { teamId } : {}),
                              weekStartAt: new Date(
                                challenge.selectedWeekStartAt,
                              ).toISOString(),
                            }).toString()}`}
                            className="touch-target inline-flex items-center font-semibold text-emerald-800 underline underline-offset-4 hover:text-emerald-950"
                          >
                            Review proofs
                          </Link>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {isExpanded ? (
                    <div
                      id={rosterId}
                      className="border-t border-divider/50 bg-content2/25 px-3 py-2 sm:px-4 sm:py-2.5"
                    >
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-default-600">
                        <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Crown
                              className="h-3 w-3 shrink-0 text-amber-600"
                              aria-hidden="true"
                            />
                            Leader:{" "}
                            <strong className="font-bold text-foreground">
                              {group.leaderName}
                            </strong>
                          </span>
                          <span>
                            · Responsible{" "}
                            {group.coaches.length > 1 ? "coaches" : "coach"}:{" "}
                            <strong className="font-semibold text-foreground">
                              {group.coaches.map((c) => c.name).join(" & ")}
                            </strong>
                          </span>
                        </span>
                        <span className="hidden text-default-500 sm:inline">
                          Time · Distance · Share
                        </span>
                      </div>

                      <ol
                        aria-label={`${group.name} roster`}
                        className="grid gap-x-6 divide-y divide-divider/35 lg:grid-cols-2 lg:divide-y-0"
                      >
                        {sortedMembers.map((member, memberIdx) => {
                          const memberStats = member[scope];
                          const coachAthleteHref =
                            mode === "coach" && member.athleteId
                              ? `/coach/athlete/${member.athleteId}${
                                  teamId
                                    ? `?teamId=${encodeURIComponent(teamId)}`
                                    : ""
                                }`
                              : null;

                          return (
                            <li
                              key={member.slotId}
                              className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 py-1.5 lg:border-b lg:border-divider/35"
                            >
                              <div className="flex min-w-[8rem] flex-1 items-center gap-1.5">
                                <span className="w-4 shrink-0 text-[11px] font-semibold tabular-nums text-default-400">
                                  {memberIdx + 1}
                                </span>
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  {coachAthleteHref ? (
                                    <Link
                                      href={coachAthleteHref}
                                      className={cn(
                                        "break-words text-[13px] leading-snug text-foreground underline decoration-divider underline-offset-4 hover:decoration-foreground",
                                        member.isLeader
                                          ? "font-bold"
                                          : "font-medium",
                                      )}
                                    >
                                      {member.name}
                                    </Link>
                                  ) : (
                                    <span
                                      className={cn(
                                        "break-words text-[13px] leading-snug text-foreground",
                                        member.isLeader
                                          ? "font-bold"
                                          : "font-medium",
                                      )}
                                    >
                                      {member.name}
                                    </span>
                                  )}
                                  {member.isLeader ? (
                                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-950">
                                      Leader
                                    </span>
                                  ) : null}
                                  {mode === "coach" &&
                                  (member.weekly.pendingProofCount ?? 0) > 0 ? (
                                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                      {member.weekly.pendingProofCount} pending
                                    </span>
                                  ) : null}
                                  {memberStats.activityTypes.length > 0 ? (
                                    <span className="inline-flex items-center gap-0.5 text-default-400">
                                      {memberStats.activityTypes.map((type) => (
                                        <ActivityIcon
                                          key={`${member.slotId}-${type}`}
                                          type={type}
                                          className="h-3 w-3"
                                        />
                                      ))}
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 text-right text-xs tabular-nums">
                                <span className="font-semibold text-foreground">
                                  {formatMinutes(memberStats.totalMinutes)}
                                </span>
                                <span className="text-default-500">
                                  {formatDistance(memberStats.totalDistance)}
                                </span>
                                <span className="min-w-[2.25rem] text-[11px] text-default-500">
                                  {memberStats.sharePercent}%
                                </span>
                                {scope === "weekly" &&
                                member.weekly.weeklyStatus ? (
                                  <WeeklyStatusBadge
                                    status={member.weekly.weeklyStatus}
                                  />
                                ) : null}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

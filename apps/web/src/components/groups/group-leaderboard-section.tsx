"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Crown, Shield, Users } from "lucide-react";

import { ActivityIcon } from "@/components/ui/activity-icon";
import { FilterChip } from "@/components/ui/filter-chip";
import { WeeklyStatusBadge } from "@/components/ui/weekly-status-badge";
import { formatDistance, formatMinutes } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { GroupAccentKey } from "@/server/config/training-group-periods";
import type {
  GroupChallengeData,
  GroupChallengeStanding,
} from "@/server/services/training-groups-service";
import { GroupRaceTrack, type GroupSortMetric } from "./group-race-track";
import { WinterChallengeBanner } from "./winter-challenge-banner";
import styles from "./winter-challenge.module.css";

const MOTION_STORAGE_KEY = "rowbook:festive-motion-paused";

const GROUP_PROGRESS_COLORS: Record<GroupAccentKey, string> = {
  crimson: "#b82e3d",
  pine: "#176048",
  frost: "#1d5b86",
  gold: "#9c6d14",
  cedar: "#6a427a",
};

const PODIUM_STYLES = [
  {
    rankLabel: "1st Place",
    border: "border-amber-500/50 bg-amber-50/70",
    stamp: "bg-amber-400 text-amber-950",
  },
  {
    rankLabel: "2nd Place",
    border: "border-sky-500/40 bg-sky-50/60",
    stamp: "bg-sky-200 text-sky-950",
  },
  {
    rankLabel: "3rd Place",
    border: "border-orange-500/40 bg-orange-50/60",
    stamp: "bg-orange-200 text-orange-950",
  },
];

type GroupLeaderboardSectionProps = {
  challenge: GroupChallengeData;
  mode: "athlete" | "coach";
  teamId?: string;
  onSelectWeekStart?: (weekStartIso: string) => void;
};

export function GroupLeaderboardSection({
  challenge,
  mode,
  teamId,
  onSelectWeekStart,
}: GroupLeaderboardSectionProps) {
  const [scope, setScope] = useState<"cumulative" | "weekly">("cumulative");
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

  const sortedGroups = useMemo(() => {
    const compareValue = (group: GroupChallengeStanding) => {
      const stats = group[scope];
      if (metric === "distance") return stats.totalDistance;
      if (metric === "average") return stats.avgMinutesPerMember;
      return stats.totalMinutes;
    };

    let filtered = [...challenge.groups];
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

    return filtered.sort(
      (left, right) =>
        compareValue(right) - compareValue(left) ||
        right[scope].totalMinutes - left[scope].totalMinutes ||
        right[scope].totalDistance - left[scope].totalDistance ||
        left.name.localeCompare(right.name),
    );
  }, [
    challenge.groups,
    challenge.viewerCoachGroupIds,
    coachFilter,
    metric,
    mode,
    needsAttentionOnly,
    scope,
  ]);

  const allSortedForRace = useMemo(() => {
    const compareValue = (group: GroupChallengeStanding) => {
      const stats = group[scope];
      if (metric === "distance") return stats.totalDistance;
      if (metric === "average") return stats.avgMinutesPerMember;
      return stats.totalMinutes;
    };

    return [...challenge.groups].sort(
      (left, right) =>
        compareValue(right) - compareValue(left) ||
        right[scope].totalMinutes - left[scope].totalMinutes ||
        right[scope].totalDistance - left[scope].totalDistance ||
        left.name.localeCompare(right.name),
    );
  }, [challenge.groups, metric, scope]);

  const handleScopeChange = (nextScope: "cumulative" | "weekly") => {
    setScope(nextScope);
    const scopeLabel =
      nextScope === "cumulative"
        ? "Full period"
        : `Week ${challenge.selectedWeekNumber}`;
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
        scope === "cumulative"
          ? "Full period"
          : `Week ${challenge.selectedWeekNumber}`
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
    challenge.weeks.find((w) => w.weekNumber === challenge.selectedWeekNumber) ??
    challenge.weeks[0];

  const topThree = allSortedForRace.slice(0, 3);

  return (
    <div className="space-y-6">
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

      <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-divider/50 bg-content1 p-4 shadow-sm sm:p-5">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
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
              Full period ({challenge.startDateEt.slice(5)} to{" "}
              {challenge.endDateEt.slice(5)})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === "weekly"}
              className={styles.tabButton}
              onClick={() => handleScopeChange("weekly")}
            >
              {selectedWeekInfo ? selectedWeekInfo.label : "Selected week"}
            </button>
          </div>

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
              aria-selected={metric === "average"}
              className={styles.tabButton}
              onClick={() => handleMetricChange("average")}
            >
              Avg / rower
            </button>
          </div>
        </div>

        {onSelectWeekStart && challenge.weeks.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-divider/40 pt-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-default-500">
              Challenge weeks:
            </span>
            {challenge.weeks.map((week) => {
              const iso = new Date(week.weekStartAt).toISOString();
              const isSelected = week.weekNumber === challenge.selectedWeekNumber;
              return (
                <FilterChip
                  key={week.weekNumber}
                  isActive={isSelected && scope === "weekly"}
                  onClick={() => {
                    onSelectWeekStart(iso);
                    setScope("weekly");
                    setStatusMessage(`Switched to ${week.label}`);
                  }}
                >
                  {week.label}
                </FilterChip>
              );
            })}
          </div>
        ) : null}

        {mode === "coach" ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-divider/40 pt-3">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-default-500">
              Coach filter:
            </span>
            <FilterChip
              isActive={coachFilter === "all"}
              onClick={() => setCoachFilter("all")}
            >
              All groups ({challenge.groups.length})
            </FilterChip>
            {challenge.viewerCoachGroupIds.length > 0 ? (
              <FilterChip
                isActive={coachFilter === "mine"}
                onClick={() => setCoachFilter("mine")}
              >
                My group
              </FilterChip>
            ) : null}
            {coachFilterOptions.map((option) => (
              <FilterChip
                key={option.id}
                isActive={coachFilter === option.id}
                onClick={() => setCoachFilter(option.id)}
              >
                {option.label}
              </FilterChip>
            ))}
            <FilterChip
              isActive={needsAttentionOnly}
              onClick={() => setNeedsAttentionOnly((prev) => !prev)}
            >
              Needs attention
            </FilterChip>
          </div>
        ) : null}
      </div>

      <GroupRaceTrack
        groups={allSortedForRace}
        scope={scope}
        metric={metric}
        viewerGroupId={challenge.viewerGroupId}
        viewerCoachGroupIds={challenge.viewerCoachGroupIds}
        animationsPaused={animationsPaused}
      />

      {topThree.length > 0 ? (
        <section aria-label="Top three training groups" className="grid gap-3 lg:grid-cols-3">
          {topThree.map((group, index) => {
            const stats = group[scope];
            const style = PODIUM_STYLES[index] ?? PODIUM_STYLES[2]!;
            return (
              <article
                key={group.id}
                className={cn(
                  "min-w-0 rounded-2xl border p-4 shadow-sm [overflow-wrap:anywhere]",
                  style.border,
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold",
                      style.stamp,
                    )}
                  >
                    {style.rankLabel}
                  </span>
                  <span className="text-xs font-semibold text-default-600">
                    Coach: {group.coachDisplayLabel}
                  </span>
                </div>
                <h3 className="mt-2.5 break-words font-display text-lg font-bold text-foreground">
                  {group.name}
                </h3>
                <p className="mt-0.5 break-words text-xs text-default-600">
                  Leader: <strong className="font-bold text-foreground">{group.leaderName}</strong>
                </p>
                <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,6.5rem),1fr))] gap-2 border-t border-divider/40 pt-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-default-500">
                      Time
                    </p>
                    <p className="font-display text-xl font-bold tabular-nums text-foreground">
                      {formatMinutes(stats.totalMinutes)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-default-500">
                      Distance
                    </p>
                    <p className="font-display text-xl font-bold tabular-nums text-foreground">
                      {formatDistance(stats.totalDistance)}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-default-600">
                  {stats.activeMemberCount} of {stats.memberCount} rowers active ·{" "}
                  {formatMinutes(stats.avgMinutesPerMember)} avg
                </p>
              </article>
            );
          })}
        </section>
      ) : null}

      <section aria-label="Detailed training group standings" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-foreground">
              Crew Breakdown
            </h3>
            <p className="text-xs text-default-500">
              {sortedGroups.length} of {challenge.groups.length} groups shown · Bold name marks each group leader.
            </p>
          </div>
          {sortedGroups.length > 0 ? (
            <button
              type="button"
              onClick={toggleExpandAll}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-divider/60 bg-content1 px-3 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-content2"
            >
              {allExpanded ? "Collapse all rosters" : "Expand all rosters"}
            </button>
          ) : null}
        </div>

        {sortedGroups.length === 0 ? (
          <div className="rounded-2xl border border-divider/50 bg-content1 p-6 text-center">
            <p className="text-sm font-semibold text-foreground">
              No training groups match this filter.
            </p>
            <p className="mt-1 text-xs text-default-500">
              Reset the coach filter or turn off &ldquo;Needs attention&rdquo; to view all five crews.
            </p>
          </div>
        ) : (
          <ol aria-label="Training group rankings" className="space-y-4">
            {sortedGroups.map((group, index) => {
              const stats = group[scope];
              const isExpanded = expandedGroupIds.has(group.id);
              const isViewerGroup =
                group.id === challenge.viewerGroupId ||
                challenge.viewerCoachGroupIds.includes(group.id);
              const progressColor = GROUP_PROGRESS_COLORS[group.accentKey];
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
                    "overflow-hidden rounded-2xl border bg-content1 shadow-sm",
                    isViewerGroup
                      ? "border-emerald-700/45 ring-1 ring-emerald-700/20"
                      : "border-divider/50",
                  )}
                >
                  <div className="space-y-4 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-content2 px-2 text-xs font-bold tabular-nums text-foreground">
                            #{index + 1}
                          </span>
                          <h4 className="font-display text-lg font-bold text-foreground">
                            {group.name}
                          </h4>
                          {isViewerGroup ? (
                            <span className="rounded-full border border-emerald-700/30 bg-emerald-700/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              {mode === "coach" ? "Your assigned group" : "Your group"}
                            </span>
                          ) : null}
                          {stats.isFullBoatActive ? (
                            <span className="rounded-full border border-amber-600/30 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                              Full boat active
                            </span>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-default-600 [overflow-wrap:anywhere]">
                          <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
                            <Crown className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                            <span>Leader:</span>{" "}
                            <strong className="break-words font-bold text-foreground">
                              {group.leaderName}
                            </strong>
                          </span>
                          <span className="inline-flex min-w-0 flex-wrap items-center gap-1">
                            <Shield className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                            <span>Coach:</span>{" "}
                            <strong className="break-words font-semibold text-foreground">
                              {group.coachDisplayLabel}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5 text-default-500" aria-hidden="true" />
                            {group.memberCount} rowers
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {group.weekly.activityTypes.length > 0 ? (
                          <div className="flex items-center gap-1 rounded-full border border-divider/40 bg-content2/70 px-2.5 py-1">
                            {stats.activityTypes.map((type) => (
                              <ActivityIcon key={`${group.id}-${type}`} type={type} />
                            ))}
                          </div>
                        ) : null}
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleGroupExpanded(group.id)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-divider/60 bg-content2/70 px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-content2"
                        >
                          <span>{isExpanded ? "Hide roster" : "View roster"}</span>
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="rounded-xl bg-content2/55 px-3.5 py-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-default-500">
                          Total time
                        </p>
                        <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-foreground">
                          {formatMinutes(stats.totalMinutes)}
                        </p>
                        <p className="text-[11px] tabular-nums text-default-500">
                          {stats.totalMinutes.toLocaleString("en-US")} min · {stats.sessions} sessions
                        </p>
                      </div>

                      <div className="rounded-xl bg-content2/55 px-3.5 py-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-default-500">
                          Total distance
                        </p>
                        <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-foreground">
                          {formatDistance(stats.totalDistance)}
                        </p>
                        <p className="text-[11px] tabular-nums text-default-500">
                          {stats.avgHr ? `Avg ${Math.round(stats.avgHr)} bpm` : "No HR logged"}
                        </p>
                      </div>

                      <div className="rounded-xl bg-content2/55 px-3.5 py-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-default-500">
                          Average / rower
                        </p>
                        <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-foreground">
                          {formatMinutes(stats.avgMinutesPerMember)}
                        </p>
                        <p className="text-[11px] tabular-nums text-default-500">
                          {formatDistance(stats.avgDistancePerMember)} / rower
                        </p>
                      </div>

                      <div className="rounded-xl bg-content2/55 px-3.5 py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-default-500">
                            Participation
                          </p>
                          <span className="text-xs font-bold tabular-nums text-foreground">
                            {stats.activeMemberCount}/{stats.memberCount}
                          </span>
                        </div>
                        <div className="mt-2">
                          <progress
                            className={styles.participationProgress}
                            style={
                              {
                                "--group-progress-fill": progressColor,
                              } as CSSProperties
                            }
                            value={stats.activeMemberCount}
                            max={Math.max(1, stats.memberCount)}
                            aria-label={`${group.name} participation`}
                          />
                        </div>
                        <p className="mt-1 text-[11px] tabular-nums text-default-500">
                          {stats.participationRate}% logged
                        </p>
                      </div>
                    </div>

                    {scope === "cumulative" && group.weekBreakdown.length > 0 ? (
                      <div className="grid gap-2 border-t border-divider/40 pt-3 sm:grid-cols-3">
                        {group.weekBreakdown.map((week) => (
                          <div
                            key={`${group.id}-wk-${week.weekNumber}`}
                            className="flex items-center justify-between rounded-lg bg-content2/40 px-3 py-2 text-xs"
                          >
                            <span className="font-medium text-default-600">
                              {week.label}
                            </span>
                            <span className="font-semibold tabular-nums text-foreground">
                              {formatMinutes(week.totalMinutes)} ·{" "}
                              {formatDistance(week.totalDistance)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {mode === "coach" ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider/40 pt-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-800">
                            Met weekly target: {group.weekly.metCount ?? 0}
                          </span>
                          <span className="rounded-full bg-rose-500/15 px-2.5 py-1 font-semibold text-rose-800">
                            Missing minutes: {group.weekly.missingMinutesCount ?? 0}
                          </span>
                          {(group.weekly.exemptCount ?? 0) > 0 ? (
                            <span className="rounded-full bg-content2 px-2.5 py-1 font-semibold text-default-600">
                              Exempt: {group.weekly.exemptCount}
                            </span>
                          ) : null}
                          <span className="rounded-full bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-900">
                            Pending proofs: {group.weekly.pendingProofCount ?? 0}
                          </span>
                        </div>
                        {(group.weekly.pendingProofCount ?? 0) > 0 ? (
                          <Link
                            href={`/coach/review?${new URLSearchParams({
                              ...(teamId ? { teamId } : {}),
                              weekStartAt: new Date(
                                challenge.selectedWeekStartAt,
                              ).toISOString(),
                            }).toString()}`}
                            className="inline-flex min-h-11 items-center font-semibold text-emerald-800 underline underline-offset-4 hover:text-emerald-950"
                          >
                            Review pending proofs
                          </Link>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  {isExpanded ? (
                    <div className="border-t border-divider/50 bg-content2/30 p-4 sm:px-5">
                      <ul
                        aria-label={`${group.name} roster`}
                        className="divide-y divide-divider/40"
                      >
                        {sortedMembers.map((member) => {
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
                              className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  {coachAthleteHref ? (
                                    <Link
                                      href={coachAthleteHref}
                                      className={cn(
                                        "break-words text-sm text-foreground underline decoration-divider underline-offset-4 hover:decoration-foreground",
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
                                        "break-words text-sm text-foreground",
                                        member.isLeader
                                          ? "font-bold"
                                          : "font-medium",
                                      )}
                                    >
                                      {member.name}
                                    </span>
                                  )}
                                  {member.isLeader ? (
                                    <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-950">
                                      Leader
                                    </span>
                                  ) : null}
                                  {mode === "coach" &&
                                  (member.weekly.pendingProofCount ?? 0) > 0 ? (
                                    <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                                      {member.weekly.pendingProofCount} pending
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-default-500">
                                  <span className="font-semibold tabular-nums text-foreground">
                                    {formatMinutes(memberStats.totalMinutes)}
                                  </span>
                                  <span className="tabular-nums">
                                    {formatDistance(memberStats.totalDistance)}
                                  </span>
                                  <span className="tabular-nums">
                                    {memberStats.sessions}{" "}
                                    {memberStats.sessions === 1
                                      ? "session"
                                      : "sessions"}
                                  </span>
                                  {memberStats.sharePercent > 0 ? (
                                    <span className="tabular-nums">
                                      {memberStats.sharePercent}% of crew
                                    </span>
                                  ) : null}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {memberStats.activityTypes.length > 0 ? (
                                  <div className="flex items-center gap-1 rounded-full border border-divider/40 bg-content1 px-2 py-0.5">
                                    {memberStats.activityTypes.map((type) => (
                                      <ActivityIcon
                                        key={`${member.slotId}-${type}`}
                                        type={type}
                                      />
                                    ))}
                                  </div>
                                ) : null}
                                {scope === "weekly" && member.weekly.weeklyStatus ? (
                                  <WeeklyStatusBadge
                                    status={member.weekly.weeklyStatus}
                                  />
                                ) : null}
                              </div>
                            </li>
                          );
                        })}
                      </ul>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-divider/50 pt-3 text-xs text-default-600">
                        <span>
                          Responsible{" "}
                          {group.coaches.length > 1 ? "coaches" : "coach"}:{" "}
                          <strong className="font-semibold text-foreground">
                            {group.coaches.map((c) => c.name).join(" & ")}
                          </strong>{" "}
                          ({group.coachDisplayLabel})
                        </span>
                      </div>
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

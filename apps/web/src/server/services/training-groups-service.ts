import {
  ActivityType,
  DEFAULT_TIMEZONE,
  PENDING_PROOF_STATUSES,
  ValidationStatus,
  WeeklyStatus,
  getWeekStartAt,
  isWorkoutCredited,
  toDateTime,
} from "@rowbook/shared";
import { prisma } from "@/db/client";
import {
  GroupAccentKey,
  GroupPersonMatcher,
  TRAINING_GROUP_PERIODS,
  TrainingGroupPeriodConfig,
  TrainingGroupPeriodWeek,
  getPeriodWeeks,
} from "@/server/config/training-group-periods";
import { listTeamAthletes } from "@/server/repositories/users";
import { getEffectiveWeeklyTargetsForTeamWeek } from "@/server/services/weekly-target-service";
import { getWeightedAvgHr } from "@/server/utils/heart-rate";

export type GroupRosterUser = {
  id: string;
  name: string | null;
  email: string;
};

export type GroupChallengeEntryInput = {
  athleteId: string;
  activityType: ActivityType;
  date: Date;
  weekStartAt: Date;
  minutes: number;
  distance: number;
  avgHr: number | null;
  validationStatus: ValidationStatus;
  creditPolicyVersion: number;
};

export type GroupChallengeMemberMetrics = {
  totalMinutes: number;
  totalHours: number;
  totalDistance: number;
  sessions: number;
  avgHr: number | null;
  activityTypes: ActivityType[];
  sharePercent: number;
  weeklyStatus?: WeeklyStatus;
  requiredMinutes?: number;
  pendingProofCount?: number;
  rejectedProofCount?: number;
  missingMinutes?: boolean;
};

export type GroupChallengeMember = {
  slotId: string;
  athleteId: string | null;
  name: string;
  sheetAlias: string | null;
  isLeader: boolean;
  isMatched: boolean;
  weekly: GroupChallengeMemberMetrics;
  cumulative: GroupChallengeMemberMetrics;
};

export type GroupChallengeCoach = {
  slotId: string;
  coachId: string | null;
  name: string;
  shortLabel: string;
};

export type GroupChallengeScopeMetrics = {
  rank: number;
  totalMinutes: number;
  totalHours: number;
  totalDistance: number;
  avgMinutesPerMember: number;
  avgDistancePerMember: number;
  avgHr: number | null;
  sessions: number;
  activeMemberCount: number;
  memberCount: number;
  eligibleMemberCount: number;
  participationRate: number;
  isFullBoatActive: boolean;
  activityTypes: ActivityType[];
  minutesBehindLeader: number;
  minutesToNextRank: number;
  distanceBehindLeader: number;
  previousWeekMinutes: number | null;
  metCount?: number;
  notMetCount?: number;
  exemptCount?: number;
  missingMinutesCount?: number;
  pendingProofCount?: number;
  rejectedProofCount?: number;
};

export type GroupWeekBreakdown = {
  weekNumber: number;
  label: string;
  weekStartAt: Date;
  totalMinutes: number;
  totalDistance: number;
};

export type GroupChallengeStanding = {
  id: string;
  name: string;
  shortName: string;
  accentKey: GroupAccentKey;
  leaderName: string;
  leaderAthleteId: string | null;
  coachDisplayLabel: string;
  coaches: GroupChallengeCoach[];
  memberCount: number;
  weekly: GroupChallengeScopeMetrics;
  cumulative: GroupChallengeScopeMetrics;
  weekBreakdown: GroupWeekBreakdown[];
  members: GroupChallengeMember[];
};

export type GroupChallengeData = {
  id: string;
  title: string;
  subtitle: string;
  theme: "christmas" | "standard";
  startDateEt: string;
  endDateEt: string;
  periodLabel: string;
  phase: "UPCOMING" | "ACTIVE" | "COMPLETED";
  totalDays: number;
  currentDay: number;
  daysRemaining: number;
  selectedWeekNumber: number;
  selectedWeekStartAt: Date;
  selectedWeekEndAt: Date;
  totalWeeks: number;
  weeks: Array<{
    weekNumber: number;
    label: string;
    weekStartAt: Date;
    weekEndAt: Date;
  }>;
  viewerGroupId: string | null;
  viewerCoachGroupIds: string[];
  totals: {
    weeklyMinutes: number;
    weeklyHours: number;
    weeklyDistance: number;
    weeklyActiveMembers: number;
    cumulativeMinutes: number;
    cumulativeHours: number;
    cumulativeDistance: number;
    cumulativeActiveMembers: number;
    totalMembers: number;
  };
  groups: GroupChallengeStanding[];
};

export type AthleteGroupChallengeSummary = {
  challengeId: string;
  challengeTitle: string;
  theme: "christmas" | "standard";
  periodLabel: string;
  weekNumber: number;
  totalWeeks: number;
  phase: "UPCOMING" | "ACTIVE" | "COMPLETED";
  currentDay: number;
  totalDays: number;
  groupId: string;
  groupName: string;
  shortName: string;
  leaderName: string;
  coachDisplayLabel: string;
  rank: number;
  totalGroups: number;
  weeklyMinutes: number;
  weeklyDistance: number;
  cumulativeMinutes: number;
  cumulativeHours: number;
  cumulativeDistance: number;
  activeMemberCount: number;
  memberCount: number;
  minutesToOvertakeAbove: number;
  nextGroupName: string | null;
  leadOverSecondMinutes: number;
};

const normalizeText = (value: string | null | undefined): string =>
  (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");

const roundOneDecimal = (value: number): number => Math.round(value * 10) / 10;

const roundTwoDecimals = (value: number): number => Math.round(value * 100) / 100;

const matchesTeam = (
  period: TrainingGroupPeriodConfig,
  team: { id: string; name?: string | null },
): boolean => {
  if (period.teamIds?.includes(team.id)) {
    return true;
  }
  const normalizedTeamName = normalizeText(team.name);
  if (!normalizedTeamName) {
    return false;
  }
  return period.teamNames.some(
    (name) => normalizeText(name) === normalizedTeamName,
  );
};

export const isWeekInAnyGroupPeriod = (
  weekStartAt: Date,
  periods: TrainingGroupPeriodConfig[] = TRAINING_GROUP_PERIODS,
): boolean => {
  const normalizedMs = getWeekStartAt(weekStartAt).getTime();
  return periods.some((period) =>
    getPeriodWeeks(period).some(
      (week) => week.weekStartAt.getTime() === normalizedMs,
    ),
  );
};

export const findGroupPeriodForTeamWeek = (
  team: { id: string; name?: string | null },
  weekStartAt: Date,
  periods: TrainingGroupPeriodConfig[] = TRAINING_GROUP_PERIODS,
): {
  period: TrainingGroupPeriodConfig;
  weeks: TrainingGroupPeriodWeek[];
  selectedWeek: TrainingGroupPeriodWeek;
} | null => {
  const normalizedMs = getWeekStartAt(weekStartAt).getTime();
  for (const period of periods) {
    if (!matchesTeam(period, team)) continue;
    const weeks = getPeriodWeeks(period);
    const selectedWeek = weeks.find(
      (week) => week.weekStartAt.getTime() === normalizedMs,
    );
    if (selectedWeek) {
      return { period, weeks, selectedWeek };
    }
  }
  return null;
};

export const findGroupPeriodForCoachView = (
  team: { id: string; name?: string | null },
  requestedWeekStartAt?: Date,
  now = new Date(),
  periods: TrainingGroupPeriodConfig[] = TRAINING_GROUP_PERIODS,
): {
  period: TrainingGroupPeriodConfig;
  weeks: TrainingGroupPeriodWeek[];
  selectedWeek: TrainingGroupPeriodWeek;
} | null => {
  for (const period of periods) {
    if (!matchesTeam(period, team)) continue;
    const weeks = getPeriodWeeks(period);
    if (weeks.length === 0) continue;

    if (requestedWeekStartAt) {
      const requestedMs = getWeekStartAt(requestedWeekStartAt).getTime();
      const matchedWeek = weeks.find(
        (week) => week.weekStartAt.getTime() === requestedMs,
      );
      if (matchedWeek) {
        return { period, weeks, selectedWeek: matchedWeek };
      }
    }

    const currentWeekMs = getWeekStartAt(now).getTime();
    const currentChallengeWeek = weeks.find(
      (week) => week.weekStartAt.getTime() === currentWeekMs,
    );
    if (currentChallengeWeek) {
      return { period, weeks, selectedWeek: currentChallengeWeek };
    }

    const lastWeek = weeks[weeks.length - 1]!;
    const firstWeek = weeks[0]!;
    const selectedWeek =
      now.getTime() >= lastWeek.weekEndAt.getTime() ? lastWeek : firstWeek;
    return { period, weeks, selectedWeek };
  }
  return null;
};

const matchPersonInPool = (
  matcher: GroupPersonMatcher,
  pool: GroupRosterUser[],
  usedIds: Set<string>,
  useFallback: boolean,
): GroupRosterUser | null => {
  const emails = (useFallback ? matcher.fallbackEmails : matcher.emails) ?? [];
  const aliases =
    (useFallback ? matcher.fallbackNameAliases : matcher.nameAliases) ?? [];

  if (emails.length > 0) {
    const emailSet = new Set(emails.map(normalizeText));
    const byEmail = pool.find(
      (user) => !usedIds.has(user.id) && emailSet.has(normalizeText(user.email)),
    );
    if (byEmail) {
      return byEmail;
    }
  }

  if (aliases.length > 0) {
    const aliasSet = new Set(aliases.map(normalizeText));
    const byName = pool.find(
      (user) => !usedIds.has(user.id) && aliasSet.has(normalizeText(user.name)),
    );
    if (byName) {
      return byName;
    }
  }

  return null;
};

const computeChallengeProgress = (
  period: TrainingGroupPeriodConfig,
  now: Date,
): {
  phase: "UPCOMING" | "ACTIVE" | "COMPLETED";
  totalDays: number;
  currentDay: number;
  daysRemaining: number;
} => {
  const startDt = toDateTime(`${period.startDateEt}T00:00:00`, DEFAULT_TIMEZONE).startOf("day");
  const endDt = toDateTime(`${period.endDateEt}T00:00:00`, DEFAULT_TIMEZONE).startOf("day");
  const nowDt = toDateTime(now, DEFAULT_TIMEZONE).startOf("day");
  const totalDays = Math.max(1, Math.round(endDt.diff(startDt, "days").days) + 1);
  const diffDays = Math.round(nowDt.diff(startDt, "days").days);

  if (diffDays < 0) {
    return {
      phase: "UPCOMING",
      totalDays,
      currentDay: 0,
      daysRemaining: totalDays,
    };
  }
  if (diffDays >= totalDays) {
    return {
      phase: "COMPLETED",
      totalDays,
      currentDay: totalDays,
      daysRemaining: 0,
    };
  }
  const currentDay = diffDays + 1;
  return {
    phase: "ACTIVE",
    totalDays,
    currentDay,
    daysRemaining: Math.max(0, totalDays - currentDay),
  };
};

type ResolveTargetFn = (athleteId: string) => {
  requiredMinutes: number;
  isExempt: boolean;
};

export const buildGroupChallengeData = (params: {
  period: TrainingGroupPeriodConfig;
  weeks: TrainingGroupPeriodWeek[];
  selectedWeek: TrainingGroupPeriodWeek;
  athletes: GroupRosterUser[];
  coaches: GroupRosterUser[];
  entries: GroupChallengeEntryInput[];
  resolveWeeklyTarget: ResolveTargetFn;
  actor?: {
    id: string;
    email?: string | null;
    role: "ATHLETE" | "COACH" | "ADMIN";
  } | null;
  includeCoachTelemetry: boolean;
  now?: Date;
}): GroupChallengeData => {
  const {
    period,
    weeks,
    selectedWeek,
    athletes,
    coaches,
    entries,
    resolveWeeklyTarget,
    actor,
    includeCoachTelemetry,
    now = new Date(),
  } = params;

  // Two-pass deterministic athlete matching so primary matches always win before fallbacks.
  const usedAthleteIds = new Set<string>();
  const matchedAthleteBySlot = new Map<string, GroupRosterUser | null>();

  for (const group of period.groups) {
    for (const member of group.members) {
      const match = matchPersonInPool(member, athletes, usedAthleteIds, false);
      if (match) {
        usedAthleteIds.add(match.id);
        matchedAthleteBySlot.set(member.slotId, match);
      }
    }
  }

  for (const group of period.groups) {
    for (const member of group.members) {
      if (matchedAthleteBySlot.has(member.slotId)) continue;
      const match = matchPersonInPool(member, athletes, usedAthleteIds, true);
      if (match) {
        usedAthleteIds.add(match.id);
      }
      matchedAthleteBySlot.set(member.slotId, match);
    }
  }

  // Match coaches per slot (same coach could theoretically supervise >1 group in future configs,
  // so track used coaches per group rather than globally).
  const matchedCoachBySlot = new Map<string, GroupRosterUser | null>();
  for (const group of period.groups) {
    const usedInGroup = new Set<string>();
    for (const coachSlot of group.coaches) {
      const primary = matchPersonInPool(coachSlot, coaches, usedInGroup, false);
      const matched =
        primary ?? matchPersonInPool(coachSlot, coaches, usedInGroup, true);
      if (matched) {
        usedInGroup.add(matched.id);
      }
      matchedCoachBySlot.set(coachSlot.slotId, matched);
    }
  }

  const firstWeek = weeks[0]!;
  const lastWeek = weeks[weeks.length - 1]!;
  const selectedWeekStartMs = selectedWeek.weekStartAt.getTime();
  const selectedWeekEndMs = selectedWeek.weekEndAt.getTime();
  const previousChallengeWeek =
    weeks.find((w) => w.weekNumber === selectedWeek.weekNumber - 1) ?? null;

  // Partition entries by athlete into weekly, previous challenge week, and cumulative period buckets.
  const weeklyEntriesByAthlete = new Map<string, GroupChallengeEntryInput[]>();
  const prevWeekEntriesByAthlete = new Map<string, GroupChallengeEntryInput[]>();
  const periodEntriesByAthlete = new Map<string, GroupChallengeEntryInput[]>();
  const weekBucketsByAthlete = new Map<
    string,
    Map<number, { minutes: number; distance: number }>
  >();

  for (const entry of entries) {
    const entryWeekMs = getWeekStartAt(entry.weekStartAt).getTime();

    if (
      entryWeekMs >= selectedWeekStartMs &&
      entryWeekMs < selectedWeekEndMs
    ) {
      const list = weeklyEntriesByAthlete.get(entry.athleteId) ?? [];
      list.push(entry);
      weeklyEntriesByAthlete.set(entry.athleteId, list);
    }

    if (
      previousChallengeWeek &&
      entryWeekMs >= previousChallengeWeek.weekStartAt.getTime() &&
      entryWeekMs < previousChallengeWeek.weekEndAt.getTime()
    ) {
      const list = prevWeekEntriesByAthlete.get(entry.athleteId) ?? [];
      list.push(entry);
      prevWeekEntriesByAthlete.set(entry.athleteId, list);
    }

    if (
      entryWeekMs >= firstWeek.weekStartAt.getTime() &&
      entryWeekMs < lastWeek.weekEndAt.getTime()
    ) {
      const entryDateIso = toDateTime(entry.date, DEFAULT_TIMEZONE).toISODate();
      if (!entryDateIso || entryDateIso >= period.startDateEt) {
        const list = periodEntriesByAthlete.get(entry.athleteId) ?? [];
        list.push(entry);
        periodEntriesByAthlete.set(entry.athleteId, list);

        if (isWorkoutCredited(entry)) {
          const matchedWeek = weeks.find(
            (w) =>
              entryWeekMs >= w.weekStartAt.getTime() &&
              entryWeekMs < w.weekEndAt.getTime(),
          );
          if (matchedWeek) {
            const perWeek =
              weekBucketsByAthlete.get(entry.athleteId) ?? new Map();
            const current = perWeek.get(matchedWeek.weekNumber) ?? {
              minutes: 0,
              distance: 0,
            };
            current.minutes += entry.minutes;
            current.distance += entry.distance;
            perWeek.set(matchedWeek.weekNumber, current);
            weekBucketsByAthlete.set(entry.athleteId, perWeek);
          }
        }
      }
    }
  }

  const summarizeMemberEntries = (
    memberEntries: GroupChallengeEntryInput[],
    options: {
      athleteId: string | null;
      includeWeeklyStatus: boolean;
      includeCoachCounts: boolean;
    },
  ): Omit<GroupChallengeMemberMetrics, "sharePercent"> => {
    const credited = memberEntries.filter(isWorkoutCredited);
    let totalMinutes = 0;
    let totalDistance = 0;
    const activitySet = new Set<ActivityType>();

    for (const entry of credited) {
      totalMinutes += entry.minutes;
      totalDistance += entry.distance;
      activitySet.add(entry.activityType);
    }

    const base: Omit<GroupChallengeMemberMetrics, "sharePercent"> = {
      totalMinutes,
      totalHours: roundOneDecimal(totalMinutes / 60),
      totalDistance: roundTwoDecimals(totalDistance),
      sessions: credited.length,
      avgHr: getWeightedAvgHr(credited),
      activityTypes: Array.from(activitySet),
    };

    if (options.includeWeeklyStatus && options.athleteId) {
      const target = resolveWeeklyTarget(options.athleteId);
      const status: WeeklyStatus = target.isExempt
        ? "EXEMPT"
        : totalMinutes >= target.requiredMinutes
          ? "MET"
          : "NOT_MET";
      base.weeklyStatus = status;
      base.requiredMinutes = target.requiredMinutes;
      if (options.includeCoachCounts) {
        base.missingMinutes =
          !target.isExempt && target.requiredMinutes > 0 && status === "NOT_MET";
      }
    }

    if (options.includeCoachCounts) {
      base.pendingProofCount = memberEntries.filter((e) =>
        PENDING_PROOF_STATUSES.has(e.validationStatus),
      ).length;
      base.rejectedProofCount = memberEntries.filter(
        (e) => e.validationStatus === "REJECTED",
      ).length;
    }

    return base;
  };

  const actorEmailNormalized = normalizeText(actor?.email);
  let viewerGroupId: string | null = null;
  const viewerCoachGroupIds: string[] = [];

  const draftGroups: GroupChallengeStanding[] = period.groups.map((group) => {
    const resolvedCoaches: GroupChallengeCoach[] = group.coaches.map((slot) => {
      const matched = matchedCoachBySlot.get(slot.slotId) ?? null;
      return {
        slotId: slot.slotId,
        coachId: matched?.id ?? null,
        name: matched?.name ?? slot.displayName,
        shortLabel: slot.shortLabel ?? slot.displayName,
      };
    });

    const isViewerLinkedCoach =
      Boolean(actor) &&
      (actor!.role === "COACH" || actor!.role === "ADMIN") &&
      (resolvedCoaches.some((c) => c.coachId === actor!.id) ||
        group.coaches.some((slot) =>
          [...(slot.emails ?? []), ...(slot.fallbackEmails ?? [])]
            .map(normalizeText)
            .includes(actorEmailNormalized),
        ) ||
        (group.extraCoachRecognitionEmails ?? [])
          .map(normalizeText)
          .includes(actorEmailNormalized));

    if (isViewerLinkedCoach) {
      viewerCoachGroupIds.push(group.id);
      if (!viewerGroupId) {
        viewerGroupId = group.id;
      }
    }

    const rawMembers = group.members.map((slot) => {
      const matched = matchedAthleteBySlot.get(slot.slotId) ?? null;
      const athleteId = matched?.id ?? null;

      if (
        actor?.role === "ATHLETE" &&
        ((athleteId && athleteId === actor.id) ||
          (actorEmailNormalized &&
            [...(slot.emails ?? []), ...(slot.fallbackEmails ?? [])]
              .map(normalizeText)
              .includes(actorEmailNormalized)))
      ) {
        viewerGroupId = group.id;
      }

      const memberWeeklyEntries = athleteId
        ? (weeklyEntriesByAthlete.get(athleteId) ?? [])
        : [];
      const memberPeriodEntries = athleteId
        ? (periodEntriesByAthlete.get(athleteId) ?? [])
        : [];

      const weeklyMetrics = summarizeMemberEntries(memberWeeklyEntries, {
        athleteId,
        includeWeeklyStatus: true,
        includeCoachCounts: includeCoachTelemetry,
      });
      const cumulativeMetrics = summarizeMemberEntries(memberPeriodEntries, {
        athleteId,
        includeWeeklyStatus: false,
        includeCoachCounts: includeCoachTelemetry,
      });

      const resolvedName = matched?.name ?? slot.displayName;
      const sheetAlias =
        slot.shortLabel &&
        normalizeText(slot.shortLabel) !== normalizeText(resolvedName)
          ? slot.shortLabel
          : null;

      return {
        slotId: slot.slotId,
        athleteId,
        name: resolvedName,
        sheetAlias,
        isLeader: Boolean(slot.isLeader || slot.slotId === group.leaderSlotId),
        isMatched: Boolean(matched),
        weeklyMetrics,
        cumulativeMetrics,
        memberWeeklyEntries,
        memberPeriodEntries,
      };
    });

    const weeklyTotalMinutes = rawMembers.reduce(
      (sum, m) => sum + m.weeklyMetrics.totalMinutes,
      0,
    );
    const weeklyTotalDistance = roundTwoDecimals(
      rawMembers.reduce((sum, m) => sum + m.weeklyMetrics.totalDistance, 0),
    );
    const cumulativeTotalMinutes = rawMembers.reduce(
      (sum, m) => sum + m.cumulativeMetrics.totalMinutes,
      0,
    );
    const cumulativeTotalDistance = roundTwoDecimals(
      rawMembers.reduce((sum, m) => sum + m.cumulativeMetrics.totalDistance, 0),
    );

    const members: GroupChallengeMember[] = rawMembers.map((m) => ({
      slotId: m.slotId,
      athleteId: m.athleteId,
      name: m.name,
      sheetAlias: m.sheetAlias,
      isLeader: m.isLeader,
      isMatched: m.isMatched,
      weekly: {
        ...m.weeklyMetrics,
        sharePercent:
          weeklyTotalMinutes > 0
            ? Math.round((m.weeklyMetrics.totalMinutes / weeklyTotalMinutes) * 100)
            : 0,
      },
      cumulative: {
        ...m.cumulativeMetrics,
        sharePercent:
          cumulativeTotalMinutes > 0
            ? Math.round(
                (m.cumulativeMetrics.totalMinutes / cumulativeTotalMinutes) * 100,
              )
            : 0,
      },
    }));

    const memberCount = members.length;
    const allWeeklyCredited = rawMembers.flatMap((m) =>
      m.memberWeeklyEntries.filter(isWorkoutCredited),
    );
    const allCumulativeCredited = rawMembers.flatMap((m) =>
      m.memberPeriodEntries.filter(isWorkoutCredited),
    );

    const weeklyActivitySet = new Set<ActivityType>();
    for (const e of allWeeklyCredited) weeklyActivitySet.add(e.activityType);
    const cumulativeActivitySet = new Set<ActivityType>();
    for (const e of allCumulativeCredited)
      cumulativeActivitySet.add(e.activityType);

    const weeklyActiveMembers = members.filter(
      (m) => m.weekly.totalMinutes > 0,
    ).length;
    const cumulativeActiveMembers = members.filter(
      (m) => m.cumulative.totalMinutes > 0,
    ).length;

    const exemptCount = members.filter(
      (m) => m.weekly.weeklyStatus === "EXEMPT",
    ).length;
    const eligibleMemberCount = Math.max(0, memberCount - exemptCount);

    const previousWeekMinutes = previousChallengeWeek
      ? rawMembers.reduce((sum, m) => {
          if (!m.athleteId) return sum;
          const prevEntries = prevWeekEntriesByAthlete.get(m.athleteId) ?? [];
          return (
            sum +
            prevEntries
              .filter(isWorkoutCredited)
              .reduce((acc, entry) => acc + entry.minutes, 0)
          );
        }, 0)
      : null;

    const weekBreakdown: GroupWeekBreakdown[] = weeks.map((week) => {
      let minutes = 0;
      let distance = 0;
      for (const m of rawMembers) {
        if (!m.athleteId) continue;
        const bucket = weekBucketsByAthlete
          .get(m.athleteId)
          ?.get(week.weekNumber);
        if (bucket) {
          minutes += bucket.minutes;
          distance += bucket.distance;
        }
      }
      return {
        weekNumber: week.weekNumber,
        label: week.label,
        weekStartAt: week.weekStartAt,
        totalMinutes: minutes,
        totalDistance: roundTwoDecimals(distance),
      };
    });

    const leader =
      members.find((m) => m.isLeader) ?? members[0] ?? null;

    const weeklyScope: GroupChallengeScopeMetrics = {
      rank: 1,
      totalMinutes: weeklyTotalMinutes,
      totalHours: roundOneDecimal(weeklyTotalMinutes / 60),
      totalDistance: weeklyTotalDistance,
      avgMinutesPerMember:
        memberCount > 0 ? Math.round(weeklyTotalMinutes / memberCount) : 0,
      avgDistancePerMember:
        memberCount > 0
          ? roundOneDecimal(weeklyTotalDistance / memberCount)
          : 0,
      avgHr: getWeightedAvgHr(allWeeklyCredited),
      sessions: allWeeklyCredited.length,
      activeMemberCount: weeklyActiveMembers,
      memberCount,
      eligibleMemberCount,
      participationRate:
        memberCount > 0
          ? Math.round((weeklyActiveMembers / memberCount) * 100)
          : 0,
      isFullBoatActive:
        eligibleMemberCount > 0 &&
        members.every(
          (m) =>
            m.weekly.weeklyStatus === "EXEMPT" || m.weekly.totalMinutes > 0,
        ),
      activityTypes: Array.from(weeklyActivitySet),
      minutesBehindLeader: 0,
      minutesToNextRank: 0,
      distanceBehindLeader: 0,
      previousWeekMinutes,
      ...(includeCoachTelemetry
        ? {
            metCount: members.filter((m) => m.weekly.weeklyStatus === "MET")
              .length,
            notMetCount: members.filter(
              (m) => m.weekly.weeklyStatus === "NOT_MET",
            ).length,
            exemptCount,
            missingMinutesCount: members.filter((m) => m.weekly.missingMinutes)
              .length,
            pendingProofCount: members.reduce(
              (sum, m) => sum + (m.weekly.pendingProofCount ?? 0),
              0,
            ),
            rejectedProofCount: members.reduce(
              (sum, m) => sum + (m.weekly.rejectedProofCount ?? 0),
              0,
            ),
          }
        : {}),
    };

    const cumulativeScope: GroupChallengeScopeMetrics = {
      rank: 1,
      totalMinutes: cumulativeTotalMinutes,
      totalHours: roundOneDecimal(cumulativeTotalMinutes / 60),
      totalDistance: cumulativeTotalDistance,
      avgMinutesPerMember:
        memberCount > 0 ? Math.round(cumulativeTotalMinutes / memberCount) : 0,
      avgDistancePerMember:
        memberCount > 0
          ? roundOneDecimal(cumulativeTotalDistance / memberCount)
          : 0,
      avgHr: getWeightedAvgHr(allCumulativeCredited),
      sessions: allCumulativeCredited.length,
      activeMemberCount: cumulativeActiveMembers,
      memberCount,
      eligibleMemberCount,
      participationRate:
        memberCount > 0
          ? Math.round((cumulativeActiveMembers / memberCount) * 100)
          : 0,
      isFullBoatActive:
        memberCount > 0 && cumulativeActiveMembers === memberCount,
      activityTypes: Array.from(cumulativeActivitySet),
      minutesBehindLeader: 0,
      minutesToNextRank: 0,
      distanceBehindLeader: 0,
      previousWeekMinutes: null,
      ...(includeCoachTelemetry
        ? {
            pendingProofCount: members.reduce(
              (sum, m) => sum + (m.cumulative.pendingProofCount ?? 0),
              0,
            ),
            rejectedProofCount: members.reduce(
              (sum, m) => sum + (m.cumulative.rejectedProofCount ?? 0),
              0,
            ),
          }
        : {}),
    };

    return {
      id: group.id,
      name: group.name,
      shortName: group.shortName,
      accentKey: group.accentKey,
      leaderName: leader?.name ?? group.name,
      leaderAthleteId: leader?.athleteId ?? null,
      coachDisplayLabel: group.coachDisplayLabel,
      coaches: resolvedCoaches,
      memberCount,
      weekly: weeklyScope,
      cumulative: cumulativeScope,
      weekBreakdown,
      members,
    };
  });

  // Assign deterministic ranks & gaps for both scopes independently.
  const assignScopeRanks = (scopeKey: "weekly" | "cumulative") => {
    const ordered = [...draftGroups].sort((left, right) => {
      const l = left[scopeKey];
      const r = right[scopeKey];
      return (
        r.totalMinutes - l.totalMinutes ||
        r.totalDistance - l.totalDistance ||
        r.activeMemberCount - l.activeMemberCount ||
        left.name.localeCompare(right.name)
      );
    });
    const leaderMinutes = ordered[0]?.[scopeKey].totalMinutes ?? 0;
    const leaderDistance = ordered[0]?.[scopeKey].totalDistance ?? 0;
    ordered.forEach((group, index) => {
      const metrics = group[scopeKey];
      const above = index > 0 ? ordered[index - 1]![scopeKey] : null;
      metrics.rank = index + 1;
      metrics.minutesBehindLeader = Math.max(
        0,
        leaderMinutes - metrics.totalMinutes,
      );
      metrics.distanceBehindLeader = roundTwoDecimals(
        Math.max(0, leaderDistance - metrics.totalDistance),
      );
      metrics.minutesToNextRank = above
        ? Math.max(0, above.totalMinutes - metrics.totalMinutes)
        : 0;
    });
  };

  assignScopeRanks("weekly");
  assignScopeRanks("cumulative");

  // Default group order in payload: cumulative rank ascending.
  draftGroups.sort((a, b) => a.cumulative.rank - b.cumulative.rank);

  const progress = computeChallengeProgress(period, now);
  const weeklyMinutesTotal = draftGroups.reduce(
    (sum, g) => sum + g.weekly.totalMinutes,
    0,
  );
  const cumulativeMinutesTotal = draftGroups.reduce(
    (sum, g) => sum + g.cumulative.totalMinutes,
    0,
  );

  return {
    id: period.id,
    title: period.title,
    subtitle: period.subtitle,
    theme: period.theme,
    startDateEt: period.startDateEt,
    endDateEt: period.endDateEt,
    periodLabel: period.periodLabel,
    phase: progress.phase,
    totalDays: progress.totalDays,
    currentDay: progress.currentDay,
    daysRemaining: progress.daysRemaining,
    selectedWeekNumber: selectedWeek.weekNumber,
    selectedWeekStartAt: selectedWeek.weekStartAt,
    selectedWeekEndAt: selectedWeek.weekEndAt,
    totalWeeks: weeks.length,
    weeks: weeks.map((w) => ({
      weekNumber: w.weekNumber,
      label: w.label,
      weekStartAt: w.weekStartAt,
      weekEndAt: w.weekEndAt,
    })),
    viewerGroupId,
    viewerCoachGroupIds,
    totals: {
      weeklyMinutes: weeklyMinutesTotal,
      weeklyHours: roundOneDecimal(weeklyMinutesTotal / 60),
      weeklyDistance: roundTwoDecimals(
        draftGroups.reduce((sum, g) => sum + g.weekly.totalDistance, 0),
      ),
      weeklyActiveMembers: draftGroups.reduce(
        (sum, g) => sum + g.weekly.activeMemberCount,
        0,
      ),
      cumulativeMinutes: cumulativeMinutesTotal,
      cumulativeHours: roundOneDecimal(cumulativeMinutesTotal / 60),
      cumulativeDistance: roundTwoDecimals(
        draftGroups.reduce((sum, g) => sum + g.cumulative.totalDistance, 0),
      ),
      cumulativeActiveMembers: draftGroups.reduce(
        (sum, g) => sum + g.cumulative.activeMemberCount,
        0,
      ),
      totalMembers: draftGroups.reduce((sum, g) => sum + g.memberCount, 0),
    },
    groups: draftGroups,
  };
};

export const buildAthleteGroupChallengeSummary = (
  challenge: GroupChallengeData | null,
): AthleteGroupChallengeSummary | null => {
  if (!challenge || !challenge.viewerGroupId) {
    return null;
  }
  const group = challenge.groups.find((g) => g.id === challenge.viewerGroupId);
  if (!group) {
    return null;
  }

  const orderedByCumulative = [...challenge.groups].sort(
    (a, b) => a.cumulative.rank - b.cumulative.rank,
  );
  const index = orderedByCumulative.findIndex((g) => g.id === group.id);
  const above = index > 0 ? orderedByCumulative[index - 1] : null;
  const second = index === 0 ? orderedByCumulative[1] ?? null : null;

  return {
    challengeId: challenge.id,
    challengeTitle: challenge.title,
    theme: challenge.theme,
    periodLabel: challenge.periodLabel,
    weekNumber: challenge.selectedWeekNumber,
    totalWeeks: challenge.totalWeeks,
    phase: challenge.phase,
    currentDay: challenge.currentDay,
    totalDays: challenge.totalDays,
    groupId: group.id,
    groupName: group.name,
    shortName: group.shortName,
    leaderName: group.leaderName,
    coachDisplayLabel: group.coachDisplayLabel,
    rank: group.cumulative.rank,
    totalGroups: challenge.groups.length,
    weeklyMinutes: group.weekly.totalMinutes,
    weeklyDistance: group.weekly.totalDistance,
    cumulativeMinutes: group.cumulative.totalMinutes,
    cumulativeHours: group.cumulative.totalHours,
    cumulativeDistance: group.cumulative.totalDistance,
    activeMemberCount: group.weekly.activeMemberCount,
    memberCount: group.memberCount,
    minutesToOvertakeAbove: above
      ? Math.max(0, above.cumulative.totalMinutes - group.cumulative.totalMinutes)
      : 0,
    nextGroupName: above ? above.shortName : null,
    leadOverSecondMinutes: second
      ? Math.max(0, group.cumulative.totalMinutes - second.cumulative.totalMinutes)
      : 0,
  };
};

const loadChallengeFromDatabase = async (params: {
  teamId: string;
  period: TrainingGroupPeriodConfig;
  weeks: TrainingGroupPeriodWeek[];
  selectedWeek: TrainingGroupPeriodWeek;
  actor?: {
    id: string;
    email?: string | null;
    role: "ATHLETE" | "COACH" | "ADMIN";
  } | null;
  includeCoachTelemetry: boolean;
  now?: Date;
}): Promise<GroupChallengeData> => {
  const {
    teamId,
    period,
    weeks,
    selectedWeek,
    actor,
    includeCoachTelemetry,
    now,
  } = params;

  const firstWeek = weeks[0]!;
  const lastWeek = weeks[weeks.length - 1]!;

  const [athletes, coachMemberships, entries, targetContext] =
    await Promise.all([
      listTeamAthletes(teamId),
      prisma.coachTeamMembership.findMany({
        where: { teamId },
        select: {
          coach: {
            select: { id: true, name: true, email: true, status: true },
          },
        },
      }),
      prisma.trainingEntry.findMany({
        where: {
          weekStartAt: {
            gte: firstWeek.weekStartAt,
            lt: lastWeek.weekEndAt,
          },
          athlete: { athleteProfile: { teamId } },
        },
        select: {
          athleteId: true,
          activityType: true,
          date: true,
          weekStartAt: true,
          minutes: true,
          distance: true,
          avgHr: true,
          validationStatus: true,
          creditPolicyVersion: true,
        },
      }),
      getEffectiveWeeklyTargetsForTeamWeek(teamId, selectedWeek.weekStartAt),
    ]);

  const coaches: GroupRosterUser[] = coachMemberships
    .map((m) => m.coach)
    .filter((c) => c.status === "ACTIVE")
    .map((c) => ({ id: c.id, name: c.name, email: c.email }));

  return buildGroupChallengeData({
    period,
    weeks,
    selectedWeek,
    athletes: athletes.map((a) => ({ id: a.id, name: a.name, email: a.email })),
    coaches,
    entries,
    resolveWeeklyTarget: (athleteId) =>
      targetContext.resolveForAthlete(athleteId),
    actor,
    includeCoachTelemetry,
    now,
  });
};

export const getGroupChallengeForTeamWeek = async (params: {
  team: { id: string; name?: string | null };
  weekStartAt: Date;
  actor?: {
    id: string;
    email?: string | null;
    role: "ATHLETE" | "COACH" | "ADMIN";
  } | null;
  includeCoachTelemetry: boolean;
  now?: Date;
}): Promise<GroupChallengeData | null> => {
  const matched = findGroupPeriodForTeamWeek(params.team, params.weekStartAt);
  if (!matched) {
    return null;
  }

  return loadChallengeFromDatabase({
    teamId: params.team.id,
    period: matched.period,
    weeks: matched.weeks,
    selectedWeek: matched.selectedWeek,
    actor: params.actor,
    includeCoachTelemetry: params.includeCoachTelemetry,
    now: params.now,
  });
};

export const getGroupChallengeForCoachView = async (params: {
  team: { id: string; name?: string | null };
  weekStartAt?: Date;
  actor: {
    id: string;
    email?: string | null;
    role: "COACH" | "ADMIN";
  };
  now?: Date;
}): Promise<GroupChallengeData | null> => {
  const matched = findGroupPeriodForCoachView(
    params.team,
    params.weekStartAt,
    params.now,
  );
  if (!matched) {
    return null;
  }

  return loadChallengeFromDatabase({
    teamId: params.team.id,
    period: matched.period,
    weeks: matched.weeks,
    selectedWeek: matched.selectedWeek,
    actor: params.actor,
    includeCoachTelemetry: true,
    now: params.now,
  });
};

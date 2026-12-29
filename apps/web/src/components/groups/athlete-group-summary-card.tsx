"use client";

import Link from "next/link";
import { Snowflake, Trophy } from "lucide-react";

import { formatDistance, formatMinutes } from "@/lib/format";
import type { AthleteGroupChallengeSummary } from "@/server/services/training-groups-service";

type AthleteGroupSummaryCardProps = {
  summary: AthleteGroupChallengeSummary;
  weekStartParam?: string | null;
};

export function AthleteGroupSummaryCard({
  summary,
  weekStartParam,
}: AthleteGroupSummaryCardProps) {
  const leaderboardHref = weekStartParam
    ? `/athlete/leaderboard?weekStartAt=${encodeURIComponent(weekStartParam)}`
    : "/athlete/leaderboard";

  const gapText =
    summary.rank === 1
      ? summary.leadOverSecondMinutes > 0
        ? `+${formatMinutes(summary.leadOverSecondMinutes)} ahead of #2`
        : "Tied for 1st"
      : summary.nextGroupName
        ? `${formatMinutes(summary.minutesToOvertakeAbove)} behind #${
            summary.rank - 1
          } ${summary.nextGroupName}`
        : "Verified sessions count toward crew total";

  return (
    <section
      aria-label="Your winter training group"
      className="rounded-xl border border-emerald-800/30 bg-gradient-to-br from-[#0f2e24] via-[#153c2e] to-[#112c24] px-3.5 py-2.5 text-[#fcf8f0] shadow-sm sm:px-4 sm:py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#f0c44d] px-2 py-0.5 text-xs font-bold text-[#1e1a09]">
              <Trophy className="h-3 w-3 shrink-0" aria-hidden="true" />#{summary.rank} of{" "}
              {summary.totalGroups}
            </span>
            <h2 className="font-display text-sm font-bold text-[#fcf8f0] sm:text-base">
              {summary.groupName}
            </h2>
            <span className="inline-flex items-center gap-1 text-xs text-[#c9f2e1]">
              <Snowflake className="h-3 w-3 shrink-0" aria-hidden="true" />
              {summary.challengeTitle}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#d6eae2]">
            <span className="font-semibold tabular-nums text-[#fcf8f0]">
              {formatMinutes(summary.cumulativeMinutes)} · {formatDistance(summary.cumulativeDistance)}
            </span>
            <span className="tabular-nums">
              {summary.activeMemberCount}/{summary.memberCount} active
            </span>
            <span>Coach {summary.coachDisplayLabel}</span>
            <span className="font-semibold text-[#f5d477]">{gapText}</span>
          </div>
        </div>

        <Link
          href={leaderboardHref}
          className="touch-target inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg bg-[#fcf8f0] px-3 py-1.5 text-xs font-bold text-[#0f2e24] transition-colors hover:bg-[#efe6d6]"
        >
          Group standings
        </Link>
      </div>
    </section>
  );
}

"use client";

import Link from "next/link";
import { Crown, Snowflake, Trophy } from "lucide-react";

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
        ? `Leading #2 by ${formatMinutes(summary.leadOverSecondMinutes)}. Keep logging to defend the lead.`
        : "Tied at the top of the Winter Break standings."
      : summary.nextGroupName
        ? `${formatMinutes(summary.minutesToOvertakeAbove)} behind #${
            summary.rank - 1
          } ${summary.nextGroupName}. Log a session to push your crew up.`
        : "Every verified session counts toward your crew total.";

  return (
    <section
      aria-label="Your winter training group"
      className="rounded-2xl border border-emerald-800/30 bg-gradient-to-br from-[#0f2e24] via-[#153c2e] to-[#112c24] p-5 text-[#fcf8f0] shadow-card"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c9f2e1]">
            <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {summary.challengeTitle} · {summary.periodLabel}
            </span>
          </p>
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="font-display text-xl font-bold text-[#fcf8f0]">
              {summary.groupName}
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#f0c44d] px-2.5 py-0.5 text-xs font-bold text-[#1e1a09]">
              <Trophy className="h-3 w-3" aria-hidden="true" />#{summary.rank} of{" "}
              {summary.totalGroups}
            </span>
          </div>
          <p className="text-xs text-[#d6eae2]">
            <span className="inline-flex items-center gap-1">
              <Crown className="h-3 w-3 text-[#f0c44d]" aria-hidden="true" />
              Leader: <strong className="font-semibold text-[#fcf8f0]">{summary.leaderName}</strong>
            </span>{" "}
            · Coach: {summary.coachDisplayLabel}
          </p>
        </div>

        <Link
          href={leaderboardHref}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-[#fcf8f0] px-4 py-2 text-xs font-bold text-[#0f2e24] transition-colors hover:bg-[#efe6d6]"
        >
          View group standings
        </Link>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#fcf8f0]/15 bg-[#081c16]/45 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b9dfd0]">
            Crew total (break)
          </p>
          <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-[#fcf8f0]">
            {formatMinutes(summary.cumulativeMinutes)}
          </p>
        </div>
        <div className="rounded-xl border border-[#fcf8f0]/15 bg-[#081c16]/45 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b9dfd0]">
            Crew distance
          </p>
          <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-[#fcf8f0]">
            {formatDistance(summary.cumulativeDistance)}
          </p>
        </div>
        <div className="rounded-xl border border-[#fcf8f0]/15 bg-[#081c16]/45 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#b9dfd0]">
            Active this week
          </p>
          <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-[#fcf8f0]">
            {summary.activeMemberCount} / {summary.memberCount} rowers
          </p>
        </div>
      </div>

      <p className="mt-3 text-xs font-medium text-[#f5d477]">{gapText}</p>
    </section>
  );
}

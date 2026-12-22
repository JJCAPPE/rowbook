"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Snowflake, Trophy } from "lucide-react";

import { GroupLeaderboardSection } from "@/components/groups/group-leaderboard-section";
import styles from "@/components/groups/winter-challenge.module.css";
import { PageHeader } from "@/components/layout/page-header";
import { LeaderboardTable } from "@/components/leaderboard/leaderboard-table";
import { TeamStats } from "@/components/leaderboard/team-stats";
import { TeamTrendChart } from "@/components/leaderboard/team-trend-chart";
import { AppLoadingScreen } from "@/components/ui/app-loading-screen";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { StatTile } from "@/components/ui/stat-tile";
import { formatDistance, formatMinutes } from "@/lib/format";
import { trpc } from "@/lib/trpc";

export default function CoachOverviewPage() {
  const searchParams = useSearchParams();
  const teamId = searchParams.get("teamId") ?? undefined;
  const weekStartParam = searchParams.get("weekStartAt");
  const initialView =
    searchParams.get("view") === "groups" ? "groups" : "overview";
  const [activeTab, setActiveTab] = useState<"overview" | "groups">(initialView);

  const weekStartAt = useMemo(() => {
    if (!weekStartParam) {
      return undefined;
    }
    const parsed = new Date(weekStartParam);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }, [weekStartParam]);

  const overviewInput = useMemo(
    () =>
      teamId || weekStartAt
        ? {
            ...(teamId ? { teamId } : {}),
            ...(weekStartAt ? { weekStartAt } : {}),
          }
        : undefined,
    [teamId, weekStartAt],
  );
  const { data, isLoading, error } =
    trpc.coach.getTeamOverview.useQuery(overviewInput);

  if (isLoading) return <AppLoadingScreen />;

  const groupChallenge = data?.groupChallenge ?? null;
  const coachGroupsHref = `/coach/groups${
    teamId || weekStartParam
      ? `?${new URLSearchParams({
          ...(teamId ? { teamId } : {}),
          ...(weekStartParam ? { weekStartAt: weekStartParam } : {}),
        }).toString()}`
      : ""
  }`;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team overview"
        subtitle={
          data?.requiredMinutes
            ? `Weekly requirement: ${data.requiredMinutes} minutes`
            : "Set a weekly requirement to track compliance."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="pending">
              {data ? data.pendingProofCount : "—"} pending review
            </Badge>
            <Badge tone="danger">
              {data ? data.missingMinutesCount : "—"} missing minutes
            </Badge>
          </div>
        }
      />

      {groupChallenge ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Coach overview sections"
            className={styles.tablist}
          >
            <button
              type="button"
              role="tab"
              id="coach-tab-overview"
              aria-selected={activeTab === "overview"}
              className={styles.tabButton}
              onClick={() => setActiveTab("overview")}
            >
              Individual roster
            </button>
            <button
              type="button"
              role="tab"
              id="coach-tab-groups"
              aria-selected={activeTab === "groups"}
              className={styles.tabButton}
              onClick={() => setActiveTab("groups")}
            >
              Training groups
            </button>
          </div>

          <Link
            href={coachGroupsHref}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-800/30 bg-emerald-950 px-3.5 py-2 text-xs font-semibold text-[#fcf8f0] transition-colors hover:bg-emerald-900"
          >
            <Trophy className="h-3.5 w-3.5 text-[#f0c44d]" aria-hidden="true" />
            <span>Open full coach groups view</span>
          </Link>
        </div>
      ) : null}

      {groupChallenge && activeTab === "groups" ? (
        <div role="tabpanel" aria-labelledby="coach-tab-groups">
          <GroupLeaderboardSection
            mode="coach"
            challenge={groupChallenge}
            teamId={data?.teamId ?? teamId}
          />
        </div>
      ) : (
        <div
          role={groupChallenge ? "tabpanel" : undefined}
          aria-labelledby={groupChallenge ? "coach-tab-overview" : undefined}
          className="space-y-6"
        >
          {groupChallenge ? (
            <section
              aria-label="Winter Break Group Cup summary"
              className="rounded-2xl border border-emerald-800/30 bg-gradient-to-br from-[#0f2e24] via-[#153c2e] to-[#112c24] p-4 text-[#fcf8f0] shadow-card sm:p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#c9f2e1]">
                    <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {groupChallenge.title} · {groupChallenge.periodLabel}
                    </span>
                  </p>
                  <p className="text-sm text-[#e1f1eb]">
                    {groupChallenge.groups.length} crews ·{" "}
                    {formatMinutes(groupChallenge.totals.cumulativeMinutes)} ·{" "}
                    {formatDistance(groupChallenge.totals.cumulativeDistance)} combined
                  </p>
                </div>
                <Link
                  href={coachGroupsHref}
                  className="inline-flex min-h-11 items-center rounded-xl bg-[#fcf8f0] px-3.5 py-2 text-xs font-bold text-[#0f2e24] transition-colors hover:bg-[#efe6d6]"
                >
                  Manage training groups
                </Link>
              </div>
            </section>
          ) : null}

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))] gap-3">
            <StatTile label="Met goal" value={data ? `${data.summary.met}` : "—"} />
            <StatTile label="Not met" value={data ? `${data.summary.notMet}` : "—"} />
            <StatTile label="Exempt" value={data ? `${data.summary.exempt}` : "—"} />
          </div>

          {data ? (
            <div className="space-y-6">
              <TeamStats
                totalMinutes={data.teamStats.totalMinutes}
                totalDistance={data.teamStats.totalDistance}
                avgHr={data.teamStats.avgHr}
              />
              <Card className="p-4 sm:p-6">
                <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
                  <h2 className="font-display text-lg font-semibold">Team progress</h2>
                  <p className="text-xs text-default-500">Last 6 weeks</p>
                </div>
                <TeamTrendChart data={data.teamTrend} />
              </Card>
            </div>
          ) : null}

          <Card>
            {error ? (
              <p className="text-sm text-rose-500">Unable to load team overview.</p>
            ) : (
              <LeaderboardTable rows={data?.leaderboard ?? []} />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

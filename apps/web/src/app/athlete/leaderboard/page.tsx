"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { GroupLeaderboardSection } from "@/components/groups/group-leaderboard-section";
import styles from "@/components/groups/winter-challenge.module.css";
import { PageHeader } from "@/components/layout/page-header";
import { LeaderboardTable } from "@/components/leaderboard/leaderboard-table";
import { TeamStats } from "@/components/leaderboard/team-stats";
import { TeamTrendChart } from "@/components/leaderboard/team-trend-chart";
import { AppLoadingScreen } from "@/components/ui/app-loading-screen";
import { Card } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";

export default function AthleteLeaderboardPage() {
  const searchParams = useSearchParams();
  const weekStartParam = searchParams.get("weekStartAt");
  const weekStartAt = useMemo(() => {
    if (!weekStartParam) {
      return undefined;
    }
    const parsed = new Date(weekStartParam);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }, [weekStartParam]);

  const [activeTab, setActiveTab] = useState<"groups" | "individual">("groups");

  const { data, isLoading, error } = trpc.athlete.getLeaderboard.useQuery(
    weekStartAt ? { weekStartAt } : undefined,
  );

  const hasChallenge = Boolean(data?.groupChallenge);
  const showingGroups = hasChallenge && activeTab === "groups";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Weekly leaderboard"
        subtitle={
          hasChallenge
            ? "Winter Break crew standings and individual rankings."
            : "See how the team stacks up on total minutes."
        }
        actions={
          hasChallenge ? (
            <div
              role="tablist"
              aria-label="Leaderboard view"
              className={styles.tablist}
            >
              <button
                type="button"
                role="tab"
                id="leaderboard-tab-groups"
                aria-selected={activeTab === "groups"}
                className={styles.tabButton}
                onClick={() => setActiveTab("groups")}
              >
                Training groups
              </button>
              <button
                type="button"
                role="tab"
                id="leaderboard-tab-individual"
                aria-selected={activeTab === "individual"}
                className={styles.tabButton}
                onClick={() => setActiveTab("individual")}
              >
                Individual rankings
              </button>
            </div>
          ) : null
        }
      />

      {showingGroups && data?.groupChallenge ? (
        <div role="tabpanel" aria-labelledby="leaderboard-tab-groups">
          <GroupLeaderboardSection
            mode="athlete"
            challenge={data.groupChallenge}
          />
        </div>
      ) : (
        <div
          role={hasChallenge ? "tabpanel" : undefined}
          aria-labelledby={hasChallenge ? "leaderboard-tab-individual" : undefined}
          className="space-y-6"
        >
          {data ? (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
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
            {isLoading ? (
              <AppLoadingScreen compact />
            ) : error ? (
              <p className="text-sm text-rose-500">Unable to load leaderboard.</p>
            ) : (
              <LeaderboardTable rows={data?.leaderboard ?? []} />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}

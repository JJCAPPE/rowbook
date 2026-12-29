"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { GroupLeaderboardSection } from "@/components/groups/group-leaderboard-section";
import { PageHeader } from "@/components/layout/page-header";
import { AppLoadingScreen } from "@/components/ui/app-loading-screen";
import { Card } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";

export default function CoachGroupsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const teamId = searchParams.get("teamId") ?? undefined;
  const weekStartParam = searchParams.get("weekStartAt");

  const weekStartAt = useMemo(() => {
    if (!weekStartParam) return undefined;
    const parsed = new Date(weekStartParam);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }, [weekStartParam]);

  const queryInput = useMemo(
    () =>
      teamId || weekStartAt
        ? {
            ...(teamId ? { teamId } : {}),
            ...(weekStartAt ? { weekStartAt } : {}),
          }
        : undefined,
    [teamId, weekStartAt],
  );

  const { data, isLoading, error } = trpc.coach.getTrainingGroups.useQuery(
    queryInput,
    { keepPreviousData: true },
  );

  if (isLoading && !data) return <AppLoadingScreen />;

  const handleSelectWeekStart = (weekStartIso: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (data?.teamId) {
      params.set("teamId", data.teamId);
    }
    params.set("weekStartAt", weekStartIso);
    router.push(`/coach/groups?${params.toString()}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Training groups"
        subtitle="Crew standings, leaders, coaches, and weekly compliance."
      />

      {error ? (
        <Card className="p-6">
          <p className="text-sm text-rose-600" role="alert">
            Unable to load training groups right now. Check your connection and try again.
          </p>
        </Card>
      ) : data?.groupChallenge ? (
        <GroupLeaderboardSection
          mode="coach"
          challenge={data.groupChallenge}
          teamId={data.teamId}
          initialScope={weekStartParam ? "weekly" : "cumulative"}
          onSelectWeekStart={handleSelectWeekStart}
        />
      ) : (
        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-foreground">
            No active training group period
          </h2>
          <p className="mt-1 text-sm text-default-600">
            No training group challenge is configured for this team right now.
          </p>
        </Card>
      )}
    </div>
  );
}

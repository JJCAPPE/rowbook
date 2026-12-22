import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getWeekStartAt } from "@rowbook/shared";

import {
  WINTER_BREAK_2026_PERIOD,
  getPeriodWeeks,
} from "../../apps/web/src/server/config/training-group-periods.ts";
import {
  buildAthleteGroupChallengeSummary,
  buildGroupChallengeData,
  findGroupPeriodForCoachView,
  findGroupPeriodForTeamWeek,
  isWeekInAnyGroupPeriod,
  type GroupChallengeEntryInput,
  type GroupRosterUser,
} from "../../apps/web/src/server/services/training-groups-service.ts";

const loadCsvRoster = (): {
  athletes: GroupRosterUser[];
  coaches: GroupRosterUser[];
} => {
  const csvPath = path.resolve(process.cwd(), "emails.csv");
  const lines = fs.readFileSync(csvPath, "utf8").trim().split(/\r?\n/).slice(1);
  const athletes: GroupRosterUser[] = [];
  const coaches: GroupRosterUser[] = [];
  lines.forEach((line, index) => {
    const [name, title, email] = line.split(";").map((part) => part.trim());
    if (!name || !email) return;
    const record: GroupRosterUser = {
      id: `${title.toLowerCase()}-${index + 1}`,
      name,
      email,
    };
    if (title === "Athlete") {
      athletes.push(record);
    } else if (title === "Coach") {
      coaches.push(record);
    }
  });
  return { athletes, coaches };
};

test("Winter Break 2026 period defines 5 groups, 40 unique slots, 5 bold leaders, and 3 weeks (Dec 21 - Jan 10)", () => {
  assert.equal(WINTER_BREAK_2026_PERIOD.groups.length, 5);
  assert.equal(WINTER_BREAK_2026_PERIOD.startDateEt, "2026-12-21");
  assert.equal(WINTER_BREAK_2026_PERIOD.endDateEt, "2027-01-10");

  const memberCounts = WINTER_BREAK_2026_PERIOD.groups.map(
    (g) => g.members.length,
  );
  assert.deepEqual(memberCounts, [9, 8, 7, 8, 8]);
  assert.equal(
    memberCounts.reduce((a, b) => a + b, 0),
    40,
  );

  const leaders = WINTER_BREAK_2026_PERIOD.groups.map(
    (g) => g.members.find((m) => m.isLeader)?.displayName,
  );
  assert.deepEqual(leaders, [
    "Ambrose Hennessy",
    "Daniel Malecki",
    "Jan Koska",
    "Giacomo Cappelletto",
    "Conor Kelly",
  ]);

  const coachLabels = WINTER_BREAK_2026_PERIOD.groups.map(
    (g) => g.coachDisplayLabel,
  );
  assert.deepEqual(coachLabels, [
    "Jimmy",
    "Spencer",
    "Declan",
    "Alex & Phil",
    "Ben",
  ]);

  const weeks = getPeriodWeeks(WINTER_BREAK_2026_PERIOD);
  assert.equal(weeks.length, 3);
  assert.equal(weeks[0]!.weekStartAt.toISOString(), "2026-12-21T01:00:00.000Z");
  assert.equal(weeks[1]!.weekStartAt.toISOString(), "2026-12-28T01:00:00.000Z");
  assert.equal(weeks[2]!.weekStartAt.toISOString(), "2027-01-04T01:00:00.000Z");
  assert.equal(weeks[2]!.weekEndAt.toISOString(), "2027-01-11T01:00:00.000Z");
});

test("time-boxed period only activates for the 3 Winter Break weeks on weekly views", () => {
  const bumr = { id: "6d76b845-b2be-464d-83fa-7a6111057368", name: "BUMR" };
  const otherTeam = { id: "other-team", name: "Other Rowing" };

  const dec14 = getWeekStartAt(new Date("2026-12-15T12:00:00Z"));
  const dec21 = getWeekStartAt(new Date("2026-12-22T12:00:00Z"));
  const dec28 = getWeekStartAt(new Date("2026-12-30T12:00:00Z"));
  const jan04 = getWeekStartAt(new Date("2027-01-07T12:00:00Z"));
  const jan11 = getWeekStartAt(new Date("2027-01-12T12:00:00Z"));

  assert.equal(isWeekInAnyGroupPeriod(dec14), false);
  assert.equal(isWeekInAnyGroupPeriod(dec21), true);
  assert.equal(isWeekInAnyGroupPeriod(dec28), true);
  assert.equal(isWeekInAnyGroupPeriod(jan04), true);
  assert.equal(isWeekInAnyGroupPeriod(jan11), false);

  assert.equal(findGroupPeriodForTeamWeek(bumr, dec14), null);
  assert.equal(findGroupPeriodForTeamWeek(bumr, dec21)?.selectedWeek.weekNumber, 1);
  assert.equal(findGroupPeriodForTeamWeek(bumr, dec28)?.selectedWeek.weekNumber, 2);
  assert.equal(findGroupPeriodForTeamWeek(bumr, jan04)?.selectedWeek.weekNumber, 3);
  assert.equal(findGroupPeriodForTeamWeek(bumr, jan11), null);
  assert.equal(findGroupPeriodForTeamWeek(otherTeam, dec21), null);

  // Dedicated coach view still resolves the configured period for BUMR even outside the window.
  const coachViewAfter = findGroupPeriodForCoachView(
    bumr,
    undefined,
    new Date("2027-01-15T12:00:00Z"),
  );
  assert.equal(coachViewAfter?.selectedWeek.weekNumber, 3);
});

test("all 40 Winter Break roster slots and 6 coaches match emails.csv without duplicates", () => {
  const { athletes, coaches } = loadCsvRoster();
  const weeks = getPeriodWeeks(WINTER_BREAK_2026_PERIOD);

  const challenge = buildGroupChallengeData({
    period: WINTER_BREAK_2026_PERIOD,
    weeks,
    selectedWeek: weeks[0]!,
    athletes,
    coaches,
    entries: [],
    resolveWeeklyTarget: () => ({ requiredMinutes: 240, isExempt: false }),
    actor: { id: "coach-alex", email: "alcross@bu.edu", role: "COACH" },
    includeCoachTelemetry: true,
    now: new Date("2026-12-22T17:00:00.000Z"),
  });

  const matchedIds = new Set<string>();
  for (const group of challenge.groups) {
    for (const member of group.members) {
      assert.equal(member.isMatched, true, `Expected ${member.slotId} to match`);
      assert.ok(member.athleteId);
      assert.equal(
        matchedIds.has(member.athleteId),
        false,
        `Duplicate athlete match: ${member.name}`,
      );
      matchedIds.add(member.athleteId);
    }
    for (const coach of group.coaches) {
      assert.ok(coach.coachId, `Expected coach ${coach.slotId} to match`);
    }
  }
  assert.equal(matchedIds.size, 40);
  assert.deepEqual(challenge.viewerCoachGroupIds, ["giacomo"]);
  assert.equal(challenge.viewerGroupId, "giacomo");

  // Verify Kannon directly matches Korbinian Parnell (korbinia@bu.edu)
  const conorGroup = challenge.groups.find((g) => g.id === "conor")!;
  const korbinianSlot = conorGroup.members.find(
    (m) => m.slotId === "conor-korbinian",
  )!;
  assert.equal(korbinianSlot.name, "Korbinian Parnell");
  assert.equal(korbinianSlot.sheetAlias, "Kannon");
  assert.equal(korbinianSlot.isMatched, true);

  // Verify Alex Dillon (dillon93@bu.edu) is ignored for Giacomo's group
  const alexDillonView = buildGroupChallengeData({
    period: WINTER_BREAK_2026_PERIOD,
    weeks,
    selectedWeek: weeks[0]!,
    athletes,
    coaches,
    entries: [],
    resolveWeeklyTarget: () => ({ requiredMinutes: 240, isExempt: false }),
    actor: { id: "coach-alex-dillon", email: "dillon93@bu.edu", role: "COACH" },
    includeCoachTelemetry: true,
    now: new Date("2026-12-22T17:00:00.000Z"),
  });
  assert.deepEqual(alexDillonView.viewerCoachGroupIds, []);
  assert.equal(alexDillonView.viewerGroupId, null);
});

test("aggregates weekly vs cumulative totals, enforces workout credit, and respects athlete vs coach visibility", () => {
  const { athletes, coaches } = loadCsvRoster();
  const weeks = getPeriodWeeks(WINTER_BREAK_2026_PERIOD);
  const byEmail = (email: string) =>
    athletes.find((a) => a.email === email)!.id;

  const entries: GroupChallengeEntryInput[] = [
    // Week 1 credited workouts
    {
      athleteId: byEmail("ckelly10@bu.edu"),
      activityType: "CYCLE",
      date: new Date("2026-12-21T17:00:00.000Z"),
      weekStartAt: weeks[0]!.weekStartAt,
      minutes: 90,
      distance: 50,
      avgHr: 150,
      validationStatus: "VERIFIED",
      creditPolicyVersion: 2,
    },
    {
      athleteId: byEmail("cormacr@bu.edu"),
      activityType: "ERG",
      date: new Date("2026-12-22T17:00:00.000Z"),
      weekStartAt: weeks[0]!.weekStartAt,
      minutes: 60,
      distance: 15,
      avgHr: 160,
      validationStatus: "VERIFIED",
      creditPolicyVersion: 2,
    },
    // Uncredited pending/incomplete workout (must NOT count in minutes, MUST show in coach telemetry)
    {
      athleteId: byEmail("ell@bu.edu"),
      activityType: "ERG",
      date: new Date("2026-12-22T17:00:00.000Z"),
      weekStartAt: weeks[0]!.weekStartAt,
      minutes: 45,
      distance: 12,
      avgHr: 155,
      validationStatus: "EXTRACTION_INCOMPLETE",
      creditPolicyVersion: 2,
    },
    // Backdated pre-Dec-21 workout inside Week 1 bucket: excluded from cumulative period
    {
      athleteId: byEmail("bujack@bu.edu"),
      activityType: "ERG",
      date: new Date("2026-12-20T17:00:00.000Z"),
      weekStartAt: weeks[0]!.weekStartAt,
      minutes: 30,
      distance: 7,
      avgHr: 145,
      validationStatus: "VERIFIED",
      creditPolicyVersion: 2,
    },
    // Week 1 & Week 2 workouts for Giacomo's group
    {
      athleteId: byEmail("bujack@bu.edu"),
      activityType: "RUN",
      date: new Date("2026-12-22T17:00:00.000Z"),
      weekStartAt: weeks[0]!.weekStartAt,
      minutes: 60,
      distance: 12,
      avgHr: 162,
      validationStatus: "VERIFIED",
      creditPolicyVersion: 2,
    },
    {
      athleteId: byEmail("fmdm@bu.edu"),
      activityType: "ERG",
      date: new Date("2026-12-29T17:00:00.000Z"),
      weekStartAt: weeks[1]!.weekStartAt,
      minutes: 120,
      distance: 30,
      avgHr: 154,
      validationStatus: "VERIFIED",
      creditPolicyVersion: 2,
    },
  ];

  const athleteView = buildGroupChallengeData({
    period: WINTER_BREAK_2026_PERIOD,
    weeks,
    selectedWeek: weeks[0]!,
    athletes,
    coaches,
    entries,
    resolveWeeklyTarget: () => ({ requiredMinutes: 100, isExempt: false }),
    actor: { id: byEmail("bujack@bu.edu"), email: "bujack@bu.edu", role: "ATHLETE" },
    includeCoachTelemetry: false,
    now: new Date("2026-12-22T17:00:00.000Z"),
  });

  // Cumulative: Giacomo has 60 (Dec 22) + 120 (Dec 29) = 180 min (#1); Conor has 90 + 60 = 150 min (#2)
  assert.equal(athleteView.groups[0]!.id, "giacomo");
  assert.equal(athleteView.groups[0]!.cumulative.totalMinutes, 180);
  assert.equal(athleteView.groups[0]!.cumulative.totalDistance, 42);
  assert.equal(athleteView.groups[0]!.cumulative.rank, 1);
  assert.equal(athleteView.groups[1]!.id, "conor");
  assert.equal(athleteView.groups[1]!.cumulative.totalMinutes, 150);
  assert.equal(athleteView.groups[1]!.cumulative.minutesBehindLeader, 30);

  // Weekly (Week 1): Conor leads with 150 min (#1), Giacomo has 90 min (30 + 60 in Wk 1 bucket, #2)
  const conor = athleteView.groups.find((g) => g.id === "conor")!;
  assert.equal(conor.weekly.rank, 1);
  assert.equal(conor.weekly.totalMinutes, 150);
  assert.equal(conor.weekly.avgHr, 154); // (90*150 + 60*160) / 150 = 154
  assert.equal(conor.weekly.pendingProofCount, undefined);

  // Athlete dashboard summary card data
  const summary = buildAthleteGroupChallengeSummary(athleteView);
  assert.ok(summary);
  assert.equal(summary.groupId, "giacomo");
  assert.equal(summary.rank, 1);
  assert.equal(summary.leadOverSecondMinutes, 30);
  assert.equal(summary.coachDisplayLabel, "Alex & Phil");

  // Coach view includes pending proof & compliance telemetry
  const coachView = buildGroupChallengeData({
    period: WINTER_BREAK_2026_PERIOD,
    weeks,
    selectedWeek: weeks[0]!,
    athletes,
    coaches,
    entries,
    resolveWeeklyTarget: () => ({ requiredMinutes: 100, isExempt: false }),
    actor: { id: "coach-ben", email: "bbrinck@bu.edu", role: "COACH" },
    includeCoachTelemetry: true,
    now: new Date("2026-12-22T17:00:00.000Z"),
  });
  const conorCoach = coachView.groups.find((g) => g.id === "conor")!;
  assert.equal(conorCoach.weekly.pendingProofCount, 1);
  assert.equal(conorCoach.weekly.missingMinutesCount, 8);
  assert.deepEqual(coachView.viewerCoachGroupIds, ["conor"]);
});

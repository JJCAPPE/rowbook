"""End-to-end checks and review screenshots for Winter Break Training Groups.

All application APIs are intercepted with realistic 5-group BUMR fixtures (zero DB writes).
Run against local Next: E2E_BASE_URL=http://localhost:3105 python3 tests/e2e/training_groups.py
"""
import json
import os
from pathlib import Path
import unittest
from urllib.parse import parse_qs, unquote, urlparse

from playwright.sync_api import expect, sync_playwright


BASE_URL = os.environ.get("E2E_BASE_URL", "http://localhost:3105")
ARTIFACT_DIR = Path(
    os.environ.get(
        "SCREENSHOT_DIR",
        "tmp/training-groups",
    )
)

WEEK_1_START = "2026-12-21T01:00:00.000Z"
WEEK_1_END = "2026-12-28T01:00:00.000Z"
WEEK_2_START = "2026-12-28T01:00:00.000Z"
WEEK_2_END = "2027-01-04T01:00:00.000Z"
WEEK_3_START = "2027-01-04T01:00:00.000Z"
WEEK_3_END = "2027-01-11T01:00:00.000Z"


def response(value, dates=()):
    data = {"json": value}
    if dates:
        data["meta"] = {"values": {key: ["Date"] for key in dates}, "v": 1}
    return {"result": {"data": data}}


def collect_date_paths(obj, prefix=""):
    paths = []
    if isinstance(obj, dict):
        for key, value in obj.items():
            full = f"{prefix}.{key}" if prefix else key
            if isinstance(value, str) and value.endswith("Z") and "T" in value and len(value) >= 20:
                paths.append(full)
            else:
                paths.extend(collect_date_paths(value, full))
    elif isinstance(obj, list):
        for index, item in enumerate(obj):
            full = f"{prefix}.{index}" if prefix else str(index)
            paths.extend(collect_date_paths(item, full))
    return paths


def make_member(
    slot_id,
    athlete_id,
    name,
    is_leader,
    weekly_min,
    weekly_km,
    cum_min,
    cum_km,
    *,
    sessions_wk=2,
    sessions_cum=4,
    activities=("ERG",),
    weekly_status="MET",
    pending_proofs=0,
    missing_minutes=False,
    include_coach=False,
):
    weekly = {
        "totalMinutes": weekly_min,
        "totalHours": round(weekly_min / 60, 1),
        "totalDistance": weekly_km,
        "sessions": sessions_wk if weekly_min > 0 else 0,
        "avgHr": 152 if weekly_min > 0 else None,
        "activityTypes": list(activities) if weekly_min > 0 else [],
        "sharePercent": 0,
        "weeklyStatus": weekly_status,
        "requiredMinutes": 180,
    }
    cumulative = {
        "totalMinutes": cum_min,
        "totalHours": round(cum_min / 60, 1),
        "totalDistance": cum_km,
        "sessions": sessions_cum if cum_min > 0 else 0,
        "avgHr": 152 if cum_min > 0 else None,
        "activityTypes": list(activities) if cum_min > 0 else [],
        "sharePercent": 0,
    }
    if include_coach:
        weekly["pendingProofCount"] = pending_proofs
        weekly["rejectedProofCount"] = 0
        weekly["missingMinutes"] = missing_minutes
        cumulative["pendingProofCount"] = pending_proofs
        cumulative["rejectedProofCount"] = 0
    return {
        "slotId": slot_id,
        "athleteId": athlete_id,
        "name": name,
        "sheetAlias": None,
        "isLeader": is_leader,
        "isMatched": True,
        "weekly": weekly,
        "cumulative": cumulative,
    }


def make_group(
    group_id,
    name,
    short_name,
    accent_key,
    coach_label,
    coaches,
    members,
    wk_rank,
    cum_rank,
    *,
    wk_behind=0,
    cum_behind=0,
    cum_to_next=0,
    include_coach=False,
):
    wk_min = sum(m["weekly"]["totalMinutes"] for m in members)
    wk_km = round(sum(m["weekly"]["totalDistance"] for m in members), 2)
    cum_min = sum(m["cumulative"]["totalMinutes"] for m in members)
    cum_km = round(sum(m["cumulative"]["totalDistance"] for m in members), 2)
    for m in members:
        m["weekly"]["sharePercent"] = round(m["weekly"]["totalMinutes"] / wk_min * 100) if wk_min else 0
        m["cumulative"]["sharePercent"] = round(m["cumulative"]["totalMinutes"] / cum_min * 100) if cum_min else 0

    wk_active = sum(1 for m in members if m["weekly"]["totalMinutes"] > 0)
    cum_active = sum(1 for m in members if m["cumulative"]["totalMinutes"] > 0)
    count = len(members)
    leader = next(m for m in members if m["isLeader"])

    weekly_scope = {
        "rank": wk_rank,
        "totalMinutes": wk_min,
        "totalHours": round(wk_min / 60, 1),
        "totalDistance": wk_km,
        "avgMinutesPerMember": round(wk_min / count),
        "avgDistancePerMember": round(wk_km / count, 1),
        "avgHr": 153 if wk_min else None,
        "sessions": sum(m["weekly"]["sessions"] for m in members),
        "activeMemberCount": wk_active,
        "memberCount": count,
        "eligibleMemberCount": count,
        "participationRate": round(wk_active / count * 100),
        "isFullBoatActive": wk_active == count,
        "activityTypes": ["ERG", "CYCLE", "RUN"] if wk_min else [],
        "minutesBehindLeader": wk_behind,
        "minutesToNextRank": wk_behind,
        "distanceBehindLeader": 0,
        "previousWeekMinutes": None,
    }
    cum_scope = {
        "rank": cum_rank,
        "totalMinutes": cum_min,
        "totalHours": round(cum_min / 60, 1),
        "totalDistance": cum_km,
        "avgMinutesPerMember": round(cum_min / count),
        "avgDistancePerMember": round(cum_km / count, 1),
        "avgHr": 153 if cum_min else None,
        "sessions": sum(m["cumulative"]["sessions"] for m in members),
        "activeMemberCount": cum_active,
        "memberCount": count,
        "eligibleMemberCount": count,
        "participationRate": round(cum_active / count * 100),
        "isFullBoatActive": cum_active == count,
        "activityTypes": ["ERG", "CYCLE", "RUN"] if cum_min else [],
        "minutesBehindLeader": cum_behind,
        "minutesToNextRank": cum_to_next,
        "distanceBehindLeader": 0,
        "previousWeekMinutes": None,
    }
    if include_coach:
        weekly_scope["metCount"] = sum(1 for m in members if m["weekly"]["weeklyStatus"] == "MET")
        weekly_scope["notMetCount"] = sum(1 for m in members if m["weekly"]["weeklyStatus"] == "NOT_MET")
        weekly_scope["exemptCount"] = sum(1 for m in members if m["weekly"]["weeklyStatus"] == "EXEMPT")
        weekly_scope["missingMinutesCount"] = sum(1 for m in members if m["weekly"].get("missingMinutes"))
        weekly_scope["pendingProofCount"] = sum(m["weekly"].get("pendingProofCount", 0) for m in members)
        weekly_scope["rejectedProofCount"] = 0
        cum_scope["pendingProofCount"] = weekly_scope["pendingProofCount"]
        cum_scope["rejectedProofCount"] = 0

    return {
        "id": group_id,
        "name": name,
        "shortName": short_name,
        "accentKey": accent_key,
        "leaderName": leader["name"],
        "leaderAthleteId": leader["athleteId"],
        "coachDisplayLabel": coach_label,
        "coaches": coaches,
        "memberCount": count,
        "weekly": weekly_scope,
        "cumulative": cum_scope,
        "weekBreakdown": [
            {"weekNumber": 1, "label": "Wk 1 · Dec 21–27", "weekStartAt": WEEK_1_START, "totalMinutes": wk_min, "totalDistance": wk_km},
            {"weekNumber": 2, "label": "Wk 2 · Dec 28–Jan 3", "weekStartAt": WEEK_2_START, "totalMinutes": max(0, cum_min - wk_min), "totalDistance": round(max(0.0, cum_km - wk_km), 2)},
            {"weekNumber": 3, "label": "Wk 3 · Jan 4–10", "weekStartAt": WEEK_3_START, "totalMinutes": 0, "totalDistance": 0},
        ],
        "members": members,
    }


def build_challenge(role="ATHLETE", selected_week_number=1):
    include_coach = role == "COACH"
    conor_members = [
        make_member("conor-leader", "ath-conor", "Conor Kelly", True, 185, 78.4, 340, 142.2, activities=("CYCLE", "ERG"), include_coach=include_coach),
        make_member("conor-cormac", "ath-cormac", "Cormac Rooney", False, 155, 42.0, 290, 81.5, activities=("ERG", "RUN"), include_coach=include_coach),
        make_member("conor-kai", "ath-kai", "Kai Antoniades", False, 130, 34.5, 250, 68.0, activities=("ERG",), include_coach=include_coach),
        make_member("conor-kannon", "ath-korb", "Korbinian Parnell", False, 115, 31.2, 220, 60.4, activities=("ERG",), include_coach=include_coach),
        make_member("conor-mason", "ath-mason", "Mason Laundry", False, 90, 26.8, 175, 51.0, activities=("CYCLE",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("conor-eric", "ath-eric", "Eric Liesener", False, 60, 19.0, 120, 38.0, activities=("ERG",), weekly_status="NOT_MET", pending_proofs=2, missing_minutes=True, include_coach=include_coach),
        make_member("conor-aaron", "ath-aaron", "Aaron Eldring", False, 45, 11.4, 95, 24.5, activities=("RUN",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("conor-phil", "ath-philw", "Philip Watson", False, 35, 9.2, 70, 18.4, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
    ]
    giacomo_members = [
        make_member("giacomo-leader", "ath-giacomo", "Giacomo Cappelletto", True, 190, 56.8, 350, 114.6, activities=("ERG", "CYCLE"), include_coach=include_coach),
        make_member("giacomo-filippo", "ath-filippo", "Filippo De Marsanich", False, 160, 58.2, 305, 112.0, activities=("CYCLE", "ERG"), include_coach=include_coach),
        make_member("giacomo-marian", "ath-marian", "Marian Pucik", False, 145, 36.4, 275, 70.1, activities=("ERG",), include_coach=include_coach),
        make_member("giacomo-leopold", "ath-leopold", "Leopold Kuhlefelt", False, 110, 28.0, 215, 54.0, activities=("ERG", "RUN"), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("giacomo-luca", "ath-luca", "Luca Demarco", False, 85, 21.5, 165, 41.2, activities=("ERG",), weekly_status="NOT_MET", pending_proofs=1, missing_minutes=True, include_coach=include_coach),
        make_member("giacomo-tim", "ath-tim", "Tim Laux", False, 60, 15.0, 120, 30.0, activities=("RUN",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("giacomo-liam", "ath-liamw", "Liam Wiegand", False, 40, 10.5, 85, 22.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("giacomo-jan-tichy", "ath-jant", "Jan Tichy", False, 0, 0, 0, 0, weekly_status="EXEMPT", include_coach=include_coach),
    ]
    daniel_members = [
        make_member("daniel-leader", "ath-daniel", "Daniel Malecki", True, 175, 46.0, 320, 88.0, activities=("ERG",), include_coach=include_coach),
        make_member("daniel-steven", "ath-steven", "Steven Lewis", False, 140, 35.5, 260, 67.0, activities=("ERG",), include_coach=include_coach),
        make_member("daniel-wynant", "ath-wynant", "Wynant Hubbard", False, 115, 29.0, 215, 55.0, activities=("ERG", "RUN"), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("daniel-liam", "ath-liamf", "Liam Feeney", False, 90, 22.5, 170, 44.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("daniel-pierce", "ath-pierce", "Pierce Winters", False, 65, 16.0, 120, 31.0, activities=("RUN",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("daniel-griffith", "ath-griffith", "Griffith Coupland", False, 60, 14.0, 110, 28.0, activities=("ERG",), weekly_status="NOT_MET", pending_proofs=1, missing_minutes=True, include_coach=include_coach),
        make_member("daniel-victor", "ath-victor", "Victor Holck", False, 45, 11.0, 85, 21.0, activities=("CYCLE",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("daniel-isaiah", "ath-isaiah", "Isaiah Aljuwani", False, 30, 10.3, 70, 21.6, activities=("CYCLE",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
    ]
    jan_members = [
        make_member("jan-leader", "ath-jan", "Jan Koska", True, 160, 42.0, 295, 79.0, activities=("ERG",), include_coach=include_coach),
        make_member("jan-arden", "ath-arden", "Arden Acton", False, 125, 31.0, 235, 59.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("jan-edo", "ath-edo", "Edo Vlaar", False, 100, 25.0, 190, 48.0, activities=("ERG", "RUN"), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("jan-alfred", "ath-alfred", "Alfred Dean", False, 80, 20.0, 150, 38.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("jan-max", "ath-max", "Max Pianta", False, 60, 15.0, 110, 28.0, activities=("RUN",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("jan-ali", "ath-ali", "Ali El Sayed", False, 50, 12.0, 95, 23.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("jan-gunnar", "ath-gunnar", "Gunnar Westland", False, 40, 10.0, 80, 20.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
    ]
    ambrose_members = [
        make_member("ambrose-leader", "ath-ambrose", "Ambrose Hennessy", True, 145, 36.0, 270, 68.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("ambrose-sam", "ath-sam", "Sam Speed", False, 110, 28.0, 205, 52.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("ambrose-nate", "ath-nate", "Nathan Arsenault", False, 90, 22.0, 175, 43.0, activities=("RUN",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("ambrose-oli-gump", "ath-olig", "Oliver Gumprecht", False, 75, 19.0, 140, 36.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("ambrose-matt", "ath-matt", "Matthew Fulgieri", False, 60, 15.0, 110, 28.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("ambrose-maxim", "ath-maxim", "Maxim Moloney", False, 55, 14.0, 105, 26.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("ambrose-oli-edwards", "ath-olie", "Oliver Edwards", False, 35, 9.0, 70, 18.0, activities=("RUN",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("ambrose-gus", "ath-gus", "Angus Mcgrath", False, 20, 5.0, 45, 11.0, activities=("ERG",), weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
        make_member("ambrose-jack", "ath-jack", "Jack Mitchell", False, 0, 0, 0, 0, weekly_status="NOT_MET", missing_minutes=True, include_coach=include_coach),
    ]

    groups = [
        make_group(
            "conor", "Conor Kelly's Group", "Team Conor", "cedar", "Ben",
            [{"slotId": "coach-ben", "coachId": "coach-ben", "name": "Benjamin Brinckerhoff", "shortLabel": "Ben"}],
            conor_members, 1, 1, wk_behind=0, cum_behind=0, cum_to_next=0, include_coach=include_coach,
        ),
        make_group(
            "giacomo", "Giacomo Cappelletto's Group", "Team Giacomo", "gold", "Alex & Phil",
            [
                {"slotId": "coach-alex", "coachId": "coach-alex", "name": "Alexandra Cross", "shortLabel": "Alex"},
                {"slotId": "coach-phil", "coachId": "coach-phil", "name": "Phillip Omohundro", "shortLabel": "Phil"},
            ],
            giacomo_members, 2, 2, wk_behind=25, cum_behind=45, cum_to_next=45, include_coach=include_coach,
        ),
        make_group(
            "daniel", "Daniel Malecki's Group", "Team Daniel", "pine", "Spencer",
            [{"slotId": "coach-spencer", "coachId": "coach-spencer", "name": "Spencer Hirschey", "shortLabel": "Spencer"}],
            daniel_members, 3, 3, wk_behind=95, cum_behind=210, cum_to_next=165, include_coach=include_coach,
        ),
        make_group(
            "jan", "Jan Koska's Group", "Team Jan", "frost", "Declan",
            [{"slotId": "coach-declan", "coachId": "coach-declan", "name": "Declan Boyles", "shortLabel": "Declan"}],
            jan_members, 4, 4, wk_behind=200, cum_behind=405, cum_to_next=195, include_coach=include_coach,
        ),
        make_group(
            "ambrose", "Ambrose Hennessy's Group", "Team Ambrose", "crimson", "Jimmy",
            [{"slotId": "coach-jimmy", "coachId": "coach-jimmy", "name": "James Smith", "shortLabel": "Jimmy"}],
            ambrose_members, 5, 5, wk_behind=225, cum_behind=440, cum_to_next=35, include_coach=include_coach,
        ),
    ]

    weeks = [
        {"weekNumber": 1, "label": "Wk 1 · Dec 21–27", "weekStartAt": WEEK_1_START, "weekEndAt": WEEK_1_END},
        {"weekNumber": 2, "label": "Wk 2 · Dec 28–Jan 3", "weekStartAt": WEEK_2_START, "weekEndAt": WEEK_2_END},
        {"weekNumber": 3, "label": "Wk 3 · Jan 4–10", "weekStartAt": WEEK_3_START, "weekEndAt": WEEK_3_END},
    ]
    selected_week = weeks[selected_week_number - 1]
    wk_total_min = sum(g["weekly"]["totalMinutes"] for g in groups)
    cum_total_min = sum(g["cumulative"]["totalMinutes"] for g in groups)

    return {
        "id": "winter-break-2026",
        "title": "Winter Break Group Cup",
        "subtitle": "Every verified session pushes your crew forward across break.",
        "theme": "christmas",
        "startDateEt": "2026-12-21",
        "endDateEt": "2027-01-10",
        "periodLabel": "Mon, Dec 21 – Sun, Jan 10",
        "phase": "ACTIVE",
        "totalDays": 21,
        "currentDay": 9,
        "daysRemaining": 12,
        "selectedWeekNumber": selected_week_number,
        "selectedWeekStartAt": selected_week["weekStartAt"],
        "selectedWeekEndAt": selected_week["weekEndAt"],
        "totalWeeks": 3,
        "weeks": weeks,
        "viewerGroupId": "giacomo",
        "viewerCoachGroupIds": ["giacomo"] if include_coach else [],
        "totals": {
            "weeklyMinutes": wk_total_min,
            "weeklyHours": round(wk_total_min / 60, 1),
            "weeklyDistance": round(sum(g["weekly"]["totalDistance"] for g in groups), 2),
            "weeklyActiveMembers": sum(g["weekly"]["activeMemberCount"] for g in groups),
            "cumulativeMinutes": cum_total_min,
            "cumulativeHours": round(cum_total_min / 60, 1),
            "cumulativeDistance": round(sum(g["cumulative"]["totalDistance"] for g in groups), 2),
            "cumulativeActiveMembers": sum(g["cumulative"]["activeMemberCount"] for g in groups),
            "totalMembers": sum(g["memberCount"] for g in groups),
        },
        "groups": groups,
    }


class GroupsServer:
    def __init__(self, role="ATHLETE", challenge_enabled=True):
        self.role = role
        self.challenge_enabled = challenge_enabled
        self.calls = []

    def intercept(self, route):
        parsed = urlparse(route.request.url)
        names = unquote(parsed.path.split("/api/trpc/")[1]).split(",")
        query = parse_qs(parsed.query)
        raw = (
            route.request.post_data_json
            if route.request.method == "POST"
            else json.loads(query.get("input", ["{}"])[0])
        )
        payloads = []
        for index, name in enumerate(names):
            value = (raw or {}).get(str(index), {}).get("json")
            self.calls.append((name, value))
            if name == "auth.getSession":
                user = (
                    {"id": "coach-alex", "name": "Alexandra Cross", "email": "alcross@bu.edu", "role": "COACH", "status": "ACTIVE"}
                    if self.role == "COACH"
                    else {"id": "ath-giacomo", "name": "Giacomo Cappelletto", "email": "bujack@bu.edu", "role": "ATHLETE", "status": "ACTIVE"}
                )
                payload = response({"user": user, "expiresAt": "2027-02-01T00:00:00.000Z"}, ["expiresAt"])
            elif name == "weeklyReveal.getPending":
                payload = response(None)
            elif name == "coach.listTeams":
                payload = response([{"id": "bumr-team", "name": "BUMR"}])
            elif name == "coach.listAthletes":
                payload = response([{"id": "ath-giacomo", "name": "Giacomo Cappelletto"}])
            elif name == "athlete.getHistory":
                payload = response([])
            elif name == "athlete.getDashboard":
                summary = (
                    {
                        "challengeId": "winter-break-2026",
                        "challengeTitle": "Winter Break Group Cup",
                        "theme": "christmas",
                        "periodLabel": "Mon, Dec 21 – Sun, Jan 10",
                        "weekNumber": 1,
                        "totalWeeks": 3,
                        "phase": "ACTIVE",
                        "currentDay": 9,
                        "totalDays": 21,
                        "groupId": "giacomo",
                        "groupName": "Giacomo Cappelletto's Group",
                        "shortName": "Team Giacomo",
                        "leaderName": "Giacomo Cappelletto",
                        "coachDisplayLabel": "Alex & Phil",
                        "rank": 2,
                        "totalGroups": 5,
                        "weeklyMinutes": 790,
                        "weeklyDistance": 226.4,
                        "cumulativeMinutes": 1515,
                        "cumulativeHours": 25.3,
                        "cumulativeDistance": 443.9,
                        "activeMemberCount": 7,
                        "memberCount": 8,
                        "minutesToOvertakeAbove": 45,
                        "nextGroupName": "Team Conor",
                        "leadOverSecondMinutes": 0,
                    }
                    if self.challenge_enabled
                    else None
                )
                dash = {
                    "weekStartAt": WEEK_1_START,
                    "weekEndAt": WEEK_1_END,
                    "requiredMinutes": 180,
                    "totalMinutes": 190,
                    "hasHrData": True,
                    "avgHr": 154,
                    "status": "MET",
                    "requirementSource": "TEAM_DEFAULT",
                    "requirementReason": None,
                    "entries": [
                        {
                            "id": "entry-1",
                            "version": 1,
                            "activityType": "ERG",
                            "date": "2026-12-22T17:00:00.000Z",
                            "minutes": 60,
                            "distance": 16.4,
                            "avgHr": 154,
                            "avgPace": 110,
                            "avgWatts": 245,
                            "notes": "Steady state 16k",
                            "validationStatus": "VERIFIED",
                            "creditPolicyVersion": 2,
                            "entryStatus": "ACTIVE",
                            "weekStartAt": WEEK_1_START,
                            "lockedAt": None,
                            "rejectionNote": None,
                            "extractedFields": None,
                            "proofs": [{"id": "proof-1", "fileName": "erg.png", "validationStatus": "VERIFIED", "available": True}],
                        }
                    ],
                    "groupChallengeSummary": summary,
                }
                payload = response(dash, collect_date_paths(dash))
            elif name == "athlete.getLeaderboard":
                challenge = build_challenge("ATHLETE", 1) if self.challenge_enabled else None
                body = {
                    "teamId": "bumr-team",
                    "weekStartAt": WEEK_1_START,
                    "weekEndAt": WEEK_1_END,
                    "leaderboard": [
                        {
                            "id": "ath-giacomo",
                            "athleteId": "ath-giacomo",
                            "name": "Giacomo Cappelletto",
                            "totalMinutes": 190,
                            "status": "MET",
                            "activityTypes": ["ERG", "CYCLE"],
                            "hasHr": True,
                            "totalDistance": 56.8,
                            "avgHr": 154,
                            "previousWeekMinutes": 160,
                            "pendingProof": False,
                            "missingMinutes": False,
                        }
                    ],
                    "teamStats": {"totalMinutes": 3530, "totalDistance": 979.9, "avgHr": 153},
                    "teamTrend": [],
                    "groupChallenge": challenge,
                }
                payload = response(body, collect_date_paths(body))
            elif name == "coach.getTeamOverview":
                challenge = build_challenge("COACH", 1) if self.challenge_enabled else None
                body = {
                    "teamId": "bumr-team",
                    "weekStartAt": WEEK_1_START,
                    "weekEndAt": WEEK_1_END,
                    "requiredMinutes": 180,
                    "summary": {"met": 8, "notMet": 31, "exempt": 1},
                    "leaderboard": [],
                    "pendingProofCount": 4,
                    "missingMinutesCount": 31,
                    "teamStats": {"totalMinutes": 3530, "totalDistance": 979.9, "avgHr": 153},
                    "teamTrend": [],
                    "groupChallenge": challenge,
                }
                payload = response(body, collect_date_paths(body))
            elif name == "coach.getTrainingGroups":
                wk = 1
                if value and isinstance(value, dict) and value.get("weekStartAt"):
                    ws = str(value["weekStartAt"])
                    if "2026-12-28" in ws:
                        wk = 2
                    elif "2027-01-04" in ws:
                        wk = 3
                challenge = build_challenge("COACH", wk) if self.challenge_enabled else None
                body = {"teamId": "bumr-team", "teamName": "BUMR", "groupChallenge": challenge}
                payload = response(body, collect_date_paths(body))
            elif name == "coach.getAthleteDetail":
                body = {
                    "athlete": {"id": "ath-giacomo", "name": "Giacomo Cappelletto"},
                    "entries": [],
                    "history": [],
                    "activityMix": [],
                }
                payload = response(body)
            else:
                raise AssertionError(f"Unexpected API call: {name}")
            payloads.append(payload)
        route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps(payloads if "batch" in query else payloads[0]),
        )


class TrainingGroupsE2ETests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(headless=True)
        ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def open_page(self, path, *, role="ATHLETE", challenge_enabled=True, width=1440, height=900, reduced_motion="no-preference"):
        context = self.browser.new_context(
            viewport={"width": width, "height": height},
            is_mobile=width < 500,
            has_touch=width < 500,
            reduced_motion=reduced_motion,
            device_scale_factor=2 if width in (1440, 390) else 1,
        )
        self.addCleanup(context.close)
        server = GroupsServer(role=role, challenge_enabled=challenge_enabled)
        context.route("**/api/trpc/**", server.intercept)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        self.addCleanup(lambda: self.assertEqual(errors, []))
        page.goto(BASE_URL + path, wait_until="domcontentloaded")
        expect(page.locator("main h1")).to_be_visible(timeout=20000)
        expect(page.get_by_role("status", name="Loading Rowbook")).to_have_count(0)
        return page, server

    def assert_fits(self, page):
        self.assertLessEqual(
            page.evaluate("document.documentElement.scrollWidth"),
            page.evaluate("document.documentElement.clientWidth"),
        )

    def test_athlete_leaderboard_groups_animations_sorting_and_screenshots(self):
        page, _ = self.open_page("/athlete/leaderboard", role="ATHLETE", width=1440, height=900)
        expect(page.get_by_role("tab", name="Training groups")).to_have_attribute("aria-selected", "true")
        expect(page.get_by_role("heading", name="Winter Break Group Cup")).to_be_visible()
        expect(page.get_by_role("region", name="Holiday regatta standings")).to_be_visible()
        expect(page.get_by_text("Alex & Phil").first).to_be_visible()
        expect(page.get_by_text("Giacomo Cappelletto").first).to_be_visible()

        # Verify festive animations are active under no-preference and stop when paused
        banner = page.locator("[data-festive-banner='true']")
        expect(banner).to_have_attribute("data-paused", "false")
        running_anims = banner.evaluate(
            "el => el.getAnimations({ subtree: true }).filter(a => a instanceof CSSAnimation).length"
        )
        self.assertGreater(running_anims, 0)

        # Capture desktop review screenshot with festive visuals + expanded crew roster
        page.screenshot(path=str(ARTIFACT_DIR / "athlete-leaderboard-groups-desktop.png"), full_page=True)

        # Test Pause / Play animations control (WCAG 2.2.2)
        pause_btn = page.get_by_role("button", name="Pause animations")
        pause_btn.click()
        expect(banner).to_have_attribute("data-paused", "true")
        paused_anims = banner.evaluate(
            "el => el.getAnimations({ subtree: true }).filter(a => a instanceof CSSAnimation).length"
        )
        self.assertEqual(paused_anims, 0)
        page.get_by_role("button", name="Play animations").click()
        expect(banner).to_have_attribute("data-paused", "false")

        # Toggle weekly scope and metric sort
        page.get_by_role("tab", name="Wk 1 · Dec 21–27").click()
        expect(page.get_by_role("tab", name="Wk 1 · Dec 21–27")).to_have_attribute("aria-selected", "true")
        page.get_by_role("tab", name="Distance").click()
        expect(page.get_by_role("tab", name="Distance")).to_have_attribute("aria-selected", "true")
        page.get_by_role("tab", name="Avg / rower").click()
        expect(page.get_by_role("tab", name="Avg / rower")).to_have_attribute("aria-selected", "true")

        # Expand all and collapse all rosters
        page.get_by_role("button", name="Expand all").click()
        expect(page.get_by_role("list", name="Conor Kelly's Group roster")).to_be_visible()
        page.get_by_role("button", name="Collapse all").click()
        expect(page.get_by_role("list", name="Conor Kelly's Group roster")).to_have_count(0)

        # Switch to Individual rankings tab
        page.get_by_role("tab", name="Individual rankings").click()
        expect(page.get_by_role("list", name="Athlete rankings")).to_be_visible()

        # Reduced motion check
        reduced_page, _ = self.open_page("/athlete/leaderboard", role="ATHLETE", reduced_motion="reduce")
        reduced_anims = reduced_page.locator("[data-festive-banner='true']").evaluate(
            "el => el.getAnimations({ subtree: true }).length"
        )
        self.assertEqual(reduced_anims, 0)

        # Tablet 768px intermediate breakpoint check
        tablet_page, _ = self.open_page("/athlete/leaderboard", role="ATHLETE", width=768, height=1024)
        self.assert_fits(tablet_page)

        # Mobile iPhone 390px review screenshot + overflow check (including inner tablists)
        mobile_page, _ = self.open_page("/athlete/leaderboard", role="ATHLETE", width=390, height=844)
        self.assert_fits(mobile_page)
        metric_tablist = mobile_page.get_by_role("tablist", name="Rank training groups by metric")
        self.assertLessEqual(
            metric_tablist.evaluate("el => el.scrollWidth"),
            metric_tablist.evaluate("el => el.clientWidth + 1"),
        )
        mobile_page.screenshot(path=str(ARTIFACT_DIR / "athlete-leaderboard-groups-mobile.png"), full_page=True)

    def test_outside_period_hides_group_leaderboard(self):
        page, _ = self.open_page("/athlete/leaderboard", role="ATHLETE", challenge_enabled=False)
        expect(page.get_by_role("tab", name="Training groups")).to_have_count(0)
        expect(page.get_by_role("list", name="Athlete rankings")).to_be_visible()

    def test_athlete_dashboard_group_motivation_card(self):
        page, _ = self.open_page("/athlete", role="ATHLETE", width=1440, height=900)
        expect(page.get_by_role("region", name="Your winter training group")).to_be_visible()
        expect(page.get_by_text("45 min behind #1 Team Conor")).to_be_visible()
        page.screenshot(path=str(ARTIFACT_DIR / "athlete-dashboard-group-card.png"), full_page=True)
        page.get_by_role("link", name="Group standings").click()
        expect(page).to_have_url(f"{BASE_URL}/athlete/leaderboard")

        mobile_dash, _ = self.open_page("/athlete", role="ATHLETE", width=390, height=844)
        self.assert_fits(mobile_dash)
        mobile_dash.screenshot(path=str(ARTIFACT_DIR / "athlete-dashboard-group-card-mobile.png"), full_page=True)

    def test_coach_groups_view_filters_drilldown_and_screenshots(self):
        page, _ = self.open_page("/coach/groups?teamId=bumr-team", role="COACH", width=1440, height=900)
        expect(page).to_have_title("Training groups | Rowbook")
        expect(page.get_by_role("heading", name="Training groups", exact=True)).to_be_visible()
        expect(page.get_by_text("Your assigned group").first).to_be_visible()
        expect(page.get_by_text("Responsible coaches:")).to_be_visible()

        # Desktop screenshot of Coach Groups View
        page.screenshot(path=str(ARTIFACT_DIR / "coach-groups-view-desktop.png"), full_page=True)

        # Filter by My group (Alex & Phil -> Giacomo's Group) and verify true rank #2 is preserved
        rankings = page.get_by_role("list", name="Training group rankings")
        page.get_by_role("button", name="My group", exact=True).click()
        expect(rankings.locator("> li")).to_have_count(1)
        expect(rankings.get_by_role("heading", name="Giacomo Cappelletto's Group")).to_be_visible()
        expect(rankings.get_by_text("#2", exact=True)).to_be_visible()

        # Filter by Jimmy -> Ambrose Hennessy's Group (#5 preserved, not falsely renumbered to #1)
        page.get_by_role("button", name="Jimmy", exact=True).click()
        expect(rankings.locator("> li")).to_have_count(1)
        expect(rankings.get_by_role("heading", name="Ambrose Hennessy's Group")).to_be_visible()
        expect(rankings.get_by_text("#5", exact=True)).to_be_visible()

        # Reset to All groups, switch week inline via unified time scope tablist, and drill down into an athlete
        page.get_by_role("button", name="All groups (5)", exact=True).click()
        expect(rankings.locator("> li")).to_have_count(5)
        page.get_by_role("tab", name="Wk 2 · Dec 28–Jan 3").click()
        expect(page.get_by_role("tab", name="Wk 2 · Dec 28–Jan 3")).to_have_attribute("aria-selected", "true")
        rankings.get_by_role("link", name="Giacomo Cappelletto").first.click()
        expect(page).to_have_url(f"{BASE_URL}/coach/athlete/ath-giacomo?teamId=bumr-team")

        # Mobile 390px Coach Groups screenshot + 320px 200% text scale check
        mobile_page, _ = self.open_page("/coach/groups?teamId=bumr-team", role="COACH", width=390, height=844)
        self.assert_fits(mobile_page)
        mobile_page.screenshot(path=str(ARTIFACT_DIR / "coach-groups-view-mobile.png"), full_page=True)

        narrow_page, _ = self.open_page("/coach/groups?teamId=bumr-team", role="COACH", width=320, height=740)
        self.assert_fits(narrow_page)
        narrow_page.evaluate("document.documentElement.style.fontSize = '200%'")
        self.assert_fits(narrow_page)


if __name__ == "__main__":
    unittest.main(verbosity=2)

import {
  DEFAULT_TIMEZONE,
  getWeekRange,
  parseDateStringAsNewYorkNoon,
} from "@rowbook/shared";

export type GroupAccentKey = "pine" | "crimson" | "gold" | "frost" | "cedar";

export type GroupPersonMatcher = {
  slotId: string;
  displayName: string;
  shortLabel?: string;
  emails?: string[];
  nameAliases: string[];
  fallbackEmails?: string[];
  fallbackNameAliases?: string[];
  isLeader?: boolean;
};

export type TrainingGroupConfig = {
  id: string;
  name: string;
  shortName: string;
  accentKey: GroupAccentKey;
  leaderSlotId: string;
  members: GroupPersonMatcher[];
  coaches: GroupPersonMatcher[];
  coachDisplayLabel: string;
  extraCoachRecognitionEmails?: string[];
};

export type TrainingGroupPeriodWeek = {
  weekNumber: number;
  startDateEt: string;
  label: string;
  weekStartAt: Date;
  weekEndAt: Date;
};

export type TrainingGroupPeriodConfig = {
  id: string;
  title: string;
  subtitle: string;
  theme: "christmas" | "standard";
  teamIds?: string[];
  teamNames: string[];
  startDateEt: string;
  endDateEt: string;
  periodLabel: string;
  weekStartDatesEt: string[];
  weekLabels: string[];
  groups: TrainingGroupConfig[];
};

export const WINTER_BREAK_2026_PERIOD: TrainingGroupPeriodConfig = {
  id: "winter-break-2026",
  title: "Winter Break Group Cup",
  subtitle: "Every verified session pushes your crew forward across break.",
  theme: "christmas",
  teamIds: ["6d76b845-b2be-464d-83fa-7a6111057368"],
  teamNames: ["BUMR"],
  startDateEt: "2026-12-21",
  endDateEt: "2027-01-10",
  periodLabel: "Mon, Dec 21 – Sun, Jan 10",
  weekStartDatesEt: ["2026-12-21", "2026-12-28", "2027-01-04"],
  weekLabels: ["Wk 1 · Dec 21–27", "Wk 2 · Dec 28–Jan 3", "Wk 3 · Jan 4–10"],
  groups: [
    {
      id: "ambrose",
      name: "Ambrose Hennessy's Group",
      shortName: "Team Ambrose",
      accentKey: "crimson",
      leaderSlotId: "ambrose-leader",
      coachDisplayLabel: "Jimmy",
      members: [
        {
          slotId: "ambrose-leader",
          displayName: "Ambrose Hennessy",
          emails: ["ah111@bu.edu"],
          nameAliases: ["Ambrose Hennessy"],
          isLeader: true,
        },
        {
          slotId: "ambrose-jack",
          displayName: "Jack Mitchell",
          emails: ["jackvm@bu.edu"],
          nameAliases: ["Jack Mitchell"],
        },
        {
          slotId: "ambrose-oli-edwards",
          displayName: "Oliver Edwards",
          shortLabel: "Oli Edwards",
          emails: ["oliedw@bu.edu"],
          nameAliases: ["Oliver Edwards", "Oli Edwards"],
        },
        {
          slotId: "ambrose-maxim",
          displayName: "Maxim Moloney",
          shortLabel: "Maxim Maloney",
          emails: ["mmoloney@bu.edu"],
          nameAliases: ["Maxim Moloney", "Maxim Maloney"],
        },
        {
          slotId: "ambrose-gus",
          displayName: "Angus Mcgrath",
          shortLabel: "Gus Mcgrath",
          emails: ["ajm12@bu.edu"],
          nameAliases: ["Angus Mcgrath", "Gus Mcgrath"],
        },
        {
          slotId: "ambrose-sam",
          displayName: "Sam Speed",
          emails: ["speedy@bu.edu"],
          nameAliases: ["Sam Speed", "Samuel Speed"],
        },
        {
          slotId: "ambrose-oli-gump",
          displayName: "Oliver Gumprecht",
          shortLabel: "Oli Gump",
          emails: ["oliverg@bu.edu"],
          nameAliases: ["Oliver Gumprecht", "Oli Gump"],
        },
        {
          slotId: "ambrose-matt",
          displayName: "Matthew Fulgieri",
          shortLabel: "Matt Fulgieri",
          emails: ["mattf12@bu.edu"],
          nameAliases: ["Matthew Fulgieri", "Matt Fulgieri"],
        },
        {
          slotId: "ambrose-nate",
          displayName: "Nathan Arsenault",
          shortLabel: "Nate Arsenault",
          emails: ["narsen29@bu.edu"],
          nameAliases: ["Nathan Arsenault", "Nate Arsenault"],
        },
      ],
      coaches: [
        {
          slotId: "coach-jimmy",
          displayName: "James Smith",
          shortLabel: "Jimmy",
          emails: ["jhpsmith@bu.edu"],
          nameAliases: ["James Smith", "Jimmy Smith", "Jimmy"],
        },
      ],
    },
    {
      id: "daniel",
      name: "Daniel Malecki's Group",
      shortName: "Team Daniel",
      accentKey: "pine",
      leaderSlotId: "daniel-leader",
      coachDisplayLabel: "Spencer",
      members: [
        {
          slotId: "daniel-leader",
          displayName: "Daniel Malecki",
          emails: ["dmalecki@bu.edu"],
          nameAliases: ["Daniel Malecki"],
          isLeader: true,
        },
        {
          slotId: "daniel-steven",
          displayName: "Steven Lewis",
          emails: ["stevenl4@bu.edu"],
          nameAliases: ["Steven Lewis"],
        },
        {
          slotId: "daniel-pierce",
          displayName: "Pierce Winters",
          emails: ["pwinters@bu.edu"],
          nameAliases: ["Pierce Winters"],
        },
        {
          slotId: "daniel-wynant",
          displayName: "Wynant Hubbard",
          emails: ["wynanthubbard@gmail.com", "whubb@bu.edu"],
          nameAliases: ["Wynant Hubbard"],
        },
        {
          slotId: "daniel-griffith",
          displayName: "Griffith Coupland",
          emails: ["griffc07@bu.edu"],
          nameAliases: ["Griffith Coupland"],
        },
        {
          slotId: "daniel-victor",
          displayName: "Victor Holck",
          emails: ["vholck@bu.edu"],
          nameAliases: ["Victor Holck"],
        },
        {
          slotId: "daniel-liam",
          displayName: "Liam Feeney",
          emails: ["lfeeney7@bu.edu"],
          nameAliases: ["Liam Feeney"],
        },
        {
          slotId: "daniel-isaiah",
          displayName: "Isaiah Aljuwani",
          shortLabel: "Isaiah",
          emails: ["isaiaha@bu.edu"],
          nameAliases: ["Isaiah Aljuwani", "Isaiah"],
        },
      ],
      coaches: [
        {
          slotId: "coach-spencer",
          displayName: "Spencer Hirschey",
          shortLabel: "Spencer",
          emails: ["hirschey@bu.edu"],
          nameAliases: ["Spencer Hirschey", "Spencer"],
        },
      ],
    },
    {
      id: "jan",
      name: "Jan Koska's Group",
      shortName: "Team Jan",
      accentKey: "frost",
      leaderSlotId: "jan-leader",
      coachDisplayLabel: "Declan",
      extraCoachRecognitionEmails: ["h.koska2004@gmail.com"],
      members: [
        {
          slotId: "jan-leader",
          displayName: "Jan Koska",
          emails: ["jkoska@bu.edu"],
          nameAliases: ["Jan Koska"],
          isLeader: true,
        },
        {
          slotId: "jan-arden",
          displayName: "Arden Acton",
          emails: ["aacton06@bu.edu"],
          nameAliases: ["Arden Acton"],
        },
        {
          slotId: "jan-edo",
          displayName: "Edo Vlaar",
          emails: ["edovlaar@bu.edu"],
          nameAliases: ["Edo Vlaar"],
        },
        {
          slotId: "jan-alfred",
          displayName: "Alfred Dean",
          emails: ["lhcv78@bu.edu"],
          nameAliases: ["Alfred Dean", "Alfie Dean"],
        },
        {
          slotId: "jan-max",
          displayName: "Max Pianta",
          emails: ["mpianta@bu.edu"],
          nameAliases: ["Max Pianta"],
        },
        {
          slotId: "jan-ali",
          displayName: "Ali El Sayed",
          emails: ["elaes@bu.edu"],
          nameAliases: ["Ali El Sayed"],
        },
        {
          slotId: "jan-gunnar",
          displayName: "Gunnar Westland",
          shortLabel: "Gunnar",
          emails: ["gunnarmw@bu.edu"],
          nameAliases: ["Gunnar Westland", "Gunnar"],
        },
      ],
      coaches: [
        {
          slotId: "coach-declan",
          displayName: "Declan Boyles",
          shortLabel: "Declan",
          emails: ["dboyles@bu.edu"],
          nameAliases: ["Declan Boyles", "Declan"],
        },
      ],
    },
    {
      id: "giacomo",
      name: "Giacomo Cappelletto's Group",
      shortName: "Team Giacomo",
      accentKey: "gold",
      leaderSlotId: "giacomo-leader",
      coachDisplayLabel: "Alex & Phil",
      extraCoachRecognitionEmails: ["giacomocappellettooo@gmail.com"],
      members: [
        {
          slotId: "giacomo-leader",
          displayName: "Giacomo Cappelletto",
          emails: ["bujack@bu.edu"],
          nameAliases: ["Giacomo Cappelletto"],
          isLeader: true,
        },
        {
          slotId: "giacomo-leopold",
          displayName: "Leopold Kuhlefelt",
          shortLabel: "Leopold",
          emails: ["leopoldk@bu.edu"],
          nameAliases: ["Leopold Kuhlefelt", "Leopold"],
        },
        {
          slotId: "giacomo-marian",
          displayName: "Marian Pucik",
          shortLabel: "Marian",
          emails: ["marianbl@bu.edu"],
          nameAliases: ["Marian Pucik", "Marian"],
        },
        {
          slotId: "giacomo-filippo",
          displayName: "Filippo De Marsanich",
          shortLabel: "Fillipo",
          emails: ["fmdm@bu.edu"],
          nameAliases: [
            "Filippo De Marsanich",
            "Filippo de Marsanich",
            "Fillipo",
          ],
        },
        {
          slotId: "giacomo-luca",
          displayName: "Luca Demarco",
          emails: ["ldemarco@bu.edu"],
          nameAliases: ["Luca Demarco", "Luca DeMarco"],
        },
        {
          slotId: "giacomo-tim",
          displayName: "Tim Laux",
          emails: ["timlx@bu.edu"],
          nameAliases: ["Tim Laux", "Timothy Laux"],
        },
        {
          slotId: "giacomo-liam",
          displayName: "Liam Wiegand",
          emails: ["liamwieg@bu.edu"],
          nameAliases: ["Liam Wiegand"],
        },
        {
          slotId: "giacomo-jan-tichy",
          displayName: "Jan Tichy",
          emails: ["jantichy@bu.edu"],
          nameAliases: ["Jan Tichy"],
        },
      ],
      coaches: [
        {
          slotId: "coach-alex",
          displayName: "Alexandra Cross",
          shortLabel: "Alex",
          emails: ["alcross@bu.edu"],
          nameAliases: ["Alexandra Cross", "Alex Cross", "Alex"],
        },
        {
          slotId: "coach-phil",
          displayName: "Phillip Omohundro",
          shortLabel: "Phil",
          emails: ["phillipo@bu.edu"],
          nameAliases: ["Phillip Omohundro", "Phil Omohundro", "Phil"],
        },
      ],
    },
    {
      id: "conor",
      name: "Conor Kelly's Group",
      shortName: "Team Conor",
      accentKey: "cedar",
      leaderSlotId: "conor-leader",
      coachDisplayLabel: "Ben",
      members: [
        {
          slotId: "conor-leader",
          displayName: "Conor Kelly",
          emails: ["ckelly10@bu.edu"],
          nameAliases: ["Conor Kelly"],
          isLeader: true,
        },
        {
          slotId: "conor-kai",
          displayName: "Kai Antoniades",
          shortLabel: "Kai",
          emails: ["antcon@bu.edu"],
          nameAliases: ["Kai Antoniades", "Constantinos Antoniades", "Kai"],
        },
        {
          slotId: "conor-korbinian",
          displayName: "Korbinian Parnell",
          shortLabel: "Kannon",
          emails: ["korbinia@bu.edu"],
          nameAliases: ["Korbinian Parnell", "Kannon"],
        },
        {
          slotId: "conor-mason",
          displayName: "Mason Laundry",
          emails: ["mlaundry@bu.edu"],
          nameAliases: ["Mason Laundry"],
        },
        {
          slotId: "conor-eric",
          displayName: "Eric Liesener",
          shortLabel: "Eric L",
          emails: ["ell@bu.edu"],
          nameAliases: ["Eric Liesener", "Eric L"],
        },
        {
          slotId: "conor-aaron",
          displayName: "Aaron Eldring",
          emails: ["aaron28@bu.edu"],
          nameAliases: ["Aaron Eldring"],
        },
        {
          slotId: "conor-phil",
          displayName: "Philip Watson",
          shortLabel: "Phil Watson",
          emails: ["philwats@bu.edu"],
          nameAliases: ["Philip Watson", "Phil Watson"],
        },
        {
          slotId: "conor-cormac",
          displayName: "Cormac Rooney",
          shortLabel: "Cormac",
          emails: ["cormacr@bu.edu"],
          nameAliases: ["Cormac Rooney", "Cormac"],
        },
      ],
      coaches: [
        {
          slotId: "coach-ben",
          displayName: "Benjamin Brinckerhoff",
          shortLabel: "Ben",
          emails: ["bbrinck@bu.edu"],
          nameAliases: ["Benjamin Brinckerhoff", "Ben Brinckerhoff", "Ben"],
        },
      ],
    },
  ],
};

export const TRAINING_GROUP_PERIODS: TrainingGroupPeriodConfig[] = [
  WINTER_BREAK_2026_PERIOD,
];

export const getPeriodWeeks = (
  period: TrainingGroupPeriodConfig,
  timeZone = DEFAULT_TIMEZONE,
): TrainingGroupPeriodWeek[] =>
  period.weekStartDatesEt.map((startDateEt, index) => {
    const anchor = parseDateStringAsNewYorkNoon(startDateEt);
    const { weekStartAt, weekEndAt } = getWeekRange(anchor, timeZone);
    return {
      weekNumber: index + 1,
      startDateEt,
      label: period.weekLabels[index] ?? `Week ${index + 1}`,
      weekStartAt,
      weekEndAt,
    };
  });

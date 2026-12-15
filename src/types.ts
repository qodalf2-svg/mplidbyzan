export type Role = 'EXP' | 'JGL' | 'MID' | 'GOLD' | 'ROAM';

export const ROLES: Role[] = ['EXP', 'JGL', 'MID', 'GOLD', 'ROAM'];

export const ROLE_META: Record<
  Role,
  { label: string; short: string; description: string; accent: string }
> = {
  EXP: {
    label: 'EXP Laner',
    short: 'EXP',
    description: 'Duelist sidelane, split-push & inisiator sekunder',
    accent: '#F97316',
  },
  JGL: {
    label: 'Jungler',
    short: 'JGL',
    description: 'Retribution control, Turtle/Lord & tempo rotasi',
    accent: '#E11D48',
  },
  MID: {
    label: 'Mid Laner',
    short: 'MID',
    description: 'Wave clear, burst/poke & kontrol area teamfight',
    accent: '#38BDF8',
  },
  GOLD: {
    label: 'Gold Laner',
    short: 'GOLD',
    description: 'Scaling DPS & penentu late-game teamfight',
    accent: '#F5B731',
  },
  ROAM: {
    label: 'Roamer',
    short: 'ROAM',
    description: 'Shotcaller, map vision, engage & peel carry',
    accent: '#10B981',
  },
};

export type EraId = 'all' | 'classic' | 'golden' | 'modern';

export type DifficultyId = 'sandbox' | 'normal' | 'hardcore';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  accent: string;
  rerolls: number; // 999 for sandbox
  allowFreePick: boolean;
  allowRemoveSlot: boolean;
  budgetLimit: number | null; // in 0.1M units (e.g. 450 = Rp 45.0M)
  rerollCost: number; // in 0.1M units
  flexMultiplier: number;
  offRoleMultiplier: number;
  opponentOffset: number;
  hasFanSystem: boolean;
}

export interface FanMandate {
  id: string;
  title: string;
  description: string;
  met?: boolean;
}

export interface HardcoreSimReport {
  budgetLimit: number;
  budgetSpent: number;
  budgetRemaining: number;
  bootcampBonus: number;
  initialFanHype: number;
  finalFanHype: number;
  peakFanHype: number;
  lowestFanHype: number;
  mandates: FanMandate[];
  mandatesMetCount: number;
  managerStatus: 'EXTENDED_LEGEND' | 'SAFE' | 'HOT_SEAT' | 'FIRED';
  managerStatusLabel: string;
  managerComment: string;
}

export type OrgId =
  | 'ONIC'
  | 'RRQ'
  | 'EVOS'
  | 'BTR'
  | 'AE'
  | 'TLID'
  | 'GEEK'
  | 'DEWA'
  | 'NAVI'
  | 'RBL'
  | 'NXL'
  | 'LOUVRE'
  | 'AERO'
  | 'SAINTS';

export type Placement =
  | 'Champion'
  | 'Runner-Up'
  | '3rd Place'
  | 'Playoffs'
  | 'Regular Season';

export type BadgeType = 'CHAMP' | 'FMVP' | 'RMVP' | 'ROOKIE' | 'M-SERIES' | 'LEGEND';

export interface OrgMeta {
  id: OrgId;
  name: string;
  short: string;
  primary: string;
  secondary: string;
  titles: number;
  legacyNames?: string[];
}

export interface SeasonMeta {
  season: number;
  year: string;
  era: Exclude<EraId, 'all'>;
  champion: string;
  championOrg: OrgId;
  runnerUp: string;
  finalsScore: string;
  finalsMvp: string;
  regularMvp: string;
  headline: string;
}

export interface PlayerCard {
  id: string;
  ign: string;
  role: Role;
  flexRoles?: Role[];
  ovr: number;
  signatureHero: string;
  badges?: BadgeType[];
  season: number;
  orgId: OrgId;
  teamName: string;
  placement: Placement;
}

export interface TeamSeasonRoster {
  id: string;
  season: number;
  orgId: OrgId;
  teamName: string;
  placement: Placement;
  players: PlayerCard[];
}

export interface DraftedSlot {
  slotRole: Role;
  player: PlayerCard;
  fitType: 'PRIMARY' | 'FLEX' | 'OFFROLE';
  effectiveOvr: number;
  roundPicked: number;
}

export interface SynergyBonus {
  id: string;
  label: string;
  detail: string;
  bonus: number;
  type: 'org' | 'era' | 'champ' | 'mvp' | 'discipline' | 'rivalry';
}

export interface TeamEvaluation {
  baseOvr: number;
  synergyTotal: number;
  finalRating: number;
  projectedWinRate: number;
  synergies: SynergyBonus[];
  powerBreakdown: {
    early: number;
    mid: number;
    late: number;
    clutch: number;
  };
}

export type PlayerForm = 'UP' | 'STEADY' | 'DOWN';

export interface OpponentRosterPlayer {
  role: Role;
  ign: string;
  ovr: number;
  signatureHero: string;
}

export interface MatchPlayByPlayEvent {
  gameNumber: number;
  minute: string;
  tag: 'FIRST BLOOD' | 'TURTLE' | 'TEAMFIGHT' | 'LORD' | 'TURRET' | 'VICTORY';
  side: 'USER' | 'OPP';
  actorTeam: string;
  text: string;
  highlight?: boolean;
}

export interface PlayerGameKda {
  kills: number;
  deaths: number;
  assists: number;
}

export interface MatchGameSummary {
  gameNumber: number;
  won: boolean;
  duration: string;
  userKills: number;
  oppKills: number;
  userLords: number;
  oppLords: number;
  mvpIgn: string;
  playerStats: Record<Role, PlayerGameKda>;
  events: MatchPlayByPlayEvent[];
}

export interface AiWeekMatch {
  id: string;
  week: number;
  homeId: string;
  homeName: string;
  homeShort: string;
  homeOrgId: OrgId;
  awayId: string;
  awayName: string;
  awayShort: string;
  awayOrgId: OrgId;
  homeGames: number;
  awayGames: number;
}

export interface MatchSimulation {
  matchNumber: number;
  week: number;
  matchInWeek: number;
  opponent: {
    id: string;
    orgId: OrgId;
    teamName: string;
    short: string;
    season: number;
    rating: number;
    starPlayer: string;
    roster: OpponentRosterPlayer[];
  };
  userGames: number;
  oppGames: number;
  won: boolean;
  mvpIgn: string;
  mvpRole: Role;
  keyMoment: string;
  winProb: number;
  games: MatchGameSummary[];
  userForm: Record<Role, PlayerForm>;
  oppForm: Record<Role, PlayerForm>;
  fanHypeAfter?: number;
  fanHypeDelta?: number;
  weekEvent?: string;
}

export interface StandingsRow {
  id: string;
  name: string;
  short: string;
  orgId?: OrgId;
  isUser: boolean;
  wins: number;
  losses: number;
  gameWins: number;
  gameLosses: number;
  netGameWin: number;
  rating: number;
}

export type CoachTraitId =
  | 'EARLY'
  | 'OBJECTIVE'
  | 'LATE'
  | 'BO5'
  | 'CLUTCH'
  | 'DISCIPLINE';

export interface CoachCard {
  id: string;
  name: string;
  orgId: OrgId;
  teamName: string;
  season: number;
  era: Exclude<EraId, 'all'>;
  ratingBonus: number;
  traitId: CoachTraitId;
  traitTitle: string;
  traitDesc: string;
}

export interface CoachImpact {
  reuniPlayers: string[];
  reuniBonus: number;
  totalBonus: number;
  reuniText: string;
}

export interface SeasonSimResult {
  difficulty: DifficultyId;
  leagueSeason: number;
  replacedOrgId: OrgId;
  replacedTeamName: string;
  userOrgId?: OrgId;
  coach?: CoachCard;
  coachImpact?: CoachImpact;
  matches: MatchSimulation[];
  otherMatchesByWeek: Record<number, AiWeekMatch[]>;
  wins: number;
  losses: number;
  gameWins: number;
  gameLosses: number;
  netGameWin: number;
  standings: StandingsRow[];
  userRank: number;
  verdict: {
    tier: 'IMMORTAL' | 'UPPER_BRACKET' | 'PLAYOFFS' | 'BUBBLE' | 'ELIMINATED';
    title: string;
    subtitle: string;
  };
  seasonMvp: {
    ign: string;
    role: Role;
    mvpCount: number;
    season: number;
    teamName: string;
  };
  hardcoreReport?: HardcoreSimReport;
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  teamTag: string;
  mode: 'solo' | 'daily';
  dateKey?: string;
  era: EraId;
  wins: number;
  losses: number;
  netGameWin: number;
  finalRating: number;
  roster: { role: Role; ign: string; season: number; orgId: OrgId; ovr: number }[];
  createdAt: string;
}

export interface RoomPlayerState {
  id: string;
  name: string;
  teamTag: string;
  ready: boolean;
  submitted: boolean;
  wins?: number;
  losses?: number;
  netGameWin?: number;
  finalRating?: number;
  roster?: { role: Role; ign: string; season: number; orgId: OrgId; ovr: number }[];
}

export interface RoomState {
  code: string;
  hostName: string;
  era: EraId;
  seed: string;
  status: 'lobby' | 'drafting' | 'finished';
  players: RoomPlayerState[];
  createdAt: string;
}

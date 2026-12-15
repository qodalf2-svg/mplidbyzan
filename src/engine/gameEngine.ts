import { evaluateCoachImpact, getCoachesByEra } from '../data/coachData';
import { getRostersByEra, ORGS, SEASONS, TEAM_ROSTERS } from '../data/mplData';
import type {
  AiWeekMatch,
  CoachCard,
  DifficultyConfig,
  DifficultyId,
  DraftedSlot,
  EraId,
  FanMandate,
  HardcoreSimReport,
  MatchGameSummary,
  MatchPlayByPlayEvent,
  MatchSimulation,
  OpponentRosterPlayer,
  OrgId,
  PlayerCard,
  PlayerForm,
  PlayerGameKda,
  Role,
  SeasonSimResult,
  StandingsRow,
  SynergyBonus,
  TeamEvaluation,
  TeamSeasonRoster,
} from '../types';
import { ROLES } from '../types';

export const CURRENT_MPL_SEASON = 18;

export const CURRENT_MPL_ORGS: OrgId[] = [
  'BTR',
  'ONIC',
  'NAVI',
  'TLID',
  'AE',
  'EVOS',
  'DEWA',
  'RRQ',
  'GEEK',
];

export interface CurrentMplClubInfo {
  orgId: OrgId;
  teamName: string;
  short: string;
  season: number;
  baseRating: number;
  starPlayer: string;
  roster: OpponentRosterPlayer[];
}

export function getCurrentMplTeams(): CurrentMplClubInfo[] {
  return CURRENT_MPL_ORGS.map((orgId) => {
    const s18 =
      TEAM_ROSTERS.find(
        (r) => r.season === CURRENT_MPL_SEASON && r.orgId === orgId,
      ) ??
      [...TEAM_ROSTERS]
        .filter((r) => r.orgId === orgId)
        .sort((a, b) => b.season - a.season)[0];
    const avgOvr =
      s18.players.reduce((s, p) => s + p.ovr, 0) / s18.players.length;
    const star = [...s18.players].sort((a, b) => b.ovr - a.ovr)[0];
    const roster: OpponentRosterPlayer[] = ROLES.map((role) => {
      const found = s18.players.find((p) => p.role === role) ?? s18.players[0];
      return {
        role,
        ign: found.ign,
        ovr: found.ovr,
        signatureHero: found.signatureHero,
      };
    });
    return {
      orgId,
      teamName: s18.teamName,
      short: ORGS[orgId].short,
      season: s18.season,
      baseRating: Number(avgOvr.toFixed(1)),
      starPlayer: star.ign,
      roster,
    };
  });
}

export function rollRandomCurrentOrg(seedStr?: string, excludeOrg?: OrgId): OrgId {
  const pool = excludeOrg
    ? CURRENT_MPL_ORGS.filter((o) => o !== excludeOrg)
    : CURRENT_MPL_ORGS;
  if (seedStr) {
    const rng = createRng(`${seedStr}-club-roll`);
    return pool[Math.floor(rng() * pool.length)];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

export function predictLeagueRank(
  userRating: number,
  replacedOrgId: OrgId,
  difficulty: DifficultyId = 'normal',
): number {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const teams = getCurrentMplTeams().filter((t) => t.orgId !== replacedOrgId);
  const strongerCount = teams.filter((t) => {
    const calibrated = Math.max(
      82.5,
      Math.min(97.5, t.baseRating - 1.2 + cfg.opponentOffset),
    );
    return calibrated > userRating;
  }).length;
  return Math.min(9, strongerCount + 1);
}

export const MIN_SLOT_RESERVE = 60; // Rp 6,0M minimal cadangan per slot kosong di mode Sulit

export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  sandbox: {
    id: 'sandbox',
    label: 'Mudah (Sandbox)',
    shortLabel: 'Sandbox',
    tagline: 'Bebas racik dream team S1–S18',
    description:
      'Reroll tak terbatas, fitur Cari & Pilih Bebas pemain mana saja, bisa lepas slot kapan saja, tanpa budget, dan penalti off-role ringan.',
    accent: '#10B981',
    rerolls: 999,
    allowFreePick: true,
    allowRemoveSlot: true,
    budgetLimit: null,
    rerollCost: 0,
    flexMultiplier: 0.98,
    offRoleMultiplier: 0.92,
    opponentOffset: -2.2,
    hasFanSystem: false,
  },
  normal: {
    id: 'normal',
    label: 'Sedang (Pro)',
    shortLabel: 'Sedang',
    tagline: 'Agak susah · Standar kompetitif MPL ID',
    description:
      '2x reroll di solo, penalti off-role terasa, lawan kompetitif + sistem momentum win/lose streak serta tekanan pekan akhir.',
    accent: '#F5B731',
    rerolls: 2,
    allowFreePick: false,
    allowRemoveSlot: false,
    budgetLimit: null,
    rerollCost: 0,
    flexMultiplier: 0.94,
    offRoleMultiplier: 0.78,
    opponentOffset: 0.6,
    hasFanSystem: false,
  },
  hardcore: {
    id: 'hardcore',
    label: 'Sulit (Manager)',
    shortLabel: 'Sulit',
    tagline: 'Budget ketat, harapan fans & drama liga',
    description:
      'Salary Cap Rp 46,5M, 3 Mandat Harapan Fans & Manajemen, meteran Fan Hype (#CoachOut jika anjlok), drama pekan MPL ID, dan lawan ganas.',
    accent: '#E11D48',
    rerolls: 1,
    allowFreePick: false,
    allowRemoveSlot: false,
    budgetLimit: 465,
    rerollCost: 20,
    flexMultiplier: 0.92,
    offRoleMultiplier: 0.74,
    opponentOffset: 1.8,
    hasFanSystem: true,
  },
};

export function formatBudget(units: number): string {
  const m = (units / 10).toFixed(1).replace('.', ',');
  return `Rp ${m}M`;
}

export function calculatePlayerSalary(player: PlayerCard): number {
  // Balanced salary scale across MPL ID OVR distribution (78-98):
  // OVR 84 -> Rp 6.0M, OVR 88 -> Rp 7.5M, OVR 91 -> Rp 9.0M, OVR 95+ -> Rp 12.0M-15.5M
  let cost = 50 + Math.max(0, player.ovr - 82) * 4.2;
  if (player.ovr >= 93) {
    cost += (player.ovr - 92) * 4.5;
  }
  const badges = player.badges ?? [];
  if (badges.includes('CHAMP')) cost += 6;
  if (badges.includes('FMVP') || badges.includes('RMVP')) cost += 8;
  if (badges.includes('M-SERIES')) cost += 10;
  if (badges.includes('LEGEND')) cost += 5;
  if (badges.includes('ROOKIE')) cost -= 10;

  return Math.max(50, Math.min(160, Math.round(cost / 5) * 5));
}

export function generateFanMandates(seedStr: string): FanMandate[] {
  const rng = createRng(`${seedStr}-mandates`);
  const rosterMandates: FanMandate[] = [
    {
      id: 'discipline',
      title: 'Disiplin Role 100%',
      description: 'Seluruh 5 pemain wajib main di posisi utama (tanpa off-role).',
    },
    {
      id: 'synergy',
      title: 'Chemistry Tim Solid',
      description: 'Raih total bonus Sinergi tim minimal +3.5 sebelum musim dimulai.',
    },
    {
      id: 'champions',
      title: 'Mentalitas Juara',
      description: 'Rekrut minimal 2 pemain berstatus CHAMP atau LEGEND MPL ID.',
    },
  ];
  const rosterPick = rosterMandates[Math.floor(rng() * rosterMandates.length)];

  return [
    {
      id: 'wins-12',
      title: 'Dominasi Regular Season',
      description: 'Raih minimal 12 kemenangan (atau finish Top 2 Upper Bracket).',
    },
    rosterPick,
    {
      id: 'big-match',
      title: 'Pembunuh Raksasa',
      description: 'Menang minimal 1x melawan tim dengan rating tertinggi di liga.',
    },
  ];
}

export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seedStr: string): () => number {
  let a = hashSeed(seedStr) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateDraftRolls(
  era: EraId,
  seedStr: string,
  count = 8,
): TeamSeasonRoster[] {
  const pool = [...getRostersByEra(era)];
  const rng = createRng(seedStr);

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Spread across different orgs and seasons for exciting variety in the first 5 picks
  const picked: TeamSeasonRoster[] = [];
  const usedOrgSeason = new Set<string>();
  const usedOrgsFirst5 = new Set<OrgId>();

  for (const r of pool) {
    if (picked.length >= count) break;
    const key = `${r.orgId}-${r.season}`;
    if (usedOrgSeason.has(key)) continue;
    if (picked.length < 5 && usedOrgsFirst5.has(r.orgId) && pool.length > 12) {
      continue;
    }
    picked.push(r);
    usedOrgSeason.add(key);
    usedOrgsFirst5.add(r.orgId);
  }

  for (const r of pool) {
    if (picked.length >= count) break;
    if (!picked.some((p) => p.id === r.id)) {
      picked.push(r);
    }
  }

  return picked;
}

export function calculateRoleFit(
  player: PlayerCard,
  targetSlot: Role,
  difficulty: DifficultyId = 'normal',
): { fitType: 'PRIMARY' | 'FLEX' | 'OFFROLE'; effectiveOvr: number } {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  if (player.role === targetSlot) {
    return { fitType: 'PRIMARY', effectiveOvr: player.ovr };
  }
  if (player.flexRoles?.includes(targetSlot)) {
    return {
      fitType: 'FLEX',
      effectiveOvr: Math.round(player.ovr * cfg.flexMultiplier),
    };
  }
  return {
    fitType: 'OFFROLE',
    effectiveOvr: Math.round(player.ovr * cfg.offRoleMultiplier),
  };
}

export function evaluateTeam(lineup: Partial<Record<Role, DraftedSlot>>): TeamEvaluation {
  const slots = ROLES.map((r) => lineup[r]).filter((s): s is DraftedSlot => Boolean(s));

  if (slots.length === 0) {
    return {
      baseOvr: 0,
      synergyTotal: 0,
      finalRating: 0,
      projectedWinRate: 0,
      synergies: [],
      powerBreakdown: { early: 0, mid: 0, late: 0, clutch: 0 },
    };
  }

  const baseOvr =
    slots.reduce((sum, s) => sum + s.effectiveOvr, 0) / slots.length;

  const synergies: SynergyBonus[] = [];

  // 1. Org chemistry
  const orgCounts = new Map<OrgId, number>();
  for (const s of slots) {
    orgCounts.set(s.player.orgId, (orgCounts.get(s.player.orgId) ?? 0) + 1);
  }
  for (const [orgId, cnt] of orgCounts.entries()) {
    const org = ORGS[orgId];
    if (cnt >= 4) {
      synergies.push({
        id: `org-${orgId}`,
        label: `Dinasti ${org.short}`,
        detail: `${cnt} pemain dari ${org.name}`,
        bonus: 4.0,
        type: 'org',
      });
    } else if (cnt === 3) {
      synergies.push({
        id: `org-${orgId}`,
        label: `Core ${org.short}`,
        detail: `3 pemain ${org.name} menyatu`,
        bonus: 2.5,
        type: 'org',
      });
    } else if (cnt === 2) {
      synergies.push({
        id: `org-${orgId}`,
        label: `Duo ${org.short}`,
        detail: `2 pemain ${org.name}`,
        bonus: 1.2,
        type: 'org',
      });
    }
  }

  // 2. Same-season chemistry
  const seasonCounts = new Map<number, number>();
  for (const s of slots) {
    seasonCounts.set(s.player.season, (seasonCounts.get(s.player.season) ?? 0) + 1);
  }
  for (const [season, cnt] of seasonCounts.entries()) {
    if (cnt >= 2) {
      synergies.push({
        id: `season-${season}`,
        label: `Meta Sync S${season}`,
        detail: `${cnt} pemain dari MPL ID Season ${season}`,
        bonus: cnt >= 3 ? 2.4 : 1.4,
        type: 'era',
      });
    }
  }

  // 3. Era harmony
  const eraCounts = new Map<string, number>();
  for (const s of slots) {
    const era = SEASONS.find((m) => m.season === s.player.season)?.era ?? 'modern';
    eraCounts.set(era, (eraCounts.get(era) ?? 0) + 1);
  }
  for (const [era, cnt] of eraCounts.entries()) {
    if (cnt >= 4) {
      const eraName =
        era === 'classic'
          ? 'Classic Era (S1–S6)'
          : era === 'golden'
            ? 'Golden Era (S7–S12)'
            : 'Modern Era (S13–S18)';
      synergies.push({
        id: `era-${era}`,
        label: 'Harmoni Era',
        detail: `${cnt} pemain dari ${eraName}`,
        bonus: 1.1,
        type: 'era',
      });
    }
  }

  // 4. Championship pedigree
  const champCount = slots.filter((s) => s.player.badges?.includes('CHAMP')).length;
  if (champCount === 5) {
    synergies.push({
      id: 'champ-5',
      label: 'Full Champion Squad',
      detail: 'Seluruh 5 pemain berstatus Juara MPL ID',
      bonus: 2.8,
      type: 'champ',
    });
  } else if (champCount >= 3) {
    synergies.push({
      id: 'champ-3',
      label: 'Mental Juara',
      detail: `${champCount} pemain Juara MPL ID`,
      bonus: 1.5,
      type: 'champ',
    });
  }

  // 5. MVP Core
  const mvpCount = slots.filter(
    (s) => s.player.badges?.includes('FMVP') || s.player.badges?.includes('RMVP'),
  ).length;
  if (mvpCount >= 2) {
    synergies.push({
      id: 'mvp-core',
      label: 'MVP Firepower',
      detail: `${mvpCount} peraih gelar Regular/Finals MVP`,
      bonus: mvpCount >= 3 ? 2.1 : 1.3,
      type: 'mvp',
    });
  }

  // 6. Perfect role discipline
  if (slots.length === 5 && slots.every((s) => s.fitType === 'PRIMARY')) {
    synergies.push({
      id: 'perfect-roles',
      label: 'Disiplin Role 100%',
      detail: 'Semua pemain di posisi utama masing-masing',
      bonus: 2.0,
      type: 'discipline',
    });
  }

  // 7. Special MPL ID Rivalries
  if (orgCounts.has('RRQ') && orgCounts.has('EVOS')) {
    synergies.push({
      id: 'rivalry-elclasico',
      label: 'El Clasico Hybrid',
      detail: 'Kolaborasi rival abadi RRQ x EVOS',
      bonus: 0.8,
      type: 'rivalry',
    });
  } else if (orgCounts.has('ONIC') && orgCounts.has('BTR')) {
    synergies.push({
      id: 'rivalry-royalrobot',
      label: 'Raja Langit x Robot Merah',
      detail: 'Kombinasi dua juara era modern ONIC x BTR',
      bonus: 0.8,
      type: 'rivalry',
    });
  }

  const synergyTotal = Number(
    Math.min(11.5, synergies.reduce((s, item) => s + item.bonus, 0)).toFixed(1),
  );
  const finalRating = Number(Math.min(104, baseOvr + synergyTotal).toFixed(1));

  // Average opponent strength is ~90.4
  const projectedWinRate = Math.round(
    (1 / (1 + Math.exp(-(finalRating - 90.4) * 0.34))) * 100,
  );

  // Breakdown metrics
  const jgl = lineup.JGL?.effectiveOvr ?? baseOvr;
  const roam = lineup.ROAM?.effectiveOvr ?? baseOvr;
  const mid = lineup.MID?.effectiveOvr ?? baseOvr;
  const exp = lineup.EXP?.effectiveOvr ?? baseOvr;
  const gold = lineup.GOLD?.effectiveOvr ?? baseOvr;

  const early = Math.min(99, Math.round(jgl * 0.45 + roam * 0.35 + mid * 0.2 + synergyTotal * 0.3));
  const midGame = Math.min(99, Math.round(mid * 0.35 + exp * 0.35 + roam * 0.3 + synergyTotal * 0.35));
  const late = Math.min(99, Math.round(gold * 0.5 + mid * 0.25 + exp * 0.25 + synergyTotal * 0.35));
  const clutch = Math.min(
    99,
    Math.round(baseOvr * 0.72 + champCount * 2.2 + mvpCount * 1.8 + synergyTotal * 0.5),
  );

  return {
    baseOvr: Number(baseOvr.toFixed(1)),
    synergyTotal,
    finalRating,
    projectedWinRate,
    synergies,
    powerBreakdown: { early, mid: midGame, late, clutch },
  };
}

interface OpponentTeam {
  id: string;
  orgId: OrgId;
  teamName: string;
  short: string;
  season: number;
  rating: number;
  starPlayer: string;
  roster: OpponentRosterPlayer[];
}

function buildRegularSeasonOpponents(
  replacedOrgId: OrgId,
  seedStr: string,
  difficulty: DifficultyId = 'normal',
): OpponentTeam[] {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const rng = createRng(`${seedStr}-opponents-s${CURRENT_MPL_SEASON}`);
  const currentTeams = getCurrentMplTeams().filter(
    (t) => t.orgId !== replacedOrgId,
  );

  // Shuffle schedule order deterministically
  const shuffled = [...currentTeams];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.map((club) => {
    const calibratedRating = Number(
      Math.max(
        82.5,
        Math.min(
          97.5,
          club.baseRating - 1.2 + cfg.opponentOffset + (rng() - 0.5) * 1.4,
        ),
      ).toFixed(1),
    );
    return {
      id: `s${CURRENT_MPL_SEASON}-${club.orgId.toLowerCase()}-opp`,
      orgId: club.orgId,
      teamName: club.teamName,
      short: club.short,
      season: club.season,
      rating: calibratedRating,
      starPlayer: club.starPlayer,
      roster: club.roster,
    };
  });
}

function rollRoleForms(rng: () => number): Record<Role, PlayerForm> {
  const forms = {} as Record<Role, PlayerForm>;
  for (const role of ROLES) {
    const r = rng();
    forms[role] = r > 0.68 ? 'UP' : r < 0.24 ? 'DOWN' : 'STEADY';
  }
  return forms;
}

function buildGameSummary(params: {
  gameNumber: number;
  won: boolean;
  userTeamName: string;
  opp: OpponentTeam;
  slots: DraftedSlot[];
  rng: () => number;
}): MatchGameSummary {
  const { gameNumber, won, userTeamName, opp, slots, rng } = params;
  const pickUser = (role?: Role) =>
    (role ? slots.find((s) => s.slotRole === role) : undefined) ??
    slots[Math.floor(rng() * slots.length)];
  const pickOpp = (role?: Role) =>
    (role ? opp.roster.find((p) => p.role === role) : undefined) ??
    opp.roster[Math.floor(rng() * opp.roster.length)];

  const uExp = pickUser('EXP');
  const uJgl = pickUser('JGL');
  const uMid = pickUser('MID');
  const uGold = pickUser('GOLD');
  const uRoam = pickUser('ROAM');
  const oExp = pickOpp('EXP');
  const oJgl = pickOpp('JGL');
  const oMid = pickOpp('MID');
  const oGold = pickOpp('GOLD');

  const durationMin = 12 + Math.floor(rng() * 9);
  const durationSec = String(Math.floor(rng() * 60)).padStart(2, '0');
  const duration = `${durationMin}:${durationSec}`;

  const winKills = 11 + Math.floor(rng() * 11);
  const loseKills = 4 + Math.floor(rng() * 8);
  const userKills = won ? winKills : loseKills;
  const oppKills = won ? loseKills : winKills;
  const userLords = won ? 1 + (durationMin >= 17 ? 1 : 0) : rng() < 0.28 ? 1 : 0;
  const oppLords = won ? (rng() < 0.28 ? 1 : 0) : 1 + (durationMin >= 17 ? 1 : 0);

  // Distribute realistic per-role K/D/A across the 5 drafted players
  const killWeights: Record<Role, number> = {
    EXP: 0.16,
    JGL: 0.30,
    MID: 0.21,
    GOLD: 0.28,
    ROAM: 0.05,
  };
  const deathWeights: Record<Role, number> = {
    EXP: 0.23,
    JGL: 0.18,
    MID: 0.18,
    GOLD: 0.16,
    ROAM: 0.25,
  };

  const playerStats = {} as Record<Role, PlayerGameKda>;
  let remK = userKills;
  let remD = oppKills;
  ROLES.forEach((role, idx) => {
    const slot = pickUser(role);
    const ovrFactor = Math.max(0.75, Math.min(1.25, slot.effectiveOvr / 88));
    const isLast = idx === ROLES.length - 1;
    const k = isLast
      ? Math.max(0, remK)
      : Math.min(remK, Math.max(0, Math.round(userKills * killWeights[role] * ovrFactor + (rng() - 0.5) * 2)));
    remK -= k;
    const d = isLast
      ? Math.max(0, remD)
      : Math.min(remD, Math.max(0, Math.round(oppKills * deathWeights[role] / ovrFactor + (rng() - 0.5) * 1.6)));
    remD -= d;
    const baseAssistRate = role === 'ROAM' ? 0.72 : role === 'MID' ? 0.58 : 0.42;
    const a = Math.max(
      0,
      Math.min(
        Math.max(0, userKills - k),
        Math.round(userKills * baseAssistRate + (rng() - 0.4) * 3),
      ),
    );
    playerStats[role] = { kills: k, deaths: d, assists: a };
  });

  // Pick Game MVP from highest KDA impact on winning side
  let bestUserRole: Role = 'JGL';
  let bestScore = -1;
  for (const role of ROLES) {
    const st = playerStats[role];
    const sc = st.kills * 2 + st.assists * 0.9 - st.deaths * 1.1;
    if (sc > bestScore) {
      bestScore = sc;
      bestUserRole = role;
    }
  }
  const mvpIgn = won ? pickUser(bestUserRole).player.ign : opp.starPlayer;

  const fbUser = rng() < (won ? 0.64 : 0.36);
  const t1User = rng() < (won ? 0.65 : 0.35);
  const t2User = rng() < (won ? 0.62 : 0.38);
  const tfUser = rng() < (won ? 0.74 : 0.28);

  const fbKiller = fbUser
    ? [uJgl, uGold, uMid][Math.floor(rng() * 3)].player.ign
    : [oJgl, oGold, oMid][Math.floor(rng() * 3)].ign;
  const tfCarry = tfUser
    ? [uGold, uJgl, uMid, uExp][Math.floor(rng() * 4)].player.ign
    : [oGold, oJgl, oMid, oExp][Math.floor(rng() * 4)].ign;
  const isTriple = rng() < 0.55;

  const events: MatchPlayByPlayEvent[] = [
    {
      gameNumber,
      minute: `01:${String(5 + Math.floor(rng() * 45)).padStart(2, '0')}`,
      tag: 'FIRST BLOOD',
      side: fbUser ? 'USER' : 'OPP',
      actorTeam: fbUser ? userTeamName : opp.teamName,
      text: `First blood oleh ${fbKiller}`,
    },
    {
      gameNumber,
      minute: `02:${String(20 + Math.floor(rng() * 35)).padStart(2, '0')}`,
      tag: 'TURTLE',
      side: t1User ? 'USER' : 'OPP',
      actorTeam: t1User ? userTeamName : opp.teamName,
      text: 'Turtle pertama diamankan',
      highlight: true,
    },
    {
      gameNumber,
      minute: `05:${String(10 + Math.floor(rng() * 45)).padStart(2, '0')}`,
      tag: 'TURTLE',
      side: t2User ? 'USER' : 'OPP',
      actorTeam: t2User ? userTeamName : opp.teamName,
      text: `Turtle diamankan ${t2User ? uJgl.player.ign : oJgl.ign}`,
    },
    {
      gameNumber,
      minute: `08:${String(15 + Math.floor(rng() * 42)).padStart(2, '0')}`,
      tag: 'TEAMFIGHT',
      side: tfUser ? 'USER' : 'OPP',
      actorTeam: tfUser ? userTeamName : opp.teamName,
      text: isTriple
        ? `Triple kill dari ${tfCarry}`
        : `Menang teamfight, ${tfCarry} paling banyak kill`,
      highlight: isTriple,
    },
    {
      gameNumber,
      minute: `${Math.max(10, durationMin - 2)}:${String(10 + Math.floor(rng() * 45)).padStart(2, '0')}`,
      tag: 'LORD',
      side: won ? 'USER' : 'OPP',
      actorTeam: won ? userTeamName : opp.teamName,
      text: won
        ? `Lord diamankan, ${uRoam.player.ign} buka jalan ke base`
        : `Lord diamankan, ${opp.starPlayer} pimpin push mid`,
      highlight: true,
    },
    {
      gameNumber,
      minute: duration,
      tag: 'VICTORY',
      side: won ? 'USER' : 'OPP',
      actorTeam: won ? userTeamName : opp.teamName,
      text: won
        ? `Base dihancurkan — ${userTeamName} menang Game ${gameNumber} (${userKills}-${oppKills})`
        : `Base dihancurkan — ${opp.teamName} menang Game ${gameNumber} (${oppKills}-${userKills})`,
      highlight: true,
    },
  ];

  return {
    gameNumber,
    won,
    duration,
    userKills,
    oppKills,
    userLords,
    oppLords,
    mvpIgn,
    playerStats,
    events,
  };
}

const WIN_MOMENTS = [
  (p: DraftedSlot, opp: string) =>
    `${p.player.ign} (${p.player.signatureHero}) amankan Lord menit 17, wipeout bersih atas ${opp}!`,
  (p: DraftedSlot, opp: string) =>
    `Rotasi agresif ${p.player.ign} bikin ${opp} kehabisan nafas sejak early game.`,
  (p: DraftedSlot, opp: string) =>
    `Outplay mekanik gila dari ${p.player.ign} di pit Lord, base ${opp} rata tanpa perlawanan!`,
  (p: DraftedSlot, opp: string) =>
    `Macro disiplin & zoning ${p.player.ign} sukses mengunci kemenangan atas ${opp}.`,
  (p: DraftedSlot, opp: string) =>
    `Clutch teamfight late game! ${p.player.ign} cetak Triple Kill penentu lawan ${opp}.`,
];

const LOSS_MOMENTS = [
  (star: string, opp: string) =>
    `Upset! ${star} dari ${opp} sukses mencuri Lord penentu di menit 21.`,
  (star: string, opp: string) =>
    `${opp} tampil disiplin; ${star} membongkar backline di teamfight terakhir.`,
  (star: string, opp: string) =>
    `Split-push rapi dari ${opp} membuat base jebol meski sempat unggul kill.`,
  (star: string, opp: string) =>
    `Draft tempo cepat ${opp} lewat ${star} memutus momentum di game penentuan.`,
];

const HARDCORE_WEEK_EVENTS = [
  {
    matchNumber: 4,
    label: 'Patch Baru: Meta Assassin & Retri Cepat',
    apply: (lineup: Record<Role, DraftedSlot>) => {
      const bonus = lineup.JGL.effectiveOvr >= 92 ? 1.1 : -0.7;
      return {
        ratingDelta: bonus,
        hypeDelta: bonus > 0 ? 4 : -3,
        text:
          bonus > 0
            ? `Patch Baru cocok dengan ${lineup.JGL.player.ign}! Tempo Jungler naik (+1.1 Rating, +4% Hype).`
            : `Patch Baru menyulitkan adaptasi Jungler (${lineup.JGL.player.ign}) (-0.7 Rating, -3% Hype).`,
      };
    },
  },
  {
    matchNumber: 8,
    label: 'Drama Netizen & Bocoran Scrim',
    apply: (_lineup: Record<Role, DraftedSlot>, hype: number) => {
      const calm = hype >= 72;
      return {
        ratingDelta: calm ? 0.4 : -1.0,
        hypeDelta: calm ? 2 : -7,
        text: calm
          ? 'Hasil scrim bocor di sosmed, tapi mental tim tetap tenang (+0.4 Rating).'
          : 'Komentar netizen & drama scrim bikin suasana GH memanas (-1.0 Rating, -7% Hype).',
      };
    },
  },
  {
    matchNumber: 12,
    label: 'Evaluasi Tengah Musim & Bootcamp',
    apply: (_lineup: Record<Role, DraftedSlot>, _hype: number, bootcampBonus: number) => {
      const ok = bootcampBonus >= 0.4;
      return {
        ratingDelta: ok ? 1.0 : -0.5,
        hypeDelta: ok ? 5 : -2,
        text: ok
          ? 'Sisa budget dipakai buat analis & bootcamp intensif (+1.0 Rating, +5% Hype).'
          : 'Budget mepet! Fasilitas bootcamp terbatas di pekan krusial (-0.5 Rating).',
      };
    },
  },
  {
    matchNumber: 15,
    label: 'Pekan Penentuan Arena Sold Out',
    apply: (_lineup: Record<Role, DraftedSlot>, hype: number) => {
      const clutch = hype >= 65;
      return {
        ratingDelta: clutch ? 0.9 : -1.3,
        hypeDelta: clutch ? 3 : -5,
        text: clutch
          ? 'Chant fans memekakkan MPL Arena! Semangat pemain membara (+0.9 Rating).'
          : 'Spanduk kritik fans di arena menekan mental skuad (-1.3 Rating, -5% Hype).',
      };
    },
  },
];

export function generateCoachRolls(era: EraId, seedStr: string): CoachCard[] {
  const pool = [...getCoachesByEra(era)];
  const rng = createRng(`${seedStr}-coach-wheel`);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

export function simulateRegularSeason(
  lineup: Record<Role, DraftedSlot>,
  teamName: string,
  teamTag: string,
  _era: EraId,
  seedStr: string,
  difficulty: DifficultyId = 'normal',
  budgetSpent = 0,
  options?: { replacedOrgId?: OrgId; userOrgId?: OrgId; coach?: CoachCard },
): SeasonSimResult {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const evaluation = evaluateTeam(lineup);
  const coach = options?.coach;
  const coachImpact = coach ? evaluateCoachImpact(coach, lineup) : undefined;
  const coachBonus = coachImpact ? coachImpact.totalBonus : 0;
  const resolvedReplacedOrg: OrgId =
    options?.replacedOrgId && CURRENT_MPL_ORGS.includes(options.replacedOrgId)
      ? options.replacedOrgId
      : rollRandomCurrentOrg(seedStr);
  const replacedClub =
    getCurrentMplTeams().find((t) => t.orgId === resolvedReplacedOrg) ??
    getCurrentMplTeams()[0];
  const userOrgId = options?.userOrgId;

  const opponents = buildRegularSeasonOpponents(
    resolvedReplacedOrg,
    seedStr,
    difficulty,
  );
  const rng = createRng(
    `${seedStr}-sim-${difficulty}-${evaluation.finalRating}-${coach?.id ?? 'nocoach'}`,
  );

  // Build double round robin schedule (16 matches across 8 weeks, 2 matches/week)
  const leg1 = [...opponents];
  const leg2 = [...opponents].reverse();
  const schedule = [...leg1, ...leg2];

  const slots = ROLES.map((r) => lineup[r]);
  const mvpCounter = new Map<string, { slot: DraftedSlot; count: number }>();

  // Hardcore manager setup
  const budgetLimit = cfg.budgetLimit ?? 0;
  const computedSpent =
    budgetSpent > 0
      ? budgetSpent
      : slots.reduce((s, slot) => s + calculatePlayerSalary(slot.player), 0);
  const budgetRemaining = Math.max(0, budgetLimit - computedSpent);
  const bootcampBonus =
    difficulty === 'hardcore'
      ? Number(Math.min(1.2, Math.floor(budgetRemaining / 20) * 0.15).toFixed(2))
      : 0;

  const champLegendCount = slots.filter(
    (s) =>
      s.player.badges?.includes('CHAMP') ||
      s.player.badges?.includes('LEGEND') ||
      s.player.badges?.includes('M-SERIES'),
  ).length;

  const initialFanHype =
    difficulty === 'hardcore'
      ? Math.min(82, Math.max(54, 60 + champLegendCount * 4 + Math.round(evaluation.synergyTotal * 1.2)))
      : 70;
  let fanHype = initialFanHype;
  let peakFanHype = fanHype;
  let lowestFanHype = fanHype;

  // Identify top-rated opponent for Big Match mandate
  const topOpponent = [...opponents].sort((a, b) => b.rating - a.rating)[0];
  let beatTopOpponent = false;

  const matches: MatchSimulation[] = [];
  let userWins = 0;
  let userLosses = 0;
  let userGameWins = 0;
  let userGameLosses = 0;
  let winStreak = 0;
  let lossStreak = 0;

  const displayTeamName = teamName || replacedClub.teamName;
  const displayTeamTag = (teamTag || replacedClub.short).toUpperCase().slice(0, 4);

  // Standings tracker (current MPL ID S18 league — 9 teams)
  const tableMap = new Map<string, StandingsRow>();
  tableMap.set('USER', {
    id: 'USER',
    name: displayTeamName,
    short: displayTeamTag,
    orgId: userOrgId,
    isUser: true,
    wins: 0,
    losses: 0,
    gameWins: 0,
    gameLosses: 0,
    netGameWin: 0,
    rating: evaluation.finalRating,
  });

  for (const opp of opponents) {
    tableMap.set(opp.id, {
      id: opp.id,
      name: opp.teamName,
      short: opp.short,
      orgId: opp.orgId,
      isUser: false,
      wins: 0,
      losses: 0,
      gameWins: 0,
      gameLosses: 0,
      netGameWin: 0,
      rating: opp.rating,
    });
  }

  // Simulate user's 16 Bo3 matches
  schedule.forEach((opp, idx) => {
    const matchNumber = idx + 1;
    const week = Math.floor(idx / 2) + 1;
    const matchInWeek = (idx % 2) + 1;

    let dynamicMod = bootcampBonus;
    let weekEventText: string | undefined;

    if (difficulty === 'normal') {
      if (winStreak >= 3) dynamicMod += 0.8;
      if (lossStreak >= 2) dynamicMod -= 1.0;
      if (matchNumber >= 14 && userLosses === 0) {
        dynamicMod -= 1.1;
      }
    } else if (difficulty === 'hardcore') {
      if (fanHype >= 80) dynamicMod += 1.2;
      else if (fanHype <= 35) dynamicMod -= 1.8;
      else if (fanHype <= 48) dynamicMod -= 0.7;

      if (lossStreak >= 2) dynamicMod -= 1.1;
      if (matchNumber >= 12 && userLosses === 0) {
        dynamicMod -= 1.6;
      }

      const ev = HARDCORE_WEEK_EVENTS.find((e) => e.matchNumber === matchNumber);
      if (ev) {
        const res = ev.apply(lineup, fanHype, bootcampBonus);
        dynamicMod += res.ratingDelta;
        fanHype = Math.max(0, Math.min(100, fanHype + res.hypeDelta));
        weekEventText = res.text;
      }
    }

    const effectiveTeamRating = evaluation.finalRating + coachBonus + dynamicMod;
    const diff = effectiveTeamRating - opp.rating;
    const gameWinProb = 1 / (1 + Math.exp(-diff * 0.25));
    const seriesWinProb = gameWinProb * gameWinProb * (3 - 2 * gameWinProb);

    let uGames = 0;
    let oGames = 0;
    const games: MatchGameSummary[] = [];
    let gIdx = 1;
    while (uGames < 2 && oGames < 2) {
      const gameWon = rng() < gameWinProb;
      if (gameWon) {
        uGames += 1;
      } else {
        oGames += 1;
      }
      games.push(
        buildGameSummary({
          gameNumber: gIdx,
          won: gameWon,
          userTeamName: displayTeamName,
          opp,
          slots,
          rng,
        }),
      );
      gIdx += 1;
    }

    const won = uGames > oGames;
    if (won) {
      userWins += 1;
      winStreak += 1;
      lossStreak = 0;
      if (opp.id === topOpponent.id) beatTopOpponent = true;
    } else {
      userLosses += 1;
      lossStreak += 1;
      winStreak = 0;
    }
    userGameWins += uGames;
    userGameLosses += oGames;

    let fanHypeDelta: number | undefined;
    let fanHypeAfter: number | undefined;
    if (difficulty === 'hardcore') {
      const isBigMatch = opp.id === topOpponent.id;
      const delta = won
        ? (oGames === 0 ? 7 : 4) + (isBigMatch ? 4 : 0)
        : (uGames === 0 ? -14 : -9) - (opp.rating < 89 ? 3 : 0);
      fanHype = Math.max(0, Math.min(100, fanHype + delta));
      peakFanHype = Math.max(peakFanHype, fanHype);
      lowestFanHype = Math.min(lowestFanHype, fanHype);
      fanHypeDelta = delta;
      fanHypeAfter = fanHype;
    }

    const uRow = tableMap.get('USER')!;
    uRow.wins += won ? 1 : 0;
    uRow.losses += won ? 0 : 1;
    uRow.gameWins += uGames;
    uRow.gameLosses += oGames;
    uRow.netGameWin = uRow.gameWins - uRow.gameLosses;

    const oRow = tableMap.get(opp.id)!;
    oRow.wins += won ? 0 : 1;
    oRow.losses += won ? 1 : 0;
    oRow.gameWins += oGames;
    oRow.gameLosses += uGames;
    oRow.netGameWin = oRow.gameWins - oRow.gameLosses;

    // Weighted MVP selection among user's 5 players
    const weights = slots.map((s) => Math.max(1, s.effectiveOvr - 75));
    const totalW = weights.reduce((a, b) => a + b, 0);
    let pickRoll = rng() * totalW;
    let mvpSlot = slots[0];
    for (let i = 0; i < slots.length; i++) {
      pickRoll -= weights[i];
      if (pickRoll <= 0) {
        mvpSlot = slots[i];
        break;
      }
    }

    if (won) {
      const prev = mvpCounter.get(mvpSlot.player.id);
      mvpCounter.set(mvpSlot.player.id, {
        slot: mvpSlot,
        count: (prev?.count ?? 0) + 1,
      });
    }

    const moment = won
      ? WIN_MOMENTS[Math.floor(rng() * WIN_MOMENTS.length)](
          mvpSlot,
          opp.teamName,
        )
      : LOSS_MOMENTS[Math.floor(rng() * LOSS_MOMENTS.length)](
          opp.starPlayer,
          opp.teamName,
        );

    matches.push({
      matchNumber,
      week,
      matchInWeek,
      opponent: {
        id: opp.id,
        orgId: opp.orgId,
        teamName: opp.teamName,
        short: opp.short,
        season: opp.season,
        rating: opp.rating,
        starPlayer: opp.starPlayer,
        roster: opp.roster,
      },
      userGames: uGames,
      oppGames: oGames,
      won,
      mvpIgn: won ? mvpSlot.player.ign : opp.starPlayer,
      mvpRole: mvpSlot.slotRole,
      keyMoment: moment,
      winProb: Math.round(seriesWinProb * 100),
      games,
      userForm: rollRoleForms(rng),
      oppForm: rollRoleForms(rng),
      fanHypeAfter,
      fanHypeDelta,
      weekEvent: weekEventText,
    });
  });

  // Simulate AI vs AI double round robin using balanced circle-method rounds
  // (8 teams -> 7 balanced rounds of 4 matches per leg -> evenly spread across 4 weeks per leg)
  const otherMatchesByWeek: Record<number, AiWeekMatch[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: [],
    8: [],
  };

  const simAiPair = (a: OpponentTeam, b: OpponentTeam, leg: number, week: number): AiWeekMatch => {
    const diff = a.rating - b.rating;
    const pA = 1 / (1 + Math.exp(-diff * 0.25));
    let aG = 0;
    let bG = 0;
    while (aG < 2 && bG < 2) {
      if (rng() < pA) aG += 1;
      else bG += 1;
    }
    const rowA = tableMap.get(a.id)!;
    const rowB = tableMap.get(b.id)!;
    rowA.wins += aG > bG ? 1 : 0;
    rowA.losses += aG > bG ? 0 : 1;
    rowA.gameWins += aG;
    rowA.gameLosses += bG;
    rowA.netGameWin = rowA.gameWins - rowA.gameLosses;

    rowB.wins += bG > aG ? 1 : 0;
    rowB.losses += bG > aG ? 0 : 1;
    rowB.gameWins += bG;
    rowB.gameLosses += aG;
    rowB.netGameWin = rowB.gameWins - rowB.gameLosses;

    return {
      id: `ai-${leg}-${a.orgId}-${b.orgId}`,
      week,
      homeId: a.id,
      homeName: a.teamName,
      homeShort: a.short,
      homeOrgId: a.orgId,
      awayId: b.id,
      awayName: b.teamName,
      awayShort: b.short,
      awayOrgId: b.orgId,
      homeGames: aG,
      awayGames: bG,
    };
  };

  // Circle method: 7 rounds x 4 disjoint matches = 28 matches per leg
  const fixed = opponents[0];
  const rotating = opponents.slice(1);
  const leg1Ordered: [OpponentTeam, OpponentTeam][] = [];
  for (let r = 0; r < rotating.length; r++) {
    const circle = [fixed, ...rotating];
    for (let k = 0; k < circle.length / 2; k++) {
      leg1Ordered.push([circle[k], circle[circle.length - 1 - k]]);
    }
    rotating.unshift(rotating.pop()!);
  }

  leg1Ordered.forEach(([a, b], idx) => {
    const wk = Math.min(4, Math.floor(idx / 7) + 1);
    otherMatchesByWeek[wk].push(simAiPair(a, b, 1, wk));
  });
  [...leg1Ordered].reverse().forEach(([a, b], idx) => {
    const wk = Math.min(8, Math.floor(idx / 7) + 5);
    otherMatchesByWeek[wk].push(simAiPair(b, a, 2, wk));
  });

  const standings = Array.from(tableMap.values()).sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.netGameWin !== a.netGameWin) return b.netGameWin - a.netGameWin;
    return b.gameWins - a.gameWins;
  });

  const userRank = standings.findIndex((s) => s.isUser) + 1;

  // Season MVP
  const sortedMvp = Array.from(mvpCounter.values()).sort((a, b) => b.count - a.count);
  const topSlot =
    sortedMvp[0]?.slot ?? [...slots].sort((a, b) => b.effectiveOvr - a.effectiveOvr)[0];
  const topCount = sortedMvp[0]?.count ?? 0;

  let verdict: SeasonSimResult['verdict'];
  if (userWins === 16) {
    verdict = {
      tier: 'IMMORTAL',
      title: '16-0 IMMORTAL UNDEFEATED',
      subtitle: 'Rekor sempurna sepanjang Regular Season MPL ID! Layak masuk Hall of Fame.',
    };
  } else if (userWins >= 14) {
    verdict = {
      tier: 'UPPER_BRACKET',
      title: 'RAJA REGULAR SEASON',
      subtitle: 'Dominasi mutlak & kunci tiket Upper Bracket Playoffs MPL ID.',
    };
  } else if (userRank <= 6) {
    verdict = {
      tier: 'PLAYOFFS',
      title: 'LOLOS PLAYOFFS MPL ID',
      subtitle: `Finish peringkat #${userRank} Regular Season, siap bertarung di panggung Playoff.`,
    };
  } else if (userWins >= 7) {
    verdict = {
      tier: 'BUBBLE',
      title: 'NYARIS PLAYOFFS',
      subtitle: 'Performa naik-turun di pekan krusial, kurang sedikit sinergi buat tembus Top 6.',
    };
  } else {
    verdict = {
      tier: 'ELIMINATED',
      title: 'GUGUR DI REGULAR SEASON',
      subtitle: 'Skuad ini belum klik di panggung MPL ID. Coba racik ulang komposisi & sinergi!',
    };
  }

  let hardcoreReport: HardcoreSimReport | undefined;
  if (difficulty === 'hardcore') {
    const rawMandates = generateFanMandates(seedStr);
    const evaluatedMandates: FanMandate[] = rawMandates.map((m) => {
      if (m.id === 'wins-12') {
        return { ...m, met: userWins >= 12 || userRank <= 2 };
      }
      if (m.id === 'discipline') {
        return { ...m, met: slots.every((s) => s.fitType === 'PRIMARY') };
      }
      if (m.id === 'synergy') {
        return { ...m, met: evaluation.synergyTotal >= 3.5 };
      }
      if (m.id === 'champions') {
        return { ...m, met: champLegendCount >= 2 };
      }
      if (m.id === 'big-match') {
        return { ...m, met: beatTopOpponent };
      }
      return { ...m, met: false };
    });

    const metCount = evaluatedMandates.filter((m) => m.met).length;
    let managerStatus: HardcoreSimReport['managerStatus'] = 'SAFE';
    let managerStatusLabel = 'KONTRAK AMAN';
    let managerComment = 'Manajemen puas dengan stabilitas tim dan efisiensi budget musim ini.';

    if (userWins >= 14 || (metCount === 3 && fanHype >= 75)) {
      managerStatus = 'EXTENDED_LEGEND';
      managerStatusLabel = 'DIPERPANJANG · COACH LEGENDA';
      managerComment =
        'Fans memuja racikanmu! Manajemen langsung tawarkan kontrak multi-tahun & kenaikan budget.';
    } else if (fanHype < 25 || (userRank > 6 && metCount <= 1)) {
      managerStatus = 'FIRED';
      managerStatusLabel = 'DIPECAT · #COACHOUT';
      managerComment =
        'Tagar #CoachOut trending di sosmed! Manajemen resmi memutus kontrak usai musim mengecewakan.';
    } else if (fanHype < 50 || metCount < 2) {
      managerStatus = 'HOT_SEAT';
      managerStatusLabel = 'KURSI PANAS · EVALUASI KETAT';
      managerComment =
        'Fans mulai ragu. Manajemen memberi ultimatum keras agar performa membaik di musim depan.';
    }

    hardcoreReport = {
      budgetLimit,
      budgetSpent: computedSpent,
      budgetRemaining,
      bootcampBonus,
      initialFanHype,
      finalFanHype: fanHype,
      peakFanHype,
      lowestFanHype,
      mandates: evaluatedMandates,
      mandatesMetCount: metCount,
      managerStatus,
      managerStatusLabel,
      managerComment,
    };
  }

  return {
    difficulty,
    leagueSeason: CURRENT_MPL_SEASON,
    replacedOrgId: resolvedReplacedOrg,
    replacedTeamName: replacedClub.teamName,
    userOrgId,
    coach,
    coachImpact,
    matches,
    otherMatchesByWeek,
    wins: userWins,
    losses: userLosses,
    gameWins: userGameWins,
    gameLosses: userGameLosses,
    netGameWin: userGameWins - userGameLosses,
    standings,
    userRank,
    verdict,
    seasonMvp: {
      ign: topSlot.player.ign,
      role: topSlot.slotRole,
      mvpCount: topCount,
      season: topSlot.player.season,
      teamName: topSlot.player.teamName,
    },
    hardcoreReport,
  };
}

export function buildShareText(
  teamName: string,
  lineup: Record<Role, DraftedSlot>,
  evaluation: TeamEvaluation,
  result: SeasonSimResult,
  mode: 'solo' | 'daily' | 'room',
  dateKey?: string,
): string {
  const grid = result.matches.map((m) => (m.won ? '🟩' : '🟥')).join('');
  const row1 = grid.slice(0, 16); // 8 emojis = 16 UTF-16 units
  const row2 = grid.slice(16);
  const diffLabel = DIFFICULTY_CONFIGS[result.difficulty]?.label ?? 'Sedang (Pro)';
  const modeLabel =
    mode === 'daily'
      ? `Daily Challenge (${dateKey ?? getTodayDateKey()})`
      : mode === 'room'
        ? 'Room Mabar'
        : `Solo ${diffLabel}`;

  const rosterLines = ROLES.map((role) => {
    const s = lineup[role];
    return `${role.padEnd(4, ' ')} | ${s.player.ign} (${ORGS[s.player.orgId].short} S${s.player.season}) [${s.effectiveOvr}]`;
  }).join('\n');

  const sign = result.netGameWin >= 0 ? '+' : '';
  const extraHardcore = result.hardcoreReport
    ? [
        `Budget: ${formatBudget(result.hardcoreReport.budgetSpent)}/${formatBudget(result.hardcoreReport.budgetLimit)} · Fan Hype: ${result.hardcoreReport.finalFanHype}% · Mandat: ${result.hardcoreReport.mandatesMetCount}/3 (${result.hardcoreReport.managerStatusLabel})`,
      ]
    : [];

  return [
    `MPL ID 16-0 | ${modeLabel}`,
    `${teamName} | Rekor: ${result.wins}-${result.losses} (Rank #${result.userRank}, Diff ${sign}${result.netGameWin})`,
    `Rating: ${evaluation.finalRating} (OVR ${evaluation.baseOvr} + Sinergi ${evaluation.synergyTotal})`,
    ...extraHardcore,
    '',
    rosterLines,
    '',
    row1,
    row2,
    `${result.verdict.title}`,
  ].join('\n');
}

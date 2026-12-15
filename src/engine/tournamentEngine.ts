import {
  INTERNATIONAL_TEAMS,
  INTERNATIONAL_TOURNAMENTS,
  REGION_LABELS,
  type InternationalTeam,
  type InternationalTournamentId,
} from '../data/internationalData';
import { ORGS, TEAM_ROSTERS } from '../data/mplData';
import {
  calculateRoleFit,
  createRng,
  DIFFICULTY_CONFIGS,
  evaluateTeam,
} from './gameEngine';
import type {
  DifficultyId,
  DraftedSlot,
  OrgId,
  Role,
  StandingsRow,
} from '../types';
import { ROLES } from '../types';

export type TacticId = 'EARLY_SNOWBALL' | 'MACRO_CONTROL' | 'LATE_SCALING';

export interface CoachTacticMeta {
  id: TacticId;
  label: string;
  short: string;
  counters: TacticId;
  detail: string;
}

export const COACH_TACTICS: Record<TacticId, CoachTacticMeta> = {
  EARLY_SNOWBALL: {
    id: 'EARLY_SNOWBALL',
    label: 'Invade & Snowball',
    short: 'Early',
    counters: 'LATE_SCALING',
    detail: 'Tempo cepat Turtle/Invade. Efektif menekan draft Late Scaling.',
  },
  MACRO_CONTROL: {
    id: 'MACRO_CONTROL',
    label: 'Disiplin Macro Lord',
    short: 'Macro',
    counters: 'EARLY_SNOWBALL',
    detail: 'Kontrol wave & zoning Lord. Efektif meredam agresi Early Snowball.',
  },
  LATE_SCALING: {
    id: 'LATE_SCALING',
    label: 'Protect Gold & Late',
    short: 'Late',
    counters: 'MACRO_CONTROL',
    detail: 'Fokus scaling Marksman & teamfight menit 18+. Membongkar Macro Control.',
  },
};

export interface GameDetail {
  gameNumber: number;
  won: boolean;
  duration: string;
  userKills: number;
  oppKills: number;
  userLords: number;
  oppLords: number;
  goldDiffK: number;
  mvpIgn: string;
  mvpHero: string;
  tacticUsed: TacticId;
  note: string;
}

export interface SeriesResult {
  id: string;
  stageLabel: string;
  format: 'Bo3' | 'Bo5' | 'Bo7';
  opponentName: string;
  opponentShort: string;
  opponentOrgId?: OrgId;
  opponentLogo?: string;
  opponentRegion?: string;
  opponentPlaystyle: TacticId;
  opponentRating: number;
  opponentStar: string;
  userGames: number;
  oppGames: number;
  won: boolean;
  mvpIgn: string;
  keyMoment: string;
  gamesLog: ('W' | 'L')[];
  games: GameDetail[];
}

export interface MplPlayoffResult {
  series: SeriesResult[];
  placement: 'CHAMPION' | 'RUNNER_UP' | 'TOP_3' | 'TOP_4' | 'TOP_6';
  placementLabel: string;
  qualifiedInternational: boolean;
  mplRankValue: number; // 1, 2, 3, 4, 6
  prizeUnits: number;
  finalsMvp: string;
}

export type InternationalType = InternationalTournamentId;

export interface InternationalResult {
  type: InternationalType;
  title: string;
  shortName: string;
  venue: string;
  logo: string;
  series: SeriesResult[];
  placement:
    | 'CHAMPION'
    | 'RUNNER_UP'
    | 'SEMIFINALIST'
    | 'QUARTERFINALIST'
    | 'GROUP_EXIT';
  placementLabel: string;
  prizeUnits: number;
  mvpIgn: string;
}

function getTacticModifier(
  userTactic: TacticId,
  oppStyle: TacticId,
  powerBreakdown: { early: number; mid: number; late: number; clutch: number },
): number {
  let mod = 0;
  // Rock-paper-scissors macro match-up
  if (COACH_TACTICS[userTactic].counters === oppStyle) {
    mod += 1.4;
  } else if (COACH_TACTICS[oppStyle].counters === userTactic) {
    mod -= 1.1;
  }
  // Synergy with squad's own phase strength
  if (userTactic === 'EARLY_SNOWBALL' && powerBreakdown.early >= 92) mod += 0.6;
  if (userTactic === 'MACRO_CONTROL' && powerBreakdown.mid >= 92) mod += 0.6;
  if (userTactic === 'LATE_SCALING' && powerBreakdown.late >= 92) mod += 0.6;
  return mod;
}

function simulateSeries(params: {
  id: string;
  stageLabel: string;
  format: 'Bo3' | 'Bo5' | 'Bo7';
  userRating: number;
  powerBreakdown: { early: number; mid: number; late: number; clutch: number };
  slots: DraftedSlot[];
  opponentName: string;
  opponentShort: string;
  opponentOrgId?: OrgId;
  opponentLogo?: string;
  opponentRegion?: string;
  opponentPlaystyle: TacticId;
  opponentRating: number;
  opponentStar: string;
  tactic: TacticId;
  rng: () => number;
}): SeriesResult {
  const {
    id,
    stageLabel,
    format,
    userRating,
    powerBreakdown,
    slots,
    opponentName,
    opponentShort,
    opponentOrgId,
    opponentLogo,
    opponentRegion,
    opponentPlaystyle,
    opponentRating,
    opponentStar,
    tactic,
    rng,
  } = params;

  const targetWins = format === 'Bo7' ? 4 : format === 'Bo5' ? 3 : 2;
  const tacticMod = getTacticModifier(tactic, opponentPlaystyle, powerBreakdown);
  const diff = userRating + tacticMod - opponentRating;
  const baseProb = 1 / (1 + Math.exp(-diff * 0.24));

  let uGames = 0;
  let oGames = 0;
  const gamesLog: ('W' | 'L')[] = [];
  const games: GameDetail[] = [];
  const sortedSlots = [...slots].sort((a, b) => b.effectiveOvr - a.effectiveOvr);

  let gNum = 0;
  while (uGames < targetWins && oGames < targetWins) {
    gNum += 1;
    const swing = (rng() - 0.5) * 0.08;
    const p = Math.max(0.12, Math.min(0.88, baseProb + swing));
    const wonGame = rng() < p;

    if (wonGame) {
      uGames += 1;
      gamesLog.push('W');
    } else {
      oGames += 1;
      gamesLog.push('L');
    }

    const baseMin =
      tactic === 'EARLY_SNOWBALL' ? 12 : tactic === 'LATE_SCALING' ? 18 : 15;
    const mins = baseMin + Math.floor(rng() * 7);
    const secs = String(Math.floor(rng() * 60)).padStart(2, '0');
    const winKills = 13 + Math.floor(rng() * 11);
    const loseKills = Math.max(3, winKills - 4 - Math.floor(rng() * 8));
    const goldAbs = Number((3.4 + rng() * 8.2).toFixed(1));
    const pickMvp =
      sortedSlots[Math.floor(rng() * Math.min(3, sortedSlots.length))];

    const note = wonGame
      ? tactic === 'EARLY_SNOWBALL'
        ? `Snowball cepat ${mins}:${secs}, ${pickMvp.player.ign} (${pickMvp.player.signatureHero}) kuasai Turtle & Jungle lawan.`
        : tactic === 'LATE_SCALING'
          ? `Teamfight late game menit ${mins}, ${pickMvp.player.ign} (${pickMvp.player.signatureHero}) ratakan backline ${opponentShort}.`
          : `Macro Lord bersih dari ${pickMvp.player.ign} (${pickMvp.player.signatureHero}) mengunci base ${opponentShort}.`
      : `${opponentStar} dari ${opponentShort} mencuri momentum teamfight menit ${mins} dan menembus mid lane.`;

    games.push({
      gameNumber: gNum,
      won: wonGame,
      duration: `${mins}:${secs}`,
      userKills: wonGame ? winKills : loseKills,
      oppKills: wonGame ? loseKills : winKills,
      userLords: wonGame ? 1 + Math.floor(rng() * 2) : Math.floor(rng() * 2),
      oppLords: wonGame ? Math.floor(rng() * 2) : 1 + Math.floor(rng() * 2),
      goldDiffK: wonGame ? goldAbs : -goldAbs,
      mvpIgn: wonGame ? pickMvp.player.ign : opponentStar,
      mvpHero: wonGame ? pickMvp.player.signatureHero : 'Core Draft',
      tacticUsed: tactic,
      note,
    });
  }

  const won = uGames > oGames;
  const mvpSlot = sortedSlots[Math.floor(rng() * Math.min(3, sortedSlots.length))];
  const isReverseSweep =
    won &&
    targetWins >= 3 &&
    gamesLog.slice(0, targetWins - 1).every((g) => g === 'L');
  const isCleanSweep = won && oGames === 0;

  let keyMoment: string;
  if (isReverseSweep) {
    keyMoment = `Reverse sweep gila lawan ${opponentName}! ${mvpSlot.player.ign} (${mvpSlot.player.signatureHero}) membalikkan keadaan di game penentuan.`;
  } else if (isCleanSweep) {
    keyMoment = `Sapu bersih ${uGames}-0 tanpa balas! Macro dan teamfight ${mvpSlot.player.ign} membungkam ${opponentName}.`;
  } else if (won && oGames === targetWins - 1) {
    keyMoment = `Drama game terakhir ${uGames}-${oGames}! ${mvpSlot.player.ign} mengunci Lord late game untuk menumbangkan ${opponentName}.`;
  } else if (won) {
    keyMoment = `Kemenangan solid ${uGames}-${oGames}. ${mvpSlot.player.ign} mendominasi tempo melawan ${opponentName}.`;
  } else if (uGames === targetWins - 1) {
    keyMoment = `Kalah tipis ${uGames}-${oGames} di game penentuan. ${opponentStar} dari ${opponentName} mencuri momentum di Lord terakhir.`;
  } else {
    keyMoment = `${opponentName} tampil disiplin (${uGames}-${oGames}); ${opponentStar} mengontrol objektif sepanjang seri.`;
  }

  return {
    id,
    stageLabel,
    format,
    opponentName,
    opponentShort,
    opponentOrgId,
    opponentLogo,
    opponentRegion,
    opponentPlaystyle,
    opponentRating,
    opponentStar,
    userGames: uGames,
    oppGames: oGames,
    won,
    mvpIgn: won ? mvpSlot.player.ign : opponentStar,
    keyMoment,
    gamesLog,
    games,
  };
}

export function simulateMplPlayoffs(params: {
  lineup: Record<Role, DraftedSlot>;
  standings: StandingsRow[];
  userRank: number;
  seedStr: string;
  difficulty?: DifficultyId;
  ratingBonus?: number;
  tactic?: TacticId;
}): MplPlayoffResult {
  const {
    lineup,
    standings,
    userRank,
    seedStr,
    difficulty = 'normal',
    ratingBonus = 0,
    tactic = 'MACRO_CONTROL',
  } = params;

  const evaluation = evaluateTeam(lineup);
  const diffCfg = DIFFICULTY_CONFIGS[difficulty];
  const slots = ROLES.map((r) => lineup[r]);
  const userRating = evaluation.finalRating + ratingBonus;
  const rng = createRng(
    `${seedStr}-playoffs-${difficulty}-${tactic}-${userRating.toFixed(1)}`,
  );

  const styles: TacticId[] = ['EARLY_SNOWBALL', 'MACRO_CONTROL', 'LATE_SCALING'];
  const otherTopTeams = standings
    .filter((s) => !s.isUser)
    .slice(0, 6)
    .map((row, i) => {
      const rosterMatch =
        TEAM_ROSTERS.find((r) => r.season === 18 && r.orgId === row.orgId) ??
        TEAM_ROSTERS.find((r) => r.orgId === row.orgId);
      const star = rosterMatch
        ? [...rosterMatch.players].sort((a, b) => b.ovr - a.ovr)[0].ign
        : row.short;
      return {
        name: row.name,
        short: row.short,
        orgId: row.orgId,
        playstyle: styles[i % styles.length],
        rating: Number(
          (row.rating + 0.8 + Math.max(0, diffCfg.opponentOffset * 0.35)).toFixed(1),
        ),
        star,
      };
    });

  const pickOpp = (idx: number) =>
    otherTopTeams[Math.min(idx, otherTopTeams.length - 1)];

  const series: SeriesResult[] = [];
  let inUpperBracket = true;

  if (userRank >= 3) {
    const playInOpp = pickOpp(userRank === 3 ? 4 : userRank === 4 ? 3 : 2);
    const s1 = simulateSeries({
      id: 'po-playin',
      stageLabel: 'Play-Ins MPL ID',
      format: 'Bo5',
      userRating,
      powerBreakdown: evaluation.powerBreakdown,
      slots,
      opponentName: playInOpp.name,
      opponentShort: playInOpp.short,
      opponentOrgId: playInOpp.orgId,
      opponentPlaystyle: playInOpp.playstyle,
      opponentRating: playInOpp.rating,
      opponentStar: playInOpp.star,
      tactic,
      rng,
    });
    series.push(s1);
    if (!s1.won) {
      return {
        series,
        placement: 'TOP_6',
        placementLabel: 'Gugur di Play-Ins (Top 6)',
        qualifiedInternational: false,
        mplRankValue: 6,
        prizeUnits: 30,
        finalsMvp: s1.mvpIgn,
      };
    }
  }

  const ubSemiOpp = pickOpp(userRank === 1 ? 2 : 1);
  const ubSemi = simulateSeries({
    id: 'po-ub-semi',
    stageLabel: 'Upper Bracket Semifinals',
    format: 'Bo5',
    userRating,
    powerBreakdown: evaluation.powerBreakdown,
    slots,
    opponentName: ubSemiOpp.name,
    opponentShort: ubSemiOpp.short,
    opponentOrgId: ubSemiOpp.orgId,
    opponentPlaystyle: ubSemiOpp.playstyle,
    opponentRating: ubSemiOpp.rating + 0.4,
    opponentStar: ubSemiOpp.star,
    tactic,
    rng,
  });
  series.push(ubSemi);

  if (!ubSemi.won) {
    inUpperBracket = false;
    const lbSemiOpp = pickOpp(3);
    const lbSemi = simulateSeries({
      id: 'po-lb-semi',
      stageLabel: 'Lower Bracket Semifinals',
      format: 'Bo5',
      userRating,
      powerBreakdown: evaluation.powerBreakdown,
      slots,
      opponentName: lbSemiOpp.name,
      opponentShort: lbSemiOpp.short,
      opponentOrgId: lbSemiOpp.orgId,
      opponentPlaystyle: lbSemiOpp.playstyle,
      opponentRating: lbSemiOpp.rating + 0.2,
      opponentStar: lbSemiOpp.star,
      tactic,
      rng,
    });
    series.push(lbSemi);
    if (!lbSemi.won) {
      return {
        series,
        placement: 'TOP_4',
        placementLabel: 'Finish 4th Place MPL ID',
        qualifiedInternational: false,
        mplRankValue: 4,
        prizeUnits: 50,
        finalsMvp: lbSemi.mvpIgn,
      };
    }

    const lbFinalOpp = pickOpp(0);
    const lbFinal = simulateSeries({
      id: 'po-lb-final',
      stageLabel: 'Lower Bracket Final',
      format: 'Bo5',
      userRating,
      powerBreakdown: evaluation.powerBreakdown,
      slots,
      opponentName: lbFinalOpp.name,
      opponentShort: lbFinalOpp.short,
      opponentOrgId: lbFinalOpp.orgId,
      opponentPlaystyle: lbFinalOpp.playstyle,
      opponentRating: lbFinalOpp.rating + 0.7,
      opponentStar: lbFinalOpp.star,
      tactic,
      rng,
    });
    series.push(lbFinal);
    if (!lbFinal.won) {
      return {
        series,
        placement: 'TOP_3',
        placementLabel: 'Finish 3rd Place MPL ID',
        qualifiedInternational: false,
        mplRankValue: 3,
        prizeUnits: 75,
        finalsMvp: lbFinal.mvpIgn,
      };
    }
  } else {
    const ubFinalOpp = pickOpp(0);
    const ubFinal = simulateSeries({
      id: 'po-ub-final',
      stageLabel: 'Upper Bracket Final',
      format: 'Bo5',
      userRating,
      powerBreakdown: evaluation.powerBreakdown,
      slots,
      opponentName: ubFinalOpp.name,
      opponentShort: ubFinalOpp.short,
      opponentOrgId: ubFinalOpp.orgId,
      opponentPlaystyle: ubFinalOpp.playstyle,
      opponentRating: ubFinalOpp.rating + 0.8,
      opponentStar: ubFinalOpp.star,
      tactic,
      rng,
    });
    series.push(ubFinal);
    if (!ubFinal.won) {
      inUpperBracket = false;
      const lbFinalOpp = pickOpp(1);
      const lbFinal = simulateSeries({
        id: 'po-lb-final',
        stageLabel: 'Lower Bracket Final',
        format: 'Bo5',
        userRating,
        powerBreakdown: evaluation.powerBreakdown,
        slots,
        opponentName: lbFinalOpp.name,
        opponentShort: lbFinalOpp.short,
        opponentOrgId: lbFinalOpp.orgId,
        opponentPlaystyle: lbFinalOpp.playstyle,
        opponentRating: lbFinalOpp.rating + 0.6,
        opponentStar: lbFinalOpp.star,
        tactic,
        rng,
      });
      series.push(lbFinal);
      if (!lbFinal.won) {
        return {
          series,
          placement: 'TOP_3',
          placementLabel: 'Finish 3rd Place MPL ID',
          qualifiedInternational: false,
          mplRankValue: 3,
          prizeUnits: 75,
          finalsMvp: lbFinal.mvpIgn,
        };
      }
    }
  }

  const gfOpp = pickOpp(inUpperBracket ? 1 : 0);
  const grandFinal = simulateSeries({
    id: 'po-grand-final',
    stageLabel: 'Grand Final MPL ID',
    format: 'Bo7',
    userRating: userRating + (inUpperBracket ? 0.4 : 0),
    powerBreakdown: evaluation.powerBreakdown,
    slots,
    opponentName: gfOpp.name,
    opponentShort: gfOpp.short,
    opponentOrgId: gfOpp.orgId,
    opponentPlaystyle: gfOpp.playstyle,
    opponentRating: gfOpp.rating + 1.0,
    opponentStar: gfOpp.star,
    tactic,
    rng,
  });
  series.push(grandFinal);

  if (grandFinal.won) {
    return {
      series,
      placement: 'CHAMPION',
      placementLabel: 'JUARA MPL INDONESIA',
      qualifiedInternational: true,
      mplRankValue: 1,
      prizeUnits: 150,
      finalsMvp: grandFinal.mvpIgn,
    };
  }

  return {
    series,
    placement: 'RUNNER_UP',
    placementLabel: 'Runner-Up MPL ID (Tiket Penuh Internasional)',
    qualifiedInternational: true,
    mplRankValue: 2,
    prizeUnits: 100,
    finalsMvp: grandFinal.mvpIgn,
  };
}

export function simulateInternationalTournament(params: {
  type: InternationalType;
  lineup: Record<Role, DraftedSlot>;
  seedStr: string;
  difficulty?: DifficultyId;
  ratingBonus?: number;
  tactic?: TacticId;
}): InternationalResult {
  const {
    type,
    lineup,
    seedStr,
    difficulty = 'normal',
    ratingBonus = 0,
    tactic = 'MACRO_CONTROL',
  } = params;

  const meta =
    INTERNATIONAL_TOURNAMENTS.find((t) => t.id === type) ??
    INTERNATIONAL_TOURNAMENTS[4];
  const evaluation = evaluateTeam(lineup);
  const diffCfg = DIFFICULTY_CONFIGS[difficulty];
  const slots = ROLES.map((r) => lineup[r]);
  const userRating = evaluation.finalRating + ratingBonus;
  const rng = createRng(
    `${seedStr}-intl-${type}-${tactic}-${userRating.toFixed(1)}`,
  );

  // Regional pool filtering: MPLI & ESL SPS focus on APAC/SEA teams; MSC, GoTF, M-Series are full Global
  const regionPool =
    type === 'MPLI' || type === 'ESL_SPS'
      ? INTERNATIONAL_TEAMS.filter((t) =>
          ['PH', 'MY', 'SG', 'KH', 'CN'].includes(t.region),
        )
      : INTERNATIONAL_TEAMS;

  const titans = regionPool.filter((t) => t.rating >= 93.8);
  const contenders = regionPool.filter((t) => t.rating < 93.8);

  const pickFrom = (arr: InternationalTeam[], used: Set<string>) => {
    const avail = arr.filter((t) => !used.has(t.id));
    const list = avail.length > 0 ? avail : regionPool;
    const chosen = list[Math.floor(rng() * list.length)];
    used.add(chosen.id);
    return chosen;
  };

  const used = new Set<string>();
  const scaleOffset = meta.ratingOffset + diffCfg.opponentOffset * 0.45;
  const series: SeriesResult[] = [];

  const stage1Label =
    type === 'M_SERIES'
      ? 'Swiss Stage Decider'
      : type === 'ESL_SPS'
        ? 'Challenge Group Decider'
        : 'Group Stage Decider';

  // Stage 1: Group / Swiss (Bo3)
  const gOpp = pickFrom(contenders, used);
  const sGroup = simulateSeries({
    id: `intl-${type}-group`,
    stageLabel: stage1Label,
    format: 'Bo3',
    userRating,
    powerBreakdown: evaluation.powerBreakdown,
    slots,
    opponentName: gOpp.name,
    opponentShort: gOpp.short,
    opponentLogo: gOpp.logo,
    opponentRegion: `${gOpp.region} (${REGION_LABELS[gOpp.region]})`,
    opponentPlaystyle: gOpp.playstyle,
    opponentRating: Number((gOpp.rating + scaleOffset - 0.8).toFixed(1)),
    opponentStar: gOpp.starPlayer,
    tactic,
    rng,
  });
  series.push(sGroup);

  if (!sGroup.won) {
    return {
      type,
      title: meta.name,
      shortName: meta.shortName,
      venue: meta.venue,
      logo: meta.logo,
      series,
      placement: 'GROUP_EXIT',
      placementLabel: `Terhenti di Group Stage ${meta.shortName}`,
      prizeUnits: Math.round(meta.champPrizeUnits * 0.15),
      mvpIgn: sGroup.mvpIgn,
    };
  }

  // Stage 2: Quarterfinals (Bo5)
  const qfOpp = pickFrom([...contenders, ...titans], used);
  const sQf = simulateSeries({
    id: `intl-${type}-qf`,
    stageLabel: 'Quarterfinals Knockout',
    format: 'Bo5',
    userRating,
    powerBreakdown: evaluation.powerBreakdown,
    slots,
    opponentName: qfOpp.name,
    opponentShort: qfOpp.short,
    opponentLogo: qfOpp.logo,
    opponentRegion: `${qfOpp.region} (${REGION_LABELS[qfOpp.region]})`,
    opponentPlaystyle: qfOpp.playstyle,
    opponentRating: Number((qfOpp.rating + scaleOffset - 0.2).toFixed(1)),
    opponentStar: qfOpp.starPlayer,
    tactic,
    rng,
  });
  series.push(sQf);

  if (!sQf.won) {
    return {
      type,
      title: meta.name,
      shortName: meta.shortName,
      venue: meta.venue,
      logo: meta.logo,
      series,
      placement: 'QUARTERFINALIST',
      placementLabel: `Top 8 Quarterfinalist ${meta.shortName}`,
      prizeUnits: Math.round(meta.champPrizeUnits * 0.3),
      mvpIgn: sQf.mvpIgn,
    };
  }

  // Stage 3: Semifinals (Bo5)
  const sfOpp = pickFrom(titans, used);
  const sSf = simulateSeries({
    id: `intl-${type}-sf`,
    stageLabel: `Semifinals ${meta.shortName}`,
    format: 'Bo5',
    userRating,
    powerBreakdown: evaluation.powerBreakdown,
    slots,
    opponentName: sfOpp.name,
    opponentShort: sfOpp.short,
    opponentLogo: sfOpp.logo,
    opponentRegion: `${sfOpp.region} (${REGION_LABELS[sfOpp.region]})`,
    opponentPlaystyle: sfOpp.playstyle,
    opponentRating: Number((sfOpp.rating + scaleOffset + 0.3).toFixed(1)),
    opponentStar: sfOpp.starPlayer,
    tactic,
    rng,
  });
  series.push(sSf);

  if (!sSf.won) {
    return {
      type,
      title: meta.name,
      shortName: meta.shortName,
      venue: meta.venue,
      logo: meta.logo,
      series,
      placement: 'SEMIFINALIST',
      placementLabel: `Top 4 Semifinalist ${meta.shortName}`,
      prizeUnits: Math.round(meta.champPrizeUnits * 0.45),
      mvpIgn: sSf.mvpIgn,
    };
  }

  // Stage 4: Grand Final (Bo7)
  const gfOpp = pickFrom(titans, used);
  const sGf = simulateSeries({
    id: `intl-${type}-gf`,
    stageLabel: `Grand Final ${meta.shortName}`,
    format: 'Bo7',
    userRating,
    powerBreakdown: evaluation.powerBreakdown,
    slots,
    opponentName: gfOpp.name,
    opponentShort: gfOpp.short,
    opponentLogo: gfOpp.logo,
    opponentRegion: `${gfOpp.region} (${REGION_LABELS[gfOpp.region]})`,
    opponentPlaystyle: gfOpp.playstyle,
    opponentRating: Number((gfOpp.rating + scaleOffset + 0.7).toFixed(1)),
    opponentStar: gfOpp.starPlayer,
    tactic,
    rng,
  });
  series.push(sGf);

  if (sGf.won) {
    return {
      type,
      title: meta.name,
      shortName: meta.shortName,
      venue: meta.venue,
      logo: meta.logo,
      series,
      placement: 'CHAMPION',
      placementLabel:
        type === 'M_SERIES'
          ? 'JUARA DUNIA M-SERIES'
          : `JUARA ${meta.shortName.toUpperCase()}`,
      prizeUnits: meta.champPrizeUnits,
      mvpIgn: sGf.mvpIgn,
    };
  }

  return {
    type,
    title: meta.name,
    shortName: meta.shortName,
    venue: meta.venue,
    logo: meta.logo,
    series,
    placement: 'RUNNER_UP',
    placementLabel: `Runner-Up ${meta.shortName}`,
    prizeUnits: Math.round(meta.champPrizeUnits * 0.62),
    mvpIgn: sGf.mvpIgn,
  };
}

/* =========================================================================
   CAREER MANAGER DATA & HELPERS
   ========================================================================= */

export interface CareerClubProfile {
  orgId: OrgId;
  name: string;
  tier: 'TITAN' | 'CONTENDER' | 'UNDERDOG';
  startingCash: number;
  boardTargetLabel: string;
  minWinsTarget: number;
  initialFanHype: number;
  pitch: string;
}

export const CAREER_CLUBS: CareerClubProfile[] = [
  {
    orgId: 'ONIC',
    name: 'ONIC Esports',
    tier: 'TITAN',
    startingCash: 220,
    boardTargetLabel: 'Wajib Top 2 & Tembus Internasional',
    minWinsTarget: 12,
    initialFanHype: 76,
    pitch: 'Raja Langit. Ekspektasi tertinggi di Indonesia, fans menuntut piala MPL dan gelar dunia.',
  },
  {
    orgId: 'RRQ',
    name: 'RRQ Hoshi',
    tier: 'TITAN',
    startingCash: 210,
    boardTargetLabel: 'Wajib Final MPL ID & Juara',
    minWinsTarget: 11,
    initialFanHype: 74,
    pitch: 'Kingdom tidak menerima alasan. Tekanan media besar, tapi dukungan fanbase terbesar se-MPL.',
  },
  {
    orgId: 'BTR',
    name: 'Bigetron by Vitality',
    tier: 'TITAN',
    startingCash: 200,
    boardTargetLabel: 'Pertahankan Dominasi & Piala Dunia',
    minWinsTarget: 11,
    initialFanHype: 75,
    pitch: 'Robot Merah era modern. Skuad tajam dan fasilitas elite siap kejar Grand Slam.',
  },
  {
    orgId: 'EVOS',
    name: 'EVOS Glory',
    tier: 'CONTENDER',
    startingCash: 185,
    boardTargetLabel: 'Rebuild & Kembali ke Playoffs Atas',
    minWinsTarget: 9,
    initialFanHype: 68,
    pitch: 'Macan Putih haus kebangkitan. Bawa EVOS kembali ke puncak MPL ID dan panggung M-Series.',
  },
  {
    orgId: 'TLID',
    name: 'Team Liquid ID',
    tier: 'CONTENDER',
    startingCash: 185,
    boardTargetLabel: 'Upper Bracket & Konsisten Global',
    minWinsTarget: 10,
    initialFanHype: 70,
    pitch: 'Kuda Biru dengan talenta muda eksplosif. Potensi besar untuk membentuk dinasti baru.',
  },
  {
    orgId: 'AE',
    name: 'Alter Ego',
    tier: 'CONTENDER',
    startingCash: 165,
    boardTargetLabel: 'Tembus Top 4 & Pecah Telur Juara',
    minWinsTarget: 9,
    initialFanHype: 66,
    pitch: 'El Familia selalu dekat dengan trofi. Tugasmu: antar Alter Ego meraih gelar MPL ID pertama.',
  },
  {
    orgId: 'GEEK',
    name: 'Geek Fam ID',
    tier: 'UNDERDOG',
    startingCash: 150,
    boardTargetLabel: 'Lolos Playoffs (Top 6)',
    minWinsTarget: 8,
    initialFanHype: 64,
    pitch: 'Pembunuh raksasa spesialis upset. Budget ramping, tapi chemistry underdog sangat berbahaya.',
  },
  {
    orgId: 'DEWA',
    name: 'Dewa United Esports',
    tier: 'UNDERDOG',
    startingCash: 155,
    boardTargetLabel: 'Amankan Tiket Playoffs',
    minWinsTarget: 8,
    initialFanHype: 62,
    pitch: 'Anak Dewa ingin naik kelas dari tim kuda hitam menjadi penantang gelar serius.',
  },
  {
    orgId: 'NAVI',
    name: 'Natus Vincere',
    tier: 'UNDERDOG',
    startingCash: 160,
    boardTargetLabel: 'Kejutkan Liga & Tembus Top 4',
    minWinsTarget: 8,
    initialFanHype: 65,
    pitch: 'Organisasi esports global yang masuk ke MPL ID. Bangun sejarah baru dari awal.',
  },
];

export interface CareerSponsor {
  id: string;
  name: string;
  requirement: string;
  bonusUnits: number;
  check: (res: {
    userRank: number;
    playoffPlacement?: MplPlayoffResult['placement'];
    intlWonAny?: boolean;
    intlSemiAny?: boolean;
  }) => boolean;
}

export const CAREER_SPONSORS: CareerSponsor[] = [
  {
    id: 'sp-playoff',
    name: 'Garuda Energy Drink',
    requirement: 'Lolos Playoffs MPL ID (Top 6)',
    bonusUnits: 70,
    check: ({ userRank }) => userRank <= 6,
  },
  {
    id: 'sp-mpl',
    name: 'Nusantara Gaming Phone',
    requirement: 'Masuk Grand Final MPL ID (Top 2)',
    bonusUnits: 130,
    check: ({ playoffPlacement }) =>
      playoffPlacement === 'CHAMPION' || playoffPlacement === 'RUNNER_UP',
  },
  {
    id: 'sp-world',
    name: 'Apex Global Esports',
    requirement: 'Tembus Semifinal di Turnamen Internasional manapun',
    bonusUnits: 210,
    check: ({ intlSemiAny, intlWonAny }) => Boolean(intlSemiAny || intlWonAny),
  },
];

export interface CareerDilemma {
  id: string;
  title: string;
  description: string;
  optionA: {
    label: string;
    effectLabel: string;
    cashDelta: number;
    hypeDelta: number;
    ratingDelta: number;
  };
  optionB: {
    label: string;
    effectLabel: string;
    cashDelta: number;
    hypeDelta: number;
    ratingDelta: number;
  };
}

export const CAREER_DILEMMAS: CareerDilemma[] = [
  {
    id: 'dil-scrim',
    title: 'Jadwal Scrim Padat Jelang Pekan Krusial',
    description:
      'Tim lawan mengajak scrim tambahan melawan skuad PH, tapi pemain mulai terlihat lelah.',
    optionA: {
      label: 'Terima Scrim Lawan PH',
      effectLabel: 'Rating +1.2 musim ini, Hype -4%',
      cashDelta: 0,
      hypeDelta: -4,
      ratingDelta: 1.2,
    },
    optionB: {
      label: 'Beri Libur & Konten Bareng Fans',
      effectLabel: 'Hype +9%, Kas +Rp 2,0M',
      cashDelta: 20,
      hypeDelta: 9,
      ratingDelta: 0.2,
    },
  },
  {
    id: 'dil-drama',
    title: 'Taunting Pemain Viral di Media Sosial',
    description:
      'Gold Laner timmu melakukan recall-recall ke base lawan dan memicu perdebatan netizen.',
    optionA: {
      label: 'Dukung Gaya Pedas & Jual Hype',
      effectLabel: 'Hype +10%, Risiko tekanan (Rating -0.3)',
      cashDelta: 15,
      hypeDelta: 10,
      ratingDelta: -0.3,
    },
    optionB: {
      label: 'Minta Maaf Resmi & Fokus Latihan',
      effectLabel: 'Rating +0.9, Hype -3%',
      cashDelta: 0,
      hypeDelta: -3,
      ratingDelta: 0.9,
    },
  },
  {
    id: 'dil-analyst',
    title: 'Tawaran Analis Draft Eks-PH',
    description:
      'Seorang analis draft berpengalaman dari Filipina menawarkan jasa konsultasi taktik untuk musim ini.',
    optionA: {
      label: 'Rekrut Analis (-Rp 4,5M)',
      effectLabel: 'Kas -Rp 4,5M, Rating +1.6',
      cashDelta: -45,
      hypeDelta: 4,
      ratingDelta: 1.6,
    },
    optionB: {
      label: 'Andalkan Staff Internal',
      effectLabel: 'Hemat Kas, Rating +0.2',
      cashDelta: 0,
      hypeDelta: 0,
      ratingDelta: 0.2,
    },
  },
  {
    id: 'dil-bootcamp',
    title: 'Bootcamp Tertutup di Luar Kota',
    description:
      'Manajemen mengusulkan bootcamp tertutup tanpa gangguan media sebelum pertandingan besar.',
    optionA: {
      label: 'Jalankan Bootcamp (-Rp 3,5M)',
      effectLabel: 'Kas -Rp 3,5M, Rating +1.3, Hype +3%',
      cashDelta: -35,
      hypeDelta: 3,
      ratingDelta: 1.3,
    },
    optionB: {
      label: 'Latihan Reguler di Gaming House',
      effectLabel: 'Kas +Rp 1,5M dari event sponsor lokal',
      cashDelta: 15,
      hypeDelta: 2,
      ratingDelta: 0,
    },
  },
];

export function buildInitialClubLineup(orgId: OrgId): Record<Role, DraftedSlot> {
  const orgRosters = TEAM_ROSTERS.filter((r) => r.orgId === orgId).sort(
    (a, b) => b.season - a.season,
  );
  const chosen = orgRosters[0] ?? TEAM_ROSTERS[0];
  const lineup = {} as Record<Role, DraftedSlot>;

  for (const role of ROLES) {
    const p = chosen.players.find((pl) => pl.role === role) ?? chosen.players[0];
    const fit = calculateRoleFit(p, role, 'normal');
    lineup[role] = {
      slotRole: role,
      player: p,
      fitType: fit.fitType,
      effectiveOvr: fit.effectiveOvr,
      roundPicked: 1,
    };
  }
  return lineup;
}

export function getOrgDisplay(orgId: OrgId) {
  return ORGS[orgId];
}

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  FastForward,
  Map as MapIcon,
  Pause,
  Play,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { submitLeaderboardEntry } from '../engine/api';
import {
  buildShareText,
  DIFFICULTY_CONFIGS,
  evaluateTeam,
  formatBudget,
} from '../engine/gameEngine';
import {
  INTERNATIONAL_TOURNAMENTS,
  type InternationalTournamentId,
} from '../data/internationalData';
import {
  simulateInternationalTournament,
  simulateMplPlayoffs,
  type InternationalResult,
  type MplPlayoffResult,
  type TacticId,
} from '../engine/tournamentEngine';
import type {
  DraftedSlot,
  EraId,
  MatchPlayByPlayEvent,
  PlayerForm,
  Role,
  SeasonSimResult,
  StandingsRow,
} from '../types';
import { ROLES } from '../types';
import { PlayoffInternationalView } from './PlayoffInternationalView';
import { MinimapBoundary, TacticalMinimap } from './TacticalMinimap';
import { BroadcastPortraitCard, PlayerAvatar, TeamBadge } from './TeamBadge';

interface SeasonSimulatorProps {
  mode: 'solo' | 'daily' | 'room';
  era: EraId;
  dateKey?: string;
  teamName: string;
  teamTag: string;
  lineup: Record<Role, DraftedSlot>;
  result: SeasonSimResult;
  onPlayAgain: () => void;
  onGoLeaderboard?: () => void;
}

type SimSpeedMode = '1x' | '2x' | '4x' | 'highlight';

interface SimCursor {
  matchIdx: number; // 0..15, 16 means finished
  gameIdx: number; // 0..games.length-1
  eventIdx: number; // 0..events.length-1
}

const ROLE_BADGE_CLS: Record<Role, string> = {
  EXP: 'border-amber-400/50 text-amber-300 bg-amber-400/10',
  JGL: 'border-emerald-400/50 text-emerald-300 bg-emerald-400/10',
  MID: 'border-violet-400/50 text-violet-300 bg-violet-400/10',
  GOLD: 'border-[#F5B731]/50 text-[#F5B731] bg-[#F5B731]/10',
  ROAM: 'border-sky-400/50 text-sky-300 bg-sky-400/10',
};

const EVENT_TAG_CLS: Record<MatchPlayByPlayEvent['tag'], string> = {
  'FIRST BLOOD': 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  TURTLE: 'bg-[#F5B731]/20 text-[#F5B731] border-[#F5B731]/40',
  TEAMFIGHT: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
  LORD: 'bg-amber-500/25 text-amber-200 border-amber-400/55',
  TURRET: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
  VICTORY: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45',
};

function FormArrow({ form }: { form: PlayerForm }) {
  if (form === 'UP') {
    return (
      <ArrowUpRight
        className="w-3.5 h-3.5 text-emerald-400 shrink-0"
        aria-label="Form naik"
      />
    );
  }
  if (form === 'DOWN') {
    return (
      <ArrowDownRight
        className="w-3.5 h-3.5 text-rose-400 shrink-0"
        aria-label="Form turun"
      />
    );
  }
  return (
    <ArrowRight
      className="w-3.5 h-3.5 text-slate-500 shrink-0"
      aria-label="Form stabil"
    />
  );
}

export function SeasonSimulator({
  mode,
  era,
  dateKey,
  teamName,
  teamTag,
  lineup,
  result,
  onPlayAgain,
  onGoLeaderboard,
}: SeasonSimulatorProps) {
  const [cursor, setCursor] = useState<SimCursor>({
    matchIdx: 0,
    gameIdx: 0,
    eventIdx: 0,
  });
  const [speedMode, setSpeedMode] = useState<SimSpeedMode>('1x');
  const [paused, setPaused] = useState(false);
  const [leftTab, setLeftTab] = useState<'duel' | 'stats'>('duel');
  const [detailOpen, setDetailOpen] = useState(true);
  const [showMap2d, setShowMap2d] = useState(true);
  const [inspectMatchIdx, setInspectMatchIdx] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [savedState, setSavedState] = useState<'idle' | 'saving' | 'saved'>(
    'idle',
  );
  const [postStage, setPostStage] = useState<
    'REGULAR' | 'PLAYOFFS' | 'INTL_HUB' | InternationalTournamentId
  >('REGULAR');
  const [activeTactic, setActiveTactic] = useState<TacticId>('MACRO_CONTROL');
  const [playoffRes, setPlayoffRes] = useState<MplPlayoffResult | null>(null);
  const [intlResults, setIntlResults] = useState<
    Partial<Record<InternationalTournamentId, InternationalResult>>
  >({});

  const evaluation = useMemo(() => evaluateTeam(lineup), [lineup]);
  const effectiveTeamRating = Number(
    Math.min(
      105,
      evaluation.finalRating + (result.coachImpact?.totalBonus ?? 0),
    ).toFixed(1),
  );
  const totalMatches = result.matches.length;
  const isFinished = cursor.matchIdx >= totalMatches;
  const completedCount = Math.min(totalMatches, cursor.matchIdx);
  const seedBase = `${teamName}-${result.wins}-${result.netGameWin}-${evaluation.finalRating}`;

  useEffect(() => {
    setCursor({ matchIdx: 0, gameIdx: 0, eventIdx: 0 });
    setPaused(false);
    setInspectMatchIdx(null);
    setDetailOpen(true);
    setSavedState('idle');
    setPostStage('REGULAR');
    setPlayoffRes(null);
    setIntlResults({});
  }, [result]);

  // Step-by-step live simulation ticker (EVOS 16-0 style)
  useEffect(() => {
    if (isFinished || paused) return;

    const delayMs =
      speedMode === 'highlight'
        ? 380
        : speedMode === '4x'
          ? 160
          : speedMode === '2x'
            ? 340
            : 650;

    const timer = window.setTimeout(() => {
      setCursor((prev) => {
        if (prev.matchIdx >= totalMatches) return prev;
        if (speedMode === 'highlight') {
          return { matchIdx: prev.matchIdx + 1, gameIdx: 0, eventIdx: 0 };
        }
        const match = result.matches[prev.matchIdx];
        const game = match?.games?.[prev.gameIdx];
        if (!match || !game) {
          return { matchIdx: prev.matchIdx + 1, gameIdx: 0, eventIdx: 0 };
        }
        if (prev.eventIdx + 1 < game.events.length) {
          return { ...prev, eventIdx: prev.eventIdx + 1 };
        }
        if (prev.gameIdx + 1 < match.games.length) {
          return {
            matchIdx: prev.matchIdx,
            gameIdx: prev.gameIdx + 1,
            eventIdx: 0,
          };
        }
        return { matchIdx: prev.matchIdx + 1, gameIdx: 0, eventIdx: 0 };
      });
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [cursor, isFinished, paused, speedMode, totalMatches, result.matches]);

  const handleSkipAll = () => {
    setCursor({ matchIdx: totalMatches, gameIdx: 0, eventIdx: 0 });
    setPaused(false);
  };

  const activeDisplayIdx =
    inspectMatchIdx !== null
      ? inspectMatchIdx
      : isFinished
        ? totalMatches - 1
        : cursor.matchIdx;
  const activeMatch = result.matches[activeDisplayIdx] ?? result.matches[0];
  const isViewingLiveMatch =
    !isFinished &&
    inspectMatchIdx === null &&
    activeDisplayIdx === cursor.matchIdx;

  // Live score inside currently playing Bo3
  const currentBo3Score = useMemo(() => {
    if (!activeMatch) return { u: 0, o: 0 };
    if (!isViewingLiveMatch) {
      return { u: activeMatch.userGames, o: activeMatch.oppGames };
    }
    let u = 0;
    let o = 0;
    for (let g = 0; g < activeMatch.games.length; g++) {
      const gm = activeMatch.games[g];
      const gameDone =
        g < cursor.gameIdx ||
        (g === cursor.gameIdx && cursor.eventIdx >= gm.events.length - 1);
      if (gameDone) {
        if (gm.won) u += 1;
        else o += 1;
      }
    }
    return { u, o };
  }, [activeMatch, isViewingLiveMatch, cursor.gameIdx, cursor.eventIdx]);

  // Visible game-by-game timeline (streams live row-by-row like EVOS 16-0 Detail Pertandingan!)
  const visibleTimelineGames = useMemo(() => {
    if (!activeMatch) return [];
    if (!isViewingLiveMatch) {
      return activeMatch.games.map((g) => ({
        game: g,
        events: g.events,
        done: true,
      }));
    }
    return activeMatch.games
      .slice(0, cursor.gameIdx + 1)
      .map((g, gIdx) => {
        const isCurrentGame = gIdx === cursor.gameIdx;
        const events = isCurrentGame
          ? g.events.slice(0, cursor.eventIdx + 1)
          : g.events;
        const done =
          !isCurrentGame || cursor.eventIdx >= g.events.length - 1;
        return { game: g, events, done };
      });
  }, [activeMatch, isViewingLiveMatch, cursor.gameIdx, cursor.eventIdx]);

  const activeEvent = useMemo(() => {
    const lastGameEntry =
      visibleTimelineGames[visibleTimelineGames.length - 1];
    if (!lastGameEntry || lastGameEntry.events.length === 0) return null;
    return lastGameEntry.events[lastGameEntry.events.length - 1];
  }, [visibleTimelineGames]);

  const completedMatches = useMemo(
    () => result.matches.slice(0, completedCount),
    [result.matches, completedCount],
  );
  const liveWins = completedMatches.filter((m) => m.won).length;
  const liveLosses = completedMatches.filter((m) => !m.won).length;
  const liveGameWins = completedMatches.reduce((s, m) => s + m.userGames, 0);
  const liveGameLosses = completedMatches.reduce((s, m) => s + m.oppGames, 0);
  const liveDiff = liveGameWins - liveGameLosses;
  const stillUndefeated = liveLosses === 0 && completedCount > 0;

  const currentWeek = activeMatch?.week ?? 8;
  const diffCfg =
    DIFFICULTY_CONFIGS[result.difficulty] ?? DIFFICULTY_CONFIGS.normal;
  const liveFanHype = result.hardcoreReport
    ? (completedMatches[completedMatches.length - 1]?.fanHypeAfter ??
      result.hardcoreReport.initialFanHype)
    : null;

  // Live standings updated dynamically as matches & week AI results complete
  const liveStandings: StandingsRow[] = useMemo(() => {
    if (isFinished) return result.standings;

    const map = new Map<string, StandingsRow>();
    for (const row of result.standings) {
      map.set(row.id, {
        ...row,
        wins: 0,
        losses: 0,
        gameWins: 0,
        gameLosses: 0,
        netGameWin: 0,
      });
    }

    for (const m of completedMatches) {
      const u = map.get('USER');
      const o = map.get(m.opponent.id);
      if (u) {
        u.wins += m.won ? 1 : 0;
        u.losses += m.won ? 0 : 1;
        u.gameWins += m.userGames;
        u.gameLosses += m.oppGames;
        u.netGameWin = u.gameWins - u.gameLosses;
      }
      if (o) {
        o.wins += m.won ? 0 : 1;
        o.losses += m.won ? 1 : 0;
        o.gameWins += m.oppGames;
        o.gameLosses += m.userGames;
        o.netGameWin = o.gameWins - o.gameLosses;
      }
    }

    const completedWeeks = Math.floor(completedCount / 2);
    const hasFirstMatchOfCurWeek = completedCount % 2 === 1;
    const partialWeekNum = completedWeeks + 1;

    for (let wk = 1; wk <= 8; wk++) {
      const weekMatches = result.otherMatchesByWeek[wk] ?? [];
      const countToApply =
        wk <= completedWeeks
          ? weekMatches.length
          : wk === partialWeekNum && hasFirstMatchOfCurWeek
            ? Math.min(3, weekMatches.length)
            : 0;
      for (let i = 0; i < countToApply; i++) {
        const am = weekMatches[i];
        const home = map.get(am.homeId);
        const away = map.get(am.awayId);
        const homeWon = am.homeGames > am.awayGames;
        if (home) {
          home.wins += homeWon ? 1 : 0;
          home.losses += homeWon ? 0 : 1;
          home.gameWins += am.homeGames;
          home.gameLosses += am.awayGames;
          home.netGameWin = home.gameWins - home.gameLosses;
        }
        if (away) {
          away.wins += homeWon ? 0 : 1;
          away.losses += homeWon ? 1 : 0;
          away.gameWins += am.awayGames;
          away.gameLosses += am.homeGames;
          away.netGameWin = away.gameWins - away.gameLosses;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.netGameWin !== a.netGameWin) return b.netGameWin - a.netGameWin;
      if (b.gameWins !== a.gameWins) return b.gameWins - a.gameWins;
      return b.rating - a.rating;
    });
  }, [
    isFinished,
    result.standings,
    result.otherMatchesByWeek,
    completedMatches,
    completedCount,
  ]);

  // Visible AI matches for current week
  const currentWeekOtherMatches = useMemo(() => {
    const list = result.otherMatchesByWeek[currentWeek] ?? [];
    const completedWeeks = Math.floor(completedCount / 2);
    const revealedInCurWeek = isFinished
      ? list.length
      : currentWeek <= completedWeeks
        ? list.length
        : currentWeek === completedWeeks + 1 && completedCount % 2 === 1
          ? Math.min(3, list.length)
          : 0;
    return list.map((match, idx) => ({
      match,
      revealed: idx < revealedInCurWeek,
    }));
  }, [result.otherMatchesByWeek, currentWeek, isFinished, completedCount]);

  // Live K/D/A, KDA ratio & MVP season stats (EVOS-style Timmu · statistik!)
  const { playerSeasonStats, totalGamesFinished, bestKdaRole } = useMemo(() => {
    const agg: Record<
      Role,
      { kills: number; deaths: number; assists: number; mvps: number }
    > = {
      EXP: { kills: 0, deaths: 0, assists: 0, mvps: 0 },
      JGL: { kills: 0, deaths: 0, assists: 0, mvps: 0 },
      MID: { kills: 0, deaths: 0, assists: 0, mvps: 0 },
      GOLD: { kills: 0, deaths: 0, assists: 0, mvps: 0 },
      ROAM: { kills: 0, deaths: 0, assists: 0, mvps: 0 },
    };
    let gamesTotal = 0;

    for (const m of completedMatches) {
      if (m.won) agg[m.mvpRole].mvps += 1;
      for (const g of m.games) {
        gamesTotal += 1;
        for (const role of ROLES) {
          const st = g.playerStats?.[role];
          if (st) {
            agg[role].kills += st.kills;
            agg[role].deaths += st.deaths;
            agg[role].assists += st.assists;
          }
        }
      }
    }

    // Also include already-finished games from the live match currently playing!
    if (!isFinished && result.matches[cursor.matchIdx]) {
      const liveM = result.matches[cursor.matchIdx];
      for (let gIdx = 0; gIdx < liveM.games.length; gIdx++) {
        const g = liveM.games[gIdx];
        const done =
          gIdx < cursor.gameIdx ||
          (gIdx === cursor.gameIdx && cursor.eventIdx >= g.events.length - 1);
        if (!done) continue;
        gamesTotal += 1;
        for (const role of ROLES) {
          const st = g.playerStats?.[role];
          if (st) {
            agg[role].kills += st.kills;
            agg[role].deaths += st.deaths;
            agg[role].assists += st.assists;
          }
        }
      }
    }

    let topRole: Role | null = null;
    let topKda = -1;
    const rows = ROLES.map((role) => {
      const s = agg[role];
      const kdaNum =
        gamesTotal > 0 ? (s.kills + s.assists) / Math.max(1, s.deaths) : 0;
      if (gamesTotal > 0 && kdaNum > topKda) {
        topKda = kdaNum;
        topRole = role;
      }
      return {
        role,
        slot: lineup[role],
        kills: s.kills,
        deaths: s.deaths,
        assists: s.assists,
        kdaLabel: gamesTotal > 0 ? kdaNum.toFixed(1) : '-',
        mvps: s.mvps,
        form: activeMatch?.userForm[role] ?? ('STEADY' as PlayerForm),
      };
    });

    return {
      playerSeasonStats: rows,
      totalGamesFinished: gamesTotal,
      bestKdaRole: topRole,
    };
  }, [
    lineup,
    completedMatches,
    isFinished,
    result.matches,
    cursor.matchIdx,
    cursor.gameIdx,
    cursor.eventIdx,
    activeMatch,
  ]);

  const runPlayoffsWithTactic = (tactic: TacticId) => {
    const po = simulateMplPlayoffs({
      lineup,
      standings: result.standings,
      userRank: result.userRank,
      seedStr: seedBase,
      difficulty: result.difficulty,
      tactic,
    });
    setPlayoffRes(po);
  };

  const handleStartPlayoffs = () => {
    runPlayoffsWithTactic(activeTactic);
    setPostStage('PLAYOFFS');
  };

  const runIntlWithTactic = (
    tourId: InternationalTournamentId,
    tactic: TacticId,
  ) => {
    const res = simulateInternationalTournament({
      type: tourId,
      lineup,
      seedStr: seedBase,
      difficulty: result.difficulty,
      tactic,
    });
    setIntlResults((prev) => ({ ...prev, [tourId]: res }));
  };

  const handleOpenIntl = (tourId: InternationalTournamentId) => {
    if (!intlResults[tourId]) {
      runIntlWithTactic(tourId, activeTactic);
    }
    setPostStage(tourId);
  };

  const handleChangeTactic = (nextTactic: TacticId) => {
    setActiveTactic(nextTactic);
    if (postStage === 'PLAYOFFS') {
      runPlayoffsWithTactic(nextTactic);
    } else if (postStage !== 'REGULAR' && postStage !== 'INTL_HUB') {
      runIntlWithTactic(postStage, nextTactic);
    }
  };

  const handleCopyShare = async () => {
    const text = buildShareText(
      teamName,
      lineup,
      evaluation,
      result,
      mode,
      dateKey,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleSaveLeaderboard = async () => {
    if (savedState !== 'idle' || mode === 'room') return;
    setSavedState('saving');
    try {
      await submitLeaderboardEntry({
        playerName: playerName.trim() || teamName,
        teamTag,
        mode: mode === 'daily' ? 'daily' : 'solo',
        dateKey: mode === 'daily' ? dateKey : undefined,
        era,
        wins: result.wins,
        losses: result.losses,
        netGameWin: result.netGameWin,
        finalRating: evaluation.finalRating,
        roster: ROLES.map((role) => ({
          role,
          ign: lineup[role].player.ign,
          season: lineup[role].player.season,
          orgId: lineup[role].player.orgId,
          ovr: lineup[role].effectiveOvr,
        })),
      });
      setSavedState('saved');
    } catch {
      setSavedState('idle');
    }
  };

  return (
    <div className="space-y-5">
      {/* TOP EVOS-STYLE SIMULATION HEADER + SPEED BAR */}
      <section className="bg-[#0E1523] border border-white/10 rounded-2xl px-4 sm:px-5 py-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-2xl sm:text-3xl font-black tracking-wide text-white uppercase leading-none">
                {isFinished
                  ? `MUSIM REGULER SELESAI · MPL S${result.leagueSeason}`
                  : `MUSIM REGULER · WEEK ${currentWeek} DARI 8`}
              </span>
              {stillUndefeated && (
                <span className="px-2 py-0.5 rounded bg-[#F5B731]/15 border border-[#F5B731]/40 font-mono-code text-[10px] font-bold text-[#F5B731]">
                  UNDEFEATED
                </span>
              )}
            </div>
            <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                {result.userOrgId
                  ? `Bermain sebagai ${teamName} · Liga MPL ID S${result.leagueSeason}`
                  : `${teamName} menggantikan slot ${result.replacedTeamName}`}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-300 font-semibold">
                {diffCfg.label}
              </span>
            </div>
          </div>

          {/* Center Live W-L */}
          <div className="flex items-center gap-4">
            <div className="font-display text-5xl sm:text-6xl font-black leading-none tabular-nums flex items-center gap-1">
              <span
                className={
                  stillUndefeated ? 'text-[#F5B731]' : 'text-emerald-400'
                }
              >
                {liveWins}
              </span>
              <span className="text-slate-600">-</span>
              <span
                className={liveLosses > 0 ? 'text-rose-400' : 'text-slate-400'}
              >
                {liveLosses}
              </span>
            </div>
            <div className="hidden sm:block text-right font-mono-code text-[11px]">
              <div
                className={`font-bold ${
                  liveDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {liveDiff >= 0 ? `+${liveDiff}` : liveDiff} Diff
              </div>
              <div className="text-slate-400">
                {liveGameWins}W-{liveGameLosses}L
              </div>
            </div>
          </div>

          {/* Right EVOS Speed Controls: 1x | 2x | 4x | Sorotan | Pause | Lewati */}
          {!isFinished && (
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center rounded-xl border border-white/12 bg-[#080D16] p-0.5">
                {(['1x', '2x', '4x'] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => {
                      setSpeedMode(sp);
                      setPaused(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg font-mono-code text-xs font-bold transition-colors ${
                      speedMode === sp
                        ? 'bg-white text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sp}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setSpeedMode('highlight');
                    setPaused(false);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    speedMode === 'highlight'
                      ? 'bg-[#E11D48] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Zap className="w-3 h-3" aria-hidden="true" />
                  Sorotan
                </button>
              </div>

              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Lanjutkan simulasi' : 'Jeda simulasi'}
                className="p-2 rounded-xl border border-white/12 bg-[#080D16] text-slate-300 hover:text-white transition-colors"
              >
                {paused ? (
                  <Play
                    className="w-3.5 h-3.5 fill-current"
                    aria-hidden="true"
                  />
                ) : (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleSkipAll}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-white/12 bg-[#080D16] hover:bg-[#141E30] text-xs font-bold text-slate-200 transition-colors"
              >
                <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
                Lewati
              </button>
            </div>
          )}
        </div>
      </section>

      {/* POST-SEASON FINAL REPORT (WHEN ALL 16 MATCHES FINISH) */}
      {isFinished && (
        <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden animate-roll-reveal">
          <div className="px-5 py-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div
                className={`font-mono-code text-[11px] font-bold uppercase tracking-wider ${
                  result.verdict.tier === 'IMMORTAL'
                    ? 'text-[#F5B731]'
                    : result.verdict.tier === 'UPPER_BRACKET' ||
                        result.verdict.tier === 'PLAYOFFS'
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                }`}
              >
                Hasil Akhir Regular Season MPL ID S{result.leagueSeason} · Rank #
                {result.userRank}
              </div>
              <h2 className="font-display text-4xl sm:text-5xl font-black tracking-wide text-white leading-none uppercase mt-1">
                {result.verdict.title}
              </h2>
              <p className="text-sm text-slate-400 mt-1.5">
                {result.verdict.subtitle}
              </p>
            </div>

            <div className="flex items-center gap-3.5 pl-4 border-l border-white/10">
              <PlayerAvatar
                ign={result.seasonMvp.ign}
                orgId={lineup[result.seasonMvp.role].player.orgId}
                size="md"
                showOrgCorner
              />
              <div>
                <div className="font-mono-code text-[10px] font-bold uppercase text-[#F5B731]">
                  Team Season MVP
                </div>
                <div className="font-display text-3xl font-black text-white leading-none uppercase mt-0.5">
                  {result.seasonMvp.ign}
                </div>
                <div className="font-mono-code text-[11px] text-slate-400 mt-0.5">
                  {result.seasonMvp.role} / {result.seasonMvp.mvpCount}x MVP
                </div>
              </div>
            </div>
          </div>

          <div className="p-5 border-b border-white/10 bg-[#0A101C]">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {ROLES.map((role) => {
                const s = lineup[role];
                return (
                  <BroadcastPortraitCard
                    key={role}
                    role={role}
                    ign={s.player.ign}
                    orgId={s.player.orgId}
                    season={s.player.season}
                    ovr={s.effectiveOvr}
                    signatureHero={s.player.signatureHero}
                    fitLabel={s.fitType !== 'PRIMARY' ? s.fitType : undefined}
                  />
                );
              })}
            </div>
          </div>

          {result.hardcoreReport && (
            <div className="border-b border-white/10">
              <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-mono-code text-[10px] font-bold uppercase text-slate-400">
                    Evaluasi Manajemen (Mode Sulit)
                  </div>
                  <div
                    className={`font-display text-3xl font-black tracking-wide uppercase leading-none mt-1 ${
                      result.hardcoreReport.managerStatus === 'EXTENDED_LEGEND'
                        ? 'text-[#F5B731]'
                        : result.hardcoreReport.managerStatus === 'SAFE'
                          ? 'text-emerald-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {result.hardcoreReport.managerStatusLabel}
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    {result.hardcoreReport.managerComment}
                    {result.hardcoreReport.bootcampBonus > 0 && (
                      <span className="text-emerald-400">
                        {' '}
                        Bonus Bootcamp dari sisa budget: +
                        {result.hardcoreReport.bootcampBonus.toFixed(2)} Rating.
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-5 font-mono-code text-xs">
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      Budget
                    </div>
                    <div className="font-bold text-zinc-100 mt-0.5">
                      {formatBudget(result.hardcoreReport.budgetSpent)} /{' '}
                      {formatBudget(result.hardcoreReport.budgetLimit)}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-slate-800/80" />
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      Fan Hype
                    </div>
                    <div className="font-bold text-zinc-100 mt-0.5">
                      {result.hardcoreReport.finalFanHype}%
                    </div>
                  </div>
                  <div className="h-8 w-px bg-slate-800/80" />
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">
                      Mandat
                    </div>
                    <div className="font-bold text-zinc-100 mt-0.5">
                      {result.hardcoreReport.mandatesMetCount}/3
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 border-t border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-white/10 bg-[#0A101C]">
                {result.hardcoreReport.mandates.map((m) => (
                  <div key={m.id} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-zinc-100">
                        {m.title}
                      </span>
                      <span
                        className={`font-mono-code text-[10px] font-bold uppercase ${
                          m.met ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {m.met ? 'TERCAPAI' : 'GAGAL'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {m.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="px-5 py-3.5 bg-[#0A101C] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-transparent hover:bg-slate-800/80 text-slate-100 border border-white/15 text-xs font-bold uppercase tracking-wide transition-colors"
              >
                {copied ? (
                  <>
                    <Check
                      className="w-3.5 h-3.5 text-emerald-400"
                      aria-hidden="true"
                    />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Salin Kartu WA
                  </>
                )}
              </button>

              {mode !== 'room' && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={20}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Nama untuk klasemen"
                    aria-label="Nama untuk klasemen"
                    disabled={savedState === 'saved'}
                    className="w-44 px-3 py-2.5 rounded-xl bg-[#080D16] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:border-[#F5B731] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveLeaderboard}
                    disabled={savedState !== 'idle'}
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide transition-colors ${
                      savedState === 'saved'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                        : 'bg-[#F5B731] hover:bg-[#d4a738] text-zinc-950'
                    }`}
                  >
                    {savedState === 'saved' ? 'Tersimpan' : 'Simpan Skor'}
                  </button>
                  {savedState === 'saved' && onGoLeaderboard && (
                    <button
                      type="button"
                      onClick={onGoLeaderboard}
                      className="px-3 py-2.5 rounded-xl text-xs font-bold text-slate-200 hover:text-white border border-white/15"
                    >
                      Klasemen
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {result.userRank <= 6 && postStage === 'REGULAR' && (
                <button
                  type="button"
                  onClick={handleStartPlayoffs}
                  className="px-5 py-2.5 rounded-xl bg-[#F5B731] hover:bg-[#d4a738] text-zinc-950 text-xs font-extrabold uppercase tracking-wide transition-colors"
                >
                  Lanjut MPL ID Playoffs (Bo5/Bo7)
                </button>
              )}
              <button
                type="button"
                onClick={onPlayAgain}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase tracking-wide transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                {mode === 'room' ? 'Kembali ke Room' : 'Main Draft Baru'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* POST-SEASON PLAYOFFS & 5 INTERNATIONAL TOURNAMENTS */}
      {isFinished && postStage === 'PLAYOFFS' && playoffRes && (
        <PlayoffInternationalView
          kind="PLAYOFFS"
          teamName={teamName}
          teamTag={teamTag}
          userOrgId={result.userOrgId}
          lineup={lineup}
          playoffResult={playoffRes}
          activeTactic={activeTactic}
          onChangeTactic={handleChangeTactic}
          primaryActionLabel="Buka Kalender 5 Turnamen Internasional"
          onPrimaryAction={() => setPostStage('INTL_HUB')}
          secondaryActionLabel="Kembali ke Ringkasan"
          onSecondaryAction={() => setPostStage('REGULAR')}
        />
      )}

      {isFinished && postStage === 'INTL_HUB' && playoffRes && (
        <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden animate-roll-reveal">
          <div className="px-5 py-4 border-b border-white/10 bg-[#0A101C] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-mono-code text-[10px] font-bold uppercase text-[#F5B731]">
                Kalender Internasional MLBB (5 Turnamen)
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-black text-white uppercase leading-none mt-1">
                Pilih Turnamen Internasional
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setPostStage('PLAYOFFS')}
              className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-200 border border-white/15 hover:text-white"
            >
              Kembali ke Playoffs
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 bg-slate-800/80 gap-px">
            {INTERNATIONAL_TOURNAMENTS.map((tour) => {
              const unlocked = playoffRes.mplRankValue <= tour.minMplRank;
              const done = intlResults[tour.id];
              return (
                <div
                  key={tour.id}
                  className={`p-4 flex flex-col justify-between gap-4 ${
                    unlocked ? 'bg-[#0E1523]' : 'bg-[#0A101C] opacity-55'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 p-1 bg-[#141E30] border border-white/10 flex items-center justify-center">
                        <img
                          src={tour.logo}
                          alt={tour.name}
                          width={38}
                          height={38}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <span className="font-mono-code text-[9px] font-bold uppercase px-1.5 py-0.5 border border-white/15 text-slate-200">
                        {tour.tier}
                      </span>
                    </div>
                    <div>
                      <div className="font-display text-2xl font-black text-white uppercase leading-none">
                        {tour.shortName}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        {tour.name}
                      </div>
                      <div className="font-mono-code text-[10px] text-slate-400 mt-1">
                        {tour.venue}
                      </div>
                    </div>
                  </div>

                  <div>
                    {done ? (
                      <button
                        type="button"
                        onClick={() => setPostStage(tour.id)}
                        className={`w-full py-2 text-[11px] font-mono-code font-bold uppercase border ${
                          done.placement === 'CHAMPION'
                            ? 'bg-[#F5B731]/18 text-[#F5B731] border-[#F5B731]/45'
                            : 'bg-slate-800/80 text-slate-100 border-white/15'
                        }`}
                      >
                        {done.placement === 'CHAMPION'
                          ? 'JUARA (LIHAT)'
                          : `${done.placement.replace('_', ' ')}`}
                      </button>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => handleOpenIntl(tour.id)}
                        className="w-full py-2 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase"
                      >
                        Mainkan {tour.shortName}
                      </button>
                    ) : (
                      <div className="font-mono-code text-[10px] text-slate-400">
                        Syarat: {tour.qualifyNote}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {isFinished &&
        postStage !== 'REGULAR' &&
        postStage !== 'PLAYOFFS' &&
        postStage !== 'INTL_HUB' &&
        intlResults[postStage] && (
          <PlayoffInternationalView
            kind={postStage}
            teamName={teamName}
            teamTag={teamTag}
            userOrgId={result.userOrgId}
            lineup={lineup}
            internationalResult={intlResults[postStage]}
            activeTactic={activeTactic}
            onChangeTactic={handleChangeTactic}
            primaryActionLabel="Pilih Turnamen Internasional Lain"
            onPrimaryAction={() => setPostStage('INTL_HUB')}
            secondaryActionLabel="Main Draft Baru"
            onSecondaryAction={onPlayAgain}
          />
        )}

      {/* MAIN 2-COLUMN EVOS 16-0 LIVE SIMULATION ARENA */}
      {activeMatch && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT COLUMN: DUEL / TIMMU · STATISTIK (K/D/A) + HASIL LAIN WEEK INI */}
          <div className="lg:col-span-5 order-2 lg:order-1 space-y-4">
            <section className="bg-[#0E1523] border border-white/10 rounded-2xl p-4 space-y-4">
              {/* Segmented Tabs: Duel | Timmu · statistik */}
              <div className="grid grid-cols-2 rounded-xl bg-[#080D16] p-1 border border-white/8">
                <button
                  type="button"
                  onClick={() => setLeftTab('duel')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    leftTab === 'duel'
                      ? 'bg-[#141E30] text-white border border-sky-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Duel
                </button>
                <button
                  type="button"
                  onClick={() => setLeftTab('stats')}
                  className={`py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    leftTab === 'stats'
                      ? 'bg-[#141E30] text-white border border-sky-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Timmu · statistik
                </button>
              </div>

              {leftTab === 'duel' ? (
                <div className="space-y-3">
                  <div className="flex items-end justify-between gap-2 pb-2 border-b border-white/8">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {result.userOrgId ? (
                          <TeamBadge orgId={result.userOrgId} size="xs" />
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-[#E11D48] font-mono-code text-[9px] font-bold text-white">
                            {teamTag}
                          </span>
                        )}
                        <span className="text-xs font-bold text-sky-300 truncate">
                          {teamName}
                        </span>
                      </div>
                      <div className="font-display text-4xl font-black text-white leading-none tabular-nums mt-1">
                        {effectiveTeamRating.toFixed(1)}
                      </div>
                    </div>

                    <span className="font-mono-code text-xs font-bold text-slate-500 pb-1">
                      VS
                    </span>

                    <div className="text-right min-w-0">
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="text-xs font-bold text-slate-200 truncate">
                          {activeMatch.opponent.teamName}
                        </span>
                        <TeamBadge orgId={activeMatch.opponent.orgId} size="xs" />
                      </div>
                      <div className="font-display text-4xl font-black text-white leading-none tabular-nums mt-1">
                        {activeMatch.opponent.rating.toFixed(1)}
                      </div>
                    </div>
                  </div>

                  {/* 5 Role-by-Role Matchup Rows */}
                  <div className="divide-y divide-white/[0.06]">
                    {ROLES.map((role) => {
                      const uSlot = lineup[role];
                      const oppPlayer = activeMatch.opponent.roster.find(
                        (p) => p.role === role,
                      );
                      const uForm = activeMatch.userForm[role] ?? 'STEADY';
                      const oForm = activeMatch.oppForm[role] ?? 'STEADY';
                      return (
                        <div
                          key={role}
                          className="py-2.5 grid grid-cols-12 items-center gap-2"
                        >
                          <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                            <span className="text-xs sm:text-sm font-bold text-white truncate">
                              {uSlot.player.ign}
                            </span>
                            <FormArrow form={uForm} />
                          </div>

                          <div className="col-span-2 flex justify-center">
                            <span
                              className={`w-11 text-center py-0.5 rounded-md border font-mono-code text-[10px] font-bold ${ROLE_BADGE_CLS[role]}`}
                            >
                              {role}
                            </span>
                          </div>

                          <div className="col-span-5 flex items-center justify-end gap-1.5 min-w-0">
                            <FormArrow form={oForm} />
                            <span className="text-xs sm:text-sm font-semibold text-slate-200 truncate">
                              {oppPlayer?.ign ?? activeMatch.opponent.starPlayer}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* EVOS-STYLE K/D/A + KDA + MVP TABLE */
                <div className="space-y-2">
                  <div className="grid grid-cols-12 px-1 pb-1 font-mono-code text-[10px] font-bold uppercase text-slate-500">
                    <span className="col-span-6">Pemain</span>
                    <span className="col-span-3 text-right">K/D/A</span>
                    <span className="col-span-2 text-right">KDA</span>
                    <span className="col-span-1 text-right">MVP</span>
                  </div>
                  <div className="divide-y divide-white/[0.06]">
                    {playerSeasonStats.map((row) => {
                      const isBest = bestKdaRole === row.role;
                      return (
                        <div
                          key={row.role}
                          className="py-2 grid grid-cols-12 items-center gap-1 text-xs"
                        >
                          <div className="col-span-6 flex items-center gap-1.5 min-w-0">
                            <span
                              className={`w-10 text-center py-0.5 rounded border font-mono-code text-[9px] font-bold shrink-0 ${ROLE_BADGE_CLS[row.role]}`}
                            >
                              {row.role}
                            </span>
                            <span
                              className={`font-bold truncate ${
                                isBest ? 'text-[#F5B731]' : 'text-white'
                              }`}
                            >
                              {row.slot.player.ign}
                            </span>
                            <FormArrow form={row.form} />
                          </div>
                          <span className="col-span-3 text-right font-mono-code text-[11px] font-semibold text-slate-200 tabular-nums">
                            {row.kills}/{row.deaths}/{row.assists}
                          </span>
                          <span
                            className={`col-span-2 text-right font-mono-code text-[11px] font-bold tabular-nums ${
                              isBest ? 'text-[#F5B731]' : 'text-slate-300'
                            }`}
                          >
                            {row.kdaLabel}
                          </span>
                          <span className="col-span-1 text-right font-mono-code text-[11px] font-bold text-white tabular-nums">
                            {row.mvps}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="pt-1.5 border-t border-white/[0.06] text-[10px] text-slate-500">
                    {totalGamesFinished} game musim ini · emas = KDA terbaik · panah = form week ini
                  </div>
                </div>
              )}
            </section>

            {/* HASIL LAIN WEEK INI */}
            <section className="bg-[#0E1523] border border-white/10 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-2xl font-black text-white uppercase tracking-wide leading-none">
                  Hasil Lain Week {currentWeek}
                </h3>
                <span className="font-mono-code text-[10px] text-slate-400">
                  MPL ID S{result.leagueSeason}
                </span>
              </div>

              <div className="divide-y divide-white/[0.06]">
                {currentWeekOtherMatches.map(({ match: am, revealed }) => {
                  const homeWon = am.homeGames > am.awayGames;
                  return (
                    <div
                      key={am.id}
                      className="py-2 grid grid-cols-12 items-center gap-2 text-xs"
                    >
                      <div className="col-span-5 flex items-center gap-1.5 min-w-0">
                        <TeamBadge orgId={am.homeOrgId} size="xs" />
                        <span
                          className={`truncate ${
                            revealed && homeWon
                              ? 'font-bold text-white'
                              : 'text-slate-400'
                          }`}
                        >
                          {am.homeShort}
                        </span>
                      </div>
                      <div className="col-span-2 text-center font-mono-code font-bold tabular-nums">
                        {revealed ? (
                          <span className="text-slate-100">
                            {am.homeGames}-{am.awayGames}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500">VS</span>
                        )}
                      </div>
                      <div className="col-span-5 flex items-center justify-end gap-1.5 min-w-0">
                        <span
                          className={`truncate ${
                            revealed && !homeWon
                              ? 'font-bold text-white'
                              : 'text-slate-400'
                          }`}
                        >
                          {am.awayShort}
                        </span>
                        <TeamBadge orgId={am.awayOrgId} size="xs" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: LIVE MATCH FEED + DETAIL PERTANDINGAN + LIVE KLASEMEN */}
          <div className="lg:col-span-7 order-1 lg:order-2 space-y-4">
            {/* LIVE BO3 MATCH CARD (EVOS 16-0 DETAIL PERTANDINGAN TIMELINE!) */}
            <section className="bg-[#0E1523] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono-code text-[11px]">
                  <span className="font-bold text-white uppercase">
                    WEEK {activeMatch.week} · LAGA {activeMatch.matchInWeek} DARI 2
                  </span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">Best of 3</span>
                  {inspectMatchIdx !== null && (
                    <button
                      type="button"
                      onClick={() => setInspectMatchIdx(null)}
                      className="ml-1 px-2 py-0.5 rounded bg-[#E11D48]/20 text-rose-300 text-[10px] font-bold hover:bg-[#E11D48]/30"
                    >
                      Kembali Live
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowMap2d((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                      showMap2d
                        ? 'border-sky-400/45 bg-sky-500/12 text-sky-300'
                        : 'border-white/10 bg-[#080D16] text-slate-400 hover:text-white'
                    }`}
                  >
                    <MapIcon className="w-3 h-3" aria-hidden="true" />
                    Peta 2D
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailOpen((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
                  >
                    Detail pertandingan
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        detailOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </div>

              {/* Big Centered Bo3 Scoreboard */}
              <div className="py-1 flex items-center justify-center gap-3 sm:gap-7">
                <div className="flex items-center gap-2 min-w-0 justify-end flex-1">
                  <span className="text-sm sm:text-base font-bold text-sky-300 truncate text-right">
                    {teamName}
                  </span>
                  {result.userOrgId ? (
                    <TeamBadge orgId={result.userOrgId} size="sm" />
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-[#E11D48] font-mono-code text-[10px] font-bold text-white shrink-0">
                      {teamTag}
                    </span>
                  )}
                </div>

                <div className="font-display text-5xl sm:text-6xl font-black text-white leading-none tabular-nums shrink-0 flex items-center gap-1.5">
                  <span
                    className={
                      currentBo3Score.u === 2 ? 'text-emerald-400' : 'text-white'
                    }
                  >
                    {currentBo3Score.u}
                  </span>
                  <span className="text-slate-600">-</span>
                  <span
                    className={
                      currentBo3Score.o === 2 ? 'text-rose-400' : 'text-white'
                    }
                  >
                    {currentBo3Score.o}
                  </span>
                </div>

                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <TeamBadge orgId={activeMatch.opponent.orgId} size="sm" />
                  <span className="text-sm sm:text-base font-bold text-white truncate">
                    {activeMatch.opponent.teamName}
                  </span>
                </div>
              </div>

              {/* EVOS-STYLE 2D SCHEMATIC VECTOR TACTICAL MINIMAP (SYNCED 1:1 WITH LIVE MATCH EVENTS!) */}
              {showMap2d && (
                <MinimapBoundary>
                <TacticalMinimap
                  teamName={teamName}
                  teamShort={teamTag}
                  opponentName={activeMatch.opponent.teamName}
                  opponentShort={activeMatch.opponent.short}
                  lineup={lineup}
                  opponentRoster={activeMatch.opponent.roster}
                  game={
                    visibleTimelineGames[visibleTimelineGames.length - 1]?.game
                  }
                  activeEvent={activeEvent}
                  eventIndex={
                    isViewingLiveMatch
                      ? cursor.eventIdx
                      : Math.max(
                          0,
                          (visibleTimelineGames[visibleTimelineGames.length - 1]
                            ?.events.length ?? 1) - 1,
                        )
                  }
                  isLive={isViewingLiveMatch}
                  paused={paused}
                  speedMode={speedMode}
                />
                </MinimapBoundary>
              )}

              {/* Crisp Active Event Highlight Banner (EVOS style, always 100% legible!) */}
              {activeEvent && (
                <div
                  className={`rounded-xl border px-3.5 py-3 flex flex-wrap items-center gap-2 ${
                    activeEvent.side === 'USER'
                      ? 'border-sky-400/45 bg-sky-500/[0.08]'
                      : 'border-[#F5B731]/50 bg-[#F5B731]/[0.07]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      activeEvent.side === 'USER'
                        ? 'bg-sky-400'
                        : 'bg-[#F5B731]'
                    }`}
                  />
                  <span className="font-mono-code text-xs text-slate-300 shrink-0 tabular-nums">
                    G{activeEvent.gameNumber} · {activeEvent.minute}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border font-mono-code text-[10px] font-bold uppercase shrink-0 ${EVENT_TAG_CLS[activeEvent.tag]}`}
                  >
                    {activeEvent.tag}
                  </span>
                  <span
                    className={`text-xs font-bold shrink-0 ${
                      activeEvent.side === 'USER'
                        ? 'text-sky-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {activeEvent.actorTeam}
                  </span>
                  <span className="text-xs font-medium text-white leading-relaxed">
                    {activeEvent.text}
                  </span>
                </div>
              )}

              {activeMatch.weekEvent && (
                <div className="pl-3 border-l-2 border-[#F5B731] text-xs text-amber-200/90">
                  {activeMatch.weekEvent}
                </div>
              )}

              {/* EVOS-STYLE LIVE CHRONOLOGICAL DETAIL PERTANDINGAN TIMELINE */}
              {detailOpen && visibleTimelineGames.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-white/10 max-h-[260px] overflow-y-auto pr-1">
                  {result.coach && (
                    <div className="flex flex-wrap items-center gap-2.5 pl-2.5 py-1.5 border-l-2 border-sky-400 bg-sky-500/[0.05] text-xs">
                      <span className="font-mono-code text-[10px] font-bold uppercase text-slate-400">
                        Coach
                      </span>
                      <span className="font-bold text-sky-300">
                        {result.coach.name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-200 font-mono-code text-[10px] font-bold">
                        {result.coachImpact &&
                        result.coachImpact.reuniPlayers.length > 0
                          ? 'Reuni'
                          : result.coach.traitTitle}
                      </span>
                      <span className="text-slate-300 text-[11px]">
                        {result.coachImpact &&
                        result.coachImpact.reuniPlayers.length > 0
                          ? `${result.coachImpact.reuniText} · ${result.coach.traitTitle}`
                          : result.coach.traitDesc}
                      </span>
                    </div>
                  )}
                  {visibleTimelineGames.map(({ game, events, done }) => (
                    <div key={game.gameNumber} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 pb-1">
                        <span className="font-display text-sm font-black tracking-wider text-slate-300 uppercase">
                          GAME {game.gameNumber}
                        </span>
                        {done && (
                          <span className="font-mono-code text-[10px] text-slate-400">
                            {game.duration} · Kill {game.userKills}-
                            {game.oppKills} · MVP{' '}
                            <strong className="text-white">{game.mvpIgn}</strong>
                          </span>
                        )}
                      </div>

                      <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                        {events.map((ev, eIdx) => {
                          const isUser = ev.side === 'USER';
                          return (
                            <div
                              key={`${game.gameNumber}-${eIdx}`}
                              className={`py-2 pl-2.5 pr-1 grid grid-cols-12 items-center gap-2 text-xs border-l-2 ${
                                ev.highlight
                                  ? 'border-[#F5B731]'
                                  : 'border-transparent'
                              }`}
                            >
                              <span className="col-span-2 font-mono-code text-[11px] font-bold text-slate-400 tabular-nums">
                                {ev.minute}
                              </span>
                              <span
                                className={`col-span-4 font-bold truncate ${
                                  isUser ? 'text-sky-300' : 'text-slate-200'
                                }`}
                              >
                                {ev.actorTeam}
                              </span>
                              <span
                                className={`col-span-6 leading-snug ${
                                  ev.tag === 'VICTORY'
                                    ? isUser
                                      ? 'font-bold text-emerald-300'
                                      : 'font-bold text-rose-300'
                                    : ev.highlight
                                      ? 'font-semibold text-[#F5B731]'
                                      : 'text-slate-300'
                                }`}
                              >
                                {ev.text}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 16-Match Clickable Progress Strip + Fan Hype */}
              <div className="pt-2 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
                <div className="grid grid-cols-8 sm:grid-cols-16 gap-1 flex-1">
                  {result.matches.map((m, idx) => {
                    const done = idx < completedCount;
                    const isCurrent = idx === activeDisplayIdx;
                    return (
                      <button
                        key={m.matchNumber}
                        type="button"
                        disabled={!done && !isCurrent}
                        onClick={() => done && setInspectMatchIdx(idx)}
                        title={
                          done
                            ? `W${m.week} vs ${m.opponent.teamName} (${m.userGames}-${m.oppGames})`
                            : `Match ${m.matchNumber} vs ${m.opponent.teamName}`
                        }
                        className={`h-7 rounded-md flex items-center justify-center font-mono-code text-[10px] font-bold border transition-colors ${
                          isCurrent
                            ? 'ring-1 ring-[#F5B731] border-[#F5B731] bg-[#141E30] text-white'
                            : !done
                              ? 'bg-[#080D16] border-white/8 text-slate-600'
                              : m.won
                                ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/30'
                                : 'bg-[#E11D48]/20 border-[#E11D48]/45 text-rose-300 hover:bg-[#E11D48]/30'
                        }`}
                      >
                        {done ? (m.won ? 'W' : 'L') : m.matchNumber}
                      </button>
                    );
                  })}
                </div>

                {liveFanHype !== null && (
                  <div className="flex items-center gap-2 font-mono-code text-[11px] shrink-0">
                    <span className="text-slate-400">Hype</span>
                    <span
                      className={`font-bold ${
                        liveFanHype >= 80
                          ? 'text-[#F5B731]'
                          : liveFanHype <= 35
                            ? 'text-rose-400'
                            : 'text-white'
                      }`}
                    >
                      {liveFanHype}%
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* LIVE UPDATING KLASEMEN MPL ID S18 */}
            <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 bg-[#0A101C] border-b border-white/10">
                <h3 className="font-display text-2xl font-black tracking-wide text-white uppercase leading-none">
                  Klasemen MPL ID S{result.leagueSeason}
                </h3>
                <span className="font-mono-code text-[10px] uppercase text-slate-400">
                  Top 2 Upper · Top 6 Playoffs
                </span>
              </div>

              <div className="divide-y divide-white/[0.06]">
                <div className="grid grid-cols-12 px-4 py-2 font-mono-code text-[10px] font-bold text-slate-400 uppercase bg-[#0A101C]">
                  <span className="col-span-1">#</span>
                  <span className="col-span-6">Tim</span>
                  <span className="col-span-2 text-center">W-L</span>
                  <span className="col-span-3 text-right">Game</span>
                </div>
                {liveStandings.map((row, idx) => {
                  const rank = idx + 1;
                  const isUpperCutoff = rank === 2;
                  const isPlayoffCutoff = rank === 6;
                  return (
                    <div key={row.id}>
                      <div
                        className={`grid grid-cols-12 items-center px-4 py-2.5 text-xs transition-colors ${
                          row.isUser
                            ? 'bg-sky-500/14 text-white font-bold'
                            : 'bg-[#0E1523] text-slate-200'
                        }`}
                      >
                        <span
                          className={`col-span-1 font-mono-code font-bold ${
                            rank <= 2
                              ? 'text-[#F5B731]'
                              : rank <= 6
                                ? 'text-emerald-400'
                                : 'text-slate-500'
                          }`}
                        >
                          {rank}
                        </span>
                        <div className="col-span-6 flex items-center gap-2 min-w-0 pr-1">
                          {row.orgId ? (
                            <TeamBadge orgId={row.orgId} size="xs" />
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-[#E11D48] text-white font-mono-code text-[9px] font-bold shrink-0">
                              {row.short}
                            </span>
                          )}
                          <span className="truncate">{row.name}</span>
                        </div>
                        <span className="col-span-2 text-center font-mono-code font-bold tabular-nums">
                          {row.wins}-{row.losses}
                        </span>
                        <span
                          className={`col-span-3 text-right font-mono-code font-bold tabular-nums ${
                            row.netGameWin > 0
                              ? 'text-emerald-400'
                              : row.netGameWin < 0
                                ? 'text-rose-400'
                                : 'text-slate-400'
                          }`}
                        >
                          {row.netGameWin > 0
                            ? `+${row.netGameWin}`
                            : row.netGameWin}{' '}
                          <span className="text-slate-500 font-normal">
                            ({row.gameWins}-{row.gameLosses})
                          </span>
                        </span>
                      </div>
                      {isUpperCutoff && (
                        <div className="border-t border-dashed border-[#F5B731]/30" />
                      )}
                      {isPlayoffCutoff && (
                        <div className="px-4 py-1 bg-[#1A1014] border-y border-[#E11D48]/35 text-center font-mono-code text-[9px] font-bold uppercase tracking-widest text-rose-400">
                          Batas Zona Playoffs (Top 6)
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* FULL MATCH HISTORY LOG (CLICK ANY MATCH TO INSPECT DETAIL PERTANDINGAN) */}
      {completedMatches.length > 0 && (
        <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-[#0A101C] border-b border-white/10">
            <h3 className="font-display text-2xl font-black tracking-wide text-white uppercase leading-none">
              Riwayat Pertandingan (Week 1-8)
            </h3>
            <span className="font-mono-code text-xs text-slate-400">
              {completedCount} / {totalMatches}
            </span>
          </div>

          <div className="divide-y divide-white/[0.06] max-h-[360px] overflow-y-auto">
            {[...completedMatches].reverse().map((m) => (
              <div
                key={m.matchNumber}
                onClick={() => setInspectMatchIdx(m.matchNumber - 1)}
                className={`px-4 py-3 flex items-start justify-between gap-4 cursor-pointer transition-colors ${
                  activeDisplayIdx === m.matchNumber - 1
                    ? 'bg-sky-500/10'
                    : 'hover:bg-white/[0.03]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-code text-[11px] text-slate-400">
                      W{m.week}.M{m.matchNumber}
                    </span>
                    <span
                      className={`font-mono-code text-[10px] font-bold uppercase ${
                        m.won ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {m.won ? 'WIN' : 'LOSS'}
                    </span>
                    <span className="text-xs text-slate-600">vs</span>
                    <TeamBadge orgId={m.opponent.orgId} size="xs" />
                    <span className="text-sm font-bold text-white">
                      {m.opponent.teamName}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {m.keyMoment}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`font-display text-3xl font-black leading-none tabular-nums ${
                      m.won ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {m.userGames}-{m.oppGames}
                  </div>
                  <div className="font-mono-code text-[10px] text-slate-400 mt-0.5">
                    MVP {m.mvpIgn}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

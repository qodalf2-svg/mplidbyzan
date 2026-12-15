import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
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
import type { DraftedSlot, EraId, Role, SeasonSimResult } from '../types';
import { ROLES } from '../types';
import { LiveMatchSimulator } from './LiveMatchSimulator';
import { PlayoffInternationalView } from './PlayoffInternationalView';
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
  const [revealedCount, setRevealedCount] = useState(0);
  const [speedMs, setSpeedMs] = useState<number>(340);
  const [copied, setCopied] = useState(false);
  const [playerName, setPlayerName] = useState('');
  const [savedState, setSavedState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [postStage, setPostStage] = useState<'REGULAR' | 'PLAYOFFS' | 'INTL_HUB' | InternationalTournamentId>('REGULAR');
  const [activeTactic, setActiveTactic] = useState<TacticId>('MACRO_CONTROL');
  const [playoffRes, setPlayoffRes] = useState<MplPlayoffResult | null>(null);
  const [intlResults, setIntlResults] = useState<Partial<Record<InternationalTournamentId, InternationalResult>>>({});
  const [liveRegMatchIdx, setLiveRegMatchIdx] = useState<number | null>(null);

  const evaluation = useMemo(() => evaluateTeam(lineup), [lineup]);
  const isFinished = revealedCount >= result.matches.length;
  const seedBase = `${teamName}-${result.wins}-${result.netGameWin}-${evaluation.finalRating}`;

  useEffect(() => {
    setRevealedCount(0);
    setSavedState('idle');
    setPostStage('REGULAR');
    setPlayoffRes(null);
    setIntlResults({});
  }, [result]);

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

  const runIntlWithTactic = (tourId: InternationalTournamentId, tactic: TacticId) => {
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

  useEffect(() => {
    if (isFinished) return;
    const timer = setTimeout(() => {
      setRevealedCount((c) => Math.min(result.matches.length, c + 1));
    }, speedMs);
    return () => clearTimeout(timer);
  }, [revealedCount, isFinished, speedMs, result.matches.length]);

  const revealedMatches = result.matches.slice(0, revealedCount);
  const liveWins = revealedMatches.filter((m) => m.won).length;
  const liveLosses = revealedMatches.filter((m) => !m.won).length;
  const liveGameWins = revealedMatches.reduce((s, m) => s + m.userGames, 0);
  const liveGameLosses = revealedMatches.reduce((s, m) => s + m.oppGames, 0);
  const liveDiff = liveGameWins - liveGameLosses;
  const stillUndefeated = liveLosses === 0 && revealedCount > 0;
  const diffCfg = DIFFICULTY_CONFIGS[result.difficulty] ?? DIFFICULTY_CONFIGS.normal;
  const liveFanHype = result.hardcoreReport
    ? (revealedMatches[revealedMatches.length - 1]?.fanHypeAfter ??
      result.hardcoreReport.initialFanHype)
    : null;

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
    <div className="space-y-6">
      {/* HERO BROADCAST SCOREBOARD */}
      <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
        {/* Top Ticker Bar */}
        <div className="px-5 py-2.5 border-b border-white/10 bg-[#0A101C] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 font-mono-code text-[11px]">
            <span className="font-bold uppercase tracking-wider text-white">
              {isFinished
                ? 'FINAL REGULAR SEASON'
                : `WEEK ${Math.min(8, Math.floor(revealedCount / 2) + 1)} / LIVE SIM`}
            </span>
            <span className="text-zinc-600">/</span>
            <span className="font-bold uppercase text-slate-400">
              {diffCfg.label}
            </span>
            {stillUndefeated && (
              <>
                <span className="text-zinc-600">/</span>
                <span className="font-bold uppercase text-[#F5B731]">
                  UNDEFEATED
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setLiveRegMatchIdx(
                  Math.min(result.matches.length - 1, Math.max(0, revealedCount - 1)),
                )
              }
              className="px-3 py-1 bg-[#F5B731] hover:bg-[#d4a738] text-zinc-950 font-mono-code text-[11px] font-bold"
            >
              Live 2D Match
            </button>
            {!isFinished && (
              <>
                <button
                  type="button"
                  onClick={() => setSpeedMs(340)}
                  className={`px-2.5 py-1 font-mono-code text-[11px] font-bold border ${
                    speedMs === 340
                      ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                      : 'bg-transparent text-slate-400 border-white/15 hover:text-white'
                  }`}
                >
                  1x
                </button>
                <button
                  type="button"
                  onClick={() => setSpeedMs(130)}
                  className={`px-2.5 py-1 font-mono-code text-[11px] font-bold border ${
                    speedMs === 130
                      ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                      : 'bg-transparent text-slate-400 border-white/15 hover:text-white'
                  }`}
                >
                  2x
                </button>
                <button
                  type="button"
                  onClick={() => setRevealedCount(result.matches.length)}
                  className="px-3 py-1 font-mono-code text-[11px] font-bold bg-[#E11D48] hover:bg-[#BE123C] text-white"
                >
                  Instan
                </button>
              </>
            )}
          </div>
        </div>

        {/* Main Team & W-L Scoreboard Row */}
        <div className="px-5 py-5 flex flex-wrap items-center justify-between gap-6">
          <div>
            <div className="font-mono-code text-xs font-bold text-slate-400">
              [{teamTag}] / RATING {evaluation.finalRating.toFixed(1)}
            </div>
            <h1 className="font-display text-5xl sm:text-6xl font-black tracking-wide text-white leading-none uppercase mt-1">
              {teamName}
            </h1>
          </div>

          <div className="flex items-center gap-6 sm:gap-8">
            <div className="text-right">
              <div className="font-mono-code text-[10px] uppercase text-slate-400">
                Match W-L
              </div>
              <div
                className={`font-display text-6xl font-black leading-none tabular-nums ${
                  liveLosses === 0 && revealedCount > 0
                    ? 'text-[#F5B731]'
                    : 'text-white'
                }`}
              >
                {liveWins}
                <span className="text-zinc-600 mx-1">-</span>
                {liveLosses}
              </div>
            </div>

            <div className="h-12 w-px bg-slate-800/80" />

            <div className="text-right">
              <div className="font-mono-code text-[10px] uppercase text-slate-400">
                Game Diff
              </div>
              <div
                className={`font-display text-4xl font-black leading-none tabular-nums ${
                  liveDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {liveDiff >= 0 ? `+${liveDiff}` : liveDiff}
              </div>
              <div className="font-mono-code text-[11px] text-slate-400 mt-1">
                {liveGameWins}W-{liveGameLosses}L
              </div>
            </div>

            {isFinished && (
              <>
                <div className="h-12 w-px bg-slate-800/80" />
                <div className="text-right">
                  <div className="font-mono-code text-[10px] uppercase text-slate-400">
                    Rank
                  </div>
                  <div className="font-display text-5xl font-black leading-none text-[#F5B731] tabular-nums">
                    #{result.userRank}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* 16-Match Result Strip */}
        <div className="px-5 py-3 border-t border-white/10 bg-[#0A101C] flex flex-wrap items-center justify-between gap-4">
          <div className="grid grid-cols-8 sm:grid-cols-16 gap-1 flex-1 max-w-2xl">
            {result.matches.map((m, idx) => {
              const shown = idx < revealedCount;
              return (
                <div
                  key={m.matchNumber}
                  title={
                    shown
                      ? `M${m.matchNumber}: vs ${m.opponent.teamName} S${m.opponent.season} (${m.userGames}-${m.oppGames})`
                      : `Match ${m.matchNumber}`
                  }
                  className={`h-7 flex items-center justify-center font-mono-code text-[11px] font-bold border ${
                    !shown
                      ? 'bg-[#0E1523] border-white/10 text-zinc-600'
                      : m.won
                        ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300'
                        : 'bg-[#E11D48]/20 border-[#E11D48]/50 text-rose-300'
                  }`}
                >
                  {shown ? (m.won ? 'W' : 'L') : m.matchNumber}
                </div>
              );
            })}
          </div>

          {liveFanHype !== null && (
            <div className="flex items-center gap-3 min-w-[230px]">
              <div className="text-right">
                <div className="font-mono-code text-[10px] uppercase text-slate-400">
                  Fan Hype
                </div>
                <div
                  className={`font-mono-code text-sm font-bold leading-none ${
                    liveFanHype >= 80
                      ? 'text-[#F5B731]'
                      : liveFanHype <= 35
                        ? 'text-rose-400'
                        : 'text-zinc-100'
                  }`}
                >
                  {liveFanHype}%
                </div>
              </div>
              <div className="flex-1">
                <div className="h-2 bg-slate-800/80 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      liveFanHype >= 80
                        ? 'bg-[#F5B731]'
                        : liveFanHype <= 35
                          ? 'bg-[#E11D48]'
                          : 'bg-zinc-200'
                    }`}
                    style={{ width: `${liveFanHype}%` }}
                  />
                </div>
                <div className="font-mono-code text-[9px] text-slate-400 mt-1">
                  {liveFanHype >= 80
                    ? 'Arena Buff +1.2'
                    : liveFanHype <= 35
                      ? '#CoachOut -1.8'
                      : 'Stabil'}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* LIVE 2D LAND OF DAWN MATCH MODAL/PANEL (REGULAR SEASON) */}
      {liveRegMatchIdx !== null && result.matches[liveRegMatchIdx] && (
        <LiveMatchSimulator
          stageTitle={`MPL ID Regular Season · Week ${result.matches[liveRegMatchIdx].week} Match ${result.matches[liveRegMatchIdx].matchNumber}`}
          teamName={teamName}
          teamTag={teamTag}
          lineup={lineup}
          opponentName={`${result.matches[liveRegMatchIdx].opponent.teamName} S${result.matches[liveRegMatchIdx].opponent.season}`}
          opponentShort={result.matches[liveRegMatchIdx].opponent.orgId}
          opponentOrgId={result.matches[liveRegMatchIdx].opponent.orgId}
          opponentRating={result.matches[liveRegMatchIdx].opponent.rating}
          opponentStar={result.matches[liveRegMatchIdx].opponent.starPlayer}
          onClose={() => setLiveRegMatchIdx(null)}
        />
      )}

      {/* POST-SEASON EDITORIAL BROADCAST REPORT */}
      {isFinished && (
        <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden animate-roll-reveal">
          {/* Verdict & Season MVP */}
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
                Hasil Akhir Musim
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

          {/* Starting 5 Broadcast Portrait Strip */}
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

          {/* Hardcore Manager Dossier (Flat Editorial Rows, No Nested Pink Cards) */}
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

              {/* 3 Mandates Ledger */}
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

          {/* Action Row */}
          <div className="px-5 py-3.5 bg-[#0A101C] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-transparent hover:bg-slate-800/80 text-slate-100 border border-white/15 text-xs font-bold uppercase tracking-wide transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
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
                    className="w-44 px-3 py-2.5 bg-[#080D16] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:border-[#F5B731] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveLeaderboard}
                    disabled={savedState !== 'idle'}
                    className={`px-4 py-2.5 text-xs font-bold uppercase tracking-wide transition-colors ${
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
                      className="px-3 py-2.5 text-xs font-bold text-slate-200 hover:text-white border border-white/15"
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
                  className="px-5 py-2.5 bg-[#F5B731] hover:bg-[#d4a738] text-zinc-950 text-xs font-extrabold uppercase tracking-wide transition-colors"
                >
                  Lanjut MPL ID Playoffs (Bo5/Bo7)
                </button>
              )}
              <button
                type="button"
                onClick={onPlayAgain}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase tracking-wide transition-colors"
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
              className="px-3.5 py-2 text-xs font-bold text-slate-200 border border-white/15 hover:text-white"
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

      {/* MATCH LEDGER + OFFICIAL STANDINGS TABLE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Match Ledger */}
        <section className="lg:col-span-7 bg-[#0E1523] border border-white/10">
          <div className="flex items-center justify-between px-4 py-3 bg-[#0A101C] border-b border-white/10">
            <h3 className="font-display text-2xl font-black tracking-wide text-white uppercase">
              Hasil Pertandingan (Week 1-8)
            </h3>
            <span className="font-mono-code text-xs text-slate-400">
              {revealedCount} / 16
            </span>
          </div>

          <div className="divide-y divide-white/[0.07] max-h-[540px] overflow-y-auto">
            {revealedMatches.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Memulai pekan pembuka Regular Season MPL ID...
              </div>
            ) : (
              [...revealedMatches].reverse().map((m) => (
                <div
                  key={m.matchNumber}
                  className="px-4 py-3 flex items-start justify-between gap-4 animate-match-pop hover:bg-[#17171D]"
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
                      <span className="text-xs text-zinc-600">vs</span>
                      <TeamBadge orgId={m.opponent.orgId} size="xs" />
                      <span className="text-sm font-bold text-white">
                        {m.opponent.teamName}{' '}
                        <span className="font-mono-code text-xs text-slate-400">
                          S{m.opponent.season}
                        </span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {m.keyMoment}
                    </p>
                    {m.weekEvent && (
                      <p className="mt-1.5 pl-2.5 border-l-2 border-[#F5B731] text-[11px] text-amber-200/90">
                        {m.weekEvent}
                      </p>
                    )}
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
                    {m.fanHypeDelta !== undefined && (
                      <div
                        className={`font-mono-code text-[10px] font-bold mt-0.5 ${
                          m.fanHypeDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        Hype {m.fanHypeDelta >= 0 ? `+${m.fanHypeDelta}` : m.fanHypeDelta}%
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Official Standings Table */}
        <section className="lg:col-span-5 bg-[#0E1523] border border-white/10">
          <div className="flex items-center justify-between px-4 py-3 bg-[#0A101C] border-b border-white/10">
            <h3 className="font-display text-2xl font-black tracking-wide text-white uppercase">
              Klasemen MPL ID
            </h3>
            <span className="font-mono-code text-[10px] uppercase text-slate-400">
              Top 6 Playoffs
            </span>
          </div>

          {!isFinished ? (
            <div className="py-12 px-4 text-center space-y-2">
              <div className="font-display text-4xl font-black text-white tabular-nums">
                {liveWins} - {liveLosses}
              </div>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Klasemen akhir 9 tim MPL ID tampil otomatis setelah 16 match selesai.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.07]">
              <div className="grid grid-cols-12 px-4 py-2 font-mono-code text-[10px] font-bold text-slate-400 uppercase bg-[#0A101C]">
                <span className="col-span-1">#</span>
                <span className="col-span-6">Tim</span>
                <span className="col-span-2 text-center">W-L</span>
                <span className="col-span-3 text-right">Diff</span>
              </div>
              {result.standings.map((row, idx) => {
                const rank = idx + 1;
                const isCutoff = rank === 6;
                return (
                  <div key={row.id}>
                    <div
                      className={`grid grid-cols-12 items-center px-4 py-2.5 text-xs ${
                        row.isUser
                          ? 'bg-[#E11D48]/14 text-white font-bold'
                          : 'bg-[#0E1523] text-slate-200'
                      }`}
                    >
                      <span
                        className={`col-span-1 font-mono-code font-bold ${
                          rank <= 2
                            ? 'text-[#F5B731]'
                            : rank <= 6
                              ? 'text-emerald-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {rank}
                      </span>
                      <div className="col-span-6 flex items-center gap-2 min-w-0 pr-1">
                        {row.orgId ? (
                          <TeamBadge orgId={row.orgId} size="xs" />
                        ) : (
                          <span className="px-1.5 py-0.5 bg-[#E11D48] text-white font-mono-code text-[9px] font-bold shrink-0">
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
                          row.netGameWin >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {row.netGameWin >= 0
                          ? `+${row.netGameWin}`
                          : row.netGameWin}{' '}
                        <span className="text-slate-400 font-normal">
                          ({row.gameWins}-{row.gameLosses})
                        </span>
                      </span>
                    </div>
                    {isCutoff && (
                      <div className="px-4 py-1 bg-[#1A1014] border-y border-[#E11D48]/40 text-center font-mono-code text-[9px] font-bold uppercase tracking-widest text-rose-400">
                        Batas Zona Playoffs (Top 6)
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

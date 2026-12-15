import { useEffect, useMemo, useState } from 'react';
import {
  INTERNATIONAL_TOURNAMENTS,
  TOURNAMENT_LOGO_MAP,
  type InternationalTournamentId,
} from '../data/internationalData';
import { getOrgLogo } from '../data/mediaAssets';
import { ORGS } from '../data/mplData';
import {
  COACH_TACTICS,
  type InternationalResult,
  type MplPlayoffResult,
  type SeriesResult,
  type TacticId,
} from '../engine/tournamentEngine';
import { formatBudget } from '../engine/gameEngine';
import type { DraftedSlot, OrgId, Role } from '../types';
import { ROLES } from '../types';
import { LiveMatchSimulator } from './LiveMatchSimulator';
import { PlayerAvatar, TeamBadge } from './TeamBadge';

interface PlayoffInternationalViewProps {
  kind: 'PLAYOFFS' | InternationalTournamentId;
  teamName: string;
  teamTag: string;
  userOrgId?: OrgId;
  lineup?: Record<Role, DraftedSlot>;
  playoffResult?: MplPlayoffResult;
  internationalResult?: InternationalResult;
  activeTactic?: TacticId;
  onChangeTactic?: (tactic: TacticId) => void;
  showPrize?: boolean;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

const TACTIC_LIST: TacticId[] = [
  'EARLY_SNOWBALL',
  'MACRO_CONTROL',
  'LATE_SCALING',
];

function OpponentLogo({
  logo,
  orgId,
  name,
  short,
  size = 'md',
}: {
  logo?: string;
  orgId?: OrgId;
  name: string;
  short: string;
  size?: 'sm' | 'md' | 'xl';
}) {
  const [err, setErr] = useState(false);

  const resolvedLogo = logo ?? (orgId ? getOrgLogo(orgId) : undefined);

  if (orgId && size !== 'xl') {
    return (
      <TeamBadge
        orgId={orgId}
        size={size === 'sm' ? 'xs' : 'md'}
      />
    );
  }

  const dims =
    size === 'xl'
      ? 'w-16 h-16 p-2'
      : size === 'sm'
        ? 'w-6 h-6 p-0.5'
        : 'w-10 h-10 p-1';
  const px = size === 'xl' ? 56 : size === 'sm' ? 20 : 32;

  if (resolvedLogo && !err) {
    return (
      <span
        className={`inline-flex items-center justify-center bg-[#141E30] border border-white/10 rounded-[2px] shrink-0 ${dims}`}
        title={name}
      >
        <img
          src={resolvedLogo}
          alt={name}
          width={px}
          height={px}
          onError={() => setErr(true)}
          className="w-full h-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center bg-[#181820] border border-white/15 font-mono-code font-bold text-[#F5B731] shrink-0 ${
        size === 'xl' ? 'w-16 h-16 text-sm' : 'px-2 py-1 text-[10px]'
      }`}
    >
      {short}
    </span>
  );
}

export function PlayoffInternationalView({
  kind,
  teamName,
  teamTag,
  userOrgId,
  lineup,
  playoffResult,
  internationalResult,
  activeTactic = 'MACRO_CONTROL',
  onChangeTactic,
  showPrize = false,
  primaryActionLabel,
  onPrimaryAction,
  secondaryActionLabel,
  onSecondaryAction,
}: PlayoffInternationalViewProps) {
  const seriesList: SeriesResult[] =
    kind === 'PLAYOFFS'
      ? (playoffResult?.series ?? [])
      : (internationalResult?.series ?? []);

  const [revealed, setRevealed] = useState(1);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [tourLogoErr, setTourLogoErr] = useState(false);
  const [liveSimOpen, setLiveSimOpen] = useState(false);

  useEffect(() => {
    const initial = Math.min(1, seriesList.length);
    setRevealed(initial);
    setFocusedIdx(0);
    setTourLogoErr(false);
    setLiveSimOpen(false);
  }, [kind, playoffResult, internationalResult, seriesList.length]);

  const isDone = revealed >= seriesList.length;
  const activeSeries: SeriesResult | undefined =
    seriesList[Math.min(focusedIdx, Math.max(0, revealed - 1))];

  const isChampion =
    (kind === 'PLAYOFFS' && playoffResult?.placement === 'CHAMPION') ||
    (kind !== 'PLAYOFFS' && internationalResult?.placement === 'CHAMPION');

  const isRunnerUp =
    (kind === 'PLAYOFFS' && playoffResult?.placement === 'RUNNER_UP') ||
    (kind !== 'PLAYOFFS' && internationalResult?.placement === 'RUNNER_UP');

  const tourMeta =
    kind === 'PLAYOFFS'
      ? null
      : INTERNATIONAL_TOURNAMENTS.find((t) => t.id === kind);

  const tournamentLogo = TOURNAMENT_LOGO_MAP[kind];
  const headerTag =
    kind === 'PLAYOFFS'
      ? 'MPL INDONESIA PLAYOFFS / BO5 & BO7'
      : `${tourMeta?.tier ?? 'GLOBAL'} STAGE / ${tourMeta?.venue ?? 'INTERNATIONAL'}`;

  const headerTitle =
    kind === 'PLAYOFFS'
      ? 'MPL ID PLAYOFFS'
      : (tourMeta?.name ?? internationalResult?.title ?? 'INTERNATIONAL STAGE');

  const verdictLabel =
    kind === 'PLAYOFFS'
      ? playoffResult?.placementLabel
      : internationalResult?.placementLabel;

  const prizeUnits =
    kind === 'PLAYOFFS'
      ? (playoffResult?.prizeUnits ?? 0)
      : (internationalResult?.prizeUnits ?? 0);

  const mvpIgn =
    kind === 'PLAYOFFS'
      ? playoffResult?.finalsMvp
      : internationalResult?.mvpIgn;

  // Resolve real player card for MVP portrait if MVP is on our roster
  const mvpSlot = useMemo(() => {
    if (!lineup || !mvpIgn) return null;
    for (const r of ROLES) {
      if (lineup[r].player.ign.toLowerCase() === mvpIgn.toLowerCase()) {
        return lineup[r];
      }
    }
    return lineup.JGL;
  }, [lineup, mvpIgn]);

  // Resolve primary org for user club badge
  const displayUserOrgId: OrgId | undefined = useMemo(() => {
    if (userOrgId) return userOrgId;
    if (!lineup) return undefined;
    const counts = new Map<OrgId, number>();
    for (const r of ROLES) {
      const id = lineup[r].player.orgId;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  }, [userOrgId, lineup]);

  const userAccent = displayUserOrgId ? ORGS[displayUserOrgId].primary : '#E11D48';

  const handleNextSeries = () => {
    const next = Math.min(seriesList.length, revealed + 1);
    setRevealed(next);
    setFocusedIdx(next - 1);
  };

  const handleFinishAll = () => {
    setRevealed(seriesList.length);
    setFocusedIdx(Math.max(0, seriesList.length - 1));
  };

  const matchupStatus = activeSeries
    ? COACH_TACTICS[activeTactic].counters === activeSeries.opponentPlaystyle
      ? {
          label: 'COUNTER AKTIF (+1.4)',
          cls: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10',
        }
      : COACH_TACTICS[activeSeries.opponentPlaystyle].counters === activeTactic
        ? {
            label: 'TERCOUNTER (-1.1)',
            cls: 'text-rose-400 border-rose-500/40 bg-rose-500/10',
          }
        : {
            label: 'MATCHUP SEIMBANG',
            cls: 'text-slate-200 border-white/15 bg-[#0A101C]',
          }
    : null;

  return (
    <div className="space-y-5 animate-roll-reveal">
      {/* 1. TOURNAMENT IDENTITY & ROAD-TO-TROPHY BRACKET STRIP */}
      <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
        {/* Top Broadcast Bar */}
        <div className="px-5 py-2.5 border-b border-white/10 bg-[#0A101C] flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono-code text-[11px] font-bold uppercase tracking-wider text-[#F5B731]">
            {headerTag}
          </div>
          {!isDone ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleNextSeries}
                className="px-3 py-1 bg-zinc-100 hover:bg-white text-zinc-950 font-mono-code text-[11px] font-bold"
              >
                Mainkan Seri Berikutnya ({revealed}/{seriesList.length})
              </button>
              <button
                type="button"
                onClick={handleFinishAll}
                className="px-3 py-1 bg-[#E11D48] hover:bg-[#BE123C] text-white font-mono-code text-[11px] font-bold"
              >
                Selesaikan Semua
              </button>
            </div>
          ) : (
            <span className="font-mono-code text-[10px] font-bold uppercase text-slate-400">
              {seriesList.length} Seri Selesai
            </span>
          )}
        </div>

        {/* Tournament Header Band */}
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-white/10">
          <div className="flex items-center gap-4">
            {!tourLogoErr && (
              <div className="w-14 h-14 p-1.5 bg-[#141E30] border border-white/10 flex items-center justify-center shrink-0">
                <img
                  src={tournamentLogo}
                  alt={headerTitle}
                  width={48}
                  height={48}
                  onError={() => setTourLogoErr(true)}
                  className="w-full h-full object-contain"
                />
              </div>
            )}
            <div>
              <h2 className="font-display text-4xl sm:text-5xl font-black text-white uppercase leading-none">
                {headerTitle}
              </h2>
              {tourMeta && (
                <p className="text-xs text-slate-400 mt-1">
                  {tourMeta.subtitle}
                </p>
              )}
            </div>
          </div>

          {isDone && verdictLabel && (
            <div className="flex items-center gap-4 pl-5 border-l border-white/10">
              {mvpSlot && (
                <PlayerAvatar
                  ign={mvpSlot.player.ign}
                  orgId={mvpSlot.player.orgId}
                  size="sm"
                  showOrgCorner
                />
              )}
              <div>
                <div className="font-mono-code text-[10px] uppercase text-slate-400">
                  Hasil Turnamen
                </div>
                <div
                  className={`font-display text-3xl font-black uppercase leading-none mt-0.5 ${
                    isChampion
                      ? 'text-[#F5B731]'
                      : isRunnerUp
                        ? 'text-emerald-400'
                        : 'text-slate-100'
                  }`}
                >
                  {verdictLabel}
                </div>
                {mvpIgn && (
                  <div className="font-mono-code text-[10px] text-slate-400 mt-0.5">
                    MVP: <span className="text-white font-bold">{mvpIgn}</span>
                    {showPrize && prizeUnits > 0 && (
                      <span className="text-[#F5B731] ml-2">
                        +{formatBudget(prizeUnits)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Horizontal Interactive Knockout Bracket Stepper */}
        <div
          className="grid bg-slate-800/80 gap-px"
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, seriesList.length)}, minmax(0, 1fr))`,
          }}
        >
          {seriesList.map((s, idx) => {
            const isVisible = idx < revealed;
            const isSelected = idx === focusedIdx && isVisible;
            return (
              <button
                key={s.id}
                type="button"
                disabled={!isVisible}
                onClick={() => isVisible && setFocusedIdx(idx)}
                className={`relative text-left px-3.5 py-3 transition-colors ${
                  !isVisible
                    ? 'bg-[#0D0D10] opacity-40'
                    : isSelected
                      ? 'bg-[#1B1B23]'
                      : 'bg-[#0E1523] hover:bg-[#141E30]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 font-mono-code text-[10px]">
                  <span className="text-slate-400 uppercase truncate">
                    {s.format} · {s.stageLabel.replace(/ (MPL ID|Internasional|Knockout|Decider)/gi, '')}
                  </span>
                  {isVisible && (
                    <span
                      className={`font-bold shrink-0 ${
                        s.won ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {s.userGames}-{s.oppGames}
                    </span>
                  )}
                </div>

                {isVisible ? (
                  <div className="flex items-center gap-2 mt-2">
                    <OpponentLogo
                      logo={s.opponentLogo}
                      orgId={s.opponentOrgId}
                      name={s.opponentName}
                      short={s.opponentShort}
                      size="sm"
                    />
                    <span className="text-xs font-bold text-white truncate">
                      {s.opponentName}
                    </span>
                  </div>
                ) : (
                  <div className="text-xs font-mono-code text-zinc-600 mt-2">
                    Terkunci
                  </div>
                )}

                {isSelected && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#F5B731]" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. LIVE 2D LAND OF DAWN SIMULATOR (WHEN OPEN) OR HEAD-TO-HEAD MATCH CENTER */}
      {liveSimOpen && activeSeries && lineup ? (
        <LiveMatchSimulator
          stageTitle={`${headerTitle} / ${activeSeries.stageLabel}`}
          teamName={teamName}
          teamTag={teamTag}
          userOrgId={displayUserOrgId}
          lineup={lineup}
          opponentName={activeSeries.opponentName}
          opponentShort={activeSeries.opponentShort}
          opponentLogo={activeSeries.opponentLogo}
          opponentOrgId={activeSeries.opponentOrgId}
          opponentRating={activeSeries.opponentRating}
          opponentStar={activeSeries.opponentStar}
          onClose={() => setLiveSimOpen(false)}
        />
      ) : activeSeries ? (
        <section className="bg-[#0E1523] border border-white/10 overflow-hidden">
          {/* Split Team-Color 2px Broadcast Hairline */}
          <div className="grid grid-cols-2 h-[2px]">
            <div style={{ backgroundColor: userAccent }} />
            <div className="bg-[#F5B731]" />
          </div>

          {/* Coach Tactical Bar */}
          {onChangeTactic && (
            <div className="px-5 py-2.5 border-b border-white/10 bg-[#0A101C] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono-code text-[10px] font-bold uppercase text-slate-400">
                  Taktik Coach:
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {TACTIC_LIST.map((tId) => {
                    const t = COACH_TACTICS[tId];
                    const active = activeTactic === tId;
                    return (
                      <button
                        key={tId}
                        type="button"
                        onClick={() => onChangeTactic(tId)}
                        className={`px-2.5 py-1 font-mono-code text-[10px] font-bold uppercase border transition-colors ${
                          active
                            ? 'bg-[#F5B731] text-zinc-950 border-[#F5B731]'
                            : 'bg-transparent text-slate-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {matchupStatus && (
                <div className="flex items-center gap-2 font-mono-code text-[10px]">
                  <span className="text-slate-400">
                    Gaya {activeSeries.opponentShort}:{' '}
                    <strong className="text-slate-100 uppercase">
                      {COACH_TACTICS[activeSeries.opponentPlaystyle].short}
                    </strong>
                  </span>
                  <span className={`px-2 py-0.5 font-bold border ${matchupStatus.cls}`}>
                    {matchupStatus.label}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* HEAD-TO-HEAD SCOREBOARD STAGE */}
          <div className="px-5 py-7 bg-[#14141A] border-b border-white/10">
            <div className="text-center font-mono-code text-[11px] font-bold uppercase tracking-widest text-slate-400 mb-5">
              {activeSeries.stageLabel} / {activeSeries.format} SERIES
            </div>

            <div className="grid grid-cols-1 md:grid-cols-11 items-center gap-5">
              {/* LEFT: OUR TEAM */}
              <div className="md:col-span-4 flex items-center md:justify-end gap-4">
                <div className="md:text-right min-w-0 order-2 md:order-1">
                  <div className="font-mono-code text-[10px] font-bold uppercase text-slate-400">
                    INDONESIA (ID) · [{teamTag}]
                  </div>
                  <div className="font-display text-3xl sm:text-4xl font-black text-white uppercase leading-none mt-1 truncate">
                    {teamName}
                  </div>
                  <div className="font-mono-code text-[10px] text-slate-400 mt-1">
                    Taktik: {COACH_TACTICS[activeTactic].label}
                  </div>
                </div>
                <div className="order-1 md:order-2 shrink-0">
                  {displayUserOrgId ? (
                    <OpponentLogo
                      logo={getOrgLogo(displayUserOrgId)}
                      name={ORGS[displayUserOrgId].name}
                      short={ORGS[displayUserOrgId].short}
                      size="xl"
                    />
                  ) : (
                    <div className="w-16 h-16 bg-[#E11D48] text-white font-display text-3xl font-black flex items-center justify-center">
                      {teamTag}
                    </div>
                  )}
                </div>
              </div>

              {/* CENTER: GIANT SCOREBOARD */}
              <div className="md:col-span-3 text-center space-y-2">
                <div className="flex items-center justify-center gap-3 font-display text-7xl font-black leading-none tabular-nums">
                  <span
                    className={
                      activeSeries.won ? 'text-emerald-400' : 'text-slate-200'
                    }
                  >
                    {activeSeries.userGames}
                  </span>
                  <span className="text-zinc-600 text-5xl">:</span>
                  <span
                    className={
                      !activeSeries.won ? 'text-rose-400' : 'text-slate-400'
                    }
                  >
                    {activeSeries.oppGames}
                  </span>
                </div>

                {/* Game-by-game strip */}
                <div className="flex items-center justify-center gap-1">
                  {activeSeries.gamesLog.map((g, i) => (
                    <span
                      key={i}
                      className={`w-7 h-5 inline-flex items-center justify-center font-mono-code text-[10px] font-bold border ${
                        g === 'W'
                          ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300'
                          : 'bg-[#E11D48]/20 border-[#E11D48]/50 text-rose-300'
                      }`}
                    >
                      G{i + 1}
                    </span>
                  ))}
                </div>
              </div>

              {/* RIGHT: OPPONENT TEAM */}
              <div className="md:col-span-4 flex items-center gap-4">
                <OpponentLogo
                  logo={activeSeries.opponentLogo}
                  orgId={activeSeries.opponentOrgId}
                  name={activeSeries.opponentName}
                  short={activeSeries.opponentShort}
                  size="xl"
                />
                <div className="min-w-0">
                  <div className="font-mono-code text-[10px] font-bold uppercase text-slate-400">
                    {activeSeries.opponentRegion ?? 'MPL INDONESIA'} · RTG{' '}
                    {activeSeries.opponentRating}
                  </div>
                  <div className="font-display text-3xl sm:text-4xl font-black text-white uppercase leading-none mt-1 truncate">
                    {activeSeries.opponentName}
                  </div>
                  <div className="font-mono-code text-[10px] text-slate-400 mt-1">
                    Star: {activeSeries.opponentStar}
                  </div>
                </div>
              </div>
            </div>

            <p className="text-center text-xs text-slate-200 mt-5 max-w-2xl mx-auto">
              {activeSeries.keyMoment}
            </p>
          </div>

          {/* GAME-BY-GAME BROADCAST TELEMETRY TABLE (ALWAYS VISIBLE FOR FEATURED SERIES) */}
          <div className="bg-[#0A101C]">
            <div className="grid grid-cols-12 px-5 py-2 border-b border-white/10 font-mono-code text-[10px] font-bold uppercase text-slate-400">
              <span className="col-span-2 sm:col-span-1">Game</span>
              <span className="col-span-2 sm:col-span-1">Hasil</span>
              <span className="col-span-2 sm:col-span-1 text-center">Kill</span>
              <span className="col-span-2 sm:col-span-1 text-center">Durasi</span>
              <span className="hidden sm:block sm:col-span-1 text-center">Lord</span>
              <span className="col-span-4 sm:col-span-2 text-right sm:text-center">Gold Diff</span>
              <span className="hidden sm:block sm:col-span-5">Highlight &amp; MVP</span>
            </div>

            <div className="divide-y divide-white/10/70">
              {activeSeries.games.map((g) => (
                <div
                  key={g.gameNumber}
                  className="grid grid-cols-12 items-center px-5 py-2.5 text-xs hover:bg-[#141E30]"
                >
                  <span className="col-span-2 sm:col-span-1 font-mono-code font-bold text-slate-200">
                    G{g.gameNumber}
                  </span>
                  <span
                    className={`col-span-2 sm:col-span-1 font-mono-code text-[10px] font-bold uppercase ${
                      g.won ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {g.won ? 'WIN' : 'LOSS'}
                  </span>
                  <span className="col-span-2 sm:col-span-1 text-center font-mono-code font-bold text-white tabular-nums">
                    {g.userKills}-{g.oppKills}
                  </span>
                  <span className="col-span-2 sm:col-span-1 text-center font-mono-code text-slate-400 tabular-nums">
                    {g.duration}
                  </span>
                  <span className="hidden sm:block sm:col-span-1 text-center font-mono-code text-slate-400 tabular-nums">
                    {g.userLords}-{g.oppLords}
                  </span>
                  <span
                    className={`col-span-4 sm:col-span-2 text-right sm:text-center font-mono-code font-bold tabular-nums ${
                      g.goldDiffK >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {g.goldDiffK >= 0 ? `+${g.goldDiffK}K` : `${g.goldDiffK}K`}
                  </span>
                  <span className="col-span-12 sm:col-span-5 text-[11px] text-slate-400 mt-1 sm:mt-0 truncate">
                    <strong className="text-slate-100">{g.mvpIgn}</strong>:{' '}
                    {g.note}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* BOTTOM ACTION BAR */}
          <div className="px-5 py-3.5 border-t border-white/10 bg-[#0E1523] flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono-code text-[11px] text-slate-400">
              Series MVP:{' '}
              <strong className="text-white">{activeSeries.mvpIgn}</strong>
              {!isDone && (
                <span className="text-slate-400 ml-3">
                  Klik "Mainkan Seri Berikutnya" di kanan atas untuk lanjut bracket.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {lineup && (
                <button
                  type="button"
                  onClick={() => setLiveSimOpen(true)}
                  className="px-4 py-2 bg-[#F5B731] hover:bg-[#d4a738] text-zinc-950 text-xs font-extrabold uppercase tracking-wide"
                >
                  Pimpin Live Match 2D (Land of Dawn)
                </button>
              )}
              {secondaryActionLabel && onSecondaryAction && (
                <button
                  type="button"
                  onClick={onSecondaryAction}
                  className="px-4 py-2 bg-transparent hover:bg-slate-800/80 text-slate-200 border border-white/15 text-xs font-bold uppercase tracking-wide"
                >
                  {secondaryActionLabel}
                </button>
              )}
              {isDone && primaryActionLabel && onPrimaryAction && (
                <button
                  type="button"
                  onClick={onPrimaryAction}
                  className="px-5 py-2 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase tracking-wide"
                >
                  {primaryActionLabel}
                </button>
              )}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

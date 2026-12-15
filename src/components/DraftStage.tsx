import { useEffect, useMemo, useState } from 'react';
import { Play, RefreshCw, Search, X } from 'lucide-react';
import { ALL_PLAYERS, getSeasonMeta, ORGS } from '../data/mplData';
import {
  calculatePlayerSalary,
  calculateRoleFit,
  DIFFICULTY_CONFIGS,
  evaluateTeam,
  formatBudget,
  generateDraftRolls,
  generateFanMandates,
  MIN_SLOT_RESERVE,
} from '../engine/gameEngine';
import type {
  DifficultyId,
  DraftedSlot,
  EraId,
  PlayerCard,
  Role,
  TeamSeasonRoster,
} from '../types';
import { ROLE_META, ROLES } from '../types';
import {
  BroadcastPortraitCard,
  PlacementPill,
  PlayerAvatar,
  PlayerBadge,
  TeamBadge,
} from './TeamBadge';

interface DraftStageProps {
  mode: 'solo' | 'daily' | 'room';
  era: EraId;
  difficulty?: DifficultyId;
  seed: string;
  dateKey?: string;
  roomCode?: string;
  defaultTeamName: string;
  defaultTeamTag: string;
  onChangeEra?: (era: EraId) => void;
  onChangeDifficulty?: (diff: DifficultyId) => void;
  onNewSoloSeed?: () => void;
  onCompleteDraft: (payload: {
    lineup: Record<Role, DraftedSlot>;
    teamName: string;
    teamTag: string;
    budgetSpent?: number;
  }) => void;
}

const ERA_OPTIONS: { id: EraId; label: string; sub: string }[] = [
  { id: 'all', label: 'All-Time', sub: 'S1-S18' },
  { id: 'classic', label: 'Classic', sub: 'S1-S6' },
  { id: 'golden', label: 'Golden', sub: 'S7-S12' },
  { id: 'modern', label: 'Modern', sub: 'S13-S18' },
];

const DIFFICULTY_TABS: { id: DifficultyId; code: string; name: string }[] = [
  { id: 'sandbox', code: '01', name: 'Mudah (Sandbox)' },
  { id: 'normal', code: '02', name: 'Sedang (Pro)' },
  { id: 'hardcore', code: '03', name: 'Sulit (Manager)' },
];

export function DraftStage({
  mode,
  era,
  difficulty = 'normal',
  seed,
  dateKey,
  roomCode,
  defaultTeamName,
  defaultTeamTag,
  onChangeEra,
  onChangeDifficulty,
  onNewSoloSeed,
  onCompleteDraft,
}: DraftStageProps) {
  const effectiveDiff: DifficultyId = mode === 'solo' ? difficulty : 'normal';
  const diffCfg = DIFFICULTY_CONFIGS[effectiveDiff];

  const rolls = useMemo(
    () =>
      generateDraftRolls(
        era,
        seed,
        effectiveDiff === 'sandbox' ? 40 : effectiveDiff === 'hardcore' ? 36 : 12,
      ),
    [era, seed, effectiveDiff],
  );

  const [lineup, setLineup] = useState<Partial<Record<Role, DraftedSlot>>>({});
  const [roundIndex, setRoundIndex] = useState(0);
  const [rerollsLeft, setRerollsLeft] = useState(
    mode === 'solo' ? diffCfg.rerolls : 0,
  );
  const [paidRerollsUsed, setPaidRerollsUsed] = useState(0);
  const [rerollOffset, setRerollOffset] = useState(0);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerCard | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  const [teamName, setTeamName] = useState(defaultTeamName);
  const [teamTag, setTeamTag] = useState(defaultTeamTag);

  const [sandboxPickerOpen, setSandboxPickerOpen] = useState(false);
  const [sandboxSearch, setSandboxSearch] = useState('');
  const [sandboxRoleFilter, setSandboxRoleFilter] = useState<Role | 'ALL'>('ALL');

  useEffect(() => {
    setLineup({});
    setRoundIndex(0);
    setRerollsLeft(mode === 'solo' ? DIFFICULTY_CONFIGS[effectiveDiff].rerolls : 0);
    setPaidRerollsUsed(0);
    setRerollOffset(0);
    setSelectedPlayer(null);
    setSandboxPickerOpen(false);
    setIsRolling(true);
    const t = setTimeout(() => setIsRolling(false), 180);
    return () => clearTimeout(t);
  }, [seed, era, mode, effectiveDiff]);

  const pickedCount = Object.keys(lineup).length;
  const isDraftComplete = pickedCount === 5;
  const currentRoster: TeamSeasonRoster | undefined =
    rolls[(roundIndex + rerollOffset) % rolls.length];
  const currentSeasonMeta = currentRoster
    ? getSeasonMeta(currentRoster.season)
    : undefined;

  const evaluation = useMemo(() => evaluateTeam(lineup), [lineup]);
  const fanMandates = useMemo(() => generateFanMandates(seed), [seed]);

  const draftedIgns = useMemo(
    () =>
      new Set(
        Object.values(lineup)
          .filter((s): s is DraftedSlot => Boolean(s))
          .map((s) => s.player.ign.toLowerCase()),
      ),
    [lineup],
  );

  const playerSalarySpent = useMemo(
    () =>
      Object.values(lineup)
        .filter((s): s is DraftedSlot => Boolean(s))
        .reduce((sum, s) => sum + calculatePlayerSalary(s.player), 0),
    [lineup],
  );
  const scoutSpent = paidRerollsUsed * diffCfg.rerollCost;
  const totalBudgetSpent = playerSalarySpent + scoutSpent;
  const budgetLimit = diffCfg.budgetLimit;
  const budgetRemaining =
    budgetLimit !== null ? Math.max(0, budgetLimit - totalBudgetSpent) : null;
  const slotsLeftAfterPick = Math.max(0, 5 - pickedCount - 1);
  const maxAffordableForNextPick =
    budgetRemaining !== null
      ? budgetRemaining - slotsLeftAfterPick * MIN_SLOT_RESERVE
      : Infinity;

  const openRoles = ROLES.filter((r) => !lineup[r]);

  const sandboxPlayers = useMemo(() => {
    if (!diffCfg.allowFreePick || !sandboxPickerOpen) return [];
    const q = sandboxSearch.trim().toLowerCase();
    return ALL_PLAYERS.filter((p) => {
      if (sandboxRoleFilter !== 'ALL' && p.role !== sandboxRoleFilter) return false;
      if (!q) return true;
      return (
        p.ign.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q) ||
        p.signatureHero.toLowerCase().includes(q) ||
        `s${p.season}` === q
      );
    })
      .sort((a, b) => b.ovr - a.ovr || b.season - a.season)
      .slice(0, 48);
  }, [diffCfg.allowFreePick, sandboxPickerOpen, sandboxSearch, sandboxRoleFilter]);

  const assignPlayerToSlot = (player: PlayerCard, slotRole: Role) => {
    if (lineup[slotRole] || isDraftComplete) return;
    if (draftedIgns.has(player.ign.toLowerCase())) return;

    if (budgetLimit !== null) {
      const salary = calculatePlayerSalary(player);
      if (salary > maxAffordableForNextPick) return;
    }

    const { fitType, effectiveOvr } = calculateRoleFit(
      player,
      slotRole,
      effectiveDiff,
    );
    const nextLineup: Partial<Record<Role, DraftedSlot>> = {
      ...lineup,
      [slotRole]: {
        slotRole,
        player,
        fitType,
        effectiveOvr,
        roundPicked: pickedCount + 1,
      },
    };
    setLineup(nextLineup);
    setSelectedPlayer(null);

    if (pickedCount + 1 < 5 && !sandboxPickerOpen) {
      setIsRolling(true);
      setRoundIndex((prev) => prev + 1);
      setTimeout(() => setIsRolling(false), 180);
    }
  };

  const removeSlot = (slotRole: Role) => {
    if (!diffCfg.allowRemoveSlot) return;
    setLineup((prev) => {
      const next = { ...prev };
      delete next[slotRole];
      return next;
    });
  };

  const allCurrentOverBudget =
    budgetLimit !== null &&
    currentRoster !== undefined &&
    currentRoster.players.every(
      (p) =>
        draftedIgns.has(p.ign.toLowerCase()) ||
        calculatePlayerSalary(p) > maxAffordableForNextPick,
    );

  const canPaidScoutReroll =
    effectiveDiff === 'hardcore' &&
    rerollsLeft <= 0 &&
    paidRerollsUsed < 3 &&
    budgetRemaining !== null &&
    budgetRemaining - diffCfg.rerollCost >= (5 - pickedCount) * MIN_SLOT_RESERVE;

  const handleReroll = () => {
    if (isDraftComplete) return;
    if (effectiveDiff === 'sandbox' || allCurrentOverBudget) {
      setRerollOffset((o) => o + 1);
      setSelectedPlayer(null);
      setIsRolling(true);
      setTimeout(() => setIsRolling(false), 180);
      return;
    }
    if (rerollsLeft > 0) {
      setRerollsLeft((r) => r - 1);
      setRerollOffset((o) => o + 1);
      setSelectedPlayer(null);
      setIsRolling(true);
      setTimeout(() => setIsRolling(false), 180);
      return;
    }
    if (canPaidScoutReroll) {
      setPaidRerollsUsed((u) => u + 1);
      setRerollOffset((o) => o + 1);
      setSelectedPlayer(null);
      setIsRolling(true);
      setTimeout(() => setIsRolling(false), 180);
    }
  };

  const handleReset = () => {
    if (mode === 'solo' && onNewSoloSeed) {
      onNewSoloSeed();
      return;
    }
    setLineup({});
    setRoundIndex(0);
    setRerollsLeft(mode === 'solo' ? diffCfg.rerolls : 0);
    setPaidRerollsUsed(0);
    setRerollOffset(0);
    setSelectedPlayer(null);
  };

  const handleLaunchSim = () => {
    if (!isDraftComplete) return;
    onCompleteDraft({
      lineup: lineup as Record<Role, DraftedSlot>,
      teamName: teamName.trim() || 'MPL DREAM SQUAD',
      teamTag: (teamTag.trim() || 'MPL').toUpperCase().slice(0, 4),
      budgetSpent: budgetLimit !== null ? totalBudgetSpent : 0,
    });
  };

  const champLegendCount = Object.values(lineup).filter(
    (s) =>
      s &&
      (s.player.badges?.includes('CHAMP') ||
        s.player.badges?.includes('LEGEND') ||
        s.player.badges?.includes('M-SERIES')),
  ).length;
  const allPrimarySoFar =
    pickedCount > 0 &&
    Object.values(lineup).every((s) => !s || s.fitType === 'PRIMARY');

  return (
    <div className="space-y-6">
      {/* Broadcast Mode & Control Bar (Flat Architectural Strip) */}
      <section className="bg-[#121216] border border-zinc-800">
        {mode === 'solo' && (
          <div className="grid grid-cols-1 md:grid-cols-3 border-b border-zinc-800 divide-y md:divide-y-0 md:divide-x divide-zinc-800">
            {DIFFICULTY_TABS.map((t) => {
              const cfg = DIFFICULTY_CONFIGS[t.id];
              const active = effectiveDiff === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeDifficulty?.(t.id)}
                  className={`relative text-left px-4 py-3.5 transition-colors ${
                    active
                      ? 'bg-[#191920] text-white'
                      : 'bg-[#121216] text-zinc-400 hover:bg-[#16161C] hover:text-zinc-200'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-code text-[11px] font-bold text-zinc-500">
                        {t.code}
                      </span>
                      <span className="font-display text-2xl font-black tracking-wide uppercase leading-none">
                        {t.name}
                      </span>
                    </div>
                    {active && (
                      <span className="font-mono-code text-[10px] font-bold uppercase text-[#E5B94C]">
                        Aktif
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1 leading-snug">
                    {cfg.tagline}
                  </p>
                  {active && (
                    <span
                      className="absolute inset-x-0 bottom-0 h-[2px]"
                      style={{
                        backgroundColor:
                          t.id === 'hardcore'
                            ? '#E11D48'
                            : t.id === 'normal'
                              ? '#E5B94C'
                              : '#10B981',
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Controls Row */}
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'daily' ? (
              <div className="text-xs font-semibold text-zinc-200">
                <span className="font-mono-code text-[#E5B94C] mr-2 uppercase">
                  DAILY {dateKey}
                </span>
                Seed harian terkunci, 0 reroll, mode Pro.
              </div>
            ) : mode === 'room' ? (
              <div className="text-xs font-semibold text-zinc-200">
                <span className="font-mono-code text-[#E5B94C] mr-2 uppercase">
                  ROOM {roomCode}
                </span>
                Draft tersinkronisasi untuk semua peserta.
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1">
                <span className="font-mono-code text-[10px] uppercase text-zinc-500 mr-1.5">
                  Era:
                </span>
                {ERA_OPTIONS.map((opt) => {
                  const active = era === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeEra?.(opt.id)}
                      className={`px-2.5 py-1.5 text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                          : 'bg-transparent text-zinc-400 border-zinc-800 hover:border-zinc-600 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}{' '}
                      <span
                        className={`font-mono-code text-[10px] ${
                          active ? 'text-zinc-600' : 'text-zinc-500'
                        }`}
                      >
                        {opt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Step Progress Bars */}
            <div
              className="hidden sm:flex items-center gap-1 mr-2"
              aria-label={`Pick ${pickedCount} dari 5`}
            >
              {[0, 1, 2, 3, 4].map((idx) => (
                <span
                  key={idx}
                  className={`h-1.5 transition-all ${
                    idx < pickedCount
                      ? 'w-5 bg-[#E5B94C]'
                      : idx === pickedCount && !isDraftComplete
                        ? 'w-6 bg-[#E11D48]'
                        : 'w-2.5 bg-zinc-800'
                  }`}
                />
              ))}
            </div>

            {diffCfg.allowFreePick && !isDraftComplete && (
              <button
                type="button"
                onClick={() => setSandboxPickerOpen((v) => !v)}
                className={`px-3 py-1.5 text-xs font-bold border transition-colors ${
                  sandboxPickerOpen
                    ? 'bg-emerald-500 text-zinc-950 border-emerald-400'
                    : 'bg-[#191920] text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/10'
                }`}
              >
                {sandboxPickerOpen ? 'Kembali ke Roll' : 'Pilih Bebas S1-S18'}
              </button>
            )}

            {mode === 'solo' && !isDraftComplete && !sandboxPickerOpen && (
              <button
                type="button"
                onClick={handleReroll}
                disabled={
                  effectiveDiff !== 'sandbox' &&
                  !allCurrentOverBudget &&
                  rerollsLeft <= 0 &&
                  !canPaidScoutReroll
                }
                className={`px-3 py-1.5 text-xs font-bold border transition-colors ${
                  effectiveDiff === 'sandbox' || allCurrentOverBudget
                    ? 'bg-[#191920] text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/10'
                    : rerollsLeft > 0
                      ? 'bg-[#191920] text-[#E5B94C] border-[#E5B94C]/40 hover:bg-[#E5B94C]/10'
                      : canPaidScoutReroll
                        ? 'bg-[#191920] text-rose-300 border-rose-500/40 hover:bg-rose-500/10'
                        : 'bg-zinc-900/50 text-zinc-600 border-zinc-800'
                }`}
              >
                {effectiveDiff === 'sandbox'
                  ? 'Reroll Bebas'
                  : allCurrentOverBudget
                    ? 'Scout Darurat (Gratis)'
                    : rerollsLeft > 0
                      ? `Reroll (${rerollsLeft})`
                      : canPaidScoutReroll
                        ? `Scout (-${formatBudget(diffCfg.rerollCost)})`
                        : 'Reroll Habis'}
              </button>
            )}

            {mode !== 'room' && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-transparent text-zinc-300 border border-zinc-700 hover:border-zinc-500 hover:text-white transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                {mode === 'solo' ? 'Acak Baru' : 'Ulang Draft'}
              </button>
            )}
          </div>
        </div>

        {/* Integrated Hardcore Salary Cap Bar */}
        {budgetLimit !== null && budgetRemaining !== null && (
          <div className="px-4 py-2.5 border-t border-zinc-800 bg-[#0E0E12] flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="font-mono-code font-bold uppercase text-rose-400 tracking-wider">
                Salary Cap
              </span>
              <span className="text-zinc-400">
                Terpakai{' '}
                <strong className="font-mono-code text-zinc-100">
                  {formatBudget(totalBudgetSpent)}
                </strong>{' '}
                / {formatBudget(budgetLimit)}
              </span>
              <span className="text-zinc-500 hidden sm:inline">
                Sisa budget dikonversi menjadi Bonus Bootcamp.
              </span>
            </div>

            <div className="flex items-center gap-3 min-w-[200px]">
              <span
                className={`font-mono-code text-xs font-bold ${
                  budgetRemaining < 85
                    ? 'text-rose-400'
                    : budgetRemaining < 160
                      ? 'text-[#E5B94C]'
                      : 'text-emerald-400'
                }`}
              >
                Sisa {formatBudget(budgetRemaining)}
              </span>
              <div className="flex-1 h-1.5 bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    budgetRemaining < 85
                      ? 'bg-[#E11D48]'
                      : budgetRemaining < 160
                        ? 'bg-[#E5B94C]'
                        : 'bg-emerald-500'
                  }`}
                  style={{
                    width: `${Math.max(4, Math.round((budgetRemaining / budgetLimit) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Main 2-Column Editorial Draft Desk */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Starting 5 Sheet + Metrics + Hardcore Mandates */}
        <div className="lg:col-span-5 space-y-5">
          <section className="bg-[#121216] border border-zinc-800">
            <div className="flex items-end justify-between px-4 py-3.5 border-b border-zinc-800">
              <div>
                <h1 className="font-display text-3xl font-black tracking-wide text-white leading-none uppercase">
                  Starting 5 Roster
                </h1>
                <p className="text-xs text-zinc-400 mt-1">
                  {isDraftComplete
                    ? '5 slot penuh. Siap turun di Regular Season.'
                    : selectedPlayer
                      ? `Pilih slot kosong untuk ${selectedPlayer.ign}`
                      : `Butuh ${5 - pickedCount} pemain lagi.`}
                </p>
              </div>
              <div className="text-right">
                <div className="font-mono-code text-[10px] uppercase text-zinc-500">
                  Rating Tim
                </div>
                <div className="font-display text-4xl font-black leading-none text-[#E5B94C] tabular-nums">
                  {evaluation.finalRating > 0
                    ? evaluation.finalRating.toFixed(1)
                    : '--'}
                </div>
              </div>
            </div>

            {/* 5 Structured Role Rows */}
            <div className="divide-y divide-zinc-800/80">
              {ROLES.map((role) => {
                const slot = lineup[role];
                const meta = ROLE_META[role];
                const preview =
                  !slot && selectedPlayer
                    ? calculateRoleFit(selectedPlayer, role, effectiveDiff)
                    : null;

                if (slot) {
                  const salary = calculatePlayerSalary(slot.player);
                  return (
                    <div
                      key={role}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#15151B]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono-code w-10 text-[11px] font-bold text-zinc-400 shrink-0">
                          {role}
                        </span>
                        <PlayerAvatar
                          ign={slot.player.ign}
                          orgId={slot.player.orgId}
                          size="sm"
                          showOrgCorner
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-sm text-white truncate">
                              {slot.player.ign}
                            </span>
                            <span className="font-mono-code text-[11px] text-zinc-500 shrink-0">
                              {ORGS[slot.player.orgId].short} S{slot.player.season}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-zinc-400 mt-0.5">
                            <span className="truncate">
                              {slot.player.signatureHero}
                            </span>
                            {budgetLimit !== null && (
                              <span className="font-mono-code text-[10px] text-[#E5B94C]">
                                {formatBudget(salary)}
                              </span>
                            )}
                            {slot.fitType !== 'PRIMARY' && (
                              <span
                                className={
                                  slot.fitType === 'FLEX'
                                    ? 'text-zinc-300 font-semibold'
                                    : 'text-rose-400 font-semibold'
                                }
                              >
                                {slot.fitType}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-display text-3xl font-black leading-none text-white tabular-nums">
                          {slot.effectiveOvr}
                        </span>
                        {diffCfg.allowRemoveSlot && (
                          <button
                            type="button"
                            onClick={() => removeSlot(role)}
                            aria-label={`Lepas ${slot.player.ign}`}
                            className="p-1 text-zinc-500 hover:text-rose-400 transition-colors"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }

                return (
                  <button
                    key={role}
                    type="button"
                    disabled={!selectedPlayer}
                    onClick={() =>
                      selectedPlayer && assignPlayerToSlot(selectedPlayer, role)
                    }
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                      selectedPlayer
                        ? preview?.fitType === 'PRIMARY'
                          ? 'bg-emerald-500/10 hover:bg-emerald-500/18'
                          : preview?.fitType === 'FLEX'
                            ? 'bg-zinc-800/80 hover:bg-zinc-800'
                            : 'bg-rose-500/8 hover:bg-rose-500/15'
                        : 'bg-[#121216]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-code w-10 text-[11px] font-bold text-zinc-500 shrink-0">
                        {role}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-zinc-300 truncate">
                          {selectedPlayer
                            ? `Pasang ${selectedPlayer.ign} di ${meta.label}`
                            : meta.label}
                        </div>
                        <div className="text-[11px] text-zinc-500 truncate">
                          {selectedPlayer && preview
                            ? preview.fitType === 'PRIMARY'
                              ? 'Role utama (100%)'
                              : preview.fitType === 'FLEX'
                                ? `Flex (${Math.round(diffCfg.flexMultiplier * 100)}%)`
                                : `Off-role (${Math.round(diffCfg.offRoleMultiplier * 100)}%)`
                            : meta.description}
                        </div>
                      </div>
                    </div>

                    {selectedPlayer && preview ? (
                      <div className="text-right shrink-0">
                        <span
                          className={`font-display text-2xl font-black leading-none tabular-nums ${
                            preview.fitType === 'PRIMARY'
                              ? 'text-emerald-400'
                              : preview.fitType === 'FLEX'
                                ? 'text-zinc-200'
                                : 'text-rose-400'
                          }`}
                        >
                          {preview.effectiveOvr}
                        </span>
                      </div>
                    ) : (
                      <span className="font-mono-code text-[10px] uppercase text-zinc-600 shrink-0">
                        Kosong
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Flat Editorial Metrics Bar */}
            <div className="grid grid-cols-3 border-t border-zinc-800 divide-x divide-zinc-800 bg-[#0E0E12]">
              <div className="px-3 py-2.5 text-center">
                <div className="font-mono-code text-[10px] uppercase text-zinc-500">
                  Base OVR
                </div>
                <div className="font-display text-2xl font-black text-white tabular-nums leading-tight">
                  {evaluation.baseOvr > 0 ? evaluation.baseOvr.toFixed(1) : '--'}
                </div>
              </div>
              <div className="px-3 py-2.5 text-center">
                <div className="font-mono-code text-[10px] uppercase text-zinc-500">
                  Sinergi
                </div>
                <div className="font-display text-2xl font-black text-emerald-400 tabular-nums leading-tight">
                  +{evaluation.synergyTotal.toFixed(1)}
                </div>
              </div>
              <div className="px-3 py-2.5 text-center">
                <div className="font-mono-code text-[10px] uppercase text-zinc-500">
                  Win Rate
                </div>
                <div className="font-display text-2xl font-black text-[#E5B94C] tabular-nums leading-tight">
                  {pickedCount > 0 ? `${evaluation.projectedWinRate}%` : '--'}
                </div>
              </div>
            </div>

            {/* Synergies & Phase Power */}
            <div className="px-4 py-3 border-t border-zinc-800 space-y-3 bg-[#101014]">
              {evaluation.synergies.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {evaluation.synergies.map((syn) => (
                    <span
                      key={syn.id}
                      title={syn.detail}
                      className="px-2 py-0.5 text-[11px] font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 rounded-[2px]"
                    >
                      {syn.label} +{syn.bonus.toFixed(1)}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-500">
                  Gabungkan pemain satu klub, satu season, atau juara MPL ID untuk mengaktifkan bonus sinergi.
                </p>
              )}

              {pickedCount > 0 && (
                <div className="grid grid-cols-4 gap-3 pt-1">
                  {(
                    [
                      ['Early', evaluation.powerBreakdown.early],
                      ['Mid', evaluation.powerBreakdown.mid],
                      ['Late', evaluation.powerBreakdown.late],
                      ['Clutch', evaluation.powerBreakdown.clutch],
                    ] as const
                  ).map(([label, val]) => (
                    <div key={label}>
                      <div className="flex items-center justify-between font-mono-code text-[10px] text-zinc-400 mb-1">
                        <span>{label}</span>
                        <span className="font-bold text-zinc-200">{val}</span>
                      </div>
                      <div className="h-1 bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full bg-zinc-200"
                          style={{ width: `${Math.min(100, val)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Hardcore Mandates Ledger (Flat Architectural List) */}
          {diffCfg.hasFanSystem && (
            <section className="bg-[#121216] border border-zinc-800">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800 bg-[#0E0E12]">
                <h2 className="font-display text-xl font-black tracking-wide text-white uppercase">
                  Mandat Fans &amp; Manajemen
                </h2>
                <span className="font-mono-code text-[10px] font-bold uppercase text-rose-400">
                  3 Target Musim
                </span>
              </div>
              <div className="divide-y divide-zinc-800/80">
                {fanMandates.map((m) => {
                  let liveStatus: 'met' | 'pending' = 'pending';
                  if (m.id === 'synergy' && evaluation.synergyTotal >= 3.5) {
                    liveStatus = 'met';
                  } else if (m.id === 'champions' && champLegendCount >= 2) {
                    liveStatus = 'met';
                  } else if (
                    m.id === 'discipline' &&
                    isDraftComplete &&
                    allPrimarySoFar
                  ) {
                    liveStatus = 'met';
                  }
                  return (
                    <div key={m.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-zinc-100">
                          {m.title}
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-0.5">
                          {m.description}
                        </p>
                      </div>
                      <span
                        className={`font-mono-code text-[10px] font-bold uppercase shrink-0 ${
                          liveStatus === 'met'
                            ? 'text-emerald-400'
                            : 'text-zinc-500'
                        }`}
                      >
                        {liveStatus === 'met' ? 'TERPENUHI' : 'WAJIB'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN: Launch Panel / Sandbox Picker / Active Roll */}
        <div className="lg:col-span-7">
          {isDraftComplete ? (
            <section className="bg-[#121216] border border-zinc-800 animate-roll-reveal">
              <div className="px-5 py-4 border-b border-zinc-800 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="font-mono-code text-[11px] font-bold uppercase text-[#E5B94C]">
                    Skuad Terkunci / {diffCfg.label}
                  </div>
                  <h2 className="font-display text-4xl font-black tracking-wide text-white leading-none uppercase mt-1">
                    Siap Turun di 16 Match Regular Season
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1.5 max-w-lg">
                    {effectiveDiff === 'hardcore'
                      ? `Budget terpakai ${formatBudget(totalBudgetSpent)} dari ${formatBudget(budgetLimit ?? 465)}. Jaga Fan Hype dan penuhi 3 mandat musim untuk mengamankan kontrak.`
                      : effectiveDiff === 'sandbox'
                        ? 'Mode Sandbox aktif. Klik tanda silang di panel kiri jika masih ingin menukar pemain, atau langsung mulai simulasi.'
                        : 'Format Double Round Robin (Week 1 sampai Week 8) melawan 8 tim MPL ID. Target tertinggi: 16-0 tanpa kekalahan.'}
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-mono-code text-[10px] uppercase text-zinc-500">
                    Total Rating
                  </div>
                  <div className="font-display text-5xl font-black text-[#E5B94C] leading-none tabular-nums">
                    {evaluation.finalRating.toFixed(1)}
                  </div>
                </div>
              </div>

              {/* 5-Player Starting Lineup Portrait Preview */}
              <div className="p-4 border-b border-zinc-800 bg-[#0E0E12]">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {ROLES.map((role) => {
                    const s = lineup[role]!;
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

              <div className="p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="team-name-input"
                      className="block font-mono-code text-[10px] uppercase text-zinc-400 mb-1.5"
                    >
                      Nama Tim
                    </label>
                    <input
                      id="team-name-input"
                      type="text"
                      maxLength={28}
                      value={teamName}
                      onChange={(e) => setTeamName(e.target.value)}
                      placeholder="Nama tim kamu"
                      className="w-full px-3.5 py-2.5 bg-[#0B0B0D] border border-zinc-700 text-sm font-semibold text-white placeholder:text-zinc-600 focus:border-[#E11D48] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="team-tag-input"
                      className="block font-mono-code text-[10px] uppercase text-zinc-400 mb-1.5"
                    >
                      Tag (2-4 Huruf)
                    </label>
                    <input
                      id="team-tag-input"
                      type="text"
                      maxLength={4}
                      value={teamTag}
                      onChange={(e) => setTeamTag(e.target.value.toUpperCase())}
                      placeholder="MPL"
                      className="w-full px-3.5 py-2.5 bg-[#0B0B0D] border border-zinc-700 text-sm font-mono-code font-bold uppercase text-white placeholder:text-zinc-600 focus:border-[#E11D48] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleLaunchSim}
                    className="flex-1 min-w-[220px] inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#E11D48] hover:bg-[#BE123C] text-white font-display text-2xl font-black tracking-wider uppercase transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    Mulai Simulasi Regular Season (16 Match)
                  </button>
                  {mode !== 'room' && (
                    <button
                      type="button"
                      onClick={handleReset}
                      className="px-4 py-3.5 bg-transparent hover:bg-zinc-800/70 text-zinc-300 text-xs font-bold uppercase tracking-wide border border-zinc-700 transition-colors"
                    >
                      Draft Ulang
                    </button>
                  )}
                </div>
              </div>
            </section>
          ) : diffCfg.allowFreePick && sandboxPickerOpen ? (
            /* SANDBOX FREE PLAYER PICKER */
            <section className="bg-[#121216] border border-zinc-800 animate-roll-reveal">
              <div className="px-5 py-4 border-b border-zinc-800 space-y-3 bg-[#0E0E12]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-mono-code text-[10px] font-bold uppercase text-emerald-400">
                      Sandbox Free Pick / 548 Kartu S1-S18
                    </div>
                    <h2 className="font-display text-3xl font-black text-white uppercase leading-none mt-0.5">
                      Cari &amp; Pasang Pemain Bebas
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSandboxPickerOpen(false)}
                    className="text-xs font-semibold text-zinc-300 hover:text-white px-3 py-1.5 border border-zinc-700"
                  >
                    Tutup
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search
                      className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={sandboxSearch}
                      onChange={(e) => setSandboxSearch(e.target.value)}
                      placeholder="Cari IGN, klub, hero, atau S4/S14..."
                      aria-label="Cari pemain Sandbox"
                      className="w-full pl-9 pr-3 py-2 bg-[#0B0B0D] border border-zinc-700 text-xs text-white placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    {(['ALL', ...ROLES] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setSandboxRoleFilter(r)}
                        className={`px-2.5 py-1.5 text-[11px] font-mono-code font-bold border transition-colors ${
                          sandboxRoleFilter === r
                            ? 'bg-emerald-500 text-zinc-950 border-emerald-500'
                            : 'bg-transparent text-zinc-400 border-zinc-800 hover:text-white'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="max-h-[540px] overflow-y-auto divide-y divide-zinc-800/80">
                {sandboxPlayers.map((player) => {
                  const isDuplicate = draftedIgns.has(player.ign.toLowerCase());
                  const primaryOpen = !lineup[player.role];
                  return (
                    <div
                      key={player.id}
                      className={`flex items-center justify-between gap-3 px-4 py-2.5 ${
                        isDuplicate
                          ? 'opacity-40 bg-[#0D0D10]'
                          : 'hover:bg-[#18181E]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          ign={player.ign}
                          orgId={player.orgId}
                          size="sm"
                          showOrgCorner
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono-code text-[10px] font-bold text-zinc-400">
                              {player.role}
                            </span>
                            <span className="font-bold text-sm text-white">
                              {player.ign}
                            </span>
                            <span className="font-mono-code text-[11px] text-zinc-500">
                              {ORGS[player.orgId].short} S{player.season}
                            </span>
                            <span className="font-display text-2xl font-black text-[#E5B94C] leading-none">
                              {player.ovr}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-400 truncate">
                            {player.teamName} / {player.signatureHero}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isDuplicate ? (
                          <span className="font-mono-code text-[10px] uppercase text-zinc-500">
                            Terpasang
                          </span>
                        ) : primaryOpen ? (
                          <button
                            type="button"
                            onClick={() => assignPlayerToSlot(player, player.role)}
                            className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold"
                          >
                            + {player.role}
                          </button>
                        ) : openRoles.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => assignPlayerToSlot(player, openRoles[0])}
                            className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold"
                          >
                            + {openRoles[0]}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : currentRoster && currentSeasonMeta ? (
            <section
              key={`${currentRoster.id}-${rerollOffset}`}
              className={`bg-[#121216] border border-zinc-800 transition-opacity ${
                isRolling ? 'opacity-50' : 'animate-roll-reveal'
              }`}
            >
              {/* Team × Season Broadcast Header */}
              <div className="px-5 py-4 border-b border-zinc-800 bg-[#15151B]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 bg-[#E11D48] text-white font-mono-code text-[11px] font-bold">
                      PICK {pickedCount + 1}/5
                    </span>
                    <span className="font-mono-code text-xs font-semibold text-zinc-300">
                      MPL ID SEASON {currentRoster.season} ({currentSeasonMeta.year})
                    </span>
                    <PlacementPill placement={currentRoster.placement} />
                  </div>
                  <span className="text-[11px] text-zinc-500">
                    Pilih 1 pemain dari roster ini
                  </span>
                </div>

                <div className="flex items-center gap-3.5">
                  <TeamBadge orgId={currentRoster.orgId} size="lg" />
                  <div className="min-w-0">
                    <h2 className="font-display text-4xl font-black tracking-wide text-white leading-none uppercase">
                      {currentRoster.teamName}
                    </h2>
                    <p className="text-xs text-zinc-400 mt-1 line-clamp-1">
                      {currentSeasonMeta.headline}
                    </p>
                  </div>
                </div>
              </div>

              {/* Emergency Scout Banner */}
              {allCurrentOverBudget && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-zinc-800 bg-[#1A1610] text-xs text-amber-200">
                  <span>
                    Seluruh pemain di roster ini melebihi sisa budget. Gunakan Scout Darurat gratis.
                  </span>
                  <button
                    type="button"
                    onClick={handleReroll}
                    className="px-3 py-1.5 bg-[#E5B94C] hover:bg-[#d4a738] text-zinc-950 font-bold shrink-0"
                  >
                    Scout Darurat (Gratis)
                  </button>
                </div>
              )}

              {/* 5 Players Structured Broadcast List */}
              <div className="divide-y divide-zinc-800/80">
                {currentRoster.players.map((player) => {
                  const isDuplicate = draftedIgns.has(player.ign.toLowerCase());
                  const salary = calculatePlayerSalary(player);
                  const overBudget =
                    budgetLimit !== null && salary > maxAffordableForNextPick;
                  const disabled = isDuplicate || overBudget;
                  const primaryOpen = !lineup[player.role];
                  const isSelected = selectedPlayer?.id === player.id;
                  const flexOpen = player.flexRoles?.find((r) => !lineup[r]);

                  return (
                    <div
                      key={player.id}
                      onClick={() => {
                        if (disabled) return;
                        setSelectedPlayer(isSelected ? null : player);
                      }}
                      className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3 transition-colors ${
                        disabled
                          ? 'bg-[#0E0E12] opacity-45 cursor-not-allowed'
                          : isSelected
                            ? 'bg-[#1D1D26] cursor-pointer'
                            : 'bg-[#121216] hover:bg-[#17171E] cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <PlayerAvatar
                          ign={player.ign}
                          orgId={player.orgId}
                          size="md"
                          showOrgCorner
                        />

                        <div className="w-10 text-center shrink-0">
                          <div
                            className={`font-display text-3xl font-black leading-none tabular-nums ${
                              player.ovr >= 95
                                ? 'text-[#E5B94C]'
                                : 'text-white'
                            }`}
                          >
                            {player.ovr}
                          </div>
                          <div className="font-mono-code text-[9px] text-zinc-500">
                            OVR
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-code text-[10px] font-bold px-1.5 py-0.5 bg-zinc-800 text-zinc-200 rounded-[2px]">
                              {player.role}
                            </span>
                            <span className="font-bold text-base text-white">
                              {player.ign}
                            </span>
                            {budgetLimit !== null && (
                              <span
                                className={`font-mono-code text-[11px] font-bold ${
                                  overBudget
                                    ? 'text-rose-400 line-through'
                                    : 'text-[#E5B94C]'
                                }`}
                              >
                                {formatBudget(salary)}
                              </span>
                            )}
                            {player.flexRoles && player.flexRoles.length > 0 && (
                              <span className="font-mono-code text-[10px] text-zinc-400">
                                Flex: {player.flexRoles.join('/')}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-xs text-zinc-400">
                              Hero: <span className="text-zinc-200">{player.signatureHero}</span>
                            </span>
                            {player.badges?.map((b) => (
                              <PlayerBadge key={b} badge={b} />
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Right Action Button */}
                      <div
                        className="flex items-center gap-2 ml-auto shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {isDuplicate ? (
                          <span className="font-mono-code text-[11px] text-zinc-500">
                            Di Roster
                          </span>
                        ) : overBudget ? (
                          <span className="font-mono-code text-[11px] font-bold text-rose-400">
                            Over Budget
                          </span>
                        ) : primaryOpen ? (
                          <button
                            type="button"
                            onClick={() => assignPlayerToSlot(player, player.role)}
                            className="px-4 py-2 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase tracking-wide transition-colors"
                          >
                            Pasang {player.role}
                          </button>
                        ) : flexOpen ? (
                          <button
                            type="button"
                            onClick={() => assignPlayerToSlot(player, flexOpen)}
                            className="px-3.5 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-bold uppercase tracking-wide transition-colors"
                          >
                            Flex {flexOpen}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              openRoles.length === 1
                                ? assignPlayerToSlot(player, openRoles[0])
                                : setSelectedPlayer(player)
                            }
                            className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wide border transition-colors ${
                              isSelected
                                ? 'bg-[#E5B94C] text-zinc-950 border-[#E5B94C]'
                                : 'bg-transparent text-zinc-200 border-zinc-700 hover:border-zinc-500'
                            }`}
                          >
                            {openRoles.length === 1
                              ? `Isi ${openRoles[0]}`
                              : isSelected
                                ? 'Pilih Slot Kiri'
                                : 'Off-Role'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer Info */}
              <div className="px-5 py-2.5 bg-[#0E0E12] border-t border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                <span>
                  Slot tersisa:{' '}
                  <strong className="font-mono-code text-zinc-300">
                    {openRoles.join(', ')}
                  </strong>
                </span>
                <span>
                  {budgetLimit !== null
                    ? `Batas pick ini: ${formatBudget(Math.max(0, maxAffordableForNextPick))} (cadangan ${formatBudget(MIN_SLOT_RESERVE)}/slot)`
                    : 'Klik baris pemain untuk cek preview Flex/Off-Role'}
                </span>
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

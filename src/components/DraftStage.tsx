import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Dices,
  HelpCircle,
  Pencil,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { COACH_ROSTER, evaluateCoachImpact } from '../data/coachData';
import { ALL_PLAYERS, getSeasonMeta, ORGS } from '../data/mplData';
import {
  calculatePlayerSalary,
  calculateRoleFit,
  CURRENT_MPL_SEASON,
  DIFFICULTY_CONFIGS,
  evaluateTeam,
  formatBudget,
  generateCoachRolls,
  generateDraftRolls,
  generateFanMandates,
  getCurrentMplTeams,
  MIN_SLOT_RESERVE,
  predictLeagueRank,
  rollRandomCurrentOrg,
} from '../engine/gameEngine';
import type {
  CoachCard,
  DifficultyId,
  DraftedSlot,
  EraId,
  OrgId,
  PlayerCard,
  Role,
  TeamSeasonRoster,
} from '../types';
import { ROLES } from '../types';
import {
  BroadcastPortraitCard,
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
  onOpenHowTo?: () => void;
  onCompleteDraft: (payload: {
    lineup: Record<Role, DraftedSlot>;
    teamName: string;
    teamTag: string;
    budgetSpent?: number;
    replacedOrgId: OrgId;
    userOrgId?: OrgId;
    coach?: CoachCard;
  }) => void;
}

const ERA_OPTIONS: { id: EraId; label: string }[] = [
  { id: 'all', label: 'All-Time' },
  { id: 'classic', label: 'Classic' },
  { id: 'golden', label: 'Golden' },
  { id: 'modern', label: 'Modern' },
];

const DIFF_OPTIONS: { id: DifficultyId; label: string }[] = [
  { id: 'normal', label: 'Sedang' },
  { id: 'hardcore', label: 'Sulit' },
  { id: 'sandbox', label: 'Sandbox' },
];

const ROLE_PILL_STYLE: Record<Role, { badge: string; slotText: string }> = {
  EXP: {
    badge: 'text-amber-300 border-amber-400/40 bg-amber-400/10',
    slotText: 'text-amber-400',
  },
  JGL: {
    badge: 'text-emerald-300 border-emerald-400/40 bg-emerald-400/10',
    slotText: 'text-emerald-400',
  },
  MID: {
    badge: 'text-violet-300 border-violet-400/40 bg-violet-400/10',
    slotText: 'text-violet-400',
  },
  GOLD: {
    badge: 'text-[#F5B731] border-[#F5B731]/45 bg-[#F5B731]/10',
    slotText: 'text-[#F5B731]',
  },
  ROAM: {
    badge: 'text-sky-300 border-sky-400/40 bg-sky-400/10',
    slotText: 'text-sky-400',
  },
};

function formatPlacementShort(placement: TeamSeasonRoster['placement']): string {
  if (placement === 'Champion') return 'Juara MPL ID';
  if (placement === 'Runner-Up') return 'Runner-Up';
  if (placement === '3rd Place') return 'Peringkat 3';
  return placement;
}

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
  onOpenHowTo,
  onCompleteDraft,
}: DraftStageProps) {
  const effectiveDiff: DifficultyId = mode === 'solo' ? difficulty : 'normal';
  const diffCfg = DIFFICULTY_CONFIGS[effectiveDiff];

  const rolls = useMemo(
    () =>
      generateDraftRolls(
        era,
        seed,
        effectiveDiff === 'sandbox' ? 40 : effectiveDiff === 'hardcore' ? 36 : 14,
      ),
    [era, seed, effectiveDiff],
  );

  const coachRolls = useMemo(
    () => generateCoachRolls(era, seed),
    [era, seed],
  );

  const [lineup, setLineup] = useState<Partial<Record<Role, DraftedSlot>>>({});
  const [selectedCoach, setSelectedCoach] = useState<CoachCard | null>(null);
  const [coachRollIndex, setCoachRollIndex] = useState(0);
  const [hasSpunCoach, setHasSpunCoach] = useState(false);
  const [isSpinningCoach, setIsSpinningCoach] = useState(false);
  const [coachPreviewIdx, setCoachPreviewIdx] = useState(0);
  const [sandboxCoachPickerOpen, setSandboxCoachPickerOpen] = useState(false);
  const [roundIndex, setRoundIndex] = useState(0);
  const [rerollsLeft, setRerollsLeft] = useState(
    mode === 'solo' ? diffCfg.rerolls : 0,
  );
  const [paidRerollsUsed, setPaidRerollsUsed] = useState(0);
  const [rerollOffset, setRerollOffset] = useState(0);
  const [hasSpun, setHasSpun] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinPreviewIndex, setSpinPreviewIndex] = useState(0);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerCard | null>(null);
  const [showMandates, setShowMandates] = useState(false);
  const [showSynergyDetail, setShowSynergyDetail] = useState(false);
  const currentMplTeams = useMemo(() => getCurrentMplTeams(), []);
  const [identityMode, setIdentityMode] = useState<'club' | 'custom'>('club');
  const [selectedClubOrg, setSelectedClubOrg] = useState<OrgId>(() =>
    rollRandomCurrentOrg(seed),
  );
  const [teamPickerOpen, setTeamPickerOpen] = useState(false);
  const [customTeamName, setCustomTeamName] = useState(
    defaultTeamName === 'MPL ALL-STARS ID' ? '' : defaultTeamName,
  );
  const [customTeamTag, setCustomTeamTag] = useState(
    defaultTeamTag === 'MPL' ? '' : defaultTeamTag,
  );

  const [sandboxPickerOpen, setSandboxPickerOpen] = useState(false);
  const [sandboxSearch, setSandboxSearch] = useState('');
  const [sandboxRoleFilter, setSandboxRoleFilter] = useState<Role | 'ALL'>('ALL');

  const spinTimerRef = useRef<number | null>(null);

  const clearSpinTimer = () => {
    if (spinTimerRef.current !== null) {
      window.clearInterval(spinTimerRef.current);
      spinTimerRef.current = null;
    }
  };

  useEffect(() => {
    clearSpinTimer();
    setLineup({});
    setSelectedCoach(null);
    setCoachRollIndex(0);
    setHasSpunCoach(false);
    setIsSpinningCoach(false);
    setSandboxCoachPickerOpen(false);
    setRoundIndex(0);
    setRerollsLeft(mode === 'solo' ? DIFFICULTY_CONFIGS[effectiveDiff].rerolls : 0);
    setPaidRerollsUsed(0);
    setRerollOffset(0);
    setHasSpun(false);
    setIsSpinning(false);
    setSelectedPlayer(null);
    setSandboxPickerOpen(false);
    setShowMandates(false);
    setShowSynergyDetail(false);
    setSelectedClubOrg(rollRandomCurrentOrg(seed));
    return clearSpinTimer;
  }, [seed, era, mode, effectiveDiff]);

  const activeClub =
    currentMplTeams.find((t) => t.orgId === selectedClubOrg) ??
    currentMplTeams[0];
  const resolvedTeamName =
    identityMode === 'club'
      ? activeClub.teamName
      : customTeamName.trim() || 'MPL DREAM SQUAD';
  const resolvedTeamTag =
    identityMode === 'club'
      ? activeClub.short
      : (customTeamTag.trim() || 'CUS').toUpperCase().slice(0, 4);

  const handleRollRandomClub = () => {
    setSelectedClubOrg((prev) => rollRandomCurrentOrg(undefined, prev));
  };

  const pickedCount = Object.keys(lineup).length;
  const isRosterFull = pickedCount === 5;
  const isDraftComplete = isRosterFull && selectedCoach !== null;
  const currentCoachCandidate =
    coachRolls[coachRollIndex % coachRolls.length];
  const spinPreviewCoach = coachRolls[coachPreviewIdx % coachRolls.length];
  const currentCoachImpact = useMemo(
    () =>
      currentCoachCandidate
        ? evaluateCoachImpact(currentCoachCandidate, lineup)
        : null,
    [currentCoachCandidate, lineup],
  );
  const selectedCoachImpact = useMemo(
    () =>
      selectedCoach ? evaluateCoachImpact(selectedCoach, lineup) : null,
    [selectedCoach, lineup],
  );
  const currentRoster: TeamSeasonRoster | undefined =
    rolls[(roundIndex + rerollOffset) % rolls.length];
  const currentSeasonMeta = currentRoster
    ? getSeasonMeta(currentRoster.season)
    : undefined;
  const spinPreviewRoster = rolls[spinPreviewIndex % rolls.length];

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
      ? Math.max(0, budgetRemaining - slotsLeftAfterPick * MIN_SLOT_RESERVE)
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

  const triggerSpinAnimation = (onDone: () => void, steps = 6) => {
    clearSpinTimer();
    setIsSpinning(true);
    let tick = 0;
    spinTimerRef.current = window.setInterval(() => {
      tick += 1;
      setSpinPreviewIndex((prev) => (prev + 1) % rolls.length);
      if (tick >= steps) {
        clearSpinTimer();
        setIsSpinning(false);
        onDone();
      }
    }, 55);
  };

  const handleSpinWheel = () => {
    if (isSpinning || isRosterFull) return;
    setSelectedPlayer(null);
    triggerSpinAnimation(() => {
      setHasSpun(true);
    }, 6);
  };

  const assignPlayerToSlot = (player: PlayerCard, slotRole: Role) => {
    if (lineup[slotRole] || isRosterFull) return;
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
      setRoundIndex((prev) => prev + 1);
      setHasSpun(false);
    }
  };

  const handleRowClick = (player: PlayerCard) => {
    const isDuplicate = draftedIgns.has(player.ign.toLowerCase());
    const salary = calculatePlayerSalary(player);
    const overBudget =
      budgetLimit !== null && salary > maxAffordableForNextPick;
    if (isDuplicate || overBudget || isRosterFull) return;

    // 1. Primary role open -> instant 1-click pick!
    if (!lineup[player.role]) {
      assignPlayerToSlot(player, player.role);
      return;
    }

    // 2. Only 1 slot remaining -> instant 1-click pick into that last slot!
    if (openRoles.length === 1) {
      assignPlayerToSlot(player, openRoles[0]);
      return;
    }

    // 3. Multiple open slots remain -> select player so user chooses target slot
    setSelectedPlayer((prev) => (prev?.id === player.id ? null : player));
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
    hasSpun &&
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

  const canRerollNow =
    !isSpinning &&
    !isDraftComplete &&
    (effectiveDiff === 'sandbox' ||
      allCurrentOverBudget ||
      rerollsLeft > 0 ||
      canPaidScoutReroll);

  const handleReroll = () => {
    if (!canRerollNow) return;
    setSelectedPlayer(null);

    const doAdvance = () => {
      if (effectiveDiff === 'sandbox' || allCurrentOverBudget) {
        setRerollOffset((o) => o + 1);
      } else if (rerollsLeft > 0) {
        setRerollsLeft((r) => r - 1);
        setRerollOffset((o) => o + 1);
      } else if (canPaidScoutReroll) {
        setPaidRerollsUsed((u) => u + 1);
        setRerollOffset((o) => o + 1);
      }
      setHasSpun(true);
    };

    triggerSpinAnimation(doAdvance, 4);
  };

  const handleReset = () => {
    if (mode === 'solo' && onNewSoloSeed) {
      onNewSoloSeed();
      return;
    }
    clearSpinTimer();
    setLineup({});
    setSelectedCoach(null);
    setCoachRollIndex(0);
    setHasSpunCoach(false);
    setIsSpinningCoach(false);
    setSandboxCoachPickerOpen(false);
    setRoundIndex(0);
    setRerollsLeft(mode === 'solo' ? diffCfg.rerolls : 0);
    setPaidRerollsUsed(0);
    setRerollOffset(0);
    setHasSpun(false);
    setIsSpinning(false);
    setSelectedPlayer(null);
  };

  const handleSpinCoachWheel = () => {
    if (isSpinningCoach || !isRosterFull || selectedCoach) return;
    clearSpinTimer();
    setIsSpinningCoach(true);
    let tick = 0;
    spinTimerRef.current = window.setInterval(() => {
      tick += 1;
      setCoachPreviewIdx((prev) => (prev + 1) % coachRolls.length);
      if (tick >= 6) {
        clearSpinTimer();
        setIsSpinningCoach(false);
        setHasSpunCoach(true);
      }
    }, 55);
  };

  const canRerollCoach =
    !isSpinningCoach &&
    (effectiveDiff === 'sandbox' || rerollsLeft > 0);

  const handleRerollCoach = () => {
    if (!canRerollCoach) return;
    clearSpinTimer();
    setIsSpinningCoach(true);
    let tick = 0;
    spinTimerRef.current = window.setInterval(() => {
      tick += 1;
      setCoachPreviewIdx((prev) => (prev + 1) % coachRolls.length);
      if (tick >= 4) {
        clearSpinTimer();
        setIsSpinningCoach(false);
        if (effectiveDiff !== 'sandbox' && rerollsLeft > 0) {
          setRerollsLeft((r) => r - 1);
        }
        setCoachRollIndex((idx) => idx + 1);
        setHasSpunCoach(true);
      }
    }, 55);
  };

  const displayFinalRating = Number(
    Math.min(
      105,
      evaluation.finalRating + (selectedCoachImpact?.totalBonus ?? 0),
    ).toFixed(1),
  );

  const handleLaunchSim = () => {
    if (!isDraftComplete || !selectedCoach) return;
    onCompleteDraft({
      lineup: lineup as Record<Role, DraftedSlot>,
      teamName: resolvedTeamName,
      teamTag: resolvedTeamTag,
      budgetSpent: budgetLimit !== null ? totalBudgetSpent : 0,
      replacedOrgId: activeClub.orgId,
      userOrgId: identityMode === 'club' ? activeClub.orgId : undefined,
      coach: selectedCoach,
    });
  };

  const predictedRank = useMemo(
    () =>
      isDraftComplete
        ? predictLeagueRank(
            displayFinalRating,
            activeClub.orgId,
            effectiveDiff,
          )
        : null,
    [isDraftComplete, displayFinalRating, activeClub.orgId, effectiveDiff],
  );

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

  const mandatesMetCount = fanMandates.filter((m) => {
    if (m.id === 'synergy') return evaluation.synergyTotal >= 3.5;
    if (m.id === 'champions') return champLegendCount >= 2;
    if (m.id === 'discipline') return isDraftComplete && allPrimarySoFar;
    return false;
  }).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: Compact EVOS-Style "Timmu" Card */}
      <aside className="lg:col-span-4 space-y-3">
        <section className="bg-[#0E1523] border border-white/10 rounded-2xl p-4 space-y-3.5">
          {/* Card Header: Timmu + OVR + 0/5 dots */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-display text-3xl font-black tracking-wide text-white leading-none">
                Timmu
              </h1>
              <div className="flex items-baseline gap-1">
                <span className="font-mono-code text-[10px] font-bold uppercase text-slate-400">
                  OVR
                </span>
                <span className="font-display text-2xl font-black text-[#F5B731] leading-none tabular-nums">
                  {displayFinalRating > 0
                    ? displayFinalRating.toFixed(1)
                    : '-'}
                </span>
              </div>
            </div>

            <div
              className="flex items-center gap-2"
              aria-label={`Pemain terpilih ${pickedCount} dari 5`}
            >
              <div className="flex items-center gap-1">
                {[0, 1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={`w-2 h-2 rounded-full border transition-colors ${
                      i < pickedCount
                        ? 'bg-[#E11D48] border-[#E11D48]'
                        : 'border-slate-600 bg-transparent'
                    }`}
                  />
                ))}
              </div>
              {isRosterFull ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-300">
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  {selectedCoach ? selectedCoach.name : 'Coach'}
                </span>
              ) : (
                <span className="font-display text-2xl font-black text-white leading-none tabular-nums">
                  {pickedCount}
                  <span className="text-slate-500 text-lg">/5</span>
                </span>
              )}
            </div>
          </div>

          {/* Sleek Hardcore Salary Cap Bar (EVOS-style compact gold bar) */}
          {budgetLimit !== null && budgetRemaining !== null && (
            <div className="flex items-center gap-2.5 pt-0.5">
              <span
                className={`font-display text-xl font-black leading-none tabular-nums shrink-0 ${
                  budgetRemaining < 85
                    ? 'text-rose-400'
                    : 'text-[#F5B731]'
                }`}
              >
                {formatBudget(budgetRemaining)}
              </span>
              <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    budgetRemaining < 85
                      ? 'bg-[#E11D48]'
                      : budgetRemaining < 160
                        ? 'bg-[#F5B731]'
                        : 'bg-[#F5B731]'
                  }`}
                  style={{
                    width: `${Math.max(4, Math.round((budgetRemaining / budgetLimit) * 100))}%`,
                  }}
                />
              </div>
              <span className="text-[11px] text-slate-400 shrink-0 tabular-nums">
                maks{' '}
                <strong className="font-display text-base font-black text-white">
                  {formatBudget(maxAffordableForNextPick)}
                </strong>
              </span>
            </div>
          )}

          {/* 2-Column Compact Role Grid (EVOS 16-0 clean ergonomics) */}
          <div className="grid grid-cols-2 gap-2">
            {ROLES.map((role) => {
              const slot = lineup[role];
              const roleStyle = ROLE_PILL_STYLE[role];
              const preview =
                !slot && selectedPlayer
                  ? calculateRoleFit(selectedPlayer, role, effectiveDiff)
                  : null;

              if (slot) {
                return (
                  <div
                    key={role}
                    className="relative rounded-xl border border-white/12 bg-[#141E30] p-2.5 min-h-[64px] flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`font-mono-code text-[10px] font-bold ${roleStyle.slotText}`}
                      >
                        {role}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="font-display text-lg font-black text-white leading-none tabular-nums">
                          {slot.effectiveOvr}
                        </span>
                        {diffCfg.allowRemoveSlot && (
                          <button
                            type="button"
                            onClick={() => removeSlot(role)}
                            aria-label={`Lepas ${slot.player.ign}`}
                            className="text-slate-400 hover:text-rose-400 p-0.5"
                          >
                            <X className="w-3 h-3" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 mt-1.5 min-w-0">
                      <PlayerAvatar
                        ign={slot.player.ign}
                        orgId={slot.player.orgId}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-white truncate leading-tight">
                          {slot.player.ign}
                        </div>
                        <div className="font-mono-code text-[9px] text-slate-400 truncate">
                          {ORGS[slot.player.orgId].short} S{slot.player.season}
                          {slot.fitType !== 'PRIMARY' ? ` · ${slot.fitType}` : ''}
                        </div>
                      </div>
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
                  className={`rounded-xl border border-dashed p-2.5 min-h-[64px] text-left flex flex-col justify-between transition-colors ${
                    selectedPlayer
                      ? preview?.fitType === 'PRIMARY'
                        ? 'border-emerald-400/70 bg-emerald-500/12 hover:bg-emerald-500/20'
                        : preview?.fitType === 'FLEX'
                          ? 'border-[#F5B731]/70 bg-[#F5B731]/10 hover:bg-[#F5B731]/20'
                          : 'border-rose-400/60 bg-rose-500/10 hover:bg-rose-500/18'
                      : 'border-white/15 bg-[#0A101C]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`font-mono-code text-[11px] font-bold ${roleStyle.slotText}`}
                    >
                      {role}
                    </span>
                    {selectedPlayer && preview && (
                      <span className="font-display text-lg font-black text-white leading-none tabular-nums">
                        {preview.effectiveOvr}
                      </span>
                    )}
                  </div>
                  {selectedPlayer && preview ? (
                    <span className="text-[10px] font-semibold text-slate-200 truncate">
                      + {selectedPlayer.ign}
                    </span>
                  ) : (
                    <span className="text-[10px] text-slate-600">Kosong</span>
                  )}
                </button>
              );
            })}

            {/* 6th Tile: Synergy Summary (keeps 2x3 symmetric grid like EVOS) */}
            <button
              type="button"
              onClick={() => setShowSynergyDetail((v) => !v)}
              className="rounded-xl border border-white/10 bg-[#0A101C] hover:bg-[#11192B] p-2.5 min-h-[64px] text-left flex flex-col justify-between transition-colors"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono-code text-[10px] font-bold text-slate-400">
                  SINERGI
                </span>
                <Sparkles
                  className={`w-3.5 h-3.5 ${
                    evaluation.synergyTotal > 0
                      ? 'text-emerald-400'
                      : 'text-slate-600'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-baseline justify-between gap-1">
                <span
                  className={`font-display text-xl font-black leading-none tabular-nums ${
                    evaluation.synergyTotal > 0
                      ? 'text-emerald-400'
                      : 'text-slate-500'
                  }`}
                >
                  +{evaluation.synergyTotal.toFixed(1)}
                </span>
                <span className="text-[10px] text-slate-400">
                  {evaluation.synergies.length > 0
                    ? `${evaluation.synergies.length} aktif`
                    : 'Info'}
                </span>
              </div>
            </button>
          </div>

          {/* Expandable Synergy Breakdown */}
          {showSynergyDetail && (
            <div className="pt-2 border-t border-white/10 space-y-1.5 animate-roll-reveal">
              {evaluation.synergies.length > 0 ? (
                evaluation.synergies.map((syn) => (
                  <div
                    key={syn.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-slate-300 truncate">{syn.label}</span>
                    <span className="font-mono-code text-[11px] font-bold text-emerald-400 shrink-0">
                      +{syn.bonus.toFixed(1)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Pasang pemain dari klub yang sama, season yang sama, atau sesama juara MPL ID buat bonus OVR tambahan.
                </p>
              )}
            </div>
          )}
        </section>

        {/* Collapsible Hardcore Mandates Card */}
        {diffCfg.hasFanSystem && showMandates && (
          <section className="bg-[#0E1523] border border-[#F5B731]/30 rounded-2xl p-4 space-y-2.5 animate-roll-reveal">
            <div className="flex items-center justify-between">
              <span className="font-display text-xl font-black text-white uppercase tracking-wide">
                3 Mandat Fans &amp; Manajemen
              </span>
              <button
                type="button"
                onClick={() => setShowMandates(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Tutup mandat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              {fanMandates.map((m) => {
                let met = false;
                if (m.id === 'synergy' && evaluation.synergyTotal >= 3.5) met = true;
                if (m.id === 'champions' && champLegendCount >= 2) met = true;
                if (m.id === 'discipline' && isDraftComplete && allPrimarySoFar)
                  met = true;
                return (
                  <div
                    key={m.id}
                    className="rounded-xl bg-[#080D16] border border-white/8 px-3 py-2 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{m.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {m.description}
                      </div>
                    </div>
                    <span
                      className={`font-mono-code text-[10px] font-bold shrink-0 ${
                        met ? 'text-emerald-400' : 'text-[#F5B731]'
                      }`}
                    >
                      {met ? 'OK' : 'WAJIB'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </aside>

      {/* RIGHT COLUMN: Clean Pill Controls + Wheel / Roster / Launch Stage */}
      <div className="lg:col-span-8 flex flex-col">
        {/* Top Clean Pill Selectors (EVOS 16-0 Style) */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            {/* Liga S18 Current Badge */}
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/12 bg-[#0E1523] text-xs">
              <span className="text-slate-400">Liga</span>
              <strong className="font-bold text-[#F5B731]">
                MPL S{CURRENT_MPL_SEASON}
              </strong>
            </span>

            {/* Team Identity / Replace Slot Pill (Roll 9 Tim or Custom) */}
            <div className="inline-flex items-center rounded-full border border-white/15 bg-[#0E1523] overflow-hidden">
              <button
                type="button"
                onClick={() => setTeamPickerOpen((v) => !v)}
                className="inline-flex items-center gap-2 pl-2.5 pr-3 py-1.5 text-xs font-bold text-white hover:bg-white/[0.05] transition-colors"
                title="Ubah nama tim, roll acak 9 tim MPL ID, atau buat tim sendiri"
              >
                {identityMode === 'club' ? (
                  <TeamBadge orgId={activeClub.orgId} size="xs" />
                ) : (
                  <span className="px-1.5 py-0.5 rounded bg-[#E11D48] text-[10px] font-mono-code font-bold text-white">
                    {resolvedTeamTag}
                  </span>
                )}
                <span className="max-w-[140px] truncate">
                  {identityMode === 'club'
                    ? activeClub.teamName
                    : resolvedTeamName}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                    teamPickerOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={handleRollRandomClub}
                title="Roll acak dari 9 tim MPL ID S18"
                aria-label="Roll acak dari 9 tim MPL ID"
                className="px-2.5 py-1.5 border-l border-white/10 text-slate-300 hover:text-[#F5B731] hover:bg-white/[0.05] transition-colors"
              >
                <Dices className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {mode === 'solo' ? (
              <>
                {/* Era Dropdown Pill */}
                <label className="relative inline-flex items-center rounded-full border border-white/12 bg-[#0E1523] hover:border-white/25 transition-colors">
                  <span className="pl-3.5 pr-1 text-xs text-slate-400 select-none">
                    Era
                  </span>
                  <select
                    aria-label="Pilih Era MPL ID"
                    value={era}
                    onChange={(e) => onChangeEra?.(e.target.value as EraId)}
                    className="appearance-none bg-transparent pr-7 py-1.5 text-xs font-bold text-white focus:outline-none"
                  >
                    {ERA_OPTIONS.map((opt) => (
                      <option
                        key={opt.id}
                        value={opt.id}
                        className="bg-[#0E1523] text-white"
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none"
                    aria-hidden="true"
                  />
                </label>

                {/* Mode Dropdown Pill */}
                <label className="relative inline-flex items-center rounded-full border border-white/12 bg-[#0E1523] hover:border-white/25 transition-colors">
                  <span className="pl-3.5 pr-1 text-xs text-slate-400 select-none">
                    Mode
                  </span>
                  <select
                    aria-label="Pilih Mode Kesulitan"
                    value={effectiveDiff}
                    onChange={(e) =>
                      onChangeDifficulty?.(e.target.value as DifficultyId)
                    }
                    className="appearance-none bg-transparent pr-7 py-1.5 text-xs font-bold text-white focus:outline-none"
                  >
                    {DIFF_OPTIONS.map((opt) => (
                      <option
                        key={opt.id}
                        value={opt.id}
                        className="bg-[#0E1523] text-white"
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none"
                    aria-hidden="true"
                  />
                </label>

                {/* Hardcore Mandates Pill Toggle */}
                {diffCfg.hasFanSystem && (
                  <button
                    type="button"
                    onClick={() => setShowMandates((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold transition-colors ${
                      showMandates
                        ? 'border-[#F5B731] bg-[#F5B731]/15 text-[#F5B731]'
                        : 'border-white/12 bg-[#0E1523] text-slate-200 hover:border-[#F5B731]/50'
                    }`}
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-[#F5B731]" aria-hidden="true" />
                    Mandat ({mandatesMetCount}/3)
                  </button>
                )}

                {/* Sandbox Free Pick Toggle */}
                {diffCfg.allowFreePick && !isRosterFull && (
                  <button
                    type="button"
                    onClick={() => setSandboxPickerOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold transition-colors ${
                      sandboxPickerOpen
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    {sandboxPickerOpen ? 'Kembali ke Roda' : 'Pilih Bebas'}
                  </button>
                )}
              </>
            ) : mode === 'daily' ? (
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/10 text-xs font-bold text-[#F5B731]">
                Daily Challenge {dateKey} · 0 Reroll
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#F5B731]/40 bg-[#F5B731]/10 text-xs font-bold text-[#F5B731]">
                Room {roomCode} · Draft Tersinkron
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onOpenHowTo && (
              <button
                type="button"
                onClick={onOpenHowTo}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-white/10 text-xs font-semibold text-slate-400 hover:text-white hover:border-white/25 transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Panduan</span>
              </button>
            )}
            {mode !== 'room' && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/10 text-xs font-semibold text-slate-300 hover:text-white hover:border-white/25 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Ulang
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Team Identity Picker (9 Tim MPL ID Roll Acak / Buat Tim Sendiri) */}
        {teamPickerOpen && !isDraftComplete && (
          <section className="mb-4 bg-[#0E1523] border border-white/15 rounded-2xl p-4 space-y-3.5 animate-roll-reveal">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-[#080D16] p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setIdentityMode('club')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    identityMode === 'club'
                      ? 'bg-[#E11D48] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  9 Tim MPL ID S{CURRENT_MPL_SEASON}
                </button>
                <button
                  type="button"
                  onClick={() => setIdentityMode('custom')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    identityMode === 'custom'
                      ? 'bg-[#E11D48] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                  Buat Tim Sendiri
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRollRandomClub}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5B731] hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors"
                >
                  <Dices className="w-3.5 h-3.5" aria-hidden="true" />
                  Roll Acak 9 Tim
                </button>
                <button
                  type="button"
                  onClick={() => setTeamPickerOpen(false)}
                  aria-label="Tutup pemilih tim"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {identityMode === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Nama Tim Sendiri
                  </label>
                  <input
                    type="text"
                    maxLength={28}
                    value={customTeamName}
                    onChange={(e) => setCustomTeamName(e.target.value)}
                    placeholder="Contoh: FAUZAN ESPORTS"
                    className="w-full px-3 py-2 rounded-xl bg-[#080D16] border border-white/12 text-xs font-semibold text-white placeholder:text-slate-600 focus:border-[#E11D48] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Tag (2-4 Huruf)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={customTeamTag}
                    onChange={(e) => setCustomTeamTag(e.target.value.toUpperCase())}
                    placeholder="FZN"
                    className="w-full px-3 py-2 rounded-xl bg-[#080D16] border border-white/12 text-xs font-mono-code font-bold uppercase text-white placeholder:text-slate-600 focus:border-[#E11D48] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="text-[11px] text-slate-400 mb-2">
                {identityMode === 'club'
                  ? `Pilih atau roll 1 dari 9 tim MPL ID S${CURRENT_MPL_SEASON} (lawanmu adalah 8 tim sisanya):`
                  : `Pilih slot tim MPL ID S${CURRENT_MPL_SEASON} yang digantikan tim buatanmu:`}
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-3 gap-1.5">
                {currentMplTeams.map((club) => {
                  const active = club.orgId === activeClub.orgId;
                  return (
                    <button
                      key={club.orgId}
                      type="button"
                      onClick={() => setSelectedClubOrg(club.orgId)}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-[#F5B731] bg-[#F5B731]/12 text-white'
                          : 'border-white/8 bg-[#080D16] text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <TeamBadge orgId={club.orgId} size="xs" />
                      <span className="text-[11px] font-bold truncate">
                        {club.teamName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* STAGE STATE 1: DRAFT COMPLETE (5/5 + COACH PICKED) */}
        {isDraftComplete && selectedCoach ? (
          <section className="bg-[#0E1523] border border-white/10 rounded-2xl p-5 space-y-5 animate-roll-reveal">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="font-mono-code text-[11px] font-bold uppercase text-emerald-400">
                  5/5 Skuad + Coach · Liga MPL ID S{CURRENT_MPL_SEASON} · {diffCfg.label}
                </div>
                <h2 className="font-display text-4xl font-black text-white uppercase leading-none mt-1">
                  Siap Kejar Rekor 16-0
                </h2>
              </div>
              <div className="flex items-end gap-5">
                {predictedRank !== null && (
                  <div className="text-right">
                    <div className="font-mono-code text-[10px] uppercase text-slate-400">
                      Prediksi Rank
                    </div>
                    <div className="font-display text-4xl font-black text-sky-400 leading-none tabular-nums">
                      #{predictedRank}
                      <span className="text-xl text-slate-500">/9</span>
                    </div>
                  </div>
                )}
                <div className="text-right">
                  <div className="font-mono-code text-[10px] uppercase text-slate-400">
                    Rating Akhir
                  </div>
                  <div className="font-display text-5xl font-black text-[#F5B731] leading-none tabular-nums">
                    {displayFinalRating.toFixed(1)}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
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

            {/* Selected Coach Summary Bar */}
            <div className="rounded-xl bg-[#080D16] border border-sky-400/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <TeamBadge orgId={selectedCoach.orgId} size="sm" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-xl font-black text-white uppercase leading-none">
                      Coach {selectedCoach.name}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 font-mono-code text-[10px] font-bold text-sky-300">
                      {selectedCoach.traitTitle}
                    </span>
                    {selectedCoachImpact && (
                      <span className="font-mono-code text-[11px] font-bold text-emerald-400">
                        +{selectedCoachImpact.totalBonus.toFixed(1)} Rating
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {selectedCoach.teamName} S{selectedCoach.season} ·{' '}
                    <span className="text-slate-200">
                      {selectedCoachImpact?.reuniText}
                    </span>
                  </div>
                </div>
              </div>
              {effectiveDiff === 'sandbox' && (
                <button
                  type="button"
                  onClick={() => setSelectedCoach(null)}
                  className="px-3 py-1.5 rounded-lg border border-white/12 text-xs font-bold text-slate-300 hover:text-white"
                >
                  Ganti Coach
                </button>
              )}
            </div>

            {/* Team Identity Box: Roll Acak 9 Tim MPL ID or Buat Tim Sendiri */}
            <div className="rounded-xl bg-[#080D16] border border-white/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg bg-[#0E1523] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setIdentityMode('club')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                      identityMode === 'club'
                        ? 'bg-[#E11D48] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Pakai 9 Tim MPL ID
                  </button>
                  <button
                    type="button"
                    onClick={() => setIdentityMode('custom')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                      identityMode === 'custom'
                        ? 'bg-[#E11D48] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Pencil className="w-3 h-3" aria-hidden="true" />
                    Buat Tim Sendiri
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleRollRandomClub}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5B731] hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition-colors"
                >
                  <Dices className="w-3.5 h-3.5" aria-hidden="true" />
                  Roll Acak 9 Tim
                </button>
              </div>

              {identityMode === 'club' ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#0E1523] border border-[#F5B731]/35">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamBadge orgId={activeClub.orgId} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {activeClub.teamName}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Bermain sebagai {activeClub.teamName} · Melawan 8 tim MPL ID S{CURRENT_MPL_SEASON} lainnya
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-code text-xs font-bold text-[#F5B731] shrink-0">
                      [{activeClub.short}]
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {currentMplTeams.map((club) => {
                      const active = club.orgId === activeClub.orgId;
                      return (
                        <button
                          key={club.orgId}
                          type="button"
                          onClick={() => setSelectedClubOrg(club.orgId)}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                            active
                              ? 'border-[#F5B731] bg-[#F5B731]/12 text-white'
                              : 'border-white/8 bg-[#0E1523] text-slate-400 hover:text-white'
                          }`}
                        >
                          <TeamBadge orgId={club.orgId} size="xs" />
                          <span className="text-[11px] font-semibold truncate">
                            {club.teamName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="team-name-input"
                        className="block text-[11px] font-semibold text-slate-400 mb-1"
                      >
                        Nama Tim Sendiri
                      </label>
                      <input
                        id="team-name-input"
                        type="text"
                        maxLength={28}
                        value={customTeamName}
                        onChange={(e) => setCustomTeamName(e.target.value)}
                        placeholder="Contoh: FAUZAN ESPORTS"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E1523] border border-white/12 text-sm font-semibold text-white placeholder:text-slate-600 focus:border-[#E11D48] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="team-tag-input"
                        className="block text-[11px] font-semibold text-slate-400 mb-1"
                      >
                        Tag (2-4 Huruf)
                      </label>
                      <input
                        id="team-tag-input"
                        type="text"
                        maxLength={4}
                        value={customTeamTag}
                        onChange={(e) =>
                          setCustomTeamTag(e.target.value.toUpperCase())
                        }
                        placeholder="FZN"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E1523] border border-white/12 text-sm font-mono-code font-bold uppercase text-white placeholder:text-slate-600 focus:border-[#E11D48] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400 mb-1.5">
                      Menggantikan slot di Liga MPL ID S{CURRENT_MPL_SEASON}:{' '}
                      <strong className="text-white">{activeClub.teamName}</strong>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {currentMplTeams.map((club) => {
                        const active = club.orgId === activeClub.orgId;
                        return (
                          <button
                            key={club.orgId}
                            type="button"
                            onClick={() => setSelectedClubOrg(club.orgId)}
                            className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-left transition-colors ${
                              active
                                ? 'border-[#F5B731] bg-[#F5B731]/12 text-white'
                                : 'border-white/8 bg-[#0E1523] text-slate-400 hover:text-white'
                            }`}
                          >
                            <TeamBadge orgId={club.orgId} size="xs" />
                            <span className="text-[11px] font-semibold truncate">
                              {club.short}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLaunchSim}
              className="w-full inline-flex items-center justify-center gap-2.5 py-4 rounded-xl bg-[#E11D48] hover:bg-[#F43F5E] text-white font-display text-3xl font-black tracking-wide uppercase transition-colors shadow-lg shadow-rose-950/40"
            >
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              Mainkan Musim MPL ID S{CURRENT_MPL_SEASON} (16 Match)
            </button>
          </section>
        ) : isRosterFull && !selectedCoach ? (
          /* STAGE STATE 1B: EVOS-STYLE COACH WHEEL (PUTAR RODA COACH!) */
          <div className="space-y-4 animate-roll-reveal">
            {diffCfg.allowFreePick && sandboxCoachPickerOpen ? (
              <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
                  <span className="font-display text-2xl font-black text-white uppercase">
                    Pilih Coach Bebas (Sandbox)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSandboxCoachPickerOpen(false)}
                    className="px-3 py-1 rounded-lg border border-white/12 text-xs font-bold text-slate-300 hover:text-white"
                  >
                    Kembali ke Roda
                  </button>
                </div>
                <div className="max-h-[420px] overflow-y-auto divide-y divide-white/[0.06] px-2">
                  {COACH_ROSTER.map((c) => {
                    const imp = evaluateCoachImpact(c, lineup);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCoach(c)}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left rounded-xl hover:bg-white/[0.05] transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <TeamBadge orgId={c.orgId} size="sm" />
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-white truncate">
                              Coach {c.name}{' '}
                              <span className="font-mono-code text-[11px] font-normal text-slate-400">
                                {c.teamName} S{c.season}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {c.traitTitle} · {imp.reuniText}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono-code text-xs font-bold text-emerald-400 shrink-0">
                          +{imp.totalBonus.toFixed(1)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ) : !hasSpunCoach ? (
              <div className="flex flex-col justify-between min-h-[340px] sm:min-h-[400px]">
                <section className="bg-[#0E1523] border border-white/10 rounded-2xl px-6 py-7 min-h-[124px] flex items-center justify-between gap-4">
                  {isSpinningCoach && spinPreviewCoach ? (
                    <>
                      <div className="flex items-center gap-3.5 min-w-0">
                        <TeamBadge orgId={spinPreviewCoach.orgId} size="lg" />
                        <div className="min-w-0">
                          <div className="font-display text-3xl sm:text-4xl font-black text-white uppercase leading-none truncate">
                            {spinPreviewCoach.name}
                          </div>
                          <div className="text-xs text-slate-400 mt-1">
                            Coach {spinPreviewCoach.teamName}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-slate-400">Season</div>
                        <div className="font-display text-5xl font-black text-[#F5B731] leading-none tabular-nums">
                          {spinPreviewCoach.season}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-4">
                        <span className="font-display text-6xl font-black text-sky-400/70 leading-none select-none">
                          ?
                        </span>
                        <div>
                          <div className="text-sm font-bold text-white">
                            Langkah Terakhir · Pilih Coach
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Putar roda coach MPL ID untuk dapat bonus Reuni &amp; skill khusus timmu!
                          </p>
                        </div>
                      </div>
                      {diffCfg.allowFreePick && (
                        <button
                          type="button"
                          onClick={() => setSandboxCoachPickerOpen(true)}
                          className="px-3 py-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/10 text-emerald-300 text-xs font-bold shrink-0"
                        >
                          Pilih Bebas
                        </button>
                      )}
                    </>
                  )}
                </section>

                <div className="pt-8">
                  <button
                    type="button"
                    disabled={isSpinningCoach}
                    onClick={handleSpinCoachWheel}
                    className="w-full py-4 rounded-xl bg-[#E11D48] hover:bg-[#F43F5E] disabled:opacity-70 text-white font-bold text-base inline-flex items-center justify-center gap-2.5 transition-colors shadow-lg shadow-rose-950/35"
                  >
                    <Dices className="w-5 h-5" aria-hidden="true" />
                    {isSpinningCoach
                      ? 'Memutar roda coach...'
                      : 'Putar Roda Coach'}
                  </button>
                </div>
              </div>
            ) : currentCoachCandidate && currentCoachImpact ? (
              <div className="flex flex-col justify-between min-h-[340px] sm:min-h-[400px] space-y-5">
                {/* EVOS-Style Coach Reveal Card */}
                <section className="bg-[#0E1523] border border-white/12 rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <TeamBadge orgId={currentCoachCandidate.orgId} size="lg" />
                      <div className="min-w-0">
                        <h2 className="font-display text-4xl sm:text-5xl font-black text-white uppercase leading-none truncate">
                          {currentCoachCandidate.name}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-400 mt-1">
                          Coach {currentCoachCandidate.teamName}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-slate-400 leading-none">
                        Season
                      </div>
                      <div className="font-display text-5xl font-black text-sky-400 leading-none tabular-nums mt-0.5">
                        {currentCoachCandidate.season}
                      </div>
                    </div>
                  </div>

                  {/* Reuni Box (EVOS Style) */}
                  <div className="rounded-xl bg-[#080D16] border border-white/10 px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-display text-xl font-black text-sky-400 uppercase shrink-0">
                        Reuni
                      </span>
                      <span className="text-xs sm:text-sm text-slate-200 truncate">
                        {currentCoachImpact.reuniText}
                      </span>
                    </div>
                    <span className="font-mono-code text-xs font-bold text-emerald-400 shrink-0">
                      +{currentCoachImpact.reuniBonus.toFixed(1)}
                    </span>
                  </div>

                  {/* Coach Trait Box (EVOS Style) */}
                  <div className="rounded-xl bg-[#080D16] border border-white/10 px-4 py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="font-display text-xl font-black text-[#F5B731] uppercase shrink-0 leading-tight max-w-[140px]">
                        {currentCoachCandidate.traitTitle}
                      </span>
                      <span className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {currentCoachCandidate.traitDesc}
                      </span>
                    </div>
                    <span className="font-mono-code text-xs font-bold text-[#F5B731] shrink-0">
                      +{currentCoachCandidate.ratingBonus.toFixed(1)}
                    </span>
                  </div>
                </section>

                {/* Bottom 2-Button Bar: Reroll | Ambil <Coach> (EVOS Style!) */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  {mode === 'solo' && (
                    <button
                      type="button"
                      disabled={!canRerollCoach}
                      onClick={handleRerollCoach}
                      className={`sm:col-span-5 py-3.5 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                        canRerollCoach
                          ? 'border-white/15 bg-[#0E1523] hover:bg-[#141E30] text-white'
                          : 'border-white/8 bg-[#0A101C] text-slate-600'
                      }`}
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      {effectiveDiff === 'sandbox'
                        ? 'Reroll Bebas'
                        : rerollsLeft > 0
                          ? `Reroll (${rerollsLeft})`
                          : 'Reroll Habis'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedCoach(currentCoachCandidate)}
                    className={`${
                      mode === 'solo' ? 'sm:col-span-7' : 'sm:col-span-12'
                    } py-3.5 rounded-xl bg-[#E11D48] hover:bg-[#F43F5E] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors shadow-lg shadow-rose-950/35`}
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    Ambil {currentCoachCandidate.name}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : diffCfg.allowFreePick && sandboxPickerOpen ? (
          /* STAGE STATE 2: SANDBOX FREE PLAYER PICKER */
          <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden animate-roll-reveal">
            <div className="p-4 border-b border-white/10 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={sandboxSearch}
                    onChange={(e) => setSandboxSearch(e.target.value)}
                    placeholder="Cari pemain S1-S18 (contoh: Sanz, Kairi, Wannn, S4)..."
                    aria-label="Cari pemain Sandbox"
                    className="w-full pl-10 pr-3 py-2 rounded-xl bg-[#080D16] border border-white/12 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(['ALL', ...ROLES] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setSandboxRoleFilter(r)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono-code font-bold border transition-colors ${
                        sandboxRoleFilter === r
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-[#080D16] text-slate-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="max-h-[460px] overflow-y-auto divide-y divide-white/[0.06] px-2">
              {sandboxPlayers.map((player) => {
                const isDuplicate = draftedIgns.has(player.ign.toLowerCase());
                const primaryOpen = !lineup[player.role];
                const targetRole = primaryOpen ? player.role : openRoles[0];
                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={isDuplicate || !targetRole}
                    onClick={() => targetRole && assignPlayerToSlot(player, targetRole)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left rounded-xl transition-colors ${
                      isDuplicate
                        ? 'opacity-35'
                        : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-11 text-center py-0.5 rounded-md border font-mono-code text-[10px] font-bold shrink-0 ${ROLE_PILL_STYLE[player.role].badge}`}
                      >
                        {player.role}
                      </span>
                      <PlayerAvatar
                        ign={player.ign}
                        orgId={player.orgId}
                        size="xs"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-white truncate">
                          {player.ign}{' '}
                          <span className="font-mono-code text-[11px] font-normal text-slate-400">
                            {ORGS[player.orgId].short} S{player.season}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {player.signatureHero}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-display text-2xl font-black text-[#F5B731] tabular-nums">
                        {player.ovr}
                      </span>
                      <span className="font-mono-code text-[10px] font-bold text-emerald-400">
                        {isDuplicate ? 'ADA' : `+ ${targetRole}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : !hasSpun ? (
          /* STAGE STATE 3: BEFORE SPIN ("Putar Roda" — EVOS Step 1!) */
          <div className="flex flex-col justify-between min-h-[340px] sm:min-h-[420px]">
            <section className="bg-[#0E1523] border border-white/10 rounded-2xl px-6 py-7 min-h-[116px] flex items-center justify-between gap-4">
              {isSpinning && spinPreviewRoster ? (
                <>
                  <div className="flex items-center gap-3.5 min-w-0">
                    <TeamBadge orgId={spinPreviewRoster.orgId} size="lg" />
                    <div className="min-w-0">
                      <div className="font-display text-3xl sm:text-4xl font-black text-white uppercase leading-none truncate">
                        {spinPreviewRoster.teamName}
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        Mengacak roster MPL ID...
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] text-slate-400">Season</div>
                    <div className="font-display text-5xl font-black text-[#F5B731] leading-none tabular-nums">
                      {spinPreviewRoster.season}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-4">
                    <span className="font-display text-6xl font-black text-slate-600 leading-none select-none">
                      ?
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-200">
                        Pick {pickedCount + 1} dari 5
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Tekan Putar Roda untuk buka 1 roster tim MPL ID.
                      </p>
                    </div>
                  </div>
                  <span className="hidden sm:inline-block font-mono-code text-[11px] text-slate-500">
                    Sisa role: {openRoles.join(', ')}
                  </span>
                </>
              )}
            </section>

            {/* Primary Giant CTA: Putar Roda */}
            <div className="pt-8">
              <button
                type="button"
                disabled={isSpinning}
                onClick={handleSpinWheel}
                className="w-full py-4 rounded-xl bg-[#E11D48] hover:bg-[#F43F5E] disabled:opacity-70 text-white font-bold text-base inline-flex items-center justify-center gap-2.5 transition-colors shadow-lg shadow-rose-950/35"
              >
                <Dices className="w-5 h-5" aria-hidden="true" />
                {isSpinning ? 'Memutar roda...' : 'Putar Roda'}
              </button>
            </div>
          </div>
        ) : currentRoster && currentSeasonMeta ? (
          /* STAGE STATE 4: AFTER SPIN (EVOS Step 2 — Clean Team Card + Clickable Airy Roster + Reroll!) */
          <div
            key={`${currentRoster.id}-${rerollOffset}`}
            className="animate-roll-reveal"
          >
            {/* Team × Season Header Card */}
            <section className="bg-[#0E1523] border border-white/10 rounded-2xl px-5 py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <TeamBadge orgId={currentRoster.orgId} size="lg" />
                <div className="min-w-0">
                  <h2 className="font-display text-3xl sm:text-4xl font-black tracking-wide text-white uppercase leading-none truncate">
                    {currentRoster.teamName}
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    {currentSeasonMeta.year} ·{' '}
                    {formatPlacementShort(currentRoster.placement)}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[11px] text-slate-400 leading-none">
                  Season
                </div>
                <div className="font-display text-5xl font-black text-[#F5B731] leading-none tabular-nums mt-0.5">
                  {currentRoster.season}
                </div>
              </div>
            </section>

            {/* Emergency Free Scout Banner (if Hardcore & all 5 players exceed remaining budget) */}
            {allCurrentOverBudget && (
              <div className="mt-3 rounded-xl border border-[#F5B731]/40 bg-[#F5B731]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
                <span>
                  Semua pemain roster ini di atas sisa budget. Pakai Scout Darurat gratis.
                </span>
                <button
                  type="button"
                  onClick={handleReroll}
                  className="px-3 py-1.5 rounded-lg bg-[#F5B731] text-slate-950 font-bold"
                >
                  Scout Darurat (Gratis)
                </button>
              </div>
            )}

            {/* Quick Slot Picker Strip when user taps a player whose primary role is already filled */}
            {selectedPlayer && (
              <div className="mt-3 rounded-xl border border-[#F5B731]/45 bg-[#141E30] px-4 py-3 flex flex-wrap items-center justify-between gap-2 animate-roll-reveal">
                <div className="text-xs text-slate-200">
                  Slot <strong className="text-white">{selectedPlayer.role}</strong> sudah terisi. Pasang{' '}
                  <strong className="text-[#F5B731]">{selectedPlayer.ign}</strong> ke:
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {openRoles.map((r) => {
                    const fit = calculateRoleFit(
                      selectedPlayer,
                      r,
                      effectiveDiff,
                    );
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => assignPlayerToSlot(selectedPlayer, r)}
                        className="px-2.5 py-1 rounded-lg bg-[#E11D48] hover:bg-[#F43F5E] text-white text-xs font-bold transition-colors"
                      >
                        {r} ({fit.effectiveOvr})
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedPlayer(null)}
                    className="px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-white"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            {/* Airy EVOS-Style Clickable Player List */}
            <div className="mt-3 divide-y divide-white/[0.08]">
              {currentRoster.players.map((player) => {
                const isDuplicate = draftedIgns.has(player.ign.toLowerCase());
                const salary = calculatePlayerSalary(player);
                const overBudget =
                  budgetLimit !== null && salary > maxAffordableForNextPick;
                const disabled = isDuplicate || overBudget;
                const primaryOpen = !lineup[player.role];
                const isSelected = selectedPlayer?.id === player.id;
                const roleStyle = ROLE_PILL_STYLE[player.role];

                return (
                  <button
                    key={player.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleRowClick(player)}
                    className={`w-full flex items-center justify-between gap-3 py-3 px-3 text-left rounded-xl transition-colors ${
                      disabled
                        ? 'opacity-35'
                        : isSelected
                          ? 'bg-[#141E30] ring-1 ring-[#F5B731]/50'
                          : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    {/* Left: Role Pill + Real Photo + IGN + Hero */}
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-12 text-center py-0.5 rounded-md border font-mono-code text-[10px] font-bold shrink-0 ${roleStyle.badge}`}
                      >
                        {player.role}
                      </span>

                      <PlayerAvatar
                        ign={player.ign}
                        orgId={player.orgId}
                        size="xs"
                      />

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm sm:text-base text-white truncate">
                            {player.ign}
                          </span>
                          {player.badges?.slice(0, 1).map((b) => (
                            <PlayerBadge key={b} badge={b} />
                          ))}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {player.signatureHero}
                          {!primaryOpen && !disabled && (
                            <span className="text-amber-300/90">
                              {' '}
                              · Slot {player.role} penuh (klik pilih slot)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: Price (Hardcore) + Big Crisp OVR */}
                    <div className="flex items-center gap-3.5 shrink-0">
                      {budgetLimit !== null && (
                        <span
                          className={`font-mono-code text-xs font-bold tabular-nums ${
                            overBudget
                              ? 'text-rose-400 line-through'
                              : 'text-[#F5B731]'
                          }`}
                        >
                          {formatBudget(salary)}
                        </span>
                      )}

                      {isDuplicate ? (
                        <span className="font-mono-code text-[10px] text-slate-500 uppercase">
                          Di Tim
                        </span>
                      ) : (
                        <span
                          className={`font-display text-3xl font-black leading-none tabular-nums w-9 text-right ${
                            player.ovr >= 95 ? 'text-[#F5B731]' : 'text-white'
                          }`}
                        >
                          {player.ovr}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Full-Width Reroll Button (EVOS Style) */}
            {mode === 'solo' && (
              <div className="mt-5">
                <button
                  type="button"
                  disabled={!canRerollNow}
                  onClick={handleReroll}
                  className={`w-full py-3.5 rounded-xl border text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                    canRerollNow
                      ? 'border-white/15 bg-[#0E1523] hover:bg-[#141E30] hover:border-white/30 text-white'
                      : 'border-white/8 bg-[#0A101C] text-slate-600'
                  }`}
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  {effectiveDiff === 'sandbox'
                    ? 'Reroll Bebas'
                    : allCurrentOverBudget
                      ? 'Scout Darurat (Gratis)'
                      : rerollsLeft > 0
                        ? `Reroll (${rerollsLeft})`
                        : canPaidScoutReroll
                          ? `Scout Tambahan (-${formatBudget(diffCfg.rerollCost)})`
                          : 'Reroll Habis'}
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

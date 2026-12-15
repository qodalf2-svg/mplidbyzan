import { useEffect, useMemo, useState } from 'react';
import { Play, RotateCcw, Search } from 'lucide-react';
import {
  INTERNATIONAL_TOURNAMENTS,
  type InternationalTournamentId,
} from '../data/internationalData';
import { ALL_PLAYERS, ORGS } from '../data/mplData';
import {
  calculatePlayerSalary,
  calculateRoleFit,
  evaluateTeam,
  formatBudget,
  simulateRegularSeason,
} from '../engine/gameEngine';
import {
  buildInitialClubLineup,
  CAREER_CLUBS,
  CAREER_DILEMMAS,
  CAREER_SPONSORS,
  simulateInternationalTournament,
  simulateMplPlayoffs,
  type CareerClubProfile,
  type InternationalResult,
  type MplPlayoffResult,
  type TacticId,
} from '../engine/tournamentEngine';
import type { DraftedSlot, OrgId, PlayerCard, Role, SeasonSimResult } from '../types';
import { ROLES } from '../types';
import { PlayoffInternationalView } from './PlayoffInternationalView';
import { BroadcastPortraitCard, PlayerAvatar, TeamBadge } from './TeamBadge';

const STORAGE_KEY = 'mpl_id_16_0_career_v1';

type CareerPhase =
  | 'PRE_SEASON'
  | 'DILEMMA'
  | 'REGULAR'
  | 'PLAYOFFS'
  | 'INTL_HUB'
  | 'INTL_ACTIVE'
  | 'OFF_SEASON';

interface SeasonHistoryRow {
  seasonNumber: number;
  year: number;
  clubOrgId: OrgId;
  wins: number;
  losses: number;
  regularRank: number;
  mplFinish: string;
  intlSummary: string;
  goldenRoad: boolean;
}

interface CareerState {
  managerName: string;
  clubOrgId: OrgId;
  seasonNumber: number;
  year: number;
  cash: number; // in 0.1M units
  fanHype: number; // 0-100
  boardTrust: number; // 0-100
  lineup: Record<Role, DraftedSlot>;
  facilities: {
    coach: number; // 1-3
    bootcamp: number; // 1-3
    media: number; // 1-3
  };
  sponsorId: string;
  seasonRatingMod: number;
  dilemmaResolved: boolean;
  trophies: {
    mpl: number;
    intl: number;
    mSeries: number;
    perfect16: number;
    goldenRoad: number;
  };
  history: SeasonHistoryRow[];
  phase: CareerPhase;
}

function loadCareer(): CareerState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CareerState;
    if (!parsed || !parsed.clubOrgId || !parsed.lineup) return null;
    // Normalize ephemeral simulation phases back to PRE_SEASON on fresh page reload
    if (parsed.phase !== 'PRE_SEASON' && parsed.phase !== 'DILEMMA') {
      parsed.phase = 'PRE_SEASON';
    }
    return parsed;
  } catch {
    return null;
  }
}

export function CareerManagerView() {
  const [career, setCareer] = useState<CareerState | null>(() => loadCareer());

  // Setup screen state
  const [managerInput, setManagerInput] = useState('');
  const [selectedOrg, setSelectedOrg] = useState<OrgId>('ONIC');

  // Transfer market UI state
  const [marketSearch, setMarketSearch] = useState('');
  const [marketRole, setMarketRole] = useState<Role | 'ALL'>('ALL');
  const [marketNotice, setMarketNotice] = useState<string | null>(null);

  // Active season ephemeral simulation results
  const [regResult, setRegResult] = useState<SeasonSimResult | null>(null);
  const [playoffResult, setPlayoffResult] = useState<MplPlayoffResult | null>(null);
  const [intlResults, setIntlResults] = useState<
    Partial<Record<InternationalTournamentId, InternationalResult>>
  >({});
  const [activeIntlId, setActiveIntlId] = useState<InternationalTournamentId | null>(null);
  const [activeTactic, setActiveTactic] = useState<TacticId>('MACRO_CONTROL');
  const [seasonSummary, setSeasonSummary] = useState<{
    prizeTotal: number;
    sponsorBonus: number;
    ticketIncome: number;
    sponsorMet: boolean;
    boardDelta: number;
    fired: boolean;
    goldenRoad: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      if (career) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(career));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage quota
    }
  }, [career]);

  const clubProfile: CareerClubProfile | undefined = useMemo(
    () => CAREER_CLUBS.find((c) => c.orgId === (career?.clubOrgId ?? selectedOrg)),
    [career?.clubOrgId, selectedOrg],
  );

  const evaluation = useMemo(
    () => (career ? evaluateTeam(career.lineup) : null),
    [career],
  );

  const marketPlayers = useMemo(() => {
    if (!career || career.phase !== 'PRE_SEASON') return [];
    const draftedIgns = new Set(
      ROLES.map((r) => career.lineup[r].player.ign.toLowerCase()),
    );
    const q = marketSearch.trim().toLowerCase();
    return ALL_PLAYERS.filter((p) => {
      if (draftedIgns.has(p.ign.toLowerCase())) return false;
      if (marketRole !== 'ALL' && p.role !== marketRole) return false;
      if (!q) return true;
      return (
        p.ign.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q) ||
        p.signatureHero.toLowerCase().includes(q) ||
        `s${p.season}` === q
      );
    })
      .sort((a, b) => b.ovr - a.ovr || b.season - a.season)
      .slice(0, 32);
  }, [career, marketSearch, marketRole]);

  const startNewCareer = () => {
    const profile = CAREER_CLUBS.find((c) => c.orgId === selectedOrg) ?? CAREER_CLUBS[0];
    const initialLineup = buildInitialClubLineup(profile.orgId);
    const next: CareerState = {
      managerName: managerInput.trim() || 'Coach MPL',
      clubOrgId: profile.orgId,
      seasonNumber: 1,
      year: 2026,
      cash: profile.startingCash,
      fanHype: profile.initialFanHype,
      boardTrust: 70,
      lineup: initialLineup,
      facilities: { coach: 1, bootcamp: 1, media: 1 },
      sponsorId: CAREER_SPONSORS[0].id,
      seasonRatingMod: 0,
      dilemmaResolved: false,
      trophies: { mpl: 0, intl: 0, mSeries: 0, perfect16: 0, goldenRoad: 0 },
      history: [],
      phase: 'PRE_SEASON',
    };
    setCareer(next);
    setRegResult(null);
    setPlayoffResult(null);
    setIntlResults({});
    setActiveIntlId(null);
    setSeasonSummary(null);
    setMarketNotice(null);
  };

  const resetCareer = () => {
    setCareer(null);
    setRegResult(null);
    setPlayoffResult(null);
    setIntlResults({});
    setActiveIntlId(null);
    setSeasonSummary(null);
  };

  const handleBuyPlayer = (player: PlayerCard) => {
    if (!career || career.phase !== 'PRE_SEASON') return;
    const targetRole = player.role;
    const currentSlot = career.lineup[targetRole];
    const buyFee = calculatePlayerSalary(player);
    const sellRefund = Math.round(calculatePlayerSalary(currentSlot.player) * 0.7);
    const netCost = Math.max(0, buyFee - sellRefund);

    if (netCost > career.cash) {
      setMarketNotice(
        `Kas tidak cukup untuk merekrut ${player.ign} (butuh bersih ${formatBudget(netCost)}).`,
      );
      return;
    }

    const fit = calculateRoleFit(player, targetRole, 'normal');
    const nextCash = career.cash - netCost + Math.max(0, sellRefund - buyFee);
    const nextLineup: Record<Role, DraftedSlot> = {
      ...career.lineup,
      [targetRole]: {
        slotRole: targetRole,
        player,
        fitType: fit.fitType,
        effectiveOvr: fit.effectiveOvr,
        roundPicked: career.seasonNumber,
      },
    };

    const hypeGain = player.ovr >= 94 ? 4 : 1;
    setCareer({
      ...career,
      cash: nextCash,
      fanHype: Math.min(100, career.fanHype + hypeGain),
      lineup: nextLineup,
    });
    setMarketNotice(
      `Transfer resmi: ${player.ign} (${player.role} OVR ${player.ovr}) masuk menggantikan ${currentSlot.player.ign}.`,
    );
  };

  const handleUpgradeFacility = (key: 'coach' | 'bootcamp' | 'media') => {
    if (!career || career.phase !== 'PRE_SEASON') return;
    const lv = career.facilities[key];
    if (lv >= 3) return;
    const cost = lv === 1 ? 55 : 95;
    if (career.cash < cost) {
      setMarketNotice(`Kas tidak cukup untuk upgrade (butuh ${formatBudget(cost)}).`);
      return;
    }
    setCareer({
      ...career,
      cash: career.cash - cost,
      facilities: {
        ...career.facilities,
        [key]: lv + 1,
      },
    });
    setMarketNotice(`Upgrade berhasil! Level fasilitas naik menjadi Lv ${lv + 1}.`);
  };

  const currentDilemma = career
    ? CAREER_DILEMMAS[(career.seasonNumber - 1) % CAREER_DILEMMAS.length]
    : CAREER_DILEMMAS[0];

  const handleResolveDilemma = (choice: 'A' | 'B') => {
    if (!career) return;
    const opt = choice === 'A' ? currentDilemma.optionA : currentDilemma.optionB;
    const nextCash = Math.max(0, career.cash + opt.cashDelta);
    const nextHype = Math.max(0, Math.min(100, career.fanHype + opt.hypeDelta));
    const nextRatingMod = Number((career.seasonRatingMod + opt.ratingDelta).toFixed(2));

    // Immediately simulate Regular Season with facility + dilemma bonuses
    const club = CAREER_CLUBS.find((c) => c.orgId === career.clubOrgId)!;
    const facilityBonus =
      (career.facilities.bootcamp - 1) * 0.6 + (career.facilities.coach - 1) * 0.5;
    const seed = `career-${career.clubOrgId}-s${career.seasonNumber}-${career.year}`;

    // Apply small temporary rating boost via adjusted effectiveOvr copy if bonuses > 0
    const totalBonus = facilityBonus + nextRatingMod;
    const boostedLineup = {} as Record<Role, DraftedSlot>;
    for (const r of ROLES) {
      const s = career.lineup[r];
      boostedLineup[r] = {
        ...s,
        effectiveOvr: Math.min(99, Math.max(70, Math.round(s.effectiveOvr + totalBonus * 0.6))),
      };
    }

    const sim = simulateRegularSeason(
      boostedLineup,
      club.name,
      ORGS[club.orgId].short,
      'all',
      seed,
      'hardcore',
      420,
      {
        replacedOrgId: career.clubOrgId,
        userOrgId: career.clubOrgId,
      },
    );

    setRegResult(sim);
    setPlayoffResult(null);
    setIntlResults({});
    setActiveIntlId(null);

    const hypeShift =
      sim.wins >= 12 ? 10 : sim.wins >= 9 ? 4 : sim.wins >= 6 ? -5 : -14;
    const mediaShield = (career.facilities.media - 1) * 3;
    const finalHype = Math.max(
      5,
      Math.min(100, nextHype + (hypeShift < 0 ? Math.min(0, hypeShift + mediaShield) : hypeShift)),
    );

    setCareer({
      ...career,
      cash: nextCash,
      fanHype: finalHype,
      seasonRatingMod: nextRatingMod,
      dilemmaResolved: true,
      phase: 'REGULAR',
    });
  };

  const runCareerPlayoffs = (tactic: TacticId) => {
    if (!career || !regResult) return;
    const facilityPlayoffBonus =
      (career.facilities.coach - 1) * 0.8 +
      (career.facilities.bootcamp - 1) * 0.5 +
      career.seasonRatingMod * 0.5;

    const po = simulateMplPlayoffs({
      lineup: career.lineup,
      standings: regResult.standings,
      userRank: regResult.userRank,
      seedStr: `career-${career.clubOrgId}-s${career.seasonNumber}`,
      difficulty: 'normal',
      ratingBonus: facilityPlayoffBonus,
      tactic,
    });
    setPlayoffResult(po);
  };

  const handleLaunchPlayoffs = () => {
    if (!career || !regResult) return;
    runCareerPlayoffs(activeTactic);
    setCareer({ ...career, phase: 'PLAYOFFS' });
  };

  const runCareerIntl = (tourId: InternationalTournamentId, tactic: TacticId) => {
    if (!career) return;
    const bonus =
      (career.facilities.coach - 1) * 0.75 +
      (career.facilities.bootcamp - 1) * 0.5 +
      career.seasonRatingMod * 0.4;
    const res = simulateInternationalTournament({
      type: tourId,
      lineup: career.lineup,
      seedStr: `career-${career.clubOrgId}-s${career.seasonNumber}`,
      difficulty: 'normal',
      ratingBonus: bonus,
      tactic,
    });
    setIntlResults((prev) => ({ ...prev, [tourId]: res }));
  };

  const handleOpenIntl = (tourId: InternationalTournamentId) => {
    if (!career) return;
    if (!intlResults[tourId]) {
      runCareerIntl(tourId, activeTactic);
    }
    setActiveIntlId(tourId);
    setCareer({ ...career, phase: 'INTL_ACTIVE' });
  };

  const handleCareerTacticChange = (nextTactic: TacticId) => {
    setActiveTactic(nextTactic);
    if (!career) return;
    if (career.phase === 'PLAYOFFS') {
      runCareerPlayoffs(nextTactic);
    } else if (career.phase === 'INTL_ACTIVE' && activeIntlId) {
      runCareerIntl(activeIntlId, nextTactic);
    }
  };

  const handleFinishSeason = () => {
    if (!career || !regResult) return;
    const club = CAREER_CLUBS.find((c) => c.orgId === career.clubOrgId)!;
    const sponsor =
      CAREER_SPONSORS.find((s) => s.id === career.sponsorId) ?? CAREER_SPONSORS[0];

    const playedIntl = Object.values(intlResults).filter(
      (r): r is InternationalResult => Boolean(r),
    );
    const intlWonCount = playedIntl.filter((r) => r.placement === 'CHAMPION').length;
    const intlSemiAny = playedIntl.some(
      (r) =>
        r.placement === 'CHAMPION' ||
        r.placement === 'RUNNER_UP' ||
        r.placement === 'SEMIFINALIST',
    );
    const wonMSeries = intlResults.M_SERIES?.placement === 'CHAMPION';
    const wonMsc = intlResults.MSC?.placement === 'CHAMPION';

    const sponsorMet = sponsor.check({
      userRank: regResult.userRank,
      playoffPlacement: playoffResult?.placement,
      intlWonAny: intlWonCount > 0,
      intlSemiAny,
    });
    const sponsorBonus = sponsorMet ? sponsor.bonusUnits : 0;
    const intlPrizeTotal = playedIntl.reduce((s, r) => s + r.prizeUnits, 0);
    const prizeTotal = (playoffResult?.prizeUnits ?? 15) + intlPrizeTotal;
    const ticketIncome =
      35 + Math.round(career.fanHype * 0.45) + (career.facilities.media - 1) * 20;

    const wonMpl = playoffResult?.placement === 'CHAMPION';
    const goldenRoad = wonMpl && wonMsc && wonMSeries;

    let boardDelta = 0;
    if (wonMSeries || intlWonCount > 0 || wonMpl) boardDelta += 20;
    else if (regResult.wins >= club.minWinsTarget) boardDelta += 10;
    else if (regResult.userRank <= 6) boardDelta += 2;
    else boardDelta -= 24;

    const nextTrust = Math.max(0, Math.min(100, career.boardTrust + boardDelta));
    const fired = nextTrust < 25;

    const nextHype = Math.max(
      10,
      Math.min(
        100,
        career.fanHype +
          (wonMSeries
            ? 20
            : intlWonCount > 0 || wonMpl
              ? 12
              : regResult.userRank > 6
                ? -12
                : 2),
      ),
    );

    const wonLabels = playedIntl
      .filter((r) => r.placement === 'CHAMPION')
      .map((r) => r.shortName);
    const intlSummary =
      playedIntl.length === 0
        ? '-'
        : wonLabels.length > 0
          ? `Juara: ${wonLabels.join(', ')}`
          : `${playedIntl.length} Tur Diikuti`;

    const historyRow: SeasonHistoryRow = {
      seasonNumber: career.seasonNumber,
      year: career.year,
      clubOrgId: career.clubOrgId,
      wins: regResult.wins,
      losses: regResult.losses,
      regularRank: regResult.userRank,
      mplFinish: playoffResult
        ? playoffResult.placement === 'CHAMPION'
          ? 'JUARA MPL ID'
          : playoffResult.placement === 'RUNNER_UP'
            ? 'Runner-Up'
            : playoffResult.placement.replace('_', ' ')
        : 'Gugur RS',
      intlSummary,
      goldenRoad,
    };

    setSeasonSummary({
      prizeTotal,
      sponsorBonus,
      ticketIncome,
      sponsorMet,
      boardDelta,
      fired,
      goldenRoad,
    });

    setCareer({
      ...career,
      cash: career.cash + prizeTotal + sponsorBonus + ticketIncome,
      fanHype: nextHype,
      boardTrust: nextTrust,
      trophies: {
        mpl: career.trophies.mpl + (wonMpl ? 1 : 0),
        intl: (career.trophies.intl ?? 0) + intlWonCount,
        mSeries: career.trophies.mSeries + (wonMSeries ? 1 : 0),
        perfect16: career.trophies.perfect16 + (regResult.wins === 16 ? 1 : 0),
        goldenRoad: career.trophies.goldenRoad + (goldenRoad ? 1 : 0),
      },
      history: [historyRow, ...career.history],
      phase: 'OFF_SEASON',
    });
  };

  const handleAdvanceNextSeason = (switchClubOrgId?: OrgId) => {
    if (!career) return;
    const isSwitching = Boolean(switchClubOrgId);
    const nextOrgId = switchClubOrgId ?? career.clubOrgId;
    const nextClub = CAREER_CLUBS.find((c) => c.orgId === nextOrgId)!;

    // Player development for returning roster (+1 OVR for Rookies/under-92, -1 slight age for 96+ veterans)
    const nextLineup: Record<Role, DraftedSlot> = isSwitching
      ? buildInitialClubLineup(nextOrgId)
      : ({} as Record<Role, DraftedSlot>);

    if (!isSwitching) {
      for (const r of ROLES) {
        const s = career.lineup[r];
        let delta = 0;
        if (s.player.badges?.includes('ROOKIE') || s.player.ovr <= 89) delta = 1;
        else if (s.player.ovr >= 97) delta = -1;
        const updatedPlayer: PlayerCard = {
          ...s.player,
          ovr: Math.max(80, Math.min(98, s.player.ovr + delta)),
        };
        const fit = calculateRoleFit(updatedPlayer, r, 'normal');
        nextLineup[r] = {
          ...s,
          player: updatedPlayer,
          effectiveOvr: fit.effectiveOvr,
        };
      }
    }

    setRegResult(null);
    setPlayoffResult(null);
    setIntlResults({});
    setActiveIntlId(null);
    setSeasonSummary(null);
    setMarketNotice(null);

    setCareer({
      ...career,
      clubOrgId: nextOrgId,
      seasonNumber: career.seasonNumber + 1,
      year: career.year + 1,
      cash: isSwitching ? nextClub.startingCash : career.cash,
      fanHype: isSwitching ? nextClub.initialFanHype : career.fanHype,
      boardTrust: isSwitching ? 70 : career.boardTrust,
      lineup: nextLineup,
      facilities: isSwitching ? { coach: 1, bootcamp: 1, media: 1 } : career.facilities,
      seasonRatingMod: 0,
      dilemmaResolved: false,
      phase: 'PRE_SEASON',
    });
  };

  /* =========================================================================
     VIEW 1: CAREER START / CLUB SELECTION
     ========================================================================= */
  if (!career) {
    const activeClub =
      CAREER_CLUBS.find((c) => c.orgId === selectedOrg) ?? CAREER_CLUBS[0];
    return (
      <div className="space-y-6">
        <section className="bg-[#0E1523] border border-white/10 px-5 py-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="font-mono-code text-[10px] font-bold uppercase text-[#F5B731] tracking-wider">
              MPL Indonesia Manager Career
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-black text-white uppercase leading-none mt-1">
              Mode Karir Manager MPL ID
            </h1>
            <p className="text-xs text-slate-400 mt-1.5 max-w-2xl">
              Pimpin klub MPL Indonesia lintas musim. Kelola kas transfer, rekrut bintang S1-S18, bangun fasilitas bootcamp, kejar juara MPL ID, lalu bawa bendera Indonesia menaklukkan MSC dan M-Series World Championship.
            </p>
          </div>
          <div className="w-full sm:w-64">
            <label
              htmlFor="career-manager-name"
              className="block font-mono-code text-[10px] uppercase text-slate-400 mb-1"
            >
              Nama Coach / Manager
            </label>
            <input
              id="career-manager-name"
              type="text"
              maxLength={22}
              value={managerInput}
              onChange={(e) => setManagerInput(e.target.value)}
              placeholder="Contoh: Coach Yeb"
              className="w-full px-3.5 py-2.5 bg-[#080D16] border border-white/15 text-sm font-semibold text-white placeholder:text-zinc-600 focus:border-[#E11D48] focus:outline-none"
            />
          </div>
        </section>

        {/* 9 Franchise Clubs Grid */}
        <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-5 py-3 border-b border-white/10 bg-[#0A101C] flex items-center justify-between">
            <h2 className="font-display text-2xl font-black text-white uppercase">
              Pilih Klub MPL Indonesia (9 Franchise)
            </h2>
            <span className="font-mono-code text-[10px] text-slate-400 uppercase">
              Progres tersimpan otomatis di browser
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 bg-slate-800/80 gap-px">
            {CAREER_CLUBS.map((club) => {
              const active = selectedOrg === club.orgId;
              return (
                <button
                  key={club.orgId}
                  type="button"
                  onClick={() => setSelectedOrg(club.orgId)}
                  className={`relative text-left p-4 transition-colors ${
                    active
                      ? 'bg-[#1A1A22]'
                      : 'bg-[#0E1523] hover:bg-[#141E30]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <TeamBadge orgId={club.orgId} size="md" />
                      <div>
                        <div className="font-display text-2xl font-black text-white uppercase leading-none">
                          {club.name}
                        </div>
                        <div className="font-mono-code text-[10px] text-slate-400 mt-1">
                          Kas Awal: <span className="text-[#F5B731] font-bold">{formatBudget(club.startingCash)}</span>
                        </div>
                      </div>
                    </div>
                    <span
                      className={`font-mono-code text-[9px] font-bold uppercase px-1.5 py-0.5 border ${
                        club.tier === 'TITAN'
                          ? 'border-[#F5B731]/40 text-[#F5B731]'
                          : club.tier === 'CONTENDER'
                            ? 'border-zinc-600 text-slate-100'
                            : 'border-emerald-500/35 text-emerald-400'
                      }`}
                    >
                      {club.tier}
                    </span>
                  </div>

                  <p className="text-xs text-slate-400 mt-2.5 leading-relaxed">
                    {club.pitch}
                  </p>
                  <div className="font-mono-code text-[10px] text-slate-400 mt-2">
                    Target Board: <span className="text-slate-200">{club.boardTargetLabel}</span>
                  </div>
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E11D48]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="px-5 py-4 border-t border-white/10 bg-[#0A101C] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <TeamBadge orgId={activeClub.orgId} size="sm" />
              <div className="text-xs text-slate-200">
                Klub dipilih: <strong className="text-white">{activeClub.name}</strong> ({activeClub.boardTargetLabel})
              </div>
            </div>
            <button
              type="button"
              onClick={startNewCareer}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#E11D48] hover:bg-[#BE123C] text-white font-display text-2xl font-black tracking-wider uppercase"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              Tandatangani Kontrak &amp; Mulai Season 1
            </button>
          </div>
        </section>
      </div>
    );
  }

  /* =========================================================================
     VIEW 2: ACTIVE CAREER HUB
     ========================================================================= */
  const currentClub =
    CAREER_CLUBS.find((c) => c.orgId === career.clubOrgId) ?? CAREER_CLUBS[0];
  const orgMeta = ORGS[career.clubOrgId];
  const phaseSteps: { id: CareerPhase; label: string }[] = [
    { id: 'PRE_SEASON', label: '01 Bursa & Skuad' },
    { id: 'DILEMMA', label: '02 Keputusan' },
    { id: 'REGULAR', label: '03 Regular Season' },
    { id: 'PLAYOFFS', label: '04 Playoffs MPL' },
    { id: 'INTL_HUB', label: '05 Tur Internasional' },
    { id: 'OFF_SEASON', label: '06 Evaluasi' },
  ];

  return (
    <div className="space-y-6">
      {/* TOP MANAGER BROADCAST BAR */}
      <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <TeamBadge orgId={career.clubOrgId} size="lg" />
            <div>
              <div className="font-mono-code text-[11px] font-bold uppercase text-[#F5B731]">
                Season {career.seasonNumber} ({career.year}) /{' '}
                {/^coach\b/i.test(career.managerName)
                  ? career.managerName
                  : `Coach ${career.managerName}`}
              </div>
              <h1 className="font-display text-4xl font-black text-white uppercase leading-none mt-0.5">
                {currentClub.name}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 font-mono-code text-xs">
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">
                Kas Klub
              </span>
              <span className="font-bold text-[#F5B731] text-sm">
                {formatBudget(career.cash)}
              </span>
            </div>
            <div className="h-8 w-px bg-slate-800/80" />
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">
                Fan Hype
              </span>
              <span
                className={`font-bold text-sm ${
                  career.fanHype >= 75
                    ? 'text-emerald-400'
                    : career.fanHype <= 35
                      ? 'text-rose-400'
                      : 'text-white'
                }`}
              >
                {career.fanHype}%
              </span>
            </div>
            <div className="h-8 w-px bg-slate-800/80" />
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">
                Board Trust
              </span>
              <span
                className={`font-bold text-sm ${
                  career.boardTrust >= 70
                    ? 'text-emerald-400'
                    : career.boardTrust <= 35
                      ? 'text-rose-400'
                      : 'text-white'
                }`}
              >
                {career.boardTrust}%
              </span>
            </div>
            <div className="h-8 w-px bg-slate-800/80" />
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">
                Trofi (MPL / Intl / M)
              </span>
              <span className="font-bold text-white text-sm">
                {career.trophies.mpl} / {career.trophies.intl ?? 0} / {career.trophies.mSeries}
              </span>
            </div>
            <button
              type="button"
              onClick={resetCareer}
              title="Reset Karir"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-slate-400 hover:text-rose-400 border border-white/10"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        {/* Phase Progress Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-6 border-t border-white/10 bg-[#0A101C] divide-x divide-white/10">
          {phaseSteps.map((step) => {
            const active =
              career.phase === step.id ||
              (step.id === 'INTL_HUB' && career.phase === 'INTL_ACTIVE');
            return (
              <div
                key={step.id}
                className={`px-3 py-2 font-mono-code text-[10px] font-bold uppercase text-center truncate ${
                  active
                    ? 'bg-[#E11D48] text-white'
                    : 'text-slate-400'
                }`}
              >
                {step.label}
              </div>
            );
          })}
        </div>
      </section>

      {/* PHASE 1: PRE-SEASON (SQUAD + TRANSFER MARKET + FACILITIES + SPONSOR) */}
      {career.phase === 'PRE_SEASON' && evaluation && (
        <div className="space-y-6">
          {/* Starting 5 Broadcast Portraits */}
          <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/10 bg-[#0A101C] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-black text-white uppercase leading-none">
                  Starting 5 {currentClub.name} (Season {career.seasonNumber})
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Target Board: {currentClub.boardTargetLabel}
                </p>
              </div>
              <div className="flex items-center gap-5 font-mono-code text-xs">
                <div>
                  <span className="text-slate-400 text-[10px] block">BASE OVR</span>
                  <span className="font-bold text-white">{evaluation.baseOvr.toFixed(1)}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block">SINERGI</span>
                  <span className="font-bold text-emerald-400">+{evaluation.synergyTotal.toFixed(1)}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[10px] block">RATING SKUAD</span>
                  <span className="font-display text-3xl font-black text-[#F5B731] leading-none">
                    {evaluation.finalRating.toFixed(1)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-5 grid grid-cols-2 sm:grid-cols-5 gap-3">
              {ROLES.map((role) => {
                const s = career.lineup[role];
                return (
                  <BroadcastPortraitCard
                    key={role}
                    role={role}
                    ign={s.player.ign}
                    orgId={s.player.orgId}
                    season={s.player.season}
                    ovr={s.effectiveOvr}
                    signatureHero={s.player.signatureHero}
                  />
                );
              })}
            </div>
          </section>

          {/* 2-Column Management Desk: Transfer Market (Left) + Facilities & Sponsor (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Transfer Market */}
            <section className="lg:col-span-7 bg-[#0E1523] border border-white/10">
              <div className="px-4 py-3.5 border-b border-white/10 bg-[#0A101C] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-black text-white uppercase leading-none">
                    Bursa Transfer Pemain S1-S18
                  </h2>
                  <span className="font-mono-code text-[10px] text-slate-400">
                    Jual pemain lama refund 70% nilai
                  </span>
                </div>

                {marketNotice && (
                  <div className="px-3 py-2 bg-[#1A1A22] border-l-2 border-[#F5B731] text-xs text-slate-100">
                    {marketNotice}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search
                      className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={marketSearch}
                      onChange={(e) => setMarketSearch(e.target.value)}
                      placeholder="Cari IGN, klub, atau season..."
                      aria-label="Cari pemain di bursa transfer"
                      className="w-full pl-8 pr-3 py-2 bg-[#080D16] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:border-[#E11D48] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    {(['ALL', ...ROLES] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setMarketRole(r)}
                        className={`px-2 py-1.5 font-mono-code text-[10px] font-bold border ${
                          marketRole === r
                            ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                            : 'bg-transparent text-slate-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="max-h-[460px] overflow-y-auto divide-y divide-white/[0.07]">
                {marketPlayers.map((p) => {
                  const buyFee = calculatePlayerSalary(p);
                  const currentRoleSlot = career.lineup[p.role];
                  const refund = Math.round(
                    calculatePlayerSalary(currentRoleSlot.player) * 0.7,
                  );
                  const netCost = Math.max(0, buyFee - refund);
                  const canAfford = netCost <= career.cash;

                  return (
                    <div
                      key={p.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[#17171D]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          ign={p.ign}
                          orgId={p.orgId}
                          size="sm"
                          showOrgCorner
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono-code text-[10px] font-bold text-slate-400">
                              {p.role}
                            </span>
                            <span className="font-bold text-sm text-white">
                              {p.ign}
                            </span>
                            <span className="font-mono-code text-[11px] text-slate-400">
                              {ORGS[p.orgId].short} S{p.season}
                            </span>
                            <span className="font-display text-2xl font-black text-[#F5B731] leading-none ml-1">
                              {p.ovr}
                            </span>
                          </div>
                          <div className="font-mono-code text-[10px] text-slate-400">
                            Harga {formatBudget(buyFee)} / Ganti {currentRoleSlot.player.ign} (bersih{' '}
                            <span className={canAfford ? 'text-slate-100' : 'text-rose-400'}>
                              {formatBudget(netCost)}
                            </span>
                            )
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => handleBuyPlayer(p)}
                        className={`px-3 py-1.5 text-xs font-bold uppercase shrink-0 ${
                          canAfford
                            ? 'bg-[#E11D48] hover:bg-[#BE123C] text-white'
                            : 'bg-[#0A101C] text-zinc-600 border border-white/10'
                        }`}
                      >
                        Rekrut
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Right Column: Facilities + Sponsor + Kickoff */}
            <div className="lg:col-span-5 space-y-5">
              {/* Facilities */}
              <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-white/10 bg-[#0A101C]">
                  <h2 className="font-display text-2xl font-black text-white uppercase leading-none">
                    Fasilitas &amp; Staff Klub
                  </h2>
                </div>
                <div className="divide-y divide-white/[0.07]">
                  {(
                    [
                      {
                        key: 'coach' as const,
                        title: 'Pelatih & Analis Draft',
                        desc: 'Boost rating Playoff & turnamen internasional',
                      },
                      {
                        key: 'bootcamp' as const,
                        title: 'Gaming House & Bootcamp',
                        desc: 'Boost performa dasar skuad sepanjang musim',
                      },
                      {
                        key: 'media' as const,
                        title: 'Tim Media & Fan PR',
                        desc: 'Redam penurunan Hype & tambah pendapatan tiket',
                      },
                    ] as const
                  ).map((fac) => {
                    const lv = career.facilities[fac.key];
                    const cost = lv === 1 ? 55 : 95;
                    const maxed = lv >= 3;
                    const canAfford = career.cash >= cost;
                    return (
                      <div
                        key={fac.key}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-bold text-white">
                            {fac.title}{' '}
                            <span className="font-mono-code text-[#F5B731] ml-1">
                              LV {lv}/3
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {fac.desc}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={maxed || !canAfford}
                          onClick={() => handleUpgradeFacility(fac.key)}
                          className={`px-3 py-1.5 font-mono-code text-[11px] font-bold shrink-0 border ${
                            maxed
                              ? 'border-emerald-500/30 text-emerald-400 bg-transparent'
                              : canAfford
                                ? 'border-zinc-600 text-white hover:bg-slate-800/80'
                                : 'border-white/10 text-zinc-600'
                          }`}
                        >
                          {maxed ? 'MAX' : `Up ${formatBudget(cost)}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Sponsor Contract */}
              <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-white/10 bg-[#0A101C]">
                  <h2 className="font-display text-2xl font-black text-white uppercase leading-none">
                    Sponsor Utama Musim Ini
                  </h2>
                </div>
                <div className="divide-y divide-white/[0.07]">
                  {CAREER_SPONSORS.map((sp) => {
                    const selected = career.sponsorId === sp.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setCareer({ ...career, sponsorId: sp.id })}
                        className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                          selected
                            ? 'bg-[#1A1A22]'
                            : 'bg-[#0E1523] hover:bg-[#141E30]'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-bold text-white">
                            {sp.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {sp.requirement}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono-code text-xs font-bold text-[#F5B731]">
                            +{formatBudget(sp.bonusUnits)}
                          </div>
                          {selected && (
                            <div className="font-mono-code text-[9px] font-bold text-emerald-400 uppercase">
                              Dipilih
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <button
                type="button"
                onClick={() => setCareer({ ...career, phase: 'DILEMMA' })}
                className="w-full py-4 bg-[#E11D48] hover:bg-[#BE123C] text-white font-display text-3xl font-black tracking-wider uppercase"
              >
                Kunci Roster &amp; Mulai Season {career.seasonNumber}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PHASE 2: MANAGER DILEMMA */}
      {career.phase === 'DILEMMA' && (
        <section className="max-w-3xl mx-auto bg-[#0E1523] border border-white/10 animate-roll-reveal">
          <div className="px-6 py-4 border-b border-white/10 bg-[#0A101C]">
            <div className="font-mono-code text-[10px] font-bold uppercase text-[#F5B731]">
              Keputusan Manager / Pra-Musim Season {career.seasonNumber}
            </div>
            <h2 className="font-display text-4xl font-black text-white uppercase leading-none mt-1">
              {currentDilemma.title}
            </h2>
          </div>
          <div className="p-6 space-y-5">
            <p className="text-sm text-slate-200 leading-relaxed">
              {currentDilemma.description}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => handleResolveDilemma('A')}
                className="text-left p-4 bg-[#141E30] hover:bg-[#1F1F28] border border-white/15 hover:border-[#E11D48] transition-colors"
              >
                <div className="font-mono-code text-[10px] text-slate-400 uppercase">
                  Opsi A
                </div>
                <div className="font-bold text-sm text-white mt-1">
                  {currentDilemma.optionA.label}
                </div>
                <div className="font-mono-code text-[11px] text-[#F5B731] mt-2">
                  {currentDilemma.optionA.effectLabel}
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleResolveDilemma('B')}
                className="text-left p-4 bg-[#141E30] hover:bg-[#1F1F28] border border-white/15 hover:border-[#F5B731] transition-colors"
              >
                <div className="font-mono-code text-[10px] text-slate-400 uppercase">
                  Opsi B
                </div>
                <div className="font-bold text-sm text-white mt-1">
                  {currentDilemma.optionB.label}
                </div>
                <div className="font-mono-code text-[11px] text-emerald-400 mt-2">
                  {currentDilemma.optionB.effectLabel}
                </div>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* PHASE 3: REGULAR SEASON RESULT */}
      {career.phase === 'REGULAR' && regResult && (
        <div className="space-y-6 animate-roll-reveal">
          <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="font-mono-code text-[11px] font-bold uppercase text-[#F5B731]">
                  Hasil Regular Season MPL ID (16 Match)
                </div>
                <h2 className="font-display text-4xl sm:text-5xl font-black text-white uppercase leading-none mt-1">
                  {regResult.verdict.title}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Finish Peringkat #{regResult.userRank} dengan rekor {regResult.wins}-{regResult.losses} (Game Diff{' '}
                  {regResult.netGameWin >= 0 ? `+${regResult.netGameWin}` : regResult.netGameWin}).
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-right">
                  <div className="font-mono-code text-[10px] text-slate-400">
                    REKOR
                  </div>
                  <div className="font-display text-6xl font-black text-white leading-none tabular-nums">
                    {regResult.wins}-{regResult.losses}
                  </div>
                </div>
                <div className="h-12 w-px bg-slate-800/80" />
                <div className="text-right">
                  <div className="font-mono-code text-[10px] text-slate-400">
                    RANK
                  </div>
                  <div className="font-display text-5xl font-black text-[#F5B731] leading-none tabular-nums">
                    #{regResult.userRank}
                  </div>
                </div>
              </div>
            </div>

            {/* 16 Match Strip */}
            <div className="px-5 py-3 border-b border-white/10 bg-[#0A101C] flex flex-wrap items-center justify-between gap-3">
              <div className="grid grid-cols-8 sm:grid-cols-16 gap-1 flex-1 max-w-2xl">
                {regResult.matches.map((m) => (
                  <span
                    key={m.matchNumber}
                    className={`h-7 flex items-center justify-center font-mono-code text-[11px] font-bold border ${
                      m.won
                        ? 'bg-emerald-500/20 border-emerald-500/45 text-emerald-300'
                        : 'bg-[#E11D48]/20 border-[#E11D48]/50 text-rose-300'
                    }`}
                  >
                    {m.won ? 'W' : 'L'}
                  </span>
                ))}
              </div>
              {regResult.userRank <= 6 ? (
                <button
                  type="button"
                  onClick={handleLaunchPlayoffs}
                  className="px-5 py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase tracking-wide"
                >
                  Lanjut ke MPL ID Playoffs (Bo5/Bo7)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishSeason}
                  className="px-5 py-2.5 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-bold uppercase tracking-wide"
                >
                  Masuk Evaluasi Akhir Musim
                </button>
              )}
            </div>

            {/* Standings Table */}
            <div className="divide-y divide-white/[0.07]">
              <div className="grid grid-cols-12 px-5 py-2 font-mono-code text-[10px] font-bold uppercase text-slate-400 bg-[#0A101C]">
                <span className="col-span-1">#</span>
                <span className="col-span-6">Tim</span>
                <span className="col-span-2 text-center">W-L</span>
                <span className="col-span-3 text-right">Game Diff</span>
              </div>
              {regResult.standings.map((row, idx) => (
                <div
                  key={row.id}
                  className={`grid grid-cols-12 items-center px-5 py-2.5 text-xs ${
                    row.isUser
                      ? 'bg-[#E11D48]/14 text-white font-bold'
                      : 'text-slate-200'
                  }`}
                >
                  <span
                    className={`col-span-1 font-mono-code font-bold ${
                      idx < 2
                        ? 'text-[#F5B731]'
                        : idx < 6
                          ? 'text-emerald-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="col-span-6 flex items-center gap-2 min-w-0">
                    {row.orgId ? (
                      <TeamBadge orgId={row.orgId} size="xs" />
                    ) : (
                      <TeamBadge orgId={career.clubOrgId} size="xs" />
                    )}
                    <span className="truncate">{row.name}</span>
                  </div>
                  <span className="col-span-2 text-center font-mono-code font-bold">
                    {row.wins}-{row.losses}
                  </span>
                  <span
                    className={`col-span-3 text-right font-mono-code font-bold ${
                      row.netGameWin >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {row.netGameWin >= 0 ? `+${row.netGameWin}` : row.netGameWin}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* PHASE 4: MPL ID PLAYOFFS */}
      {career.phase === 'PLAYOFFS' && playoffResult && (
        <PlayoffInternationalView
          kind="PLAYOFFS"
          teamName={currentClub.name}
          teamTag={orgMeta.short}
          userOrgId={career.clubOrgId}
          lineup={career.lineup}
          playoffResult={playoffResult}
          activeTactic={activeTactic}
          onChangeTactic={handleCareerTacticChange}
          showPrize
          primaryActionLabel="Buka Kalender 5 Turnamen Internasional"
          onPrimaryAction={() => setCareer({ ...career, phase: 'INTL_HUB' })}
          secondaryActionLabel="Lewati ke Evaluasi Musim"
          onSecondaryAction={handleFinishSeason}
        />
      )}

      {/* PHASE 5: 5-TOURNAMENT INTERNATIONAL CALENDAR HUB */}
      {career.phase === 'INTL_HUB' && playoffResult && (
        <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden animate-roll-reveal">
          <div className="px-5 py-4 border-b border-white/10 bg-[#0A101C] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-mono-code text-[10px] font-bold uppercase text-[#F5B731]">
                Kalender Internasional Season {career.seasonNumber} (5 Turnamen)
              </div>
              <h2 className="font-display text-4xl font-black text-white uppercase leading-none mt-1">
                Panggung Internasional MLBB
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Status MPL ID: <strong className="text-white">{playoffResult.placementLabel}</strong>. Mainkan semua turnamen yang terbuka untuk panen trofi dan hadiah kas!
              </p>
            </div>
            <button
              type="button"
              onClick={handleFinishSeason}
              className="px-5 py-2.5 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-extrabold uppercase tracking-wide"
            >
              Selesaikan Musim &amp; Hitung Pendapatan
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 bg-slate-800/80 gap-px">
            {INTERNATIONAL_TOURNAMENTS.map((tour) => {
              const unlocked = playoffResult.mplRankValue <= tour.minMplRank;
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
                      <div className="w-12 h-12 p-1.5 bg-[#141E30] border border-white/10 flex items-center justify-center">
                        <img
                          src={tour.logo}
                          alt={tour.name}
                          width={40}
                          height={40}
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
                      <div className="text-xs font-semibold text-slate-200 mt-1">
                        {tour.name}
                      </div>
                      <div className="font-mono-code text-[10px] text-slate-400 mt-1">
                        {tour.venue}
                      </div>
                      <div className="font-mono-code text-[10px] text-[#F5B731] mt-1">
                        Juara: +{formatBudget(tour.champPrizeUnits)}
                      </div>
                    </div>
                  </div>

                  <div>
                    {done ? (
                      <button
                        type="button"
                        onClick={() => handleOpenIntl(tour.id)}
                        className={`w-full py-2 text-[11px] font-mono-code font-bold uppercase border ${
                          done.placement === 'CHAMPION'
                            ? 'bg-[#F5B731]/18 text-[#F5B731] border-[#F5B731]/45'
                            : 'bg-slate-800/80 text-slate-100 border-white/15'
                        }`}
                      >
                        {done.placement === 'CHAMPION'
                          ? 'JUARA (DETAIL)'
                          : `${done.placement.replace('_', ' ')}`}
                      </button>
                    ) : unlocked ? (
                      <button
                        type="button"
                        onClick={() => handleOpenIntl(tour.id)}
                        className="w-full py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase"
                      >
                        Mainkan {tour.shortName}
                      </button>
                    ) : (
                      <div className="font-mono-code text-[10px] text-slate-400">
                        Terkunci: {tour.qualifyNote}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* PHASE 5B: ACTIVE INTERNATIONAL TOURNAMENT */}
      {career.phase === 'INTL_ACTIVE' &&
        activeIntlId &&
        intlResults[activeIntlId] && (
          <PlayoffInternationalView
            kind={activeIntlId}
            teamName={currentClub.name}
            teamTag={orgMeta.short}
            userOrgId={career.clubOrgId}
            lineup={career.lineup}
            internationalResult={intlResults[activeIntlId]}
            activeTactic={activeTactic}
            onChangeTactic={handleCareerTacticChange}
            showPrize
            primaryActionLabel="Kembali ke Kalender 5 Turnamen"
            onPrimaryAction={() => setCareer({ ...career, phase: 'INTL_HUB' })}
            secondaryActionLabel="Selesaikan Musim"
            onSecondaryAction={handleFinishSeason}
          />
        )}

      {/* PHASE 7: OFF-SEASON SUMMARY & NEXT SEASON */}
      {career.phase === 'OFF_SEASON' && seasonSummary && (
        <div className="space-y-6 animate-roll-reveal">
          <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-5 py-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="font-mono-code text-[11px] font-bold uppercase text-[#F5B731]">
                  Evaluasi Akhir Season {career.seasonNumber} ({career.year})
                </div>
                <h2 className="font-display text-4xl sm:text-5xl font-black text-white uppercase leading-none mt-1">
                  {seasonSummary.goldenRoad
                    ? 'GOLDEN ROAD SEMPURNA (MPL + MSC + M-SERIES)'
                    : seasonSummary.fired
                      ? 'DIPECAT MANAJEMEN (#COACHOUT)'
                      : 'KONTRAK DIPERPANJANG'}
                </h2>
                <p className="text-xs text-slate-400 mt-1.5">
                  {seasonSummary.fired
                    ? 'Kepercayaan manajemen jatuh di bawah batas aman. Pilih klub baru untuk melanjutkan karirmu!'
                    : 'Pendapatan turnamen, tiket arena, dan sponsor sudah masuk ke kas klub untuk belanja bursa transfer musim depan.'}
                </p>
              </div>
              <div className="text-right font-mono-code text-xs">
                <div className="text-slate-400 text-[10px] uppercase">
                  Total Pemasukan Musim
                </div>
                <div className="font-display text-4xl font-black text-emerald-400 leading-none">
                  +
                  {formatBudget(
                    seasonSummary.prizeTotal +
                      seasonSummary.sponsorBonus +
                      seasonSummary.ticketIncome,
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-white/10 bg-[#0A101C] font-mono-code text-xs">
              <div className="px-5 py-3.5">
                <span className="text-[10px] uppercase text-slate-400 block">
                  Hadiah Turnamen (MPL + Global)
                </span>
                <span className="font-bold text-white text-sm">
                  +{formatBudget(seasonSummary.prizeTotal)}
                </span>
              </div>
              <div className="px-5 py-3.5">
                <span className="text-[10px] uppercase text-slate-400 block">
                  Bonus Sponsor ({seasonSummary.sponsorMet ? 'TERCAPAI' : 'GAGAL'})
                </span>
                <span
                  className={`font-bold text-sm ${
                    seasonSummary.sponsorMet ? 'text-emerald-400' : 'text-slate-400'
                  }`}
                >
                  +{formatBudget(seasonSummary.sponsorBonus)}
                </span>
              </div>
              <div className="px-5 py-3.5">
                <span className="text-[10px] uppercase text-slate-400 block">
                  Tiket Arena &amp; Merch (Fan Hype)
                </span>
                <span className="font-bold text-[#F5B731] text-sm">
                  +{formatBudget(seasonSummary.ticketIncome)}
                </span>
              </div>
            </div>

            <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              {seasonSummary.fired ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-200 font-semibold mr-2">
                    Lamar klub baru:
                  </span>
                  {CAREER_CLUBS.filter((c) => c.orgId !== career.clubOrgId)
                    .slice(0, 4)
                    .map((c) => (
                      <button
                        key={c.orgId}
                        type="button"
                        onClick={() => handleAdvanceNextSeason(c.orgId)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#1A1A22] hover:bg-[#E11D48] text-white text-xs font-bold border border-white/15"
                      >
                        <TeamBadge orgId={c.orgId} size="xs" />
                        {c.name}
                      </button>
                    ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => handleAdvanceNextSeason()}
                  className="px-6 py-3 bg-[#E11D48] hover:bg-[#BE123C] text-white font-display text-2xl font-black tracking-wider uppercase"
                >
                  Lanjut ke Season {career.seasonNumber + 1} ({career.year + 1})
                </button>
              )}
            </div>
          </section>

          {/* Career History Ledger */}
          {career.history.length > 0 && (
            <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
              <div className="px-5 py-3 border-b border-white/10 bg-[#0A101C]">
                <h3 className="font-display text-2xl font-black text-white uppercase leading-none">
                  Riwayat Karir Coach {career.managerName}
                </h3>
              </div>
              <div className="divide-y divide-white/[0.07] text-xs">
                <div className="grid grid-cols-12 px-5 py-2 font-mono-code text-[10px] uppercase text-slate-400 bg-[#0A101C]">
                  <span className="col-span-2">Season</span>
                  <span className="col-span-3">Klub</span>
                  <span className="col-span-2">Regular</span>
                  <span className="col-span-2">MPL ID</span>
                  <span className="col-span-3 text-right">Internasional</span>
                </div>
                {career.history.map((h) => (
                  <div
                    key={h.seasonNumber}
                    className="grid grid-cols-12 items-center px-5 py-2.5"
                  >
                    <span className="col-span-2 font-mono-code font-bold text-slate-200">
                      S{h.seasonNumber} ({h.year})
                    </span>
                    <div className="col-span-3 flex items-center gap-2">
                      <TeamBadge orgId={h.clubOrgId} size="xs" />
                      <span className="font-semibold text-white truncate">
                        {ORGS[h.clubOrgId].short}
                      </span>
                    </div>
                    <span className="col-span-2 font-mono-code text-slate-200">
                      {h.wins}-{h.losses} (#{h.regularRank})
                    </span>
                    <span className="col-span-2 font-mono-code font-bold text-[#F5B731]">
                      {h.mplFinish}
                    </span>
                    <span className="col-span-3 text-right font-mono-code text-slate-200">
                      {h.intlSummary}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

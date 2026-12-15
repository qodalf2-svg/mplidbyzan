import { useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Flame,
  HelpCircle,
  Play,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ALL_PLAYERS, SEASONS, TEAM_ROSTERS } from './data/mplData';
import { getTodayDateKey, simulateRegularSeason } from './engine/gameEngine';
import type {
  CoachCard,
  DifficultyId,
  DraftedSlot,
  EraId,
  OrgId,
  Role,
  SeasonSimResult,
} from './types';
import { ArchiveView } from './components/ArchiveView';
import { CareerManagerView } from './components/CareerManagerView';
import { DraftStage } from './components/DraftStage';
import { LeaderboardView } from './components/LeaderboardView';
import { RoomMabarView } from './components/RoomMabarView';
import { SeasonSimulator } from './components/SeasonSimulator';
import { MplShieldLogo } from './components/TeamBadge';

type ActiveTab = 'main' | 'career' | 'room' | 'leaderboard' | 'archive';

interface ActiveSimState {
  mode: 'solo' | 'daily';
  era: EraId;
  difficulty: DifficultyId;
  dateKey?: string;
  teamName: string;
  teamTag: string;
  lineup: Record<Role, DraftedSlot>;
  result: SeasonSimResult;
}

function makeSoloSeed(): string {
  return `solo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [tab, setTab] = useState<ActiveTab>('main');
  // Inside 'main' tab: 'home' (clean EVOS-style mode picker) | 'solo' | 'daily'
  const [playView, setPlayView] = useState<'home' | 'solo' | 'daily'>('home');
  const [soloEra, setSoloEra] = useState<EraId>('all');
  const [soloDifficulty, setSoloDifficulty] = useState<DifficultyId>('normal');
  const [soloSeed, setSoloSeed] = useState<string>(() => makeSoloSeed());
  const [activeSim, setActiveSim] = useState<ActiveSimState | null>(null);
  const [howToOpen, setHowToOpen] = useState(false);

  const todayKey = getTodayDateKey();
  const dailySeed = `mpl-id-daily-${todayKey}`;

  const handleTabChange = (next: ActiveTab) => {
    setActiveSim(null);
    if (next === 'main') {
      setPlayView('home');
    }
    setTab(next);
  };

  const handleStartSoloMode = (diff: DifficultyId) => {
    setSoloDifficulty(diff);
    setSoloSeed(makeSoloSeed());
    setActiveSim(null);
    setPlayView('solo');
    setTab('main');
  };

  const handleStartDaily = () => {
    setActiveSim(null);
    setPlayView('daily');
    setTab('main');
  };

  const handleCompleteDraft = (
    mode: 'solo' | 'daily',
    payload: {
      lineup: Record<Role, DraftedSlot>;
      teamName: string;
      teamTag: string;
      budgetSpent?: number;
      replacedOrgId: OrgId;
      userOrgId?: OrgId;
      coach?: CoachCard;
    },
  ) => {
    const era: EraId = mode === 'daily' ? 'all' : soloEra;
    const difficulty: DifficultyId = mode === 'daily' ? 'normal' : soloDifficulty;
    const seed = mode === 'daily' ? dailySeed : soloSeed;
    const result = simulateRegularSeason(
      payload.lineup,
      payload.teamName,
      payload.teamTag,
      era,
      seed,
      difficulty,
      payload.budgetSpent ?? 0,
      {
        replacedOrgId: payload.replacedOrgId,
        userOrgId: payload.userOrgId,
        coach: payload.coach,
      },
    );
    setActiveSim({
      mode,
      era,
      difficulty,
      dateKey: mode === 'daily' ? todayKey : undefined,
      teamName: payload.teamName,
      teamTag: payload.teamTag,
      lineup: payload.lineup,
      result,
    });
  };

  const handlePlayAgain = () => {
    if (activeSim?.mode === 'solo') {
      setSoloSeed(makeSoloSeed());
    }
    setActiveSim(null);
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof Swords;
  }[] = [
    { id: 'main', label: 'Main', icon: Swords },
    { id: 'career', label: 'Karir', icon: Briefcase },
    { id: 'room', label: 'Room', icon: Users },
    { id: 'leaderboard', label: 'Peringkat', icon: Trophy },
    { id: 'archive', label: 'Arsip', icon: BookOpen },
  ];

  const isInActiveRun = tab === 'main' && playView !== 'home';

  return (
    <div className="min-h-screen mpl-studio-canvas flex flex-col pb-24 md:pb-0">
      {/* Clean Minimal Top Header (EVOS 16-0 clarity) */}
      <header className="sticky top-0 z-30 bg-[#080D16]/95 border-b border-white/[0.08]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => handleTabChange('main')}
            className="flex items-center gap-2.5 text-left"
          >
            <MplShieldLogo />
            <div className="flex items-center gap-2">
              <span className="font-display text-2xl sm:text-3xl font-black tracking-wide text-white leading-none">
                MPL ID <span className="text-[#F5B731]">16-0</span>
              </span>
              <span className="px-1.5 py-0.5 rounded border border-rose-500/40 text-rose-300 font-mono-code text-[10px] font-bold">
                S1-S18
              </span>
            </div>
          </button>

          {/* Desktop Center/Right Nav Tabs */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`relative inline-flex items-center gap-2 px-3.5 h-14 text-xs font-bold tracking-wide transition-colors ${
                    active
                      ? 'text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-[2px] bg-[#E11D48]" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Helper / Back to Mode */}
          <div className="flex items-center gap-2">
            {isInActiveRun ? (
              <button
                type="button"
                onClick={() => {
                  setActiveSim(null);
                  setPlayView('home');
                }}
                className="px-3 py-1.5 rounded-lg border border-white/12 text-xs font-semibold text-slate-300 hover:text-white hover:border-white/25 transition-colors"
              >
                Ganti Mode
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setHowToOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-400 hover:text-white transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Cara main</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {/* HOME / MODE PICKER SCREEN (Clean EVOS 16-0 Inspired Layout) */}
        {tab === 'main' && playView === 'home' && (
          <div className="max-w-3xl mx-auto pt-4 sm:pt-10 animate-roll-reveal">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-start">
              {/* LEFT: Iconic "Target 16-0" Hero */}
              <div className="md:col-span-5 space-y-5">
                <div>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-400 mb-1">
                    <span>Target MPL ID</span>
                    <span className="font-mono-code text-[11px] text-rose-400">
                      S1-S18
                    </span>
                  </div>
                  <h1 className="font-display text-[92px] sm:text-[116px] font-black leading-[0.86] tracking-tight text-white select-none">
                    16<span className="text-[#E11D48]">-</span>0
                  </h1>
                  {/* 16 Match Target Slots */}
                  <div className="grid grid-cols-16 gap-1 mt-4" aria-hidden="true">
                    {Array.from({ length: 16 }).map((_, i) => (
                      <span
                        key={i}
                        className="h-1.5 rounded-sm bg-slate-800"
                      />
                    ))}
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Putar roda tim MPL ID Season 1 sampai 18, pilih 5 pemain terbaik, lalu kejar rekor sempurna 16-0 hingga panggung M-Series.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold text-slate-400">
                  <button
                    type="button"
                    onClick={() => setHowToOpen(true)}
                    className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
                  >
                    <HelpCircle className="w-4 h-4" aria-hidden="true" />
                    Cara main
                  </button>
                  <button
                    type="button"
                    onClick={handleStartDaily}
                    className="inline-flex items-center gap-1.5 text-[#F5B731] hover:text-amber-300 transition-colors"
                  >
                    <Flame className="w-4 h-4" aria-hidden="true" />
                    Daily Challenge ({todayKey.slice(5)})
                  </button>
                </div>
              </div>

              {/* RIGHT: Ultra-Clean Mode Picker Stack (One Click to Play!) */}
              <div className="md:col-span-7 space-y-3">
                {/* Primary Hero CTA: Mode Sedang (Pro) */}
                <button
                  type="button"
                  onClick={() => handleStartSoloMode('normal')}
                  className="w-full text-left px-5 py-4 rounded-xl bg-[#E11D48] hover:bg-[#F43F5E] text-white flex items-center justify-between gap-4 transition-colors shadow-lg shadow-rose-950/40"
                >
                  <div>
                    <div className="font-display text-3xl font-black tracking-wide leading-none uppercase">
                      Sedang (Pro)
                    </div>
                    <div className="text-xs text-rose-100/90 mt-1">
                      Agak susah · 2x reroll, penalti role, momentum liga MPL ID
                    </div>
                  </div>
                  <Play className="w-6 h-6 fill-current shrink-0" aria-hidden="true" />
                </button>

                {/* Mode Sulit (Manager) */}
                <button
                  type="button"
                  onClick={() => handleStartSoloMode('hardcore')}
                  className="w-full text-left px-5 py-4 rounded-xl bg-[#0E1523] hover:bg-[#141E30] border border-white/10 hover:border-[#F5B731]/50 flex items-center justify-between gap-4 transition-colors"
                >
                  <div>
                    <div className="font-display text-2xl font-black tracking-wide text-white leading-none uppercase">
                      Sulit (Manager)
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Pakai Salary Cap, 3 Mandat Harapan Fans &amp; risiko #CoachOut
                    </div>
                  </div>
                  <div className="font-display text-2xl font-black text-[#F5B731] shrink-0 tabular-nums">
                    Rp 46,5M
                  </div>
                </button>

                {/* Mode Mudah (Sandbox) */}
                <button
                  type="button"
                  onClick={() => handleStartSoloMode('sandbox')}
                  className="w-full text-left px-5 py-3.5 rounded-xl bg-[#0E1523] hover:bg-[#141E30] border border-white/10 hover:border-emerald-400/45 flex items-center justify-between gap-4 transition-colors"
                >
                  <div>
                    <div className="font-display text-2xl font-black tracking-wide text-white leading-none uppercase">
                      Mudah (Sandbox)
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      Reroll bebas, bisa cari &amp; pilih pemain S1-S18 sesukamu
                    </div>
                  </div>
                  <span className="font-mono-code text-xs font-bold text-emerald-400 shrink-0">
                    BEBAS
                  </span>
                </button>

                {/* Mode Karir Manager */}
                <div className="pt-2 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => handleTabChange('career')}
                    className="w-full text-left px-5 py-3.5 rounded-xl bg-[#0E1523] hover:bg-[#141E30] border border-white/10 hover:border-white/25 flex items-center justify-between gap-4 transition-colors"
                  >
                    <div>
                      <div className="font-display text-2xl font-black tracking-wide text-white leading-none uppercase">
                        Karir Manager MPL ID
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        Pimpin 1 dari 9 klub lintas musim · Transfer · 5 Turnamen Internasional
                      </div>
                    </div>
                    <Briefcase className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SOLO DRAFT / SIM */}
        {tab === 'main' &&
          playView === 'solo' &&
          (activeSim && activeSim.mode === 'solo' ? (
            <SeasonSimulator
              mode="solo"
              era={activeSim.era}
              teamName={activeSim.teamName}
              teamTag={activeSim.teamTag}
              lineup={activeSim.lineup}
              result={activeSim.result}
              onPlayAgain={handlePlayAgain}
              onGoLeaderboard={() => handleTabChange('leaderboard')}
            />
          ) : (
            <DraftStage
              mode="solo"
              era={soloEra}
              difficulty={soloDifficulty}
              seed={soloSeed}
              defaultTeamName="MPL ALL-STARS ID"
              defaultTeamTag="MPL"
              onChangeEra={(nextEra) => {
                setSoloEra(nextEra);
                setSoloSeed(makeSoloSeed());
              }}
              onChangeDifficulty={(nextDiff) => {
                setSoloDifficulty(nextDiff);
                setSoloSeed(makeSoloSeed());
              }}
              onNewSoloSeed={() => setSoloSeed(makeSoloSeed())}
              onOpenHowTo={() => setHowToOpen(true)}
              onCompleteDraft={(payload) => handleCompleteDraft('solo', payload)}
            />
          ))}

        {/* DAILY CHALLENGE */}
        {tab === 'main' &&
          playView === 'daily' &&
          (activeSim && activeSim.mode === 'daily' ? (
            <SeasonSimulator
              mode="daily"
              era="all"
              dateKey={todayKey}
              teamName={activeSim.teamName}
              teamTag={activeSim.teamTag}
              lineup={activeSim.lineup}
              result={activeSim.result}
              onPlayAgain={() => setActiveSim(null)}
              onGoLeaderboard={() => handleTabChange('leaderboard')}
            />
          ) : (
            <DraftStage
              mode="daily"
              era="all"
              seed={dailySeed}
              dateKey={todayKey}
              defaultTeamName={`DAILY ${todayKey.slice(5)}`}
              defaultTeamTag="DAY"
              onOpenHowTo={() => setHowToOpen(true)}
              onCompleteDraft={(payload) => handleCompleteDraft('daily', payload)}
            />
          ))}

        {tab === 'career' && <CareerManagerView />}
        {tab === 'room' && <RoomMabarView />}
        {tab === 'archive' && <ArchiveView />}
        {tab === 'leaderboard' && (
          <LeaderboardView
            onStartDaily={handleStartDaily}
            onStartSolo={() => handleStartSoloMode('normal')}
          />
        )}
      </main>

      {/* Clean Minimal Footer (Desktop) */}
      <footer className="hidden md:block border-t border-white/[0.06] bg-[#060A12]">
        <div className="max-w-5xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            MPL ID 16-0 (mplidbyzan). Data sejarah MPL Indonesia S1-S{SEASONS[SEASONS.length - 1].season}.
          </span>
          <span className="font-mono-code">
            {SEASONS.length} Season · {TEAM_ROSTERS.length} Roster · {ALL_PLAYERS.length} Pemain
          </span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (EVOS 16-0 Style) */}
      <nav
        aria-label="Navigasi Mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#080D16]/95 border-t border-white/10 grid grid-cols-5"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabChange(item.id)}
              className={`flex flex-col items-center justify-center py-2.5 gap-1 text-[10px] font-bold transition-colors ${
                active ? 'text-[#E11D48]' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* CARA MAIN MODAL */}
      {howToOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setHowToOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#0E1523] border border-white/15 rounded-2xl overflow-hidden animate-roll-reveal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <h2 className="font-display text-3xl font-black text-white uppercase leading-none">
                Cara Main MPL ID 16-0
              </h2>
              <button
                type="button"
                onClick={() => setHowToOpen(false)}
                aria-label="Tutup panduan"
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <ol className="p-5 space-y-3 text-xs sm:text-sm text-slate-300 list-decimal list-inside">
              <li>
                <strong className="text-white">Putar roda.</strong> Kamu dapat satu tim MPL ID dari satu season (S1-S18), lalu klik 1 pemain untuk masuk ke timmu.
              </li>
              <li>
                <strong className="text-white">Isi 5 role.</strong> EXP, Jungler, Mid, Gold, dan Roam. Pemain di posisi aslinya dapat 100% OVR; off-role kena penalti rating.
              </li>
              <li>
                <strong className="text-white">Kejar sinergi.</strong> Gabungkan pemain satu klub, satu season, atau sesama juara MPL ID untuk bonus rating besar.
              </li>
              <li>
                <strong className="text-white">Main satu musim (16 laga).</strong> 6 besar lolos ke MPL ID Playoffs (Bo5/Bo7), lalu Top 2 lolos ke 5 turnamen internasional (MPLI, ESL SPS, MSC, GoTF, M-Series).
              </li>
              <li>
                <strong className="text-white">Putar roda coach &amp; Simulasi 2D ala EVOS 16-0.</strong> Setelah 5 pemain lengkap, putar roda coach untuk bonus Reuni &amp; skill khusus, lalu saksikan Peta 2D taktis (zoom otomatis di teamfight/Lord), timeline play-by-play, statistik K/D/A, dan klasemen MPL ID S18 live!
              </li>
            </ol>
            <div className="px-5 py-3.5 border-t border-white/10 bg-[#080D16] text-right">
              <button
                type="button"
                onClick={() => setHowToOpen(false)}
                className="px-5 py-2 rounded-lg bg-[#E11D48] hover:bg-[#F43F5E] text-white text-xs font-bold"
              >
                Mengerti, Gas Main!
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

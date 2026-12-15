import { useState } from 'react';
import { ALL_PLAYERS, SEASONS, TEAM_ROSTERS } from './data/mplData';
import { getTodayDateKey, simulateRegularSeason } from './engine/gameEngine';
import type {
  DifficultyId,
  DraftedSlot,
  EraId,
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

type ActiveTab = 'solo' | 'career' | 'daily' | 'room' | 'archive' | 'leaderboard';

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
  const [tab, setTab] = useState<ActiveTab>('solo');
  const [soloEra, setSoloEra] = useState<EraId>('all');
  const [soloDifficulty, setSoloDifficulty] = useState<DifficultyId>('normal');
  const [soloSeed, setSoloSeed] = useState<string>(() => makeSoloSeed());
  const [activeSim, setActiveSim] = useState<ActiveSimState | null>(null);

  const todayKey = getTodayDateKey();
  const dailySeed = `mpl-id-daily-${todayKey}`;

  const handleTabChange = (next: ActiveTab) => {
    setActiveSim(null);
    setTab(next);
  };

  const handleCompleteDraft = (
    mode: 'solo' | 'daily',
    payload: {
      lineup: Record<Role, DraftedSlot>;
      teamName: string;
      teamTag: string;
      budgetSpent?: number;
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

  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'solo', label: 'Draft 16-0' },
    { id: 'career', label: 'Karir Manager' },
    { id: 'daily', label: 'Daily' },
    { id: 'room', label: 'Mabar' },
    { id: 'archive', label: 'Arsip S1-S18' },
    { id: 'leaderboard', label: 'Klasemen' },
  ];

  return (
    <div className="min-h-screen mpl-studio-canvas flex flex-col">
      {/* Solid Broadcast Navigation Header */}
      <header className="sticky top-0 z-30 bg-[#0B0B0D] border-b border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => handleTabChange('solo')}
            className="flex items-center gap-3 py-3 text-left"
          >
            <MplShieldLogo />
            <div className="flex items-baseline gap-2">
              <span className="font-display text-3xl font-black tracking-wide text-white leading-none">
                MPL ID <span className="text-[#E5B94C]">16-0</span>
              </span>
              <span className="hidden sm:inline font-mono-code text-[11px] font-semibold text-zinc-500">
                S1-S18
              </span>
            </div>
          </button>

          <nav
            aria-label="Navigasi Utama"
            className="flex items-center gap-1 sm:gap-2 overflow-x-auto max-w-full"
          >
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleTabChange(item.id)}
                  className={`relative px-3 py-4 text-xs font-bold tracking-wide uppercase whitespace-nowrap transition-colors ${
                    active
                      ? 'text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E11D48]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
        {tab === 'solo' &&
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
              onCompleteDraft={(payload) => handleCompleteDraft('solo', payload)}
            />
          ))}

        {tab === 'daily' &&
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
              onCompleteDraft={(payload) => handleCompleteDraft('daily', payload)}
            />
          ))}

        {tab === 'career' && <CareerManagerView />}

        {tab === 'room' && <RoomMabarView />}

        {tab === 'archive' && <ArchiveView />}

        {tab === 'leaderboard' && (
          <LeaderboardView
            onStartDaily={() => handleTabChange('daily')}
            onStartSolo={() => handleTabChange('solo')}
          />
        )}
      </main>

      {/* Editorial Footer */}
      <footer className="border-t border-zinc-800/80 bg-[#08080A]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span>
            MPL ID 16-0 Simulator. Arsip MPL Indonesia Season 1 (2018) sampai Season {SEASONS[SEASONS.length - 1].season} (2026).
          </span>
          <span className="font-mono-code">
            {SEASONS.length} Season / {TEAM_ROSTERS.length} Roster / {ALL_PLAYERS.length} Pemain
          </span>
        </div>
      </footer>
    </div>
  );
}

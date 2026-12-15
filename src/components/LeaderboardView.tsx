import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchLeaderboard } from '../engine/api';
import { getTodayDateKey } from '../engine/gameEngine';
import type { LeaderboardEntry } from '../types';
import { TeamBadge } from './TeamBadge';

export function LeaderboardView({
  onStartDaily,
  onStartSolo,
}: {
  onStartDaily: () => void;
  onStartSolo: () => void;
}) {
  const [tab, setTab] = useState<'solo' | 'daily'>('solo');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [source, setSource] = useState<'server' | 'local'>('server');
  const [loading, setLoading] = useState(true);
  const dateKey = getTodayDateKey();

  const load = async () => {
    setLoading(true);
    const data = await fetchLeaderboard(tab, tab === 'daily' ? dateKey : undefined);
    setEntries(data.entries);
    setSource(data.source);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [tab]);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="bg-[#121216] border border-zinc-800 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono-code text-[10px] font-bold uppercase text-[#E5B94C] tracking-wider">
            Hall of Fame MPL ID 16-0
          </div>
          <h1 className="font-display text-4xl font-black text-white uppercase leading-none mt-1">
            Papan Klasemen Pemain
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Peringkat berdasarkan Match Wins, Game Diff, dan Rating akhir.
            {source === 'local' ? ' (Penyimpanan Lokal)' : ''}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTab('solo')}
            className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wide border transition-colors ${
              tab === 'solo'
                ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                : 'bg-transparent text-zinc-400 border-zinc-700 hover:text-white'
            }`}
          >
            All-Time Solo
          </button>
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wide border transition-colors ${
              tab === 'daily'
                ? 'bg-[#E5B94C] text-zinc-950 border-[#E5B94C]'
                : 'bg-transparent text-zinc-400 border-zinc-700 hover:text-white'
            }`}
          >
            Daily ({dateKey})
          </button>
          <button
            type="button"
            onClick={load}
            aria-label="Muat ulang klasemen"
            className="p-2 bg-transparent text-zinc-400 border border-zinc-700 hover:text-white"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </section>

      <section className="bg-[#121216] border border-zinc-800">
        {loading ? (
          <div className="p-10 text-center text-xs text-zinc-500">
            Memuat data klasemen...
          </div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <h2 className="font-display text-3xl font-black text-white uppercase">
              Belum Ada Rekor Tersimpan
            </h2>
            <p className="text-xs text-zinc-400 max-w-sm mx-auto">
              Selesaikan simulasi Regular Season 16 match lalu simpan skor skuadmu ke papan klasemen ini.
            </p>
            <button
              type="button"
              onClick={tab === 'daily' ? onStartDaily : onStartSolo}
              className="px-5 py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase tracking-wide"
            >
              {tab === 'daily' ? 'Main Daily Challenge' : 'Mulai Solo Draft'}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {entries.map((entry, idx) => (
              <div key={entry.id} className="px-5 py-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`font-display text-3xl font-black w-8 text-center tabular-nums leading-none ${
                        idx === 0
                          ? 'text-[#E5B94C]'
                          : idx <= 2
                            ? 'text-zinc-200'
                            : 'text-zinc-500'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-white">
                          {entry.playerName}
                        </span>
                        <span className="font-mono-code text-[10px] font-bold text-zinc-400">
                          [{entry.teamTag}]
                        </span>
                        {entry.wins === 16 && (
                          <span className="px-1.5 py-0.5 bg-[#E5B94C]/15 text-[#E5B94C] font-mono-code text-[10px] font-bold border border-[#E5B94C]/35">
                            16-0 IMMORTAL
                          </span>
                        )}
                      </div>
                      <div className="font-mono-code text-[11px] text-zinc-500 mt-0.5">
                        Rating {entry.finalRating.toFixed(1)} / Pool{' '}
                        {entry.era.toUpperCase()}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div
                      className={`font-display text-4xl font-black leading-none tabular-nums ${
                        entry.wins === 16 ? 'text-[#E5B94C]' : 'text-white'
                      }`}
                    >
                      {entry.wins}-{entry.losses}
                    </div>
                    <div
                      className={`font-mono-code text-[11px] font-bold ${
                        entry.netGameWin >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      Diff {entry.netGameWin >= 0 ? `+${entry.netGameWin}` : entry.netGameWin}
                    </div>
                  </div>
                </div>

                {entry.roster && entry.roster.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {entry.roster.map((r) => (
                      <span
                        key={`${entry.id}-${r.role}`}
                        className="inline-flex items-center gap-1.5 px-2 py-1 bg-[#0E0E12] border border-zinc-800 text-[11px]"
                      >
                        <span className="font-mono-code text-[10px] text-zinc-500">
                          {r.role}
                        </span>
                        <TeamBadge orgId={r.orgId} size="xs" />
                        <span className="font-semibold text-zinc-200">{r.ign}</span>
                        <span className="font-mono-code text-[10px] text-zinc-500">
                          S{r.season}
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

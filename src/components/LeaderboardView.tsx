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
      <section className="bg-[#0E1523] border border-white/10 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono-code text-[10px] font-bold uppercase text-[#F5B731] tracking-wider">
            Hall of Fame MPL ID 16-0
          </div>
          <h1 className="font-display text-4xl font-black text-white uppercase leading-none mt-1">
            Papan Klasemen Pemain
          </h1>
          <p className="text-xs text-slate-400 mt-1">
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
                : 'bg-transparent text-slate-400 border-white/15 hover:text-white'
            }`}
          >
            All-Time Solo
          </button>
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`px-3.5 py-2 text-xs font-bold uppercase tracking-wide border transition-colors ${
              tab === 'daily'
                ? 'bg-[#F5B731] text-zinc-950 border-[#F5B731]'
                : 'bg-transparent text-slate-400 border-white/15 hover:text-white'
            }`}
          >
            Daily ({dateKey})
          </button>
          <button
            type="button"
            onClick={load}
            aria-label="Muat ulang klasemen"
            className="p-2 bg-transparent text-slate-400 border border-white/15 hover:text-white"
          >
            <RefreshCw
              className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </section>

      <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">
            Memuat data klasemen...
          </div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <h2 className="font-display text-3xl font-black text-white uppercase">
              Belum Ada Rekor Tersimpan
            </h2>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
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
          <div className="divide-y divide-white/[0.07]">
            {entries.map((entry, idx) => (
              <div key={entry.id} className="px-5 py-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`font-display text-3xl font-black w-8 text-center tabular-nums leading-none ${
                        idx === 0
                          ? 'text-[#F5B731]'
                          : idx <= 2
                            ? 'text-slate-100'
                            : 'text-slate-400'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-white">
                          {entry.playerName}
                        </span>
                        <span className="font-mono-code text-[10px] font-bold text-slate-400">
                          [{entry.teamTag}]
                        </span>
                        {entry.wins === 16 && (
                          <span className="px-1.5 py-0.5 bg-[#F5B731]/15 text-[#F5B731] font-mono-code text-[10px] font-bold border border-[#F5B731]/35">
                            16-0 IMMORTAL
                          </span>
                        )}
                      </div>
                      <div className="font-mono-code text-[11px] text-slate-400 mt-0.5">
                        Rating {entry.finalRating.toFixed(1)} / Pool{' '}
                        {entry.era.toUpperCase()}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div
                      className={`font-display text-4xl font-black leading-none tabular-nums ${
                        entry.wins === 16 ? 'text-[#F5B731]' : 'text-white'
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
                        className="inline-flex items-center gap-1.5 px-2 py-1 bg-[#0A101C] border border-white/10 text-[11px]"
                      >
                        <span className="font-mono-code text-[10px] text-slate-400">
                          {r.role}
                        </span>
                        <TeamBadge orgId={r.orgId} size="xs" />
                        <span className="font-semibold text-slate-100">{r.ign}</span>
                        <span className="font-mono-code text-[10px] text-slate-400">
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

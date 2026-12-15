import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { ALL_PLAYERS, SEASONS, TEAM_ROSTERS } from '../data/mplData';
import { PlacementPill, PlayerAvatar, PlayerBadge, TeamBadge } from './TeamBadge';

export function ArchiveView() {
  const [selectedSeason, setSelectedSeason] = useState<number>(18);
  const [query, setQuery] = useState('');

  const seasonMeta = useMemo(
    () => SEASONS.find((s) => s.season === selectedSeason) ?? SEASONS[0],
    [selectedSeason],
  );

  const seasonRosters = useMemo(
    () => TEAM_ROSTERS.filter((r) => r.season === selectedSeason),
    [selectedSeason],
  );

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return ALL_PLAYERS.filter(
      (p) =>
        p.ign.toLowerCase().includes(q) ||
        p.teamName.toLowerCase().includes(q) ||
        p.signatureHero.toLowerCase().includes(q) ||
        `s${p.season}` === q,
    ).sort((a, b) => b.ovr - a.ovr || b.season - a.season);
  }, [query]);

  return (
    <div className="space-y-6">
      {/* Editorial Archive Header & Search */}
      <section className="bg-[#0E1523] border border-white/10 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono-code text-[10px] font-bold uppercase text-[#F5B731] tracking-wider">
            Almanak MPL Indonesia (2018-2026)
          </div>
          <h1 className="font-display text-4xl font-black text-white tracking-wide uppercase leading-none mt-1">
            Arsip Sejarah MPL ID Season 1-18
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            {SEASONS.length} Season / {TEAM_ROSTERS.length} Roster Tim /{' '}
            {ALL_PLAYERS.length} Kartu Pemain.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari IGN, tim, hero, atau S4..."
            aria-label="Cari pemain atau tim di arsip"
            className="w-full pl-9 pr-3 py-2.5 bg-[#080D16] border border-white/15 text-xs text-white placeholder:text-slate-400 focus:border-[#E11D48] focus:outline-none"
          />
        </div>
      </section>

      {query.trim().length > 0 ? (
        <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-white/10 bg-[#0A101C]">
            <h2 className="font-display text-2xl font-black text-white uppercase">
              Hasil Pencarian "{query.trim()}" ({searchResults.length})
            </h2>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-xs font-bold text-rose-400 hover:text-rose-300"
            >
              Reset
            </button>
          </div>

          {searchResults.length === 0 ? (
            <p className="text-xs text-slate-400 py-10 text-center">
              Tidak ada pemain yang cocok. Coba cari Kairi, Lemon, Oura, Skylar, atau Shogun.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-slate-800/80">
              {searchResults.slice(0, 36).map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 bg-[#0E1523]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar
                      ign={p.ign}
                      orgId={p.orgId}
                      size="sm"
                      showOrgCorner
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-code text-[10px] font-bold text-slate-400">
                          {p.role}
                        </span>
                        <span className="font-bold text-sm text-white truncate">
                          {p.ign}
                        </span>
                        <span className="font-mono-code text-[11px] text-slate-400">
                          S{p.season}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {p.teamName} / {p.signatureHero}
                      </div>
                    </div>
                  </div>
                  <span className="font-display text-3xl font-black text-[#F5B731] tabular-nums shrink-0 leading-none">
                    {p.ovr}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Season Strip (S1 - S18) */}
          <div className="grid grid-cols-6 sm:grid-cols-9 lg:grid-cols-18 border border-white/10 bg-slate-800/80 gap-px">
            {SEASONS.map((s) => {
              const active = s.season === selectedSeason;
              return (
                <button
                  key={s.season}
                  type="button"
                  onClick={() => setSelectedSeason(s.season)}
                  className={`py-2.5 font-display text-xl font-black tracking-wide transition-colors ${
                    active
                      ? 'bg-[#E11D48] text-white'
                      : 'bg-[#0E1523] text-slate-400 hover:bg-[#141E30] hover:text-white'
                  }`}
                >
                  S{s.season}
                </button>
              );
            })}
          </div>

          {/* Season Spotlight Band */}
          <section className="bg-[#0E1523] border border-white/10 px-5 py-5 flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <TeamBadge orgId={seasonMeta.championOrg} size="lg" />
              <div>
                <div className="font-mono-code text-[11px] font-bold uppercase text-[#F5B731]">
                  Season {seasonMeta.season} ({seasonMeta.year}) /{' '}
                  {seasonMeta.era === 'classic'
                    ? 'Classic Era'
                    : seasonMeta.era === 'golden'
                      ? 'Golden Era'
                      : 'Modern Era'}
                </div>
                <h2 className="font-display text-4xl font-black text-white uppercase leading-none mt-1">
                  Juara: {seasonMeta.champion}
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Grand Final vs {seasonMeta.runnerUp} ({seasonMeta.finalsScore}).{' '}
                  {seasonMeta.headline}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-6 pl-5 border-l border-white/10">
              <div>
                <div className="font-mono-code text-[10px] font-bold uppercase text-[#F5B731]">
                  Finals MVP
                </div>
                <div className="font-display text-2xl font-black text-white uppercase mt-0.5 leading-none">
                  {seasonMeta.finalsMvp}
                </div>
              </div>
              <div className="h-9 w-px bg-slate-800/80" />
              <div>
                <div className="font-mono-code text-[10px] font-bold uppercase text-slate-400">
                  Regular MVP
                </div>
                <div className="font-display text-2xl font-black text-white uppercase mt-0.5 leading-none">
                  {seasonMeta.regularMvp}
                </div>
              </div>
            </div>
          </section>

          {/* Rosters in Selected Season */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {seasonRosters.map((roster) => (
              <section
                key={roster.id}
                className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden"
              >
                <div className="flex items-center justify-between px-4 py-3 bg-[#0A101C] border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <TeamBadge orgId={roster.orgId} size="sm" />
                    <h3 className="font-display text-2xl font-black text-white tracking-wide uppercase leading-none">
                      {roster.teamName}
                    </h3>
                  </div>
                  <PlacementPill placement={roster.placement} />
                </div>

                <div className="divide-y divide-white/[0.07]">
                  {roster.players.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#17171D]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar ign={p.ign} orgId={p.orgId} size="xs" />
                        <span className="font-mono-code w-9 text-[10px] font-bold text-slate-400 shrink-0">
                          {p.role}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-white">
                              {p.ign}
                            </span>
                            {p.badges?.slice(0, 2).map((b) => (
                              <PlayerBadge key={b} badge={b} />
                            ))}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.signatureHero}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-display text-2xl font-black tabular-nums leading-none ${
                          p.ovr >= 95 ? 'text-[#F5B731]' : 'text-slate-100'
                        }`}
                      >
                        {p.ovr}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

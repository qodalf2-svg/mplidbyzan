import { useEffect, useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import {
  createRoom,
  fetchRoom,
  joinRoom,
  startRoomDraft,
  submitRoomResult,
} from '../engine/api';
import { evaluateTeam, simulateRegularSeason } from '../engine/gameEngine';
import type { CoachCard, DraftedSlot, EraId, OrgId, Role, RoomState, SeasonSimResult } from '../types';
import { ROLES } from '../types';
import { DraftStage } from './DraftStage';
import { SeasonSimulator } from './SeasonSimulator';
import { TeamBadge } from './TeamBadge';

export function RoomMabarView() {
  const [playerName, setPlayerName] = useState('');
  const [teamTag, setTeamTag] = useState('MPL');
  const [era, setEra] = useState<EraId>('all');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [room, setRoom] = useState<RoomState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [mySim, setMySim] = useState<{
    lineup: Record<Role, DraftedSlot>;
    result: SeasonSimResult;
    teamName: string;
    teamTag: string;
  } | null>(null);
  const [viewingScoreboard, setViewingScoreboard] = useState(false);

  useEffect(() => {
    if (!room) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const updated = await fetchRoom(room.code);
        if (!cancelled) setRoom(updated);
      } catch {
        // silent retry
      }
    };
    const id = setInterval(poll, 2500);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [room?.code]);

  const handleCreate = async () => {
    if (!playerName.trim()) {
      setError('Isi nama atau IGN kamu dulu sebelum membuat room.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const data = await createRoom(
        playerName.trim(),
        (teamTag.trim() || 'MPL').toUpperCase().slice(0, 4),
        era,
      );
      setRoom(data.room);
      setPlayerId(data.playerId);
      setMySim(null);
      setViewingScoreboard(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat room.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    if (!playerName.trim() || !joinCode.trim()) {
      setError('Isi nama/IGN dan kode room dulu.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const data = await joinRoom(
        joinCode.trim().toUpperCase(),
        playerName.trim(),
        (teamTag.trim() || 'MPL').toUpperCase().slice(0, 4),
      );
      setRoom(data.room);
      setPlayerId(data.playerId);
      setMySim(null);
      setViewingScoreboard(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal gabung ke room.');
    } finally {
      setLoading(false);
    }
  };

  const handleStart = async () => {
    if (!room || !playerId) return;
    setError(null);
    try {
      const updated = await startRoomDraft(room.code, playerId);
      setRoom(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memulai draft.');
    }
  };

  const handleCompleteRoomDraft = async (payload: {
    lineup: Record<Role, DraftedSlot>;
    teamName: string;
    teamTag: string;
    replacedOrgId: OrgId;
    userOrgId?: OrgId;
    coach?: CoachCard;
  }) => {
    if (!room || !playerId) return;
    const evaluation = evaluateTeam(payload.lineup);
    const simResult = simulateRegularSeason(
      payload.lineup,
      payload.teamName,
      payload.teamTag,
      room.era,
      room.seed,
      'normal',
      0,
      {
        replacedOrgId: payload.replacedOrgId,
        userOrgId: payload.userOrgId,
        coach: payload.coach,
      },
    );
    setMySim({
      lineup: payload.lineup,
      result: simResult,
      teamName: payload.teamName,
      teamTag: payload.teamTag,
    });
    setViewingScoreboard(false);

    try {
      const updated = await submitRoomResult(room.code, playerId, {
        wins: simResult.wins,
        losses: simResult.losses,
        netGameWin: simResult.netGameWin,
        finalRating: evaluation.finalRating,
        roster: ROLES.map((role) => ({
          role,
          ign: payload.lineup[role].player.ign,
          season: payload.lineup[role].player.season,
          orgId: payload.lineup[role].player.orgId,
          ovr: payload.lineup[role].effectiveOvr,
        })),
      });
      setRoom(updated);
    } catch {
      // still show local sim
    }
  };

  const copyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const isHost = room && room.players[0]?.id === playerId;
  const sortedRoomPlayers = room
    ? [...room.players].sort((a, b) => {
        if (a.submitted !== b.submitted) return a.submitted ? -1 : 1;
        if ((b.wins ?? -1) !== (a.wins ?? -1)) return (b.wins ?? -1) - (a.wins ?? -1);
        if ((b.netGameWin ?? -99) !== (a.netGameWin ?? -99))
          return (b.netGameWin ?? -99) - (a.netGameWin ?? -99);
        return (b.finalRating ?? 0) - (a.finalRating ?? 0);
      })
    : [];

  if (!room) {
    return (
      <div className="max-w-3xl mx-auto">
        <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
          <div className="px-6 py-5 border-b border-white/10 bg-[#0A101C]">
            <div className="font-mono-code text-[10px] font-bold uppercase text-[#F5B731] tracking-wider">
              Multiplayer Draft Arena
            </div>
            <h1 className="font-display text-4xl font-black text-white uppercase leading-none mt-1">
              Room Mabar MPL ID 16-0
            </h1>
            <p className="text-xs text-slate-400 mt-1.5">
              Semua peserta di room mendapat urutan roll Tim dan Season yang sama persis. Adu strategi racik sinergi di seed identik.
            </p>
          </div>

          <div className="p-6 space-y-5">
            {error && (
              <div className="px-4 py-3 bg-rose-500/12 border border-rose-500/40 text-xs font-semibold text-rose-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="mabar-name"
                  className="block font-mono-code text-[10px] uppercase text-slate-400 mb-1.5"
                >
                  Nama / IGN Kamu
                </label>
                <input
                  id="mabar-name"
                  type="text"
                  maxLength={20}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Masukkan IGN"
                  className="w-full px-3.5 py-2.5 bg-[#080D16] border border-white/15 text-sm text-white placeholder:text-zinc-600 focus:border-[#E11D48] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="mabar-tag"
                  className="block font-mono-code text-[10px] uppercase text-slate-400 mb-1.5"
                >
                  Tag Tim
                </label>
                <input
                  id="mabar-tag"
                  type="text"
                  maxLength={4}
                  value={teamTag}
                  onChange={(e) => setTeamTag(e.target.value.toUpperCase())}
                  placeholder="MPL"
                  className="w-full px-3.5 py-2.5 bg-[#080D16] border border-white/15 text-sm font-mono-code font-bold uppercase text-white focus:border-[#E11D48] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 border-t border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10 bg-[#0A101C]">
            <div className="p-6 space-y-4">
              <h2 className="font-display text-2xl font-black text-white uppercase">
                Buat Room Baru
              </h2>
              <div>
                <label
                  htmlFor="mabar-era"
                  className="block font-mono-code text-[10px] uppercase text-slate-400 mb-1.5"
                >
                  Pool Era MPL ID
                </label>
                <select
                  id="mabar-era"
                  value={era}
                  onChange={(e) => setEra(e.target.value as EraId)}
                  className="w-full px-3 py-2.5 bg-[#080D16] border border-white/15 text-xs font-semibold text-white focus:border-[#E11D48] focus:outline-none"
                >
                  <option value="all">All-Time (Season 1-18)</option>
                  <option value="classic">Classic Era (Season 1-6)</option>
                  <option value="golden">Golden Era (Season 7-12)</option>
                  <option value="modern">Modern Era (Season 13-18)</option>
                </select>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleCreate}
                className="w-full py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase tracking-wide transition-colors disabled:opacity-50"
              >
                {loading ? 'Membuat Room...' : 'Buat Room & Dapatkan Kode'}
              </button>
            </div>

            <div className="p-6 space-y-4">
              <h2 className="font-display text-2xl font-black text-white uppercase">
                Gabung Room Teman
              </h2>
              <div>
                <label
                  htmlFor="mabar-code"
                  className="block font-mono-code text-[10px] uppercase text-slate-400 mb-1.5"
                >
                  Kode Room (6 Karakter)
                </label>
                <input
                  id="mabar-code"
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Kode room"
                  className="w-full px-3 py-2.5 bg-[#080D16] border border-white/15 text-xs font-mono-code font-bold uppercase text-white placeholder:text-zinc-600 focus:border-[#F5B731] focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={handleJoin}
                className="w-full py-2.5 bg-[#F5B731] hover:bg-[#d4a738] text-zinc-950 text-xs font-bold uppercase tracking-wide transition-colors disabled:opacity-50"
              >
                {loading ? 'Masuk Room...' : 'Gabung Sekarang'}
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (room.status === 'drafting' && !mySim) {
    return (
      <DraftStage
        mode="room"
        era={room.era}
        seed={room.seed}
        roomCode={room.code}
        defaultTeamName={playerName || 'SQUAD MABAR'}
        defaultTeamTag={teamTag || 'MPL'}
        onCompleteDraft={handleCompleteRoomDraft}
      />
    );
  }

  if (mySim && !viewingScoreboard) {
    return (
      <SeasonSimulator
        mode="room"
        era={room.era}
        teamName={mySim.teamName}
        teamTag={mySim.teamTag}
        lineup={mySim.lineup}
        result={mySim.result}
        onPlayAgain={() => setViewingScoreboard(true)}
      />
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="bg-[#0E1523] border border-white/10 px-5 py-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono-code text-[10px] font-bold uppercase text-slate-400">
            Room Mabar / Pool {room.era.toUpperCase()}
          </div>
          <div className="flex items-center gap-3 mt-1.5">
            <h1 className="font-mono-code text-4xl font-black text-[#F5B731] tracking-widest leading-none">
              {room.code}
            </h1>
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-transparent hover:bg-slate-800/80 border border-white/15 text-xs font-bold text-slate-100"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Salin Kode
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {room.status === 'lobby' && isHost && (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#E11D48] hover:bg-[#BE123C] text-white font-display text-2xl font-black tracking-wider uppercase"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              Mulai Draft Serentak
            </button>
          )}
          {room.status === 'lobby' && !isHost && (
            <span className="px-4 py-2.5 bg-[#0A101C] border border-white/10 text-xs text-slate-200">
              Menunggu Host ({room.hostName}) memulai draft...
            </span>
          )}
          {mySim && (
            <button
              type="button"
              onClick={() => setViewingScoreboard(false)}
              className="px-4 py-2.5 bg-transparent hover:bg-slate-800/80 text-xs font-bold text-slate-100 border border-white/15"
            >
              Lihat Simulasiku
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setRoom(null);
              setPlayerId(null);
              setMySim(null);
            }}
            className="px-4 py-2.5 text-xs font-semibold text-slate-400 hover:text-white border border-white/10"
          >
            Keluar
          </button>
        </div>
      </section>

      <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 bg-[#0A101C] border-b border-white/10">
          <h2 className="font-display text-2xl font-black text-white uppercase">
            {room.status === 'lobby'
              ? `Peserta Lobby (${room.players.length})`
              : `Klasemen Room (${room.players.filter((p) => p.submitted).length}/${room.players.length} Selesai)`}
          </h2>
          <span className="font-mono-code text-[10px] text-slate-400">
            Sinkronisasi tiap 2.5 detik
          </span>
        </div>

        <div className="divide-y divide-white/[0.07]">
          {sortedRoomPlayers.map((p, idx) => (
            <div key={p.id} className="px-5 py-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`font-display text-3xl font-black w-8 text-center tabular-nums leading-none ${
                      idx === 0 && p.submitted
                        ? 'text-[#F5B731]'
                        : 'text-slate-400'
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-white">
                        {p.name}
                      </span>
                      <span className="font-mono-code text-[10px] font-bold text-slate-400">
                        [{p.teamTag}]
                      </span>
                      {p.id === playerId && (
                        <span className="font-mono-code text-[10px] font-bold text-rose-400">
                          YOU
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {p.submitted
                        ? `Final Rating: ${p.finalRating?.toFixed(1)}`
                        : room.status === 'lobby'
                          ? 'Siap di lobby'
                          : 'Sedang menyusun draft...'}
                    </div>
                  </div>
                </div>

                {p.submitted ? (
                  <div className="text-right">
                    <div
                      className={`font-display text-4xl font-black leading-none tabular-nums ${
                        p.wins === 16 ? 'text-[#F5B731]' : 'text-white'
                      }`}
                    >
                      {p.wins}-{p.losses}
                    </div>
                    <div className="font-mono-code text-[11px] text-emerald-400">
                      Diff {(p.netGameWin ?? 0) >= 0 ? `+${p.netGameWin}` : p.netGameWin}
                    </div>
                  </div>
                ) : (
                  <span className="font-mono-code text-[10px] uppercase text-slate-400">
                    {room.status === 'lobby' ? 'Menunggu' : 'Drafting'}
                  </span>
                )}
              </div>

              {p.submitted && p.roster && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1">
                  {p.roster.map((slot) => (
                    <div
                      key={slot.role}
                      className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 bg-[#0A101C] border border-white/10 text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <TeamBadge orgId={slot.orgId} size="xs" />
                        <span className="font-semibold text-slate-100 truncate">
                          {slot.ign}
                        </span>
                      </div>
                      <span className="font-mono-code text-slate-400 shrink-0">
                        S{slot.season}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

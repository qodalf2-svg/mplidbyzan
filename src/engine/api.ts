import type { EraId, LeaderboardEntry, RoomState } from '../types';

const LOCAL_LB_KEY = 'mpl_id_16_0_leaderboard_v1';

function readLocalLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_LB_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalLeaderboard(entries: LeaderboardEntry[]) {
  try {
    localStorage.setItem(LOCAL_LB_KEY, JSON.stringify(entries.slice(0, 100)));
  } catch {
    // Ignore storage quota issues
  }
}

export async function fetchLeaderboard(
  mode?: 'solo' | 'daily',
  dateKey?: string,
): Promise<{ entries: LeaderboardEntry[]; source: 'server' | 'local' }> {
  try {
    const params = new URLSearchParams();
    if (mode) params.set('mode', mode);
    if (dateKey) params.set('dateKey', dateKey);
    const res = await fetch(`/api/leaderboard?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.entries)) {
        return { entries: data.entries, source: 'server' };
      }
    }
  } catch {
    // fallback to localStorage
  }

  const local = readLocalLeaderboard().filter((e) => {
    if (mode && e.mode !== mode) return false;
    if (dateKey && e.dateKey !== dateKey) return false;
    return true;
  });
  return { entries: sortLeaderboard(local), source: 'local' };
}

export function sortLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.netGameWin !== a.netGameWin) return b.netGameWin - a.netGameWin;
    return b.finalRating - a.finalRating;
  });
}

export async function submitLeaderboardEntry(
  payload: Omit<LeaderboardEntry, 'id' | 'createdAt'>,
): Promise<{ entry: LeaderboardEntry; source: 'server' | 'local' }> {
  const localEntry: LeaderboardEntry = {
    ...payload,
    id: `lb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };

  try {
    const res = await fetch('/api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.entry) {
        return { entry: data.entry, source: 'server' };
      }
    }
  } catch {
    // fallback local
  }

  const existing = readLocalLeaderboard();
  saveLocalLeaderboard(sortLeaderboard([localEntry, ...existing]));
  return { entry: localEntry, source: 'local' };
}

export async function createRoom(
  hostName: string,
  teamTag: string,
  era: EraId,
): Promise<{ room: RoomState; playerId: string }> {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hostName, teamTag, era }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal membuat room. Pastikan server MPL ID aktif.');
  }
  return res.json();
}

export async function joinRoom(
  code: string,
  playerName: string,
  teamTag: string,
): Promise<{ room: RoomState; playerId: string }> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code.toUpperCase())}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerName, teamTag }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Room tidak ditemukan.');
  }
  return res.json();
}

export async function fetchRoom(code: string): Promise<RoomState> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code.toUpperCase())}`);
  if (!res.ok) {
    throw new Error('Room tidak ditemukan.');
  }
  const data = await res.json();
  return data.room;
}

export async function startRoomDraft(code: string, playerId: string): Promise<RoomState> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code.toUpperCase())}/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal memulai room.');
  }
  const data = await res.json();
  return data.room;
}

export async function submitRoomResult(
  code: string,
  playerId: string,
  payload: {
    wins: number;
    losses: number;
    netGameWin: number;
    finalRating: number;
    roster: { role: string; ign: string; season: number; orgId: string; ovr: number }[];
  },
): Promise<RoomState> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(code.toUpperCase())}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playerId, ...payload }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Gagal mengirim hasil ke room.');
  }
  const data = await res.json();
  return data.room;
}

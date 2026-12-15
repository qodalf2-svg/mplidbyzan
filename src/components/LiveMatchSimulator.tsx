import { useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Pause, Play, X } from 'lucide-react';
import { getOrgLogo } from '../data/mediaAssets';
import { evaluateTeam } from '../engine/gameEngine';
import type { DraftedSlot, OrgId, Role } from '../types';
import { ROLES } from '../types';
import { PlayerAvatar } from './TeamBadge';

const OFFICIAL_LANE_ICONS: Record<Role, string> = {
  EXP: '/logos/lanes/EXP.webp',
  JGL: '/logos/lanes/JGL.webp',
  MID: '/logos/lanes/MID.webp',
  GOLD: '/logos/lanes/GOLD.webp',
  ROAM: '/logos/lanes/ROAM.webp',
};

function RoleLaneIcon({
  role,
  side = 'BLUE',
  size = 18,
}: {
  role: Role;
  side?: 'BLUE' | 'RED';
  size?: number;
}) {
  return (
    <img
      src={OFFICIAL_LANE_ICONS[role]}
      alt={`${role} Lane`}
      width={size}
      height={size}
      className="object-contain select-none"
      style={{
        width: size,
        height: size,
        filter:
          side === 'RED'
            ? 'hue-rotate(135deg) saturate(2.1) brightness(1.08)'
            : 'brightness(1.12) saturate(1.15)',
      }}
    />
  );
}

export type CoachCallId =
  | 'STANDARD'
  | 'CONTEST_LORD'
  | 'INVADE_JUNGLE'
  | 'SPLIT_PUSH'
  | 'HIGHGROUND_DEF';

interface CoachCallMeta {
  id: CoachCallId;
  label: string;
  desc: string;
  target: [number, number];
}

const COACH_CALLS: CoachCallMeta[] = [
  {
    id: 'CONTEST_LORD',
    label: 'Contest Lord / Turtle',
    desc: 'Kumpulkan 5 pemain ke Lord Pit untuk teamfight objektif penentu.',
    target: [32.5, 30],
  },
  {
    id: 'INVADE_JUNGLE',
    label: 'Invade & Pickoff',
    desc: 'Jungler & Roamer tekan jungle atas lawan untuk kill snowball.',
    target: [58, 28],
  },
  {
    id: 'SPLIT_PUSH',
    label: 'Split Push Sidelane',
    desc: 'EXP Laner tekan turret bawah sementara 4 pemain zoning Mid.',
    target: [80, 90],
  },
  {
    id: 'HIGHGROUND_DEF',
    label: 'Defend Highground',
    desc: 'Tarik mundur ke inhibitor, lindungi Gold Laner buat late game.',
    target: [21, 79],
  },
];

interface PlayerLiveStat {
  role: Role;
  ign: string;
  hero: string;
  orgId: OrgId;
  ovr: number;
  level: number;
  hp: number;
  kills: number;
  deaths: number;
  assists: number;
  gold: number;
  x: number;
  y: number;
  alive: boolean;
}

interface EnemyUnit {
  role: Role;
  label: string;
  hp: number;
  x: number;
  y: number;
  alive: boolean;
}

interface CasterEvent {
  id: number;
  minute: string;
  type: 'KILL' | 'OBJECTIVE' | 'TURRET' | 'CALL' | 'FINISH';
  headline: string;
  text: string;
  favorable: boolean;
}

interface TurretNode {
  id: string;
  side: 'BLUE' | 'RED';
  lane: 'TOP' | 'MID' | 'BOT';
  tier: 1 | 2 | 3;
  x: number;
  y: number;
  alive: boolean;
}

// Calibrated to exact turret pads painted on /maps/land-of-dawn.jpg
const INITIAL_TURRETS: TurretNode[] = [
  // Blue side (bottom-left base at 14, 86)
  { id: 'b-t1', side: 'BLUE', lane: 'TOP', tier: 1, x: 7.5, y: 33, alive: true },
  { id: 'b-t2', side: 'BLUE', lane: 'TOP', tier: 2, x: 8, y: 55, alive: true },
  { id: 'b-t3', side: 'BLUE', lane: 'TOP', tier: 3, x: 8.5, y: 75.5, alive: true },
  { id: 'b-m1', side: 'BLUE', lane: 'MID', tier: 1, x: 40, y: 58, alive: true },
  { id: 'b-m2', side: 'BLUE', lane: 'MID', tier: 2, x: 33, y: 66, alive: true },
  { id: 'b-m3', side: 'BLUE', lane: 'MID', tier: 3, x: 21.5, y: 78.5, alive: true },
  { id: 'b-b1', side: 'BLUE', lane: 'BOT', tier: 1, x: 68, y: 92, alive: true },
  { id: 'b-b2', side: 'BLUE', lane: 'BOT', tier: 2, x: 46, y: 92, alive: true },
  { id: 'b-b3', side: 'BLUE', lane: 'BOT', tier: 3, x: 24.5, y: 91.5, alive: true },
  // Red side (top-right base at 85.5, 14.5)
  { id: 'r-t1', side: 'RED', lane: 'TOP', tier: 1, x: 30, y: 8, alive: true },
  { id: 'r-t2', side: 'RED', lane: 'TOP', tier: 2, x: 53, y: 8, alive: true },
  { id: 'r-t3', side: 'RED', lane: 'TOP', tier: 3, x: 75.5, y: 8.5, alive: true },
  { id: 'r-m1', side: 'RED', lane: 'MID', tier: 1, x: 60, y: 42, alive: true },
  { id: 'r-m2', side: 'RED', lane: 'MID', tier: 2, x: 67, y: 34, alive: true },
  { id: 'r-m3', side: 'RED', lane: 'MID', tier: 3, x: 78.5, y: 21.5, alive: true },
  { id: 'r-b1', side: 'RED', lane: 'BOT', tier: 1, x: 92, y: 67, alive: true },
  { id: 'r-b2', side: 'RED', lane: 'BOT', tier: 2, x: 92, y: 45, alive: true },
  { id: 'r-b3', side: 'RED', lane: 'BOT', tier: 3, x: 91.5, y: 24.5, alive: true },
];

function getAnchorPositions(call: CoachCallId, seconds: number) {
  const push = Math.min(18, Math.floor(seconds / 60));
  if (call === 'CONTEST_LORD') {
    // Clean tactical formation surrounding Lord Pit (32.5, 30)
    return {
      blue: {
        EXP: [16, 22],
        JGL: [31, 31],
        MID: [25, 45],
        GOLD: [42, 50],
        ROAM: [44, 29],
      },
      red: {
        EXP: [44, 15],
        JGL: [36, 23],
        MID: [55, 32],
        GOLD: [60, 20],
        ROAM: [52, 41],
      },
    } as const;
  }
  if (call === 'INVADE_JUNGLE') {
    return {
      blue: {
        EXP: [26, 12],
        JGL: [54, 24],
        MID: [49, 43],
        GOLD: [74, 88],
        ROAM: [63, 31],
      },
      red: {
        EXP: [40, 10],
        JGL: [64, 21],
        MID: [58, 37],
        GOLD: [86, 75],
        ROAM: [69, 32],
      },
    } as const;
  }
  if (call === 'SPLIT_PUSH') {
    return {
      blue: {
        EXP: [82, 90],
        JGL: [46, 46],
        MID: [39, 55],
        GOLD: [55, 58],
        ROAM: [51, 38],
      },
      red: {
        EXP: [88, 78],
        JGL: [57, 42],
        MID: [60, 46],
        GOLD: [66, 36],
        ROAM: [62, 50],
      },
    } as const;
  }
  if (call === 'HIGHGROUND_DEF') {
    return {
      blue: {
        EXP: [14, 68],
        JGL: [24, 74],
        MID: [19, 80],
        GOLD: [29, 86],
        ROAM: [33, 68],
      },
      red: {
        EXP: [25, 58],
        JGL: [36, 60],
        MID: [39, 68],
        GOLD: [45, 76],
        ROAM: [31, 65],
      },
    } as const;
  }
  return {
    blue: {
      EXP: [10 + push * 0.7, 26 - push * 0.5],
      JGL: [35 + push * 0.5, 52 - push * 0.5],
      MID: [44 + push * 0.4, 55 - push * 0.4],
      GOLD: [72 + push * 0.4, 90 - push * 0.3],
      ROAM: [49 + push * 0.4, 46 - push * 0.4],
    },
    red: {
      EXP: [34 - push * 0.2, 10 + push * 0.2],
      JGL: [63 - push * 0.4, 38 + push * 0.4],
      MID: [56 - push * 0.3, 44 + push * 0.3],
      GOLD: [90 - push * 0.2, 62 + push * 0.2],
      ROAM: [60 - push * 0.3, 40 + push * 0.3],
    },
  } as const;
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface LiveMatchSimulatorProps {
  stageTitle: string;
  teamName: string;
  teamTag: string;
  userOrgId?: OrgId;
  lineup: Record<Role, DraftedSlot>;
  opponentName: string;
  opponentShort: string;
  opponentLogo?: string;
  opponentOrgId?: OrgId;
  opponentRating: number;
  opponentStar: string;
  onClose: () => void;
  onFinishGame?: (won: boolean, summary: string) => void;
}

export function LiveMatchSimulator({
  stageTitle,
  teamName,
  teamTag,
  userOrgId,
  lineup,
  opponentName,
  opponentShort,
  opponentLogo,
  opponentOrgId,
  opponentRating,
  opponentStar,
  onClose,
  onFinishGame,
}: LiveMatchSimulatorProps) {
  const evaluation = useMemo(() => evaluateTeam(lineup), [lineup]);
  const userLogo = userOrgId ? getOrgLogo(userOrgId) : undefined;
  const oppLogoResolved =
    opponentLogo ?? (opponentOrgId ? getOrgLogo(opponentOrgId) : undefined);

  const [seconds, setSeconds] = useState(0);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(2);
  const [activeCall, setActiveCall] = useState<CoachCallId>('STANDARD');
  const [callCooldown, setCallCooldown] = useState(0);

  const [blueKills, setBlueKills] = useState(0);
  const [redKills, setRedKills] = useState(0);
  const [blueLords, setBlueLords] = useState(0);
  const [redLords, setRedLords] = useState(0);
  const [blueGoldK, setBlueGoldK] = useState(12.5);
  const [redGoldK, setRedGoldK] = useState(12.5);
  const [goldHistory, setGoldHistory] = useState<number[]>([0]);
  const [blueBaseHp, setBlueBaseHp] = useState(100);
  const [redBaseHp, setRedBaseHp] = useState(100);
  const [lordPos, setLordPos] = useState<{
    side: 'BLUE' | 'RED';
    x: number;
    y: number;
  } | null>(null);
  const [clashPing, setClashPing] = useState<{
    x: number;
    y: number;
    side: 'BLUE' | 'RED';
  } | null>(null);
  const [banner, setBanner] = useState<{
    title: string;
    subtitle: string;
    favorable: boolean;
  } | null>(null);
  const [winner, setWinner] = useState<'BLUE' | 'RED' | null>(null);

  const [turrets, setTurrets] = useState<TurretNode[]>(() =>
    INITIAL_TURRETS.map((t) => ({ ...t })),
  );

  const [players, setPlayers] = useState<PlayerLiveStat[]>(() =>
    ROLES.map((role) => {
      const s = lineup[role];
      return {
        role,
        ign: s.player.ign,
        hero: s.player.signatureHero,
        orgId: s.player.orgId,
        ovr: s.effectiveOvr,
        level: 1,
        hp: 100,
        kills: 0,
        deaths: 0,
        assists: 0,
        gold: 2500,
        x: 18,
        y: 82,
        alive: true,
      };
    }),
  );

  const [enemies, setEnemies] = useState<EnemyUnit[]>(() =>
    ROLES.map((role) => ({
      role,
      label: role === 'JGL' ? opponentStar.slice(0, 5) : role,
      hp: 100,
      x: 82,
      y: 18,
      alive: true,
    })),
  );

  const [events, setEvents] = useState<CasterEvent[]>([
    {
      id: 1,
      minute: '00:00',
      type: 'CALL',
      headline: 'MATCH START',
      text: `${teamName} turun di Sanctum Island menghadapi ${opponentName}.`,
      favorable: true,
    },
  ]);

  const eventIdRef = useRef(2);
  const finishedRef = useRef(false);

  const pushEvent = (
    sec: number,
    type: CasterEvent['type'],
    headline: string,
    text: string,
    favorable: boolean,
  ) => {
    const id = eventIdRef.current++;
    setEvents((prev) => [
      { id, minute: formatClock(sec), type, headline, text, favorable },
      ...prev.slice(0, 22),
    ]);
    if (type !== 'CALL') {
      setBanner({ title: headline, subtitle: text, favorable });
    }
  };

  const handleIssueCall = (callId: CoachCallId) => {
    if (winner || callCooldown > 0) return;
    setActiveCall(callId);
    setCallCooldown(3);
    const meta = COACH_CALLS.find((c) => c.id === callId)!;
    setBanner({
      title: `COACH CALL: ${meta.label.toUpperCase()}`,
      subtitle: meta.desc,
      favorable: true,
    });
    pushEvent(
      seconds,
      'CALL',
      meta.label.toUpperCase(),
      `Coach menginstruksikan ${meta.label}! Skuad langsung rotasi.`,
      true,
    );
  };

  useEffect(() => {
    if (paused || winner) return;
    const intervalMs = speed === 4 ? 190 : speed === 2 ? 360 : 650;

    const timer = setInterval(() => {
      setSeconds((prevSec) => {
        const nextSec = prevSec + 22;
        const minute = nextSec / 60;
        const curLevel = Math.min(15, Math.max(1, Math.floor(minute * 0.95) + 1));

        setCallCooldown((c) => Math.max(0, c - 1));

        const callBonus =
          activeCall === 'CONTEST_LORD'
            ? 1.5
            : activeCall === 'INVADE_JUNGLE'
              ? minute < 10
                ? 1.9
                : 0.4
              : activeCall === 'SPLIT_PUSH'
                ? 1.1
                : activeCall === 'HIGHGROUND_DEF'
                  ? 1.3
                  : 0;
        const ratingDiff = evaluation.finalRating + callBonus - opponentRating;
        const winBias = 1 / (1 + Math.exp(-ratingDiff * 0.16));

        const anchors = getAnchorPositions(activeCall, nextSec);
        setPlayers((prev) =>
          prev.map((p) => {
            const [ax, ay] = anchors.blue[p.role];
            return {
              ...p,
              level: curLevel,
              hp: Math.min(100, Math.max(42, Math.round(70 + Math.random() * 30))),
              x: Math.max(8, Math.min(92, ax + (Math.random() - 0.5) * 4.2)),
              y: Math.max(8, Math.min(92, ay + (Math.random() - 0.5) * 4.2)),
              gold: p.gold + 280 + Math.floor(Math.random() * 140),
              alive: true,
            };
          }),
        );
        setEnemies((prev) =>
          prev.map((e) => {
            const [ax, ay] = anchors.red[e.role];
            return {
              ...e,
              hp: Math.min(100, Math.max(35, Math.round(65 + Math.random() * 35))),
              x: Math.max(8, Math.min(92, ax + (Math.random() - 0.5) * 4.2)),
              y: Math.max(8, Math.min(92, ay + (Math.random() - 0.5) * 4.2)),
              alive: true,
            };
          }),
        );

        // Advance marching Lord down Mid Lane if active
        setLordPos((lp) => {
          if (!lp) return null;
          if (lp.side === 'BLUE') {
            const nx = lp.x + 8;
            const ny = lp.y - 8;
            return nx >= 84 ? null : { side: 'BLUE', x: nx, y: ny };
          }
          const nx = lp.x - 8;
          const ny = lp.y + 8;
          return nx <= 16 ? null : { side: 'RED', x: nx, y: ny };
        });

        // Gold & timeline history update
        const goldSwing = (Math.random() - (1 - winBias)) * 1.1;
        setBlueGoldK((prevB) => {
          const nextB = Number((prevB + 1.55 + Math.max(0, goldSwing)).toFixed(1));
          setRedGoldK((prevR) => {
            const nextR = Number((prevR + 1.55 + Math.max(0, -goldSwing)).toFixed(1));
            setGoldHistory((h) => [...h.slice(-28), Number((nextB - nextR).toFixed(1))]);
            return nextR;
          });
          return nextB;
        });

        const roll = Math.random();
        if (roll < 0.45) {
          const blueWinsFight = Math.random() < winBias;
          const killsInFight = Math.random() < 0.32 ? 2 : 1;
          const actorIdx = Math.floor(Math.random() * 5);
          const assistIdx = (actorIdx + 1 + Math.floor(Math.random() * 3)) % 5;
          const actorRole = ROLES[actorIdx];
          const actorSlot = lineup[actorRole];
          const [cx, cy] = anchors.blue[actorRole];
          setClashPing({ x: cx, y: cy, side: blueWinsFight ? 'BLUE' : 'RED' });

          if (blueWinsFight) {
            setBlueKills((k) => k + killsInFight);
            setPlayers((prev) =>
              prev.map((p, idx) =>
                idx === actorIdx
                  ? {
                      ...p,
                      kills: p.kills + killsInFight,
                      gold: p.gold + 480 * killsInFight,
                    }
                  : idx === assistIdx
                    ? { ...p, assists: p.assists + killsInFight, gold: p.gold + 200 }
                    : p,
              ),
            );
            pushEvent(
              nextSec,
              'KILL',
              killsInFight >= 2
                ? `DOUBLE KILL · ${actorSlot.player.ign.toUpperCase()}`
                : `SLAY · ${actorSlot.player.ign.toUpperCase()}`,
              killsInFight >= 2
                ? `${actorSlot.player.ign} (${actorSlot.player.signatureHero}) ratakan backline ${opponentShort}!`
                : `${actorSlot.player.ign} (${actorSlot.player.signatureHero}) eksekusi pickoff bersih lawan ${opponentShort}.`,
              true,
            );
          } else {
            setRedKills((k) => k + killsInFight);
            setPlayers((prev) =>
              prev.map((p, idx) =>
                idx === actorIdx ? { ...p, deaths: p.deaths + 1, alive: false, hp: 0 } : p,
              ),
            );
            pushEvent(
              nextSec,
              'KILL',
              `PICKOFF · ${opponentStar.toUpperCase()}`,
              `${opponentStar} (${opponentShort}) menculik ${actorSlot.player.ign} di area sungai!`,
              false,
            );
          }
        } else if (roll < 0.68 && minute >= 7.5) {
          const blueGetsObj =
            Math.random() <
            (activeCall === 'CONTEST_LORD' ? Math.min(0.88, winBias + 0.14) : winBias);
          setClashPing({ x: 32.5, y: 30, side: blueGetsObj ? 'BLUE' : 'RED' });
          if (blueGetsObj) {
            setBlueLords((l) => l + 1);
            setLordPos({ side: 'BLUE', x: 46, y: 54 });
            pushEvent(
              nextSec,
              'OBJECTIVE',
              `LORD SECURED · ${lineup.JGL.player.ign.toUpperCase()}`,
              `Retribution sempurna dari ${lineup.JGL.player.ign} (${lineup.JGL.player.signatureHero})! Lord maju di Mid Lane.`,
              true,
            );
          } else {
            setRedLords((l) => l + 1);
            setLordPos({ side: 'RED', x: 54, y: 46 });
            pushEvent(
              nextSec,
              'OBJECTIVE',
              `LORD STOLEN · ${opponentShort}`,
              `${opponentName} mencuri Lord dan mulai menekan ke arah base!`,
              false,
            );
          }
        } else if (roll < 0.86 && minute >= 4) {
          const bluePushes =
            Math.random() <
            (activeCall === 'SPLIT_PUSH' ? Math.min(0.86, winBias + 0.12) : winBias);
          setTurrets((prev) => {
            const targetSide = bluePushes ? 'RED' : 'BLUE';
            const aliveTargets = prev
              .filter((t) => t.side === targetSide && t.alive)
              .sort((a, b) => a.tier - b.tier);
            if (aliveTargets.length === 0) return prev;
            const victim = aliveTargets[0];
            setClashPing({
              x: victim.x,
              y: victim.y,
              side: bluePushes ? 'BLUE' : 'RED',
            });
            pushEvent(
              nextSec,
              'TURRET',
              bluePushes ? 'TURRET DESTROYED' : 'TURRET LOST',
              bluePushes
                ? `Turret ${victim.lane} Tier ${victim.tier} milik ${opponentShort} rata!`
                : `Turret ${victim.lane} Tier ${victim.tier} kita jebol ditekan ${opponentShort}.`,
              bluePushes,
            );
            return prev.map((t) =>
              t.id === victim.id ? { ...t, alive: false } : t,
            );
          });
        }

        if (minute >= 12) {
          const blueHitsBase = Math.random() < winBias;
          const dmg = (minute >= 17 ? 38 : 22) + (lordPos ? 18 : 0);
          if (blueHitsBase) {
            setRedBaseHp((hp) => {
              const nextHp = Math.max(0, hp - dmg);
              if (nextHp === 0 && !finishedRef.current) {
                finishedRef.current = true;
                setWinner('BLUE');
                pushEvent(
                  nextSec,
                  'FINISH',
                  'VICTORY',
                  `Base ${opponentName} hancur di menit ${formatClock(nextSec)}!`,
                  true,
                );
                onFinishGame?.(true, `Menang ${formatClock(nextSec)}`);
              }
              return nextHp;
            });
          } else {
            setBlueBaseHp((hp) => {
              const nextHp = Math.max(0, hp - dmg);
              if (nextHp === 0 && !finishedRef.current) {
                finishedRef.current = true;
                setWinner('RED');
                pushEvent(
                  nextSec,
                  'FINISH',
                  'DEFEAT',
                  `${opponentName} meruntuhkan base kita di menit ${formatClock(nextSec)}.`,
                  false,
                );
                onFinishGame?.(false, `Kalah ${formatClock(nextSec)}`);
              }
              return nextHp;
            });
          }
        }

        return nextSec;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [
    paused,
    winner,
    speed,
    activeCall,
    evaluation.finalRating,
    opponentRating,
    lineup,
    opponentName,
    opponentShort,
    opponentStar,
    lordPos,
    onFinishGame,
  ]);

  const goldDiff = Number((blueGoldK - redGoldK).toFixed(1));
  const blueTurretsDestroyed = turrets.filter(
    (t) => t.side === 'RED' && !t.alive,
  ).length;
  const redTurretsDestroyed = turrets.filter(
    (t) => t.side === 'BLUE' && !t.alive,
  ).length;
  const maxPlayerGold = Math.max(1, ...players.map((p) => p.gold));

  // Build Gold Advantage SVG sparkline path
  const maxAbsGold = Math.max(8, ...goldHistory.map((v) => Math.abs(v)));
  const goldPath = useMemo(() => {
    if (goldHistory.length < 2) return 'M 0 24 L 240 24';
    return goldHistory
      .map((val, idx) => {
        const x = (idx / Math.max(1, goldHistory.length - 1)) * 240;
        const y = 24 - (val / maxAbsGold) * 20;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [goldHistory, maxAbsGold]);

  const activeCallMeta = COACH_CALLS.find((c) => c.id === activeCall);

  return (
    <section className="bg-[#0E1523] border border-white/10 rounded-2xl overflow-hidden animate-roll-reveal">
      {/* TOP CONTROL BAR */}
      <div className="px-5 py-2.5 border-b border-white/10 bg-[#0D0D11] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 font-mono-code text-[11px]">
          <span className="px-2 py-0.5 bg-[#E11D48] text-white font-bold uppercase">
            {winner ? 'FINAL' : 'LIVE MATCH'}
          </span>
          <span className="text-slate-200 font-bold uppercase">{stageTitle}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            disabled={Boolean(winner)}
            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#141E30] border border-white/15 text-slate-100 font-mono-code text-[11px] font-bold hover:text-white"
          >
            {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            {paused ? 'Lanjut' : 'Pause'}
          </button>
          {([1, 2, 4] as const).map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => setSpeed(sp)}
              className={`px-2 py-1 font-mono-code text-[11px] font-bold border ${
                speed === sp
                  ? 'bg-[#F5B731] text-zinc-950 border-[#F5B731]'
                  : 'bg-transparent text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {sp}x
            </button>
          ))}
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Live Match"
            className="ml-2 p-1.5 text-slate-400 hover:text-white border border-white/10"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* MPL ID BROADCAST TOP SCOREBOARD HUD */}
      <div className="px-5 py-4 border-b border-white/10 bg-[#14141A] grid grid-cols-1 md:grid-cols-11 items-center gap-4">
        {/* BLUE TEAM */}
        <div className="md:col-span-4 flex items-center md:justify-end gap-3.5">
          <div className="md:text-right min-w-0">
            <div className="font-display text-3xl sm:text-4xl font-black text-white uppercase leading-none truncate">
              {teamName}
            </div>
            <div className="font-mono-code text-[11px] text-slate-400 mt-1 flex flex-wrap md:justify-end gap-x-3">
              <span className="text-sky-400 font-bold">{blueGoldK.toFixed(1)}K Gold</span>
              <span>Turret {blueTurretsDestroyed}</span>
              <span>Lord {blueLords}</span>
            </div>
          </div>
          {userLogo ? (
            <div className="w-13 h-13 p-1.5 bg-[#141E30] border border-sky-500/50 shrink-0">
              <img
                src={userLogo}
                alt={teamName}
                width={42}
                height={42}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-13 h-13 bg-sky-600 text-white font-display text-2xl font-black flex items-center justify-center shrink-0">
              {teamTag}
            </div>
          )}
        </div>

        {/* CENTER CLOCK & SCORE */}
        <div className="md:col-span-3 text-center">
          <div className="flex items-center justify-center gap-4">
            <span className="font-display text-6xl font-black text-sky-400 leading-none tabular-nums">
              {blueKills}
            </span>
            <div className="px-3.5 py-1.5 bg-[#080D16] border border-white/15">
              <div className="font-mono-code text-lg font-bold text-white leading-none tabular-nums">
                {formatClock(seconds)}
              </div>
              <div
                className={`font-mono-code text-[10px] font-bold mt-1 ${
                  goldDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {goldDiff >= 0 ? `+${goldDiff}K` : `${goldDiff}K`}
              </div>
            </div>
            <span className="font-display text-6xl font-black text-rose-400 leading-none tabular-nums">
              {redKills}
            </span>
          </div>
        </div>

        {/* RED TEAM */}
        <div className="md:col-span-4 flex items-center gap-3.5">
          {oppLogoResolved ? (
            <div className="w-13 h-13 p-1.5 bg-[#141E30] border border-rose-500/50 shrink-0">
              <img
                src={oppLogoResolved}
                alt={opponentName}
                width={42}
                height={42}
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-13 h-13 bg-rose-700 text-white font-display text-2xl font-black flex items-center justify-center shrink-0">
              {opponentShort}
            </div>
          )}
          <div className="min-w-0">
            <div className="font-display text-3xl sm:text-4xl font-black text-white uppercase leading-none truncate">
              {opponentName}
            </div>
            <div className="font-mono-code text-[11px] text-slate-400 mt-1 flex flex-wrap gap-x-3">
              <span className="text-rose-400 font-bold">{redGoldK.toFixed(1)}K Gold</span>
              <span>Turret {redTurretsDestroyed}</span>
              <span>Lord {redLords}</span>
            </div>
          </div>
        </div>
      </div>

      {/* MAIN STAGE: HIGH-RES SANCTUM ISLAND MAP + BROADCAST TELEMETRY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
        {/* LEFT: HIGH-RES LAND OF DAWN WITH REAL PORTRAIT TOKENS */}
        <div className="lg:col-span-6 p-4 sm:p-5 bg-[#0C0C0F] flex flex-col gap-4">
          <div className="flex items-center justify-between font-mono-code text-[10px] uppercase text-slate-400">
            <span>SANCTUM ISLAND · LAND OF DAWN (5V5 LIVE)</span>
            <span>
              Base HP: <strong className="text-sky-400">{blueBaseHp}%</strong> /{' '}
              <strong className="text-rose-400">{redBaseHp}%</strong>
            </span>
          </div>

          {/* Real High-Res Map Container */}
          <div className="relative aspect-square w-full max-w-[500px] mx-auto border border-white/15 overflow-hidden bg-[#0A1014]">
            <img
              src="/maps/land-of-dawn.jpg"
              alt="Land of Dawn Tactical Map"
              width={500}
              height={500}
              className="w-full h-full object-cover select-none brightness-[0.88] contrast-[1.08]"
            />

            {/* Subtle edge vignette so HUD elements pop */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle at center, transparent 58%, rgba(8,8,11,0.52) 100%)',
              }}
            />

            {/* Broadcast Kill / Objective Floating Banner */}
            {banner && !winner && (
              <div className="pointer-events-none absolute top-2.5 inset-x-3 z-20 flex justify-center">
                <div
                  className={`px-3.5 py-1.5 bg-[#080D16]/90 border-l-2 backdrop-blur-[2px] shadow-md max-w-full ${
                    banner.favorable
                      ? 'border-[#F5B731]'
                      : 'border-[#E11D48]'
                  }`}
                >
                  <div
                    className={`font-display text-lg font-black uppercase leading-none tracking-wide ${
                      banner.favorable ? 'text-[#F5B731]' : 'text-rose-400'
                    }`}
                  >
                    {banner.title}
                  </div>
                  <div className="text-[10px] text-slate-200 truncate max-w-[360px] mt-0.5">
                    {banner.subtitle}
                  </div>
                </div>
              </div>
            )}

            {/* SVG Tactical Overlay Layer: Turrets, Tactical Arrows, Clash Rings */}
            <svg
              viewBox="0 0 100 100"
              className="pointer-events-none absolute inset-0 w-full h-full z-10"
            >
              {/* Active Coach Call Tactical Vectors */}
              {activeCallMeta &&
                players.map((p) => (
                  <line
                    key={`vec-${p.role}`}
                    x1={p.x}
                    y1={p.y}
                    x2={activeCallMeta.target[0]}
                    y2={activeCallMeta.target[1]}
                    stroke="#F5B731"
                    strokeWidth="0.35"
                    strokeDasharray="1.4 1.2"
                    opacity="0.5"
                  />
                ))}

              {/* 18 Calibrated Turret Crystals */}
              {turrets.map((t) =>
                t.alive ? (
                  <g key={t.id} transform={`translate(${t.x}, ${t.y})`}>
                    <polygon
                      points="0,-2.1 2.1,0 0,2.1 -2.1,0"
                      fill={t.side === 'BLUE' ? '#38BDF8' : '#F43F5E'}
                      stroke="#09090B"
                      strokeWidth="0.55"
                    />
                  </g>
                ) : (
                  <g key={t.id} transform={`translate(${t.x}, ${t.y})`} opacity="0.65">
                    <line x1="-1.4" y1="-1.4" x2="1.4" y2="1.4" stroke="#71717A" strokeWidth="0.6" />
                    <line x1="1.4" y1="-1.4" x2="-1.4" y2="1.4" stroke="#71717A" strokeWidth="0.6" />
                  </g>
                ),
              )}

              {/* Active Clash Shockwave Ring */}
              {clashPing && (
                <g transform={`translate(${clashPing.x}, ${clashPing.y})`}>
                  <circle
                    r="6.2"
                    fill="none"
                    stroke={clashPing.side === 'BLUE' ? '#F5B731' : '#E11D48'}
                    strokeWidth="0.85"
                    opacity="0.9"
                  />
                  <circle
                    r="9.2"
                    fill="none"
                    stroke={clashPing.side === 'BLUE' ? '#F5B731' : '#E11D48'}
                    strokeWidth="0.35"
                    opacity="0.45"
                  />
                </g>
              )}
            </svg>

            {/* Marching Lord Token */}
            {lordPos && (
              <div
                className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                style={{ left: `${lordPos.x}%`, top: `${lordPos.y}%` }}
              >
                <div
                  className={`px-1.5 py-0.5 text-[9px] font-mono-code font-black border shadow ${
                    lordPos.side === 'BLUE'
                      ? 'bg-[#F5B731] text-zinc-950 border-white'
                      : 'bg-[#E11D48] text-white border-[#F5B731]'
                  }`}
                >
                  LORD
                </div>
              </div>
            )}

            {/* 5 Red Enemy Broadcast Tokens (Official-Style Lane Logos) */}
            {enemies.map((e) => (
              <div
                key={`red-${e.role}`}
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                style={{ left: `${e.x}%`, top: `${e.y}%` }}
              >
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 rounded-full bg-[#1C0B10]/95 border-2 border-[#E11D48] shadow-[0_2px_8px_rgba(0,0,0,0.85)] flex items-center justify-center">
                    <RoleLaneIcon role={e.role} side="RED" size={18} />
                  </div>
                  <div className="w-7 h-1 bg-[#0A101C] border border-black/80 mt-0.5 overflow-hidden">
                    <div
                      className="h-full bg-[#E11D48]"
                      style={{ width: `${e.hp}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}

            {/* 5 Blue Team Broadcast Tokens (Official-Style Lane Logos + IGN) */}
            {players.map((p) => (
              <div
                key={`blue-${p.role}`}
                className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 transition-all duration-300"
                style={{
                  left: `${p.x}%`,
                  top: `${p.y}%`,
                  opacity: p.alive ? 1 : 0.4,
                }}
              >
                <div className="flex flex-col items-center">
                  <span className="px-1.5 py-[1px] bg-[#080D16]/92 border border-white/15/80 text-[9px] font-bold text-white leading-tight whitespace-nowrap mb-0.5 shadow">
                    {p.ign}
                  </span>
                  <div className="w-9 h-9 rounded-full bg-[#0C1826]/95 border-2 border-sky-400 shadow-[0_2px_8px_rgba(0,0,0,0.85)] flex items-center justify-center">
                    <RoleLaneIcon role={p.role} side="BLUE" size={20} />
                  </div>
                  <div className="w-8 h-1 bg-[#0A101C] border border-black/80 mt-0.5 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${p.hp}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}

            {/* Victory / Defeat Overlay */}
            {winner && (
              <div className="absolute inset-0 z-30 bg-[#080D16]/82 flex flex-col items-center justify-center p-6 text-center">
                <div
                  className={`font-display text-7xl font-black uppercase leading-none ${
                    winner === 'BLUE' ? 'text-[#F5B731]' : 'text-rose-500'
                  }`}
                >
                  {winner === 'BLUE' ? 'VICTORY' : 'DEFEAT'}
                </div>
                <div className="font-mono-code text-xs text-slate-200 mt-2">
                  {teamName} {blueKills} - {redKills} {opponentName} ({formatClock(seconds)})
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="mt-5 px-6 py-2.5 bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold uppercase tracking-wide"
                >
                  Kembali ke Bracket
                </button>
              </div>
            )}
          </div>

          {/* LIVE COACH SHOTCALL DECK */}
          <div className="space-y-2">
            <div className="flex items-center justify-between font-mono-code text-[10px] uppercase">
              <span className="text-[#F5B731] font-bold">
                Instruksi Coach Live (Gerakkan 5 Pemain di Map)
              </span>
              <span className="text-slate-400">
                {callCooldown > 0 ? `Cooldown ${callCooldown}s` : 'Siap Eksekusi'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {COACH_CALLS.map((c) => {
                const active = activeCall === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={Boolean(winner) || callCooldown > 0}
                    onClick={() => handleIssueCall(c.id)}
                    className={`text-left px-3 py-2 border transition-colors ${
                      active
                        ? 'bg-[#F5B731] text-zinc-950 border-[#F5B731]'
                        : 'bg-[#14141A] text-slate-100 border-white/10 hover:border-zinc-500 disabled:opacity-50'
                    }`}
                  >
                    <div className="text-xs font-bold">{c.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 line-clamp-1 ${
                        active ? 'text-zinc-800' : 'text-slate-400'
                      }`}
                    >
                      {c.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT: GOLD GRAPH + LIVE KDA + CASTER FEED */}
        <div className="lg:col-span-6 flex flex-col divide-y divide-white/10">
          {/* Live Gold Differential Broadcast Graph */}
          <div className="px-4 py-3 bg-[#0B1220]">
            <div className="flex items-center justify-between font-mono-code text-[10px] uppercase mb-2">
              <span className="text-slate-400 font-bold">
                Grafik Keunggulan Gold ({teamTag} vs {opponentShort})
              </span>
              <span
                className={`font-bold ${
                  goldDiff >= 0 ? 'text-sky-400' : 'text-rose-400'
                }`}
              >
                {goldDiff >= 0 ? `${teamTag} +${goldDiff}K` : `${opponentShort} +${Math.abs(goldDiff)}K`}
              </span>
            </div>
            <div className="h-12 w-full bg-[#080D16] border border-white/10 px-2 py-1">
              <svg
                viewBox="0 0 240 48"
                preserveAspectRatio="none"
                className="w-full h-full"
              >
                <line
                  x1="0"
                  y1="24"
                  x2="240"
                  y2="24"
                  stroke="#27272A"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <path
                  d={goldPath}
                  fill="none"
                  stroke={goldDiff >= 0 ? '#38BDF8' : '#F43F5E'}
                  strokeWidth="2"
                />
              </svg>
            </div>
          </div>

          {/* Live 5v5 Roster KDA & Gold */}
          <div>
            <div className="px-4 py-2 bg-[#0A101C] border-b border-white/10 flex items-center justify-between font-mono-code text-[10px] font-bold uppercase text-slate-400">
              <span>Live Roster Telemetry</span>
              <span>K / D / A</span>
            </div>
            <div className="divide-y divide-white/10/70">
              {players.map((p) => (
                <div
                  key={p.role}
                  className="px-4 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <PlayerAvatar ign={p.ign} orgId={p.orgId} size="xs" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-code text-[10px] font-bold text-[#F5B731]">
                          Lv{p.level}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-code text-[10px] text-sky-300">
                          <RoleLaneIcon role={p.role} side="BLUE" size={13} />
                          {p.role}
                        </span>
                        <span className="font-bold text-sm text-white truncate">
                          {p.ign}
                        </span>
                        <span className="text-[11px] text-slate-400 truncate">
                          ({p.hero})
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 max-w-[140px] h-1 bg-slate-800/80 overflow-hidden">
                          <div
                            className="h-full bg-sky-400"
                            style={{
                              width: `${Math.round((p.gold / maxPlayerGold) * 100)}%`,
                            }}
                          />
                        </div>
                        <span className="font-mono-code text-[10px] text-slate-400">
                          {(p.gold / 1000).toFixed(1)}K Gold
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-code text-sm font-bold text-zinc-100 tabular-nums shrink-0">
                    <span className="text-emerald-400">{p.kills}</span>/
                    <span className="text-rose-400">{p.deaths}</span>/
                    <span className="text-sky-300">{p.assists}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Play-by-Play Caster Feed */}
          <div className="flex-1 flex flex-col min-h-[210px]">
            <div className="px-4 py-2 bg-[#0A101C] border-b border-white/10 flex items-center justify-between font-mono-code text-[10px] font-bold uppercase text-slate-400">
              <span>Live Caster Play-by-Play</span>
              <span className="inline-flex items-center gap-1 text-slate-400">
                <FastForward className="w-3 h-3" aria-hidden="true" />
                {speed}x
              </span>
            </div>
            <div className="flex-1 max-h-[250px] overflow-y-auto divide-y divide-white/10/60">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="px-4 py-2 flex items-start gap-2.5 text-xs"
                >
                  <span className="font-mono-code text-[10px] text-slate-400 shrink-0 mt-0.5">
                    {ev.minute}
                  </span>
                  <span
                    className={`font-mono-code text-[9px] font-bold uppercase px-1.5 py-0.5 shrink-0 ${
                      ev.type === 'OBJECTIVE'
                        ? 'bg-[#F5B731]/20 text-[#F5B731]'
                        : ev.type === 'CALL'
                          ? 'bg-sky-500/20 text-sky-300'
                          : ev.favorable
                            ? 'bg-emerald-500/18 text-emerald-300'
                            : 'bg-[#E11D48]/20 text-rose-300'
                    }`}
                  >
                    {ev.type}
                  </span>
                  <span className="text-slate-200 leading-snug">{ev.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

import { Component, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type {
  DraftedSlot,
  MatchGameSummary,
  MatchPlayByPlayEvent,
  OpponentRosterPlayer,
  Role,
} from '../types';
import { ROLES } from '../types';

interface TacticalMinimapProps {
  teamName: string;
  teamShort: string;
  opponentName: string;
  opponentShort: string;
  lineup: Record<Role, DraftedSlot>;
  opponentRoster: OpponentRosterPlayer[];
  game: MatchGameSummary | undefined;
  activeEvent: MatchPlayByPlayEvent | null;
  eventIndex: number;
  isLive: boolean;
  paused: boolean;
  speedMode: '1x' | '2x' | '4x' | 'highlight';
}

type Vec2 = [number, number];

const LANE_ICONS: Record<Role, string> = {
  EXP: '/logos/lanes/EXP.webp',
  JGL: '/logos/lanes/JGL.webp',
  MID: '/logos/lanes/MID.webp',
  GOLD: '/logos/lanes/GOLD.webp',
  ROAM: '/logos/lanes/ROAM.webp',
};

const ROLE_LEGEND: { role: Role; label: string; color: string }[] = [
  { role: 'EXP', label: 'EXP', color: '#F97316' },
  { role: 'JGL', label: 'Jungle', color: '#22C55E' },
  { role: 'MID', label: 'Mid', color: '#A78BFA' },
  { role: 'GOLD', label: 'Gold', color: '#F5B731' },
  { role: 'ROAM', label: 'Roam', color: '#38BDF8' },
];

// Mirror Blue-side coordinate to Red-side across the river diagonal (x <-> y)
function mirrorSide(p: Vec2): Vec2 {
  return [p[1], p[0]];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

// 3 diamond turrets per lane for Blue side (base at 12.5, 87.5); mirrored for Red (87.5, 12.5)
const BLUE_TURRETS: { id: string; pos: Vec2; tier: 1 | 2 | 3 }[] = [
  // EXP Lane (left edge going up)
  { id: 'b-exp-1', pos: [7.5, 31], tier: 1 },
  { id: 'b-exp-2', pos: [7.5, 50], tier: 2 },
  { id: 'b-exp-3', pos: [7.5, 69], tier: 3 },
  // MID Lane (diagonal)
  { id: 'b-mid-1', pos: [39.5, 60.5], tier: 1 },
  { id: 'b-mid-2', pos: [30.5, 69.5], tier: 2 },
  { id: 'b-mid-3', pos: [21.5, 78.5], tier: 3 },
  // GOLD Lane (bottom edge going right)
  { id: 'b-gold-1', pos: [69, 92.5], tier: 1 },
  { id: 'b-gold-2', pos: [50, 92.5], tier: 2 },
  { id: 'b-gold-3', pos: [31, 92.5], tier: 3 },
];

const RED_TURRETS = BLUE_TURRETS.map((t) => ({
  id: t.id.replace('b-', 'r-'),
  pos: mirrorSide(t.pos),
  tier: t.tier,
}));

// Subtle jungle camp markers (4 per side)
const JUNGLE_CAMPS: Vec2[] = [
  [23.5, 45.5],
  [26.5, 61.5],
  [37.5, 73.5],
  [53.5, 78.5],
  [45.5, 23.5],
  [61.5, 26.5],
  [73.5, 37.5],
  [78.5, 53.5],
];

// Clean laning positions along the chamfered MLBB lanes
const BLUE_LANING: Record<Role, Vec2> = {
  EXP: [9, 15],
  JGL: [31, 56],
  MID: [45, 55],
  GOLD: [86, 89],
  ROAM: [74, 87],
};

interface SceneTarget {
  bluePos: Record<Role, Vec2>;
  redPos: Record<Role, Vec2>;
  cameraCenter: Vec2;
  cameraSize: number; // 100 = full map, ~64 = slowmo zoom
  isSlowmo: boolean;
  focusPoint: Vec2;
  lordPos: Vec2 | null;
  deadBlueRoles: Role[];
  deadRedRoles: Role[];
  highlightRole: { side: 'USER' | 'OPP'; role: Role } | null;
  brokenBlueTiers: number;
  brokenRedTiers: number;
  pulseColor: string;
}

function buildSceneTarget(
  event: MatchPlayByPlayEvent | null,
  eventIndex: number,
): SceneTarget {
  const redLaning: Record<Role, Vec2> = {
    EXP: mirrorSide(BLUE_LANING.EXP),
    JGL: mirrorSide(BLUE_LANING.JGL),
    MID: mirrorSide(BLUE_LANING.MID),
    GOLD: mirrorSide(BLUE_LANING.GOLD),
    ROAM: mirrorSide(BLUE_LANING.ROAM),
  };

  if (!event) {
    return {
      bluePos: BLUE_LANING,
      redPos: redLaning,
      cameraCenter: [50, 50],
      cameraSize: 100,
      isSlowmo: false,
      focusPoint: [50, 50],
      lordPos: null,
      deadBlueRoles: [],
      deadRedRoles: [],
      highlightRole: null,
      brokenBlueTiers: 0,
      brokenRedTiers: 0,
      pulseColor: '#5CE1FF',
    };
  }

  const userFav = event.side === 'USER';
  const pulseColor =
    event.tag === 'TURTLE' || event.tag === 'LORD'
      ? '#F5B731'
      : userFav
        ? '#5CE1FF'
        : '#FB7185';

  // FIRST BLOOD: Authentic full-map spread with Gold/Bot lane gank (EVOS style, clean label spacing)
  if (event.tag === 'FIRST BLOOD') {
    return {
      bluePos: {
        EXP: [9, 15],
        JGL: [81, 83],
        MID: [45, 54],
        GOLD: [90, 91],
        ROAM: [71, 90],
      },
      redPos: {
        EXP: [16, 8],
        JGL: [77, 52],
        MID: [53, 46],
        GOLD: [92, 82],
        ROAM: [86, 72],
      },
      cameraCenter: [50, 50],
      cameraSize: 100,
      isSlowmo: false,
      focusPoint: [87, 84],
      lordPos: null,
      deadBlueRoles: userFav ? [] : ['GOLD'],
      deadRedRoles: userFav ? ['GOLD'] : [],
      highlightRole: { side: userFav ? 'USER' : 'OPP', role: 'JGL' },
      brokenBlueTiers: 0,
      brokenRedTiers: 0,
      pulseColor,
    };
  }

  // TURTLE: Rotation to Turtle Pit (30.5, 30.5) while Gold Laners hold bot
  if (event.tag === 'TURTLE') {
    const isSecond = eventIndex >= 2;
    return {
      bluePos: {
        EXP: [17, 24],
        JGL: [27, 33],
        MID: [37, 42],
        GOLD: isSecond ? [47, 51] : [82, 91],
        ROAM: [22, 44],
      },
      redPos: {
        EXP: [34, 15],
        JGL: [34, 27],
        MID: [45, 31],
        GOLD: isSecond ? [56, 41] : [91, 82],
        ROAM: [42, 21],
      },
      cameraCenter: [50, 50],
      cameraSize: 100,
      isSlowmo: false,
      focusPoint: [30.5, 30.5],
      lordPos: null,
      deadBlueRoles: userFav ? [] : ['JGL'],
      deadRedRoles: userFav ? ['JGL'] : [],
      highlightRole: { side: userFav ? 'USER' : 'OPP', role: 'JGL' },
      brokenBlueTiers: isSecond && !userFav ? 1 : 0,
      brokenRedTiers: isSecond && userFav ? 1 : 0,
      pulseColor,
    };
  }

  // TEAMFIGHT: Full-map EVOS view with River/Mid clash & clean label spacing
  if (event.tag === 'TEAMFIGHT') {
    return {
      bluePos: {
        EXP: [33, 43],
        JGL: [44, 37],
        MID: [33, 59],
        GOLD: [45, 66],
        ROAM: [47, 51],
      },
      redPos: {
        EXP: [57, 36],
        JGL: [62, 48],
        MID: [69, 34],
        GOLD: [72, 53],
        ROAM: [58, 61],
      },
      cameraCenter: [50, 50],
      cameraSize: 100,
      isSlowmo: true,
      focusPoint: [52, 50],
      lordPos: null,
      deadBlueRoles: userFav ? ['ROAM'] : ['MID', 'GOLD', 'JGL'],
      deadRedRoles: userFav ? ['MID', 'GOLD', 'JGL'] : ['ROAM'],
      highlightRole: { side: userFav ? 'USER' : 'OPP', role: 'GOLD' },
      brokenBlueTiers: userFav ? 1 : 2,
      brokenRedTiers: userFav ? 2 : 1,
      pulseColor,
    };
  }

  // LORD: Full-map EVOS view on Lord Pit (69.5, 69.5) + marching Lord crown
  if (event.tag === 'LORD') {
    return {
      bluePos: {
        EXP: [54, 64],
        JGL: [64, 71],
        MID: [54, 80],
        GOLD: [68, 86],
        ROAM: [62, 56],
      },
      redPos: {
        EXP: [76, 56],
        JGL: [78, 67],
        MID: [87, 59],
        GOLD: [88, 76],
        ROAM: [77, 81],
      },
      cameraCenter: [50, 50],
      cameraSize: 100,
      isSlowmo: true,
      focusPoint: [69.5, 69.5],
      lordPos: userFav ? [71, 51] : [51, 71],
      deadBlueRoles: userFav ? [] : ['JGL', 'ROAM'],
      deadRedRoles: userFav ? ['JGL', 'ROAM'] : [],
      highlightRole: { side: userFav ? 'USER' : 'OPP', role: 'JGL' },
      brokenBlueTiers: userFav ? 1 : 2,
      brokenRedTiers: userFav ? 2 : 1,
      pulseColor,
    };
  }

  if (event.tag !== 'VICTORY') {
    return buildSceneTarget(null, eventIndex);
  }

  // VICTORY: Final Base Siege with clean spacing
  if (userFav) {
    return {
      bluePos: {
        EXP: [70, 14],
        JGL: [79, 22],
        MID: [70, 29],
        GOLD: [81, 34],
        ROAM: [88, 27],
      },
      redPos: {
        EXP: [86, 8],
        JGL: [93, 16],
        MID: [79, 8],
        GOLD: [93, 25],
        ROAM: [88, 17],
      },
      cameraCenter: [50, 50],
      cameraSize: 100,
      isSlowmo: true,
      focusPoint: [87.5, 12.5],
      lordPos: [79, 15],
      deadBlueRoles: [],
      deadRedRoles: ['EXP', 'JGL', 'MID', 'ROAM'],
      highlightRole: { side: 'USER', role: 'GOLD' },
      brokenBlueTiers: 1,
      brokenRedTiers: 3,
      pulseColor: '#5CE1FF',
    };
  }

  return {
    bluePos: {
      EXP: [14, 92],
      JGL: [7, 84],
      MID: [21, 92],
      GOLD: [7, 75],
      ROAM: [12, 83],
    },
    redPos: {
      EXP: [30, 86],
      JGL: [21, 78],
      MID: [30, 71],
      GOLD: [19, 66],
      ROAM: [12, 73],
    },
    cameraCenter: [50, 50],
    cameraSize: 100,
    isSlowmo: true,
    focusPoint: [12.5, 87.5],
    lordPos: [21, 85],
    deadBlueRoles: ['EXP', 'JGL', 'MID', 'ROAM'],
    deadRedRoles: [],
    highlightRole: { side: 'OPP', role: 'GOLD' },
    brokenBlueTiers: 3,
    brokenRedTiers: 1,
    pulseColor: '#FB7185',
  };
}

export function TacticalMinimap({
  teamName,
  teamShort,
  opponentName,
  opponentShort,
  lineup,
  opponentRoster,
  activeEvent,
  eventIndex,
  isLive,
  paused,
  speedMode,
}: TacticalMinimapProps) {
  const target = useMemo(
    () => buildSceneTarget(activeEvent, eventIndex),
    [activeEvent, eventIndex],
  );

  const [scene, setScene] = useState<{ from: SceneTarget; to: SceneTarget }>(
    () => ({ from: target, to: target }),
  );
  const [animProgress, setAnimProgress] = useState(1);

  useEffect(() => {
    setScene((s) => (s.to === target ? s : { from: s.to, to: target }));

    if (!isLive || paused || speedMode === 'highlight') {
      setAnimProgress(1);
      return;
    }

    const durationMs =
      speedMode === '4x' ? 140 : speedMode === '2x' ? 300 : 580;
    const start = performance.now();
    let raf = 0;
    setAnimProgress(0);

    const step = (now: number) => {
      const raw = Math.min(1, Math.max(0, (now - start) / durationMs));
      setAnimProgress(easeInOutCubic(raw));
      if (raw < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);

    return () => cancelAnimationFrame(raf);
  }, [target, isLive, paused, speedMode]);

  const from = scene.from;
  const to = scene.to;
  const u = Number.isFinite(animProgress) ? animProgress : 1;

  // Smooth camera zoom viewBox
  const camX = lerp(from.cameraCenter[0], to.cameraCenter[0], u);
  const camY = lerp(from.cameraCenter[1], to.cameraCenter[1], u);
  const camSize = lerp(from.cameraSize, to.cameraSize, u);
  const vbX = Math.max(0, Math.min(100 - camSize, camX - camSize / 2));
  const vbY = Math.max(0, Math.min(100 - camSize, camY - camSize / 2));

  // Sequential kill drops across second half of transition
  const blueDeadCount = Math.floor(
    Math.max(0, (u - 0.25) / 0.75) * to.deadBlueRoles.length + 0.99,
  );
  const redDeadCount = Math.floor(
    Math.max(0, (u - 0.25) / 0.75) * to.deadRedRoles.length + 0.99,
  );
  const activeDeadBlue = new Set(
    u >= 0.3 ? to.deadBlueRoles.slice(0, blueDeadCount) : [],
  );
  const activeDeadRed = new Set(
    u >= 0.3 ? to.deadRedRoles.slice(0, redDeadCount) : [],
  );

  const pulseRadius = 2.5 + u * 9.5;
  const pulseOpacity = Math.max(0, (1 - u) * 0.85);

  const oppByRole = useMemo(() => {
    const map = {} as Record<Role, string>;
    for (const role of ROLES) {
      map[role] =
        (opponentRoster ?? []).find((p) => p?.role === role)?.ign ??
        opponentShort ??
        role;
    }
    return map;
  }, [opponentRoster, opponentShort]);

  return (
    <div className="space-y-2">
      {/* Clean EVOS-Style Map Caption Bar (Clock + Slowmo + Team Color Dots) */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2.5">
          <span className="font-display text-2xl font-black tracking-wide text-white leading-none tabular-nums">
            {activeEvent
              ? `G${activeEvent.gameNumber} · ${activeEvent.minute}`
              : 'G1 · 00:00'}
          </span>
          {to.isSlowmo && (
            <span className="px-2 py-0.5 rounded-md bg-[#F5B731]/15 border border-[#F5B731]/40 font-mono-code text-[10px] font-bold uppercase text-[#F5B731]">
              Slowmo
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 font-mono-code text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#5CE1FF]">
            <span className="w-2 h-2 rounded-full bg-[#5CE1FF]" />
            {teamShort}
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold text-[#FB7185]">
            <span className="w-2 h-2 rounded-full bg-[#FB7185]" />
            {opponentShort}
          </span>
        </div>
      </div>

      {/* EVOS-Style Square Schematic Vector MLBB Minimap */}
      <div className="w-full max-w-[440px] mx-auto aspect-square rounded-2xl border border-[#273957] bg-[#0B1325] overflow-hidden">
        <svg
          viewBox={`${vbX.toFixed(2)} ${vbY.toFixed(2)} ${camSize.toFixed(2)} ${camSize.toFixed(2)}`}
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full block select-none rounded-2xl overflow-hidden"
          role="img"
          aria-label={`Peta pertandingan 2D ${teamName} vs ${opponentName}`}
        >
          <defs>
            <clipPath id="mplMapClip">
              <rect x="0.5" y="0.5" width="99" height="99" rx="4" />
            </clipPath>
          </defs>

          <g clipPath="url(#mplMapClip)">
            {/* Clean Dark Navy Map Ground */}
            <rect x="0" y="0" width="100" height="100" fill="#0B1325" />

            {/* Subtle Diagonal Side Half Tints (Cyan bottom-left, Coral top-right) */}
            <polygon points="0,0 100,100 0,100" fill="#5CE1FF" opacity="0.035" />
            <polygon points="0,0 100,0 100,100" fill="#FB7185" opacity="0.035" />

            {/* Corner-to-Corner Diagonal River */}
            <line
              x1="-4"
              y1="-4"
              x2="104"
              y2="104"
              stroke="#123A58"
              strokeWidth="8.2"
              opacity="0.72"
            />

            {/* 8 Subtle Jungle Camp Dots */}
            {JUNGLE_CAMPS.map(([cx, cy], i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r="0.85"
                fill="#476086"
                opacity="0.65"
              />
            ))}

            {/* Chamfered Octagonal Outer Lanes (EXP & GOLD) + Diagonal MID Lane */}
            <path
              d="M 12.5 87.5 L 7.5 72 L 7.5 16 L 16 7.5 L 72 7.5 L 87.5 12.5 L 92.5 28 L 92.5 84 L 84 92.5 L 28 92.5 Z"
              fill="none"
              stroke="#31466A"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <line
              x1="12.5"
              y1="87.5"
              x2="87.5"
              y2="12.5"
              stroke="#31466A"
              strokeWidth="2.3"
              strokeLinecap="round"
            />

            {/* Clean Edge Lane Labels (Vertical EXP LANE left, Horizontal GOLD LANE bottom) */}
            <text
              x="3.1"
              y="50"
              textAnchor="middle"
              fill="#94A3B8"
              fontSize="2.2"
              fontWeight="700"
              letterSpacing="0.35"
              fontFamily="monospace"
              transform="rotate(-90 3.1 50)"
            >
              EXP LANE
            </text>
            <text
              x="50"
              y="97.8"
              textAnchor="middle"
              fill="#94A3B8"
              fontSize="2.2"
              fontWeight="700"
              letterSpacing="0.35"
              fontFamily="monospace"
            >
              GOLD LANE
            </text>

            {/* TURTLE PIT (Top-Left River, Dashed Circle + Turtle Silhouette) */}
            <g>
              <circle
                cx="30.5"
                cy="30.5"
                r="4.7"
                fill="#11223D"
                stroke={activeEvent?.tag === 'TURTLE' ? '#F5B731' : '#3C547A'}
                strokeWidth={activeEvent?.tag === 'TURTLE' ? '0.65' : '0.45'}
                strokeDasharray="1.3 1.1"
              />
              {/* Crisp minimal Turtle shell + head icon */}
              <ellipse
                cx="30.2"
                cy="30.6"
                rx="2.0"
                ry="1.35"
                fill={activeEvent?.tag === 'TURTLE' ? '#F5B731' : '#3F5678'}
              />
              <circle
                cx="32.7"
                cy="30.3"
                r="0.65"
                fill={activeEvent?.tag === 'TURTLE' ? '#F5B731' : '#3F5678'}
              />
              <text
                x="30.5"
                y="24.2"
                textAnchor="middle"
                fill={activeEvent?.tag === 'TURTLE' ? '#F5B731' : '#94A3B8'}
                fontSize="2.1"
                fontWeight="700"
                letterSpacing="0.35"
                fontFamily="monospace"
              >
                TURTLE
              </text>
            </g>

            {/* LORD PIT (Bottom-Right River, Dashed Circle + Crown Icon) */}
            <g>
              <circle
                cx="69.5"
                cy="69.5"
                r="4.7"
                fill="#11223D"
                stroke={activeEvent?.tag === 'LORD' ? '#F5B731' : '#3C547A'}
                strokeWidth={activeEvent?.tag === 'LORD' ? '0.65' : '0.45'}
                strokeDasharray="1.3 1.1"
              />
              {/* Crisp minimal Crown silhouette */}
              <path
                d="M 67.3 71.1 L 67.6 68.4 L 68.7 69.6 L 69.5 67.8 L 70.3 69.6 L 71.4 68.4 L 71.7 71.1 Z"
                fill={activeEvent?.tag === 'LORD' ? '#F5B731' : '#3F5678'}
              />
              <text
                x="69.5"
                y="77.2"
                textAnchor="middle"
                fill={activeEvent?.tag === 'LORD' ? '#F5B731' : '#94A3B8'}
                fontSize="2.1"
                fontWeight="700"
                letterSpacing="0.35"
                fontFamily="monospace"
              >
                LORD
              </text>
            </g>

            {/* 9 Blue Diamond Turrets */}
            {BLUE_TURRETS.map((t) => {
              const alive = t.tier > to.brokenBlueTiers;
              return (
                <rect
                  key={t.id}
                  x={t.pos[0] - 1.2}
                  y={t.pos[1] - 1.2}
                  width="2.4"
                  height="2.4"
                  rx="0.25"
                  transform={`rotate(45 ${t.pos[0]} ${t.pos[1]})`}
                  fill={alive ? '#5CE1FF' : '#1E293B'}
                  stroke="#071020"
                  strokeWidth="0.45"
                  opacity={alive ? 1 : 0.4}
                />
              );
            })}

            {/* 9 Red Diamond Turrets */}
            {RED_TURRETS.map((t) => {
              const alive = t.tier > to.brokenRedTiers;
              return (
                <rect
                  key={t.id}
                  x={t.pos[0] - 1.2}
                  y={t.pos[1] - 1.2}
                  width="2.4"
                  height="2.4"
                  rx="0.25"
                  transform={`rotate(45 ${t.pos[0]} ${t.pos[1]})`}
                  fill={alive ? '#FB7185' : '#1E293B'}
                  stroke="#071020"
                  strokeWidth="0.45"
                  opacity={alive ? 1 : 0.4}
                />
              );
            })}

            {/* Blue Diamond Base Core (12.5, 87.5) */}
            <rect
              x="10.1"
              y="85.1"
              width="4.8"
              height="4.8"
              rx="0.4"
              transform="rotate(45 12.5 87.5)"
              fill={
                activeEvent?.tag === 'VICTORY' && activeEvent.side === 'OPP'
                  ? '#1E293B'
                  : '#5CE1FF'
              }
              stroke="#071020"
              strokeWidth="0.65"
            />

            {/* Red Diamond Base Core (87.5, 12.5) */}
            <rect
              x="85.1"
              y="10.1"
              width="4.8"
              height="4.8"
              rx="0.4"
              transform="rotate(45 87.5 12.5)"
              fill={
                activeEvent?.tag === 'VICTORY' && activeEvent.side === 'USER'
                  ? '#1E293B'
                  : '#FB7185'
              }
              stroke="#071020"
              strokeWidth="0.65"
            />

            {/* Event Impact Shockwave Ring */}
            {activeEvent && (
              <circle
                cx={to.focusPoint[0]}
                cy={to.focusPoint[1]}
                r={pulseRadius}
                fill="none"
                stroke={to.pulseColor}
                strokeWidth="0.7"
                opacity={pulseOpacity}
              />
            )}

            {/* Marching Golden Lord Crown */}
            {to.lordPos && (
              <g
                transform={`translate(${lerp(from.lordPos?.[0] ?? 69.5, to.lordPos[0], u)}, ${lerp(from.lordPos?.[1] ?? 69.5, to.lordPos[1], u)})`}
              >
                <circle
                  cx="0"
                  cy="0"
                  r="3.1"
                  fill="#F5B731"
                  stroke="#071020"
                  strokeWidth="0.6"
                />
                <path
                  d="M -1.6 1.2 L -1.3 -1.0 L -0.5 0 L 0 -1.4 L 0.5 0 L 1.3 -1.0 L 1.6 1.2 Z"
                  fill="#071020"
                />
              </g>
            )}

            {/* 5 Opponent (Red) Player Tokens — Solid Coral Circles + Dark Official Role Glyph */}
            {ROLES.map((role) => {
              const x = lerp(from.redPos[role][0], to.redPos[role][0], u);
              const y = lerp(from.redPos[role][1], to.redPos[role][1], u);
              const isDead = activeDeadRed.has(role);
              const isHighlighted =
                to.highlightRole?.side === 'OPP' &&
                to.highlightRole.role === role;
              return (
                <g
                  key={`red-${role}`}
                  transform={`translate(${x.toFixed(2)}, ${y.toFixed(2)})`}
                >
                  {isHighlighted && !isDead && (
                    <circle
                      cx="0"
                      cy="0"
                      r="3.9"
                      fill="none"
                      stroke="#F5B731"
                      strokeWidth="0.7"
                      opacity="0.85"
                    />
                  )}
                  <circle
                    cx="0"
                    cy="0"
                    r="2.45"
                    fill={isDead ? '#111827' : '#FB7185'}
                    stroke={isDead ? '#FB7185' : '#071020'}
                    strokeWidth={isDead ? '0.65' : '0.55'}
                  />
                  {isDead ? (
                    <path
                      d="M -1 -1 L 1 1 M 1 -1 L -1 1"
                      stroke="#FFFFFF"
                      strokeWidth="0.7"
                      strokeLinecap="round"
                    />
                  ) : (
                    <image
                      href={LANE_ICONS[role]}
                      x="-1.65"
                      y="-1.65"
                      width="3.3"
                      height="3.3"
                      style={{ filter: 'brightness(0)' }}
                    />
                  )}
                  <text
                    x="0"
                    y={y < 14 ? 5.1 : -3.4}
                    textAnchor="middle"
                    fill={isDead ? '#94A3B8' : '#F8FAFC'}
                    fontSize="2.35"
                    fontWeight="700"
                    fontFamily="sans-serif"
                    style={{
                      paintOrder: 'stroke',
                      stroke: '#071020',
                      strokeWidth: '1.15px',
                      strokeLinejoin: 'round',
                    }}
                  >
                    {oppByRole[role]}
                  </text>
                </g>
              );
            })}

            {/* 5 User (Blue) Player Tokens — Solid Bright Cyan Circles + Dark Official Role Glyph */}
            {ROLES.map((role) => {
              const x = lerp(from.bluePos[role][0], to.bluePos[role][0], u);
              const y = lerp(from.bluePos[role][1], to.bluePos[role][1], u);
              const isDead = activeDeadBlue.has(role);
              const isHighlighted =
                to.highlightRole?.side === 'USER' &&
                to.highlightRole.role === role;
              return (
                <g
                  key={`blue-${role}`}
                  transform={`translate(${x.toFixed(2)}, ${y.toFixed(2)})`}
                >
                  {isHighlighted && !isDead && (
                    <circle
                      cx="0"
                      cy="0"
                      r="3.9"
                      fill="none"
                      stroke="#F5B731"
                      strokeWidth="0.75"
                      opacity="0.9"
                    />
                  )}
                  <circle
                    cx="0"
                    cy="0"
                    r="2.45"
                    fill={isDead ? '#111827' : '#5CE1FF'}
                    stroke={isDead ? '#5CE1FF' : '#071020'}
                    strokeWidth={isDead ? '0.65' : '0.55'}
                  />
                  {isDead ? (
                    <path
                      d="M -1 -1 L 1 1 M 1 -1 L -1 1"
                      stroke="#FFFFFF"
                      strokeWidth="0.7"
                      strokeLinecap="round"
                    />
                  ) : (
                    <image
                      href={LANE_ICONS[role]}
                      x="-1.65"
                      y="-1.65"
                      width="3.3"
                      height="3.3"
                      style={{ filter: 'brightness(0)' }}
                    />
                  )}
                  <text
                    x="0"
                    y={y > 86 ? -3.4 : 5.1}
                    textAnchor="middle"
                    fill={isDead ? '#94A3B8' : '#FFFFFF'}
                    fontSize="2.35"
                    fontWeight="800"
                    fontFamily="sans-serif"
                    style={{
                      paintOrder: 'stroke',
                      stroke: '#071020',
                      strokeWidth: '1.15px',
                      strokeLinejoin: 'round',
                    }}
                  >
                    {lineup?.[role]?.player?.ign ?? role}
                  </text>
                </g>
              );
            })}
          </g>

          {/* Outer Crisp Rounded Border Frame */}
          <rect
            x="0.5"
            y="0.5"
            width="99"
            height="99"
            rx="4"
            fill="none"
            stroke="#273957"
            strokeWidth="0.6"
          />
        </svg>
      </div>

      {/* Clean Centered Bottom Role Legend (EVOS Style) */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-0.5">
        {ROLE_LEGEND.map(({ role, label, color }) => (
          <span
            key={role}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
            style={{ color }}
          >
            <img
              src={LANE_ICONS[role]}
              alt={label}
              width={13}
              height={13}
              className="w-3.5 h-3.5 object-contain"
            />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

export class MinimapBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.error('TacticalMinimap crashed', err);
  }
  render() {
    if (this.state.failed) {
      return (
        <button
          type="button"
          onClick={() => this.setState({ failed: false })}
          className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-6 text-xs text-slate-300"
        >
          Peta 2D error. Tap untuk muat ulang.
        </button>
      );
    }
    return this.props.children;
  }
}

import { useEffect, useMemo, useRef, useState } from 'react';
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

// 3 turrets per lane for Blue side (bottom-left base at 11,89); mirrored for Red (89,11)
const BLUE_TURRETS: { id: string; pos: Vec2; tier: 1 | 2 | 3 }[] = [
  // EXP Lane (top-left edge going up)
  { id: 'b-exp-1', pos: [11, 31], tier: 1 },
  { id: 'b-exp-2', pos: [11, 51], tier: 2 },
  { id: 'b-exp-3', pos: [11, 71], tier: 3 },
  // MID Lane (diagonal)
  { id: 'b-mid-1', pos: [38, 62], tier: 1 },
  { id: 'b-mid-2', pos: [28, 72], tier: 2 },
  { id: 'b-mid-3', pos: [19, 81], tier: 3 },
  // GOLD Lane (bottom edge going right)
  { id: 'b-gold-1', pos: [69, 89], tier: 1 },
  { id: 'b-gold-2', pos: [49, 89], tier: 2 },
  { id: 'b-gold-3', pos: [29, 89], tier: 3 },
];

const RED_TURRETS = BLUE_TURRETS.map((t) => ({
  id: t.id.replace('b-', 'r-'),
  pos: mirrorSide(t.pos),
  tier: t.tier,
}));

// Authentic starting/laning positions (Blue = bottom-left, Red = mirrored top-right)
const BLUE_LANING: Record<Role, Vec2> = {
  EXP: [17, 22],
  JGL: [29, 55],
  MID: [42, 57],
  GOLD: [74, 84],
  ROAM: [63, 77],
};

interface SceneTarget {
  bluePos: Record<Role, Vec2>;
  redPos: Record<Role, Vec2>;
  cameraCenter: Vec2;
  cameraSize: number; // 100 = full map, ~60 = zoomed on action
  focusPoint: Vec2;
  lordPos: Vec2 | null;
  deadBlueRoles: Role[];
  deadRedRoles: Role[];
  brokenBlueTiers: number; // 0..3
  brokenRedTiers: number; // 0..3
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
      focusPoint: [50, 50],
      lordPos: null,
      deadBlueRoles: [],
      deadRedRoles: [],
      brokenBlueTiers: 0,
      brokenRedTiers: 0,
      pulseColor: '#38BDF8',
    };
  }

  const userFav = event.side === 'USER';
  const pulseColor =
    event.tag === 'TURTLE' || event.tag === 'LORD'
      ? '#F5B731'
      : userFav
        ? '#38BDF8'
        : '#F43F5E';

  if (event.tag === 'FIRST BLOOD') {
    return {
      bluePos: {
        EXP: [16, 20],
        JGL: [45, 51],
        MID: [48, 52],
        GOLD: [75, 84],
        ROAM: [47, 56],
      },
      redPos: {
        EXP: [21, 15],
        JGL: [54, 46],
        MID: [51, 48],
        GOLD: [84, 75],
        ROAM: [56, 49],
      },
      cameraCenter: [50, 50],
      cameraSize: 78,
      focusPoint: [50, 50],
      lordPos: null,
      deadBlueRoles: userFav ? [] : ['MID'],
      deadRedRoles: userFav ? ['MID'] : [],
      brokenBlueTiers: 0,
      brokenRedTiers: 0,
      pulseColor,
    };
  }

  if (event.tag === 'TURTLE') {
    const isSecond = eventIndex >= 2;
    return {
      bluePos: {
        EXP: [24, 26],
        JGL: [29, 32],
        MID: [33, 36],
        GOLD: isSecond ? [40, 44] : [75, 84],
        ROAM: [26, 35],
      },
      redPos: {
        EXP: [34, 24],
        JGL: [33, 29],
        MID: [38, 32],
        GOLD: isSecond ? [45, 38] : [84, 74],
        ROAM: [36, 27],
      },
      cameraCenter: [34, 34],
      cameraSize: 66,
      focusPoint: [30, 30],
      lordPos: null,
      deadBlueRoles: userFav ? [] : ['JGL'],
      deadRedRoles: userFav ? ['JGL'] : [],
      brokenBlueTiers: isSecond && !userFav ? 1 : 0,
      brokenRedTiers: isSecond && userFav ? 1 : 0,
      pulseColor,
    };
  }

  if (event.tag === 'TEAMFIGHT') {
    return {
      bluePos: {
        EXP: [38, 46],
        JGL: [45, 41],
        MID: [37, 57],
        GOLD: [45, 62],
        ROAM: [49, 51],
      },
      redPos: {
        EXP: [54, 41],
        JGL: [58, 49],
        MID: [62, 39],
        GOLD: [65, 50],
        ROAM: [54, 57],
      },
      cameraCenter: [51, 50],
      cameraSize: 64,
      focusPoint: [51, 50],
      lordPos: null,
      deadBlueRoles: userFav ? ['ROAM'] : ['MID', 'GOLD', 'JGL'],
      deadRedRoles: userFav ? ['MID', 'GOLD', 'JGL'] : ['ROAM'],
      brokenBlueTiers: userFav ? 1 : 2,
      brokenRedTiers: userFav ? 2 : 1,
      pulseColor,
    };
  }

  if (event.tag === 'LORD') {
    return {
      bluePos: {
        EXP: [56, 66],
        JGL: [64, 71],
        MID: [57, 78],
        GOLD: [68, 82],
        ROAM: [63, 60],
      },
      redPos: {
        EXP: [74, 59],
        JGL: [75, 69],
        MID: [83, 63],
        GOLD: [83, 75],
        ROAM: [74, 79],
      },
      cameraCenter: [70, 70],
      cameraSize: 62,
      focusPoint: [70, 70],
      lordPos: userFav ? [71, 53] : [53, 71],
      deadBlueRoles: userFav ? [] : ['JGL', 'ROAM'],
      deadRedRoles: userFav ? ['JGL', 'ROAM'] : [],
      brokenBlueTiers: userFav ? 1 : 2,
      brokenRedTiers: userFav ? 2 : 1,
      pulseColor,
    };
  }

  // VICTORY — Base Siege & Crystal Shatter
  if (userFav) {
    return {
      bluePos: {
        EXP: [78, 17],
        JGL: [83, 19],
        MID: [76, 24],
        GOLD: [81, 27],
        ROAM: [85, 14],
      },
      redPos: {
        EXP: [86, 13],
        JGL: [89, 16],
        MID: [84, 12],
        GOLD: [91, 11],
        ROAM: [87, 17],
      },
      cameraCenter: [76, 24],
      cameraSize: 56,
      focusPoint: [89, 11],
      lordPos: [82, 18],
      deadBlueRoles: [],
      deadRedRoles: ['EXP', 'JGL', 'MID', 'ROAM'],
      brokenBlueTiers: 1,
      brokenRedTiers: 3,
      pulseColor: '#10B981',
    };
  }

  return {
    bluePos: {
      EXP: [14, 87],
      JGL: [11, 84],
      MID: [16, 88],
      GOLD: [9, 89],
      ROAM: [13, 83],
    },
    redPos: {
      EXP: [22, 83],
      JGL: [17, 81],
      MID: [24, 76],
      GOLD: [19, 73],
      ROAM: [15, 86],
    },
    cameraCenter: [24, 76],
    cameraSize: 56,
    focusPoint: [11, 89],
    lordPos: [18, 82],
    deadBlueRoles: ['EXP', 'JGL', 'MID', 'ROAM'],
    deadRedRoles: [],
    brokenBlueTiers: 3,
    brokenRedTiers: 1,
    pulseColor: '#F43F5E',
  };
}

export function TacticalMinimap({
  teamName,
  teamShort,
  opponentName,
  opponentShort,
  lineup,
  opponentRoster,
  game,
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

  const [animProgress, setAnimProgress] = useState(1);
  const prevTargetRef = useRef<SceneTarget>(target);
  const currentTargetRef = useRef<SceneTarget>(target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    prevTargetRef.current = currentTargetRef.current;
    currentTargetRef.current = target;

    if (!isLive || paused || speedMode === 'highlight') {
      setAnimProgress(1);
      return;
    }

    const durationMs =
      speedMode === '4x' ? 140 : speedMode === '2x' ? 300 : 560;
    const start = performance.now();
    setAnimProgress(0);

    const step = (now: number) => {
      const raw = Math.min(1, (now - start) / durationMs);
      setAnimProgress(easeInOutCubic(raw));
      if (raw < 1) {
        rafRef.current = requestAnimationFrame(step);
      }
    };
    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [target, isLive, paused, speedMode]);

  const from = prevTargetRef.current;
  const to = currentTargetRef.current;
  const u = animProgress;

  // Dynamic smooth camera zoom viewBox
  const camX = lerp(from.cameraCenter[0], to.cameraCenter[0], u);
  const camY = lerp(from.cameraCenter[1], to.cameraCenter[1], u);
  const camSize = lerp(from.cameraSize, to.cameraSize, u);
  const vbX = Math.max(0, Math.min(100 - camSize, camX - camSize / 2));
  const vbY = Math.max(0, Math.min(100 - camSize, camY - camSize / 2));

  // Sequential kill drops: dead markers appear one by one across the second half of the animation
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

  const pulseRadius = 3 + u * 11;
  const pulseOpacity = Math.max(0, (1 - u) * 0.85);

  const oppByRole = useMemo(() => {
    const map = {} as Record<Role, string>;
    for (const role of ROLES) {
      map[role] =
        opponentRoster.find((p) => p.role === role)?.ign ?? `${opponentShort}`;
    }
    return map;
  }, [opponentRoster, opponentShort]);

  return (
    <div className="rounded-xl border border-white/10 bg-[#070D19] overflow-hidden">
      {/* Compact Tactical Map Header */}
      <div className="px-3 py-2 border-b border-white/[0.08] bg-[#0A1222] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 font-mono-code">
          <span className="inline-flex items-center gap-1.5 font-bold text-white">
            <span className="w-2 h-2 rounded-full bg-sky-400" />
            {teamShort}
          </span>
          <span className="text-slate-600">vs</span>
          <span className="inline-flex items-center gap-1.5 font-bold text-slate-300">
            <span className="w-2 h-2 rounded-full bg-rose-500" />
            {opponentShort}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono-code text-[10px]">
          {activeEvent && (
            <span className="text-slate-300 font-bold">
              G{activeEvent.gameNumber} · {activeEvent.minute}
            </span>
          )}
          {game && (
            <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-300">
              {activeEvent?.tag ?? 'LANING'}
            </span>
          )}
        </div>
      </div>

      {/* Schematic 2D Vector MLBB Map (Square Tactical Minimap, zero empty sidebars!) */}
      <div className="relative w-full bg-[#070E1C] flex justify-center py-1.5">
        <div className="w-full max-w-[360px] aspect-square">
          <svg
            viewBox={`${vbX.toFixed(2)} ${vbY.toFixed(2)} ${camSize.toFixed(2)} ${camSize.toFixed(2)}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full block select-none rounded-lg"
            role="img"
            aria-label={`Peta taktis 2D ${teamName} vs ${opponentName}`}
          >
          <defs>
            <radialGradient id="blueBaseGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="redBaseGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#F43F5E" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Tactical Arena Ground */}
          <rect x="0" y="0" width="100" height="100" fill="#080F1E" rx="2" />

          {/* Subtle Jungle Quadrants */}
          <polygon points="18,22 44,22 22,44" fill="#0D192F" />
          <polygon points="56,78 78,56 78,78" fill="#0D192F" />
          <polygon points="24,62 45,82 24,82" fill="#0C172B" />
          <polygon points="55,18 76,18 76,38" fill="#0C172B" />

          {/* Diagonal River */}
          <path
            d="M 16 16 Q 50 50 84 84"
            stroke="#133054"
            strokeWidth="7.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 16 16 Q 50 50 84 84"
            stroke="#1E4B7A"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
            opacity="0.55"
          />

          {/* 3 Official Lanes: EXP (Top-Left), MID (Diagonal), GOLD (Bottom-Right) */}
          {/* EXP Lane */}
          <path
            d="M 11 85 L 11 14 Q 11 11 14 11 L 85 11"
            stroke="#1B2B47"
            strokeWidth="5.2"
            strokeLinejoin="round"
            fill="none"
          />
          {/* GOLD Lane */}
          <path
            d="M 15 89 L 86 89 Q 89 89 89 86 L 89 15"
            stroke="#1B2B47"
            strokeWidth="5.2"
            strokeLinejoin="round"
            fill="none"
          />
          {/* MID Lane */}
          <path
            d="M 15 85 L 85 15"
            stroke="#1B2B47"
            strokeWidth="4.6"
            strokeLinecap="round"
            fill="none"
          />

          {/* Subtle Lane Watermarks */}
          <text
            x="16"
            y="8.5"
            fill="#475569"
            fontSize="2.7"
            fontWeight="700"
            fontFamily="monospace"
          >
            EXP LANE
          </text>
          <text
            x="70"
            y="95.2"
            fill="#475569"
            fontSize="2.7"
            fontWeight="700"
            fontFamily="monospace"
          >
            GOLD LANE
          </text>

          {/* Turtle Pit (EXP-side river) */}
          <g>
            <circle
              cx="30"
              cy="30"
              r="4.2"
              fill="#0B1B30"
              stroke={activeEvent?.tag === 'TURTLE' ? '#F5B731' : '#334155'}
              strokeWidth={activeEvent?.tag === 'TURTLE' ? '0.9' : '0.5'}
            />
            <text
              x="30"
              y="30.9"
              textAnchor="middle"
              fill={activeEvent?.tag === 'TURTLE' ? '#F5B731' : '#64748B'}
              fontSize="2.3"
              fontWeight="800"
              fontFamily="monospace"
            >
              T
            </text>
          </g>

          {/* Lord Pit (GOLD-side river) */}
          <g>
            <circle
              cx="70"
              cy="70"
              r="4.5"
              fill="#0B1B30"
              stroke={activeEvent?.tag === 'LORD' ? '#F5B731' : '#334155'}
              strokeWidth={activeEvent?.tag === 'LORD' ? '1' : '0.5'}
            />
            <text
              x="70"
              y="71"
              textAnchor="middle"
              fill={activeEvent?.tag === 'LORD' ? '#F5B731' : '#64748B'}
              fontSize="2.5"
              fontWeight="800"
              fontFamily="monospace"
            >
              L
            </text>
          </g>

          {/* Base Glows & Nexuses */}
          <circle cx="11" cy="89" r="10" fill="url(#blueBaseGlow)" />
          <circle cx="89" cy="11" r="10" fill="url(#redBaseGlow)" />

          {/* Blue Base */}
          <polygon
            points="11,84.5 15.5,89 11,93.5 6.5,89"
            fill={
              activeEvent?.tag === 'VICTORY' && activeEvent.side === 'OPP'
                ? '#1E293B'
                : '#0EA5E9'
            }
            stroke="#BAE6FD"
            strokeWidth="0.7"
          />

          {/* Red Base */}
          <polygon
            points="89,6.5 93.5,11 89,15.5 84.5,11"
            fill={
              activeEvent?.tag === 'VICTORY' && activeEvent.side === 'USER'
                ? '#1E293B'
                : '#E11D48'
            }
            stroke="#FECDD3"
            strokeWidth="0.7"
          />

          {/* Blue Turrets */}
          {BLUE_TURRETS.map((t) => {
            const alive = t.tier > to.brokenBlueTiers;
            return (
              <rect
                key={t.id}
                x={t.pos[0] - 1.3}
                y={t.pos[1] - 1.3}
                width="2.6"
                height="2.6"
                rx="0.5"
                fill={alive ? '#38BDF8' : '#1E293B'}
                stroke={alive ? '#E0F2FE' : '#334155'}
                strokeWidth="0.4"
                opacity={alive ? 0.95 : 0.45}
              />
            );
          })}

          {/* Red Turrets */}
          {RED_TURRETS.map((t) => {
            const alive = t.tier > to.brokenRedTiers;
            return (
              <rect
                key={t.id}
                x={t.pos[0] - 1.3}
                y={t.pos[1] - 1.3}
                width="2.6"
                height="2.6"
                rx="0.5"
                fill={alive ? '#F43F5E' : '#1E293B'}
                stroke={alive ? '#FFE4E6' : '#334155'}
                strokeWidth="0.4"
                opacity={alive ? 0.95 : 0.45}
              />
            );
          })}

          {/* Event Focus Shockwave Ring */}
          {activeEvent && (
            <g>
              <circle
                cx={to.focusPoint[0]}
                cy={to.focusPoint[1]}
                r={pulseRadius}
                fill="none"
                stroke={to.pulseColor}
                strokeWidth="0.9"
                opacity={pulseOpacity}
              />
              <circle
                cx={to.focusPoint[0]}
                cy={to.focusPoint[1]}
                r={Math.max(1.5, pulseRadius * 0.45)}
                fill={to.pulseColor}
                opacity={pulseOpacity * 0.25}
              />
            </g>
          )}

          {/* Marching Lord Token during Lord Push / Siege */}
          {to.lordPos && (
            <g
              transform={`translate(${lerp(from.lordPos?.[0] ?? 70, to.lordPos[0], u)}, ${lerp(from.lordPos?.[1] ?? 70, to.lordPos[1], u)})`}
            >
              <circle
                cx="0"
                cy="0"
                r="3.6"
                fill="#F5B731"
                stroke="#FEF3C7"
                strokeWidth="0.8"
              />
              <text
                x="0"
                y="1"
                textAnchor="middle"
                fill="#090D16"
                fontSize="2.5"
                fontWeight="900"
                fontFamily="monospace"
              >
                LORD
              </text>
            </g>
          )}

          {/* 5 Opponent (Red) Players */}
          {ROLES.map((role) => {
            const x = lerp(from.redPos[role][0], to.redPos[role][0], u);
            const y = lerp(from.redPos[role][1], to.redPos[role][1], u);
            const isDead = activeDeadRed.has(role);
            return (
              <g
                key={`red-${role}`}
                transform={`translate(${x.toFixed(2)}, ${y.toFixed(2)})`}
                opacity={isDead ? 0.4 : 1}
              >
                <circle
                  cx="0"
                  cy="0"
                  r="3.2"
                  fill="#250D17"
                  stroke="#F43F5E"
                  strokeWidth="0.85"
                />
                {isDead ? (
                  <text
                    x="0"
                    y="1.2"
                    textAnchor="middle"
                    fill="#FDA4AF"
                    fontSize="3.4"
                    fontWeight="900"
                  >
                    ✕
                  </text>
                ) : (
                  <image
                    href={LANE_ICONS[role]}
                    x="-2.1"
                    y="-2.1"
                    width="4.2"
                    height="4.2"
                    style={{
                      filter: 'hue-rotate(135deg) saturate(2) brightness(1.1)',
                    }}
                  />
                )}
                <text
                  x="0"
                  y="5.6"
                  textAnchor="middle"
                  fill="#FDA4AF"
                  fontSize="2.2"
                  fontWeight="700"
                  fontFamily="sans-serif"
                >
                  {oppByRole[role]}
                </text>
              </g>
            );
          })}

          {/* 5 User (Blue) Players */}
          {ROLES.map((role) => {
            const x = lerp(from.bluePos[role][0], to.bluePos[role][0], u);
            const y = lerp(from.bluePos[role][1], to.bluePos[role][1], u);
            const isDead = activeDeadBlue.has(role);
            return (
              <g
                key={`blue-${role}`}
                transform={`translate(${x.toFixed(2)}, ${y.toFixed(2)})`}
                opacity={isDead ? 0.4 : 1}
              >
                <circle
                  cx="0"
                  cy="0"
                  r="3.4"
                  fill="#0A1F38"
                  stroke="#38BDF8"
                  strokeWidth="0.95"
                />
                {isDead ? (
                  <text
                    x="0"
                    y="1.2"
                    textAnchor="middle"
                    fill="#93C5FD"
                    fontSize="3.4"
                    fontWeight="900"
                  >
                    ✕
                  </text>
                ) : (
                  <image
                    href={LANE_ICONS[role]}
                    x="-2.2"
                    y="-2.2"
                    width="4.4"
                    height="4.4"
                    style={{ filter: 'brightness(1.15) saturate(1.15)' }}
                  />
                )}
                <text
                  x="0"
                  y="5.8"
                  textAnchor="middle"
                  fill="#E0F2FE"
                  fontSize="2.3"
                  fontWeight="800"
                  fontFamily="sans-serif"
                >
                  {lineup[role].player.ign}
                </text>
              </g>
            );
          })}
          </svg>
        </div>

        {/* Bottom-Right Subtle Role Legend */}
        <div className="pointer-events-none absolute bottom-2 right-2 hidden sm:flex items-center gap-2 px-2 py-1 rounded-lg bg-[#070D19]/85 border border-white/10">
          {ROLES.map((role) => (
            <span
              key={role}
              className="inline-flex items-center gap-1 font-mono-code text-[9px] text-slate-400"
            >
              <img
                src={LANE_ICONS[role]}
                alt={role}
                width={11}
                height={11}
                className="w-2.5 h-2.5 object-contain"
              />
              {role}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { getOrgLogo, getPlayerPhoto, MPL_OFFICIAL_LOGO } from '../data/mediaAssets';
import { ORGS } from '../data/mplData';
import type { BadgeType, OrgId, Placement } from '../types';

export function TeamBadge({
  orgId,
  size = 'md',
  showShort = false,
}: {
  orgId: OrgId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showShort?: boolean;
}) {
  const [imgErr, setImgErr] = useState(false);
  const org = ORGS[orgId];
  const logoSrc = getOrgLogo(orgId);

  const px = { xs: 20, sm: 26, md: 34, lg: 48 }[size];
  const boxDims = {
    xs: 'w-5 h-5 p-0.5',
    sm: 'w-6.5 h-6.5 p-0.5',
    md: 'w-8.5 h-8.5 p-1',
    lg: 'w-12 h-12 p-1.5',
  }[size];

  if (logoSrc && !imgErr) {
    return (
      <span
        className={`inline-flex items-center gap-2 shrink-0 select-none ${
          showShort ? 'pr-2 bg-[#16161B] border border-zinc-800 rounded-[2px]' : ''
        }`}
        title={org.name}
      >
        <span
          className={`inline-flex items-center justify-center shrink-0 overflow-hidden bg-[#15151A] border border-zinc-800 rounded-[2px] ${boxDims}`}
        >
          <img
            src={logoSrc}
            alt={org.name}
            width={px}
            height={px}
            loading="lazy"
            onError={() => setImgErr(true)}
            className="w-full h-full object-contain"
          />
        </span>
        {showShort && (
          <span className="font-mono-code font-bold tracking-wider text-[11px] text-zinc-200">
            {org.short}
          </span>
        )}
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center justify-center font-mono-code font-bold tracking-wider rounded-[2px] border border-zinc-700 bg-[#18181E] text-zinc-200 px-1.5 py-0.5 text-[10px] shrink-0 select-none"
      title={org.name}
    >
      {org.short}
    </span>
  );
}

export function PlayerAvatar({
  ign,
  orgId,
  size = 'md',
  showOrgCorner = false,
}: {
  ign: string;
  orgId: OrgId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showOrgCorner?: boolean;
}) {
  const [imgErr, setImgErr] = useState(false);
  const photo = getPlayerPhoto(ign);
  const org = ORGS[orgId];
  const logo = getOrgLogo(orgId);

  const px = { xs: 32, sm: 42, md: 52, lg: 72 }[size];
  const dims = {
    xs: 'w-8 h-8 text-xs',
    sm: 'w-10.5 h-10.5 text-sm',
    md: 'w-13 h-13 text-base',
    lg: 'w-18 h-18 text-xl',
  }[size];

  const initials = ign
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="relative shrink-0 select-none">
      <div
        className={`relative overflow-hidden rounded-[2px] border border-zinc-800 bg-[#18181F] flex items-center justify-center font-display font-black ${dims}`}
      >
        {photo && !imgErr ? (
          <img
            src={photo}
            alt={ign}
            width={px}
            height={px}
            loading="lazy"
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <span className="tracking-wider text-zinc-400">
            {initials || 'ML'}
          </span>
        )}
      </div>

      {showOrgCorner && logo && (
        <span className="absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-[2px] bg-[#0B0B0D] border border-zinc-700 p-0.5 flex items-center justify-center">
          <img
            src={logo}
            alt={org.short}
            width={14}
            height={14}
            className="w-full h-full object-contain"
          />
        </span>
      )}
    </div>
  );
}

export function BroadcastPortraitCard({
  role,
  ign,
  orgId,
  season,
  ovr,
  signatureHero,
  fitLabel,
}: {
  role: string;
  ign: string;
  orgId: OrgId;
  season: number;
  ovr: number;
  signatureHero: string;
  fitLabel?: string;
}) {
  const [imgErr, setImgErr] = useState(false);
  const photo = getPlayerPhoto(ign);
  const org = ORGS[orgId];
  const logo = getOrgLogo(orgId);

  return (
    <div className="bg-[#121216] border border-zinc-800 flex flex-col overflow-hidden">
      {/* Top Role + Season strip */}
      <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-zinc-800/80 bg-[#0E0E12]">
        <span className="font-mono-code text-[10px] font-bold text-zinc-300 tracking-wider">
          {role}
        </span>
        <span className="font-mono-code text-[10px] text-zinc-500">
          {org.short} S{season}
        </span>
      </div>

      {/* Tall Portrait Frame */}
      <div className="relative aspect-[4/4.2] bg-[#18181F] overflow-hidden">
        {photo && !imgErr ? (
          <img
            src={photo}
            alt={ign}
            width={200}
            height={210}
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center font-display text-4xl font-black text-zinc-600">
            {ign.slice(0, 2).toUpperCase()}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0B0B0D] via-[#0B0B0D]/75 to-transparent" />

        {/* Club logo corner */}
        {logo && (
          <div className="absolute top-2 left-2 w-6 h-6 bg-[#0B0B0D]/90 border border-zinc-700/80 p-0.5 flex items-center justify-center">
            <img
              src={logo}
              alt={org.short}
              width={20}
              height={20}
              className="w-full h-full object-contain"
            />
          </div>
        )}

        {/* OVR Stamp */}
        <div className="absolute top-2 right-2 px-1.5 py-0.5 bg-[#0B0B0D]/90 border border-zinc-700/80 font-display text-2xl font-black leading-none tabular-nums">
          <span className={ovr >= 95 ? 'text-[#E5B94C]' : 'text-white'}>
            {ovr}
          </span>
        </div>

        {/* Name overlaid cleanly on dark scrim */}
        <div className="absolute inset-x-2.5 bottom-2">
          <div className="font-display text-2xl font-black tracking-wide text-white leading-none truncate uppercase">
            {ign}
          </div>
          <div className="flex items-center justify-between text-[10px] text-zinc-400 mt-0.5">
            <span className="truncate">{signatureHero}</span>
            {fitLabel && (
              <span className="text-rose-400 font-semibold shrink-0 ml-1">
                {fitLabel}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PlacementPill({ placement }: { placement: Placement }) {
  const styles: Record<Placement, string> = {
    Champion: 'bg-[#E5B94C]/15 text-[#E5B94C] border-[#E5B94C]/40',
    'Runner-Up': 'bg-zinc-800 text-zinc-200 border-zinc-600',
    '3rd Place': 'bg-zinc-900 text-zinc-300 border-zinc-700',
    Playoffs: 'bg-zinc-900 text-zinc-300 border-zinc-700',
    'Regular Season': 'bg-zinc-900 text-zinc-400 border-zinc-800',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[10px] font-mono-code font-bold uppercase tracking-wider rounded-[2px] border ${styles[placement]}`}
    >
      {placement === 'Champion' ? 'JUARA MPL ID' : placement}
    </span>
  );
}

export function PlayerBadge({ badge }: { badge: BadgeType }) {
  const config: Record<BadgeType, { label: string; cls: string }> = {
    CHAMP: {
      label: 'CHAMP',
      cls: 'bg-[#E5B94C]/14 text-[#E5B94C] border-[#E5B94C]/35',
    },
    FMVP: {
      label: 'FMVP',
      cls: 'bg-[#E11D48]/14 text-rose-300 border-[#E11D48]/35',
    },
    RMVP: {
      label: 'MVP',
      cls: 'bg-zinc-800 text-zinc-200 border-zinc-600',
    },
    ROOKIE: {
      label: 'ROOKIE',
      cls: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    },
    'M-SERIES': {
      label: 'WORLD CHAMP',
      cls: 'bg-[#E5B94C]/18 text-[#E5B94C] border-[#E5B94C]/45',
    },
    LEGEND: {
      label: 'LEGEND',
      cls: 'bg-zinc-800/90 text-zinc-300 border-zinc-700',
    },
  };

  const c = config[badge];
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-[9px] font-mono-code font-bold tracking-wider rounded-[2px] border ${c.cls}`}
    >
      {c.label}
    </span>
  );
}

export function MplShieldLogo() {
  const [imgErr, setImgErr] = useState(false);

  if (!imgErr) {
    return (
      <img
        src={MPL_OFFICIAL_LOGO}
        alt="MPL Indonesia"
        width={34}
        height={34}
        fetchPriority="high"
        onError={() => setImgErr(true)}
        className="w-8.5 h-8.5 object-contain shrink-0"
      />
    );
  }

  return (
    <span className="inline-flex items-center justify-center w-8.5 h-8.5 bg-[#E11D48] text-white font-display text-lg font-black shrink-0">
      M
    </span>
  );
}

// Authentic MLBB International Powerhouse Teams & 5 Major International Tournaments

export type InternationalTournamentId =
  | 'MPLI'
  | 'ESL_SPS'
  | 'MSC'
  | 'GOTF'
  | 'M_SERIES';

export interface InternationalTournamentMeta {
  id: InternationalTournamentId;
  shortName: string;
  name: string;
  subtitle: string;
  venue: string;
  logo: string;
  tier: 'INVITATIONAL' | 'MAJOR' | 'WORLD';
  ratingOffset: number;
  champPrizeUnits: number; // in 0.1M units
  minMplRank: number; // 6 = Top 6, 4 = Top 4, 2 = Top 2
  qualifyNote: string;
}

export const INTERNATIONAL_TOURNAMENTS: InternationalTournamentMeta[] = [
  {
    id: 'MPLI',
    shortName: 'MPLI',
    name: 'ONE Esports MPL Invitational',
    subtitle: 'Pertarungan Undangan Regional SEA (ID, PH, MY, SG, KH)',
    venue: 'Jakarta, Indonesia',
    logo: '/logos/tournaments/MPLI.png',
    tier: 'INVITATIONAL',
    ratingOffset: -0.2,
    champPrizeUnits: 140,
    minMplRank: 6,
    qualifyNote: 'Lolos Playoffs MPL ID (Top 6)',
  },
  {
    id: 'ESL_SPS',
    shortName: 'ESL SPS',
    name: 'ESL Snapdragon Pro Series',
    subtitle: 'APAC Challenge Finals · Liga Multi-Region',
    venue: 'APAC Arena',
    logo: '/logos/tournaments/ESL_SPS.png',
    tier: 'INVITATIONAL',
    ratingOffset: 0.1,
    champPrizeUnits: 170,
    minMplRank: 4,
    qualifyNote: 'Finish Top 4 Playoffs MPL ID',
  },
  {
    id: 'MSC',
    shortName: 'MSC',
    name: 'MSC Mid Season Cup (EWC)',
    subtitle: 'Esports World Cup · Turnamen Mid-Season Global',
    venue: 'Riyadh, Arab Saudi',
    logo: '/logos/tournaments/MSC.png',
    tier: 'MAJOR',
    ratingOffset: 0.5,
    champPrizeUnits: 250,
    minMplRank: 2,
    qualifyNote: 'Grand Finalist MPL ID (Top 2)',
  },
  {
    id: 'GOTF',
    shortName: 'GoTF',
    name: 'Games of the Future',
    subtitle: 'Kejuaraan Phygital Internasional Lintas Benua',
    venue: 'Global Arena',
    logo: '/logos/tournaments/GOTF.png',
    tier: 'MAJOR',
    ratingOffset: 0.4,
    champPrizeUnits: 220,
    minMplRank: 2,
    qualifyNote: 'Grand Finalist MPL ID (Top 2)',
  },
  {
    id: 'M_SERIES',
    shortName: 'M-Series',
    name: 'M-Series World Championship',
    subtitle: 'Puncak Kejuaraan Dunia Mobile Legends',
    venue: 'World Championship Stage',
    logo: '/logos/tournaments/M_SERIES.png',
    tier: 'WORLD',
    ratingOffset: 1.0,
    champPrizeUnits: 340,
    minMplRank: 2,
    qualifyNote: 'Grand Finalist MPL ID (Top 2)',
  },
];

export const TOURNAMENT_LOGO_MAP: Record<
  'PLAYOFFS' | InternationalTournamentId,
  string
> = {
  PLAYOFFS: '/logos/MPL.webp',
  MPLI: '/logos/tournaments/MPLI.png',
  ESL_SPS: '/logos/tournaments/ESL_SPS.png',
  MSC: '/logos/tournaments/MSC.png',
  GOTF: '/logos/tournaments/GOTF.png',
  M_SERIES: '/logos/tournaments/M_SERIES.png',
};

export interface InternationalTeam {
  id: string;
  name: string;
  short: string;
  region: 'PH' | 'MY' | 'SG' | 'KH' | 'MENA' | 'EECA' | 'LATAM' | 'NA' | 'CN' | 'TR';
  rating: number;
  starPlayer: string;
  signatureHero: string;
  logo: string;
  playstyle: 'EARLY_SNOWBALL' | 'MACRO_CONTROL' | 'LATE_SCALING';
  titles: string;
}

export const INTERNATIONAL_TEAMS: InternationalTeam[] = [
  {
    id: 'intl-onic-ph',
    name: 'Fnatic ONIC PH',
    short: 'ONPH',
    region: 'PH',
    rating: 95.8,
    starPlayer: 'Kelra',
    signatureHero: 'Beatrix',
    logo: '/logos/intl/intl-onic-ph.png',
    playstyle: 'LATE_SCALING',
    titles: 'M6 World Champion',
  },
  {
    id: 'intl-tlph',
    name: 'Team Liquid PH',
    short: 'TLPH',
    region: 'PH',
    rating: 95.2,
    starPlayer: 'KarlTzy',
    signatureHero: 'Lancelot',
    logo: '/logos/intl/intl-tlph.png',
    playstyle: 'EARLY_SNOWBALL',
    titles: 'M4 World Champion',
  },
  {
    id: 'intl-apbren',
    name: 'Falcons AP.Bren',
    short: 'APBR',
    region: 'PH',
    rating: 94.6,
    starPlayer: 'FlapTzy',
    signatureHero: 'Terizla',
    logo: '/logos/intl/intl-apbren.png',
    playstyle: 'MACRO_CONTROL',
    titles: 'M2 & M5 Champion',
  },
  {
    id: 'intl-aurora-ph',
    name: 'Aurora Gaming PH',
    short: 'RORA',
    region: 'PH',
    rating: 93.8,
    starPlayer: 'Edward',
    signatureHero: 'Benedetta',
    logo: '/logos/intl/intl-aurora-ph.png',
    playstyle: 'MACRO_CONTROL',
    titles: 'MPL PH Contender',
  },
  {
    id: 'intl-srg',
    name: 'Selangor Red Giants',
    short: 'SRG',
    region: 'MY',
    rating: 94.4,
    starPlayer: 'Sekys',
    signatureHero: 'Ling',
    logo: '/logos/intl/intl-srg.png',
    playstyle: 'EARLY_SNOWBALL',
    titles: 'MSC 2024 Champion',
  },
  {
    id: 'intl-vamos',
    name: 'Team Vamos',
    short: 'VMS',
    region: 'MY',
    rating: 91.6,
    starPlayer: 'Chibi',
    signatureHero: 'Fanny',
    logo: '/logos/intl/intl-vamos.png',
    playstyle: 'EARLY_SNOWBALL',
    titles: 'MPL MY Contender',
  },
  {
    id: 'intl-nip-flash',
    name: 'NIP Flash',
    short: 'NIPF',
    region: 'SG',
    rating: 90.8,
    starPlayer: 'Hadess',
    signatureHero: 'Hayabusa',
    logo: '/logos/intl/intl-nip-flash.png',
    playstyle: 'MACRO_CONTROL',
    titles: 'MPL SG Champion',
  },
  {
    id: 'intl-sys',
    name: 'See You Soon',
    short: 'SYS',
    region: 'KH',
    rating: 90.5,
    starPlayer: 'MP the King',
    signatureHero: 'Fredrinn',
    logo: '/logos/intl/intl-sys.png',
    playstyle: 'EARLY_SNOWBALL',
    titles: 'MPL KH Champion',
  },
  {
    id: 'intl-falcons',
    name: 'Team Falcons',
    short: 'FLCN',
    region: 'MENA',
    rating: 91.2,
    starPlayer: 'Sanji MENA',
    signatureHero: 'Valentina',
    logo: '/logos/intl/intl-falcons.png',
    playstyle: 'LATE_SCALING',
    titles: 'MPL MENA Champion',
  },
  {
    id: 'intl-spirit',
    name: 'Team Spirit',
    short: 'TS',
    region: 'EECA',
    rating: 91.5,
    starPlayer: 'Kid Bomba',
    signatureHero: 'Arlott',
    logo: '/logos/intl/intl-spirit.png',
    playstyle: 'MACRO_CONTROL',
    titles: 'MCC EECA Champion',
  },
  {
    id: 'intl-rrq-akira',
    name: 'RRQ Akira',
    short: 'RRQA',
    region: 'LATAM',
    rating: 90.2,
    starPlayer: 'Luiizz',
    signatureHero: 'Gusion',
    logo: '/logos/intl/intl-rrq-akira.png',
    playstyle: 'EARLY_SNOWBALL',
    titles: 'MPL LATAM Champion',
  },
  {
    id: 'intl-btk',
    name: 'BloodThirstyKings',
    short: 'BTK',
    region: 'NA',
    rating: 90.4,
    starPlayer: 'MobaZane',
    signatureHero: 'Balmond',
    logo: '/logos/intl/intl-btk.png',
    playstyle: 'LATE_SCALING',
    titles: 'NACT Champion',
  },
  {
    id: 'intl-fireflux',
    name: 'Fire Flux Esports',
    short: 'FF',
    region: 'TR',
    rating: 90.6,
    starPlayer: 'Rosa',
    signatureHero: 'Pharsa',
    logo: '/logos/intl/intl-fireflux.png',
    playstyle: 'MACRO_CONTROL',
    titles: 'MTC Turkiye Champion',
  },
  {
    id: 'intl-dfyg',
    name: 'KeepBest Gaming',
    short: 'KBG',
    region: 'CN',
    rating: 90.1,
    starPlayer: 'Siyu',
    signatureHero: 'Claude',
    logo: '/logos/intl/intl-dfyg.png',
    playstyle: 'LATE_SCALING',
    titles: 'China Qualifier Winner',
  },
];

export const REGION_LABELS: Record<InternationalTeam['region'], string> = {
  PH: 'Philippines',
  MY: 'Malaysia',
  SG: 'Singapore',
  KH: 'Cambodia',
  MENA: 'Middle East',
  EECA: 'Eastern Europe',
  LATAM: 'Latin America',
  NA: 'North America',
  CN: 'China',
  TR: 'Turkiye',
};

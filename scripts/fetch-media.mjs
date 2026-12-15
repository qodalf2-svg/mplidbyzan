import fs from 'node:fs';
import path from 'node:path';

const ROOT = '/home/container/fauzan/workspace/mpl-id-16-0';
const PLAYERS_DIR = path.join(ROOT, 'public', 'players');
const LOGOS_DIR = path.join(ROOT, 'public', 'logos');
fs.mkdirSync(PLAYERS_DIR, { recursive: true });

const UA_LP = 'MPL-ID-16-0-Simulator/1.0 (https://github.com/mpl-id-16-0)';
const UA_WEB = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// 1. Extract all unique IGNs from mplData.ts
const mplData = fs.readFileSync(path.join(ROOT, 'src', 'data', 'mplData.ts'), 'utf8');
const matches = [...mplData.matchAll(/\[\s*'([^']+)'\s*,\s*'(EXP|JGL|MID|GOLD|ROAM)'\s*,\s*\d+/g)];
const igns = [...new Set(matches.map((m) => m[1]))];
console.log(`Total unique IGNs: ${igns.length}`);

// Map normalized ign -> { url, source }
const photoUrls = new Map();

// 2. Scrape id-mpl.com/team/* for crisp current studio portraits
const teamSlugs = ['ae', 'btr', 'dewa', 'evos', 'geek', 'navi', 'onic', 'rrq', 'tlid'];
for (const slug of teamSlugs) {
  try {
    const html = await fetch(`https://id-mpl.com/team/${slug}`, { headers: { 'User-Agent': UA_WEB } }).then((r) => r.text());
    // Find player cards: typically <img ... src="...players/..." ...> near player name
    const imgMatches = [...html.matchAll(/<img[^>]+src="([^"]+)"[^>]*>[\s\S]{0,400}?class="[^"]*player-name[^"]*"[^>]*>\s*([^<]+)/gi)];
    for (const m of imgMatches) {
      let url = m[1].replace(/^https:\/\/wsrv\.nl\/\?url=/, '').split('&')[0];
      const name = m[2].trim();
      if (name && url.startsWith('http')) {
        photoUrls.set(name.toLowerCase(), { url, source: 'id-mpl' });
      }
    }
    // Also check alternate pattern where player name is in alt or image filename
    const allPlayerImgs = [...html.matchAll(/https:\/\/ik\.imagekit\.io\/[^"'\s>&]+(?:player|roster|s1[4-8])[^"'\s>&]+\.(?:png|webp|jpg|jpeg)/gi)];
    for (const m of allPlayerImgs) {
      const url = m[0];
      const base = path.basename(url).replace(/\.(png|webp|jpg|jpeg)$/i, '').replace(/[_-]+/g, ' ').trim();
      for (const ign of igns) {
        if (base.toLowerCase() === ign.toLowerCase() || base.toLowerCase().endsWith(' ' + ign.toLowerCase())) {
          if (!photoUrls.has(ign.toLowerCase())) {
            photoUrls.set(ign.toLowerCase(), { url, source: 'id-mpl-fn' });
          }
        }
      }
    }
  } catch (e) {
    console.log(`id-mpl team/${slug} err:`, e.message);
  }
}
console.log(`Found from id-mpl.com: ${photoUrls.size}`);

// 3. Query Liquipedia MediaWiki API for all remaining IGNs
const LP_ALIASES = {
  'Rekt': 'REKT',
  'XINNN': 'Xinnn',
  'PAI': 'Pai',
  'EMANN': 'Emann',
  'Vyn': 'VYN',
  'AeronnShikii': 'AeronnShikii',
  'JessNoLimit': 'JessNoLimit',
  'Oura': 'Oura',
  'Donkey': 'Donkey',
  'Wannn': 'Wannn',
  'Luminaire': 'Luminaire',
  'Alberttt': 'Alberttt',
  'Butsss': 'Butsss',
  'Clayyy': 'Clayyy',
  'Markyyyyy': 'Markyyyyy',
  'Dyrennn': 'Dyrennn',
  'Faviannn': 'Faviannn',
  'Super Kenn': 'Super Kenn',
  'God1va': 'God1va',
  'Cr1te': 'Cr1te',
  'UK1R': 'UK1R',
  'Itoshi Kesu': 'Itoshi Kesu',
  'G': 'G (Indonesian player)',
  'Jo': 'Jo',
  'Paul': 'Paul',
  'Van': 'Van',
  'High': 'High',
  'Aran': 'Aran',
  'Widy': 'Widy',
  'Finn': 'Finn',
  'CW': 'CW',
  'LJ': 'LJ',
  'R7': 'R7',
  'Kyy': 'Kyy',
  'Sanz': 'Sanz',
  'Kairi': 'Kairi',
  'Kiboy': 'Kiboy',
  'Udil': 'Udil',
  'Skylar': 'Skylar',
  'Lemon': 'Lemon',
  'Tuturu': 'Tuturu',
  'Branz': 'Branz',
  'Moreno': 'Moreno',
  'Nino': 'Nino',
  'Celiboy': 'Celiboy',
  'Antimage': 'Antimage',
  'Drian': 'Drian',
  'SaSa': 'SaSa',
  'Psychoo': 'Psychoo',
  'Ferxiic': 'Ferxiic',
  'Clover': 'Clover',
  'Baloyskie': 'Baloyskie',
  'Aboy': 'Aboy',
  'Caderaa': 'Caderaa',
  'Luke': 'Luke',
  'Sutsujin': 'Sutsujin',
  'Rinz': 'Rinz',
  'Idok': 'Idok',
  'Yehezkiel': 'Yehezkiel',
  'Lutpiii': 'Lutpiii',
  'Anavel': 'Anavel',
  'Hazle': 'Hazle',
  'Nnael': 'Nnael',
  'Kelra': 'Kelra',
  'Shogun': 'Shogun',
  'Karss': 'Karss',
  'Xyve': 'Xyve',
  'Yawi': 'Yawi',
  'Irrad': 'Irrad',
  'Brusko': 'Brusko',
  'Naomi': 'Naomi',
  'Tazz': 'Tazz',
  'Hijumee': 'Hijumee',
  'Saykots': 'Saykots',
  'Fluffy': 'Fluffy',
  'DreamS': 'DreamS',
  'Kabuki': 'Kabuki',
  'Facehugger': 'Facehugger',
  'LeoMurphy': 'LeoMurphy',
  'Ahmad': 'Ahmad',
  'Maungzy': 'Maungzy',
  'Watt': 'Watt',
  'Rave': 'Rave',
  'Billy': 'Billy',
  'Marsha': 'Marsha',
  'Emperor': 'Emperor',
  'AyamJAGO': 'AyamJAGO',
  'InstincT': 'InstincT',
  'Liam': 'Liam',
  'Wizzking': 'Wizzking',
  'Kido': 'Kido',
  'Rasy': 'Rasy',
  'Renbo': 'Renbo',
  'Rippo': 'Rippo',
  'Matt': 'Matt',
  'Maxx': 'Maxx',
  'Bottle': 'Bottle',
  'Saken': 'Saken',
  'Xorizo': 'Xorizo',
  'Haizz': 'Haizz',
  'SwayLow': 'SwayLow',
  'Janaaqt': 'Janaaqt',
  'Banana': 'Banana',
  'Reyy': 'Reyy',
  'Keyz': 'Keyz',
  'Clawkun': 'Clawkun',
  'Gugun': 'Gugun',
  'Vincentt': 'Vincentt',
  'Owen': 'Owen',
  'Savero': 'Savero',
  'ToYy': 'ToYy',
  'Maykids': 'Maykids',
  'Rinee': 'Rinee',
  'Arfy': 'Arfy',
  'Erlan': 'Erlan',
  'Yazukee': 'Yazukee',
  'Aprho': 'Aprho',
  'Demonkite': 'Demonkite',
  'Kuroky': 'Kuroky',
};

const remainingIgns = igns.filter((ign) => !photoUrls.has(ign.toLowerCase()));
const ignToFile = new Map();

async function fetchLiquipediaBatch(batch) {
  const titleMap = new Map();
  for (const ign of batch) {
    const t = LP_ALIASES[ign] || ign;
    titleMap.set(t.toLowerCase(), ign);
  }
  const titles = batch.map((ign) => LP_ALIASES[ign] || ign).join('|');
  const url = `https://liquipedia.net/mobilelegends/api.php?action=query&titles=${encodeURIComponent(titles)}&prop=revisions&rvprop=content&rvsection=0&redirects=1&format=json`;
  const res = await fetch(url, { headers: { 'User-Agent': UA_LP } });
  if (!res.ok) {
    console.log('LP batch status:', res.status);
    return;
  }
  const json = await res.json();
  const redirects = new Map();
  for (const r of json.query?.redirects || []) {
    redirects.set(r.to.toLowerCase(), r.from.toLowerCase());
  }
  const normalized = new Map();
  for (const n of json.query?.normalized || []) {
    normalized.set(n.to.toLowerCase(), n.from.toLowerCase());
  }

  for (const page of Object.values(json.query?.pages || {})) {
    if (page.missing !== undefined) continue;
    const content = page.revisions?.[0]?.['*'] || '';
    const m = content.match(/\|\s*image\s*=\s*([^\n|}]+)/i);
    if (!m) continue;
    const file = m[1].trim().replace(/^File:/i, '').replace(/<!--.*?-->/g, '').trim();
    if (!file || /placeholder|default|noimage/i.test(file)) continue;

    // Resolve back to original IGN
    let key = page.title.toLowerCase();
    if (redirects.has(key)) key = redirects.get(key);
    if (normalized.has(key)) key = normalized.get(key);
    const ign = titleMap.get(key) || titleMap.get(page.title.toLowerCase()) || batch.find((b) => b.toLowerCase() === page.title.toLowerCase());
    if (ign) {
      ignToFile.set(ign, file);
    }
  }
}

for (let i = 0; i < remainingIgns.length; i += 25) {
  const batch = remainingIgns.slice(i, i + 25);
  await fetchLiquipediaBatch(batch);
  await sleep(1100);
}
console.log(`Found Liquipedia infobox images: ${ignToFile.size}`);

// 4. Resolve Liquipedia file URLs via commons API (with 240px thumb)
const fileEntries = [...ignToFile.entries()];
for (let i = 0; i < fileEntries.length; i += 25) {
  const batch = fileEntries.slice(i, i + 25);
  const titles = batch.map(([, f]) => `File:${f}`).join('|');
  const url = `https://liquipedia.net/commons/api.php?action=query&titles=${encodeURIComponent(titles)}&prop=imageinfo&iiprop=url&iiurlwidth=240&format=json`;
  const res = await fetch(url, { headers: { 'User-Agent': UA_LP } });
  if (!res.ok) {
    console.log('Commons batch status:', res.status);
    continue;
  }
  const json = await res.json();
  const norm = new Map();
  for (const n of json.query?.normalized || []) {
    norm.set(n.to.toLowerCase(), n.from.toLowerCase());
  }
  const fileUrlMap = new Map();
  for (const page of Object.values(json.query?.pages || {})) {
    const info = page.imageinfo?.[0];
    const thumbUrl = info?.thumburl || info?.url;
    if (thumbUrl) {
      fileUrlMap.set(page.title.toLowerCase(), thumbUrl);
      if (norm.has(page.title.toLowerCase())) {
        fileUrlMap.set(norm.get(page.title.toLowerCase()), thumbUrl);
      }
    }
  }
  for (const [ign, f] of batch) {
    const key1 = `file:${f}`.toLowerCase();
    const key2 = `file:${f.replace(/_/g, ' ')}`.toLowerCase();
    const resolved = fileUrlMap.get(key1) || fileUrlMap.get(key2);
    if (resolved) {
      photoUrls.set(ign.toLowerCase(), { url: resolved, source: 'liquipedia' });
    }
  }
  await sleep(900);
}
console.log(`Total resolved player photo URLs: ${photoUrls.size} / ${igns.length}`);

// 5. Download all resolved photos in parallel pools of 6
const downloaded = {};
const queue = [...photoUrls.entries()];
let okCount = 0;
let failCount = 0;

async function worker() {
  while (queue.length > 0) {
    const [ignLower, { url, source }] = queue.shift();
    const slug = slugify(ignLower);
    const extMatch = url.match(/\.(png|webp|jpg|jpeg)(?:[?#]|$)/i);
    const ext = extMatch ? extMatch[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
    const filename = `${slug}.${ext}`;
    const dest = path.join(PLAYERS_DIR, filename);

    if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) {
      downloaded[ignLower] = `/players/${filename}`;
      okCount++;
      continue;
    }

    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': source === 'liquipedia' ? UA_LP : UA_WEB },
      });
      if (!r.ok) {
        failCount++;
        continue;
      }
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 800) {
        failCount++;
        continue;
      }
      fs.writeFileSync(dest, buf);
      downloaded[ignLower] = `/players/${filename}`;
      okCount++;
    } catch {
      failCount++;
    }
  }
}

await Promise.all(Array.from({ length: 6 }, () => worker()));
console.log(`Downloaded player photos: ${okCount} OK, ${failCount} failed`);

// 6. Generate src/data/mediaAssets.ts
const logoFiles = fs.readdirSync(LOGOS_DIR);
const orgLogos = {};
let mplLogo = '/logos/MPL.webp';
for (const f of logoFiles) {
  const id = f.replace(/\.(png|webp|jpg|svg)$/i, '');
  if (id === 'MPL') {
    mplLogo = `/logos/${f}`;
  } else {
    orgLogos[id] = `/logos/${f}`;
  }
}

const sortedPhotos = Object.fromEntries(
  Object.entries(downloaded).sort(([a], [b]) => a.localeCompare(b)),
);

const tsOut = `// Auto-generated real MPL ID club logos & pro player portraits
import type { OrgId } from '../types';

export const MPL_OFFICIAL_LOGO = '${mplLogo}';

export const ORG_LOGOS: Record<OrgId, string> = ${JSON.stringify(orgLogos, null, 2)} as Record<OrgId, string>;

export const PLAYER_PHOTOS: Record<string, string> = ${JSON.stringify(sortedPhotos, null, 2)};

export function getOrgLogo(orgId: OrgId): string | undefined {
  return ORG_LOGOS[orgId];
}

export function getPlayerPhoto(ign: string): string | undefined {
  const key = ign.trim().toLowerCase();
  return PLAYER_PHOTOS[key];
}
`;

fs.writeFileSync(path.join(ROOT, 'src', 'data', 'mediaAssets.ts'), tsOut);
console.log('Wrote src/data/mediaAssets.ts with', Object.keys(orgLogos).length, 'org logos and', Object.keys(sortedPhotos).length, 'player photos.');

// Looks up a piano by name and turns what it finds into a size the 3D view can build.
import { matchCatalog } from './catalog.js';

const FINISHES = ['ebony', 'walnut', 'ivory', 'mahogany', 'oak'];

export function cleanLook(x) {
  if (!x || typeof x !== 'object') return null;
  if (x.kind !== 'grand' && x.kind !== 'upright') return null;
  const look = {
    label: typeof x.label === 'string' && x.label.trim() ? x.label.trim().slice(0, 80) : 'Piano',
    kind: x.kind,
    finish: FINISHES.includes(x.finish) ? x.finish : 'ebony',
    source: typeof x.source === 'string' ? x.source.slice(0, 40) : '',
    url: typeof x.url === 'string' && x.url.startsWith('https://') ? x.url.slice(0, 240) : '',
  };
  const n = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
  if (x.kind === 'grand') {
    if (!n(x.length, 1.3, 3.1) || !n(x.width, 1.35, 1.7)) return null;
    look.length = x.length;
    look.width = x.width;
  } else {
    if (!n(x.height, 0.85, 1.55) || !n(x.depth, 0.4, 0.8)) return null;
    look.height = x.height;
    look.depth = x.depth;
  }
  return look;
}

function metresFrom(text) {
  const found = [];
  const cm = [...text.matchAll(/(\d+(?:\.\d+)?)\s*cm\b/gi)];
  for (const m of cm) found.push(Number(m[1]) / 100);
  const metres = [...text.matchAll(/(\d+(?:\.\d+)?)\s*m(?:etres|eters)?\b/gi)];
  for (const m of metres) found.push(Number(m[1]));
  const feet = [...text.matchAll(/(\d+)\s*(?:ft|feet|')\s*(\d+(?:\.\d+)?)?\s*(?:in|inches|")?/gi)];
  for (const m of feet) found.push((Number(m[1]) * 12 + Number(m[2] || 0)) * 0.0254);
  return found.filter((v) => v > 0.8 && v < 3.2);
}

export function finishFrom(text) {
  const t = text.toLowerCase();
  if (/\b(white|ivory|polished white)\b/.test(t)) return 'ivory';
  if (/\b(mahogany)\b/.test(t)) return 'mahogany';
  if (/\b(walnut|rosewood)\b/.test(t)) return 'walnut';
  if (/\b(oak|satin oak)\b/.test(t)) return 'oak';
  return 'ebony';
}

export function lookFromText(label, text, url = '') {
  const blob = `${label} ${text}`;
  const sizes = metresFrom(blob);
  // Model names such as D-274 carry the length in centimetres.
  const named = label.match(/\b(\d{3})\b/);
  if (named) {
    const cm = Number(named[1]);
    if (cm >= 140 && cm <= 305) sizes.unshift(cm / 100);
  }
  const upright = /\b(upright|vertical|spinet|console|studio piano)\b/i.test(blob);
  const grand = /\b(grand|flügel|flugel)\b/i.test(blob);
  const finish = finishFrom(blob);
  if (upright && !grand) {
    const height = sizes.find((v) => v >= 0.9 && v <= 1.5);
    if (!height) return null;
    return cleanLook({ label, kind: 'upright', height, depth: height < 1.05 ? 0.48 : 0.62, finish, source: 'Wikipedia', url });
  }
  if (grand || sizes.some((v) => v >= 1.45)) {
    const length = sizes.find((v) => v >= 1.45 && v <= 3.05);
    if (!length) return null;
    const width = Math.min(1.62, Math.max(1.42, 1.38 + length * 0.06));
    return cleanLook({ label, kind: 'grand', length, width, finish, source: 'Wikipedia', url });
  }
  return null;
}

async function wiki(params) {
  const url = 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ ...params, format: 'json', origin: '*' });
  const response = await fetch(url);
  if (!response.ok) throw new Error('Search failed');
  return response.json();
}

export async function searchPianos(query) {
  const q = query.trim();
  if (q.length < 2) return [];
  const found = matchCatalog(q);
  const data = await wiki({ action: 'query', list: 'search', srsearch: `${q} piano`, srlimit: '5' });
  const hits = data?.query?.search ?? [];
  for (const hit of hits) {
    const page = await wiki({ action: 'query', prop: 'extracts', explaintext: '1', exintro: '1', titles: hit.title });
    const extract = Object.values(page?.query?.pages ?? {})[0]?.extract ?? hit.snippet ?? '';
    const url = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(hit.title.replace(/ /g, '_'));
    const look = lookFromText(hit.title, extract, url);
    if (look && !found.some((item) => item.label === look.label)) found.push(look);
  }
  return found.slice(0, 6);
}

export const googleSearchUrl = (query) =>
  'https://www.google.com/search?q=' + encodeURIComponent(`${query.trim()} piano`);

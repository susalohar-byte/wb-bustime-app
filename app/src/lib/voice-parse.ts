// Turns a spoken (or typed) sentence into a journey: "মেদিনীপুর থেকে পুরুলিয়া যাব", "বাঁকুড়া টু খাতড়া",
// "Medinipur to Purulia". Pure functions, no React: the voice screen and the tests both use them.

export interface VoicePlace {
  id: string;
  name: string;
  name_bn?: string | null;
  is_popular?: boolean;
}
export interface VoiceResult {
  fromId: string | null;
  toId: string | null;
}

/**
 * Folds the spellings a recogniser (or a person) mixes up: ি/ী, ু/ূ, ন/ণ, স/শ/ষ, র/ড়, জ/য, the chandrabindu.
 * Latin text is lower-cased. Everything that is not a letter becomes a space.
 */
export function fold(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/\u09dc/g, 'ড\u09bc')
    .replace(/\u09dd/g, 'ঢ\u09bc')
    .replace(/\u09df/g, 'য\u09bc')
    .replace(/[ড়ঢ]\u09bc/g, 'র')
    .replace(/য\u09bc/g, 'Y')
    .replace(/য/g, 'জ')
    .replace(/Y/g, 'য়')
    .replace(/ী/g, 'ি')
    .replace(/ূ/g, 'ু')
    .replace(/ণ/g, 'ন')
    .replace(/[শষ]/g, 'স')
    .replace(/ঙ/g, 'ং')
    .replace(/ৎ/g, 'ত')
    .replace(/[\u0981\u0983\u200c\u200d]/g, '')
    .replace(/[^a-z\u0980-\u09ff\u09bc]+/g, ' ')
    .trim();
}

// words that are never a place, so they are not matched loosely against place names
const FILLER = new Set(
  ['থেকে', 'হতে', 'টু', 'তু', 'যাব', 'যাবো', 'যাবে', 'যাচ্ছি', 'যেতে', 'চাই', 'আসব', 'আসবো', 'বাস', 'বাসের', 'গাড়ি', 'আমি', 'আমরা', 'কখন', 'কটায়', 'আছে', 'কি', 'কোন', 'দিকে', 'পর্যন্ত', 'সময়', 'টাইম', 'রুট', 'ফ্রম', 'এর', 'এবং', 'আর', 'একটা', 'দেখাও', 'বলো', 'from', 'to', 'bus', 'the', 'going', 'want', 'and'].map(fold),
);
const FROM_AFTER = new Set(['থেকে', 'হতে', 'থেকেই', 'থেইকা'].map(fold));
const FROM_BEFORE = new Set(['ফ্রম', 'from'].map(fold));
// endings people add to a place name: মেদিনীপুরে, পুরুলিয়ায়, বাঁকুড়ার, খাতড়াতে
const ENDINGS = ['থেকে', 'তে', 'ের', 'ে', 'য়', 'র', 'কে'].map(fold);

function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

export interface VoiceIndex {
  exact: Map<string, VoicePlace[]>;
  keys: string[];
}

/** Every way a place can be said: its Bengali name, its English name, each without a "(district)" tail. */
export function buildVoiceIndex(places: VoicePlace[], bnFallback: Record<string, string> = {}): VoiceIndex {
  const exact = new Map<string, VoicePlace[]>();
  const put = (raw: string | null | undefined, p: VoicePlace) => {
    if (!raw) return;
    for (const form of [raw, raw.replace(/\(.*?\)/g, ' ')]) {
      const k = fold(form);
      if (k.length < 2) continue;
      const list = exact.get(k);
      if (!list) exact.set(k, [p]);
      else if (!list.includes(p)) list.push(p);
    }
  };
  for (const p of places) {
    put(p.name, p);
    put(p.name_bn, p);
    put(bnFallback[p.name], p);
  }
  return { exact, keys: [...exact.keys()] };
}

const pick = (list: VoicePlace[]) => list.find((p) => p.is_popular) ?? list[0];

function lookup(index: VoiceIndex, phrase: string, loose: boolean): VoicePlace | null {
  const hit = index.exact.get(phrase);
  if (hit) return pick(hit);
  for (const e of ENDINGS) {
    // only an ending glued to the name: a separate word ("… থেকে") is read by parseJourney itself
    if (phrase.length > e.length + 2 && phrase.endsWith(e) && phrase[phrase.length - e.length - 1] !== ' ') {
      const cut = index.exact.get(phrase.slice(0, -e.length).trim());
      if (cut) return pick(cut);
    }
  }
  if (!loose || phrase.length < 4) return null;
  // a near miss: one letter off for short names, two for long ones; only when one name is clearly the closest
  const max = phrase.length >= 8 ? 2 : 1;
  let best: string | null = null;
  let bestD = max + 1;
  let tie = false;
  for (const k of index.keys) {
    if (k[0] !== phrase[0] && k[1] !== phrase[1]) continue;
    const d = distance(phrase, k, max);
    if (d < bestD) {
      best = k;
      bestD = d;
      tie = false;
    } else if (d === bestD && best && index.exact.get(k) !== index.exact.get(best)) tie = true;
  }
  return best && !tie ? pick(index.exact.get(best)!) : null;
}

export function parseJourney(text: string, index: VoiceIndex): VoiceResult {
  const tokens = fold(text).split(' ').filter(Boolean);
  const found: { place: VoicePlace; start: number; end: number }[] = [];
  for (let i = 0; i < tokens.length; ) {
    let hit: VoicePlace | null = null;
    let len = 0;
    for (let n = Math.min(4, tokens.length - i); n >= 1 && !hit; n--) {
      const part = tokens.slice(i, i + n);
      // a filler word alone is never a place; inside a longer name it may be ("... বাস স্ট্যান্ড")
      if (n === 1 && FILLER.has(part[0])) break;
      hit = lookup(index, part.join(' '), !part.some((w) => FILLER.has(w)));
      len = n;
    }
    if (hit && !found.some((f) => f.place.id === hit.id)) {
      found.push({ place: hit, start: i, end: i + len });
      i += len;
    } else i++;
  }
  if (found.length === 0) return { fromId: null, toId: null };
  const isFrom = (f: (typeof found)[number]) => FROM_AFTER.has(tokens[f.end] ?? '') || FROM_BEFORE.has(tokens[f.start - 1] ?? '');
  const marked = found.find(isFrom);
  if (found.length === 1) return marked ? { fromId: marked.place.id, toId: null } : { fromId: null, toId: found[0].place.id };
  const from = marked ?? found[0];
  const to = found.find((f) => f !== from)!;
  return { fromId: from.place.id, toId: to.place.id };
}

// Station-to-zone mapping for stations commonly found in TfL Oyster CSV exports
// Covers London Underground, National Rail, London Overground, DLR, Elizabeth line

export interface StationInfo {
  name: string;
  zone: number;
  altZone?: number | null; // stations on zone boundaries
  modes: ('underground' | 'national_rail' | 'overground' | 'dlr' | 'elizabeth' | 'tram')[];
  naptanId?: string; // TfL NaPTAN identifier for API fare lookups
  outsideZone?: boolean; // station is outside standard fare zones 1-9
  contactlessOnly?: boolean; // station only accepts contactless payment (no Oyster)
}

import STATIONS_JSON from './stationData.json';
import outsideZoneFaresData from './outsideZoneFares.json';

export const STATIONS = { ...(STATIONS_JSON as Record<string, StationInfo>) };

// Dynamically seed outside-zone National Rail stations not present in the TfL stop points seed
for (const group of outsideZoneFaresData) {
  for (let i = 0; i < group.stationKeys.length; i++) {
    const key = group.stationKeys[i];
    if (!STATIONS[key]) {
      const name = key
        .split(' ')
        .map(w => {
          if (w.startsWith('(') && w.length > 1) {
            return '(' + w.charAt(1).toUpperCase() + w.slice(2);
          }
          return w.charAt(0).toUpperCase() + w.slice(1);
        })
        .join(' ');
      STATIONS[key] = {
        name,
        zone: 0,
        altZone: null,
        modes: ['national_rail'],
        naptanId: group.naptanIds[i],
        outsideZone: true,
        contactlessOnly: group.contactlessOnly
      };
    } else {
      STATIONS[key].outsideZone = true;
      if (group.contactlessOnly) {
        STATIONS[key].contactlessOnly = true;
      }
    }
  }
}


/**
 * Helper to normalize station names and queries for search by removing
 * apostrophes, replacing special punctuation with spaces, and collapsing whitespace.
 */
export function normalizeForSearch(str: string): string {
  return str
    .toLowerCase()
    .replace(/['’]/g, '') // remove apostrophes (king's -> kings)
    .replace(/[^a-z0-9]/g, ' ') // replace non-alphanumeric with spaces
    .replace(/\s+/g, ' ') // collapse multiple spaces
    .trim();
}

export function getLevenshteinDistance(a: string, b: string): number {
  const tmp: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    tmp[i] = [i];
  }
  for (let j = 0; j <= b.length; j++) {
    tmp[0][j] = j;
  }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      tmp[i][j] = Math.min(
        tmp[i - 1][j] + 1, // deletion
        tmp[i][j - 1] + 1, // insertion
        tmp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1) // substitution
      );
    }
  }
  return tmp[a.length][b.length];
}

export function getSimilarity(a: string, b: string): number {
  const dist = getLevenshteinDistance(a, b);
  const maxLen = Math.max(a.length, b.length);
  return maxLen === 0 ? 1 : 1 - dist / maxLen;
}

export const STATION_NICKNAMES: Record<string, string[]> = {
  "king's cross st. pancras": ["kx", "kxs", "kings x", "stpancras"],
  "london st pancras international ll": ["stpancras"],
  "london st pancras international": ["stpancras"],
  "victoria": ["vicky"],
  "london victoria": ["vicky"],
  "charing cross": ["cx", "charing x"],
  "london charing cross": ["cx", "charing x"],
  "liverpool street elizabeth line station": ["lpl"],
  "liverpool street underground station": ["lpl"],
  "london liverpool street": ["lpl"],
  "london fenchurch street": ["fstr"],
  "gatwick airport": ["lgw"],
  "heathrow terminals 2 & 3 rail station": ["lhr", "heathrow 2 3", "heathrow t23"],
  "heathrow terminals 2 & 3 underground station": ["lhr", "heathrow 2 3", "heathrow t23"],
  "heathrow terminal 4 elizabeth line station": ["heathrow t4"],
  "heathrow terminal 4 underground station": ["heathrow t4"],
  "heathrow terminal 5 rail station": ["heathrow t5"],
  "heathrow terminal 5 underground station": ["heathrow t5"],
  "tottenham court road underground station": ["tcr"],
  "tottenham court road elizabeth line station": ["tcr"],
  "elephant & castle rail station": ["e&c"],
  "elephant & castle underground station": ["e&c"],
  "highbury & islington rail station": ["h&i"],
  "highbury & islington underground station": ["h&i"],
  "clapham junction": ["clj"],
  "high street kensington": ["hsk"],
  "london bridge rail station": ["lbg"],
  "london bridge underground station": ["lbg"],
  "finsbury park rail station": ["fpk"],
  "finsbury park underground station": ["fpk"]
};

export const NICKNAME_TO_KEYS: Record<string, string[]> = {};
for (const [key, aliases] of Object.entries(STATION_NICKNAMES)) {
  for (const alias of aliases) {
    const normAlias = normalizeForSearch(alias);
    if (!NICKNAME_TO_KEYS[normAlias]) {
      NICKNAME_TO_KEYS[normAlias] = [];
    }
    if (!NICKNAME_TO_KEYS[normAlias].includes(key)) {
      NICKNAME_TO_KEYS[normAlias].push(key);
    }
  }
}

export function normalizeStationName(raw: string): string {
  return raw
    .replace(/\s*\[.*?\]\s*/g, '') // remove [National Rail], [London Underground], etc.
    .replace(/\s*\(platforms?\s*[\d\-]+\)\s*/gi, '') // remove (platforms 12-19)
    .replace(/\s*\(District,\s*Piccadilly lines?\)\s*/gi, '') // Hammersmith qualifier
    .replace(/\s*\(Circle,\s*H&C lines?\)\s*/gi, '') // Hammersmith H&C qualifier
    // Heathrow terminal normalisations (e.g., T 2 & 3 or T4 to canonical names)
    .replace(/\b(t|terminal|terminals)\s*(\d)\s*(?:&|and)\s*(\d)\b/gi, 'terminals $2 & $3')
    .replace(/\b(t|terminal)\s*(\d)\b/gi, 'terminal $2')
    .trim()
    .toLowerCase();
}

function cleanPunctuation(str: string): string {
  return str.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
}

function getWords(str: string): string[] {
  return str
    .toLowerCase()
    .replace(/['’\.]/g, '') // remove apostrophes/dots
    .replace(/[^a-z0-9]/g, ' ') // non-alphanumeric to spaces
    .trim()
    .split(/\s+/);
}

function isContiguousSubarray(sub: string[], main: string[]): boolean {
  if (sub.length === 0) return false;
  if (sub.length > main.length) return false;
  for (let i = 0; i <= main.length - sub.length; i++) {
    let match = true;
    for (let j = 0; j < sub.length; j++) {
      if (main[i + j] !== sub[j]) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

// Get full station info object
export function getStationInfo(rawName: string, preferredModeOverride?: string | null): StationInfo | null {
  const normalized = normalizeStationName(rawName);

  // Detect mode qualifier in rawName
  const lowerRaw = rawName.toLowerCase();
  let preferredMode: string | null = null;
  if (lowerRaw.includes('[london underground]') || lowerRaw.includes('underground station') || lowerRaw.includes('tube')) {
    preferredMode = 'underground';
  } else if (lowerRaw.includes('[national rail]') || lowerRaw.includes('rail station')) {
    preferredMode = 'national_rail';
  } else if (lowerRaw.includes('[dlr]') || lowerRaw.includes('dlr station')) {
    preferredMode = 'dlr';
  } else if (lowerRaw.includes('[elizabeth line]') || lowerRaw.includes('elizabeth line station') || lowerRaw.includes('crossrail')) {
    preferredMode = 'elizabeth';
  } else if (lowerRaw.includes('[london overground]') || lowerRaw.includes('overground station')) {
    preferredMode = 'overground';
  } else if (preferredModeOverride) {
    preferredMode = preferredModeOverride;
  }

  // Helper to check compatibility
  const isCompatible = (info: StationInfo) => !preferredMode || info.modes.includes(preferredMode as any);

  // Nickname resolution
  const normSearch = normalizeForSearch(rawName);
  if (NICKNAME_TO_KEYS[normSearch]) {
    for (const key of NICKNAME_TO_KEYS[normSearch]) {
      if (STATIONS[key] && isCompatible(STATIONS[key])) {
        return STATIONS[key];
      }
    }
  }

  // Direct lookup
  if (STATIONS[normalized] && isCompatible(STATIONS[normalized])) {
    return STATIONS[normalized];
  }

  // try fallbacks if direct normalisation fails
  let key = normalized.replace(/\[.*?\]/g, '').trim();
  if (STATIONS[key] && isCompatible(STATIONS[key])) return STATIONS[key];

  key = key.replace(/\(.*?\)/g, '').trim();
  if (STATIONS[key] && isCompatible(STATIONS[key])) return STATIONS[key];

  // Try cleaned punctuation lookup (e.g. matching "queenstown road battersea" to "queenstown road (battersea)")
  const cleanNormalized = cleanPunctuation(normalized);
  for (const [k, info] of Object.entries(STATIONS)) {
    if (cleanPunctuation(k) === cleanNormalized && isCompatible(info)) {
      return info;
    }
  }

  // Word-token based contiguous sub-array matching
  const queryWords = getWords(normalized);
  const matches: { key: string; info: StationInfo }[] = [];

  for (const [k, info] of Object.entries(STATIONS)) {
    const keyWords = getWords(k);
    if (isContiguousSubarray(queryWords, keyWords) || isContiguousSubarray(keyWords, queryWords)) {
      if (isCompatible(info)) {
        matches.push({ key: k, info });
      }
    }
  }

  if (matches.length > 0) {
    const queryWordCount = queryWords.length;
    matches.sort((a, b) => {
      const aWordCount = getWords(a.key).length;
      const bWordCount = getWords(b.key).length;
      const aDiff = Math.abs(aWordCount - queryWordCount);
      const bDiff = Math.abs(bWordCount - queryWordCount);

      if (aDiff !== bDiff) {
        return aDiff - bDiff;
      }
      return a.key.localeCompare(b.key);
    });

    return matches[0].info;
  }

  return null;
}


// Look up a station's zone from its name as it appears in the CSV
export function getStationZone(rawName: string): number | null {
  const info = getStationInfo(rawName);
  return info ? info.zone : null;
}

// Get the best zone for fare calculation (use alt zone if cheaper for passenger)
export function getStationBestZone(rawName: string, otherZone: number): number | null {
  const station = getStationInfo(rawName);
  if (!station) return null;

  // If station has an alt zone, pick the one closer to the other station's zone (cheaper fare)
  if (station.altZone !== undefined && station.altZone !== null) {
    const distPrimary = Math.abs(station.zone - otherZone);
    const distAlt = Math.abs(station.altZone - otherZone);
    return distAlt < distPrimary ? station.altZone : station.zone;
  }

  return station.zone;
}

// Get transport mode from CSV Journey/Action string
export type TransportMode = 'underground' | 'national_rail' | 'overground' | 'bus' | 'tram' | 'dlr' | 'elizabeth' | 'nr_tube' | 'unknown';

export function detectTransportMode(journeyAction: string): TransportMode {
  const lower = journeyAction.toLowerCase();

  if (lower.includes('bus journey')) return 'bus';
  if (lower.includes('tram')) return 'tram';

  if (lower.includes('[elizabeth line]')) return 'elizabeth';
  if (lower.includes('[london overground]')) return 'overground';
  if (lower.includes('[dlr]')) return 'dlr';

  const hasNR = lower.includes('[national rail]');
  const hasLU = lower.includes('[london underground]') || (!hasNR && lower.includes(' to '));

  if (hasNR && hasLU && lower.includes(' to ')) return 'nr_tube';
  if (hasNR && lower.includes(' to ')) return 'national_rail';
  if (hasLU && lower.includes(' to ')) return 'underground';

  return 'unknown';
}


export interface StationSearchResult {
  key: string;
  info: StationInfo;
  matchScore: number;
}

const MODE_LABELS: Record<string, string> = {
  underground: 'Tube',
  national_rail: 'National Rail',
  overground: 'London Overground',
  dlr: 'DLR',
  elizabeth: 'Elizabeth line',
  tram: 'Tram',
};

/**
 * Get human-readable mode labels for a station
 */
export function getModeBadges(modes: StationInfo['modes']): string[] {
  return modes.map(m => MODE_LABELS[m] || m);
}

/**
 * Format a zone display string (e.g., "Zone 2/3" for altZone stations)
 */
export function formatZoneDisplay(info: StationInfo): string {
  if (info.outsideZone || info.zone === 0) {
    return 'Outside Zone';
  }
  if (info.altZone !== undefined && info.altZone !== null) {
    return `Zone ${info.zone}/${info.altZone}`;
  }
  return `Zone ${info.zone}`;
}

/**
 * Zone color palette — consistent across all dashboard views.
 * Maps zone numbers to HSL-tuned colors inspired by TfL zone map aesthetics.
 */
const ZONE_COLORS: Record<number, string> = {
  1: '#0ea5e9', // Sky Blue
  2: '#3b82f6', // Blue
  3: '#10b981', // Green
  4: '#f59e0b', // Amber
  5: '#f97316', // Orange
  6: '#8b5cf6', // Purple
  7: '#ec4899', // Pink
  8: '#ec4899', // Pink
  9: '#ec4899', // Pink
};

/**
 * Get the display color for a zone number or zone range string.
 * Accepts a single zone number (1-9), a zone range string like "Z1-3",
 * or undefined / unknown values (returns fallback).
 */
export function getZoneColor(zone: number | string | undefined): string {
  if (zone === undefined || zone === null) return 'var(--color-oyster-blue)';

  // If it's a number, direct lookup
  if (typeof zone === 'number') {
    return ZONE_COLORS[zone] || 'var(--color-oyster-blue)';
  }

  // If it's a string like "Z1-3", extract the max zone
  const match = zone.match(/(\d+)/g);
  if (match && match.length > 0) {
    const maxZone = Math.max(...match.map(Number));
    return ZONE_COLORS[maxZone] || 'var(--color-oyster-blue)';
  }

  return 'var(--color-oyster-blue)';
}

/**
 * Search stations by name with fuzzy matching.
 * Returns up to `limit` results sorted by relevance.
 */
export function searchStations(query: string, limit: number = 10): StationSearchResult[] {
  if (!query || query.length < 1) return [];

  const q = query.toLowerCase().trim();
  const qNorm = normalizeForSearch(query);
  const hasNorm = qNorm.length > 0;
  const results: StationSearchResult[] = [];
  const keyToResultIndex: Record<string, number> = {};

  const addOrUpdateResult = (key: string, info: StationInfo, score: number) => {
    if (keyToResultIndex[key] !== undefined) {
      const idx = keyToResultIndex[key];
      if (score > results[idx].matchScore) {
        results[idx].matchScore = score;
      }
    } else {
      results.push({ key, info, matchScore: score });
      keyToResultIndex[key] = results.length - 1;
    }
  };

  // 1. Check exact nickname matches first
  if (hasNorm && NICKNAME_TO_KEYS[qNorm]) {
    for (const key of NICKNAME_TO_KEYS[qNorm]) {
      if (STATIONS[key]) {
        addOrUpdateResult(key, STATIONS[key], 98);
      }
    }
  }

  // 2. Check prefix/inclusion matches against nicknames
  if (hasNorm) {
    for (const [key, aliases] of Object.entries(STATION_NICKNAMES)) {
      if (!STATIONS[key]) continue;
      for (const alias of aliases) {
        const normAlias = normalizeForSearch(alias);
        if (normAlias === qNorm) continue; // exact match already handled

        if (normAlias.startsWith(qNorm)) {
          const score = 85 + (qNorm.length / normAlias.length) * 10;
          addOrUpdateResult(key, STATIONS[key], score);
        } else if (normAlias.includes(qNorm)) {
          const score = 70 + (qNorm.length / normAlias.length) * 10;
          addOrUpdateResult(key, STATIONS[key], score);
        }
      }
    }
  }

  // 3. Check exact, prefix, word-starts-with, and inclusion matches against names and keys
  for (const [key, info] of Object.entries(STATIONS)) {
    const name = info.name.toLowerCase();
    const nameNorm = normalizeForSearch(info.name);
    const keyNorm = normalizeForSearch(key);
    let score = 0;

    // Direct exact matches (non-normalized and normalized)
    if (name === q) {
      score = 100;
    } else if (hasNorm && nameNorm === qNorm) {
      score = 95;
    }
    // Starts-with matches
    else if (name.startsWith(q)) {
      score = 85 + (q.length / name.length) * 10;
    } else if (hasNorm && nameNorm.startsWith(qNorm)) {
      score = 80 + (qNorm.length / nameNorm.length) * 10;
    } else if (key.startsWith(q)) {
      score = 75 + (q.length / key.length) * 10;
    } else if (hasNorm && keyNorm.startsWith(qNorm)) {
      score = 70 + (qNorm.length / keyNorm.length) * 10;
    }
    // Word-starts-with matches (using normalized strings)
    else if (hasNorm && nameNorm.split(' ').some(word => word.startsWith(qNorm))) {
      score = 55 + (qNorm.length / nameNorm.length) * 10;
    } else if (name.split(/[\s\-&']+/).some(word => word.startsWith(q))) {
      score = 50 + (q.length / name.length) * 10;
    }
    // Includes matches
    else if (name.includes(q)) {
      score = 35 + (q.length / name.length) * 5;
    } else if (hasNorm && nameNorm.includes(qNorm)) {
      score = 30 + (qNorm.length / nameNorm.length) * 5;
    } else if (key.includes(q)) {
      score = 25 + (q.length / key.length) * 5;
    } else if (hasNorm && keyNorm.includes(qNorm)) {
      score = 20 + (qNorm.length / keyNorm.length) * 5;
    }

    if (score > 0) {
      addOrUpdateResult(key, info, score);
    }
  }

  // 4. Fuzzy spelling/typo correction (Levenshtein distance matching)
  if (qNorm.length >= 3) {
    for (const [key, info] of Object.entries(STATIONS)) {
      const nameNorm = normalizeForSearch(info.name);
      const keyNorm = normalizeForSearch(key);

      // Check full string similarity
      const nameSim = getSimilarity(qNorm, nameNorm);
      if (nameSim >= 0.75) {
        addOrUpdateResult(key, info, 30 + nameSim * 35);
      }

      const keySim = getSimilarity(qNorm, keyNorm);
      if (keySim >= 0.75) {
        addOrUpdateResult(key, info, 30 + keySim * 35);
      }

      // Check station nicknames fuzzy similarity
      if (STATION_NICKNAMES[key]) {
        for (const alias of STATION_NICKNAMES[key]) {
          const aliasNorm = normalizeForSearch(alias);
          const aliasSim = getSimilarity(qNorm, aliasNorm);
          if (aliasSim >= 0.75) {
            addOrUpdateResult(key, info, 30 + aliasSim * 35);
          }
        }
      }

      // Check word-by-word token fuzzy similarity (e.g. typos in long names)
      const queryWords = qNorm.split(' ').filter(w => w.length > 0);
      const stationWords = nameNorm.split(' ').filter(w => w.length > 0);

      if (queryWords.length > 0) {
        let allWordsMatched = true;
        let totalWordSimilarity = 0;

        for (const qw of queryWords) {
          let bestWordSimilarity = 0;
          for (const sw of stationWords) {
            if (qw.length === 1) {
              if (sw === qw) {
                bestWordSimilarity = 1.0;
                break;
              }
            } else {
              const sim = getSimilarity(qw, sw);
              if (sim > bestWordSimilarity) {
                bestWordSimilarity = sim;
              }
            }
          }

          if (bestWordSimilarity < 0.75) {
            allWordsMatched = false;
            break;
          }
          totalWordSimilarity += bestWordSimilarity;
        }

        if (allWordsMatched) {
          const avgWordSimilarity = totalWordSimilarity / queryWords.length;
          const score = 25 + avgWordSimilarity * 35; // Range: 51.25 to 60
          addOrUpdateResult(key, info, score);
        }
      }
    }
  }

  results.sort((a, b) => b.matchScore !== a.matchScore ? b.matchScore - a.matchScore : a.info.name.localeCompare(b.info.name));
  return results.slice(0, limit);
}

export function getStationByNaptan(naptanId: string): { key: string; info: StationInfo } | null {
  for (const [key, info] of Object.entries(STATIONS)) {
    if (info.naptanId === naptanId) return { key, info };
  }
  return null;
}

/**
 * Whether a rail journey touches a station where Oyster products, including
 * Travelcards, cannot be used. Accepts either station names or NaPTAN IDs so
 * imported history and planner journeys can share the same eligibility check.
 */
export function journeyUsesContactlessOnlyStation(journey: {
  isBus?: boolean;
  mode?: string | null;
  origin?: string | null;
  destination?: string | null;
  originStationName?: string | null;
  destinationStationName?: string | null;
  originNaptan?: string | null;
  destinationNaptan?: string | null;
}): boolean {
  if (journey.isBus || journey.mode === 'bus' || journey.mode === 'tram') return false;

  const identifiers = [
    journey.originNaptan,
    journey.destinationNaptan,
    journey.originStationName,
    journey.destinationStationName,
    journey.origin,
    journey.destination,
  ];

  return identifiers.some((identifier) => {
    if (!identifier) return false;
    return getStationByNaptan(identifier)?.info.contactlessOnly === true
      || getStationInfo(identifier)?.contactlessOnly === true;
  });
}

/**
 * Get all stations as a sorted list (for full autocomplete dropdown)
 */
export function getAllStationsForSearch(): StationSearchResult[] {
  return Object.entries(STATIONS)
    .map(([key, info]) => ({ key, info, matchScore: 0 }))
    .sort((a, b) => a.info.name.localeCompare(b.info.name));
}

import { STATIONS, type StationInfo } from '../data/stationService';

export interface FareStation {
  key: string;
  info: StationInfo;
}

export interface FareStations {
  from: FareStation;
  to: FareStation;
}

export type FareCorrectionReason = 'cheaper' | 'fare_available';

interface Quote {
  prices: Record<string, number>;
  contactlessOnly?: boolean;
}

type Leg = Quote | 'no_route' | null;

function stationComplex(station: FareStation): string {
  // These names refer to separate stations or distinct fare destinations.
  if (/^bethnal green |^stratford international /.test(station.key)) return station.key;

  const { info } = station;
  let name = info.name.toLowerCase()
    .replace(/ (?:underground|elizabeth line|dlr|overground|rail|tram) station$/, '')
    .replace(/ \(london\)$/, '');
  if (info.zone === 1 && info.modes.includes('national_rail')) name = name.replace(/^london /, '');
  return name;
}

const complexes = new Map<string, FareStation[]>();
for (const [key, info] of Object.entries(STATIONS)) {
  if (!info.naptanId) continue;
  const station = { key, info };
  const name = stationComplex(station);
  const entries = complexes.get(name) ?? [];
  entries.push(station);
  complexes.set(name, entries);
}

export function sameFareStation(from: FareStation, to: FareStation): boolean {
  return Boolean(from.info.naptanId && from.info.naptanId === to.info.naptanId) || (
    from.info.zone === to.info.zone && stationComplex(from) === stationComplex(to)
  );
}

function equivalents(station: FareStation): FareStation[] {
  const seen = new Set([station.info.naptanId]);
  return (complexes.get(stationComplex(station)) ?? []).filter(candidate => {
    const { info } = candidate;
    if (seen.has(info.naptanId) || !sameFareStation(station, candidate)
      || info.altZone !== station.info.altZone
      || Boolean(info.contactlessOnly) !== Boolean(station.info.contactlessOnly)
      || Boolean(info.outsideZone) !== Boolean(station.info.outsideZone)) return false;
    seen.add(info.naptanId);
    return true;
  });
}

function compareLeg(candidate: Leg, original: Leg): number | null {
  if (!candidate || !original || candidate === 'no_route') return null;
  if (original === 'no_route') return candidate.contactlessOnly ? null : -1;
  if (candidate.contactlessOnly && !original.contactlessOnly) return null;
  const periods = Object.keys(original.prices);
  if (periods.length !== Object.keys(candidate.prices).length) return null;

  let cheaper = false;
  for (const period of periods) {
    const price = candidate.prices[period];
    if (!Number.isFinite(price) || price > original.prices[period]) return null;
    cheaper ||= price < original.prices[period];
  }
  return cheaper ? -1 : 0;
}

export async function resolveFareStations<T>(
  original: FareStations,
  lookup: (stations: FareStations) => Promise<T>,
  legs: (result: T, stations: FareStations) => Leg[],
  useOriginal = false,
): Promise<{ stations: FareStations; result: T; reason?: FareCorrectionReason }> {
  const result = await lookup(original);
  let best: { stations: FareStations; result: T; reason?: FareCorrectionReason } = { stations: original, result };
  const originalLegs = legs(result, original);
  let bestLegs = originalLegs;
  if (useOriginal || bestLegs.some(leg => leg === null)) return best;

  const fromOptions = equivalents(original.from);
  const toOptions = equivalents(original.to);
  // Try changing one end first, so an equally good option preserves more of the selection.
  const candidates = [
    ...fromOptions.map(from => ({ from, to: original.to })),
    ...toOptions.map(to => ({ from: original.from, to })),
    ...fromOptions.flatMap(from => toOptions.map(to => ({ from, to }))),
  ];

  const checked = await Promise.allSettled(candidates.map(lookup));
  for (const [index, check] of checked.entries()) {
    if (check.status === 'rejected') continue;
    const stations = candidates[index];
    const candidateLegs = legs(check.value, stations);
    const comparisons = candidateLegs.map((leg, i) => compareLeg(leg, bestLegs[i]));
    if (comparisons.includes(null) || !comparisons.includes(-1)) continue;
    best = {
      stations,
      result: check.value,
      reason: originalLegs.includes('no_route') ? 'fare_available' : 'cheaper',
    };
    bestLegs = candidateLegs;
  }
  return best;
}

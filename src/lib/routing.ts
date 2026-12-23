// Adresssuche über Nominatim und Streckenberechnung über OSRM (beides OpenStreetMap).
import { officialSpelling } from './address';
import type { Leg } from './types';

export interface RouteCache {
  getGeo(addr: string): Promise<[number, number] | undefined>;
  setGeo(addr: string, v: [number, number]): Promise<void>;
  getLeg(key: string): Promise<Leg | undefined>;
  setLeg(key: string, v: Leg): Promise<void>;
}

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const OSRM = 'https://router.project-osrm.org/route/v1/driving/';

/** Adresse oder Strecke gibt es nicht. Andere Fehler betreffen die Verbindung. */
export class NotFound extends Error {}

// Beide Dienste erlauben höchstens eine Anfrage pro Sekunde.
const lastRequest: Record<string, number> = {};
async function throttle(host: string) {
  const wait = (lastRequest[host] ?? 0) + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequest[host] = Date.now();
}

const legKey = (a: string, b: string) => a + ' > ' + b;

interface Place {
  lon: string;
  lat: string;
  address?: { road?: string; house_number?: string; postcode?: string };
}

async function search(addr: string, fetcher: typeof fetch): Promise<Place | null> {
  await throttle(NOMINATIM);
  const r = await fetcher(`${NOMINATIM}?format=json&limit=1&countrycodes=de&addressdetails=1&q=${encodeURIComponent(addr)}`);
  if (!r.ok) throw new Error(`Adresssuche fehlgeschlagen (${r.status}). Bitte später erneut versuchen.`);
  const j = await r.json();
  return Array.isArray(j) && j.length ? j[0] : null;
}
const position = (p: Place): [number, number] => [Number(p.lon), Number(p.lat)];

/** Sucht eine Adresse und liefert Position und amtliche Schreibweise (null, wenn nicht bestätigt). */
export async function checkAddress(addr: string, cache: RouteCache, fetcher: typeof fetch = fetch): Promise<string | null> {
  const p = await search(addr, fetcher);
  if (!p) return null;
  // Eine bereits gespeicherte Position bleibt, damit sich Strecken nicht ändern.
  if (!(await cache.getGeo(addr))) await cache.setGeo(addr, position(p));
  return officialSpelling(addr, p.address);
}

export async function geocode(addr: string, cache: RouteCache, fetcher: typeof fetch = fetch): Promise<[number, number]> {
  const hit = await cache.getGeo(addr);
  if (hit) return hit;
  const p = await search(addr, fetcher);
  if (!p) throw new NotFound('Adresse nicht gefunden: ' + addr);
  const v = position(p);
  await cache.setGeo(addr, v);
  return v;
}

/** Strecke von a nach b. Mit needLine wird auch der Linienverlauf für die Karte geholt. */
export async function leg(a: string, b: string, cache: RouteCache, needLine = false, fetcher: typeof fetch = fetch): Promise<Leg> {
  if (a === b) return { km: 0, min: 0, line: '' };
  const key = legKey(a, b);
  const hit = await cache.getLeg(key);
  if (hit && (!needLine || hit.line !== undefined)) return hit;
  const p = await geocode(a, cache, fetcher);
  const q = await geocode(b, cache, fetcher);
  await throttle(OSRM);
  const r = await fetcher(`${OSRM}${p.join(',')};${q.join(',')}?overview=full&geometries=polyline`);
  if (!r.ok) throw new Error(`Routenberechnung fehlgeschlagen (${r.status}). Bitte später erneut versuchen.`);
  const j = await r.json();
  if (!j.routes?.length) throw new NotFound('Keine Route gefunden: ' + key);
  // Bereits gespeicherte Kilometer bleiben unverändert, damit alte Berichte stimmen.
  const { distance, duration, geometry } = j.routes[0];
  const v: Leg = { km: hit ? hit.km : distance / 1000, line: geometry ?? '' };
  if (typeof duration === 'number') v.min = Math.round(duration / 60);
  await cache.setLeg(key, v);
  return v;
}

/** Fahrzeit in Minuten. Ältere Einträge haben noch keine, sie wird nachgeladen. Ohne Verbindung undefined. */
export async function driveTime(a: string, b: string, cache: RouteCache, fetcher: typeof fetch = fetch): Promise<number | undefined> {
  const withoutLine: RouteCache = { ...cache, getLeg: async (k) => { const l = await cache.getLeg(k); return l && l.min === undefined ? { km: l.km } : l; } };
  return leg(a, b, withoutLine, true, fetcher).then((l) => l.min, () => undefined);
}

/** Entschlüsselt eine Google-Polyline (Genauigkeit 5) zu [Breite, Länge]-Paaren. */
export function decodePolyline(str: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const axis of [0, 1]) {
      let result = 0, shift = 0, b: number;
      do {
        b = str.charCodeAt(i++) - 63;
        result |= (b & 0x1f) << shift;
        shift += 5;
      } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += d;
      else lng += d;
    }
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

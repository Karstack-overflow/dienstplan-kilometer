// Adresssuche über Nominatim und Streckenberechnung über OSRM (beides OpenStreetMap).
import type { Leg } from './types';

export interface RouteCache {
  getGeo(addr: string): Promise<[number, number] | undefined>;
  setGeo(addr: string, v: [number, number]): Promise<void>;
  getLeg(key: string): Promise<Leg | undefined>;
  setLeg(key: string, v: Leg): Promise<void>;
}

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const OSRM = 'https://router.project-osrm.org/route/v1/driving/';

// Nominatim erlaubt höchstens eine Anfrage pro Sekunde.
let lastGeoRequest = 0;
async function throttle() {
  const wait = lastGeoRequest + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastGeoRequest = Date.now();
}

export const legKey = (a: string, b: string) => a + ' > ' + b;

export async function geocode(addr: string, cache: RouteCache, fetcher: typeof fetch = fetch): Promise<[number, number]> {
  const hit = await cache.getGeo(addr);
  if (hit) return hit;
  await throttle();
  const r = await fetcher(`${NOMINATIM}?format=json&limit=1&countrycodes=de&q=${encodeURIComponent(addr)}`);
  if (!r.ok) throw new Error(`Adresssuche fehlgeschlagen (${r.status}). Bitte später erneut versuchen.`);
  const j = await r.json();
  if (!Array.isArray(j) || !j.length) throw new Error('Adresse nicht gefunden: ' + addr);
  const v: [number, number] = [Number(j[0].lon), Number(j[0].lat)];
  await cache.setGeo(addr, v);
  return v;
}

/** Strecke von a nach b. Mit needLine wird auch der Linienverlauf für die Karte geholt. */
export async function leg(a: string, b: string, cache: RouteCache, needLine = false, fetcher: typeof fetch = fetch): Promise<Leg> {
  if (a === b) return { km: 0, line: '' };
  const key = legKey(a, b);
  const hit = await cache.getLeg(key);
  if (hit && (!needLine || hit.line !== undefined)) return hit;
  const p = await geocode(a, cache, fetcher);
  const q = await geocode(b, cache, fetcher);
  const r = await fetcher(`${OSRM}${p.join(',')};${q.join(',')}?overview=full&geometries=polyline`);
  if (!r.ok) throw new Error(`Routenberechnung fehlgeschlagen (${r.status}). Bitte später erneut versuchen.`);
  const j = await r.json();
  if (!j.routes?.length) throw new Error('Keine Route gefunden: ' + key);
  // Bereits gespeicherte Kilometer bleiben unverändert, damit alte Berichte stimmen.
  const v: Leg = { km: hit ? hit.km : j.routes[0].distance / 1000, line: j.routes[0].geometry ?? '' };
  await cache.setLeg(key, v);
  return v;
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

// Fahrten von zu Hause zum Dienstsitz. Sie sind keine Reisekosten, werden aber für die Steuererklärung gezählt.
import { addressKey, sameSite } from './address';
import type { History, Workplace } from './types';

export interface CommuteGroup {
  from: string;
  to: string;
  /** Tage mit einer Hinfahrt, sortiert. */
  dates: string[];
  /** Einfache Entfernung in km. */
  km: number;
}

export interface Commutes {
  groups: CommuteGroup[];
  /** Wochen mit Fahrten zum Dienstsitz, die noch ohne die aktuellen Angaben berechnet sind. */
  stale: string[];
}

/** Zählt je Dienstsitz die Tage, an denen die erste Fahrt von zu Hause dorthin ging. Rückwege und Fahrten vom Kunden zählen nicht. */
export function commutes(hist: History, year: string, workplaces: Workplace[]): Commutes {
  const groups = new Map<string, CommuteGroup>();
  const stale: string[] = [];
  for (const [, w] of Object.entries(hist).sort(([a], [b]) => a.localeCompare(b))) {
    let old = false;
    for (const d of w.plan ?? []) {
      if (!d.iso.startsWith(year)) continue;
      const first = d.stops.find((s) => s.trim());
      // Die erste Strecke eines Tages trägt das Tagesdatum in der Spalte „Tag“.
      const r = w.rows?.find((x) => x.t === 'leg' && x.iso === d.iso && x.day);
      if (r?.commute && r.commuteKm !== undefined && r.a && r.b) {
        const key = addressKey(r.a) + '>' + addressKey(r.b);
        const g = groups.get(key) ?? { from: r.a, to: r.b, dates: [], km: r.commuteKm };
        if (!g.dates.includes(d.iso)) g.dates.push(d.iso);
        g.km = r.commuteKm;
        groups.set(key, g);
      } else if (first && workplaces.some((p) => p.addr.trim() && sameSite(first, p.addr))) old = true;
    }
    if (old) stale.push(w.label);
  }
  return { groups: [...groups.values()].sort((a, b) => b.dates.length - a.dates.length), stale };
}

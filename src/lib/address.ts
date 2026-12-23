// Adressbuch: erkennt gleiche Adressen in verschiedenen Schreibweisen und verwaltet Namen und Korrekturen.

export interface BookEntry {
  addr: string;
  /** Name des Kunden oder Orts. Leer: bewusst ohne Namen. */
  name?: string;
  /** Der Name stammt aus dem Dienstplan und wurde nicht von Hand geändert. */
  auto?: boolean;
  /** Abgleich mit OpenStreetMap: bestätigt oder nicht bestätigt. Fehlt: noch nicht geprüft. */
  checked?: 'ok' | 'no';
  /** Schlüssel früherer Adressen, die von Hand zu dieser korrigiert wurden. */
  alias?: string[];
}

/** Vergleichsschlüssel: ohne Groß-/Kleinschreibung, Leerzeichen, Bindestriche und Satzzeichen, „Straße“ = „Str.“. Hausnummer und PLZ zählen mit. */
export function addressKey(a: string): string {
  return a
    .normalize('NFC')
    .toLowerCase()
    .replace(/stra(?:ß|ss)e(?=[\s\d,]|$)|str\.?(?=[\s\d,]|$)/g, 'str')
    .replace(/ß/g, 'ss')
    // Zwischen Ziffern bleiben Trenner stehen: „1-3“ ist nicht „13“.
    .replace(/(?<!\d)[\s.\-–]+|[\s.\-–]+(?!\d)/g, '')
    .replace(/,+/g, ',');
}

export const sameAddress = (a: string, b: string) => a === b || addressKey(a) === addressKey(b);
/** Gleiche Straße, Hausnummer und Ort. Die PLZ darf abweichen, denn Dienstpläne nennen sie manchmal falsch. */
export const sameSite = (a: string, b: string) => {
  const key = (x: string) => addressKey(x).replace(/,\d{5}/, ',');
  return key(a) === key(b);
};
const sameName = (a: string, b: string) => a.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') === b.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

const sorted = (book: BookEntry[]) => book.sort((x, y) => x.addr.localeCompare(y.addr, 'de'));
const byKey = (book: BookEntry[], addr: string) => {
  const k = addressKey(addr);
  return book.find((e) => addressKey(e.addr) === k);
};

/** Eintrag zu einer Adresse, auch über eine frühere, inzwischen korrigierte Adresse. */
export function findEntry(book: BookEntry[], addr: string): BookEntry | undefined {
  const k = addressKey(addr);
  return byKey(book, addr) ?? book.find((e) => e.alias?.includes(k));
}

/** Adresse so, wie sie im Adressbuch steht (mit Korrekturen), sonst unverändert. */
export const resolve = (book: BookEntry[], addr: string) => (addr.trim() ? (findEntry(book, addr)?.addr ?? addr.trim()) : addr);

/** Nur die Schreibweise angleichen, ohne Korrekturen. Für Start und Ende, damit ein Umzug alte Wochen nicht verändert. */
export const respell = (book: BookEntry[], addr: string) => byKey(book, addr)?.addr ?? addr.trim();

/** „Name, Straße 1“ oder nur die Adresse. */
export function withName(book: BookEntry[], addr: string, text = addr): string {
  const name = findEntry(book, addr)?.name;
  return name ? name + ', ' + text : text;
}

/** Führt Einträge zusammen. Bei gleicher Adresse gewinnt die ausführlichere Schreibweise, bestätigte bleiben. */
export function mergeBook(book: BookEntry[], add: BookEntry[]): BookEntry[] {
  const out = book.map((e) => ({ ...e }));
  for (const n of add) {
    const addr = n.addr.trim();
    if (!addr) continue;
    const e = findEntry(out, addr);
    if (!e) {
      out.push({ ...n, addr });
      continue;
    }
    if (sameAddress(e.addr, addr) && e.checked !== 'ok' && (n.checked === 'ok' || addr.length > e.addr.length)) {
      e.addr = addr;
      if (n.checked) e.checked = n.checked;
    }
    if (n.alias?.length) e.alias = [...new Set([...(e.alias ?? []), ...n.alias])];
    if (n.name === undefined) continue;
    if (e.name === undefined || (e.auto && !n.auto)) {
      e.name = n.name;
      e.auto = n.auto;
    } else if (e.auto && !sameName(e.name, n.name)) {
      // Mehrere Kunden an derselben Adresse: kein automatischer Name.
      e.name = '';
    }
  }
  return sorted(out);
}

/** Liest ein gespeichertes Adressbuch, auch im alten Format (nur Texte). */
export function normalizeBook(v: unknown): BookEntry[] {
  const list: BookEntry[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    if (typeof x === 'string') list.push({ addr: x });
    else if (x && typeof x === 'object' && typeof x.addr === 'string') {
      const e: BookEntry = { addr: x.addr };
      if (typeof x.name === 'string') e.name = x.name;
      if (x.auto === true) e.auto = true;
      if (x.checked === 'ok' || x.checked === 'no') e.checked = x.checked;
      if (Array.isArray(x.alias)) e.alias = x.alias.filter((a: unknown) => typeof a === 'string');
      list.push(e);
    }
  }
  return mergeBook([], list);
}

/** Ändert Adresse und Name. Dienstpläne mit der alten Adresse nutzen danach die neue. */
export function editEntry(book: BookEntry[], old: string, addr: string, name: string): BookEntry[] {
  const cur = book.find((e) => e.addr === old);
  addr = addr.trim();
  name = name.trim();
  if (!cur || !addr) return book;
  const next: BookEntry = { ...cur, addr };
  if (name !== (cur.name ?? '')) {
    next.name = name;
    delete next.auto;
  }
  if (addr !== old) delete next.checked;
  let rest = book.filter((e) => e !== cur);
  if (!sameAddress(old, addr)) {
    const target = byKey(rest, addr);
    const alias = new Set([...(cur.alias ?? []), ...(target?.alias ?? []), addressKey(old)]);
    alias.delete(addressKey(addr));
    next.alias = [...alias];
    if (target) {
      rest = rest.filter((e) => e !== target);
      next.addr = target.addr;
      if (target.checked) next.checked = target.checked;
      if (!next.name && target.name) next.name = target.name;
    }
  }
  return sorted([...rest, next]);
}

const PARTS = /^(.+?)\s+(\d+\s?[a-zA-Z]?(?:\s?[-–/]\s?\d+\s?[a-zA-Z]?)?)\s*,\s*(\d{5})\s+(.+)$/;
export const canCheck = (addr: string) => PARTS.test(addr.trim());

/**
 * Amtliche Schreibweise nach OpenStreetMap, z. B. „Berliner Straße 1“ für „Berlinerstr. 1“.
 * null, wenn Straße, Hausnummer oder PLZ nicht zur Eingabe passen.
 */
export function officialSpelling(addr: string, osm: { road?: string; house_number?: string; postcode?: string } | undefined): string | null {
  const m = addr.trim().match(PARTS);
  if (!m || !osm?.road || !osm.house_number || !osm.postcode) return null;
  const [, , nr, plz, ort] = m;
  if (!sameAddress(`${osm.road} ${osm.house_number}, ${osm.postcode} ${ort}`, addr)) return null;
  return `${osm.road} ${nr}, ${plz} ${ort}`;
}

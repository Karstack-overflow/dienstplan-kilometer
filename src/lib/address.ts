// Erkennt gleiche Adressen in verschiedenen Schreibweisen, z. B. „Hauptstr. 2“ und „Hauptstraße 2“.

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

/** Fasst gleiche Adressen zusammen und behält die ausführlichste Schreibweise. */
export function dedupeAddresses(list: string[]): string[] {
  const byKey = new Map<string, string>();
  for (const a of list.map((x) => x.trim()).filter(Boolean)) {
    const k = addressKey(a);
    const old = byKey.get(k);
    if (old === undefined || a.length > old.length) byKey.set(k, a);
  }
  return [...byKey.values()].sort((x, y) => x.localeCompare(y, 'de'));
}

/** Liefert zu einer Adresse die Schreibweise aus der Liste, sonst die Adresse selbst. */
export function matcher(known: string[]): (a: string) => string {
  const byKey = new Map(known.map((a) => [addressKey(a), a]));
  return (a) => byKey.get(addressKey(a)) ?? a.trim();
}

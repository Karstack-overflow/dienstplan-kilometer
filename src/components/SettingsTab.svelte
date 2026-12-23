<script lang="ts">
  import { app, saveSettings, exportBackup, importBackup } from '../lib/state.svelte';
  import { fmtEur, isoToDe, plural } from '../lib/format';
  import { normalizeRates, rateFor, until } from '../lib/rates';
  import { sameAddress } from '../lib/address';
  import { shareFile } from '../lib/share';
  import AddressBook from './AddressBook.svelte';

  let backupStatus = $state({ text: '', err: false });
  let fileInput: HTMLInputElement;
  const weekCount = $derived(Object.keys(app.weeks).length);

  function setStart() {
    if (app.settings.roundTrip) app.settings.end = app.settings.start;
    saveSettings();
  }
  function setRoundTrip(on: boolean) {
    app.settings.roundTrip = on;
    if (on) app.settings.end = app.settings.start;
    saveSettings();
  }

  const today = new Date().toISOString().slice(0, 10);
  const current = $derived(rateFor(app.settings.rates, today));
  let rateMsg = $state('');

  function commitRates() {
    const before = app.settings.rates.length;
    app.settings.rates = normalizeRates($state.snapshot(app.settings.rates));
    rateMsg = app.settings.rates.length < before ? 'Zwei Zeiträume hatten dasselbe Datum und wurden zusammengefasst.' : '';
    saveSettings();
  }
  function setAmount(i: number, field: 'kmRate' | 'mealAllowance', value: string) {
    const n = Number(value.replace(',', '.'));
    if (Number.isFinite(n) && n >= 0) app.settings.rates[i][field] = n;
    commitRates();
  }
  function setFrom(i: number, value: string) {
    if (!value) return;
    app.settings.rates[i].from = value;
    commitRates();
  }
  function addPeriod() {
    const last = app.settings.rates[app.settings.rates.length - 1];
    // Vorschlag: ab dem 1. des nächsten Monats, nach dem letzten Zeitraum.
    const d = new Date(Math.max(Date.now(), last.from ? Date.parse(last.from + 'T00:00:00Z') : 0));
    const from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10);
    app.settings.rates.push({ from, kmRate: last.kmRate, mealAllowance: last.mealAllowance });
    commitRates();
  }
  function removePeriod(i: number) {
    app.settings.rates.splice(i, 1);
    commitRates();
  }

  async function doExport() {
    backupStatus = { text: '', err: false };
    try {
      const b = await exportBackup();
      await shareFile(b.blob, b.name, 'application/json');
      await b.done();
      backupStatus = { text: 'Sicherung erstellt.', err: false };
    } catch (e) {
      backupStatus = { text: 'Sicherung fehlgeschlagen: ' + (e as Error).message, err: true };
    }
  }

  async function doImport(file: File) {
    backupStatus = { text: '', err: false };
    try {
      const n = await importBackup(await file.text(), (weeks, replaced) =>
        confirm(`${plural(weeks, 'Woche', 'Wochen')} aus der Sicherung übernehmen?` + (replaced ? ` ${replaced} davon ersetzen bereits gespeicherte Wochen.` : '')),
      );
      if (n !== null) backupStatus = { text: plural(n, 'Woche', 'Wochen') + ' importiert.', err: false };
    } catch (e) {
      backupStatus = { text: 'Import fehlgeschlagen: ' + (e as Error).message, err: true };
    }
  }
</script>

<section class="card">
  <h2>Wohnadresse</h2>
  <datalist id="book-s">{#each app.book as e (e.addr)}<option value={e.addr}>{e.name}</option>{/each}</datalist>
  <label for="start">Start der Fahrten</label>
  <input id="start" type="text" list="book-s" placeholder="Straße Nr., PLZ Ort" bind:value={app.settings.start} onchange={setStart} />
  <label class="chk"><input id="roundtrip" type="checkbox" checked={app.settings.roundTrip} onchange={(e) => setRoundTrip(e.currentTarget.checked)} />
    Fahrten enden wieder hier</label>
  {#if !app.settings.roundTrip}
    <label for="end">Ende der Fahrten</label>
    <input id="end" type="text" list="book-s" placeholder="Straße Nr., PLZ Ort" bind:value={app.settings.end} onchange={saveSettings} />
  {/if}
  <p class="note">Jede Tagesroute beginnt hier und endet {app.settings.roundTrip ? 'hier' : 'an der Endadresse'}. Die Adressen gelten für neu eingelesene
    Wochen; gespeicherte Wochen behalten ihre Adressen (z. B. nach einem Umzug). Für eine einzelne Woche änderst du sie im Reiter
    „Woche“ – bei gespeicherten Wochen über „Öffnen“ im Verlauf.</p>
</section>

<section class="card">
  <h2>Dienstsitz</h2>
  <p class="note" style="margin-top:0">Der Weg zwischen Wohnung und Dienstsitz ist Arbeitsweg: Er zählt in beide Richtungen 0 km. Die Hinfahrten von zu Hause werden im Verlauf für die Steuer gezählt.
    Hat dein Dienstsitz mehrere Standorte, trage alle ein.</p>
  {#each app.settings.workplaces as w, i (i)}
    <div class="site">
      <input type="text" list="book-s" placeholder="Straße Nr., PLZ Ort" aria-label="Dienstsitz {i + 1}" bind:value={w.addr} onchange={saveSettings} />
      <button class="ghost danger" aria-label="Dienstsitz {i + 1} entfernen" onclick={() => { app.settings.workplaces.splice(i, 1); saveSettings(); }}>✕</button>
    </div>
    <label class="chk"><input type="checkbox" bind:checked={w.meal} onchange={saveSettings} />
      Verpflegungspauschale auch an Tagen nur an diesem Standort</label>
    {#if w.addr.trim() && sameAddress(w.addr, app.settings.start)}
      <p class="note err">Das ist auch deine Wohnadresse. Trage oben deine Wohnung ein, sonst wird kein Arbeitsweg erkannt.</p>
    {/if}
  {/each}
  <button class="sec" style="margin-top:10px" onclick={() => app.settings.workplaces.push({ addr: '', meal: false })}>+ {app.settings.workplaces.length ? 'Weiterer Standort' : 'Dienstsitz eintragen'}</button>
  <p class="note">Gespeicherte Wochen ändern sich erst, wenn du sie neu berechnest.</p>
</section>

<section class="card">
  <h2>Pauschalen</h2>
  <p class="note" style="margin-top:0">Aktuell gilt: <b>{fmtEur(current.kmRate)}</b> je km und <b>{fmtEur(current.mealAllowance)}</b> je Tag über 8 Std.
    Ändern sich die Sätze, lege einen neuen Zeitraum an. Jeder Fahrtag wird mit dem Satz berechnet, der an seinem Datum galt –
    auch bei bereits gespeicherten Wochen.</p>
  <div class="tw">
    <table class="rates">
      <thead><tr><th>Gültig</th><th class="num">Kilometergeld je km (€)</th><th class="num">Verpflegung je Tag (€)</th><th><span class="sr">Aktion</span></th></tr></thead>
      <tbody>
        {#each app.settings.rates as r, i (i + r.from)}
          <tr>
            <td>
              {#if i === 0}
                <span>von Anfang an</span>
              {:else}
                <label class="inline-label">ab <input type="date" value={r.from} aria-label="Gültig ab" onchange={(e) => setFrom(i, e.currentTarget.value)} /></label>
              {/if}
              <span class="note until">{until(app.settings.rates, i) ? 'bis ' + isoToDe(until(app.settings.rates, i)) : 'gilt bis auf Weiteres'}</span>
            </td>
            <td class="num"><input type="number" inputmode="decimal" min="0" step="0.01" value={r.kmRate} aria-label="Kilometergeld je km in Euro, Zeitraum {i + 1}" onchange={(e) => setAmount(i, 'kmRate', e.currentTarget.value)} /></td>
            <td class="num"><input type="number" inputmode="decimal" min="0" step="0.5" value={r.mealAllowance} aria-label="Verpflegung je Tag in Euro, Zeitraum {i + 1}" onchange={(e) => setAmount(i, 'mealAllowance', e.currentTarget.value)} /></td>
            <td>{#if i > 0}<button class="ghost danger" aria-label="Zeitraum ab {isoToDe(r.from)} entfernen" onclick={() => removePeriod(i)}>✕</button>{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <button class="sec" style="margin-top:10px" onclick={addPeriod}>+ Neuer Zeitraum</button>
  {#if rateMsg}<p class="note err" role="status">{rateMsg}</p>{/if}
  <p class="note">Voreingestellt sind 0,30 € je gefahrenem Kilometer (Dienstreise mit dem eigenen Auto) und 14 € Verpflegungspauschale
    bei mehr als 8 Stunden Abwesenheit. Welche Sätze für dich gelten, hängt von deiner Situation und deinem Arbeitgeber ab –
    bitte im Zweifel nachfragen. Die App ersetzt keine Steuerberatung.</p>
</section>

<section class="card">
  <h2>Datensicherung</h2>
  <p class="note" style="margin-top:0">Verlauf, Adressbuch und Einstellungen liegen nur auf diesem Gerät. Exportiere regelmäßig eine Sicherung,
    z. B. in die Dateien-App. Beim Import werden die Daten zusammengeführt; gleiche Wochen werden durch die Sicherung ersetzt.</p>
  <p class="note">{app.lastBackup ? 'Letzte Sicherung: ' + new Date(app.lastBackup).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : 'Noch keine Sicherung exportiert.'}
    Gespeichert: {plural(weekCount, 'Woche', 'Wochen')}.</p>
  <div class="row" style="margin-top:10px">
    <button onclick={doExport}>Sicherung exportieren</button>
    <button class="sec" onclick={() => fileInput.click()}>Sicherung importieren</button>
  </div>
  <input bind:this={fileInput} type="file" accept="application/json,.json" class="sr" tabindex="-1" aria-hidden="true"
    onchange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) doImport(f); }} />
  {#if backupStatus.text}<p class={["note", { err: backupStatus.err }]} role="status">{backupStatus.text}</p>{/if}
</section>

<AddressBook />

<section class="card">
  <h2>Datenschutz und Dienste</h2>
  <p class="note" style="margin-top:0">Der Dienstplan wird nur auf deinem Gerät gelesen. Für die Strecken sendet die App die Adressen an die
    Adresssuche Nominatim und die Koordinaten an den Routendienst OSRM (beide OpenStreetMap). Kundennamen bleiben auf deinem Gerät. Die Karte lädt Kartenbilder von
    tile.openstreetmap.org. Arbeitest du mit Adressen von Kundinnen, Kunden oder Patienten, kläre bitte vorher mit deinem
    Arbeitgeber, ob das erlaubt ist.</p>
</section>

<style>
  .chk { display: flex; align-items: center; gap: 8px; margin: 12px 0 0; color: var(--ink); font-size: 1rem; cursor: pointer; }
  .chk input { width: 22px; height: 22px; accent-color: var(--acc); }
  .site { display: flex; gap: 6px; align-items: center; margin: 8px 0; }
  .rates td { vertical-align: top; }
  .rates input[type=number] { width: 7.5em; text-align: right; }
  .rates input[type=date] { padding: 8px; border: 1px solid var(--line); border-radius: 8px; font: inherit; }
  .inline-label { display: flex; align-items: center; gap: 6px; margin: 0; color: var(--ink); font-size: 1rem; }
  .until { display: block; margin-top: 4px; }
</style>

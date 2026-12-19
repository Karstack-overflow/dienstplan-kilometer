<script lang="ts">
  import { app, saveSettings, removeFromBook, exportBackup, importBackup } from '../lib/state.svelte';
  import { DEFAULT_SETTINGS } from '../lib/types';
  import { plural } from '../lib/format';
  import { shareFile } from '../lib/share';

  let backupStatus = $state({ text: '', err: false });
  let fileInput: HTMLInputElement;
  const weekCount = $derived(Object.keys(app.weeks).length);

  function setRate(field: 'kmRate' | 'mealAllowance', value: string) {
    const n = Number(value.replace(',', '.'));
    app.settings[field] = Number.isFinite(n) && n >= 0 ? n : DEFAULT_SETTINGS[field];
    saveSettings();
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
  <h2>Start und Ende der Fahrten</h2>
  <datalist id="book-s">{#each app.book as a (a)}<option value={a}></option>{/each}</datalist>
  <label for="start">Startadresse</label>
  <input id="start" type="text" list="book-s" placeholder="Straße Nr., PLZ Ort" bind:value={app.settings.start} onchange={saveSettings} />
  <label for="end">Endadresse</label>
  <input id="end" type="text" list="book-s" placeholder="Straße Nr., PLZ Ort" bind:value={app.settings.end} onchange={saveSettings} />
  <p class="note">Meist deine Wohnadresse. Jede Tagesroute beginnt hier und endet dort. Die Adressen gelten für neu eingelesene
    Wochen; gespeicherte Wochen behalten ihre Adressen (z. B. nach einem Umzug). Für eine einzelne Woche änderst du sie im Reiter
    „Woche“ – bei gespeicherten Wochen über „Öffnen“ im Verlauf.</p>
</section>

<section class="card">
  <h2>Pauschalen</h2>
  <div class="rates">
    <div>
      <label for="kmrate">Kilometergeld je km (€)</label>
      <input id="kmrate" type="number" inputmode="decimal" min="0" step="0.01" value={app.settings.kmRate} onchange={(e) => setRate('kmRate', e.currentTarget.value)} />
    </div>
    <div>
      <label for="meal">Verpflegung je Tag über 8 Std (€)</label>
      <input id="meal" type="number" inputmode="decimal" min="0" step="0.5" value={app.settings.mealAllowance} onchange={(e) => setRate('mealAllowance', e.currentTarget.value)} />
    </div>
  </div>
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

<section class="card">
  <details>
    <summary><h2 class="inline">Gespeicherte Adressen ({app.book.length})</h2></summary>
    {#each app.book as a (a)}
      <div class="bk"><span class="grow">{a}</span><button class="ghost danger" aria-label="{a} löschen" onclick={() => removeFromBook(a)}>Löschen</button></div>
    {:else}
      <p class="note">Noch keine Adressen gespeichert. Sie werden nach einer Berechnung automatisch abgelegt und beim Tippen vorgeschlagen.</p>
    {/each}
  </details>
</section>

<section class="card">
  <h2>Datenschutz und Dienste</h2>
  <p class="note" style="margin-top:0">Der Dienstplan wird nur auf deinem Gerät gelesen. Für die Strecken sendet die App die Adressen an die
    Adresssuche Nominatim und die Koordinaten an den Routendienst OSRM (beide OpenStreetMap). Die Karte lädt Kartenbilder von
    tile.openstreetmap.org. Arbeitest du mit Adressen von Kundinnen, Kunden oder Patienten, kläre bitte vorher mit deinem
    Arbeitgeber, ob das erlaubt ist.</p>
</section>

<style>
  .rates { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0 14px; }
  summary { cursor: pointer; }
  .inline { display: inline; }
  .bk { display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); padding: 4px 0; }
</style>

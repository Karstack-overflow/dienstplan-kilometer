<script lang="ts">
  import { app, exportBackup, importBackup } from '../lib/state.svelte';
  import { plural } from '../lib/format';
  import { shareFile } from '../lib/share';

  let status = $state({ text: '', err: false });
  let fileInput: HTMLInputElement;
  const weekCount = $derived(Object.keys(app.weeks).length);

  async function doExport() {
    status = { text: '', err: false };
    try {
      const b = await exportBackup();
      await shareFile(b.blob, b.name, 'application/json');
      await b.done();
      status = { text: 'Sicherung erstellt.', err: false };
    } catch (e) {
      status = { text: 'Sicherung fehlgeschlagen: ' + (e as Error).message, err: true };
    }
  }

  async function doImport(file: File) {
    status = { text: '', err: false };
    try {
      const n = await importBackup(await file.text(), (weeks, replaced) =>
        confirm(`${plural(weeks, 'Woche', 'Wochen')} aus der Sicherung übernehmen?` + (replaced ? ` ${replaced} davon ersetzen bereits gespeicherte Wochen.` : '')),
      );
      if (n !== null) status = { text: plural(n, 'Woche', 'Wochen') + ' importiert.', err: false };
    } catch (e) {
      status = { text: 'Import fehlgeschlagen: ' + (e as Error).message, err: true };
    }
  }
</script>

<section class="card">
  <h2>Datensicherung</h2>
  <p class="note">Verlauf, Adressbuch und Einstellungen liegen nur auf diesem Gerät. Exportiere regelmäßig eine Sicherung,
    z. B. in die Dateien-App. Beim Import werden die Daten zusammengeführt; gleiche Wochen werden durch die Sicherung ersetzt.</p>
  <p class="note">{app.lastBackup ? 'Letzte Sicherung: ' + new Date(app.lastBackup).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : 'Noch keine Sicherung exportiert.'}
    Gespeichert: {plural(weekCount, 'Woche', 'Wochen')}.</p>
  <div class="row mt">
    <button onclick={doExport}>Sicherung exportieren</button>
    <button class="sec" onclick={() => fileInput.click()}>Sicherung importieren</button>
  </div>
  <input bind:this={fileInput} type="file" accept="application/json,.json" class="sr" tabindex="-1" aria-hidden="true"
    onchange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) doImport(f); }} />
  {#if status.text}<p class={["note", { err: status.err }]} role="status">{status.text}</p>{/if}
</section>

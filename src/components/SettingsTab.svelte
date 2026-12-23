<script lang="ts">
  import { app, saveSettings } from '../lib/state.svelte';
  import { sameAddress } from '../lib/address';
  import AddressBook from './AddressBook.svelte';
  import Backup from './Backup.svelte';
  import Rates from './Rates.svelte';

  function setStart() {
    if (app.settings.roundTrip) app.settings.end = app.settings.start;
    saveSettings();
  }
  function setRoundTrip(on: boolean) {
    app.settings.roundTrip = on;
    if (on) app.settings.end = app.settings.start;
    saveSettings();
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
  <p class="note">Der Weg zwischen Wohnung und Dienstsitz ist Arbeitsweg: Er zählt in beide Richtungen 0 km. Die Hinfahrten von zu Hause werden im Verlauf für die Steuer gezählt.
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
  <button class="sec mt" onclick={() => app.settings.workplaces.push({ addr: '', meal: false })}>+ {app.settings.workplaces.length ? 'Weiterer Standort' : 'Dienstsitz eintragen'}</button>
  <p class="note">Gespeicherte Wochen ändern sich erst, wenn du sie neu berechnest.</p>
</section>

<Rates />
<Backup />
<AddressBook />

<section class="card">
  <h2>Datenschutz und Dienste</h2>
  <p class="note">Der Dienstplan wird nur auf deinem Gerät gelesen. Für die Strecken sendet die App die Adressen an die
    Adresssuche Nominatim und die Koordinaten an den Routendienst OSRM (beide OpenStreetMap). Kundennamen bleiben auf deinem Gerät. Die Karte lädt Kartenbilder von
    tile.openstreetmap.org. Arbeitest du mit Adressen von Kundinnen, Kunden oder Patienten, kläre bitte vorher mit deinem
    Arbeitgeber, ob das erlaubt ist.</p>
</section>

<style>
  .chk { display: flex; align-items: center; gap: 8px; margin: 12px 0 0; color: var(--ink); font-size: 1rem; cursor: pointer; }
  .chk input { flex: none; width: 22px; height: 22px; accent-color: var(--acc); }
  .site { display: flex; gap: 6px; align-items: center; margin: 8px 0; }
</style>

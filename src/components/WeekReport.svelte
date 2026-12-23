<script lang="ts">
  import { app, nameRows, say } from '../lib/state.svelte';
  import { allDays, totals } from '../lib/stats';
  import { fmtEur, fmtKm, longDaysLabel, plural } from '../lib/format';
  import { shareFile } from '../lib/share';
  import RouteMap from './RouteMap.svelte';

  let { key }: { key: string } = $props();
  const week = $derived(app.weeks[key]);
  const days = $derived(allDays({ [key]: week }, app.settings));
  const t = $derived(totals(days));
  const rows = $derived(nameRows(week.rows ?? []));
  let mapDay = $state<string | null>(null);
  const mapLegs = $derived(rows.filter((r) => r.t === 'leg' && r.iso === mapDay && r.a && r.b).map((r) => [r.a!, r.b!] as [string, string]));

  async function pdf() {
    try {
      const { weekPdf } = await import('../lib/reports');
      const name = 'Wochenreport-km-' + key + '.pdf';
      await shareFile(weekPdf(week.label, rows, days, week.start ?? app.settings.start, week.end ?? app.settings.end, $state.snapshot(app.settings)), name, 'application/pdf');
    } catch (e) {
      say('PDF konnte nicht erstellt werden: ' + (e as Error).message, true);
    }
  }
</script>

<section class="card" id="report">
  <div class="head">
    <h2>Wochenreport {week.label}</h2>
    <button class="ghost no-print" aria-label="Bericht schließen" onclick={() => (app.reportKey = null)}>✕</button>
  </div>
  <div class="tiles">
    <div class="tile acc"><b>{fmtKm(t.km)} km</b><span>gefahren an {plural(t.days, 'Tag', 'Tagen')}</span></div>
    <div class="tile"><b>{fmtEur(t.kmMoney)}</b><span>Kilometergeld</span></div>
    <div class="tile"><b>{fmtEur(t.meal)}</b><span>Verpflegung · {longDaysLabel(t.long)}</span></div>
    <div class="tile"><b>{fmtEur(t.sum)}</b><span>Summe</span></div>
  </div>

  {#if rows.length}
    <div class="tw">
      <table class="report">
        <thead><tr><th>Tag</th><th>Von</th><th>Nach</th><th class="num">km</th></tr></thead>
        <tbody>
          {#each rows as r, i (i)}
            {#if r.t === 'leg'}
              <tr class="leg"><td class="day">{r.day}</td><td>{r.from}</td><td>{r.to}</td><td class="num">{fmtKm(r.km)}</td></tr>
            {:else if r.t === 'sub'}
              <tr class="sub">
                <td colspan="2">{r.from}{r.to ? ' · ' + r.to : ''}</td>
                <td class="no-print">
                  <button class="ghost" aria-pressed={mapDay === r.iso} onclick={() => (mapDay = mapDay === r.iso ? null : r.iso!)}>
                    {mapDay === r.iso ? 'Karte schließen' : 'Karte'}
                  </button>
                </td>
                <td class="num">{fmtKm(r.km)}</td>
              </tr>
              {#if mapDay === r.iso}
                <tr class="no-print maprow"><td colspan="4" class="mapcell"><RouteMap legs={mapLegs} /></td></tr>
              {/if}
            {:else}
              <tr class="tot"><td>Gesamt</td><td></td><td></td><td class="num">{fmtKm(r.km)} km</td></tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p class="note">Für diese Woche sind keine Einzelstrecken gespeichert. Öffne sie und berechne sie erneut, um sie zu sehen.</p>
  {/if}
  <p class="note">Strecken nach OpenStreetMap-Routing (schnellste Route mit dem Auto). Start: {week.start ?? app.settings.start} · Ende: {week.end ?? app.settings.end}</p>
  <div class="row no-print" style="margin-top:12px">
    <button onclick={pdf}>PDF erstellen / teilen</button>
  </div>
</section>

<style>
  .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
  .mapcell { padding: 0 0 10px; }
  /* Handy: Tag in eigener Zeile, darunter Von, Nach und km. */
  @media screen and (max-width: 600px) {
    .report, .report tbody, .maprow, .mapcell { display: block; }
    .report thead { display: none; }
    .report tr:not(.maprow) { display: grid; align-items: center; border-bottom: 1px solid var(--line); }
    .report td { border: 0; overflow-wrap: anywhere; }
    .leg { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; }
    .leg td:nth-child(3)::before { content: '→ '; color: var(--mut); }
    .day { grid-column: 1 / -1; font-weight: 600; padding-bottom: 0; }
    .day:empty { display: none; }
    .sub { grid-template-columns: minmax(0, 1fr) auto auto; background: #eef3f2; }
    .report .sub td { background: none; }
    .tot { grid-template-columns: 1fr auto; border-top: 2px solid var(--ink); }
    .tot td { border: 0; }
    .tot td:empty { display: none; }
  }
</style>

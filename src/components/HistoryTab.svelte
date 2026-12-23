<script lang="ts">
  import { app, placeFull, placeShort, openWeek, removeWeek, showReport, loadPdf } from '../lib/state.svelte';
  import { allDays, byMonth, totals, years } from '../lib/stats';
  import { fmtEur, fmtKm, longDaysLabel, monthName, plural } from '../lib/format';
  import { commutes } from '../lib/commute';
  import { toCsv } from '../lib/csv';
  import { shareFile } from '../lib/share';
  import Chart from './Chart.svelte';

  const rows = $derived(allDays(app.weeks, app.settings));
  const yearList = $derived(years(rows));
  let picked = $state('');
  const year = $derived(yearList.includes(picked) ? picked : (yearList[0] ?? ''));
  const yearRows = $derived(rows.filter((r) => r.iso.startsWith(year)));
  const months = $derived(byMonth(yearRows));
  const monthKeys = $derived(Object.keys(months).sort().reverse());
  const yt = $derived(totals(yearRows));
  let monthPick = $state('');
  const month = $derived(monthKeys.includes(monthPick) ? monthPick : (monthKeys[0] ?? ''));
  const weekKeys = $derived(Object.keys(app.weeks).sort().reverse());
  let status = $state({ text: '', err: false });
  let updateKey: string | null = null;
  let updInput = $state<HTMLInputElement>();

  async function run(fn: () => Promise<void>) {
    status = { text: '', err: false };
    try {
      await fn();
    } catch (e) {
      status = { text: 'Export fehlgeschlagen: ' + (e as Error).message, err: true };
    }
  }
  const settings = () => $state.snapshot(app.settings);
  const reports = () => import('../lib/reports');
  const exportMonth = () => run(async () => shareFile((await reports()).monthPdf(month, months[month].rows, settings(), placeShort), `Monatsreport-km-${month}.pdf`, 'application/pdf'));
  const exportYear = () => run(async () => shareFile((await reports()).yearPdf(year, yearRows, settings()), `Jahresuebersicht-km-${year}.pdf`, 'application/pdf'));
  const trips = $derived(commutes(app.weeks, year, app.settings.workplaces));
  const tripCount = $derived(trips.groups.reduce((a, g) => a + g.dates.length, 0));
  const exportTrips = () => run(async () => shareFile((await reports()).commutePdf(year, $state.snapshot(trips.groups), placeShort), `Fahrten-Dienstsitz-${year}.pdf`, 'application/pdf'));
  const exportCsv = () => run(() => shareFile(new Blob([toCsv(yearRows, placeFull)], { type: 'text/csv' }), `Fahrten-${year}.csv`, 'text/csv'));

  function askDelete(key: string) {
    if (confirm(`Woche ${app.weeks[key].label} aus dem Verlauf löschen?`)) removeWeek(key);
  }
</script>

{#if !rows.length}
  <section class="card">
    <h2>Noch keine Wochen gespeichert</h2>
    <p class="note">Lies im Reiter „Woche“ einen Dienstplan ein und berechne die Kilometer. Jede berechnete Woche landet hier.</p>
    <button onclick={() => (app.tab = 'woche')}>Zum Dienstplan</button>
  </section>
{:else}
  <section class="card">
    <div class="row head">
      <h2 class="grow">Jahr {year}</h2>
      <label class="sr" for="yr">Jahr</label>
      <select id="yr" value={year} onchange={(e) => (picked = e.currentTarget.value)}>
        {#each yearList as y (y)}<option value={y}>{y}</option>{/each}
      </select>
    </div>
    <div class="tiles">
      <div class="tile acc"><b>{fmtKm(yt.km)} km</b><span>an {plural(yt.days, 'Fahrtag', 'Fahrtagen')}</span></div>
      <div class="tile"><b>{fmtEur(yt.kmMoney)}</b><span>Kilometergeld</span></div>
      <div class="tile"><b>{fmtEur(yt.meal)}</b><span>Verpflegung · {longDaysLabel(yt.long)}</span></div>
      <div class="tile"><b>{fmtEur(yt.sum)}</b><span>Summe</span></div>
    </div>
    <Chart {year} {months} />
    <div class="tw">
      <table>
        <thead><tr><th>Monat</th><th class="num">km</th><th class="num">&gt; 8 Std</th><th class="num">Betrag</th></tr></thead>
        <tbody>
          {#each [...monthKeys].reverse() as k (k)}
            {const m = $derived(months[k])}
            <tr><td>{monthName(k)}</td><td class="num">{fmtKm(m.km)}</td><td class="num">{m.long}</td><td class="num">{fmtEur(m.sum)}</td></tr>
          {/each}
          <tr class="tot"><td>Jahr {year}</td><td class="num">{fmtKm(yt.km)}</td><td class="num">{yt.long}</td><td class="num">{fmtEur(yt.sum)}</td></tr>
        </tbody>
      </table>
    </div>
  </section>

  <section class="card" id="trips">
    <h2>Fahrten zum Dienstsitz {year}</h2>
    {#if trips.groups.length}
      <div class="tw">
        <table>
          <thead><tr><th>Dienstsitz</th><th class="num">Hinfahrten</th><th class="num">Entfernung einfach</th></tr></thead>
          <tbody>
            {#each trips.groups as g (g.from + g.to)}
              <tr><td>{placeShort(g.to)}<span class="note from">von {placeShort(g.from)}</span></td><td class="num">{g.dates.length}</td><td class="num">{fmtKm(g.km)} km</td></tr>
            {/each}
            {#if trips.groups.length > 1}<tr class="tot"><td>Summe</td><td class="num">{tripCount}</td><td></td></tr>{/if}
          </tbody>
        </table>
      </div>
      <p class="note">Gezählt sind Tage, an denen die erste Fahrt von zu Hause zum Dienstsitz ging. Das ist für die Steuererklärung gedacht und
        nicht im Kilometergeld enthalten. Fahrten vom Kunden zum Dienstsitz zählen als Reisekosten.</p>
      <div class="row" style="margin-top:8px"><button class="sec" onclick={exportTrips}>Fahrten zum Dienstsitz {year} (PDF)</button></div>
    {:else if !app.settings.workplaces.some((w) => w.addr.trim())}
      <p class="note">Trage unter „Einstellungen“ deinen Dienstsitz ein, dann werden die Fahrten von zu Hause dorthin für die Steuer gezählt.</p>
    {:else if !trips.stale.length}
      <p class="note">In diesem Jahr ging noch keine erste Fahrt des Tages zum Dienstsitz.</p>
    {/if}
    {#if trips.stale.length}
      <p class="note err">Noch nicht mitgezählt, bitte öffnen und neu berechnen: {trips.stale.join('; ')}.</p>
    {/if}
  </section>

  <section class="card">
    <h2>Berichte und Export</h2>
    <div class="row">
      <label class="sr" for="mon">Monat</label>
      <select id="mon" value={month} onchange={(e) => (monthPick = e.currentTarget.value)}>
        {#each monthKeys as k (k)}<option value={k}>{monthName(k)}</option>{/each}
      </select>
      <button onclick={exportMonth}>Monatsreport (PDF)</button>
    </div>
    <div class="row" style="margin-top:8px">
      <button class="sec" onclick={exportYear}>Jahresübersicht {year} (PDF)</button>
      <button class="sec" onclick={exportCsv}>Alle Fahrten {year} (Excel/CSV)</button>
    </div>
    <p class="note">Beträge nach den Pauschalen, die am jeweiligen Tag galten – änderbar unter „Einstellungen“.</p>
    {#if status.text}<p class={["note", { err: status.err }]} role="status">{status.text}</p>{/if}
  </section>

  <section class="card">
    <h2>Gespeicherte Wochen</h2>
    <input bind:this={updInput} type="file" accept="application/pdf" class="sr" tabindex="-1" aria-hidden="true"
      onchange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) loadPdf(f, updateKey); }} />
    {#each weekKeys as k (k)}
      {const w = $derived(app.weeks[k])}
      <div class="wk">
        <div class="grow">
          <b>{w.label}</b>
          <span class="note">{fmtKm(w.total)} km · {longDaysLabel(w.days.filter((d) => d.gt8 && !d.noMeal).length)}</span>
        </div>
        <div class="row">
          {#if w.rows}<button class="ghost" aria-label="Bericht anzeigen: {w.label}" onclick={() => showReport(k)}>Bericht</button>{/if}
          {#if w.plan}<button class="ghost" aria-label="Woche öffnen: {w.label}" onclick={() => openWeek(k)}>Öffnen</button>{/if}
          <button class="ghost" aria-label="Mit neuem PDF aktualisieren: {w.label}" onclick={() => { updateKey = k; updInput?.click(); }}>Neues PDF</button>
          <button class="ghost danger" aria-label="Woche löschen: {w.label}" onclick={() => askDelete(k)}>Löschen</button>
        </div>
      </div>
    {/each}
  </section>
{/if}

<style>
  .from { display: block; margin: 0; }
  .head { margin-bottom: 4px; }
  .head h2 { margin: 0; }
  .wk { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; padding: 10px 0; border-top: 1px solid var(--line); }
  .wk .note { display: block; margin: 0; }
</style>

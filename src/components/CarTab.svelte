<script lang="ts">
  import { app, saveCar } from '../lib/state.svelte';
  import { allDays, years } from '../lib/stats';
  import { businessKm, carCost, costRows, perKm, type Car, type KmSource } from '../lib/carcost';
  import { fmtEur, fmtInt, fmtKm, fmtPerKm, isoToDe } from '../lib/format';
  import { shareFile } from '../lib/share';

  // Kategorische Farben in fester Reihenfolge, je Kostenart; Beschriftung immer dabei.
  const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'];

  const rows = $derived(allDays(app.weeks, app.settings));
  const thisYear = String(new Date().getFullYear());
  const yearList = $derived([...new Set([thisYear, ...years(rows)])].sort().reverse());
  let picked = $state('');
  const year = $derived(yearList.includes(picked) ? picked : (years(rows)[0] ?? thisYear));
  const yearRows = $derived(rows.filter((r) => r.iso.startsWith(year)));
  const hasHistory = $derived(yearRows.length > 0);

  const biz = $derived(businessKm(app.car, yearRows, year, app.settings.rates));
  const c = $derived(carCost(app.car, biz.km, biz.refund));
  const table = $derived(costRows(c));
  const pct = (a: number, t: number) => (t > 0 ? Math.round((a / t) * 100) : 0);

  const source = $derived.by(() => {
    if (app.car.kmSource === 'manuell' || !hasHistory) return 'eigene Angabe';
    const span = `${isoToDe(biz.from)}–${isoToDe(biz.to)}`;
    return app.car.kmSource === 'hochrechnung' && biz.factor !== 1 ? `Verlauf ${span}, aufs Jahr hochgerechnet` : `Verlauf ${span}`;
  });

  type NumKey = { [K in keyof Car]: Car[K] extends number ? K : never }[keyof Car];
  function setNum(key: NumKey, value: string) {
    const n = Number(value);
    if (value === '' || !Number.isFinite(n) || n < 0) return;
    app.car[key] = n;
    saveCar();
  }
  /** Leeres Feld beim Verlassen: 0. */
  function fixNum(key: NumKey, el: HTMLInputElement) {
    if (el.value === '') {
      app.car[key] = 0;
      el.value = '0';
      saveCar();
    }
  }
  function setSource(s: KmSource) {
    app.car.kmSource = s;
    saveCar();
  }

  // Ring: Bögen mit 2 px Abstand, beginnend oben.
  const R = 60, SW = 22, CIRC = 2 * Math.PI * R;
  const arcs = $derived.by(() => {
    const gap = c.items.filter((i) => i.amount > 0).length > 1 ? 2 : 0;
    let acc = 0;
    return c.items.map((it, i) => {
      const len = c.total > 0 ? (it.amount / c.total) * CIRC : 0;
      const a = { ...it, color: COLORS[i], dash: Math.max(0, len - gap), offset: -acc };
      acc += len;
      return a;
    });
  });

  let status = $state({ text: '', err: false });
  async function exportPdf() {
    status = { text: '', err: false };
    try {
      const { carPdf } = await import('../lib/reports');
      const name = (app.car.name || 'Auto').replace(/[^\p{L}\p{N}]+/gu, '-');
      await shareFile(carPdf($state.snapshot(app.car), c, year, source), `Autokosten-${name}-${year}.pdf`, 'application/pdf');
    } catch (e) {
      status = { text: 'Export fehlgeschlagen: ' + (e as Error).message, err: true };
    }
  }
</script>

{#snippet num(key: NumKey, label: string, unit: string, step = 1)}
  <div class="f">
    <label for="car-{key}">{label} <small>{unit}</small></label>
    <input id="car-{key}" type="number" inputmode="decimal" min="0" {step} value={app.car[key]}
      oninput={(e) => setNum(key, e.currentTarget.value)} onchange={(e) => fixNum(key, e.currentTarget)} />
  </div>
{/snippet}

{#snippet bar(label: string, a: number, b: number, la: string, lb: string, unit: (n: number) => string)}
  {const t = $derived(a + b)}
  <h3>{label}</h3>
  <div class="bar" role="img" aria-label="{la} {pct(a, t)} %, {lb} {t > 0 ? 100 - pct(a, t) : 0} %">
    {#if t > 0}
      {#if a > 0}<div style="flex:{a};background:{COLORS[0]}" title="{la}: {unit(a)}"></div>{/if}
      {#if b > 0}<div style="flex:{b};background:{COLORS[1]}" title="{lb}: {unit(b)}"></div>{/if}
    {/if}
  </div>
  <div class="leg">
    <span><i style="background:{COLORS[0]}"></i>{la} {pct(a, t)} % · {unit(a)}</span>
    <span><i style="background:{COLORS[1]}"></i>{lb} {t > 0 ? 100 - pct(a, t) : 0} % · {unit(b)}</span>
  </div>
{/snippet}

<section class="card">
  <div class="row head">
    <h2 class="grow">Autokosten pro Kilometer</h2>
    <label class="sr" for="car-year">Jahr</label>
    <select id="car-year" value={year} onchange={(e) => (picked = e.currentTarget.value)}>
      {#each yearList as y (y)}<option value={y}>{y}</option>{/each}
    </select>
  </div>
  <div class="tiles six">
    <div class="tile acc"><b>{fmtPerKm(perKm(c, c.total))}</b><span>Vollkosten pro km</span></div>
    <div class="tile"><b>{fmtPerKm(perKm(c, c.fixed))}</b><span>Fixkosten pro km</span></div>
    <div class="tile"><b>{fmtPerKm(perKm(c, c.variable))}</b><span>Variable Kosten pro km</span></div>
    <div class="tile"><b>{fmtEur(c.total)}</b><span>Kosten pro Jahr</span></div>
    <div class="tile"><b>{fmtEur(c.refund)}</b><span>Erstattung dienstlich</span></div>
    <div class={['tile', c.result >= 0 ? 'good' : 'bad']}>
      <b>{c.result > 0 ? '+' : ''}{fmtEur(c.result)}</b>
      <span>{c.result >= 0 ? '▲ Überschuss' : '▼ Fehlbetrag'} der Dienstfahrten</span>
    </div>
  </div>
  <p class="note">
    Dienstfahrten kosten dich <b>{fmtEur(c.businessCost)}</b> ({fmtInt(c.kmBusiness)} km × {fmtPerKm(perKm(c, c.total))}),
    erstattet werden <b>{fmtEur(c.refund)}</b>.
  </p>
</section>

<div class="grid2">
  <section class="card">
    <h2>Angaben</h2>
    <div class="f">
      <label for="car-name">Fahrzeug</label>
      <input id="car-name" type="text" value={app.car.name} oninput={(e) => { app.car.name = e.currentTarget.value; saveCar(); }} />
    </div>

    <h3>Dienstliche Kilometer</h3>
    {#if hasHistory}
      <div class="seg" role="radiogroup" aria-label="Dienstliche Kilometer">
        {#each [['hochrechnung', 'Hochgerechnet'], ['verlauf', 'Nur Verlauf'], ['manuell', 'Eigene Angabe']] as [id, text] (id)}
          <button role="radio" aria-checked={app.car.kmSource === id} class={{ on: app.car.kmSource === id }} onclick={() => setSource(id as KmSource)}>{text}</button>
        {/each}
      </div>
      {#if app.car.kmSource !== 'manuell'}
        <p class="note">
          Im Verlauf {isoToDe(biz.from)}–{isoToDe(biz.to)}: <b>{fmtKm(yearRows.reduce((a, r) => a + r.km, 0))} km</b>.
          {#if app.car.kmSource === 'hochrechnung' && biz.factor !== 1}
            Aufs ganze Jahr hochgerechnet: <b>{fmtInt(biz.km)} km</b>, Erstattung nach den Pauschalen der jeweiligen Tage.
          {:else if biz.factor === 1 && app.car.kmSource === 'hochrechnung'}
            Das Jahr ist vollständig erfasst.
          {:else}
            Versicherung, Steuer und Abschreibung gelten fürs ganze Jahr – bei einem unvollständigen Jahr wirken die Kosten pro km zu hoch.
          {/if}
        </p>
      {/if}
    {:else}
      <p class="note">Für {year} ist noch keine Woche im Verlauf. Bis dahin gilt deine eigene Angabe.</p>
    {/if}
    {#if app.car.kmSource === 'manuell' || !hasHistory}
      {@render num('kmBusiness', 'Dienstlich gefahren', 'km/Jahr', 100)}
      <p class="note">Erstattung mit {fmtPerKm(c.kmBusiness > 0 ? c.refund / c.kmBusiness : 0)} je km (Pauschale aus den Einstellungen).</p>
    {/if}
    {@render num('kmPrivate', 'Privat gefahren', 'km/Jahr', 100)}

    <h3>Fixkosten</h3>
    {@render num('price', 'Kaufpreis', '€', 100)}
    {@render num('residual', 'Restwert nach Nutzung', '€', 100)}
    {@render num('years', 'Nutzungsdauer', 'Jahre', 0.5)}
    {@render num('insurance', 'Versicherung', '€/Jahr')}
    {@render num('tax', 'Kfz-Steuer', '€/Jahr')}

    <h3>Variable Kosten</h3>
    {@render num('consumption', 'Verbrauch', 'l/100 km', 0.1)}
    {@render num('fuelPrice', 'Spritpreis', '€/l', 0.01)}
    {@render num('maintenance', 'Wartung & Reparatur', '€/Jahr')}
    <p class="note">Wird automatisch auf diesem Gerät gespeichert und ist in der Datensicherung enthalten.</p>
  </section>

  <section class="card">
    <h2>Kostenaufteilung</h2>
    <div class="donut">
      <svg viewBox="0 0 160 160" role="img" aria-label="Kosten pro Jahr nach Kostenart">
        {#if c.total > 0}
          {#each arcs as a (a.label)}
            {#if a.dash > 0}
              <circle cx="80" cy="80" r={R} fill="none" stroke={a.color} stroke-width={SW} stroke-dasharray="{a.dash} {CIRC}" stroke-dashoffset={a.offset} transform="rotate(-90 80 80)">
                <title>{a.label}: {fmtEur(a.amount)} ({pct(a.amount, c.total)} %)</title>
              </circle>
            {/if}
          {/each}
        {:else}
          <circle cx="80" cy="80" r={R} fill="none" stroke="var(--line)" stroke-width={SW} />
        {/if}
        <text x="80" y="78" text-anchor="middle" font-size="15" font-weight="700" fill="var(--ink)">{fmtInt(c.total)} €</text>
        <text x="80" y="95" text-anchor="middle" font-size="10" fill="var(--mut)">pro Jahr</text>
      </svg>
      <ul class="leg col">
        {#each arcs as a (a.label)}
          <li><i style="background:{a.color}"></i><span class="grow">{a.label}</span><b>{pct(a.amount, c.total)} %</b></li>
        {/each}
      </ul>
    </div>
    {@render bar('Fix vs. variabel', c.fixed, c.variable, 'Fix', 'Variabel', fmtEur)}
    {@render bar('Dienstlich vs. privat', c.kmBusiness, c.kmPrivate, 'Dienstlich', 'Privat', (n) => fmtInt(n) + ' km')}
  </section>
</div>

<section class="card">
  <h2>Auswertung {year}</h2>
  <div class="tw">
    <table>
      <thead><tr><th>Kostenart</th><th class="num">€/Jahr</th><th class="num">€/km</th><th class="num">Dienstlich</th><th class="num">Privat</th></tr></thead>
      <tbody>
        {#each table as r, i (r.label)}
          <tr class={{ sum: r.sum, tot: i === table.length - 1 }}>
            <td>{r.label}</td>
            <td class="num">{fmtEur(r.amount)}</td>
            <td class="num">{fmtPerKm(perKm(c, r.amount))}</td>
            <td class="num">{fmtEur(r.amount * c.share)}</td>
            <td class="num">{fmtEur(r.amount * (1 - c.share))}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="note">
    Ergebnis: Erstattung {fmtEur(c.refund)} minus Kosten der Dienstfahrten {fmtEur(c.businessCost)} =
    <b class={c.result >= 0 ? 'ok' : 'err'}>{c.result > 0 ? '+' : ''}{fmtEur(c.result)}</b>.
    Variable Kosten werden nach gefahrenen km, Fixkosten nach dem km-Anteil auf dienstlich und privat verteilt.
    Die steuerliche Behandlung bitte bei Bedarf separat prüfen.
  </p>
  <div class="row" style="margin-top:12px"><button onclick={exportPdf}>Autokosten {year} (PDF)</button></div>
  {#if status.text}<p class={['note', { err: status.err }]} role="status">{status.text}</p>{/if}
</section>

<style>
  .head { margin-bottom: 4px; }
  .head h2 { margin: 0; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 0 16px; align-items: start; }
  @media (max-width: 700px) { .grid2 { grid-template-columns: 1fr; } }
  h3 { margin: 22px 0 10px; font-size: .95rem; }
  .f { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 8px 0; }
  .f label { margin: 0; color: var(--ink); font-size: .9rem; }
  .f label small { color: var(--mut); margin-left: 2px; }
  .f input { width: 120px; flex: none; padding: 8px 12px; text-align: right; font-variant-numeric: tabular-nums; }
  /* Ohne Pfeiltasten: die überdecken sonst die Zahl. */
  .f input[type=number] { appearance: textfield; -moz-appearance: textfield; }
  .f input::-webkit-inner-spin-button, .f input::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
  #car-name { width: 180px; text-align: left; }
  .seg { display: flex; background: var(--bg); border-radius: 9px; padding: 3px; gap: 2px; margin: 0 0 6px; }
  .seg button { flex: 1; background: none; color: var(--mut); font-weight: 600; font-size: .85rem; padding: 7px 6px; min-height: 36px; border-radius: 7px; }
  .seg button.on { background: var(--card); color: var(--acc); box-shadow: var(--shadow); }
  .six { grid-template-columns: repeat(3, 1fr); }
  @media (max-width: 520px) { .six { grid-template-columns: repeat(2, 1fr); } }
  .tile.good { background: var(--ok-bg); color: var(--ok); }
  .tile.bad { background: var(--err-bg); color: var(--err); }
  .tile.good span, .tile.bad span { color: inherit; }
  .ok { color: var(--ok); }
  .donut { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; justify-content: center; margin-bottom: 8px; }
  .donut svg { width: 170px; height: 170px; }
  .leg { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: .85rem; color: var(--ink); margin: 0 0 6px; padding: 0; list-style: none; }
  .leg.col { flex-direction: column; min-width: 190px; }
  .leg li { display: flex; align-items: center; gap: 8px; }
  .leg i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
  .leg li i { margin: 0; }
  .bar { display: flex; gap: 2px; height: 22px; border-radius: 6px; overflow: hidden; margin: 8px 0 6px; background: var(--bg); }
  .bar div:first-child { border-radius: 6px 0 0 6px; }
  .bar div:last-child { border-radius: 0 6px 6px 0; }
  .bar div:only-child { border-radius: 6px; }
  tr.sum td { font-weight: 700; background: var(--bg); }
</style>

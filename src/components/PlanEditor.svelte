<script lang="ts">
  import { app, calc } from '../lib/state.svelte';
  import { hasStreet } from '../lib/parser';
  import { fmtMinutes } from '../lib/format';
  import { tick } from 'svelte';

  async function addStop(di: number) {
    app.days[di].stops.push('');
    await tick();
    const inputs = document.querySelectorAll<HTMLInputElement>(`[data-day="${di}"] input[type=text]`);
    inputs[inputs.length - 1]?.focus();
  }
  const custom = $derived(
    (!!app.planStart.trim() && app.planStart.trim() !== app.settings.start.trim()) ||
      (!!app.planEnd.trim() && app.planEnd.trim() !== app.settings.end.trim()),
  );
  function useDefault() {
    app.planStart = app.settings.start;
    app.planEnd = app.settings.end;
  }
  const missing = $derived(app.days.reduce((n, d) => n + d.stops.filter((s) => s.trim() && !hasStreet(s)).length, 0));
</script>

<section class="card no-print">
  <h2>Erkannte Einsatzorte</h2>
  <p class="note">Prüfe die Adressen und korrigiere sie bei Bedarf. Direkt aufeinanderfolgende gleiche Adressen zählen nur einmal.
    „&gt; 8 Std“ wird aus den Dienstzeiten vorgeschlagen – bitte kontrollieren.</p>

  <datalist id="book">
    {#each app.book as a (a)}<option value={a}></option>{/each}
  </datalist>

  <div class={['route', { custom }]}>
    <div>
      <label for="plan-start">Start dieser Woche</label>
      <input id="plan-start" type="text" list="book" placeholder={app.settings.start || 'Straße Nr., PLZ Ort'} bind:value={app.planStart} />
    </div>
    <div>
      <label for="plan-end">Ende dieser Woche</label>
      <input id="plan-end" type="text" list="book" placeholder={app.settings.end || 'Straße Nr., PLZ Ort'} bind:value={app.planEnd} />
    </div>
    {#if custom}
      <p class="note">Weicht von den Einstellungen ab und gilt nur für diese Woche.
        {#if app.settings.start || app.settings.end}<button class="ghost" onclick={useDefault}>Standard übernehmen</button>{/if}</p>
    {:else if !app.settings.start && !app.settings.end}
      <p class="note">Wird nach der Berechnung auch als Standard in den Einstellungen gespeichert.</p>
    {/if}
  </div>

  {#each app.days as d, di (d.iso)}
    <div class="day" data-day={di}>
      <div class="dh">
        <h3>{d.label}</h3>
        {#if d.shift}<span class="shift" title="Aus dem Dienstplan erkannt">{d.shift.start}–{d.shift.end} · {fmtMinutes(d.shift.minutes)} Std</span>{/if}
        <label class="chk"><input type="checkbox" bind:checked={d.gt8} /> &gt; 8 Std</label>
      </div>
      {#if !d.stops.length}<p class="note">Keine Adresse an diesem Tag, wird nicht berechnet.</p>{/if}
      {#each d.stops as _, si (si)}
        {const bad = $derived(!!d.stops[si].trim() && !hasStreet(d.stops[si]))}
        <div class="stop">
          <span class="n" aria-hidden="true">{si + 1}</span>
          <input type="text" list="book" class={{ bad }} bind:value={d.stops[si]} aria-label="{d.label} Einsatzort {si + 1}" aria-invalid={bad} />
          <button class="ghost" aria-label="{d.label} Einsatzort {si + 1} entfernen" onclick={() => d.stops.splice(si, 1)}>✕</button>
        </div>
        {#if bad}<p class="warn">Keine Straße erkannt. Bitte ergänzen, sonst wird zur Ortsmitte gerechnet.</p>{/if}
      {/each}
      <button class="ghost add" onclick={() => addStop(di)}>+ Adresse hinzufügen</button>
    </div>
  {/each}

  <div class="actions">
    <button onclick={calc} disabled={app.busy}>{app.busy ? 'Berechne …' : 'Kilometer berechnen'}</button>
    {#if missing}<span class="note err">{missing} ohne Straße</span>{/if}
    {#if app.busy || app.msg.text.startsWith('Berechne')}<span class={["note", { err: app.msg.err }]}>{app.msg.text}</span>{/if}
  </div>
</section>

<style>
  .route { display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px; margin: 4px 0 14px; padding: 4px 12px 10px; border-radius: 10px; background: var(--bg); }
  .route label { margin-top: 6px; }
  .route .note { grid-column: 1 / -1; margin: 8px 0 0; display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px; }
  @media (max-width: 560px) { .route { grid-template-columns: 1fr; } }
  .route.custom { background: #fff8e8; outline: 1px solid #f0d9a8; }
  .day { border-top: 1px solid var(--line); padding: 12px 0 6px; }
  .dh { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 6px; }
  .dh h3 { flex: 1 1 auto; }
  .shift { font-size: .8rem; color: var(--mut); background: var(--bg); border-radius: 99px; padding: 2px 9px; }
  .chk { display: flex; align-items: center; gap: 8px; margin: 0; color: var(--ink); font-size: .95rem; cursor: pointer; }
  .chk input { width: 22px; height: 22px; accent-color: var(--acc); }
  .stop { display: flex; gap: 6px; align-items: center; margin: 5px 0; }
  .n { width: 24px; height: 24px; flex: none; border-radius: 50%; background: var(--acc-2); color: var(--acc); font-size: .75rem; font-weight: 700; display: grid; place-items: center; }
  input.bad { border-color: var(--err); background: var(--err-bg); }
  .warn { color: var(--err); font-size: .82rem; margin: -2px 0 6px 30px; }
  .add { margin-left: 24px; }
  .actions { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; border-top: 1px solid var(--line); padding-top: 14px; }
</style>

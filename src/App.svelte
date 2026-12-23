<script lang="ts">
  import { useRegisterSW } from 'virtual:pwa-register/svelte';
  import { app, type Tab } from './lib/state.svelte';
  import WeekTab from './components/WeekTab.svelte';
  import HistoryTab from './components/HistoryTab.svelte';
  import SettingsTab from './components/SettingsTab.svelte';
  import CarTab from './components/CarTab.svelte';

  const { offlineReady, needRefresh, updateServiceWorker } = useRegisterSW();

  const tabs: { id: Tab; label: string }[] = [
    { id: 'woche', label: 'Woche' },
    { id: 'verlauf', label: 'Verlauf' },
    { id: 'auto', label: 'Auto' },
    { id: 'einstellungen', label: 'Einstellungen' },
  ];
  const weekCount = $derived(Object.keys(app.weeks).length);
</script>

<header class="no-print">
  <div class="bar">
    <h1><span class="logo" aria-hidden="true">km</span> Dienstplan-Kilometer</h1>
    <nav aria-label="Bereiche">
      {#each tabs as t (t.id)}
        <button class={["tab", { active: app.tab === t.id }]} aria-current={app.tab === t.id ? 'page' : undefined} onclick={() => (app.tab = t.id)}>
          {t.label}{#if t.id === 'verlauf' && weekCount}<span class="badge">{weekCount}</span>{/if}
        </button>
      {/each}
    </nav>
  </div>
</header>

<main>
  {#if app.storageError}
    <div class="card alert" role="alert">{app.storageError}</div>
  {/if}
  {#if $needRefresh}
    <div class="card toast no-print" role="status">
      <span class="grow">Eine neue Version ist verfügbar.</span>
      <button onclick={() => updateServiceWorker(true)}>Neu laden</button>
    </div>
  {:else if $offlineReady}
    <div class="card toast no-print" role="status">
      <span class="grow">Die App ist jetzt auch offline startklar.</span>
      <button class="ghost" onclick={() => offlineReady.set(false)}>OK</button>
    </div>
  {/if}

  {#if !app.ready}
    <p class="note">Lade …</p>
  {:else if app.tab === 'woche'}
    <WeekTab />
  {:else if app.tab === 'verlauf'}
    <HistoryTab />
  {:else if app.tab === 'auto'}
    <CarTab />
  {:else}
    <SettingsTab />
  {/if}
</main>

<style>
  header { position: sticky; top: 0; z-index: 1000; background: rgb(243 246 245 / 92%); backdrop-filter: blur(8px); border-bottom: 1px solid var(--line); padding-top: env(safe-area-inset-top); }
  .bar { max-width: 900px; margin: 0 auto; padding: 10px 16px 0; }
  h1 { font-size: 1.2rem; margin: 0 0 8px; display: flex; align-items: center; gap: 8px; }
  .logo { background: var(--acc); color: #fff; border-radius: 7px; font-size: .8rem; padding: 3px 6px; font-weight: 800; }
  nav { display: flex; gap: 4px; overflow-x: auto; }
  .tab { background: none; color: var(--mut); border-radius: 0; border-bottom: 3px solid transparent; padding: 8px 12px; min-height: 40px; }
  .tab.active { color: var(--acc); border-bottom-color: var(--acc); }
  .badge { background: var(--acc-2); color: var(--acc); border-radius: 99px; font-size: .75rem; padding: 0 7px; }
  @media (max-width: 420px) {
    nav { gap: 0; justify-content: space-between; }
    .tab { padding: 8px 5px; font-size: .92rem; }
    .badge { padding: 0 5px; }
  }
  main { max-width: 900px; margin: 0 auto; padding: 16px 16px calc(60px + env(safe-area-inset-bottom)); }
  .alert { background: var(--err-bg); border-color: var(--err); color: var(--err); }
  .toast { display: flex; align-items: center; gap: 10px; padding: 10px 14px; }
</style>

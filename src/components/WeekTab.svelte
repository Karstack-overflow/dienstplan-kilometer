<script lang="ts">
  import { app, loadPdfs } from '../lib/state.svelte';
  import PlanEditor from './PlanEditor.svelte';
  import WeekReport from './WeekReport.svelte';

  let dragging = $state(false);
  let input: HTMLInputElement;

  function pick(files: FileList | null | undefined) {
    loadPdfs([...(files ?? [])].filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)));
  }
</script>

<section class="card no-print">
  <h2>Dienstplan einlesen</h2>
  <div
    class={["drop", { dragging }]}
    role="presentation"
    ondragover={(e) => { e.preventDefault(); dragging = true; }}
    ondragleave={() => (dragging = false)}
    ondrop={(e) => { e.preventDefault(); dragging = false; pick(e.dataTransfer?.files); }}
  >
    <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zm0 2.5L17.5 8H14zM12 18l-4-4h3v-4h2v4h3z"/></svg>
    <button onclick={() => input.click()} disabled={app.busy}>PDFs auswählen</button>
    <span class="note">oder hierher ziehen. Mehrere auf einmal werden direkt berechnet.</span>
    <input bind:this={input} type="file" multiple accept="application/pdf" class="sr" tabindex="-1" aria-hidden="true"
      onchange={(e) => { pick(e.currentTarget.files); e.currentTarget.value = ''; }} />
  </div>
  <p class={["note", { err: app.msg.err }]} role="status" aria-live="polite">{app.msg.text}</p>
  {#if app.msg.list.length}
    <ul class="notes">{#each app.msg.list as n, i (i)}<li>{n}</li>{/each}</ul>
  {/if}
</section>

{#if app.reportKey && app.weeks[app.reportKey]}
  <WeekReport key={app.reportKey} />
{/if}

{#if app.days.length}
  <PlanEditor />
{/if}

<style>
  .notes { margin: 6px 0 0; padding-left: 20px; font-size: .88rem; color: var(--mut); overflow-wrap: anywhere; }
  .drop .note { text-align: center; }
  .drop { border: 2px dashed var(--line); border-radius: 10px; padding: 20px; display: flex; flex-direction: column; align-items: center; gap: 8px; color: var(--acc); transition: background .15s; }
  .drop.dragging { background: var(--acc-2); border-color: var(--acc); }
</style>

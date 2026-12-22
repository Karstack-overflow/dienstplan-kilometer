<script lang="ts">
  import { app, checkAll, removeFromBook, updateAddress } from '../lib/state.svelte';
  import { hasStreet } from '../lib/parser';

  let edit = $state<{ old: string; addr: string; name: string } | null>(null);
  let msg = $state({ text: '', err: false });
  const locked = $derived(!!app.checking || app.busy);
  const open = $derived(app.book.filter((e) => e.checked !== 'ok').length);

  async function save() {
    if (!edit) return;
    const { old, addr, name } = edit;
    if (!hasStreet(addr) || !/\d{5}\s+\S/.test(addr)) {
      msg = { text: 'Bitte als „Straße Nr., PLZ Ort“ eintragen.', err: true };
      return;
    }
    edit = null;
    msg = { text: '', err: false };
    await updateAddress(old, addr, name);
  }
  async function check() {
    const ok = await checkAll();
    msg = ok
      ? { text: open ? `Fertig. ${open} nicht bestätigt – bitte ansehen.` : 'Fertig. Alle Adressen sind bestätigt.', err: false }
      : { text: 'Die Adresssuche ist gerade nicht erreichbar. Bitte später erneut versuchen.', err: true };
  }
</script>

<section class="card">
  <details>
    <summary><h2>Adressbuch ({app.book.length})</h2></summary>
    {#if app.book.length}
      <p class="note">Namen kommen aus dem Dienstplan und erscheinen in Plan und Berichten. Änderst du eine Adresse, nutzen neu eingelesene
        Pläne deine Korrektur. Gespeicherte Wochen behalten ihre Kilometer, bis du sie neu berechnest.</p>
      <div class="row" style="margin:10px 0">
        <button class="sec" onclick={check} disabled={locked || !open}>Adressen prüfen</button>
        <span class={['note', { err: msg.err }]} role="status">{app.checking || msg.text}</span>
      </div>
    {/if}
    {#each app.book as e (e.addr)}
      {#if edit?.old === e.addr}
        <form class="form" onsubmit={(ev) => { ev.preventDefault(); save(); }}>
          <label for="bk-name">Name</label>
          <input id="bk-name" type="text" placeholder="z. B. Werkstatt" bind:value={edit.name} />
          <label for="bk-addr">Adresse</label>
          <input id="bk-addr" type="text" placeholder="Straße Nr., PLZ Ort" bind:value={edit.addr} />
          <div class="row" style="margin-top:10px">
            <button disabled={locked}>Speichern</button>
            <button type="button" class="ghost" onclick={() => { edit = null; msg = { text: '', err: false }; }}>Abbrechen</button>
          </div>
        </form>
      {:else}
        <div class="bk">
          <div class="grow">
            {#if e.name}<b>{e.name}</b>{/if}
            <span>{e.addr}</span>
            <span class={['state', e.checked]}>{e.checked === 'ok' ? '✓ bestätigt' : e.checked === 'no' ? '! nicht bestätigt' : 'noch nicht geprüft'}</span>
          </div>
          <button class="ghost" disabled={locked} aria-label="{e.addr} bearbeiten" onclick={() => (edit = { old: e.addr, addr: e.addr, name: e.name ?? '' })}>Bearbeiten</button>
          <button class="ghost danger" disabled={locked} aria-label="{e.addr} löschen" onclick={() => removeFromBook(e.addr)}>Löschen</button>
        </div>
      {/if}
    {:else}
      <p class="note">Noch keine Adressen gespeichert. Sie werden nach einer Berechnung automatisch abgelegt und beim Tippen vorgeschlagen.</p>
    {/each}
    {#if app.book.length}
      <p class="note">„Bestätigt“ heißt: Straße, Hausnummer und PLZ stehen so in OpenStreetMap, die amtliche Schreibweise wurde übernommen.
        „Nicht bestätigt“ kann trotzdem stimmen, weil dort nicht jede Hausnummer erfasst ist.</p>
    {/if}
  </details>
</section>

<style>
  summary { cursor: pointer; }
  summary h2 { display: inline; }
  .bk { display: flex; align-items: center; gap: 4px; border-top: 1px solid var(--line); padding: 8px 0; }
  .bk .grow { flex: 1 1 0; min-width: 0; overflow-wrap: anywhere; }
  .bk b, .bk span { display: block; }
  .bk .state { font-size: .8rem; color: var(--mut); }
  .bk .state.ok { color: var(--ok); }
  .bk .state.no { color: var(--warn); }
  @media (max-width: 560px) {
    .bk { flex-wrap: wrap; }
    .bk .grow { flex-basis: 100%; }
    .bk button { padding-left: 0; margin-right: 14px; }
  }
  .form { border-top: 1px solid var(--line); padding: 8px 0 14px; }
</style>

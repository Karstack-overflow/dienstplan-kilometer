<script lang="ts">
  import { MONTHS_SHORT, fmtKm } from '../lib/format';
  import type { MonthStats } from '../lib/stats';

  let { year, months }: { year: string; months: Record<string, MonthStats> } = $props();
  const W = 600, H = 260, L = 44, B = 28, T = 22, ph = H - B - T, bw = (W - L - 8) / 12;
  const vals = $derived(MONTHS_SHORT.map((_, i) => months[`${year}-${String(i + 1).padStart(2, '0')}`]?.km ?? 0));
  const scale = $derived.by(() => {
    const max = Math.max(...vals, 10);
    const step = [10, 20, 50, 100, 200, 500, 1000, 2000].find((x) => max / x <= 5) ?? 5000;
    return { step, top: Math.ceil(max / step) * step };
  });
  const ticks = $derived(Array.from({ length: scale.top / scale.step + 1 }, (_, i) => i * scale.step));
</script>

<svg viewBox="0 0 {W} {H}" role="img" aria-label="Gefahrene Kilometer pro Monat im Jahr {year}">
  {#each ticks as v (v)}
    {const y = $derived(T + ph - (v / scale.top) * ph)}
    <line x1={L} x2={W - 8} y1={y} y2={y} stroke="#d6dfdd" />
    <text x={L - 6} y={y + 4} text-anchor="end" font-size="11" fill="#5d6b70">{v}</text>
  {/each}
  <text x="4" y="12" font-size="11" fill="#5d6b70">km</text>
  {#each vals as v, i (i)}
    {const x = $derived(L + i * bw + bw * 0.15)}
    {const h = $derived((v / scale.top) * ph)}
    {#if v > 0}
      <rect {x} y={T + ph - h} width={bw * 0.7} height={h} rx="4" fill="#0b6b5c"><title>{MONTHS_SHORT[i]}: {fmtKm(v)} km</title></rect>
      <text x={x + bw * 0.35} y={T + ph - h - 5} text-anchor="middle" font-size="10" fill="#1d2a2e">{Math.round(v)}</text>
    {/if}
    <text x={x + bw * 0.35} y={H - 8} text-anchor="middle" font-size="11" fill="#5d6b70">{MONTHS_SHORT[i]}</text>
  {/each}
</svg>

<style>
  svg { width: 100%; height: auto; display: block; }
</style>

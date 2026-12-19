<script lang="ts">
  import { onMount } from 'svelte';
  import 'leaflet/dist/leaflet.css';
  import { routeCache } from '../lib/db';
  import { decodePolyline, geocode, leg } from '../lib/routing';

  let { legs }: { legs: [string, string][] } = $props();
  let el: HTMLDivElement;
  let error = $state('');

  onMount(() => {
    let map: import('leaflet').Map | undefined;
    let cancelled = false;
    (async () => {
      try {
        const L = (await import('leaflet')).default;
        if (cancelled) return;
        map = L.map(el, { scrollWheelZoom: false });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);
        const bounds = L.latLngBounds([]);
        const stops = [legs[0]?.[0], ...legs.map((l) => l[1])].filter(Boolean);
        for (const [a, b] of legs) {
          const { line } = await leg(a, b, routeCache, true);
          if (cancelled) return;
          if (line) {
            const pts = decodePolyline(line);
            L.polyline(pts, { color: '#0b6b5c', weight: 5, opacity: 0.8 }).addTo(map);
            pts.forEach((p) => bounds.extend(p));
          }
        }
        for (const [i, a] of stops.entries()) {
          const [lon, lat] = await geocode(a, routeCache);
          if (cancelled) return;
          const last = i === stops.length - 1 && i > 0;
          const label = i === 0 ? 'S' : last ? 'E' : String(i);
          L.marker([lat, lon], {
            icon: L.divIcon({ className: 'pin', html: `<span>${label}</span>`, iconSize: [26, 26] }),
            title: a,
          }).addTo(map).bindPopup(a.replace(/</g, '&lt;'));
          bounds.extend([lat, lon]);
        }
        if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24] });
        else map.setView([51.2, 10.4], 6);
      } catch (e) {
        error = 'Karte nicht verfügbar: ' + (e as Error).message;
      }
    })();
    return () => {
      cancelled = true;
      map?.remove();
    };
  });
</script>

<div class="map" bind:this={el} role="img" aria-label="Karte der Tagesroute"></div>
{#if error}<p class="note err">{error}</p>{/if}

<style>
  .map { height: 320px; border-radius: 10px; overflow: hidden; border: 1px solid var(--line); background: #e8eeec; }
  :global(.pin) { background: var(--acc); color: #fff; border: 2px solid #fff; border-radius: 50%; display: grid; place-items: center; font: 700 12px system-ui; box-shadow: 0 1px 4px rgb(0 0 0 / 30%); }
</style>

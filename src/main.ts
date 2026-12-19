import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { init } from './lib/state.svelte';

// Caches der alten Version (vor dem Umbau) entfernen.
if ('caches' in self) {
  caches.keys().then((keys) => keys.filter((k) => k.startsWith('dienstplan-kilometer:')).forEach((k) => caches.delete(k))).catch(() => {});
}

init();
export default mount(App, { target: document.getElementById('app')! });

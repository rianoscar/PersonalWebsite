// The interactive studio: Kuri's movement, input, and the link between areas and the page.
import { free, nearest, ROOM, stations } from './navigation.js';
import { createScene } from './scene.js';
import { createZoom } from './zoom.js';

const moves = { KeyW: [-1, -1], ArrowUp: [-1, -1], KeyS: [1, 1], ArrowDown: [1, 1], KeyA: [-1, 1], ArrowLeft: [-1, 1], KeyD: [1, -1], ArrowRight: [1, -1] };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

// onOpen(id) and onClose() ask the page to change its panel. onFrame reports what to label.
export async function createStudio(canvas, { onOpen, onClose, onFrame, onZoom, onFailure }) {
  const scene = await createScene(canvas), { kuri } = scene, { signal } = new AbortController(), keys = new Set();
  let near = null, hovered = null, opened = null, arrival = null, calm = 0, reaction = 0, hint = null;
  const blocked = () => Boolean(document.querySelector('dialog[open]'));

  function visit(station) {
    calm = 0; arrival = kuri.walkTo(station.at) ? station : null;
    if (!arrival) kuri.greet(station);
  }
  function answer() {
    calm = 0; kuri.path = []; arrival = null; kuri.faceFront();
    if (reaction++ % 2) { kuri.cheer(1); kuri.express('delighted', 1.4); } else kuri.wave();
  }
  function tap(x, y) {
    const { station, self, floor } = scene.pick(x, y); calm = 0;
    if (station) { onOpen(station.id); return; }
    if (opened) { onClose(); return; }
    if (self) { answer(); return; }
    if (floor && floor[0] > 0 && floor[1] > 0 && floor[0] < ROOM.w && floor[1] < ROOM.d) { arrival = null; kuri.walkTo(floor); }
  }
  const zoom = createZoom({ scene, canvas, signal, enabled: () => !opened, tap });
  scene.onZoom = onZoom;

  addEventListener('keydown', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || blocked()) return;
    if (opened) { if (event.key === 'Escape') onClose(); return; }
    if (zoom.key(event)) return;
    if (moves[event.code]) { event.preventDefault(); keys.add(event.code); return; }
    if (near && !event.repeat && (event.code === 'KeyE' || (event.target === canvas && (event.key === 'Enter' || event.key === ' ')))) { event.preventDefault(); onOpen(near.id); }
  }, { signal });
  addEventListener('keyup', event => keys.delete(event.code), { signal });
  addEventListener('blur', () => keys.clear(), { signal });
  canvas.addEventListener('pointermove', event => {
    if (zoom.dragging) { hovered = null; canvas.style.cursor = 'grabbing'; return; }
    if (event.pointerType !== 'mouse') return;
    const { station, self } = scene.pick(event.clientX, event.clientY); hovered = station;
    canvas.style.cursor = station || self ? 'pointer' : '';
  }, { signal });
  canvas.addEventListener('pointerleave', () => { hovered = null; }, { signal });
  canvas.addEventListener('webglcontextlost', () => { scene.stop(); onFailure(); }, { signal });

  // Left alone, Kuri has a look around.
  function wander() {
    calm = 0; const stop = stations[Math.floor(Math.random() * stations.length)];
    if (Math.random() < .35) { kuri.faceFront(); kuri.perform('stretch'); } else visit(stop);
  }

  scene.start(dt => {
    let x = 0, z = 0;
    for (const key of keys) { x += moves[key][0]; z += moves[key][1]; }
    const steered = Boolean(x || z);
    if (steered) { arrival = null; calm = 0; }
    kuri.update(dt, steered ? [x, z] : null);
    if (arrival && !kuri.path.length) { kuri.greet(arrival); arrival = null; }
    calm = kuri.path.length ? 0 : calm + dt;
    if (kuri.name === 'stretch' && calm > 3.4) kuri.faceFront();
    if (!opened && !reduced.matches && !blocked() && calm > 14) wander();
    if (!kuri.path.length) near = nearest(kuri.x, kuri.z); else near = null;
    kuri.glanceAt(kuri.path.length ? null : hovered);
    scene.follow = steered || Boolean(kuri.path.length);
    const active = opened ?? hint ?? hovered ?? near;
    scene.highlight(active?.id ?? null);
    onFrame({ active: active?.id ?? null, near: near?.id ?? null, place: id => { const { hit: [hx, hy, hz, w, h, d], lift = 0 } = stations.find(station => station.id === id); return scene.toScreen(hx + w / 2, hy + h + .12 + lift, hz + d / 2); } });
  });
  if (!reduced.matches) setTimeout(() => { if (!kuri.path.length) kuri.wave(); }, 500);

  return {
    show(id) {
      opened = stations.find(station => station.id === id) ?? null; keys.clear(); scene.focus(opened);
      if (opened) visit(opened); else { calm = 0; kuri.faceFront(); }
    },
    hint(id) { hint = stations.find(station => station.id === id) ?? null; },
    zoom: scene.zoomStep,
    // For checks in development: every standing point must be walkable.
    check: () => stations.filter(station => !free(...station.at)).map(station => station.id),
  };
}

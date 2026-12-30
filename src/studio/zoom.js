// Zoom and panning input for the room: wheel, trackpad pinch, touch pinch, drag, and keys.
// At the normal size a mouse press acts at once. While zoomed, or on touch, a press may become a drag or a pinch,
// so it counts as a click only when it ends without moving.
const DRAG = 6; // Pixels before a press becomes a drag.
export const STEP = 1.3;

export function createZoom({ scene, canvas, signal, enabled, tap }) {
  const pointers = new Map();
  let press = null, dragging = false;
  const middle = () => { const [a, b] = [...pointers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, spread: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }; };

  canvas.addEventListener('wheel', event => {
    if (!enabled()) return;
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 400 : 1);
    // Browsers report a trackpad pinch as a wheel with Ctrl held and small steps.
    const amount = Math.max(-240, Math.min(240, pixels)) * (event.ctrlKey && Math.abs(pixels) < 50 ? .01 : .0018);
    scene.zoomBy(Math.exp(-amount), event.clientX, event.clientY);
  }, { signal, passive: false });
  canvas.addEventListener('pointerdown', event => {
    if (event.button) return;
    if (!enabled() || (event.pointerType === 'mouse' && scene.zoom === 1)) { tap(event.clientX, event.clientY); return; }
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    press = pointers.size === 1 ? { x: event.clientX, y: event.clientY } : null;
  }, { signal });
  canvas.addEventListener('pointermove', event => {
    const last = pointers.get(event.pointerId); if (!last) return;
    const next = { x: event.clientX, y: event.clientY };
    if (pointers.size === 2) {
      const from = middle(); pointers.set(event.pointerId, next); const to = middle();
      scene.panBy(to.x - from.x, to.y - from.y); scene.zoomBy(to.spread / from.spread, to.x, to.y);
      return;
    }
    if (press && Math.hypot(next.x - press.x, next.y - press.y) > DRAG) { press = null; dragging = true; }
    if (dragging) scene.panBy(next.x - last.x, next.y - last.y);
    if (!press) pointers.set(event.pointerId, next);
  }, { signal });
  const release = event => {
    if (!pointers.delete(event.pointerId)) return;
    if (press && event.type === 'pointerup') tap(press.x, press.y);
    press = null; dragging = false;
  };
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, release, { signal });

  return {
    get dragging() { return dragging || pointers.size > 1; },
    // Handles + and - around the middle of the view, and 0 to return to the whole room.
    key(event) {
      const direction = { '+': 1, '=': 1, '-': -1, _: -1, 0: 0 }[event.key];
      if (direction === undefined || !enabled()) return false;
      event.preventDefault(); scene.zoomStep(direction);
      return true;
    },
  };
}

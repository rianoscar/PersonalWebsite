import { Clock, WebGLRenderer } from "three";

import { createWorld } from "./world.js";
import { createLens } from "./lens.js";
import { createOverlay } from "./overlay.js";
import { createPointerTracker } from "./pointer.js";

// Draw order per frame:
//   1. the world renders into an offscreen target,
//   2. a fullscreen pass masks it to the visor and splits its colour,
//   3. SVG line art sits on top, outside WebGL entirely.

export async function createLensScene(host, capability) {
  const canvas = host.querySelector("[data-hero-canvas]");
  if (!canvas) throw new Error("Hero canvas element is missing.");

  const renderer = new WebGLRenderer({
    canvas,
    antialias: !capability.simplified,
    alpha: true,
    powerPreference: "high-performance",
  });
  const pixelRatio = Math.min(window.devicePixelRatio, capability.devicePixelRatioCap);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);

  // Awaited, so the poster stays until the room is actually on screen. A hero
  // that flashes an empty visor first would be worse than not animating at all.
  const world = await createWorld({ simplified: capability.simplified });
  const lens = createLens(renderer);
  const overlay = createOverlay(host);

  // Track across the whole hero section, not just the visual column: the
  // window should react while the visitor is still reading the headline.
  const pointerTarget = host.closest(".hero") ?? host;
  const pointer = createPointerTracker(pointerTarget);

  const gyroButton = document.querySelector("[data-hero-gyro]");
  if (gyroButton && pointer.needsPermission) {
    gyroButton.hidden = false;
    gyroButton.addEventListener("click", async () => {
      const granted = await pointer.requestGyro();
      if (granted) gyroButton.hidden = true;
    });
  }

  function resize() {
    // Measured from the canvas, not its host: during the scroll moment the
    // canvas leaves the hero box and covers the viewport, and reading its own
    // size means that switch needs no special case here.
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    world.resize(width / height);
    const geometry = lens.setSize(width, height, pixelRatio);
    overlay.layout(width, height, geometry);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  const clock = new Clock();
  let frame = null;

  function tick() {
    const delta = Math.min(clock.getDelta(), 0.05);
    const value = pointer.update(delta);
    world.update(value, clock.elapsedTime);
    lens.render(world.scene, world.camera);
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (frame === null) {
      clock.getDelta();
      frame = requestAnimationFrame(tick);
    }
  }

  function stop() {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  }

  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVisibility);

  start();

  return {
    stop,

    // Phase 4 will drive this from scroll position.
    setOpen(value) {
      lens.setOpen(value);
      overlay.setOpen(value);
    },

    dispose() {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      resizeObserver.disconnect();
      pointer.dispose();
      overlay.dispose();
      lens.dispose();
      world.dispose();
      renderer.dispose();
    },
  };
}

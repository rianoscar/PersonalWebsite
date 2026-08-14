import { Clock, WebGLRenderer } from "three";

import { createWorld } from "./world.js";
import { createLens } from "./lens.js";
import { createOverlay } from "./overlay.js";
import { createPointerTracker } from "./pointer.js";

// Draw order per frame:
//   1. the world renders into an offscreen target,
//   2. a fullscreen pass masks it to the visor and splits its colour,
//   3. SVG line art sits on top, outside WebGL entirely.

export async function createStage(host, capability) {
  const canvas = host.querySelector("[data-scene-canvas]");
  if (!canvas) throw new Error("Scene canvas element is missing.");

  const renderer = new WebGLRenderer({
    canvas,
    antialias: !capability.simplified,
    alpha: true,
    powerPreference: "high-performance",
  });
  const pixelRatio = Math.min(window.devicePixelRatio, capability.devicePixelRatioCap);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local-floor");

  // Awaited, so the poster stays until the room is actually on screen. A hero
  // that flashes an empty visor first would be worse than not animating at all.
  const world = await createWorld({ simplified: capability.simplified });
  const lens = createLens(renderer);
  const overlay = createOverlay(host);

  // Track across the whole hero section, not just the visual column: the
  // window should react while the visitor is still reading the headline.
  const pointerTarget = host.closest(".work-index") ?? host;
  const pointer = createPointerTracker(pointerTarget);

  const gyroButton = document.querySelector("[data-scene-gyro]");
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
  let running = false;
  // The canvas now sits fixed over the page for its whole life, so nothing
  // else stops the room being drawn while it is invisible.
  let onScreen = false;

  function tick() {
    const delta = Math.min(clock.getDelta(), 0.05);
    const value = pointer.update(delta);
    world.update(value, clock.elapsedTime);

    if (renderer.xr.isPresenting) {
      // Inside the headset there is no window to look through -- the visitor
      // is already in the room -- so the lens pass is skipped entirely.
      renderer.render(world.scene, world.camera);
    } else if (onScreen) {
      lens.render(world.scene, world.camera);
    }
  }

  function start() {
    if (running) return;
    running = true;
    clock.getDelta();
    // setAnimationLoop rather than requestAnimationFrame: WebXR drives its own
    // frame callback, and this is the only loop that survives entering VR.
    renderer.setAnimationLoop(tick);
  }

  function stop() {
    if (!running) return;
    running = false;
    renderer.setAnimationLoop(null);
  }

  // Never stop the loop while presenting: the headset owns the frame timing,
  // and the page reports itself hidden the moment the session starts.
  const onVisibility = () => {
    if (renderer.xr.isPresenting) return;
    if (document.hidden) stop();
    else start();
  };
  document.addEventListener("visibilitychange", onVisibility);

  start();

  async function enterVR() {
    const session = await navigator.xr.requestSession("immersive-vr", {
      optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
    });

    session.addEventListener("end", () => {
      world.setVR(false);
      host.removeAttribute("data-scene-presenting");
      resize();
      start();
    });

    world.setVR(true);
    host.setAttribute("data-scene-presenting", "");
    await renderer.xr.setSession(session);
    return session;
  }

  return {
    stop,
    enterVR,

    setBeats(beats) {
      // Meaningless while presenting, and writing to it would fight the
      // headset for control of the frame.
      if (renderer.xr.isPresenting) return;
      const nowOnScreen = beats.fade > 0.001 && beats.progress > 0.001;
      // Skipping the render leaves the last frame in the buffer, so wipe it
      // once on the way out rather than freezing the room on screen.
      if (onScreen && !nowOnScreen) {
        renderer.setRenderTarget(null);
        renderer.clear();
      }
      onScreen = nowOnScreen;
      lens.setBeats(beats);
      overlay.setBeats(beats);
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

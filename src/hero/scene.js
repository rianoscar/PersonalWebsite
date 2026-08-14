import {
  Clock,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  BoxGeometry,
  AmbientLight,
  WebGLRenderer,
} from "three";

// PHASE 1 PLACEHOLDER.
// This is deliberately not the lens yet. Its only job is to prove the plumbing:
// the chunk loads, the canvas sizes correctly, the loop runs and stops with the
// tab, and the whole thing tears down cleanly. Phase 2 replaces the contents
// while keeping this module's shape.

export async function createLensScene(host, capability) {
  const canvas = host.querySelector("[data-hero-canvas]");
  if (!canvas) throw new Error("Hero canvas element is missing.");

  const renderer = new WebGLRenderer({
    canvas,
    antialias: !capability.simplified,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, capability.devicePixelRatioCap));

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 3.2);

  const placeholder = new Mesh(
    new BoxGeometry(1.2, 1.2, 1.2),
    new MeshStandardMaterial({ color: 0xc2560c, roughness: 0.7 }),
  );
  scene.add(placeholder);

  scene.add(new AmbientLight(0xffd9a0, 0.6));
  const key = new PointLight(0xffab3d, 12, 12);
  key.position.set(1.6, 1.2, 2);
  scene.add(key);

  function resize() {
    const { clientWidth, clientHeight } = host;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);
  resize();

  const clock = new Clock();
  let frame = null;

  function tick() {
    const elapsed = clock.getElapsedTime();
    placeholder.rotation.y = elapsed * 0.4;
    placeholder.rotation.x = Math.sin(elapsed * 0.3) * 0.2;
    renderer.render(scene, camera);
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

  // A hero that keeps rendering in a hidden tab burns battery for nothing.
  const onVisibility = () => (document.hidden ? stop() : start());
  document.addEventListener("visibilitychange", onVisibility);

  start();

  return {
    stop,
    dispose() {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
      resizeObserver.disconnect();
      placeholder.geometry.dispose();
      placeholder.material.dispose();
      renderer.dispose();
    },
  };
}

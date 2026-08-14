import { detectCapability, supportsImmersiveVR } from "./capability.js";

// The hero mounts in three steps, in this order on purpose:
//   1. the poster is already in the DOM and visible,
//   2. capability is checked, and a "no" stops here,
//   3. only then is the scene chunk fetched.
// So a device that cannot run the scene never pays for it.

function markState(host, state, reason) {
  host.dataset.heroState = state;
  if (reason) host.dataset.heroFallback = reason;
}

async function revealVRButton() {
  const button = document.querySelector("[data-enter-vr]");
  if (!button) return;
  // Hidden, not disabled: a control that cannot do anything should not be
  // on screen at all.
  if (await supportsImmersiveVR()) button.hidden = false;
}

export async function mountHero() {
  const host = document.querySelector("[data-hero-visual]");
  if (!host) return;

  const capability = detectCapability();

  if (!capability.useScene) {
    markState(host, "poster", capability.reason);
    return;
  }

  markState(host, "loading");

  try {
    const { createLensScene } = await import("./scene.js");
    const scene = await createLensScene(host, capability);
    markState(host, "scene");
    revealVRButton();
    return scene;
  } catch (error) {
    // A broken scene must never take the page with it. Fall back to exactly
    // what a no-WebGL visitor sees.
    console.error("Hero scene failed to start, falling back to poster.", error);
    markState(host, "poster", "scene-error");
  }
}

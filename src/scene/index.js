import { detectCapability, supportsImmersiveVR } from "./capability.js";

// The scene mounts in three steps, in this order on purpose:
//   1. the opener is already readable without it,
//   2. capability is checked, and a "no" stops here,
//   3. only then is the scene chunk fetched.
// So a device that cannot run the room never pays for it.

function markState(host, state, reason) {
  host.dataset.sceneState = state;
  if (reason) host.dataset.sceneFallback = reason;
}

async function wireVRButton(scene) {
  const button = document.querySelector("[data-enter-vr]");
  if (!button) return;

  // Hidden, not disabled: a control that cannot do anything should not be
  // on screen at all.
  if (!(await supportsImmersiveVR())) return;
  button.hidden = false;

  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const session = await scene.enterVR();
      session.addEventListener("end", () => {
        button.disabled = false;
        button.textContent = "Enter VR";
      });
    } catch (error) {
      // Usually a declined permission prompt or a headset already in use.
      // The page is unharmed either way, so say so and carry on.
      console.warn("Could not start the VR session.", error);
      button.disabled = false;
      button.textContent = "VR unavailable";
    }
  });
}

export async function mountScene() {
  const host = document.querySelector("[data-scene-host]");
  if (!host) return;

  const capability = detectCapability();

  if (!capability.useScene) {
    markState(host, "static", capability.reason);
    return;
  }

  markState(host, "loading");

  try {
    const { createStage } = await import("./stage.js");
    const stage = await createStage(host, capability);
    markState(host, "live");
    wireVRButton(stage);
    return stage;
  } catch (error) {
    // A broken scene must never take the page with it. Fall back to exactly
    // what a no-WebGL visitor sees: the opener as plain type.
    console.error("Scene failed to start, falling back to static opener.", error);
    markState(host, "static", "scene-error");
  }
}

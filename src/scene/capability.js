// Decides whether this device gets the WebGL hero or the static poster.
//
// The rule from the spec is absolute: the site must stay whole and readable
// with no WebGL at all. So this runs before anything 3D is downloaded, and
// every "no" here means Three.js is never fetched.

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const SIMPLIFIED_WIDTH = 480;

function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function wantsToSaveData() {
  const connection = navigator.connection;
  if (!connection) return false;
  if (connection.saveData) return true;
  return ["slow-2g", "2g"].includes(connection.effectiveType);
}

function supportsWebGL2() {
  // A probe canvas rather than the real one: a failed context on the visible
  // canvas would leave it permanently unusable.
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2"));
  } catch {
    return false;
  }
}

export function detectCapability() {
  const reducedMotion = prefersReducedMotion();
  const saveData = wantsToSaveData();
  const webgl2 = supportsWebGL2();

  let reason = null;
  if (reducedMotion) reason = "reduced-motion";
  else if (!webgl2) reason = "no-webgl2";
  else if (saveData) reason = "save-data";

  return {
    useScene: reason === null,
    reason,
    // Small screens still get the scene, just a cheaper one.
    simplified: window.innerWidth < SIMPLIFIED_WIDTH,
    devicePixelRatioCap: window.innerWidth < 768 ? 1.5 : 2,
    reducedMotion,
  };
}

export async function supportsImmersiveVR() {
  if (!navigator.xr?.isSessionSupported) return false;
  try {
    return await navigator.xr.isSessionSupported("immersive-vr");
  } catch {
    return false;
  }
}

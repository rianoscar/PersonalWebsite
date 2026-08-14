// Where the viewer is "looking". Produces a value in -1..1 on both axes from
// whichever input the device actually has, and never sits still: when nothing
// is driving it, it drifts.
//
// The drift is not a decoration. On a phone where the visitor declines motion
// access, it is the entire experience, so it has to look deliberate rather
// than like something that failed to start.

const LERP = 0.07;
const DRIFT_SPEED = 0.45;
const GYRO_RANGE = 26; // degrees of tilt mapped to the full -1..1 range

export function createPointerTracker(target) {
  const current = { x: 0, y: 0 };
  const desired = { x: 0, y: 0 };

  let pointerActive = false;
  let gyroActive = false;
  let drift = Math.random() * Math.PI * 2;
  let baseline = null;

  function onPointerMove(event) {
    if (gyroActive) return;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    desired.x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    desired.y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    pointerActive = true;
  }

  function onPointerLeave() {
    pointerActive = false;
  }

  function onOrientation(event) {
    if (event.beta === null || event.gamma === null) return;
    // Relative to however the phone was held when tracking started, so the
    // viewer never has to hold it at some "correct" angle.
    baseline ??= { beta: event.beta, gamma: event.gamma };
    desired.x = clamp((event.gamma - baseline.gamma) / GYRO_RANGE);
    desired.y = clamp((event.beta - baseline.beta) / GYRO_RANGE);
    gyroActive = true;
    pointerActive = true;
  }

  target.addEventListener("pointermove", onPointerMove);
  target.addEventListener("pointerleave", onPointerLeave);

  const needsPermission = typeof DeviceOrientationEvent !== "undefined"
    && typeof DeviceOrientationEvent.requestPermission === "function";

  // Android and desktop can just listen. iOS needs a gesture first, which is
  // what the opt-in button is for -- asking on load would spend the visitor's
  // first second on a permission dialog.
  if (!needsPermission && typeof DeviceOrientationEvent !== "undefined") {
    window.addEventListener("deviceorientation", onOrientation);
  }

  async function requestGyro() {
    if (!needsPermission) return false;
    try {
      const response = await DeviceOrientationEvent.requestPermission();
      if (response !== "granted") return false;
      window.addEventListener("deviceorientation", onOrientation);
      return true;
    } catch {
      return false;
    }
  }

  function update(delta) {
    if (!pointerActive) {
      drift += delta * DRIFT_SPEED;
      desired.x = Math.sin(drift) * 0.6;
      desired.y = Math.cos(drift * 0.75) * 0.4;
    }
    current.x += (desired.x - current.x) * LERP;
    current.y += (desired.y - current.y) * LERP;
    return current;
  }

  return {
    value: current,
    update,
    needsPermission,
    requestGyro,
    dispose() {
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("deviceorientation", onOrientation);
    },
  };
}

function clamp(value) {
  return Math.max(-1, Math.min(1, value));
}

// Entry point. The three existing scripts keep their original files and their
// original order — they are independent of each other and of the scene, so they
// are imported here purely for their side effects, unchanged.
import "../script.js";
import "../skill-map.js";
import "../motion.js";

import { mountScene } from "./scene/index.js";
import { createScroll } from "./scroll.js";
import { mountPortrait } from "./portrait.js";
import { createOverlay } from "./scene/overlay.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Scroll is set up independently of the scene: smooth scrolling and the anchor
// links have to work whether or not the 3D ever loads.
const scroll = createScroll({ reducedMotion });

mountScene().then((scene) => {
  if (scene) scroll.onChange((beats) => scene.setBeats(beats));
});

mountPortrait({ reducedMotion });

// The hero photograph wears the same headset line art that frames the room
// further down the page. It is the promise; the work opener is the payoff.
const heroVisual = document.querySelector(".hero-visual");
const heroPhoto = document.querySelector(".hero-photo");
if (heroVisual && heroPhoto) {
  const frame = createOverlay(heroVisual, { variant: "frame" });
  const layout = () => {
    const host = heroVisual.getBoundingClientRect();
    const photo = heroPhoto.getBoundingClientRect();
    if (!host.width || !photo.width) return;
    // Measured from the photograph's box inside the padded frame, so the line
    // art wraps the picture rather than the container.
    frame.layout(host.width, host.height, {
      centerX: photo.left - host.left + photo.width / 2,
      centerY: photo.top - host.top + photo.height / 2,
      halfWidth: photo.width / 2,
      halfHeight: photo.height / 2,
      radius: Math.min(photo.width, photo.height) * 0.05,
    });
  };
  new ResizeObserver(layout).observe(heroVisual);
  layout();
}

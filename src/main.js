// Entry point. The three existing scripts keep their original files and their
// original order — they are independent of each other and of the hero, so they
// are imported here purely for their side effects, unchanged.
import "../script.js";
import "../skill-map.js";
import "../motion.js";

import { mountHero } from "./hero/index.js";
import { createScroll } from "./scroll.js";
import { mountAboutPortrait } from "./about.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Scroll is set up independently of the hero: the smooth scrolling and the
// anchor links have to work whether or not the 3D scene ever loads.
const scroll = createScroll({ reducedMotion });

mountHero().then((scene) => {
  if (scene) scroll.onChange((value) => scene.setOpen(value));
});

mountAboutPortrait({ reducedMotion });

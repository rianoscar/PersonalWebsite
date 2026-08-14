import Lenis from "lenis";

// Smooth scroll plus the one number the hero needs: how far the visitor has
// travelled from the hero into the About section.
//
// Lenis lands here rather than in phase 1 because it changes how the entire
// site scrolls, and that only earns its keep once the scroll moment exists.

// The choreography, in one place. Each beat is a slice of the same 0..1
// journey the opener makes up the screen:
//
//   0.00 - 0.28  the visor arrives, dark and empty
//   0.28 - 0.52  the room lights up inside it
//   0.52 - 0.78  the visor grows until it owns the screen
//   0.76 - 0.90  the room dims to a backdrop
//   0.80 - 1.00  the project list opens through the same aperture
//
// The empty beat is the point of the whole sequence. Without it the visitor
// only ever sees something get bigger; with it they see a shape, wonder what
// is inside, and then find out.
const BEATS = {
  reveal: [0.28, 0.52],
  open: [0.52, 0.78],
  dim: [0.76, 0.9],
  // The list opens through the same aperture that just swallowed the screen,
  // overlapping the dimming so the room settles as the work arrives. Given a
  // fifth of the journey: any less and it snaps open instead of opening.
  list: [0.8, 1.0],
};

const TRAVEL = 1.15; // viewport heights the opener takes to run the sequence
const START_AT = 0.82; // opener top, as a fraction of viewport height
const EXIT_START = 0.3; // section bottom, as a fraction of viewport height
const EXIT_SPAN = 0.35;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function ramp(value, [from, to]) {
  return clamp01((value - from) / (to - from));
}

export function createScroll({ reducedMotion }) {
  const opener = document.querySelector("[data-work-opener]");
  const section = document.querySelector(".work-index");
  const listeners = new Set();

  let lenis = null;

  if (!reducedMotion) {
    lenis = new Lenis({ duration: 1.05, smoothWheel: true, autoRaf: true });
    document.documentElement.classList.add("has-smooth-scroll");

    // The project dialog scrolls its own content. Leaving Lenis running
    // behind it drags the page around under the modal.
    const dialog = document.querySelector("#project-dialog");
    if (dialog) {
      new MutationObserver(() => {
        if (dialog.hasAttribute("open")) lenis.stop();
        else lenis.start();
      }).observe(dialog, { attributes: true, attributeFilter: ["open"] });
    }

    // Lenis takes over scrolling, so the browser's own anchor jumping and the
    // stylesheet's scroll-behavior no longer apply. The nav has to keep
    // working, so route it through Lenis explicitly.
    document.addEventListener("click", (event) => {
      const link = event.target.closest('a[href^="#"]');
      if (!link) return;
      const id = link.getAttribute("href");
      if (id === "#") return;
      const target = document.querySelector(id);
      if (!target) return;
      event.preventDefault();
      lenis.scrollTo(target, { offset: -8 });
      history.pushState(null, "", id);
    });
  }

  function measure() {
    // With reduced motion there is no sequence to play, so the list must never
    // sit behind a half-open aperture waiting for one.
    if (reducedMotion) return { progress: 1, reveal: 0, open: 0, dim: 0, list: 1, presence: 0 };
    if (!opener || !section) return { progress: 0, reveal: 0, open: 0, dim: 0, list: 1, presence: 0 };

    const viewport = window.innerHeight;
    const openerTop = opener.getBoundingClientRect().top;
    const sectionBottom = section.getBoundingClientRect().bottom;

    const progress = clamp01((viewport * START_AT - openerTop) / (viewport * TRAVEL));

    // The room leaves once the work section itself is nearly done, so the
    // sections after it are read against the plain dark site again.
    const exit = clamp01((viewport * EXIT_START - sectionBottom) / (viewport * EXIT_SPAN));
    const presence = 1 - exit;

    return {
      progress,
      reveal: ramp(progress, BEATS.reveal) * presence,
      open: ramp(progress, BEATS.open),
      dim: ramp(progress, BEATS.dim),
      list: ramp(progress, BEATS.list),
      presence,
    };
  }

  let last = { progress: -1, reveal: 0, open: 0, dim: 0, list: 1, presence: 0 };

  function publish() {
    const next = measure();
    if (Math.abs(next.progress - last.progress) < 0.001
      && Math.abs(next.presence - last.presence) < 0.001) return;
    last = next;

    const root = document.documentElement;
    root.style.setProperty("--scene-open", next.open.toFixed(4));
    root.style.setProperty("--scene-presence", next.presence.toFixed(4));
    root.style.setProperty("--scene-list", next.list.toFixed(4));
    // The canvas only leaves its box once the expansion actually begins.
    root.toggleAttribute("data-scene-immersive", next.open > 0.001 && next.presence > 0);
    root.toggleAttribute("data-scene-visible", next.progress > 0.001 && next.presence > 0);

    for (const listener of listeners) listener(next);
  }

  window.addEventListener("scroll", publish, { passive: true });
  window.addEventListener("resize", publish);
  publish();

  return {
    onChange(listener) {
      listeners.add(listener);
      listener(last);
    },
    get beats() {
      return last;
    },
    destroy() {
      window.removeEventListener("scroll", publish);
      window.removeEventListener("resize", publish);
      lenis?.destroy();
    },
  };
}

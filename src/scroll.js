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
//   0.76 - 0.90  the room dims to a backdrop for the project list
//
// Leaving runs the same sequence backwards, so scrolling past the work reads
// as taking the headset off rather than as the room being switched off.
//
// The empty beat is the point of the whole sequence. Without it the visitor
// only ever sees something get bigger; with it they see a shape, wonder what
// is inside, and then find out.
const BEATS = {
  reveal: [0.28, 0.52],
  open: [0.52, 0.78],
  dim: [0.76, 0.9],
};

// Coming back out, in the order the entry laid them down. The room brightens
// first because you are pulling back from a lit space, not turning it off; the
// visor frame reappears around it as the window shrinks, and only then does
// the whole thing go.
const EXIT = {
  contract: [0.0, 0.45], // the window shrinks back out of the screen
  relight: [0.0, 0.35], // the backdrop dimming lets go
  darken: [0.45, 0.75], // the room goes dark inside the visor again
  fade: [0.75, 1.0], // the visor itself leaves
};

const TRAVEL = 1.15; // viewport heights the opener takes to run the sequence
const START_AT = 0.82; // opener top, as a fraction of viewport height
const EXIT_START = 0.55; // section bottom, as a fraction of viewport height
const EXIT_SPAN = 0.75; // four stages need room; any tighter and it snaps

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
    const idle = { progress: 0, reveal: 0, open: 0, dim: 0, fade: 0, immersive: false };
    if (reducedMotion || !opener || !section) return idle;

    const viewport = window.innerHeight;
    const openerTop = opener.getBoundingClientRect().top;
    const sectionBottom = section.getBoundingClientRect().bottom;

    const progress = clamp01((viewport * START_AT - openerTop) / (viewport * TRAVEL));

    // The room leaves once the work section itself is nearly done, so the
    // sections after it are read against the plain dark site again.
    const exit = clamp01((viewport * EXIT_START - sectionBottom) / (viewport * EXIT_SPAN));

    const open = ramp(progress, BEATS.open) * (1 - ramp(exit, EXIT.contract));
    const fade = 1 - ramp(exit, EXIT.fade);

    return {
      progress,
      open,
      fade,
      reveal: ramp(progress, BEATS.reveal) * (1 - ramp(exit, EXIT.darken)),
      dim: ramp(progress, BEATS.dim) * (1 - ramp(exit, EXIT.relight)),
      // Stays true through the whole exit: the window has to shrink where the
      // visitor is looking, not snap back into an opener that scrolled off the
      // top of the screen minutes ago.
      immersive: fade > 0 && (open > 0.001 || exit > 0),
    };
  }

  let last = { progress: -1, reveal: 0, open: 0, dim: 0, fade: 0, immersive: false };

  // Compares every value that reaches the shader, not just progress. Leaving
  // runs entirely off the exit ramp with progress pinned at 1, so a guard that
  // watched progress alone would compute the whole way out and publish none of
  // it.
  function unchanged(a, b) {
    return Math.abs(a.open - b.open) < 0.0005
      && Math.abs(a.reveal - b.reveal) < 0.0005
      && Math.abs(a.dim - b.dim) < 0.0005
      && Math.abs(a.fade - b.fade) < 0.0005
      && a.immersive === b.immersive;
  }

  function publish() {
    const next = measure();
    if (unchanged(next, last)) return;
    last = next;

    const root = document.documentElement;
    root.style.setProperty("--scene-open", next.open.toFixed(4));
    root.style.setProperty("--scene-fade", next.fade.toFixed(4));
    root.toggleAttribute("data-scene-immersive", next.immersive);
    root.toggleAttribute("data-scene-visible", next.progress > 0.001 && next.fade > 0);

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

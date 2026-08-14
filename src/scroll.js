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
// One journey, not two. Entering and leaving used to hang off separate
// anchors -- the opener's top for one, the section's bottom for the other --
// and on a section this short they overlapped: the exit began pulling the
// window closed while the entry was still opening it, so it peaked at three
// quarters and never filled the screen.
//
// Now every beat is a slice of a single 0..1 trip through the work section,
// which makes the order true by construction and lets the whole thing adapt to
// however tall the section happens to be.
//
//   0.00 - 0.06  the visor waits, dark and empty
//   0.06 - 0.18  the room lights up inside it
//   0.18 - 0.32  the visor grows until it owns the screen
//   0.30 - 0.38  the room dims to a backdrop
//   0.38 - 0.70  it holds there, and the project list is read
//   0.70 - 0.84  the window shrinks back out of the screen
//   0.84 - 0.93  the room goes dark inside the visor again
//   0.93 - 1.00  the visor itself leaves
const BEATS = {
  reveal: [0.06, 0.18],
  open: [0.18, 0.32],
  dim: [0.3, 0.38],
  relight: [0.7, 0.8], // the dimming lets go first: you pull back from a lit room
  contract: [0.7, 0.84],
  darken: [0.84, 0.93],
  fade: [0.93, 1.0],
};

// Where the journey begins: the opener's top, this far down the screen.
const START_AT = 0.82;

// Where it ends: the section's bottom edge reaching the bottom of the screen.
// That is the last instant before the next section appears, so the room is
// always gone before the Experience heading arrives.
const END_AT = 1.0;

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
    const scrolled = window.scrollY;
    const startY = opener.getBoundingClientRect().top + scrolled - viewport * START_AT;
    const endY = section.getBoundingClientRect().bottom + scrolled - viewport * END_AT;

    const span = Math.max(1, endY - startY);
    const progress = clamp01((scrolled - startY) / span);

    const open = ramp(progress, BEATS.open) * (1 - ramp(progress, BEATS.contract));
    const fade = 1 - ramp(progress, BEATS.fade);

    return {
      progress,
      open,
      fade,
      reveal: ramp(progress, BEATS.reveal) * (1 - ramp(progress, BEATS.darken)),
      dim: ramp(progress, BEATS.dim) * (1 - ramp(progress, BEATS.relight)),
      // True from the moment the window starts growing until it has finished
      // leaving. The window has to shrink where the visitor is looking, not
      // snap back into an opener that scrolled off the screen long ago.
      immersive: fade > 0 && progress >= BEATS.open[0],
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

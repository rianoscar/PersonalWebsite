import Lenis from "lenis";

// Smooth scroll, plus the numbers the work opener's room runs on.
//
// The sequence: the visor waits dark and empty, the room lights up inside it,
// the window grows until it owns the screen, and it settles to a backdrop for
// the project list. Leaving runs the same beats backwards, so scrolling past
// the work reads as taking the headset off rather than as the room being
// switched off.
//
// The empty beat at the start is the point of the whole thing. Without it the
// visitor only ever sees something get bigger; with it they see a shape,
// wonder what is inside, and then find out.
//
// Two phases, each tied to the thing it is actually about, rather than
// fractions of one trip guessed against the section's total height.
//
// Entering runs over the opener's own travel, which is a deliberate runway of
// empty scroll -- that is what buys the sequence its pace. It finishes as the
// opener's bottom reaches the fold, which is the instant before the project
// list appears, so the room is open and settled exactly when there is work to
// read against it.
//
// Leaving runs over the last stretch of the section and finishes as the
// section's bottom reaches the fold, the last instant before the next section
// shows, so the room is always gone before the Experience heading arrives.
//
// They cannot collide the way they used to: the opener is taller than the
// entry needs, so entry is long finished before the exit anchor comes into
// range. The guard below is a belt to that, not the mechanism.

const ENTRY = {
  // The visor is fixed to the viewport, so it must not arrive until the opener
  // genuinely owns the screen -- otherwise the line art hangs over the tail of
  // the About section, which is exactly where it was being noticed.
  appear: [0.0, 0.07],
  reveal: [0.08, 0.36], // the room lights up inside the waiting visor
  open: [0.36, 0.82], // the visor grows until it owns the screen
  dim: [0.78, 1.0], // it settles back to a backdrop
};

const EXIT = {
  relight: [0.0, 0.26], // the dimming lets go: you pull back from a lit room
  contract: [0.0, 0.46], // the window shrinks back out of the screen
  darken: [0.46, 0.76], // the room goes dark inside the visor again
  fade: [0.76, 1.0], // the visor itself leaves
};

const ENTRY_FROM = 0.12; // opener top, as a fraction of viewport height
const ENTRY_TO = 1.0; // opener bottom reaching the fold
// EXIT_FROM is set past the outro's own height on purpose: that is the point
// where the last project has cleared the top of the screen. Starting any
// earlier closed the room while the work was still being read, which is the
// wrong way round -- the room is what the work is being read against.
// Both ends are measured, not chosen. The last project clears the top of the
// screen when the section's bottom is 1.90 viewports down, and Experience's
// first line of type arrives 0.115 below the section's end, so it becomes
// readable at 0.885. Between those two numbers is the whole room the exit has
// -- and it uses all of it.
const EXIT_FROM = 1.9; // section bottom, as a fraction of viewport height
const EXIT_TO = 0.9; // room is gone before the next heading is readable

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

// Raw 0..1 position between two scroll offsets, before any easing.
function span(scrolled, from, to) {
  return clamp01((scrolled - from) / Math.max(1, to - from));
}

// Smoothstep rather than a straight line. A linear ramp starts and stops at
// full speed, which is most of what made the sequence feel mechanical: every
// beat snapped into motion and snapped out of it again.
function ramp(value, [from, to]) {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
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
    const idle = { progress: 0, reveal: 0, open: 0, dim: 0, fade: 0 };
    if (reducedMotion || !opener || !section) return idle;

    const viewport = window.innerHeight;
    const scrolled = window.scrollY;
    const openerBox = opener.getBoundingClientRect();
    const sectionBottom = section.getBoundingClientRect().bottom + scrolled;

    const entry = span(
      scrolled,
      openerBox.top + scrolled - viewport * ENTRY_FROM,
      openerBox.bottom + scrolled - viewport * ENTRY_TO,
    );

    const exit = entry < 1
      ? 0
      : span(
        scrolled,
        sectionBottom - viewport * EXIT_FROM,
        sectionBottom - viewport * EXIT_TO,
      );

    const open = ramp(entry, ENTRY.open) * (1 - ramp(exit, EXIT.contract));
    const fade = ramp(entry, ENTRY.appear) * (1 - ramp(exit, EXIT.fade));

    return {
      progress: entry,
      open,
      fade,
      reveal: ramp(entry, ENTRY.reveal) * (1 - ramp(exit, EXIT.darken)),
      dim: ramp(entry, ENTRY.dim) * (1 - ramp(exit, EXIT.relight)),
    };
  }

  let last = { progress: -1, reveal: 0, open: 0, dim: 0, fade: 0 };

  // Compares every value that reaches the shader, not just progress. Leaving
  // runs entirely off the exit ramp with progress pinned at 1, so a guard that
  // watched progress alone would compute the whole way out and publish none of
  // it.
  function unchanged(a, b) {
    return Math.abs(a.open - b.open) < 0.0005
      && Math.abs(a.reveal - b.reveal) < 0.0005
      && Math.abs(a.dim - b.dim) < 0.0005
      && Math.abs(a.fade - b.fade) < 0.0005;
  }

  function publish() {
    const next = measure();
    if (unchanged(next, last)) return;
    last = next;

    const root = document.documentElement;
    root.style.setProperty("--scene-open", next.open.toFixed(4));
    root.style.setProperty("--scene-fade", next.fade.toFixed(4));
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

import Lenis from "lenis";

// Smooth scroll plus the one number the hero needs: how far the visitor has
// travelled from the hero into the About section.
//
// Lenis lands here rather than in phase 1 because it changes how the entire
// site scrolls, and that only earns its keep once the scroll moment exists.

const OPEN_SPAN = 0.6; // of a viewport height to go from closed to open
const FADE_START = 0.35; // About's bottom, as a fraction of viewport height
const FADE_SPAN = 0.4;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

export function createScroll({ reducedMotion }) {
  const hero = document.querySelector(".hero");
  const about = document.querySelector(".about");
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
    if (!hero || !about) return 0;

    const viewport = window.innerHeight;
    const heroBottom = hero.getBoundingClientRect().bottom;
    const aboutBottom = about.getBoundingClientRect().bottom;

    // Opens as the hero leaves the top of the screen.
    const opening = clamp01((viewport - heroBottom) / (viewport * OPEN_SPAN));

    // Closes again once About has nearly finished passing through, so the
    // work index is read against the normal dark site.
    const closing = clamp01((viewport * FADE_START - aboutBottom) / (viewport * FADE_SPAN));

    return opening * (1 - closing);
  }

  let last = -1;

  function publish() {
    const value = measure();
    if (Math.abs(value - last) < 0.001) return;
    last = value;

    const root = document.documentElement;
    root.style.setProperty("--hero-open", value.toFixed(4));
    root.toggleAttribute("data-hero-immersive", value > 0.02);
    root.toggleAttribute("data-hero-deep", value > 0.55);

    for (const listener of listeners) listener(value);
  }

  window.addEventListener("scroll", publish, { passive: true });
  window.addEventListener("resize", publish);
  publish();

  return {
    onChange(listener) {
      listeners.add(listener);
      listener(last);
    },
    get value() {
      return last;
    },
    destroy() {
      window.removeEventListener("scroll", publish);
      window.removeEventListener("resize", publish);
      lenis?.destroy();
    },
  };
}

// Project detail dialog, shared by every page that lists projects.
// Any <a data-project="slug" href="?project=slug"> opens it, and a
// ?project=slug in the address opens it on load, so projects can be linked to.
import { projects } from "./projects.js";

const template = `
  <div class="dialog-bar">
    <p><span class="dialog-bar-label">Project </span><span data-counter></span></p>
    <div class="dialog-actions">
      <button type="button" data-copy aria-live="polite">Copy link</button>
      <button type="button" data-close autofocus>Close</button>
    </div>
  </div>
  <div class="dialog-body">
    <header>
      <h2 id="project-dialog-title" data-title aria-live="polite"></h2>
      <p class="dialog-type" data-type></p>
    </header>
    <div class="gallery">
      <div class="gallery-stage" data-stage></div>
      <div class="gallery-controls" data-controls>
        <button type="button" data-media="-1" aria-label="Previous media">Previous</button>
        <span data-media-counter aria-live="polite"></span>
        <button type="button" data-media="1" aria-label="Next media">Next</button>
      </div>
      <div class="gallery-thumbs" data-thumbs role="group" aria-label="Project media"></div>
    </div>
    <article>
      <p data-description></p>
      <h3>My contribution</h3>
      <ul data-contributions></ul>
      <h3>Role</h3>
      <p data-role></p>
      <h3>Stack</h3>
      <ul class="stack" data-stack></ul>
    </article>
  </div>
  <div class="dialog-nav" role="group" aria-label="Other projects">
    <button type="button" data-step="-1"><span>Previous project</span><strong data-previous-title></strong></button>
    <button type="button" data-step="1"><span>Next project</span><strong data-next-title></strong></button>
  </div>`;

function element(tag, properties = {}) {
  return Object.assign(document.createElement(tag), properties);
}

function listItems(values) {
  return values.map((value) => element("li", { textContent: value }));
}

function mediaOf(project) {
  return [
    ...project.videos.map(({ id, title }) => ({
      kind: "video",
      title,
      src: `https://www.youtube.com/embed/${id}?rel=0&playsinline=1&autoplay=1`,
      thumb: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
      poster: `https://img.youtube.com/vi/${id}/maxresdefault.jpg`,
    })),
    ...project.images.map((src, index) => ({
      kind: "image",
      title: `${project.alt}, image ${index + 1} of ${project.images.length}`,
      src,
      thumb: src.replace("assets/projects/", "assets/projects-small/400/"),
    })),
  ];
}

export function mountProjectDialog() {
  const dialog = element("dialog", { className: "project-dialog", innerHTML: template });
  dialog.setAttribute("aria-labelledby", "project-dialog-title");
  document.body.append(dialog);

  const find = (name) => dialog.querySelector(`[data-${name}]`);
  let current = 0;
  let media = [];
  let mediaIndex = 0;

  // The YouTube player only loads once someone presses play.
  function videoPoster(item) {
    const button = element("button", { type: "button", className: "video-poster" });
    button.setAttribute("aria-label", `Play video: ${item.title}`);
    button.append(element("img", { src: item.poster, alt: "", draggable: false }));
    button.addEventListener("click", () => {
      const player = element("iframe", { title: item.title, allowFullscreen: true });
      player.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      player.src = item.src;
      find("stage").replaceChildren(player);
      player.focus();
    });
    return button;
  }

  function showMedia(index) {
    mediaIndex = (index + media.length) % media.length;
    const item = media[mediaIndex];
    find("stage").replaceChildren(
      item.kind === "video"
        ? videoPoster(item)
        : element("img", { src: item.src, alt: item.title, draggable: false }),
    );
    find("media-counter").textContent = `${mediaIndex + 1} of ${media.length}`;
    [...find("thumbs").children].forEach((thumb, i) => {
      thumb.setAttribute("aria-pressed", String(i === mediaIndex));
    });
    // On phones the thumbnails are one sideways row: keep the active one in view.
    const row = find("thumbs");
    const active = row.children[mediaIndex];
    row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }

  function setAddress(slug) {
    const url = new URL(window.location.href);
    if (slug) url.searchParams.set("project", slug);
    else url.searchParams.delete("project");
    window.history.replaceState(null, "", url);
  }

  function show(index) {
    current = (index + projects.length) % projects.length;
    const project = projects[current];
    find("copy").textContent = "Copy link";
    find("counter").textContent = `${current + 1} of ${projects.length}`;
    find("title").textContent = project.title;
    find("type").textContent = project.type;
    if (project.ai) {
      find("type").append(" ", element("span", { className: "ai-label", textContent: project.ai }));
    }
    find("description").textContent = project.description;
    find("role").textContent = project.role;
    const titleAt = (i) => projects[(i + projects.length) % projects.length].title;
    find("previous-title").textContent = titleAt(current - 1);
    find("next-title").textContent = titleAt(current + 1);
    find("stage").classList.toggle("is-tall", Boolean(project.tallMedia));
    find("contributions").replaceChildren(...listItems(project.contributions));
    find("stack").replaceChildren(...listItems(project.stack));

    media = mediaOf(project);
    find("controls").hidden = media.length < 2;
    find("thumbs").hidden = media.length < 2;
    find("thumbs").replaceChildren(
      ...media.map((item, i) => {
        const button = element("button", { type: "button", className: `is-${item.kind}` });
        button.setAttribute(
          "aria-label",
          item.kind === "video" ? `Show video: ${item.title}` : `Show media ${i + 1} of ${media.length}`,
        );
        button.append(element("img", { src: item.thumb, alt: "", loading: "lazy" }));
        button.addEventListener("click", () => showMedia(i));
        return button;
      }),
    );
    showMedia(0);
    setAddress(project.slug);
    dialog.scrollTop = 0;
  }

  async function copyLink() {
    // Always the list page, without any active filter, so the link reads the
    // same wherever it was copied from.
    const url = new URL("projects.html", document.baseURI);
    url.searchParams.set("project", projects[current].slug);
    try {
      await navigator.clipboard.writeText(url.href);
      find("copy").textContent = "Link copied";
    } catch {
      window.prompt("Copy this link", url.href);
    }
  }

  function open(slug) {
    const index = projects.findIndex((project) => project.slug === slug);
    if (index < 0) return false;
    if (!dialog.open) dialog.showModal();
    show(index);
    document.documentElement.classList.add("has-dialog");
    return true;
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-project]");
    const newTab = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (link && !newTab && open(link.dataset.project)) event.preventDefault();
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target.closest("[data-close]")) dialog.close();
    if (event.target.closest("[data-copy]")) copyLink();
    const step = event.target.closest("[data-step]");
    if (step) show(current + Number(step.dataset.step));
    const mediaStep = event.target.closest("[data-media]");
    if (mediaStep) showMedia(mediaIndex + Number(mediaStep.dataset.media));
  });

  // Swipe between media. Vertical drags still scroll (touch-action in the CSS).
  let swipeStart = null;
  find("stage").addEventListener("pointerdown", (event) => {
    swipeStart = event.isPrimary && event.pointerType !== "mouse" ? event : null;
  });
  find("stage").addEventListener("pointercancel", () => {
    swipeStart = null;
  });
  find("stage").addEventListener("pointerup", (event) => {
    if (!swipeStart || media.length < 2) return;
    const x = event.clientX - swipeStart.clientX;
    const y = event.clientY - swipeStart.clientY;
    swipeStart = null;
    if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y)) showMedia(mediaIndex + (x < 0 ? 1 : -1));
  });

  dialog.addEventListener("close", () => {
    // Removing the iframe is what stops a playing video.
    find("stage").replaceChildren();
    document.documentElement.classList.remove("has-dialog");
    setAddress(null);
  });

  open(new URLSearchParams(window.location.search).get("project"));
}

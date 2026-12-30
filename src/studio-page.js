// The page around the 3D studio: labels, the area list and the project panel.
import { mountProjectDialog } from "./dialog.js";
import { categories, projects } from "./projects.js";

mountProjectDialog();

const find = (name) => document.querySelector(`[data-${name}]`);
const canvas = find("canvas");
const panel = find("panel");
const status = find("status");
const help = find("help");
const areaLinks = [...document.querySelectorAll("[data-area]")];
const touch = matchMedia("(pointer: coarse)").matches;

let studio = null;
let open = null;

const labels = new Map(
  categories.map(({ id, label }) => {
    const tag = document.createElement("span");
    tag.textContent = label;
    find("labels").append(tag);
    return [id, tag];
  }),
);

function projectCard({ slug, title, type, ai, cover, tallMedia, coverPosition }) {
  const link = document.createElement("a");
  link.href = `projects.html?project=${slug}`;
  link.dataset.project = slug;
  const image = document.createElement("img");
  image.src = tallMedia ? cover : cover.replace("assets/projects/", "assets/projects-small/960/");
  image.alt = "";
  if (coverPosition) image.style.objectPosition = coverPosition;
  const name = document.createElement("h3");
  name.textContent = title;
  const info = document.createElement("p");
  info.textContent = type;
  if (ai) {
    const tag = document.createElement("span");
    tag.className = "ai-label";
    tag.textContent = ai;
    info.append(" ", tag);
  }
  link.append(image, name, info);
  return link;
}

function show(id) {
  const area = categories.find((category) => category.id === id) ?? null;
  const before = open;
  if ((area?.id ?? null) === before) return;
  open = area?.id ?? null;
  document.documentElement.classList.toggle("has-panel", Boolean(area));
  panel.hidden = !area;
  areaLinks.forEach((link) => {
    if (link.dataset.area === open) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  });
  if (area) {
    find("panel-title").textContent = area.label;
    find("panel-projects").replaceChildren(
      ...projects.filter((project) => project.category === area.id).map(projectCard),
    );
    panel.scrollTop = 0;
    find("panel-title").focus({ preventScroll: true });
    const link = areaLinks.find((item) => item.dataset.area === open);
    link.parentElement.scrollLeft = link.offsetLeft - (link.parentElement.clientWidth - link.offsetWidth) / 2;
  } else {
    // Back to the area that was open, so keyboard users keep their place.
    areaLinks.find((item) => item.dataset.area === before).focus({ preventScroll: true });
  }
  studio.show(open);
  const url = new URL(window.location.href);
  if (open) url.searchParams.set("area", open);
  else url.searchParams.delete("area");
  window.history.replaceState(null, "", url);
}

find("panel-close").addEventListener("click", () => show(null));
areaLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    if (!studio || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show(link.dataset.area);
  });
  link.addEventListener("pointerenter", () => studio?.hint(link.dataset.area));
  link.addEventListener("pointerleave", () => studio?.hint(null));
});

function fail() {
  if (open) show(null);
  studio = null;
  canvas.hidden = true;
  find("labels").hidden = true;
  help.hidden = true;
  status.textContent = "The 3D studio can't run on this device. The buttons below still open every project.";
}

try {
  // Loaded separately: the page and its links are ready before three.js is.
  const { createStudio } = await import("./studio/index.js");
  await document.fonts?.load("800 100px Archivo").catch(() => {});
  studio = await createStudio(canvas, {
    onOpen: show,
    onClose: () => show(null),
    onZoom: () => {},
    onFailure: fail,
    onFrame({ active, near, place }) {
      if (open) return;
      for (const [id, tag] of labels) {
        const [x, y] = place(id);
        tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
        tag.classList.toggle("is-active", id === active);
      }
      const text = near && !touch
        ? "Press E to open this area"
        : touch
          ? "Tap an area to see its projects. Pinch to zoom."
          : "Click an area, or walk with WASD. Scroll to zoom.";
      if (help.textContent !== text) help.textContent = text;
    },
  });
  if (import.meta.env.DEV) window.studio = studio;
  status.textContent = "";
  help.hidden = false;
  show(new URLSearchParams(window.location.search).get("area"));
} catch (error) {
  console.error(error);
  fail();
}

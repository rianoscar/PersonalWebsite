import { defineConfig } from "vite";
import { categories, projects } from "./src/projects.js";

// Where the site is live. Link previews (WhatsApp, LinkedIn) need full URLs:
// change this one line when the site moves to its own domain.
const siteUrl = "https://rianoscar.netlify.app";

const escape = (text) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

const filters = [
  { id: "all", label: "All", count: projects.length },
  ...categories.map(({ id, label }) => ({
    id,
    label,
    count: projects.filter((project) => project.category === id).length,
  })),
  { id: "ai", label: "Uses AI", count: projects.filter((project) => project.ai).length },
]
  .map(
    ({ id, label, count }) =>
      `<button type="button" data-filter="${id}" aria-pressed="${id === "all"}">${escape(label)} (${count})</button>`,
  )
  .join("\n            ");

// Tall covers are already small, so they have no 960px copy.
const coverSources = ({ cover, tallMedia }, first) => {
  if (tallMedia) return `src="${cover}"`;
  const small = (width) => `${cover.replace("assets/projects/", `assets/projects-small/${width}/`)} ${width}w`;
  const sizes = first
    ? "(max-width: 600px) 150px, (max-width: 1192px) 100vw, 1152px"
    : "(max-width: 600px) 150px, (max-width: 860px) 50vw, 410px";
  return `src="${cover}" srcset="${small(400)}, ${small(960)}, ${cover} 1600w" sizes="${sizes}"`;
};

const cards = projects
  .map(
    (project, index) => {
      const { slug, category, alt, title, type, ai, coverPosition } = project;
      const position = coverPosition ? ` style="object-position: ${coverPosition}"` : "";
      return `<a class="card" href="?project=${slug}" data-project="${slug}" data-category="${category}"${ai ? " data-ai" : ""}>
              <span class="card-media"><img ${coverSources(project, index === 0)} alt="${escape(alt)}"${index ? ' loading="lazy"' : ""} decoding="async"${position}></span>
              <h2>${escape(title)}</h2>
              <p>${escape(type)}${ai ? ` <span class="ai-label">${escape(ai)}</span>` : ""}</p>
            </a>`;
    },
  )
  .join("\n            ");

// The studio's areas are the categories. Without JavaScript or WebGL they are
// links to the filtered list.
const areas = categories
  .map(({ id, label }) => `<a href="projects.html?category=${id}" data-area="${id}">${escape(label)}</a>`)
  .join("\n          ");

// The project list is written into the HTML at build time from
// src/projects.js, so it is there without JavaScript and never drifts from it.
const projectList = {
  name: "project-list",
  transformIndexHtml: {
    order: "pre",
    handler: (html) =>
      html
        .replace("<!-- project-filters -->", () => filters)
        .replace("<!-- project-cards -->", () => cards)
        .replace("<!-- studio-areas -->", () => areas)
        .replaceAll("%SITE_URL%", siteUrl)
        .replaceAll("%PROJECT_COUNT%", String(projects.length)),
  },
};

export default defineConfig({
  plugins: [projectList],
  // public/ is copied to dist/ verbatim. src/projects.js refers to images as
  // plain strings ("assets/projects/..."), which the bundler cannot rewrite.
  publicDir: "public",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // Keep build output out of dist/assets/, which mirrors public/assets/.
    assetsDir: "build",
    rollupOptions: { input: ["index.html", "projects.html", "studio.html"] },
  },
});

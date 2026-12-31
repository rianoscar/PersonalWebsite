import "./main.js";

const list = document.querySelector("[data-project-list]");
const cards = [...list.children];
const buttons = [...document.querySelectorAll("[data-filter]")];
const status = document.querySelector("[data-filter-status]");

// On phones the filters scroll sideways, so keep the active one in view.
function revealActiveFilter() {
  const button = buttons.find((item) => item.getAttribute("aria-pressed") === "true");
  const row = button.parentElement;
  row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
}

// "ai" is a label that cuts across the categories; every other filter is one.
const matches = (card, filter) =>
  filter === "all" || (filter === "ai" ? "ai" in card.dataset : card.dataset.category === filter);

function applyFilter(filter) {
  const active = buttons.some((button) => button.dataset.filter === filter) ? filter : "all";
  list.classList.toggle("is-filtered", active !== "all");
  cards.forEach((card) => {
    card.hidden = !matches(card, active);
  });
  buttons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.filter === active));
  });
  revealActiveFilter();
  return active;
}

buttons.forEach((button) => {
  button.addEventListener("click", () => {
    const active = applyFilter(button.dataset.filter);
    const shown = cards.filter((card) => !card.hidden).length;
    status.textContent = `${shown} ${shown === 1 ? "project" : "projects"} shown`;
    // Kept in the address so a filtered list can be shared.
    const url = new URL(window.location.href);
    if (active === "all") url.searchParams.delete("category");
    else url.searchParams.set("category", active);
    window.history.replaceState(null, "", url);
  });
});

applyFilter(new URLSearchParams(window.location.search).get("category"));

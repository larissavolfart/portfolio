/**
 * Entry point: connects the carousel, the overlay pages, the language switch and the
 * hash router. Views are chosen by the URL hash, so every project has its own link:
 *   (empty)        home with the carousel
 *   #celina-flor   project page (any project id from content.js)
 *   #sobre         about page
 */
import { createCarousel } from "./carousel/carousel.js";
import { profile, projects } from "./content.js";
import { applyStaticTranslations, getLanguage, t, toggleLanguage } from "./i18n.js";
import { animateName } from "./name-animation.js";
import { renderAboutPage, renderProjectPage } from "./pages.js";
import { byId, escapeHtml, prefersReducedMotion } from "./utils.js";

const ABOUT_ROUTE = "sobre";
const OPEN_PAGE_DELAY = 650; // ms; lets the focus animation play before the page opens

const elements = {
  carousel: byId("carousel"),
  stage: byId("carousel-stage"),
  viewCursor: byId("view-cursor"),
  title: byId("carousel-title"),
  status: byId("carousel-status"),
  name: byId("name"),
  projectPage: byId("project-page"),
  aboutPage: byId("about-page"),
  navProjects: byId("nav-projects"),
  navAbout: byId("nav-about"),
  languageToggle: byId("language-toggle"),
};

let activeProjectIndex = 0;
let currentRoute = null;
let carousel = null;

const findProject = (route) => projects.find((project) => project.id === route);

// --- Carousel caption ------------------------------------------------------------------

function showActiveProject(index) {
  activeProjectIndex = index;
  const project = projects[index];
  elements.title.textContent = project.title;
  elements.status.textContent = `${project.title}, ${index + 1} ${t("of")} ${projects.length}`;
}

// --- Overlay pages -----------------------------------------------------------------------

function openPage(page, html) {
  page.innerHTML = html;
  page.scrollTop = 0;
  // Wait one frame so the browser sees the hidden state first and plays the transition.
  requestAnimationFrame(() => page.classList.add("is-open"));
}

const closePage = (page) => page.classList.remove("is-open");

function render(force = false) {
  const route = location.hash.slice(1);
  if (route === currentRoute && !force) return;
  currentRoute = route;

  const project = findProject(route);
  const isAbout = route === ABOUT_ROUTE;

  if (project) openPage(elements.projectPage, renderProjectPage(project));
  else closePage(elements.projectPage);

  if (isAbout) openPage(elements.aboutPage, renderAboutPage());
  else closePage(elements.aboutPage);

  elements.navAbout.setAttribute("aria-current", isAbout ? "page" : "false");
  elements.navProjects.setAttribute("aria-current", !project && !isAbout ? "page" : "false");

  if (carousel) {
    const pageIsOpen = Boolean(project) || isAbout;
    carousel.setPaused(pageIsOpen);
    if (!pageIsOpen) carousel.closeFocus();
    if (project) carousel.jumpTo(projects.indexOf(project));
  }
}

// --- Language -----------------------------------------------------------------------------

function updateLanguage() {
  applyStaticTranslations();
  const nextLanguage = getLanguage() === "pt" ? "EN" : "PT";
  elements.languageToggle.textContent = nextLanguage;
  elements.languageToggle.setAttribute("aria-label", t("switchLanguageLabel"));
  showActiveProject(activeProjectIndex);
  render(true);
}

elements.languageToggle.addEventListener("click", () => {
  toggleLanguage();
  updateLanguage();
});

// --- Carousel -----------------------------------------------------------------------------

function openActiveProject() {
  location.hash = projects[activeProjectIndex].id;
}

if (window.THREE && window.gsap) {
  carousel = createCarousel(elements.stage, elements.viewCursor, {
    items: projects.map((project) => ({ src: project.image, title: project.title, aspect: 3 / 4 })),
    panelHeight: 450,
    gap: 12,
    background: "#ffffff",
    entry: !location.hash, // no intro animation when arriving straight on a page
    onActiveChange: showActiveProject,
    onFocusChange(isFocused) {
      elements.carousel.classList.toggle("is-focused", isFocused);
      if (isFocused && !findProject(location.hash.slice(1))) {
        setTimeout(openActiveProject, prefersReducedMotion() ? 0 : OPEN_PAGE_DELAY);
      }
    },
    onEntryDone: (done) => elements.carousel.classList.toggle("is-ready", done),
  });
}

if (!carousel) {
  elements.stage.innerHTML = `<p class="fallback">${escapeHtml(t("noWebGL"))}</p>`;
  elements.carousel.classList.add("is-ready");
}

// --- Keyboard -----------------------------------------------------------------------------

elements.carousel.addEventListener("keydown", (event) => {
  if (!carousel || location.hash) return;
  const actions = {
    ArrowRight: () => carousel.next(),
    ArrowLeft: () => carousel.previous(),
    Enter: openActiveProject,
  };
  if (actions[event.key]) {
    event.preventDefault();
    actions[event.key]();
  }
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && location.hash) location.hash = "";
});

window.addEventListener("hashchange", () => render());

// --- Start --------------------------------------------------------------------------------

animateName(elements.name, profile.name);
updateLanguage();

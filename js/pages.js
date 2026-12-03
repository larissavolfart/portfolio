/** HTML for the overlay pages (one per project, plus About). All dynamic text is escaped. */
import { profile } from "./content.js";
import { getLanguage, t } from "./i18n.js";
import { escapeHtml } from "./utils.js";

const externalLink = (url, text, className = "") =>
  `<a${className ? ` class="${className}"` : ""} href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(text)}</a>`;

const projectUrl = (project) =>
  typeof project.url === "object" ? project.url[getLanguage()] : project.url;

export function renderProjectPage(project) {
  const copy = project[getLanguage()];
  const status = project.isLive ? ` · ${t("live")}` : "";
  const technologies = project.technologies.map((name) => `<li>${escapeHtml(name)}</li>`).join("");
  const visit = project.url
    ? externalLink(projectUrl(project), `${t("visit")} ${project.host}`, "visit-link")
    : `<span class="coming-soon">${t("comingSoon")}</span>`;

  return `
    <div class="page-layout gutter">
      <figure class="page-image">
        <img src="${project.image}" alt="${escapeHtml(project.title)}">
      </figure>
      <div class="page-text">
        <a class="back-link" href="#">${t("back")}</a>
        <h2>${escapeHtml(project.title)}</h2>
        <p class="meta">${escapeHtml(copy.category)} · ${project.year}${status}</p>
        <p class="description">${escapeHtml(copy.description)}</p>
        <p class="label">${t("technologies")}</p>
        <ul class="tech-list">${technologies}</ul>
        ${visit}
      </div>
    </div>`;
}

export function renderAboutPage() {
  const links = profile.links.map(({ label, url }) => externalLink(url, label)).join(" &nbsp; ");

  return `
    <div class="page-layout gutter">
      <div class="page-text">
        <a class="back-link" href="#">${t("back")}</a>
        <p class="about-name" aria-hidden="true">${escapeHtml(profile.name)}</p>
        <h2 class="visually-hidden">${t("aboutTitle")}</h2>
        <p class="description">${t("bio")}</p>
        <ul class="facts">
          <li><span>${t("stackLabel")}</span><span>${escapeHtml(profile.stack)}</span></li>
          <li><span>${t("languagesLabel")}</span><span>${t("languagesValue")}</span></li>
          <li>
            <span>${t("emailLabel")}</span>
            <span><a href="mailto:${profile.email}">${profile.email}</a></span>
          </li>
          <li><span>${t("linksLabel")}</span><span>${links}</span></li>
        </ul>
      </div>
    </div>`;
}

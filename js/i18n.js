/**
 * Language handling. Portuguese is the default; the visitor's choice is remembered
 * in localStorage (which can be unavailable, so every access is wrapped in try/catch).
 */
import { translations } from "./content.js";

const STORAGE_KEY = "lv-lang";
const DEFAULT_LANGUAGE = "pt";

function readSavedLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved in translations ? saved : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

let currentLanguage = readSavedLanguage();

export const getLanguage = () => currentLanguage;

/** Returns the interface text for a key in the current language. */
export const t = (key) => translations[currentLanguage][key];

export function toggleLanguage() {
  currentLanguage = currentLanguage === "pt" ? "en" : "pt";
  try {
    localStorage.setItem(STORAGE_KEY, currentLanguage);
  } catch {
    // Storage blocked: the choice simply lasts until the page is closed.
  }
}

/** Fills every element marked with data-i18n and updates the page language. */
export function applyStaticTranslations() {
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
  });
  document.documentElement.lang = currentLanguage === "pt" ? "pt-BR" : "en";
}

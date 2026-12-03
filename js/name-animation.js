/**
 * Name intro: every letter slides up from behind its word, which is an
 * overflow:hidden "window" (see .name-word in style.css), one letter after another.
 */
import { escapeHtml } from "./utils.js";

const FIRST_LETTER_DELAY = 0.25; // seconds
const DELAY_BETWEEN_LETTERS = 0.045; // seconds
const FONT_WAIT_LIMIT = 2000; // ms; animate anyway if the web font is slow

function buildLetters(element, text) {
  let letterIndex = 0;
  element.innerHTML = text
    .split(" ")
    .map((word) => {
      const letters = [...word]
        .map((letter) => {
          const delay = (FIRST_LETTER_DELAY + letterIndex++ * DELAY_BETWEEN_LETTERS).toFixed(3);
          return `<span class="name-letter" style="--delay:${delay}s">${escapeHtml(letter)}</span>`;
        })
        .join("");
      return `<span class="name-word" aria-hidden="true">${letters}</span>`;
    })
    .join("");
}

/** Waits for the Oswald font (so letters do not jump when it arrives), then animates. */
export function animateName(element, text) {
  const fontLoaded = document.fonts?.load
    ? Promise.race([
        document.fonts.load("500 46px Oswald"),
        new Promise((resolve) => setTimeout(resolve, FONT_WAIT_LIMIT)),
      ])
    : Promise.resolve();

  const start = () => buildLetters(element, text.toUpperCase());
  fontLoaded.then(start, start);
}

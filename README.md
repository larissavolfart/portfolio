# Larissa Volfart · Portfolio

Personal portfolio of Larissa Volfart, full stack developer.

A minimal one-page site: a liquid glass WebGL carousel shows the projects, each project opens a short page, and an About page lists the stack and contact details. Portuguese is the default language, with an English option.

## Stack

- HTML, CSS and vanilla JavaScript as native ES modules (no build step)
- [Three.js](https://threejs.org) r128 for the WebGL carousel
- [GSAP](https://gsap.com) 3.12 for the focus and entry animations
- Google Fonts: Geist, Oswald, Inter
- Hosted on Cloudflare Pages

## Structure

```
index.html                 page markup
css/style.css              styles, grouped by section
js/main.js                 entry point: wires carousel, pages, language and hash routing
js/content.js              projects, profile and interface copy (PT and EN)
js/i18n.js                 current language, translations, remembered choice
js/pages.js                HTML for the project and About pages
js/name-animation.js       letter-by-letter name intro
js/utils.js                small shared helpers
js/carousel/carousel.js    liquid glass carousel engine (Three.js + GSAP)
js/carousel/lens-shader.js lens settings and GLSL shaders
assets/images/             project images
assets/brand/              LV logo
_headers                   security and cache headers for Cloudflare Pages
```

To add or edit a project, change `js/content.js` only.

## How it works

- **Carousel**: the panels are rendered to an offscreen texture, then a fragment shader draws that texture through an elliptical lens that bends and splits colour at its rim. The lens is scaled to the band's width so the fold sits at the edges.
- **Routing**: the URL hash selects the view (`#celina-flor`, `#bookbrew`, `#open-gallery`, `#sobre`), so every project page has its own link.
- **Languages**: Portuguese by default, English on request; the visitor's choice is remembered in `localStorage`.
- **Accessibility**: keyboard arrows move the carousel, Enter opens a project, Escape goes back, and motion is reduced when the system asks for it.

## Development

```bash
npx serve .            # any static server works (ES modules need http://, not file://)
npm install            # only needed for formatting
npm run format         # format all files with Prettier
```

## Credits

The carousel engine is adapted from the [Liquid Glass Carousel](https://componentry.dev/docs/components/liquid-glass-carousel) component by Componentry (MIT License).

## Deploying changes

The site deploys automatically on Cloudflare Pages from `main`.

CSS and JS are served with `Cache-Control: max-age=0, must-revalidate` (see `_headers`): browsers keep a copy but check with the server before using it, so a new deploy is picked up on the next visit. This relies on the Cloudflare zone setting **Caching → Browser Cache TTL → Respect Existing Headers**.

Images and icons are not revalidated; when replacing one, change its file name or add a `?v=` query where it is referenced.

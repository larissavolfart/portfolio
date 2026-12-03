# Larissa Volfart · Portfolio

Personal portfolio of Larissa Volfart, full stack developer.

A minimal one-page site: a liquid glass WebGL carousel shows the projects, each project opens a short page, and an About page lists the stack and contact details. Portuguese is the default language, with an English option.

## Stack

- HTML, CSS and vanilla JavaScript (no build step)
- [Three.js](https://threejs.org) r128 for the WebGL carousel
- [GSAP](https://gsap.com) 3.12 for the focus and entry animations
- Google Fonts: Geist, Oswald, Inter

## Structure

```
index.html              page markup
css/style.css           styles
js/carousel.js          liquid glass carousel engine (Three.js + GSAP)
js/main.js              content, translations, hash routing, name animation
assets/images/          project images
assets/brand/           LV logo
```

## How it works

- **Carousel**: the panels are rendered to an offscreen texture, then a fragment shader draws that texture through an elliptical lens that bends and splits colour at its rim. The lens is scaled to the band's width so the fold sits at the edges.
- **Routing**: the URL hash selects the view (`#celina-flor`, `#bookbrew`, `#open-gallery`, `#sobre`), so every project page has its own link.
- **Languages**: all copy lives in `js/main.js`; the visitor's choice is remembered in `localStorage`.
- **Accessibility**: keyboard arrows move the carousel, Enter opens a project, Escape goes back, and motion is reduced when the system asks for it.

## Run locally

Any static server works:

```bash
npx serve .
# or
python3 -m http.server
```

## Credits

The carousel engine is adapted from the [Liquid Glass Carousel](https://componentry.dev/docs/components/liquid-glass-carousel) component by Componentry (MIT License).

## Deploying changes

The site deploys automatically on Cloudflare Pages from `main`.

CSS and JS files are cached by browsers for a long time (see `_headers`), so **every change to a file in `css/` or `js/` must bump its version** in `index.html` (for example `js/main.js?v=4` → `?v=5`). Otherwise visitors keep the old file.

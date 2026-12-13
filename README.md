# boopathiraja.dev

Boopathi Raja's portfolio. A Lovable project: Vite, React, TypeScript, Tailwind, with a Lovable Cloud database for
the contact form.

## The home page is "the desk"

`/` is a three.js scene, not a React page.

- `index.html` decides in its `<head>`, before anything is shown, whether a visit gets the desk: only at `/`, only
  in a browser with WebGL 2, and not after `?classic=1` (undo with `?classic=0`). The desk's markup sits in the
  `<template id="desk">` in the same file.
- `public/desk/` holds everything else as plain files, served as they are (no build step): `main.js` (the scene),
  `desk.css`, `data.js`, `games.js` and `board.js` (what it shows), `vendor/` (three.js 0.187), `assets/` and
  `covers/`.
- Every other address, and `/` itself where the desk cannot run, is the React app (`src/boot.tsx`): `/work`,
  `/work/:slug`, `/login`, `/admin`. `src/main.tsx` picks between the two and gives the desk's contact form its
  database call (`window.__deskSend`), the same insert into `contact_messages` as `ContactSection.tsx`.

After changing `src/data/projects.ts`, run `node scripts/desk-data.mjs`: it rewrites `public/desk/data.js`, the
desk's copy of the project list. A new project also needs its cover at `public/desk/covers/<slug>.png`.

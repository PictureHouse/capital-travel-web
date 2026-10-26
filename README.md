# 수도 여행 / Capital Travel

Travel the world's capitals on a 3D globe. The current country is highlighted, an airplane sits at
its capital, and after each city the plane takes off and flies a great-circle route to the next
capital while the globe turns to follow it.

## Modes

The home screen offers two modes; picking one opens its options (region, number of cities or
questions, and for travel mode the route).

- **여행 모드 / Travel mode**: the capital's name is shown and you type it as you see it (in
  Korean or English). Letters turn green as you type, and once the name is complete the plane
  flies on to the next city. The route can be random or nearest-first from where the plane is
  parked; the trip ends with the total distance flown and the route taken.
- **퀴즈 모드 / Quiz mode**: the country is shown and you name its capital, with hints, skips,
  score and streak.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static output in dist/
```

## Language

Korean for visitors in Korea, English for everyone else. The language is picked in this order:

1. `?lang=ko` or `?lang=en` in the URL
2. the language the visitor chose before with the toggle (saved in localStorage)
3. country from an IP lookup (`api.country.is`, then `ipapi.co`): `KR` → Korean
4. if the lookup fails: Korean when the time zone is `Asia/Seoul`

Answers are accepted in Korean or English in either mode, with alternative spellings and small typos.

## Structure

| Path | Purpose |
| --- | --- |
| `src/data/countries.js` | 196 countries: EN/KO names, capitals, coordinates, accepted alternatives |
| `src/globe.js` | Globe setup (globe.gl), country highlight, borders, flight animation, camera follow |
| `src/plane.js` | Low-poly airplane model (three.js) |
| `src/quiz.js` | Answer normalization and matching, hints, shuffling, travel typing progress, distances and routes |
| `src/i18n.js` | UI strings and language detection |
| `src/main.js` | Home/setup screens, travel and quiz flow, UI |
| `public/favicon.svg`, `public/favicon.ico`, `public/apple-touch-icon.png` | Site icon (the SVG is also the logo in the top bar; the ICO is the fallback for browsers without SVG favicons) |
| `public/textures`, `public/data` | Earth textures (three-globe examples) and country polygons (world-atlas 1:50m) |

The site name lives in `src/i18n.js` (`siteName`).

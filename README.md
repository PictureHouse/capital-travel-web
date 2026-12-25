# 수도 여행 / Capital Travel

> [!NOTE]
> **This repository is archived.** The game has moved into another website, and this standalone
> version is no longer deployed or maintained. The code is kept here for reference.
>
> **보관된 저장소입니다.** 게임은 다른 웹사이트의 콘텐츠로 옮겼고, 이 단독 버전은 더 이상 배포하거나
> 관리하지 않습니다. 코드는 참고용으로 남겨 둡니다.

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

Needs Node.js 20.19+ or 22.12+. There are no environment variables or API keys to set up.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static output in dist/
npm run preview  # serve the build locally
```

Assets are loaded from absolute paths (`/textures`, `/data`), so host the build at the root of a
domain or adjust those paths.

At runtime the page contacts Google Fonts and, to choose the language and the plane's starting
city, the IP lookup services listed below. It works without them.

## Language

Korean for visitors in Korea, English for everyone else. The language is picked in this order:

1. `?lang=ko` or `?lang=en` in the URL
2. the language the visitor chose before with the toggle (saved in localStorage)
3. country from an IP lookup (`api.country.is`, then `ipapi.co`): `KR` → Korean
4. if the lookup fails: Korean when the time zone is `Asia/Seoul`

Answers are accepted in Korean or English in either mode, including alternative spellings. Quiz mode
also forgives small typos; travel mode needs the full name.

## Structure

| Path | Purpose |
| --- | --- |
| `src/data/countries.js` | 196 countries: EN/KO names, capitals, coordinates, accepted alternatives |
| `src/globe.js` | Globe setup (globe.gl), country highlight, borders, flight animation, camera follow |
| `src/antimeridian.js` | Splits country polygons that cross the ±180° line (without it, highlighting Russia freezes the page) |
| `src/plane.js` | Low-poly airplane model (three.js) |
| `src/quiz.js` | Answer normalization and matching, hints, shuffling, travel typing progress, distances and routes |
| `src/i18n.js` | UI strings and language detection |
| `src/main.js` | Home/setup screens, travel and quiz flow, UI |
| `src/style.css` | All styles, including the mobile keyboard layout |
| `public/favicon.svg`, `public/favicon.ico`, `public/apple-touch-icon.png` | Site icon (the SVG is also the logo in the top bar; the ICO is the fallback for browsers without SVG favicons) |
| `public/textures`, `public/data` | Earth textures and country polygons (see [Credits](#credits)) |

The site name lives in `src/i18n.js` (`siteName`).

## Credits

- [globe.gl](https://github.com/vasturiano/globe.gl) and [three.js](https://threejs.org) render the globe,
  and [topojson-client](https://github.com/topojson/topojson-client) reads the country polygons.
- `public/data/countries-50m.json` is an unmodified copy from
  [world-atlas](https://github.com/topojson/world-atlas) 2.0.2, based on
  [Natural Earth](https://www.naturalearthdata.com) data.
- `public/textures` holds unmodified copies of the example images in
  [three-globe](https://github.com/vasturiano/three-globe).

The license texts for the copied files are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

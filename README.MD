# Fairway Finder

[![CI](https://github.com/PHTMGatt/Fairway-Finder/actions/workflows/main.yml/badge.svg)](https://github.com/PHTMGatt/Fairway-Finder/actions/workflows/main.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A full-stack golf trip planner for small groups. Find courses, plan driving routes, check the forecast for your tee date, track your handicap, and keep scorecards for every round — in one phone-friendly app.

**Live:** [fairway-finder.onrender.com](https://fairway-finder.onrender.com) · Accounts are invite-only, but **Guest** on the login page (or **See a sample round** on the home page) opens a 24-hour demo with no sign-up.

<p align="center">
  <img src="docs/screenshot.png" alt="Fairway Finder on desktop" width="640" />
  <img src="docs/screenshots/fairway-mobile.png" alt="Fairway Finder on mobile" width="200" />
</p>

---

## Features

- **Course finder** — search for courses, see tee boxes with course rating and slope, and save a course to a trip.
- **Trips and rounds** — plan a trip, add players, keep a scorecard per round, and review saved trips. The scorecard is built for one hand on the course: big − / + steppers, swipe between holes, a hole picker that shows progress at a glance, and scores entered with no signal are kept on the phone and sync when it comes back.
- **Works with no signal** — add it to the home screen; the app and your last five rounds open offline, even after closing it.
- **Directions** — driving routes with nearby stops along the way (Google Maps).
- **Weather** — current conditions plus a 10-day forecast (high / low, rain chance, wind, humidity per day), and the forecast for each saved trip date, with a °F / °C toggle (Open-Meteo, no API key needed).
- **Handicap tracker** — calculates a handicap index from live course rating and slope data and saves it to your profile.
- **Auth** — sessions in an HttpOnly, SameSite=Strict cookie; sign out everywhere, change password, download and delete your data; email-code sign-up verification and password reset; invite-only registration; time-limited guest demo (24 h, capped trips, rate-limited, cleaned up automatically).
- **Phone-first UI** — the course is where it's used: bottom tab bar, 44px tap targets, 16px inputs (no zoom on focus), notch and home-bar safe areas, skeleton loading on a weak signal. Desktop gets a full-height sidebar layout for showing it off.

## Tech stack

| Layer | Tools |
|---|---|
| Client | React 18, TypeScript, Vite, React Router, Apollo Client, `@vis.gl/react-google-maps` |
| Server | Node.js, Express, Apollo Server (GraphQL), Mongoose, JSON Web Tokens, Nodemailer |
| Data | MongoDB (Atlas in production), TTL indexes for guest cleanup |
| External APIs | Google Places / Routes / Geocoding and Maps JavaScript, GolfCourseAPI, Open-Meteo |
| Quality | ESLint, Node test runner (server), Vitest (client), Playwright + axe (browser tests on Chrome and Safari's engine), GitHub Actions |
| Hosting | Render |

Provider keys other than the browser Maps key stay on the server; the client talks to them through `/api/*` proxy routes that are rate limited.

## Getting started

**Prerequisites:** Node.js 22, a MongoDB connection string, and the API keys listed in [README_FairwayFinder_API_Setup.md](README_FairwayFinder_API_Setup.md).

```bash
git clone https://github.com/PHTMGatt/Fairway-Finder.git
cd Fairway-Finder
npm install            # installs root, client and server dependencies
```

Create `server/.env` and `client/.env` as described in the [API setup guide](README_FairwayFinder_API_Setup.md), then:

```bash
npm run build:dev      # build server and client, then run both in dev mode
```

The client runs on <http://localhost:3000> and the server on port 3001.

### Scripts

| Command | What it does |
|---|---|
| `npm run start:dev` | Run server and client with live reload |
| `npm run build` | Compile the server and build the client |
| `npm run lint` | ESLint over client and server source |
| `npm test` | Server tests (builds first) |
| `cd client && npx vitest run` | Client tests |
| `cd e2e && npm ci && npm run browsers && npm test` | Browser tests against the built app and a throwaway database: the round flow, no-signal play, accessibility (WCAG 2.2 AA) on every page. Run `npm run build` first |
| `npm run invite` | Create a sign-up invite code (`--dry-run` supported; see `server/src/scripts/createInvite.ts`) |

## Security

Automated checks run on every push: lint, build, tests, and a layered security pipeline (low / medium / high) defined in [`.github/workflows`](.github/workflows). Findings and fixes are tracked in [SECURITY_REPORT.md](SECURITY_REPORT.md).

## Weather: reused from my Weather App

The Weather page's forecast is built from my [Weather App](https://github.com/PHTMGatt/09-Weather-App) rather than written twice:

- **Forecast logic** — the Weather App's day-by-day rule (one reading per *local* calendar day, starting tomorrow, labelled in the place's own timezone, e.g. "Tue, Dec 23") lives in [`server/src/utils/dailyForecast.ts`](server/src/utils/dailyForecast.ts), adapted from its `weatherService.ts`.
- **Forecast cards** — its per-day cards (date, conditions icon, temperature, wind, humidity) became the shared [`client/src/components/WeatherForecast`](client/src/components/WeatherForecast) module, which adds the day's high / low and chance of rain.
- **Provider** — the Weather App uses OpenWeather (keyed, 5 days); Fairway keeps Open-Meteo (free, no key), which reports whole local days, so the Weather App's "slot closest to local noon" pick becomes a direct read and the forecast reaches 10 days.

Both are covered by tests (`server/test/daily-forecast.test.mjs`, `client/src/components/WeatherForecast/forecastModel.test.ts`).

## Roadmap

- Sharing a trip with the group via a link
- Tee-time booking integration

## Credits

- **Primary developer:** [Bryen Gatt](https://github.com/PHTMGatt)
- **Contributors:** Jarred Hampton · [Jared Owens](https://github.com/jaredowens) · [Hunter West](https://github.com/Frankthedestro) · [Nicholas Dear](https://github.com/n6dd)

## License

Released under the [MIT License](LICENSE).

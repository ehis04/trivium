# Trivium web app

Run the commands below from the `web/` folder.

The web and phone app for Trivium: tactical profiles for national teams. It shows how a team plays, what to do against it and whether results were earned by the play. It does not predict results.

Live: https://trivium-web-delta.vercel.app

![Home page](docs/home.jpg)

## What is in it

| Part | What it does |
|---|---|
| Teams and team pages | Three scores, style, advice for playing against the team, matches and every measure |
| Matches | A verdict on each match, with chances over time and a measure-by-measure comparison |
| Matchup lab | Two teams on one pitch, with draggable lines and what-if sliders. Rule-based, not tested against match outcomes |
| Pitch view, Graphs, Compare | Territory and shape on the pitch; scatter maps, rankings and heat tables |
| Ask | Questions in plain English over team-level tables |
| How it was built, Methods, Tables | The method and its limits, repeatability of every measure, and downloads |

![Team page](docs/team.jpg)

![Matchup lab](docs/matchup.jpg)

## Build

A static Next.js export that reads the Trivium data service (from the [main project](../README.md)). Charts and pitches are custom SVG. Pages keep their state in the address (`?level=&tournament=&team=`), so the export has no server routes.

```bash
npm install
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run build   # writes out/
node e2e/static-server.mjs                                # serves out/ on :4020
```

Start the data service with `TRIVIUM_CORS_ORIGINS` set to the web origin. `NEXT_PUBLIC_SITE_URL` sets the address used in link previews and the sitemap.

## Test

```bash
npm run lint && npm run typecheck
npm run e2e   # builds against a mock service with made-up data, then runs Playwright (phone and desktop), including accessibility checks
```

## Offline and phone apps

- A service worker keeps the app and the data already read for use without a connection; the Methods page has "Save for offline".
- The role (coach, analyst, fan, federation) is stored on the device and can be set with `?role=`.
- Android and iOS projects are built with Capacitor: `NEXT_PUBLIC_API_URL=<service address> npm run cap:sync`. Store texts are in `store/`.

## Deploy

```bash
API_URL=<service address> ./deploy/deploy-web.sh
```

## Credits

Photographs are from Wikimedia Commons under the licences listed on the Photo credits page. Flags are from the flag-icons project (MIT).

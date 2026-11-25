# trivium-web

Web app for the Trivium tactical profiles: a static Next.js export that reads the Trivium data service.

## Run

```bash
npm install
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run build   # writes out/
node e2e/static-server.mjs                                # serves out/ on :4020
```

Start the data service from the trivium repo with `TRIVIUM_CORS_ORIGINS` set to the web origin.

## Test

```bash
npm run lint && npm run typecheck
npm run e2e        # builds against a mock service with made-up data, then runs Playwright (phone and desktop)
```

## Notes

- Pages keep their state in the address (`?level=&tournament=&team=`), so the export has no server routes.
- `public/sw.js` keeps the app shell and every JSON answer for use offline; the Methods page has "Save for offline".
- The role (coach, analyst, fan, federation) is stored on the device and can be set with `?role=`.

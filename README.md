# Jordan Lowder | Quality Engineering Portfolio

A Senior SDET portfolio and Playwright playground. The exercises use synthetic data to demonstrate form validation, accessible interactions, exact data comparisons, request races, and offline recovery. The companion suite tests those behaviors against the application.

## Run locally

Use Node 24 and npm 11.17.0. The exact Node version is in `.node-version`.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. The portfolio, case study, and browser-local exercises work without a database or API.

The optional local review exercise reads synthetic SQLite records through Fastify. Its service binds to loopback and its browser route is limited to a dedicated development mode. [Local review records](docs/REVIEW_RECORDS_API.md)

## Verify

```sh
npm exec -- playwright install chromium firefox webkit
npm run check
npm run test:e2e
npm run test:critical
npm run test:review-browser
npm run test:pages
```

The Chromium suite runs against the production preview. The critical matrix covers selected Chromium, Firefox, and WebKit journeys. The local review suite tests the browser and API against temporary SQLite databases. The Pages checks serve both static layouts locally and exercise clean URLs, browser history, and the offline guide.

The GitHub Actions workflow runs repository checks, Chromium, the isolated local review tests, and the Pages smoke checks. Pushes to the default branch also run the three-engine critical matrix. Manual runs can include that matrix.

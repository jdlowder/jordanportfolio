# Jordan Lowder | Quality Engineering Portfolio

A Senior SDET portfolio and Playwright playground. The exercises use synthetic data to demonstrate form validation, accessible interactions, exact data comparisons, request races, and offline recovery. The companion suite tests those behaviors against the application.

## Run locally

Use Node 24 and npm 11.17.0. The exact Node version is in `.node-version`.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. The portfolio, case study, and browser-local exercises work without a database or API.

The optional local review exercise reads and edits synthetic SQLite records through Fastify. Its service binds to loopback and its browser route is limited to a dedicated development mode. [Local review records](docs/REVIEW_RECORDS_API.md)

## Verify

```sh
npm exec -- playwright install chromium firefox webkit
npm run check
npm run test:e2e
npm run test:critical
npm run test:review-browser
npm run test:pages
```

The Chromium suite runs against the production preview. The critical matrix covers selected Chromium, Firefox, and WebKit journeys. The local review suite tests the browser and API against temporary SQLite databases. The Pages checks serve both static layouts locally and exercise clean URLs, browser history, and the offline guide. Run `npm run test:e2e:sharded` for the concurrent Chromium rehearsal, or `npm run test:pages:rollback` for the local static-serving rehearsal.

The Workshop signup tests cover the required track, keyboard topic selection, and reset after validation. The date-range tests check leap-day bounds, correction from the focused field, and live-status text containing both confirmed dates.

[Workshop attendance](docs/WORKSHOP_ATTENDANCE.md) groups synthetic seats by track, supports shareable calendar-date filters, and downloads the applied report as CSV. The companion suite also checks frame boundaries across two loopback origins and competing status edits from independent browser contexts.

The homepage capability chooser can share a direct link to Applied AI or Product engineering. Browser Back and Forward restore the chosen panel.

Resource CSV announces validated record counts and total duration through a persistent status. Keyboard reset clears the preview and returns focus to the chooser.

Workshop attendance announces current totals after Apply and Reset, and announces history changes while preserving focus. Review queue confirms repeated commands and returns focus to the collapsed menu trigger. Workshop readiness can pause a poll and resume at the next unconfirmed result. Saved kit list notifies same-base tabs after a changed commit while retaining their drafts. The local review screen preserves the last confirmed records during a failed refresh and restores editing after a successful retry.

The case study links directly to the execution evidence heading and shows the command for the local two-session SQLite test. Session capacity offers mixed-state bulk selection. Workshop attendance can compare seat fill by track using the same applied dates as its table and CSV. The evidence panel bounds each response while streaming. Pages verification checks the shared HTML and route metadata for each generated document.

On controlled reloads of the offline guide, its service worker checks successful responses before display. A rejected response opens the saved guide or a recovery page. Resource feeds reject oversized JSON while downloading. The browser suite verifies that closing or replacing a preview ends its unfinished transfer. The evidence status includes the reason when results are unavailable.

Workshop readiness keeps confirmed results when a feed response exceeds its limit and lets the visitor retry that check. Completed test plans print with white margins in dark appearance. Regional Schedule treats a held Enter key as one start or cancel action. The CSV tests verify that changing the applied filters or leaving the library revokes the obsolete download URL and preserves earlier downloads.

The GitHub Actions workflow runs repository checks, Chromium, the isolated local review tests, and the Pages smoke checks. Pushes to the default branch also run the three-engine critical matrix. Manual runs can include that matrix.

The **Review execution evidence** workflow runs by manual dispatch on the approved main commit. It retains one JSON file of run metadata and browser counts. With approval, the **Pages release candidate** workflow can attach that file using its Actions artifact ID and the SHA-256 of the unmodified JSON. Leaving both inputs blank builds the site without a summary.

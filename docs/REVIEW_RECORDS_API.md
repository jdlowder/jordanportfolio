# Local review records API

Fastify serves synthetic review records from SQLite. The local review screen reads and edits their statuses through the real service.

## Run locally

From the repository root with the supported Node 24 runtime:

```sh
npm ci
npm run migrate:api
npm run seed:api
npm run dev:api
```

Open `http://127.0.0.1:4186/api/review-records`. Stop the service with Ctrl+C. The database lives in `apps/api/.cache/reviews.sqlite`. Schema migration 2 gives existing rows version 1 while preserving their titles and statuses. Seeding fills the three known synthetic IDs. Repeating setup preserves existing records, statuses and versions. A migrated database with no seed returns an empty collection. Run migration before starting the server, then seed when sample records are needed.

## Local browser exercise

With the API running, start `npm run dev:review` in a second terminal. Open the Playground's **Async & network** area and select **Open local review records**. The catalog and exercise are available in the dedicated local development mode. Vite forwards the fixed review endpoint to loopback.

The page load starts on entry. It announces loading, a confirmed empty collection, or its loaded synthetic records. A failed or invalid response offers Retry loading. A request times out after eight seconds, including its body. An unfinished response also stops as soon as it exceeds 60,000 bytes. Refresh starts another read and keeps keyboard focus on the same action. During a pending or failed refresh, the last confirmed rows stay visible and read-only, with a message explaining their state. If the last load was empty, the message says so. A successful response replaces the previous result and enables editing on the returned records. Leaving the exercise cancels its request and discards the displayed records. Ordinary development, production preview and static Pages omit the local route and proxy.

Choose **Edit status** on a row, select a status, then choose **Save status**. The editor starts with the row's saved status and version. A successful save persists across reloads and returns focus to the row action. Cancel discards the draft and returns focus to the same action. An unconfirmed save leaves the draft in place. Retry can reveal that the earlier request already committed. Leaving during a save closes the client request. A server write that already completed is still durable.

When another client saves first, the editor shows the current version and status, preserves the draft, and pauses saving. **Use latest version** adopts the server version and returns focus to the status selector. Saving again requires a separate action with that version. Two independent browser sessions can try this by editing the same record while both still have the same saved version. After one saves, the other must review the newer version before it can save its draft. The first session can refresh to see the accepted edit.

## HTTP contract

| Request                             | Result                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| `GET /api/review-records`           | 200 with `synthetic: true` and `records`, up to 100 rows in ascending ID order. |
| `GET /api/review-records/REV-102`   | 200 with `synthetic: true` and the matching `record`.                           |
| `PATCH /api/review-records/REV-102` | 200 with the updated `record`, or 409 with the current `record` on a conflict.  |
| Valid ID with no record             | 404 with `message: "Review record not found."`.                                 |
| Malformed ID or any query parameter | 400 with Fastify validation feedback.                                           |

An ID consists of `REV-` and three digits. A path parameter longer than 100 characters receives 414 from the router before route validation. Each record contains its ID, title, status and positive integer version. The status is `ready` or `needs-review`. Responses handled by the API routes use `Cache-Control: no-store`.

An edit accepts JSON with only `status` and the last observed `version`. A successful write increments that version by one in the same SQL statement that updates the status. Each accepted PATCH advances the version, including an explicit save of the current status. A stale PATCH leaves the row intact. Edit payloads are limited to 1 KiB. Invalid values return 400, unsupported media types return 415, and oversized bodies return 413.

The listener binds to IPv4 loopback. Edits require a loopback socket and a loopback Host with an explicit port. If the browser sends Origin, it must match that Host. The Vite development proxy preserves the request Host for this check. Direct local API tests can omit Origin. The service handles only synthetic data on this machine. Static Pages has no dependency on the API or database. Any public mutation requires separate approval and server-enforced identity and workspace isolation.

## Verification

`npm run test:api` uses Playwright APIRequestContext against real ephemeral HTTP listeners and SQLite files. Each test creates and cleans up its own database and HTTP client. Tests verify migration from the old schema, setup preserving existing rows, edit isolation between listeners, concurrent saves, and rejection without mutation. The tests never modify the demo database. The repository's `npm run check` includes this lane.

`npm run test:review-browser` starts independently configured Vite and Fastify listeners with a separate temporary database per test. It reconciles reads and edits with the live API and reloads saved changes. One test submits two different drafts from separate browser contexts against the same record version. It checks the successful and conflicting responses, the exact persisted record, the rejected editor's review and retry, and the other editor's refreshed display. A scoped intercepted response simulates a lost acknowledgment after a committed write. The refresh recovery case keeps the last rows visible during a simulated 503 and uses the live API to verify the recovered version and the next successful edit. The suite also checks the read deadline and response-size limit, request cancellation on the edit deadline and route exit, narrow dark-mode accessibility, keyboard focus, and the production boundary.

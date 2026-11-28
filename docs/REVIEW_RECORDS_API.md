# Local review records API

Fastify serves synthetic review records from SQLite. The local review screen presents those same records through the real service. Editing is a planned follow-up.

## Run locally

From the repository root with the supported Node 24 runtime:

```sh
npm ci
npm run migrate:api
npm run seed:api
npm run dev:api
```

Open `http://127.0.0.1:4186/api/review-records`. Stop the service with Ctrl+C. The database lives in `apps/api/.cache/reviews.sqlite`. Migration creates version 1 of the schema. Seeding fills the three known synthetic IDs. Repeating either setup command preserves existing rows. Starting the service opens the migrated database read-only. A migrated database with no seed returns an empty collection. Run the migration command before the seed or server.

## Local browser exercise

With the API running, start `npm run dev:review` in a second terminal. Open the Playground's **Async & network** area and select **Open local review records**. The catalog and exercise are available in the dedicated local development mode. Vite forwards the fixed review endpoint to loopback.

The page load starts on entry. It announces loading, a confirmed empty collection, or its loaded synthetic records. A failed or invalid response offers Retry loading. A request times out after eight seconds, including its body. An unfinished response also stops as soon as it exceeds 60,000 bytes. Refresh starts another read and keeps keyboard focus on the same action. Leaving the exercise cancels its request and discards the displayed records. Ordinary development, production preview and static Pages omit the local route and proxy.

## HTTP contract

| Request                             | Result                                                                          |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| `GET /api/review-records`           | 200 with `synthetic: true` and `records`, up to 100 rows in ascending ID order. |
| `GET /api/review-records/REV-102`   | 200 with `synthetic: true` and the matching `record`.                           |
| Valid ID with no record             | 404 with `message: "Review record not found."`.                                 |
| Malformed ID or any query parameter | 400 with Fastify validation feedback.                                           |

An ID consists of `REV-` and three digits. A path parameter longer than 100 characters receives 414 from the router before route validation. Each record contains its ID, title and status. The status is `ready` or `needs-review`. This slice exposes no write operation. Responses handled by the API routes use `Cache-Control: no-store`. The local server binds only to loopback. The Pages build has no dependency on this process or database.

## Verification

`npm run test:api` uses Playwright APIRequestContext against real ephemeral HTTP listeners and SQLite files. Each test creates and cleans up its own database and HTTP client. An isolation case runs two listeners with independently initialized databases, changes one fixture through SQL, repeats setup, and checks that the independent values stay distinct. The tests never modify the demo database. The repository's `npm run check` includes this lane.

`npm run test:review-browser` starts independently configured Vite and Fastify listeners with a separate temporary database per test. It compares the normal browser and API results with known literals that include an extra SQL fixture row, exercises a real empty database, and injects only the named response failures. The suite checks the deadline, the response-size limit, and narrow dark-mode accessibility. It also verifies that preview mode cannot enable the proxy. The production-preview suite checks that the local catalog entry and route are absent.

# Workshop attendance

Open **Workshop attendance** from the Playground's **Tables** area at `/lab/tables/workshop-attendance`. The report uses six fixed synthetic sessions. It groups sessions by track and adds both seats filled and seats offered. Each number counts seats at a session. The report measures attendance across sessions.

| Calendar day | Track                | Attended | Seats |
| ------------ | -------------------- | -------- | ----- |
| 2028-02-28   | Browser testing      | 8        | 12    |
| 2028-02-29   | Browser testing      | 12       | 12    |
| 2028-02-29   | Accessibility review | 15       | 20    |
| 2028-03-01   | Data validation      | 6        | 10    |
| 2028-03-03   | Accessibility review | 9        | 12    |
| 2028-03-03   | Data validation      | 0        | 8     |

## Dates and results

The reporting window runs from February 28 through March 3, 2028. Both selected calendar endpoints count, independent of browser time zone. Leap Day alone yields two sessions with 27 of 32 seats filled. March 2 has an empty result. The default window yields six sessions with 50 of 74 seats filled. A matching session with zero attendance still contributes one session and its offered seats.

- Edits are drafts until **Apply dates**. An incomplete, out-of-window, or reversed draft keeps the applied report and CSV. The form focuses the affected date and gives a correction. A valid apply focuses the results heading after the matching description is rendered. The heading describes the applied totals or the empty result.
- The URL fields are `from` and `through`, written in that order. Omitted fields use the corresponding defaults. Out-of-window, malformed, reversed and duplicate date parameters restore the full window. Normalization replaces the current history entry and drops unrelated query parameters.
- Reload and browser history restore applied dates. A Back or Forward change announces the restored dates and report through a live status without moving focus. Initial entry and reload keep that status quiet. **Reset dates** restores the full window, clears draft errors and focuses results. Applying or resetting an unchanged range keeps the current history entry.
- Track rows use the fixed order Accessibility review, Browser testing, Data validation. Tracks with zero matching sessions are omitted. An empty report displays an explanation. The table has scoped headers, an explicit total row, and contained horizontal scrolling for narrow screens.
- The CSV is `synthetic-workshop-attendance.csv` with columns `from`, `through`, `track`, `sessions`, `attended`, and `seats`. It preserves applied dates, displayed order and the total. An empty result exports the header alone. Fields are quoted and rows use CRLF.

The versioned application source owns the fixed fixture and calculates the rows, totals and CSV locally. The applied dates live in the URL.

```sh
npm run test:e2e -- tests/e2e/workshop-attendance.spec.ts
```

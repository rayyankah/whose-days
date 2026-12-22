# Whose Days

**When a garment order ships late, the factory pays for the plane, even when the buyer sat on the sample for nine days.**

Whose Days is a Forge app for Jira and Rovo. It keeps the clock on every step of a garment order's Time & Action (T&A) plan, works out how many days of a late ship date are the buyer's and how many are the factory's, warns the day a late buyer approval starts to move the ship date, and drafts the request for a revised date from the dated record.

Entry for Codegeist 2026, category *Apps for Specialized Industries*. **[Install it into Jira](https://developer.atlassian.com/console/install/7855924c-7b43-4031-a9d7-2c240e1c2d9e?signature=AYABeAZli5TMkw09bOMYXc1RQe4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbLb5dlVjDY8onxd441Yj1QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGZRigUoTBvDCUbptQIBEIA7oDvmEZyP15pYuNd1MiMB0X04C%2BaXN4wq%2BpkVlkiLTcX2OA5tUoQ2zjAzKq6r7JFqEDiyhWg%2FdeLleswAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGkfvuMFneQRM0sXymrFWHoAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM9LvZ8Hw4%2B6Gx0dyVAgEQgDuLQglQ6d%2F%2BCqDoJUVDFGlhwP9VNLj8XFxp%2BJGrgfWMyYIqFYXo6yZK1dPhjZiBT6nGvlujkN6JVW8GWgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAUHBlOtwXCmWtVi9OLwYBiMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAykMVXWKRFqmLhGEP8CARCAO%2Bu7pFpplw1Fp%2BVKCrdlx%2FzS77QxiqMVtDEoLzu%2BAQIubqr3TsVXVqnBkiDipkC6W4NOzI0ENZiiSUmrAgAAAAAMAAAQAAAAAAAAAAAAAAAAABaUMq62pcfjEv7KbIJr4xv%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADK2i2Y5xUBRYy4NjK2RXucyqBHJywpuAuxl0wK1usKKCzXzIrmAmXl29S04lQ37zHeekPHk%2FzC4byd5F0FX1ZgZ6Ug%3D&product=jira)**, then follow [docs/JUDGES.md](docs/JUDGES.md) (about 5 minutes, no keys or outside accounts).

## The problem

Export orders run on a T&A plan: lab dips, fit sample, bulk fabric, PP sample, cutting, sewing, finishing, final inspection, ex-factory. Several steps wait on the buyer's approval, and the plan says how many days the buyer has for each. When an approval comes late, the time left for production shrinks. If the goods then have to be flown, the factory pays: buyers generally bear the cost of shipping, but when goods are airlifted the manufacturers bear the transport costs, at around $8 to $10 per kg, and late orders also draw discount demands (Reuters, May 2023; see docs/SOURCES.md). The approvals that caused a delay are scattered across email threads, so the factory cannot show whose days they were until it is too late to agree a new date.

## What it does

- **Whose days?** For each order: forecast ex-factory, days late, and a but-for split of those days: the buyer's, the factory's, and shared. The three always add up to the days late.
- **The strip.** The critical path drawn day by day, blue for the factory, orange for the buyer, darker where a side went beyond its agreed time.
- **Act now.** When a buyer approval is past its agreed days *and* on the critical path, the page and the daily check say: "PP sample approval is 4 days past the agreed 5. Ex-factory moves 4 days. Ask the buyer for a revised date today."
- **If it has to fly.** An estimate of the air freight (pieces × weight × rate, all three shown on screen and the rate editable), split by whose days they were. A starting point for the conversation, not a quote or a claim.
- **Draft request.** A polite email with the dated record (sent on, replied on, days agreed) asking the buyer to confirm the new date or say how to recover the time. Built only from recorded dates.
- **Fair both ways.** When the days are the factory's, it says so and drafts nothing to the buyer.
- **Rovo agent.** "Which orders need a revised ex-factory date today?", "Why is PO-4521 late, and whose days were they?", "Draft the revised date request for PO-4533". The agent answers from the same engine as the page, so the numbers always match.
- **MCP tools.** The same three actions are exposed through `rovo:mcp`, so other agents and MCP clients get the same answers.
- **Runs on Jira data.** Orders are work items, T&A steps are their sub-tasks; who had each step comes from the status history. One button loads the fictional sample season into a project as real work items.
- **Buyer keeps emailing.** A buyer approval can run through a Jira Service Management request. The buyer just replies to the email; the request's thread becomes the clock: sent starts the buyer's days, the reply stops them, a resubmission starts them again. Reminders and internal notes never stop the buyer's clock.
- **On the work item.** A panel shows the order's whose-days view on the order and on each of its steps.
- **Teamwork Graph.** Once a site admin connects it, each order's delay record (whose days, the dated record, any act-now alert) is published as a document linked to the order's work item, so Rovo Search and other agents can find it.
- **Permissions.** Before showing a project's orders, on the page or through Rovo, the app checks that the person asking may see that Jira project.
- **Daily check.** Once a day, the first time an act-now alert appears on an order, Whose Days comments on that order's work item so its watchers hear about it from Jira.

## Method

But-for analysis on the T&A network, the same idea as the "collapsed as-built (or but-for)" method used for construction delay claims (Society of Construction Law Delay and Disruption Protocol, 2017, para 11.6(f)). Everything is counted against the agreed ex-factory date:

1. Forecast: every step with its real duration so far (or its forecast if in progress) gives the forecast ex-factory and the days late.
2. But-for buyer: the same network with no buyer step longer than agreed. The late days that disappear are the buyer's.
3. But-for factory: the same for factory steps. The late days that disappear are the factory's.
4. Shared: days that disappear only when both sides keep to time (both late at once on parallel paths), or when either side alone keeping to time would have saved them.

Buyer's + factory's + shared = days late, so no side is ever counted for more days than the order is actually late. If the factory has made up time, only the days still late are split.

Clock rules: a gap before a segment belongs to that segment's party; a step that could start but has not is its owner's idle time; rework after a buyer changes the standard (for example a new colour standard) is the buyer's time; rework after a rejection is the factory's.

It is a record for agreeing a new date early, not a legal finding.

## Sample season

Six fictional orders from a fictional factory, generated relative to today so the demo never goes stale. Each story is checked by a test:

| Order | Story |
|---|---|
| PO-4521 | Lab dips waited 12 days for approval against 5 agreed. 9 days late: 7 the buyer's, 2 the factory's. |
| PO-4533 | PP sample approval overdue now, on the critical path: act-now alert, ship date moves 4 days. |
| PO-4540 | On track. |
| PO-4547 | Bulk fabric 6 days late: the factory's own days. No request drafted. |
| PO-4552 | Buyer changed the colour standard; the re-dye counts as the buyer's time: 8 buyer's days. |
| PO-4560 | Shipped 3 days late, all the factory's. |

## Layout

```
src/engine/      pure JS, no Forge dependencies: dates, network (CPM), attribution, freight, draft
src/sample/      sample season and the T&A template (71 planned days)
src/jira/        Jira work items, status history and JSM threads -> orders; sample loader
src/notify.js    daily act-now comments (new alerts only)
src/graph/       Teamwork Graph connector: delay records as documents
src/index.js     Forge resolver, Rovo actions, daily scheduled check
src/store.js     season source (built-in sample or this project's work items) and settings (Forge KVS)
src/frontend/    Jira project page and work item panel (UI Kit)
test/            node:test suites (63 tests)
scripts/         demo.js (console demo), check-forge.cjs (offline manifest + UI Kit checks)
manifest.yml     Forge manifest
```

## Run the tests

Needs Node 22.12 or later (ES module detection), no install:

```
npm test                 # 63 tests
npm run check            # Forge manifest validation + page type-check (needs the Forge CLI)
```

## See it without Forge

```
node scripts/demo.js            # season table, act-now alerts, draft for PO-4521
node scripts/demo.js 2026-12-08 PO-4547
```

## Deploy (Forge)

```
npm install -g @forge/cli     # 14.2.0 on Node < 24.22.1; latest otherwise
npm install
forge login
forge register
forge lint
forge deploy
forge install   # choose Jira and your development site
```

## Status

Live in production (Runs on Atlassian eligible). Tested on a Jira Cloud site: the season page, the sample loader, the work item panel, a status change moving the forecast, the Rovo agent, the daily check, and the Teamwork Graph connector with the records found by Rovo Search. The Jira Service Management email clock is coded and covered by tests, but has not been run on a live service desk yet.

The sample season's agreed days per step are a reasonable illustration, not industry data.

Built with help from an AI coding assistant (Claude Code). The delay calculation itself uses no AI: it is plain, tested code.

## Privacy and licence

[Privacy policy](PRIVACY.md). Code under the [MIT licence](LICENSE).

# Whose Days

[![tests](https://github.com/rayyankah/whose-days/actions/workflows/test.yml/badge.svg)](https://github.com/rayyankah/whose-days/actions/workflows/test.yml)

**When a garment order runs late, who really caused it?** Whose Days is a Forge app for Jira and Rovo that shows how many of the late days came from the buyer and how many came from the factory. It warns the factory as soon as a slow approval starts to push the ship date back, and it writes the email asking for a new date.

**[Try it in your browser](https://rayyankah.github.io/whose-days/demo/)** (no install) · **[Install it in Jira](#install-it-in-jira)** · **[Judges' guide](docs/JUDGES.md)**

![The season page in Jira](docs/images/season.png)

Entry for Codegeist 2026, category *Apps for Specialized Industries*, with the Atlassian MCP bonus. It also has a Rovo agent and a Teamwork Graph connector. All orders, buyers and factories shown are fictional.

## The problem

An export order runs on a Time & Action (T&A) plan: lab dips, fit sample, bulk fabric, pre-production (PP) sample, cutting, sewing, finishing, inspection, ex-factory. Several steps wait on the buyer's approval, and the plan says how many days the buyer has for each.

Buyers often run over. In a 2018 supplier survey, only about 16 percent of buyers met every deadline they had agreed before production. The factory still carries the cost: 35 percent of textile and clothing suppliers in a 2016 survey said buyers penalised them for missed deadlines, and in May 2023 an industry leader in Bangladesh told Reuters that manufacturers bear the transport cost when goods are airlifted. Links, and what each source does and does not support, are in [docs/SOURCES.md](docs/SOURCES.md).

The dates that would settle it are scattered across email threads. By the time someone digs them out, the plane is booked.

## What it does

- Splits each order's late days into the buyer's, the factory's and shared. The three always add up to the days late.
- Puts an order at the top of the page when an overdue approval starts to move its ship date: "PO-4533: ask the buyer today."
- Draws the critical path day by day, orange for the buyer and blue for the factory, darker where a side went past its agreed time.
- Shows what waiting costs: the ship date if the buyer answers today, in 3 days or in a week.
- Drafts a polite request for a new date from the recorded dates. You edit it and send it yourself.
- Records the new date once the buyer agrees. The order gets the new due date and a dated comment, new slips are counted from the new date, and the days already lost stay on the record.
- Keeps a record per buyer: approvals on time, the slowest one, late days and what they could cost in air freight.
- Says so when the days are the factory's own, and drafts nothing to the buyer.
- Estimates the air freight if the order has to fly, split by the same days. Pieces, weight and rate are on screen, and you can change the rate.
- Takes your own orders through a form, or up to 30 at a time pasted from Excel. Each becomes a Jira work item with 13 step subtasks, and you set the agreed days for every step.
- Shows the same view in a panel on the order and on each of its steps.
- Answers questions through a Rovo agent, and offers the same four actions to other AI tools over MCP.
- Publishes a delay record per order to the Teamwork Graph, so Rovo Search can find it (once a site admin connects it).
- Comments on an order's work item, in a daily check, the first time it needs action.

![Whose days were they, on PO-4521](docs/images/whose-days.png)

![What waiting does to the ship date](docs/images/waiting.png)

## Install it in Jira

**[Install Whose Days](https://developer.atlassian.com/console/install/7855924c-7b43-4031-a9d7-2c240e1c2d9e?signature=AYABeAZli5TMkw09bOMYXc1RQe4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbLb5dlVjDY8onxd441Yj1QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGZRigUoTBvDCUbptQIBEIA7oDvmEZyP15pYuNd1MiMB0X04C%2BaXN4wq%2BpkVlkiLTcX2OA5tUoQ2zjAzKq6r7JFqEDiyhWg%2FdeLleswAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGkfvuMFneQRM0sXymrFWHoAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM9LvZ8Hw4%2B6Gx0dyVAgEQgDuLQglQ6d%2F%2BCqDoJUVDFGlhwP9VNLj8XFxp%2BJGrgfWMyYIqFYXo6yZK1dPhjZiBT6nGvlujkN6JVW8GWgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAUHBlOtwXCmWtVi9OLwYBiMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAykMVXWKRFqmLhGEP8CARCAO%2Bu7pFpplw1Fp%2BVKCrdlx%2FzS77QxiqMVtDEoLzu%2BAQIubqr3TsVXVqnBkiDipkC6W4NOzI0ENZiiSUmrAgAAAAAMAAAQAAAAAAAAAAAAAAAAABaUMq62pcfjEv7KbIJr4xv%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADK2i2Y5xUBRYy4NjK2RXucyqBHJywpuAuxl0wK1usKKCzXzIrmAmXl29S04lQ37zHeekPHk%2FzC4byd5F0FX1ZgZ6Ug%3D&product=jira)** on a Jira site where you are an admin, then add the **Whose Days** tab to a team-managed space. The sample season opens at once. [docs/JUDGES.md](docs/JUDGES.md) walks through everything in five minutes.

## How it works

![How Whose Days is built](docs/images/architecture.png)

The method is "but-for" analysis on the order's network of steps, the idea behind the "collapsed as-built (or but-for)" method for construction delays (Society of Construction Law, Delay and Disruption Protocol, 2017, para 11.6(f)). Everything is counted against the agreed ex-factory date:

1. **Forecast.** Every step takes the time it really took, or its forecast if it is still running. That gives the forecast date and the days late.
2. **But for the buyer.** The same network with no buyer step longer than agreed. The late days that disappear are the buyer's.
3. **But for the factory.** The same for the factory's steps.
4. **Shared.** Days that disappear only if both sides had kept to time, or that either side alone could have saved.

The rules for whose clock is running:

- An approval is with the buyer from the day the step before it was finished.
- A factory step that could start but hasn't is the factory's time.
- Rework after a rejection is the factory's time. Rework because the buyer changed the standard is the buyer's.
- If the factory wins back time, only the days still late are split.

A stress test plays out 3,000 random orders, with idle gaps, rework and late or early steps, and stops each on a random day. In every one the parts add up to the days late, a side that kept its agreed times is never charged, and an agreed new date never counts a day twice.

The result is a record for agreeing a new date early, not a legal finding.

## Sample season

Six fictional orders from a fictional factory, dated from today so the demo never goes stale. A test checks each story.

| Order | Story |
|---|---|
| PO-4521 | Lab dips waited 12 days for approval against 5 agreed. 9 days late. The buyer caused 7 of those days, the factory 2. |
| PO-4533 | PP sample approval is overdue now and on the critical path. The ship date has moved 4 days. |
| PO-4540 | On track. |
| PO-4547 | Bulk fabric came 6 days late. The factory's own days, so no request is drafted. |
| PO-4552 | The buyer changed the colour standard, and the re-dye counts as the buyer's time: 8 days. |
| PO-4560 | Shipped 3 days late, all the factory's. |

The agreed days per step are a reasonable illustration, not industry data. The order form lets you set your own.

## Code

```
src/engine/      the calculation: dates, network, attribution, freight, draft,
                 waiting, agreed dates, buyer record (no Forge dependencies)
src/sample/      the sample season and the T&A template (71 planned days)
src/jira/        Jira work items and status history -> orders; order form; Excel paste;
                 agreed dates; sample loader
src/graph/       Teamwork Graph connector: delay records as documents
src/index.js     Forge resolver, Rovo actions, daily check
src/notify.js    daily act-now comments (new alerts only)
src/store.js     where the season comes from, and settings (Forge storage)
src/frontend/    Jira project page, order form and work item panel (UI Kit)
demo/            the browser demo, on the same engine
test/            81 tests and a 3,000-order stress test (node:test)
```

Run the tests with Node 22.12 or later. Nothing to install:

```
npm test
node scripts/demo.js              # the season and a drafted request in the console
npm run check                     # manifest and page checks (needs the Forge CLI)
```

Deploy your own copy:

```
npm install -g @forge/cli         # 14.2.0 if your Node is older than 24.22.1
npm install
forge login
forge register
forge deploy
forge install
```

## Status

Checked on a Jira Cloud site: the season page, the sample loader, the order form, pasting orders from Excel, saving an agreed date, the work item panel, a status change clearing an alert, the Rovo agent, the daily check, Rovo Search and the MCP tools.

Buyer replies by email through Jira Service Management are written and covered by tests, but have not run on a live service desk. No factory has used the app yet.

Built with help from Claude Code, an AI coding assistant. The delay calculation itself uses no AI.

[Privacy policy](PRIVACY.md) · [MIT licence](LICENSE) · [Report a problem](https://github.com/rayyankah/whose-days/issues)

# Test Whose Days in 5 minutes

**No Jira at hand?** The [browser demo](https://rayyankah.github.io/whose-days/demo/) runs the same calculation with nothing to install.

For the app itself you need a Jira site where you are an admin. There are no keys or outside accounts, and only step 6 needs Rovo. The app opens on a fictional sample season.

## 1. Install (1 minute)

**[Install Whose Days into Jira](https://developer.atlassian.com/console/install/7855924c-7b43-4031-a9d7-2c240e1c2d9e?signature=AYABeAZli5TMkw09bOMYXc1RQe4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBbLb5dlVjDY8onxd441Yj1QAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGZRigUoTBvDCUbptQIBEIA7oDvmEZyP15pYuNd1MiMB0X04C%2BaXN4wq%2BpkVlkiLTcX2OA5tUoQ2zjAzKq6r7JFqEDiyhWg%2FdeLleswAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGkfvuMFneQRM0sXymrFWHoAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM9LvZ8Hw4%2B6Gx0dyVAgEQgDuLQglQ6d%2F%2BCqDoJUVDFGlhwP9VNLj8XFxp%2BJGrgfWMyYIqFYXo6yZK1dPhjZiBT6nGvlujkN6JVW8GWgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAUHBlOtwXCmWtVi9OLwYBiMAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAykMVXWKRFqmLhGEP8CARCAO%2Bu7pFpplw1Fp%2BVKCrdlx%2FzS77QxiqMVtDEoLzu%2BAQIubqr3TsVXVqnBkiDipkC6W4NOzI0ENZiiSUmrAgAAAAAMAAAQAAAAAAAAAAAAAAAAABaUMq62pcfjEv7KbIJr4xv%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADK2i2Y5xUBRYy4NjK2RXucyqBHJywpuAuxl0wK1usKKCzXzIrmAmXl29S04lQ37zHeekPHk%2FzC4byd5F0FX1ZgZ6Ug%3D&product=jira)**

Choose your site and approve. The app installs into Jira.

## 2. Open it

1. Open any **team-managed** Jira space, or create one from the Kanban template (it needs a Task and a Subtask work type).
2. In the space's tab bar click **+**, scroll to **Apps**, choose **Whose Days**, then **Add to navigation**.
3. Open the **Whose Days** tab. The sample season shows at once, with nothing to set up.

## 3. The main story (2 minutes)

1. **PO-4533: ask the buyer today.** Click **Open the order and draft the request**. The buyer has had the PP sample 9 days against 5 agreed, and the ship date is moving. Orange is the buyer's time, blue the factory's, darker is beyond the agreed time. The table below shows the ship date if the buyer answers today, in 3 days or in 7.
2. Click **Draft revised date request**. The email is built only from recorded dates, and you can edit it. Nothing is sent.
3. Go back to **All orders** and open **PO-4521**. It is 9 days late: the buyer caused 7 of those days and the factory 2. You also see what flying it would cost, split the same way.
4. Open **PO-4547** and click **Draft revised date request**. The days are the factory's own, so the app drafts nothing to the buyer.
5. Back on **All orders**, scroll to **Buyers this season**: who approves on time, who doesn't, and what it could cost.

## 4. Make it run on real work items (1 minute)

1. Near the bottom of the page click **Load sample season into this project**. It creates 6 orders and 78 steps as Jira work items in about a minute.
2. Open the order **PO-4533** in Jira, then its subtask **PP sample approval**, and set it to **Done**.
3. Go back to the **Whose Days** tab and reload. The alert is gone and the forecast has stopped slipping.
4. Say a buyer agrees to a new date. Open **PO-4521** on the page, find **Buyer agreed to a new date?**, check the date and name and click **Save new date**. The work item gets the new due date and a comment, the order goes back on track, and the 7 and 2 stay on the record.
5. To see the same view on a work item, open an order or a step and choose **Whose Days** from its apps menu.

## 5. Add your own orders (1 minute)

1. At the top of the page click **Add your own order**.
2. Fill in the order number, buyer, style and pieces. The dates and the agreed days for each step are filled in already, and you can change them.
3. Click **Add order**. Whose Days creates the order and its 13 steps as Jira work items.
4. From then on, set a step to **Done** in Jira when it is finished. An approval counts against the buyer from the day the step before it is done.
5. Have a whole season in Excel? Click **Paste orders from Excel**, paste the rows and click **Check rows**. Rows with a problem say what is wrong, and only the good ones are added.

## 6. Rovo agent (needs Rovo on the site)

Open **Ask Rovo**, choose the agent **Whose Days**, and try its starters:

- Which orders need a revised ex-factory date today?
- Why is PO-4521 late, and whose days were they?
- Draft the revised date request for PO-4533
- Which buyer has been slowest to approve this season?

The agent calls the same code as the page, so the numbers match.

## 7. Teamwork Graph (optional, site admin)

1. In `admin.atlassian.com` go to **Connectors > All connectors > Add connector**, choose **Whose Days delay records**, name it and connect.
2. On the Whose Days page, after step 4, click **Publish now**.
3. After a few minutes, search for "PO-4521 delay record" in Rovo Search.

## 8. MCP tools (optional, site admin)

1. In `admin.atlassian.com` go to **Apps > Sites > your site > Connected apps > Whose Days > Tools** and turn on the four tools.
2. Connect a client, for example Claude Code:
   `claude mcp add --transport http whose-days https://mcp.atlassian.com/forge/7855924c-7b43-4031-a9d7-2c240e1c2d9e`
3. Run `/mcp`, sign in, and ask why PO-4521 is late.

## Daily check

Once a day the app comments on an order's work item the first time an act-now alert appears. You don't have to configure it. It can take up to a day after installing to see the first one.

Something not working? https://github.com/rayyankah/whose-days/issues

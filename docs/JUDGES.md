# Test Whose Days in 5 minutes

You need a Jira site where you are an admin. No keys, no outside accounts, no paid plan beyond Rovo for step 5. All data in the app is a fictional sample season.

## 1. Install (1 minute)

Open the installation link: INSTALL_LINK

Choose your site and approve. The app installs into Jira.

## 2. Open it

1. Open any **team-managed** Jira space, or create one from the Kanban template (it needs a Task and a Subtask work type).
2. In the space's tab bar click **+**, scroll to **Apps**, choose **Whose Days**, then **Add to navigation**.
3. Open the **Whose Days** tab. The sample season shows at once, with nothing to set up.

## 3. The main story (2 minutes)

1. **PO-4533: ask the buyer today.** Click **Open the order and draft the request**. The buyer has had the PP sample 9 days against 5 agreed, and the ship date is moving. Orange is the buyer's time, blue the factory's, darker is beyond the agreed time.
2. Click **Draft revised date request**. The email is built only from recorded dates, and you can edit it. Nothing is sent.
3. Go back to **All orders** and open **PO-4521**: 9 days late, 7 the buyer's and 2 the factory's, and what flying it would cost, split the same way.
4. Open **PO-4547** and click **Draft revised date request**. The days are the factory's own, so the app drafts nothing to the buyer.

## 4. Make it run on real work items (1 minute)

1. At the bottom of the page click **Load sample season into this project**. It creates 6 orders and 78 steps as Jira work items in about a minute.
2. Open the order **PO-4533** in Jira, then its subtask **PP sample approval**, and set it to **Done**.
3. Go back to the **Whose Days** tab and reload. The alert is gone and the forecast has stopped slipping.
4. To see the same view on a work item, open an order or a step and choose **Whose Days** from its apps menu.

## 5. Rovo agent (needs Rovo on the site)

Open **Ask Rovo**, choose the agent **Whose Days**, and try its three starters:

- Which orders need a revised ex-factory date today?
- Why is PO-4521 late, and whose days were they?
- Draft the revised date request for PO-4533

The agent calls the same code as the page, so the numbers always match.

## 6. Teamwork Graph (optional, site admin)

1. In `admin.atlassian.com` go to **Connectors > All connectors > Add connector**, choose **Whose Days delay records**, name it and connect.
2. On the Whose Days page, after step 4, click **Publish now**.
3. After a few minutes, search for "PO-4521 delay record" in Rovo Search.

## 7. MCP tools (optional, site admin)

1. In `admin.atlassian.com` go to **Apps > Sites > your site > Connected apps > Whose Days > Tools** and turn on the three tools.
2. Connect a client, for example Claude Code:
   `claude mcp add --transport http whose-days https://mcp.atlassian.com/forge/7855924c-7b43-4031-a9d7-2c240e1c2d9e`
3. Run `/mcp`, sign in, and ask why PO-4521 is late.

## Daily check

Once a day the app comments on an order's work item the first time an act-now alert appears. There is nothing to configure. It can take up to a day after installing to see the first one.

Something not working? https://github.com/rayyankah/whose-days/issues

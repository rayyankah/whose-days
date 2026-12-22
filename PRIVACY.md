# Whose Days: privacy policy

Last updated: 22 December 2026

Whose Days is a Forge app for Jira. It runs entirely on Atlassian's infrastructure. It has no server of its own, calls no outside service and has no analytics or tracking.

## What it reads

In the Jira project you choose, it reads work items labelled `whose-days-order` and `whose-days-step`: their summary, parent, links, status history, and the order details stored on them (order number, buyer company, contact name if you enter one, style, quantity, dates, and any new date you save with the name of the person who agreed it). If an approval step is linked to a Jira Service Management request, it also reads that request's participants and public comments to work out when the buyer replied. This is processed in memory and not stored.

Before it shows a project's orders to someone, on the page or through Rovo, it checks that this person may see that project in Jira.

## What it stores

In Forge storage, on your site only:

- settings: factory name, project key, data source, air freight rate
- the ids of alerts already posted, so nobody is told twice
- if an admin connects it, the id and name of the Teamwork Graph connection

It does not store account ids, email addresses or comment text there.

The app writes short technical logs (counts, dates, alert ids, work item keys and error messages) that Atlassian keeps and the developer can read to fix problems. A site admin can turn this access off.

## What it writes

- When you press "Load sample season", fictional orders and steps as work items in that project.
- When you add your own orders, by form or pasted from Excel, those orders and their steps as work items in that project. If Jira refuses the steps, the app removes the order it has just created.
- When you save an agreed new date: the date, the name you typed and the days settled so far on the order's work item, its new due date, and a comment.
- Once a day, a comment on an order's work item when a new act-now alert appears.
- If an admin connects the Teamwork Graph connector, one delay record per order, visible to people on your Atlassian site. Disconnecting it deletes those records.

## AI

The delay calculation is ordinary code, not a language model. If an admin turns on the app's tools for MCP apps, a person can connect their own AI app to them; it then gets the same order data that this person may see. If you use the Rovo agent, Rovo processes your question and the order data the action returns, under Atlassian's own terms.

## Deleting your data

Uninstall the app and its stored settings are removed under Atlassian's Forge data policy. Work items and comments it created stay in Jira until you delete them.

## Questions

Open an issue: https://github.com/rayyankah/whose-days/issues

# Workforce Lite

[**Launch the interactive demo**](https://tsieck.github.io/Workforce-Lite/) · 128 fictional employees · Two sites · No sign-in

An interactive attendance desk for a fictional two-site manufacturer. Built as a companion to MES Lite, this demo follows one event from a shift report to a manager decision, a policy-based draft and an audit entry.

## Try it

The live demo runs entirely in your browser. Changes are local to your browser profile. Use fictional details only. The assistant uses the built-in intent model, and calendar downloads work without an account.

Open **Review queue**, choose an incident and compare the current and projected totals. Add a fictional review note. Confirm or excuse the incident. For a confirmed event, prepare a draft and submit it for review. The submitted document reappears in the queue. Return it for revision or approve it and print a copy. **Reset demo** restores the fictional workspace.

Ask the assistant

- Which employees need review this week?
- Summarize attendance trends across departments over the last 90 days.
- Draft the documentation for this incident using our current attendance policy.
- How many points does [full name from the directory] have?

## Run

Node.js 24. No package installation, build service, network connection or API keys required for the default behavior.

```sh
node --test
node server.js
```

Open http://127.0.0.1:4173/ on the same machine. This mode uses Node’s SQLite module and a local demo.sqlite file. Start the process with WORKFORCE_ROLE set to Manager, Coordinator or Viewer to exercise server-enforced permissions. The default is Manager. One role applies to the entire local instance. There is no user authentication. Keep this development server on loopback.

For a portable HTML file, run `node standalone.js`. For static hosting, serve **only docs/** at the site root or in a subfolder. That version keeps demo changes in browser storage and lets visitors switch roles from the bottom of the sidebar. Browser roles illustrate the workflow and provide no security boundary. Fresh workspaces are anchored on the current local date. Saved workspaces keep their original reference date until reset.

## Design

| Module | Responsibility |
| --- | --- |
| docs/domain.js | Seed data, shift calendars, rolling policy, transition checks and audit facts |
| docs/assistant.js | Multinomial Naive Bayes intent routing, five scoped read tools and response templates |
| docs/calendar.js | All-day calendar events with deterministic IDs and minimal fields |
| docs/app.js, docs/ui.js | Interaction state, views, charts and print layout |
| src/store.js | Relational SQLite storage with foreign keys, one event per employee per date, transactions and revision checks |
| src/integrations.js | Optional local model routing and Google Calendar insertion |
| tests/ | Rule, storage, assistant, integration and standalone rendering tests |

The attendance rate measures attended shifts divided by scheduled shifts. Full-day absences and no-shows count as missed even when excused. A late arrival or early departure still counts as attendance. Dashboard comparisons use equal-length prior periods. The review queue includes all unresolved work within the selected site and department.

Policy points count confirmed events only. A 90-day window includes the reference date and the preceding 89 calendar dates. Policy edits recalculate current balances. Drafts use the incident date and the active policy. Submitted documents from earlier versions must be returned before approval. Changes append audit records, and submitted text is retained in the audit history. Reset deliberately clears demo history.

## Optional integrations

- **Local language model.** Set OLLAMA_MODEL to a locally installed tool-capable model and start the SQLite server. The adapter sends the question and five tool definitions to Ollama on 127.0.0.1:11434. It accepts only known tool names. Model arguments are discarded. The app derives parameters, retrieves scoped records, calculates totals and fills the template. The bundled model handles offline routing and fallback. It supports a limited vocabulary. A request without a specific incident uses the first open item in the selected scope, identified in the result.
- **Calendar.** Both modes export iCalendar files. For a live insert, set GOOGLE_CALENDAR_ID to a dedicated test calendar and GOOGLE_CALENDAR_TOKEN to a short-lived OAuth access token with event write access. Supply them through the server process environment only. A manager must choose an incident and confirm the insert. The payload contains the date, synthetic incident type and record ID. No names, attendance notes, email addresses or invitees are included. Duplicate IDs return a conflict. This is a one-way insert. Token refresh, edits and deletions are outside this demo.

## Case study

At two manufacturing sites, a callout originally required checking several spreadsheet tabs, updating a calendar and preparing documentation by hand. A Google Apps Script workflow connected form intake, rolling totals, department notifications, calendar entries and document templates. Managers reported a reduction in administrative work and improved attendance over six months.

This rebuild keeps that workflow visible to a reviewer. It uses a fictional company, generated people, rotating schedules and simulated records. Historical metrics, source spreadsheets, forms, addresses, template IDs, company details, original scripts and repository history are deliberately excluded. No mail is sent. Use only invented information. This portfolio demo lacks production identity controls, independent audit retention and a live HR connection.

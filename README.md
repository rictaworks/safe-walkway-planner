# Safe Walkway Planner
Safe Walkway Planner plans a safe walkway for people on foot beside a building site, and records the daily check of that walkway. This is the demo edition.

## What it does
The home page shows the sample site and four roles: Planner, Reviewer, Inspector, and Pedestrian. Each role links to its page. The Pedestrian link opens the notice once a plan has been approved. The tool records the daily check of the walkway. The notice for passers-by is shown at a marker, which is created when a plan is first approved. The notice shows the route in large text, the detour if there is one, the status of today's check, and the instruction to follow the staff of the site.

## Limits
The tool does not replace road occupancy permits, traffic control procedures, or instructions from site staff.

## Try the demo
There is no login. Anyone can use every role of the demo after starting a demo session. Pages that show data need that session. On the home page, press "Start demo with a fictional site" to start a demo session. A demo session ends after 30 minutes without a request, or 12 hours after it started, whichever comes first. Pressing "End demo" on the home page ends it at once. All demo data is removed every day at 03:00 JST. The sample site is fictional, and all names and figures in the demo are fictional.

## Pages

| Page Name | URL |
| --- | --- |
| Demo Home | / |
| Planner Site | /plan/site |
| Planner Occupancy | /plan/occupancy |
| Planner Evaluate | /plan/evaluate |
| Reviewer | /review |
| Inspector | /inspect |
| Inspector History | /inspect/history |
| Notice for passers-by | /n/{markerId} |
| Settings | /settings |
| About | /about |

## Internal API
Every request that changes data needs a CSRF token and is refused when a hidden honeypot field is filled in.

| Name | Method | URL |
| --- | --- | --- |
| Start demo | GET | /api/session |
| Save site | PUT | /api/site |
| Save occupancies | PUT | /api/site/occupancies |
| Evaluate a walkway plan | POST | /api/plan/evaluate |
| Create plan | POST | /api/plans |
| Save plan draft | PUT | /api/plans/{planId} |
| Submit plan for review | POST | /api/plans/{planId}/submit |
| Approve plan | POST | /api/plans/{planId}/approve |
| Return plan | POST | /api/plans/{planId}/return |
| Revise plan | POST | /api/plans/{planId}/revise |
| Start works | POST | /api/site/start |
| Complete works | POST | /api/site/complete |
| Record check | POST | /api/inspections |
| Record fix | POST | /api/inspections/{inspectionId}/fixes |
| Inspection summary | GET | /api/inspections/summary |
| Notice content | GET | /api/notice/{markerId} |
| Save settings | PUT | /api/settings |
| End demo | POST | /api/session/end |

A health check is available at `GET /health`. It returns `{"status": "ok"}`.

## Technology
The project uses Cloudflare Workers, TypeScript, the Hono web framework, and Cloudflare D1 (SQLite) for storage. Static assets are served by Workers. No external service and no API key are used.

## Run it locally
Use the following commands to run the project locally:
* `npm ci` installs the dependencies.
* `npx wrangler d1 migrations apply DB --local` applies the migrations to the local database. Run it once before the first start.
* `npm run dev` starts the local development server.
* `npm run build` builds a dry run of the deployment into dist/.

## Tests and checks
* `npm run lint` runs the linter.
* `npm run typecheck` checks types.
* `npm test` runs the unit and integration tests.
* `npm run test:e2e` runs the browser smoke test against the local development server.

The browser smoke test needs Chromium. Run `npx playwright install chromium` to install it once.

## Database and deployment notes
To set up the database, create the D1 database with `npx wrangler d1 create safe-walkway-planner`. Paste the id it prints into wrangler.jsonc, and apply the migrations in the migrations folder with `npx wrangler d1 migrations apply DB --remote`. The maintainer deploys the tool from their own machine.

## License and sample data
The license is the MIT License. See the LICENSE file. The design document, instructions.md, is written in Japanese. The screens are in English. No real company, facility or person names appear in the demo or in this document.

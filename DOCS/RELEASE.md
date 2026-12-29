# Release procedure

## Purpose
This document describes how the maintainer releases a version of Safe Walkway Planner (the demo edition) to Cloudflare Workers, and publishes the Git tag and the GitHub Release. The maintainer runs every step from their own machine.

This document and the release notes are public. The sample site in the demo is fictional. Do not write a real company, facility or person name.

## Version number
The version has three parts, each two digits: MAJOR.MINOR.PATCH, for example 01.00.01. Start from the last published tag and raise the part that matches the largest change in the release:
- MAJOR: a change that breaks existing users, data or links, such as a removed or renamed page or API route, or a data format that older code cannot read.
- MINOR: a new page, API route or feature, with existing behavior kept working.
- PATCH: a bug fix, an internal change, a CI or test change, a dependency change, or a documentation change that does not change behavior for users.

When a higher part goes up, the lower parts go back to 00. A published tag is never moved or reused.

## Tag format
Every tag is an annotated tag made with `git tag -a <version>`. Give the tag the version as its name, for example 01.00.01.

## Required attachments
Each GitHub Release attaches these files:
1. `safe-walkway-planner-<version>.tar.gz`, the source archive of the tagged commit, made with `git archive --format=tar.gz --prefix=safe-walkway-planner-<version>/ <version>`.
2. `SHA256SUMS`, the SHA-256 digest of each attached file, in the form that `sha256sum` prints.

The release notes name each attachment and give its SHA-256 digest.

## Requirements
Node.js 22 or later, npm, git, a Cloudflare account with Workers and D1 available, and a GitHub account with write access to the repository.

## Secrets
Never commit Cloudflare credentials or a file named `.env`, `config/master.key` or `*.key`. Log in with `npx wrangler login` on the maintainer's machine, or set the API token in the environment variable `CLOUDFLARE_API_TOKEN` for the current shell only. Do not write a token into any file in the repository.

## Optional values (environment variables)

Five optional values are read from environment variables when the Worker runs. They are never written in the repository, and a blank value counts as not set.

| Name | Purpose | Set on the maintainer's machine |
|---|---|---|
| GA4_MEASUREMENT_ID | The GA4 measurement ID. It has the form G- followed by capital letters and digits. The tag loads only when it is set. A value of another form stops every page with the error code GA4_ID_INVALID. | Set with `npx wrangler secret put GA4_MEASUREMENT_ID`, and type the value at the prompt. |
| OPERATOR_NAME | The name of the operator. It is shown on the Terms page. | Set with `npx wrangler secret put OPERATOR_NAME`, and type the value at the prompt. |
| CONTACT_EMAIL | The contact email address. It is shown on the Terms page. | Set with `npx wrangler secret put CONTACT_EMAIL`, and type the value at the prompt. |
| CONSULT_URL | The link of the "Consult us" button at the bottom right of each page. The button is shown only when it is set. It must be an https address. Any other address stops every page with the error code SITE_URL_INVALID. | Set with `npx wrangler secret put CONSULT_URL`, and type the value at the prompt. |
| DEMO_LIST_URL | The link of the "Back to demo list" link in the header. The link is shown only when it is set. It must be an https address. Any other address stops every page with the error code SITE_URL_INVALID. | Set with `npx wrangler secret put DEMO_LIST_URL`, and type the value at the prompt. |

For local development, pass a value for one run with `npx wrangler dev --local --var NAME:VALUE`. A file named .dev.vars, with lines of the form NAME=value, also works. The file is listed in .gitignore, and it must not be committed.

After the deploy, if GA4_MEASUREMENT_ID is set, the measurement appears in the GA4 real-time report when the home page is opened.

## Before you start
Before the first commit of a session, run `git status` and check the list of staged files. The `.gitignore` file lists the secret file names, and `git check-ignore` confirms that a secret file is ignored.

## First time only: database
Run these steps once per Cloudflare account:
1. Create the D1 database with `npx wrangler d1 create safe-walkway-planner`.
2. Paste the database_id it prints into the d1_databases entry of `wrangler.jsonc`.

The database id is not a secret, and it is committed.

## Each release: migrations
Run this step before deploying a version that needs a new migration. Each migration is applied once, in file name order. The migrations have no reverse steps; a change that must be undone needs a new migration.
1. Apply the SQL files in the migrations folder to the remote database with `npx wrangler d1 migrations apply DB --remote`.

## Each release: checks
Run the following checks on the release commit on main. All of them must pass before the tag is made.
1. Run `npm ci`.
2. Run `npm run lint`.
3. Run `npm run typecheck`.
4. Run `npm test`.
5. Run `npx playwright install chromium` (this is only needed once per machine).
6. Run `npm run test:e2e`.
7. Run `npm run build` with `WRANGLER_SEND_METRICS` set to false.

## Each release: deploy
1. Run `npx wrangler deploy` from the repository root.

The deployment uses the Worker entry `src/worker/index.ts`, the static assets in `src/web/static`, and the daily trigger `0 18 * * *`, which is 18:00 UTC, or 03:00 JST.

## After the deploy
Check the site by following these steps:
1. Check that `GET /health` returns the JSON `{"status":"ok"}`.
2. Open the home page.
3. Press "Start demo with a fictional site", and check that the planner page opens.
4. Press "End demo" to end the session.

## Tag and GitHub Release
1. Create an annotated tag named with the version, for example 01.00.01, on the release commit (see Version number and Tag format above).
2. Push the tag with `git push origin` and the tag name.
3. Create the source archive and `SHA256SUMS` (see Required attachments), and check the gate stage G on the tag.
4. Create a release from the tag. Use the version as the title, and write notes that list the changes from the merged pull requests, the attachments with their SHA-256 digests, and the version reason. The release can be made on the GitHub web page or with `gh release create`, a notes file and the attachment files.

## Security gate
The release security gate (SAST) must scan the repository root, which is `.`. The planner script no longer uses HTML string sinks, so the gate needs no exclusion for it. The repository CI runs the same check with Semgrep 1.100.0, with the rule in `.semgrep/html-sinks.yml`.

The order of the gate stages for a release is:
1. Stages B, C, D and F on the release commit, before the deploy.
2. Stage E on the live site, after the deploy and before the GitHub Release is published.
3. Stage G on the tag, after the tag is made and before the GitHub Release is published.

A release is published only when every stage passes.

## Rollback
To return to an earlier version:
1. Check out its tag.
2. Run `npx wrangler deploy` again.

A deploy does not undo a migration.

## Record of the release
Note the version, the commit id, the tag, the date and the result of the checks in the GitHub Release notes.

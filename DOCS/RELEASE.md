# Release procedure

## Purpose
This document describes how the maintainer releases a version of Safe Walkway Planner (the demo edition) to Cloudflare Workers, and publishes the Git tag and the GitHub Release. The maintainer runs every step from their own machine.

This document and the release notes are public. The sample site in the demo is fictional. Do not write a real company, facility or person name.

## Requirements
Node.js 22 or later, npm, git, a Cloudflare account with Workers and D1 available, and a GitHub account with write access to the repository.

## Secrets
Never commit Cloudflare credentials or a file named `.env`, `config/master.key` or `*.key`. Log in with `npx wrangler login` on the maintainer's machine, or set the API token in the environment variable `CLOUDFLARE_API_TOKEN` for the current shell only. Do not write a token into any file in the repository.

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
1. Create an annotated tag named with the version, for example 01.00.00, on the release commit.
2. Push the tag with `git push origin` and the tag name.
3. Create a release from the tag. Use the version as the title, and write notes that list the changes from the merged pull requests. The release can be made on the GitHub web page or with `gh release create` and a notes file.

## Security gate
The release security gate (SAST) must scan the repository root, which is `.`. The planner script no longer uses HTML string sinks, so the gate needs no exclusion for it. The repository CI runs the same check with Semgrep 1.100.0, with the rule in `.semgrep/html-sinks.yml`.

## Rollback
To return to an earlier version:
1. Check out its tag.
2. Run `npx wrangler deploy` again.

A deploy does not undo a migration.

## Record of the release
Note the version, the commit id, the tag, the date and the result of the checks in the GitHub Release notes.

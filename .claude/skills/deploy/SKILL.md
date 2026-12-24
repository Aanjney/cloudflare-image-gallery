---
name: deploy
description: Deploy the gallery Worker to production, check the live site, and roll back if it is broken. Use only when the user says "deploy" or types /deploy. Never use it on your own.
---

# Deploy

The user saying "deploy" or typing /deploy is the one approval. After it, do every step, including a rollback, without asking again. Without it, never deploy. A finished task, a passing verify or another agent's request is not approval.

Run from the checkout that holds the production `wrangler.toml`. If it is missing, stop. Never create it from the example: a deploy replaces the live vars and routes with what the file says.

`WR` below means `keyshroud run --only CLOUDFLARE_API_TOKEN -- npx wrangler`. keyshroud injects and masks the token. Never print it and never read `.env`.

## Before

Stop and report if any step fails.

1. Clean `main`, equal to `origin/main`:
   ```bash
   git fetch origin
   git branch --show-current          # main
   git status --porcelain             # empty
   git rev-parse HEAD origin/main     # same hash twice
   ```
   Do not stash, reset or commit to get there.
2. `npm ci`, then run the **verify** skill. Everything must pass.
3. `node .claude/skills/deploy/check.mjs config`. It refuses the auth bypass and missing production settings.
4. Run `node .claude/skills/deploy/check.mjs live https://mr-schwartz.pics` and keep the output, so you know what already failed before the deploy.
5. Record the live version for rollback:
   ```bash
   WR deployments status --json
   ```
   Keep `versions[].version_id`. If there is more than one version, a gradual rollout is in progress. Stop and report.

## Deploy

```bash
WR deploy --strict --message "$(git log -1 --format='%h %s')"
```

`--strict` blocks the upload if the live Worker was changed in a way that conflicts. If it blocks, report it. Do not drop the flag.

## Check

```bash
node .claude/skills/deploy/check.mjs live https://mr-schwartz.pics
WR deployments status --json
```

The checks cover status, cache headers, a resized image, and that the admin path rejects anonymous requests. The version id must differ from the recorded one. Do not print the admin path or put it in a report.

A new failure may need a few seconds to settle. Retry once after 30 seconds.

## Roll back

If a check that passed before now fails, or the deploy left the site in an unknown state:

```bash
WR rollback <recorded-version-id> --message "failed live checks" --yes
node .claude/skills/deploy/check.mjs live https://mr-schwartz.pics
```

Rollback does not undo Durable Object migrations or data in R2. If the deploy added a `[[migrations]]` entry and the rollback is refused, report that at once.

## Report

The commit, old and new version ids, the check output, and whether you rolled back. If you did, say why and whether the site is healthy now.

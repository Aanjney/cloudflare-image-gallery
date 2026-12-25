---
name: verify
description: Prove a change works in the running gallery app before calling it done. Use after any code change, before saying something is fixed or finished, when reproducing a bug report, and before a deploy.
---

# Verify

A change is done when it has been seen working in the running app. Tests alone are not enough.
None of this needs production credentials.

## Run

```bash
npm ci
node .claude/skills/verify/verify.mjs
```

The script runs `npm test`, starts `wrangler dev` with throwaway storage, uploads 8 test photos, drives a real browser at 1440, 820 and 390 px, saves screenshots, and stops the server. 820 and 390 use touch. It checks the gallery, theme toggle, carousel, admin upload, search, editing, the page the service worker saves and the console. It takes under a minute once set up.

- Needs Node 22 and Chrome or Chromium. Set `CHROME_PATH` if it is not found (Linux arm64 has no Google Chrome).
- Linux with glibc older than 2.35 also needs Docker, because `workerd` cannot run there. The script handles it.
- `VERIFY_PORT` changes the port from 8790.

## Pass

All of these:

1. Every line says `PASS` and the exit code is 0.
2. You opened the screenshots and they look right at all three widths. The script cannot see bad layout or colors.
3. The thing you changed was exercised. If no check covers it, add one to `verify.mjs` or drive it by hand with `--serve`.

When you say "done", include the script output, the screenshot directory, and what you saw for the changed behavior.

## By hand

```bash
node .claude/skills/verify/verify.mjs --serve
```

Starts and seeds the app, then waits. Open `https://127.0.0.1:8790/` and `/_admin/`, and accept the certificate. Stop with Ctrl-C.

The local config is built from `wrangler.toml.example` in a temp directory. It never reads or touches `wrangler.toml`. To run wrangler yourself, do the same: copy the example, only if `wrangler.toml` does not exist (`cp -n`), and pass the bypass on the command line:

```bash
npx wrangler dev --local-protocol https --var ACCESS_BYPASS_DEV:true
```

Never write `ACCESS_BYPASS_DEV` into a `wrangler.toml` used for production. It turns off admin auth. Plain `http` does not work locally: the app redirects it to `https` forever.

## Bug reports

1. Reproduce it in the running app first. Note the steps, width and what you saw.
2. Add a regression test in `test/` and see it fail. If it shows only in a browser, add a check to `verify.mjs`.
3. Fix it.
4. Repeat the same steps and show the new result.

If you cannot reproduce it, say so. Do not claim a fix.

## Not covered locally

- Image resizing does not run. `/img` returns the original file.
- Cloudflare Access login and JWT checks are bypassed.
- Edge caching across data centers.

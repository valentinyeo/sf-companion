# Anonymous access gate

The deployed site sits behind Cloudflare Access, so an anonymous request reaches the Access login before any factory data. The gate is a property of the deployed Website resource in `apps/infra/alchemy.local.ts`, not of the page renderer.

Covers: deploy:website

Code paths: apps/infra/alchemy.local.ts, apps/web/src/website.ts, apps/web/src/entry.server.ts, apps/web/src/content/legacy.ts

## Sub-features

- `access-anonymous` redirects an unauthenticated request to the Access login.

## How to get to it (user POV)

- Open `https://yeoux.net/factory/` in a browser without an authenticated session.

## Driving it with Playwright

Preconditions:

- Run `../run.sh --live`. Network access to yeoux.net must be available. Do not supply cookies or tokens.
- The live check needs no secrets. A deploy does: `apps/infra/alchemy.local.ts` reads `SF_ACCESS_EMAIL` and `SF_SHARE_TOKEN` and stops the deploy when either is unset. `SF_ACCESS_EMAIL` is the one address the Access policy allows, and `SF_SHARE_TOKEN` is the yeoshare upload token the Worker binding takes; publishing breaks without it.

- Request. Use a fresh `request.newContext()` and `context.get('https://yeoux.net/factory/', {maxRedirects: 0})`.
- Verify. Require HTTP 301, 302, 303, 307, or 308. Require Location to have a hostname ending in `.cloudflareaccess.com` and a path starting with `/cdn-cgi/access/login`.
- Proof. `result.json` records the redirect status and destination origin/path. Without `--live`, it records `live: "skipped"`.

## Gotchas

- The gate lives in `apps/infra/alchemy.local.ts`, in the `access` block of the `Website` resource, not in `apps/web/src/website.ts`. That file only declares the Website shell, so a policy change there is a change this file must catch.
- `apps/infra/alchemy.local.ts` also binds `admin.yeoux.net/*`, so `apps/web/src/content/legacy.ts` answers that host without the retired Astro worker. It redirects the root to `https://yeoux.net/` with a permanent 301, maps a legacy `/p/<hash>/<name>` slug onto the hub slug and 301s to the stored item, and answers 404 for any other path there.
- Never follow the redirect or save signed query parameters.
- This is a read-only anonymous boundary check. It does not prove login success or authenticated page content.
- A network failure is a failed requested check, not a verified gate.

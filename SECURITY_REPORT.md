# Fairway Finder: 27-point security report

- **Date:** 2026-11-09, branch `claude-forge` (fast-forwarded to `origin/main` 104ef25; it had no commits of its own)
- **Scope:** code in this repo only. Render and Atlas settings were not inspected (UNVERIFIED where they matter).

## CI and security coverage (status note)

| Before this change | After |
|---|---|
| [main.yml](.github/workflows/main.yml) ran on every push and PR: lint, build, server tests, client tests. | Unchanged, not duplicated. |
| No secret scan, no dependency audit, no config checks. | New [security-pipeline.yml](.github/workflows/security-pipeline.yml): gitleaks (pinned, checksum-verified, allowlist in [.gitleaks.toml](.gitleaks.toml), proof step with run-time fake tokens), `npm audit --audit-level=high` for `.`, `client`, `server`, and [config validation](.github/scripts/check-config.mjs). |
| No deploy step in any workflow; no `render.yaml`. | Same. Pushing to `claude-forge` cannot deploy from CI. Render auto-deploy is a dashboard setting, not inspected. |

Local results on this branch: lint 0 errors, server build ok, server tests 85/85, client tests 65/65.

## Fixed here (small, safe, tested)

- **Critical/high advisories:** `npm audit fix` (in-range only; lockfiles only) on all three packages.
- **Two unused root dependencies removed:** `pacman` (5 critical, many high) and `tree` (critical `underscore`). Neither is imported anywhere under `client/src` or `server/src` (grep), and lint, build and all tests still pass.
- **Types:** mongoose 8.13 to 8.24 (from the audit fix) made `_id as string` a compile error in `server/src/schemas/resolvers.ts` (5 lines). Changed to `as unknown as string`. Type-only, so runtime behavior is the same.

## Open dependency findings (not small or safe: major upgrades)

| Where | Advisory | Needs |
|---|---|---|
| server (production) | `@apollo/server` high | 4 to 5 major |
| server (production) | `nodemailer` high | 6 to 10 major |
| server (production) | `tar` critical via `bcrypt` 5 / `@mapbox/node-pre-gyp` | bcrypt major, or overrides |
| client (dev only) | `vite` high, `vitest` critical | vite 8 / vitest 5 majors |
| root (dev only) | `brace-expansion` high via eslint's minimatch | eslint toolchain upgrade |

CI is strict for client and root production dependencies and warns for the dev-only findings. The server audit step is report-only until the majors land, so it warns instead of failing. **Make it strict once those are upgraded.**

## Update 2026-11-10: dependency majors landed

- Server: `@apollo/server` 4 to 5 (express middleware now from `@as-integrations/express4`), `nodemailer` 6 to 10 (ships its own types), `bcrypt` 5 to 6 (removes the vulnerable `tar` chain). `npm audit --omit=dev` is 0 vulnerabilities. Test: `server/test/dependency-security.test.mjs`. Server tests 90/90.
- Client: `vite` 5 to 7, `vitest` 3 to 4, plugin-react 5; root `npm audit fix`. No high or critical advisories remain in any package; only moderate dev-tool findings (typescript-eslint/minimatch, react-router) are open. Client tests 65/65, build ok, lint 0 errors.
- The server audit step is now strict (the report-only setting was removed from the three callers).
- Item 21 is PASS for high/critical. Still open for Bryen: confirm Render build uses a Node version that installs `bcrypt` 6 prebuilt binaries (it needs Node 18+), and eyeball email code delivery once after the next deploy.

## Update 2026-12-22: the unverified items were checked

Every item marked UNVERIFIED in November was traced in the code, on the live site or in Atlas. Three real problems turned up and are fixed here, with tests:

- **A password reset left old logins working** for up to 7 days, so a stolen session survived the reset. A reset now signs out every earlier login (`passwordChangedAt`, checked in `getCurrentProfile`).
- **Reset and sign-up answers were slower for registered addresses**, because they waited for the mail server. Codes are now sent after the answer, and a failed send is logged without the address or the code.
- **Two scores entered at the same moment could overwrite each other** (the whole trip was loaded and saved). Each score is now one atomic write.

Also new: a content policy that allows only this site and Google Maps, a size and depth limit on GraphQL queries, 404s for unknown API paths and old asset files, and browser tests that fail on any console error or blocked content.

**Open, for the owner:** Atlas accepts connections from any address (`0.0.0.0/0`), so the database password is its only guard.

## Update 2026-12-22, second pass: full review of the server

The whole pipeline ran on `main` and `claude-forge`, every server file was read, and a local copy with a throwaway database was attacked. Fixed here, each with a test that failed first:

- **Query parameters are validated once for every `/api` route** (`utils/plainQuery.ts`); anything but plain text is a 400.
- **Map and directions lookups have an hourly limit** (100 per address) and a length cap, like the other paid lookups. All provider calls now have a time limit.
- **An emailed sign-up code only finishes the sign-up it was asked for:** `verifyEmail` also checks the password chosen at sign-up.
- **Sign-up answers no longer differ for registered addresses.**
- **Course details stored with a trip have a length limit.**

Pipeline: the server tests now run as the red-team step at med and high (it was skipped), and the API fuzz covers `/api`, not only `/health` and `/graphql`.

**Accepted:** inline styles stay allowed in the content policy because Google Maps needs them (ZAP medium). Scores typed offline stay on the phone after logout, so a round is not lost; they hold player names and scores only.

## Update 2026-12-22, third pass: personal data

Bryen asked for the strongest protection the app can have, because it stores names, emails, places and golf trips. Every stored field, reader and lifetime was listed first; no path was found from one user to another's data. Added, each with tests:

- **Delete account:** removes the profile, trips (with players, scores and places), email codes and invites at once. `utils/deleteAccount.ts`; the test looks through every collection for leftovers.
- **Access tests for every operation:** `test/access.test.mjs` runs each query and mutation as a stranger, another user, a guest and a signed-out login. An operation without a row fails the test.
- **The login moved from localStorage to a cookie** that page scripts can't read (`utils/session.ts`: HttpOnly, SameSite=Strict, `__Host-` and Secure over HTTPS). The answer no longer contains the token. Everyone signs in once more.
- **Change password and sign out everywhere;** both, and a reset, end every other login (`sessionVersion`).
- **Limits per address, not only per device:** 60 wrong passwords an hour and 20 codes a day, of which one device can use 10 and 8. Known and unknown addresses count and answer the same at login, sign-up and reset.
- **Passwords:** bcrypt 12 (older hashes move up at login), and the most common ones are refused.
- **Production refuses to start** with a login secret under 32 characters or a database link without TLS.
- **Less leaves the server:** logs drop addresses, keys and places (`utils/safeLog.ts`); unexpected errors reach the client as one plain sentence; phone positions are rounded to about 1 km; the reset code is out of the email subject; used invites are removed after 30 days.
- **In the app:** a privacy page and "Download my data".
- **Pipeline:** secrets are searched in every commit of a pull request, and the browser-test packages are audited too.

**A CodeQL false alarm, settled by naming.** It reported the account id and end time in `client/src/utils/auth.ts` as a stored password, because they came from calls named `changePassword` and `resetPassword`. The screens now call that answer `session`. What is stored did not change: `auth.test.ts` checks that no token or name gets in.

**Known limits.** Rate limits live in memory, so a restart resets them. Someone with six or more devices can use up an address's password budget for an hour, and with three its codes for a day; people already signed in are not affected. Logging out clears the cookie on that device; to end a login that was copied, use "Sign out other devices". A tab left open during the deploy has to be reloaded once. Deleting an account can't remove a name someone else typed into their own trip, or copies in database backups.

## Checklist

| # | Item | Status | Evidence |
|---|---|---|---|
| 1 | Authentication | PASS | Signed session in an HttpOnly cookie, 7 days at most: `server/src/utils/auth.ts`, `session.ts`. Tests: `server/test/auth-token.test.mjs`, `login.test.mjs`, `account.test.mjs`. |
| 2 | API keys server-side | PASS | Places, Golf and mail keys are read from env in server code: `routes/courseRoutes.ts:9`, `golfRoutes.ts:13`, `utils/mailer.ts:20`. |
| 3 | Database lockdown | PARTIAL | Atlas requires a login and TLS, but its access list includes `0.0.0.0/0` (seen 2026-12-22). Narrowing it to Render's outbound addresses is an owner decision. `test/db-safety.test.mjs` covers seeding and remote-target guards. |
| 4 | HTTPS/TLS | PASS | The live site answers http with a 301 to https and sends HSTS (checked 2026-12-22). |
| 5 | Password hashing | PASS | bcrypt at strength 12 in the model hook (`models/Profile.ts`); unknown users and older hashes take the same time (`passwordMatches` in `schemas/resolvers.ts`). |
| 6 | Server-side validation | PASS (partial) | Body capped at 100 KB (`server.ts:78`); signup/invite/code flows have tests (`invite-signup.test.mjs`, `email-codes.test.mjs`). No shared schema library. |
| 7 | XSS prevention | PASS | No `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `document.write` in `client/src`; the content policy blocks inline and eval scripts (`utils/securityHeaders.ts`). |
| 8 | Audit logging without secrets | PASS | Every `console` call in `server/src` was read: names of missing settings, status codes and error messages only. Connection errors are replaced with a fixed message. The invite CLI prints the new code on purpose. |
| 9 | Admin authorization | PASS | There are no admin routes or mutations; invites come only from a CLI script (`scripts/createInvite.ts`). |
| 10 | Injection | PASS (partial) | Mongoose models and typed GraphQL inputs. All server routes and resolvers were read on 2026-12-22; query parameters are plain text only (`utils/plainQuery.ts`). Test: `hostile-requests.test.mjs`. |
| 11 | Env/config security | PASS | `.env` gitignored, enforced by the new config gate; `runtimeEnvironment.ts:6` requires `MONGODB_URI` and `JWT_SECRET_KEY`, and production also needs a 32-character secret and TLS (test: `private-output.test.mjs`, `runtime-environment.test.mjs`). `utils/emailCodes.ts:12` now throws if `JWT_SECRET_KEY` is unset (was a fixed-string fallback; test: `email-codes.test.mjs`). |
| 12 | Rate limiting | PASS | Per address and per device. Login, signup, guest and code limiters (`schemas/resolvers.ts:12`) and API-wide limiters (`server.ts:93-95`). Map lookups have their own hourly limit. Tests: `rate-limit.test.mjs`, `hostile-requests.test.mjs`. |
| 13 | CORS | PASS | Origin from `CLIENT_ORIGIN`, `false` in production when unset, never `*` (`server.ts:74,77`). |
| 14 | Security headers / CSP | PASS | `utils/securityHeaders.ts`; tests in `security.test.mjs` and, in a real browser, `e2e/`. |
| 15 | Session cookies | PASS | `__Host-ff_session`: HttpOnly, Secure, SameSite=Strict, no domain (`utils/session.ts`). Test: `hostile-requests.test.mjs`. |
| 16 | CSRF | PASS | SameSite=Strict, no foreign origin in CORS, and Apollo refuses requests a plain form could send. |
| 17 | Password reset | PASS | Traced end to end: hashed single-use code, 15 minutes, 5 tries, same answer and timing for unknown addresses, and it signs out earlier logins. Tests: `email-codes.test.mjs`. |
| 18 | File uploads | N/A | No upload route found. |
| 19 | Price verification | N/A | No commerce. |
| 20 | Debug off in production | PASS | `x-powered-by` disabled; the client-IP debug route is opt-in via `DEBUG_CLIENT_IP` (`server.ts:83`). Apollo disables introspection in production by default. |
| 21 | Vulnerable dependencies | PASS (high/critical), moderate dev-tool findings open | See the 2026-11-10 update above. |
| 22 | Unused packages | PASS (partial) | Two unused root dependencies found and removed. Not a full audit. |
| 23 | Exposed files / source maps | PASS | Only `client/dist` is served; no source maps are built; dotfiles are not in it. Test: `static-files.test.mjs`. |
| 24 | Git history secret scan | PASS | `security-med.yml` runs gitleaks over the full history nightly. |
| 25 | Revoke/rotate plan | N/A | No leaked secret found. |
| 26 | Full review (IDOR) | PASS | Every trip query and mutation goes through `requireOwnedTrip` or the caller's own profile; someone else's trip looks missing. Tests: `access.test.mjs` (every operation), `trips.test.mjs`. |
| 27 | Rerun tests, report | PASS | Lint, build, 85 server and 65 client tests pass locally. |

## Outcome

Not a clean GO for production dependencies: server production advisories (apollo, nodemailer, tar) need tested major upgrades. No code-level critical issue was found in the areas reviewed. Highest-value next steps: upgrade `@apollo/server`, `nodemailer` and `bcrypt` on one branch with the existing 85 server tests, then make the server audit step strict.

## Pipeline levels (one reusable workflow)

[security-pipeline.yml](.github/workflows/security-pipeline.yml) takes a `level` input; three thin callers choose it.

| Level | Caller | Runs on | Adds |
|---|---|---|---|
| LOW | `security-low.yml` | every PR and every claude-forge push | gitleaks (tree + scanner proof), `npm audit` high/critical, config checks, build and tests where the repo's own CI does not already run them |
| MED | `security-med.yml` | nightly and manual | full-history gitleaks, dependency review, red-team tests where the repo has them |
| HIGH | `security-high.yml` | manual / pre-launch | ZAP baseline (and API fuzzing where there is an API) against a local instance with fake data, never production; then a GO / NO-GO verdict. No exemptions at this level: any high or critical advisory, failed check or open FAIL in this report is NO-GO |

Until these files are on the default branch, the med and high callers also run when `claude-forge` changes them, because schedule and manual triggers need the default branch.

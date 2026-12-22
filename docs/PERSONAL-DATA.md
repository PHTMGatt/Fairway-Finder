# Personal data: what is stored, who sees it, when it goes

Change this together with the models in `server/src/models`, and keep the app's [privacy page](../client/src/pages/Privacy/Privacy.tsx) true to it.

## In the database

| Data | Where | Who can read it in the app | Kept | How it is deleted |
|---|---|---|---|---|
| Name, email | `Profile` | The owner | Until the account is deleted | Delete account |
| Password (bcrypt 12) | `Profile`, never selected by default | Nobody | Same | Delete account |
| Trips: name, date, courses with address and position, players, scores, handicaps | `Trip` | The owner | Same; guests 24 hours | Delete trip, delete account, expiry |
| Guest profile (made-up name and address) | `Profile` | That guest | 24 hours | Expiry, or "Delete my guest data now" |
| Unfinished sign-up | `Profile`, not verified | Nobody | 24 hours | Expiry |
| Email code (stored scrambled) with its address | `EmailCode` | Nobody | 15 minutes | Expiry, use, delete account |
| Invite: address, note, who used it | `Invite` | Nobody; made by a command-line script | 30 days after it expires | Expiry, delete account |

Account deletion (`server/src/utils/deleteAccount.ts`) removes all of it at once, and the test looks through every collection for leftovers.

**It can't remove** a name that someone else typed into their own trip, or copies in database backups.

## On the phone

| Data | Where | Removed |
|---|---|---|
| The login | HttpOnly cookie, 7 days at most (a guest: 24 hours) | Log out |
| Account id, guest or not, when the login ends | `ff-session` | Log out |
| Account id, so unsent scores only go up for the same person | `ff-last-user` | Another person logs in, or the account is deleted |
| The last five opened trips | `ff-trip-copy` | Log out, or another person logs in |
| Scores not sent yet | `ff-score-outbox` | Once sent. Kept at log out so a round isn't lost; deleted with the account or when another person logs in |

## Sent to others

| Who | What |
|---|---|
| Google, OpenStreetMap | Typed places and addresses; the phone's position rounded to about 1 km. With the map open, Google also sees the visitor's address |
| GolfCourseAPI, Open-Meteo | City or course names, a course's position |
| Gmail | The address and the code of each email |
| Render, MongoDB Atlas | Hosting and the database |

No ads, no analytics. Logs hold no names, email addresses, typed places or keys (`server/src/utils/safeLog.ts`).

## Who can reach what

Every query and mutation is tested as a stranger, another user, a guest and a signed-out login in `server/test/access.test.mjs`. A new one fails that test until it has a row there.

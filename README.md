# ProofPoint

**Report. Resolve. Verify.**

A college complaint platform where the student who reported the problem decides when it is actually fixed. The fixing department uploads after-fix photos; only the reporting student can confirm or reopen. Built with plain HTML, CSS and JavaScript — no build step and no runtime dependencies.

## Run it

1. Double-click **`start.command`** (macOS), or run **`npm run dev`**, then open **http://localhost:8080**.

The landing page works before Firebase is configured. Dashboards need the setup.

## What you get

- **Landing page** with hero, features, five-stage workflow and verification explainer.
- **Student dashboard** — overview, submit with photos, my complaints with search/filter, notifications, profile.
- **Admin dashboard** — live counts for all six states, all complaints, department assignment, departments, progress and resolution evidence, analytics from real records, CSV export.
- **Verification** — `SUBMITTED → ASSIGNED → IN_PROGRESS → AWAITING_CONFIRMATION → VERIFIED_RESOLVED`; rejection sets `REOPENED`; before and after photos side by side.
- **Real-time updates** via Firestore listeners, in-app notifications, activity timeline, SVG charts.

Every number and chart is computed from live Firestore documents. Nothing is seeded or faked.

## Accounts

- Students register at `register.html`.
- The administrator signs in with the account configured in Firebase Authentication (`admin@bmsit.in` / `admin@123` by default). The matching `users` document is created — or upgraded — automatically for that email.
- Additional administrators can be created by setting a user's `role` to `admin` in Firestore.

## Files

```
index.html            landing page
login.html            student / admin sign-in
register.html         student registration
forgot.html           password reset
dashboard.html        role-based app shell
css/styles.css        design system and all layout
assets/icons.svg      SVG icon sprite
js/firebase-config.js ← paste your Firebase config here
js/firebase-init.js   SDK bootstrap
js/db.js              auth, Firestore and photo compression operations
js/dashboard.js       routes, views and complaint workflow
js/charts.js          dependency-free charts
js/ui.js              shared helpers, modals, toasts
firestore.rules       server-enforced roles and workflow
tests/                security rules tests (Firebase Emulator Suite)
firestore.indexes.json composite indexes
start.command         double-click local server
SETUP.md              step-by-step Firebase setup
```

## Verify the security rules (optional)

```bash
cd tests && npm install && npm test
```

40 checks run against the Firebase Emulator Suite, including "admin cannot verify", "only the reporter can close it" and "the removed staff role has no access". They never touch your real database.

## Security

The verification rule lives in `firestore.rules`. Administrators cannot set `VERIFIED_RESOLVED` or `REOPENED`; only the reporter can, from `AWAITING_CONFIRMATION`. Roles are read from Firestore on every request, history is append-only and complaints cannot be deleted from the client.

Known trade-off: notification and history writes happen client-side in the same batch as the complaint change. A signed-in user could add noise, but cannot read other users' data or forge a verification. Cloud Functions are the production upgrade path.

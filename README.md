# ProofPoint

**Report. Resolve. Verify.**

A college complaint platform where the student who reported the problem decides when it is actually fixed. Staff upload after-fix photos; only the reporting student can confirm or reopen. Built with plain HTML, CSS and JavaScript — no build step and no runtime dependencies.

## Run it

1. Double-click **`start.command`** (macOS), or run **`npm run dev`**, then open **http://localhost:8080**.
2. Paste your Firebase web config into **`js/firebase-config.js`**.
3. Follow **`SETUP.md`** for Authentication, Firestore, rules, indexes and the admin account.

The landing page works before Firebase is configured. Dashboards need the setup.

## What you get

- **Landing page** with hero, features, five-stage workflow and verification explainer.
- **Student dashboard** — overview, submit with photos, my complaints with search/filter, track, notifications, profile.
- **Admin dashboard** — live counts for all six states, all complaints, assignment, departments, staff invites and roles, analytics from real records, CSV export.
- **Staff dashboard** — assigned work, start work, progress updates, resolution description and after photos.
- **Verification** — `SUBMITTED → ASSIGNED → IN_PROGRESS → AWAITING_CONFIRMATION → VERIFIED_RESOLVED`; rejection sets `REOPENED`; before and after photos side by side.
- **Real-time updates** via Firestore listeners, in-app notifications, activity timeline, SVG charts.

Every number and chart is computed from live Firestore documents. Nothing is seeded or faked.

## Accounts

- Students register at `register.html`.
- The administrator signs in with the account configured in Firebase Authentication (`admin@bmsit.in` / `admin@123` by default). The matching `users` document is created — or upgraded — automatically for that email.
- Staff are invited by an admin from **Staff & access**; the invite is claimed when they register or sign in with that email.

## Files

```
index.html            landing page
login.html            student / staff / admin sign-in
register.html         student registration (also claims staff invites)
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
tests/                optional Firestore rules tests (see tests/README.md)
SETUP.md              step-by-step Firebase setup
```

## Verify the security rules (optional)

```bash
cd tests && npm install && npm test
```

43 checks run against the Firebase Emulator Suite, including "staff cannot verify", "admin cannot verify" and "owner verifies the fix". They never touch your real database.

## Security

The verification rule lives in `firestore.rules`. Staff and admins cannot set `VERIFIED_RESOLVED`; only the reporter can, from `AWAITING_CONFIRMATION`. Roles are read from Firestore on every request, history is append-only and complaints cannot be deleted from the client.

Known trade-off: notification and history writes happen client-side in the same batch as the complaint change. A signed-in user could add noise, but cannot read other users' data or forge a verification. Cloud Functions are the production upgrade path.
# Student_Complaint
# Student_Complaint

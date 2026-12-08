# ProofPoint — setup

**Report. Resolve. Verify.**

ProofPoint is a college complaint management site built with plain HTML, CSS and JavaScript. There is no build step and no `npm install`. The only external service is Firebase, loaded from Google's CDN.

The important rule: **staff submit proof, but only the reporting student can mark a complaint verified.** That is enforced by `firestore.rules`, not by hiding buttons.

---

## Part 1 — Run the site (no Firebase yet)

1. Open the project folder: `~/Documents/proofpoint`.
2. Double-click **`start.command`**. A Terminal window opens and your browser goes to **http://localhost:8080**.
3. The landing page works immediately. Sign-in will ask for Firebase configuration until Part 3 is done.

If macOS refuses to open the file, right-click it → **Open** → **Open** once. Or run it from Terminal:

```bash
cd ~/Documents/proofpoint
python3 -m http.server 8080
```

Then open **http://localhost:8080** manually. Keep the Terminal open; closing it stops the site.

> Do not open `index.html` directly by double-clicking. Firebase sign-in needs a real `http://` address.

---

## Part 2 — Create the Firebase project

1. Go to <https://console.firebase.google.com> and sign in with a Google account.
2. **Add project** → name it `proofpoint` (any name works) → continue. Google Analytics is optional.
3. Wait for the project, then **Continue**.

### Register the web app

1. On the project overview click the **`</>`** (Web) icon.
2. App nickname: `ProofPoint Web` → **Register app**.
3. Firebase shows a `firebaseConfig` object like:

```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "proofpoint-12345.firebaseapp.com",
  projectId: "proofpoint-12345",
  storageBucket: "proofpoint-12345.appspot.com",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef123456"
};
```

Keep this tab open.

---

## Part 3 — Paste the config into the site

1. In the project folder open **`js/firebase-config.js`** with TextEdit (right-click → Open With → TextEdit).
2. Replace the placeholder values with your six values:

```js
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSy...",
  authDomain: "proofpoint-12345.firebaseapp.com",
  projectId: "proofpoint-12345",
  storageBucket: "proofpoint-12345.appspot.com",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef123456",
};
```

3. Leave `window.ADMIN_EMAIL = 'admin@bmsit.in';` as it is unless your college uses a different administrator email.
4. Save the file and reload the site.

These values are public identifiers, not passwords. Security comes from the rules in Part 5.

---

## Part 4 — Enable authentication and create the admin

1. **Build → Authentication → Get started**.
2. **Sign-in method → Email/Password → Enable → Save**.
3. **Users → Add user**:
   - Email: `admin@bmsit.in`
   - Password: `admin@123`
   - **Add user**

The first time this account signs in, ProofPoint creates its `users` document with the `admin` role. If a student record already exists for this email, the app upgrades it to admin on sign-in. The rules allow that bootstrap only for this exact email.

> Change `admin@123` to a stronger password after your demo.

If you use a different admin email, change it in **three** places: the Firebase user, `window.ADMIN_EMAIL` in `js/firebase-config.js`, and `bootstrapAdminEmail()` in `firestore.rules`.

---

## Part 5 — Create Firestore and publish the rules

1. **Build → Firestore Database → Create database**.
2. Choose **Production mode** → pick a region close to you (e.g. `asia-south1`) → **Create**.
3. Open the **Rules** tab.
4. Delete everything there and paste the entire contents of **`firestore.rules`** from this folder.
5. **Publish**.

Collections are created automatically on first use: `users`, `complaints`, `departments`, `complaintHistory`, `notifications`, `staffInvites`.

---

## Part 6 — Create the composite indexes

The dashboards use combined filters, so Firestore needs these indexes:

| Collection | Fields |
|---|---|
| `complaints` | `studentId` ASC, `createdAt` DESC |
| `complaints` | `assignedStaffId` ASC, `createdAt` DESC |
| `notifications` | `userId` ASC, `createdAt` DESC |
| `complaintHistory` | `complaintId` ASC, `createdAt` ASC |

**Easiest way:** use the app. If an index is missing, the browser console shows an error with a direct **create index** link. Click it, wait for the build (a few minutes), reload.

**Or with the Firebase CLI** (optional):

```bash
npx firebase-tools login
npx firebase-tools use YOUR_PROJECT_ID
npx firebase-tools deploy --only firestore:indexes
```

---

## Part 7 — Photos (no Storage plan needed)

Firebase Storage is **not used**. Photos are resized and compressed in the browser to roughly 80 KB, then stored as base64 inside the complaint document. This works on the free Spark plan.

- Up to **3 photos** when submitting and **3 photos** of resolution evidence.
- Six compressed photos plus the complaint fields stay under Firestore's 1 MiB document limit.
- You do not need to enable Storage or upgrade to Blaze.

If you later need full-resolution evidence, switch to Firebase Storage (Blaze) or a free image host such as Cloudinary; that requires code changes.

---

## Part 8 — First run checklist

1. Reload **http://localhost:8080**.
2. **Sign in → Admin** with `admin@bmsit.in` / `admin@123`. You should land on the admin overview.
3. **Departments → Add recommended** (or create your own).
4. **Staff & access → Invite staff**, e.g. `ramesh@bmsit.in` in Maintenance.
5. In a private browser window, **register** a student with any other email.
6. As the student, **Submit complaint** with title, category, location, description and at least one photo.
7. As the admin, open **All complaints → the new complaint → Assign** and pick Maintenance + Ramesh. If Ramesh has not signed in yet, the staff list will not include him.
8. As Ramesh, **register or sign in with `ramesh@bmsit.in`**. The invite is claimed automatically and his dashboard shows the complaint.
9. Ramesh: **Start work → Post progress update → Submit resolution evidence** with an after photo.
10. As the student, open the notification or the complaint, compare the before/after photos, then **confirm fixed** or **reopen with a reason**.
11. Watch the admin dashboard, analytics and CSV export update.

---

## How accounts work

| Role | How it is created |
|---|---|
| Student | Self-registration on `register.html` |
| Staff | An admin invites their email; they register/sign in with that exact email and the invite is claimed |
| Administrator | The configured admin email is provisioned on first sign-in; existing admins can promote staff from **Staff & access** |

Nobody can promote themselves to a privileged role, except the configured administrator email. Firestore rules check the *database* role on every read and write.

---

## Security model (short version)

- Students read only their own complaints. Staff read only complaints assigned to them. Admins read all.
- Staff may start work, post progress and submit evidence. They cannot set `VERIFIED_RESOLVED`.
- Admins may assign and reassign, but their allowed status change is only `SUBMITTED/REOPENED → ASSIGNED`.
- Only the student who filed the complaint can move `AWAITING_CONFIRMATION → VERIFIED_RESOLVED` or `→ REOPENED`.
- Complaint ownership fields are immutable, history is append-only, and complaints cannot be deleted from the browser.
- Photos are compressed to roughly 80 KB and stored inside the complaint document; each stage is capped at 3 photos, keeping every document under Firestore's 1 MiB limit.

Known trade-off: history and notification documents are written by the signed-in client inside the same Firestore batch as the complaint change. A malicious signed-in user could add noise to notifications, but cannot read another user's data or forge a resolution. Moving those writes to Cloud Functions is the production upgrade path.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| “Firebase is not connected” banner | `js/firebase-config.js` still has `PASTE_...` values, or the page was not reloaded |
| `auth/operation-not-allowed` | Enable Email/Password in Authentication |
| `auth/configuration-not-found` | Authentication is not initialised for this project, or the config belongs to another project. Open Authentication → Get started, enable Email/Password, then confirm the `apiKey`/`projectId` in `js/firebase-config.js` come from this same project |
| `auth/invalid-credential` | Wrong password, or the user was never created |
| `permission-denied` on a dashboard | Rules not published, or the account's `users` document has the wrong role |
| “Cannot reach Firestore” | The Firestore database was never created, or the network blocks `firestore.googleapis.com`. Open **Firestore Database** and click **Create database** (Native mode), then reload |
| “The query requires an index” | Click the link in the browser console, or deploy `firestore.indexes.json`; wait for the build |
| Admin lands on the student dashboard | The signed-in email differs from `ADMIN_EMAIL` / `bootstrapAdminEmail()`. If the email matches, sign out and in again — the app upgrades the existing record to admin |
| Staff sees no work | No complaints assigned yet, or they signed in with a different email than the invite |
| Photo rejected | More than 3 photos were selected, the file is not an image, or it is over 25 MB. Photos are resized automatically; the cap is 3 per stage |
| Password reset email missing | Check spam; sender is Firebase Authentication |

---

## Rules tests (optional, for confidence)

The security rules have automated tests, including the check that staff and admins cannot mark a complaint verified and that a revoked staff member loses access:

```bash
cd tests
npm install
npm test
```

Expected: `43/43 passed`. This uses the Firebase Emulator Suite and a throwaway demo project — it never touches your real database. Requires Java.

---

## Deploying (optional)

Firebase Hosting can serve this folder as-is:

```bash
npx firebase-tools login
npx firebase-tools use YOUR_PROJECT_ID
npx firebase-tools deploy --only hosting,firestore:rules,firestore:indexes
```

`firebase.json` is already set up for uploading rules, indexes and hosting. Add a custom domain under **Authentication → Settings → Authorized domains** if you use one.

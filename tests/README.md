# ProofPoint — rules tests (optional)

These tests prove the security rules, including the invariant that only the reporting student can verify a fix.

```bash
cd tests
npm install
npm test
```

Expected output ends with `41/41 passed`. The tests run against the Firebase Emulator Suite on a throwaway `demo-proofpoint` project; they never touch your real data.

Requires Java (the Firestore emulator needs it).

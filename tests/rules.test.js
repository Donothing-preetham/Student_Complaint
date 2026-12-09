/* Rules tests for the ProofPoint verification invariant. Run with:
   cd tests && npm install && npm test
*/
const fs = require('fs');
const path = require('path');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require('@firebase/rules-unit-testing');
const { doc, setDoc, updateDoc, getDoc } = require('firebase/firestore');

const now = new Date();
const baseComplaint = (over = {}) => ({
  ticketId: 'PP-TEST-1',
  title: 'Broken light in the library',
  description: 'The tube light above desk four has been flickering for a week.',
  category: 'Electrical',
  location: 'Library',
  locationDetail: 'Second floor, desk four',
  studentId: 'student1',
  studentName: 'Asha Rao',
  studentEmail: 'asha@bmsit.in',
  studentNo: '1BM22CS001',
  status: 'SUBMITTED',
  photos: ['https://example.com/before.jpg'],
  progress: 0,
  departmentId: null,
  departmentName: null,
  reopenedCount: 0,
  resolution: null,
  rejection: null,
  verifiedAt: null,
  createdAt: now,
  updatedAt: now,
  ...over,
});

(async () => {
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-proofpoint',
    firestore: {
      rules: fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8081,
    },
  });

  const results = [];
  async function check(name, promise, shouldPass) {
    try {
      await (shouldPass ? assertSucceeds(promise) : assertFails(promise));
      results.push('PASS  ' + name);
    } catch (error) {
      results.push('FAIL  ' + name + '  -> ' + error.message.split('\n')[0]);
      process.exitCode = 1;
    }
  }

  async function seed() {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore();
      await setDoc(doc(db, 'users/student1'), { name: 'Asha Rao', email: 'asha@bmsit.in', role: 'student' });
      await setDoc(doc(db, 'users/student2'), { name: 'Ravi Kumar', email: 'ravi@bmsit.in', role: 'student' });
      await setDoc(doc(db, 'users/admin1'), { name: 'Admin', email: 'admin@bmsit.in', role: 'admin' });
      // A leftover account from the old staff model. It must no longer see work.
      await setDoc(doc(db, 'users/staff1'), { name: 'Ramesh', email: 'ramesh@bmsit.in', role: 'staff' });
      await setDoc(doc(db, 'departments/electrical'), { name: 'Electrical', email: '', description: '' });
      await setDoc(doc(db, 'departments/maintenance'), { name: 'Maintenance', email: '', description: '' });
      await setDoc(doc(db, 'complaints/c1'), baseComplaint());
      await setDoc(doc(db, 'complaints/c2'), baseComplaint({
        ticketId: 'PP-TEST-2',
        status: 'AWAITING_CONFIRMATION',
        departmentId: 'electrical',
        departmentName: 'Electrical',
        progress: 95,
        resolution: { description: 'Replaced the tube light and starter.', photos: ['https://example.com/after.jpg'] },
      }));
      await setDoc(doc(db, 'complaints/c3'), baseComplaint({
        ticketId: 'PP-TEST-3',
        studentId: 'student2',
        studentName: 'Ravi Kumar',
        studentEmail: 'ravi@bmsit.in',
        status: 'ASSIGNED',
        departmentId: 'electrical',
        departmentName: 'Electrical',
      }));
    });
  }

  const student1 = testEnv.authenticatedContext('student1', { email: 'asha@bmsit.in' }).firestore();
  const student2 = testEnv.authenticatedContext('student2', { email: 'ravi@bmsit.in' }).firestore();
  const student3 = testEnv.authenticatedContext('student3', { email: 'new@bmsit.in' }).firestore();
  const admin = testEnv.authenticatedContext('admin1', { email: 'admin@bmsit.in' }).firestore();
  const legacyStaff = testEnv.authenticatedContext('staff1', { email: 'ramesh@bmsit.in' }).firestore();

  await seed();

  // --- creation and access
  await check('student can file a complaint with photos', setDoc(doc(student1, 'complaints/new1'), baseComplaint({ ticketId: 'PP-NEW', title: 'Leaking tap in hostel block B' })), true);
  await check('student cannot attach more than 3 photos', setDoc(doc(student1, 'complaints/new4'), baseComplaint({ ticketId: 'PP-NEW4', photos: ['a', 'b', 'c', 'd'] })), false);
  await check('another student cannot file in my name', setDoc(doc(student2, 'complaints/new2'), baseComplaint({ ticketId: 'PP-NEW2' })), false);
  await check('student cannot read another student complaint', getDoc(doc(student2, 'complaints/c1')), false);
  await check('owner can read own complaint', getDoc(doc(student1, 'complaints/c1')), true);
  await check('admin can read any complaint', getDoc(doc(admin, 'complaints/c1')), true);
  await check('legacy staff role can no longer read complaints', getDoc(doc(legacyStaff, 'complaints/c3')), false);

  // --- admin routing
  await check('admin assigns a department', updateDoc(doc(admin, 'complaints/c1'), {
    status: 'ASSIGNED', departmentId: 'electrical', departmentName: 'Electrical', updatedAt: new Date(),
  }), true);
  await check('admin cannot attach a staff assignment', updateDoc(doc(admin, 'complaints/c1'), {
    assignedStaffId: 'staff1', assignedStaffName: 'Ramesh', updatedAt: new Date(),
  }), false);
  await check('admin cannot mark verified', updateDoc(doc(admin, 'complaints/c1'), {
    status: 'VERIFIED_RESOLVED', verifiedAt: new Date(), updatedAt: new Date(),
  }), false);
  await check('admin cannot edit complaint photos', updateDoc(doc(admin, 'complaints/c1'), {
    photos: ['https://example.com/hacked.jpg'], updatedAt: new Date(),
  }), false);

  // --- admin resolves, student verifies
  await check('admin starts work', updateDoc(doc(admin, 'complaints/c1'), { status: 'IN_PROGRESS', progress: 10, updatedAt: new Date() }), true);
  await check('admin posts progress', updateDoc(doc(admin, 'complaints/c1'), { progress: 60, updatedAt: new Date() }), true);
  await check('admin reassigns the department while work continues', updateDoc(doc(admin, 'complaints/c1'), {
    status: 'IN_PROGRESS', departmentId: 'maintenance', departmentName: 'Maintenance', updatedAt: new Date(),
  }), true);
  await check('admin cannot skip to awaiting without evidence', updateDoc(doc(admin, 'complaints/c1'), { status: 'AWAITING_CONFIRMATION', updatedAt: new Date() }), false);
  await check('admin cannot attach more than 3 resolution photos', updateDoc(doc(admin, 'complaints/c1'), {
    status: 'AWAITING_CONFIRMATION',
    resolution: { description: 'Replaced the tube light and starter.', photos: ['a', 'b', 'c', 'd'] },
    updatedAt: new Date(),
  }), false);
  await check('admin submits resolution evidence', updateDoc(doc(admin, 'complaints/c1'), {
    status: 'AWAITING_CONFIRMATION', progress: 95,
    resolution: { description: 'Replaced the tube light and starter.', photos: ['https://example.com/after.jpg'] },
    updatedAt: new Date(),
  }), true);
  await check('admin still cannot verify after submitting evidence', updateDoc(doc(admin, 'complaints/c1'), {
    status: 'VERIFIED_RESOLVED', verifiedAt: new Date(), updatedAt: new Date(),
  }), false);
  await check('another student cannot verify', updateDoc(doc(student2, 'complaints/c1'), { status: 'VERIFIED_RESOLVED', verifiedAt: new Date(), updatedAt: new Date() }), false);
  await check('owner verifies the fix', updateDoc(doc(student1, 'complaints/c1'), { status: 'VERIFIED_RESOLVED', verifiedAt: new Date(), rejection: null, updatedAt: new Date() }), true);
  await check('verified complaint cannot be reopened', updateDoc(doc(student1, 'complaints/c1'), { status: 'REOPENED', reopenedCount: 1, rejection: { reason: 'Still flickering', at: new Date() }, updatedAt: new Date() }), false);

  // --- rejection + reopen cycle
  await check('owner rejects resolution', updateDoc(doc(student1, 'complaints/c2'), {
    status: 'REOPENED', reopenedCount: 1,
    rejection: { reason: 'The light still flickers when the fan is on.', at: new Date() }, updatedAt: new Date(),
  }), true);
  await check('admin starts work again after a reopen', updateDoc(doc(admin, 'complaints/c2'), {
    status: 'IN_PROGRESS', progress: 95, updatedAt: new Date(),
  }), true);
  await check('admin reassigns a reopened complaint', updateDoc(doc(admin, 'complaints/c2'), {
    status: 'IN_PROGRESS', departmentId: 'maintenance', departmentName: 'Maintenance', updatedAt: new Date(),
  }), true);
  await check('admin submits new evidence after a reopen', updateDoc(doc(admin, 'complaints/c2'), {
    status: 'AWAITING_CONFIRMATION', progress: 95,
    resolution: { description: 'Replaced the starter and tightened the wiring.', photos: ['https://example.com/after2.jpg'] },
    updatedAt: new Date(),
  }), true);
  await check('owner verifies the reopened fix', updateDoc(doc(student1, 'complaints/c2'), {
    status: 'VERIFIED_RESOLVED', verifiedAt: new Date(), rejection: null, updatedAt: new Date(),
  }), true);

  // --- roles
  await check('student registers a student profile', setDoc(doc(student3, 'users/student3'), { name: 'New Student', email: 'new@bmsit.in', role: 'student' }), true);
  await check('student cannot self-promote to admin', updateDoc(doc(student3, 'users/student3'), { role: 'admin' }), false);
  await check('student cannot take the removed staff role', updateDoc(doc(student2, 'users/student2'), { role: 'staff' }), false);
  await check('admin can promote a student to admin', updateDoc(doc(admin, 'users/student2'), { role: 'admin', updatedAt: new Date() }), true);
  await check('admin cannot recreate the staff role', updateDoc(doc(admin, 'users/student2'), { role: 'staff', updatedAt: new Date() }), false);

  // --- admin bootstrap
  const bootstrap = testEnv.authenticatedContext('admin2', { email: 'admin@bmsit.in' }).firestore();
  await check('configured admin email bootstraps admin role', setDoc(doc(bootstrap, 'users/admin2'), { name: 'Admin Two', email: 'admin@bmsit.in', role: 'admin' }), true);
  const fakeAdmin = testEnv.authenticatedContext('admin3', { email: 'not-admin@bmsit.in' }).firestore();
  await check('other emails cannot bootstrap admin', setDoc(doc(fakeAdmin, 'users/admin3'), { name: 'Fake', email: 'not-admin@bmsit.in', role: 'admin' }), false);

  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'users/admin4'), { name: 'Admin Four', email: 'admin@bmsit.in', role: 'student' });
  });
  const upgrade = testEnv.authenticatedContext('admin4', { email: 'admin@bmsit.in' }).firestore();
  await check('configured admin email upgrades an existing student record', updateDoc(doc(upgrade, 'users/admin4'), { role: 'admin', updatedAt: new Date() }), true);

  // --- notifications isolation
  await check('student writes a notification for the admin', setDoc(doc(student1, 'notifications/n1'), { userId: 'admin1', title: 'New complaint', message: 'Created', read: false, createdAt: new Date() }), true);
  await check('recipient reads their notification', getDoc(doc(admin, 'notifications/n1')), true);
  await check('other users cannot read it', getDoc(doc(student1, 'notifications/n1')), false);

  // --- departments
  await check('admin creates a department', setDoc(doc(admin, 'departments/housekeeping'), { name: 'Housekeeping', email: '', description: '' }), true);
  await check('students cannot create departments', setDoc(doc(student1, 'departments/security'), { name: 'Security', email: '', description: '' }), false);
  await check('legacy staff cannot create departments', setDoc(doc(legacyStaff, 'departments/security'), { name: 'Security', email: '', description: '' }), false);

  console.log('\n' + results.join('\n'));
  console.log('\n' + results.filter((line) => line.startsWith('PASS')).length + '/' + results.length + ' passed');
  await testEnv.cleanup();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

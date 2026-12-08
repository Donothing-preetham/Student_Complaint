/* ProofPoint — authentication and Firestore/Storage operations. */
window.PP = window.PP || {};

(function () {
  function db() { return PP.db; }
  function ts() { return PP.fs.serverTimestamp(); }
  function nowIso() { return new Date().toISOString(); }

  function ready() {
    if (!PP.configReady || !PP.db) throw new Error('Firebase is not configured. Open js/firebase-config.js.');
  }

  PP.currentProfile = null;

  function mapDoc(id, data) {
    var row = Object.assign({}, data, { id: id });
    ['createdAt', 'updatedAt', 'verifiedAt'].forEach(function (key) {
      if (row[key]) row[key] = PP.toDate(row[key]);
    });
    if (row.resolution && row.resolution.submittedAt) row.resolution.submittedAt = PP.toDate(row.resolution.submittedAt);
    if (row.rejection && row.rejection.at) row.rejection.at = PP.toDate(row.rejection.at);
    return row;
  }

  PP.mapDoc = mapDoc;

  function subscribe(query, cb, onError) {
    return query.onSnapshot(function (snap) {
      cb(snap.docs.map(function (doc) { return mapDoc(doc.id, doc.data()); }));
    }, function (error) {
      console.error('Firestore subscription failed', error);
      if (onError) onError(error);
    });
  }

  /* ------------------------------------------------------------ auth */

  PP.ensureProfile = async function (user, extras) {
    ready();
    var email = String(user.email || '').toLowerCase();
    var ref = db().collection('users').doc(user.uid);
    var snap = await ref.get();
    var inviteSnap = null;

    if (!snap.exists || (snap.exists && snap.data().role === 'student')) {
      inviteSnap = await db().collection('staffInvites').doc(email).get().catch(function () { return null; });
    }
    var invite = inviteSnap && inviteSnap.exists ? Object.assign({ id: inviteSnap.id }, inviteSnap.data()) : null;

    if (snap.exists) {
      var existing = mapDoc(snap.id, snap.data());
      if (existing.role !== 'admin' && email === PP.adminEmail) {
        await ref.update({ role: 'admin', updatedAt: ts() });
        existing.role = 'admin';
      } else if (existing.role === 'student' && invite) {
        var claim = db().batch();
        claim.update(ref, {
          role: 'staff',
          departmentId: invite.departmentId || null,
          departmentName: invite.departmentName || null,
          updatedAt: ts(),
        });
        claim.delete(db().collection('staffInvites').doc(email));
        await claim.commit();
        existing.role = 'staff';
        existing.departmentId = invite.departmentId || null;
        existing.departmentName = invite.departmentName || null;
        PP.toast('Welcome to the ' + (invite.departmentName || 'staff') + ' team.');
      }
      PP.currentProfile = existing;
      return existing;
    }

    var payload = {
      name: (user.displayName || (extras && extras.name) || (email === PP.adminEmail ? 'Campus Administrator' : email.split('@')[0])).trim(),
      email: email,
      role: 'student',
      studentId: (extras && extras.studentId) || '',
      phone: (extras && extras.phone) || '',
      departmentId: null,
      departmentName: null,
      createdAt: ts(),
      updatedAt: ts(),
    };

    if (email === PP.adminEmail) {
      payload.role = 'admin';
      payload.name = 'Campus Administrator';
      await ref.set(payload);
    } else if (invite) {
      payload.role = 'staff';
      payload.name = invite.name || payload.name;
      payload.departmentId = invite.departmentId || null;
      payload.departmentName = invite.departmentName || null;
      var staffBatch = db().batch();
      staffBatch.set(ref, payload);
      staffBatch.delete(db().collection('staffInvites').doc(email));
      await staffBatch.commit();
      PP.toast('Your staff invite was accepted.');
    } else {
      await ref.set(payload);
    }

    var profile = Object.assign({ id: user.uid, createdAt: new Date() }, payload);
    PP.currentProfile = profile;
    return profile;
  };

  PP.signIn = async function (email, password) {
    ready();
    var credential = await PP.auth.signInWithEmailAndPassword(String(email).trim(), password);
    var profile = await PP.ensureProfile(credential.user);
    return { user: credential.user, profile: profile };
  };

  PP.signUp = async function (values) {
    ready();
    var credential = await PP.auth.createUserWithEmailAndPassword(String(values.email).trim(), values.password);
    if (values.name) await credential.user.updateProfile({ displayName: values.name });
    var profile = await PP.ensureProfile(credential.user, values);
    return { user: credential.user, profile: profile };
  };

  PP.signOut = function () {
    PP.currentProfile = null;
    return PP.auth.signOut();
  };

  PP.resetPassword = function (email) {
    ready();
    return PP.auth.sendPasswordResetEmail(String(email).trim());
  };

  PP.getProfile = async function (uid) {
    var snap = await db().collection('users').doc(uid).get();
    return snap.exists ? mapDoc(snap.id, snap.data()) : null;
  };

  PP.updateProfile = async function (uid, fields) {
    await db().collection('users').doc(uid).update({
      name: fields.name,
      studentId: fields.studentId || '',
      phone: fields.phone || '',
      updatedAt: ts(),
    });
    if (PP.auth.currentUser && fields.name) {
      PP.auth.currentUser.updateProfile({ displayName: fields.name }).catch(function () {});
    }
    if (PP.currentProfile) {
      PP.currentProfile.name = fields.name;
      PP.currentProfile.studentId = fields.studentId || '';
      PP.currentProfile.phone = fields.phone || '';
    }
  };

  /* ------------------------------------------------------------ realtime queries */

  PP.subscribeMyComplaints = function (uid, cb, onError) {
    return subscribe(db().collection('complaints').where('studentId', '==', uid).orderBy('createdAt', 'desc'), cb, onError);
  };

  PP.subscribeAssignedComplaints = function (uid, cb, onError) {
    return subscribe(db().collection('complaints').where('assignedStaffId', '==', uid).orderBy('createdAt', 'desc'), cb, onError);
  };

  PP.subscribeAllComplaints = function (cb, onError) {
    return subscribe(db().collection('complaints').orderBy('createdAt', 'desc'), cb, onError);
  };

  PP.subscribeComplaint = function (id, cb, onError) {
    return db().collection('complaints').doc(id).onSnapshot(function (snap) {
      cb(snap.exists ? mapDoc(snap.id, snap.data()) : null);
    }, function (error) {
      console.error(error);
      if (onError) onError(error);
    });
  };

  PP.subscribeHistory = function (complaintId, cb, onError) {
    return subscribe(db().collection('complaintHistory').where('complaintId', '==', complaintId).orderBy('createdAt', 'asc'), cb, onError);
  };

  PP.subscribeNotifications = function (uid, cb, onError) {
    return subscribe(db().collection('notifications').where('userId', '==', uid).orderBy('createdAt', 'desc').limit(60), cb, onError);
  };

  PP.subscribeDepartments = function (cb, onError) {
    return subscribe(db().collection('departments').orderBy('name', 'asc'), cb, onError);
  };

  PP.subscribeStaff = function (cb, onError) {
    return subscribe(db().collection('users').where('role', '==', 'staff'), cb, onError);
  };

  PP.subscribeInvites = function (cb, onError) {
    return subscribe(db().collection('staffInvites').orderBy('createdAt', 'desc'), cb, onError);
  };

  /* ------------------------------------------------------------ history + notifications */

  function addHistory(batch, complaintId, action, note, status, actor) {
    batch.set(db().collection('complaintHistory').doc(), {
      complaintId: complaintId,
      action: action,
      note: note || '',
      status: status,
      actorId: actor.id,
      actorName: actor.name || '',
      actorRole: actor.role || '',
      createdAt: ts(),
    });
  }

  function addNotification(batch, userId, title, message, complaintId, type) {
    if (!userId) return;
    batch.set(db().collection('notifications').doc(), {
      userId: userId,
      title: title,
      message: message,
      complaintId: complaintId || null,
      type: type || 'update',
      read: false,
      createdAt: ts(),
    });
  }

  PP.markNotificationRead = function (id) {
    return db().collection('notifications').doc(id).update({ read: true });
  };

  PP.markAllNotificationsRead = function (rows) {
    var pending = rows.filter(function (row) { return !row.read; });
    if (!pending.length) return Promise.resolve();
    var batch = db().batch();
    pending.forEach(function (row) {
      batch.update(db().collection('notifications').doc(row.id), { read: true });
    });
    return batch.commit();
  };

  /* ------------------------------------------------------------ photos */
  /* Stored as compressed JPEG data URLs inside the complaint document.
   * Firestore caps a document at 1 MiB, so each photo is resized and
   * compressed to ~80 KB and each stage is limited to 3 photos. */

  var PHOTO_LIMIT = 3;
  var PHOTO_MAX_BYTES = 80 * 1024;
  var PHOTO_MAX_DATAURL = Math.ceil(PHOTO_MAX_BYTES * 4 / 3) + 64;
  var PHOTO_MAX_SOURCE = 25 * 1024 * 1024;

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var image = new Image();
      image.onload = function () { URL.revokeObjectURL(url); resolve(image); };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Could not read ' + file.name + '. Try a JPG or PNG photo.'));
      };
      image.src = url;
    });
  }

  async function compressPhoto(file) {
    var image = await loadImage(file);
    var canvas = document.createElement('canvas');
    var context = canvas.getContext('2d');
    var maxEdge = 1100;
    var quality = 0.72;
    for (var attempt = 0; attempt < 10; attempt += 1) {
      var scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      var dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= PHOTO_MAX_DATAURL) return dataUrl;
      if (quality > 0.46) quality -= 0.08;
      else maxEdge = Math.round(maxEdge * 0.82);
    }
    throw new Error('One photo is too detailed to compress. Try a smaller image.');
  }

  PP.preparePhotos = async function (files, limit) {
    var list = Array.prototype.slice.call(files || []);
    var max = limit || PHOTO_LIMIT;
    if (!list.length) throw new Error('Add at least one photo.');
    if (list.length > max) throw new Error('Attach up to ' + max + ' photos.');
    var photos = [];
    for (var i = 0; i < list.length; i += 1) {
      var file = list[i];
      if (!/^image\//.test(file.type)) throw new Error(file.name + ' is not an image.');
      if (file.size > PHOTO_MAX_SOURCE) throw new Error(file.name + ' is larger than 25 MB.');
      photos.push(await compressPhoto(file));
    }
    return photos;
  };

  /* ------------------------------------------------------------ complaints */

  PP.createComplaint = async function (profile, fields, files) {
    ready();
    if (!files || !files.length) throw new Error('Add at least one photo of the problem.');
    var photos = await PP.preparePhotos(files, PHOTO_LIMIT);
    var ref = db().collection('complaints').doc();
    var ticket = 'PP-' + Date.now().toString(36).slice(-5).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase();
    var batch = db().batch();
    batch.set(ref, {
      ticketId: ticket,
      title: fields.title,
      description: fields.description,
      category: fields.category,
      location: fields.location,
      locationDetail: fields.locationDetail || '',
      photos: photos,
      status: 'SUBMITTED',
      studentId: profile.id,
      studentName: profile.name,
      studentEmail: profile.email,
      studentNo: profile.studentId || '',
      departmentId: null,
      departmentName: null,
      assignedStaffId: null,
      assignedStaffName: null,
      progress: 0,
      resolution: null,
      rejection: null,
      verifiedAt: null,
      reopenedCount: 0,
      createdAt: ts(),
      updatedAt: ts(),
    });
    addHistory(batch, ref.id, 'Complaint submitted', 'The student reported this issue with photo evidence.', 'SUBMITTED', profile);
    await batch.commit();
    return ref.id;
  };

  PP.assignComplaint = async function (complaint, department, staff, actor, note) {
    var nextStatus = complaint.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'ASSIGNED';
    var batch = db().batch();
    batch.update(db().collection('complaints').doc(complaint.id), {
      status: nextStatus,
      departmentId: department.id,
      departmentName: department.name,
      assignedStaffId: staff.id,
      assignedStaffName: staff.name,
      updatedAt: ts(),
    });
    addHistory(batch, complaint.id, complaint.assignedStaffId ? 'Reassigned' : 'Assigned to department',
      note || department.name + ' · ' + staff.name, nextStatus, actor);
    addNotification(batch, staff.id, 'New complaint assigned',
      complaint.ticketId + ' · ' + complaint.title, complaint.id, 'assignment');
    await batch.commit();
  };

  PP.startWork = async function (complaint, actor) {
    var batch = db().batch();
    batch.update(db().collection('complaints').doc(complaint.id), {
      status: 'IN_PROGRESS',
      progress: Math.max(complaint.progress || 0, 10),
      updatedAt: ts(),
    });
    addHistory(batch, complaint.id, 'Work started', 'Staff began working on this issue.', 'IN_PROGRESS', actor);
    addNotification(batch, complaint.studentId, 'Work started on ' + complaint.ticketId,
      'Your complaint is now in progress.', complaint.id, 'progress');
    await batch.commit();
  };

  PP.updateProgress = async function (complaint, progress, note, actor) {
    var batch = db().batch();
    batch.update(db().collection('complaints').doc(complaint.id), {
      progress: progress,
      updatedAt: ts(),
    });
    addHistory(batch, complaint.id, 'Progress updated', note, 'IN_PROGRESS', actor);
    if (note) {
      addNotification(batch, complaint.studentId, 'Progress on ' + complaint.ticketId, note, complaint.id, 'progress');
    }
    await batch.commit();
  };

  PP.submitResolution = async function (complaint, description, files, actor) {
    if (!files || !files.length) throw new Error('Upload at least one photo of the fixed problem.');
    var photos = await PP.preparePhotos(files, PHOTO_LIMIT);
    var before = (complaint.photos || []).reduce(function (sum, photo) { return sum + String(photo).length; }, 0);
    var after = photos.reduce(function (sum, photo) { return sum + photo.length; }, 0);
    if (before + after > 900000) throw new Error('Photo evidence is too large for this complaint.');
    var batch = db().batch();
    batch.update(db().collection('complaints').doc(complaint.id), {
      status: 'AWAITING_CONFIRMATION',
      progress: 100,
      resolution: {
        description: description,
        photos: photos,
        submittedById: actor.id,
        submittedByName: actor.name,
        submittedAt: ts(),
      },
      updatedAt: ts(),
    });
    addHistory(batch, complaint.id, 'Resolution evidence submitted',
      'Staff uploaded proof of the fix. Waiting for the student to confirm.', 'AWAITING_CONFIRMATION', actor);
    addNotification(batch, complaint.studentId, 'Please verify the fix for ' + complaint.ticketId,
      'Compare the before and after photos, then confirm or reopen.', complaint.id, 'verification');
    await batch.commit();
  };

  PP.confirmResolution = async function (complaint, actor) {
    var batch = db().batch();
    batch.update(db().collection('complaints').doc(complaint.id), {
      status: 'VERIFIED_RESOLVED',
      verifiedAt: ts(),
      rejection: null,
      updatedAt: ts(),
    });
    addHistory(batch, complaint.id, 'Student confirmed the fix',
      'The reporting student verified the resolution. Complaint closed.', 'VERIFIED_RESOLVED', actor);
    if (complaint.assignedStaffId) {
      addNotification(batch, complaint.assignedStaffId, 'Fix verified for ' + complaint.ticketId,
        'The student confirmed the problem is resolved.', complaint.id, 'verified');
    }
    await batch.commit();
  };

  PP.rejectResolution = async function (complaint, reason, actor) {
    var batch = db().batch();
    batch.update(db().collection('complaints').doc(complaint.id), {
      status: 'REOPENED',
      reopenedCount: PP.fs.increment(1),
      rejection: {
        reason: reason,
        byId: actor.id,
        byName: actor.name,
        at: ts(),
      },
      updatedAt: ts(),
    });
    addHistory(batch, complaint.id, 'Resolution rejected — complaint reopened',
      reason, 'REOPENED', actor);
    if (complaint.assignedStaffId) {
      addNotification(batch, complaint.assignedStaffId, 'Complaint reopened: ' + complaint.ticketId,
        'The student said the problem is not fixed. Please revisit the work.', complaint.id, 'reopened');
    }
    await batch.commit();
  };

  /* ------------------------------------------------------------ departments */

  PP.addDepartment = async function (values, actor) {
    var ref = db().collection('departments').doc();
    await ref.set({
      name: values.name,
      description: values.description || '',
      email: values.email || '',
      createdBy: actor.id,
      createdAt: ts(),
    });
    return ref.id;
  };

  PP.updateDepartment = async function (id, values, actor) {
    await db().collection('departments').doc(id).update({
      name: values.name,
      description: values.description || '',
      email: values.email || '',
      updatedAt: ts(),
      updatedBy: actor.id,
    });
  };

  PP.deleteDepartment = function (id) {
    return db().collection('departments').doc(id).delete();
  };

  PP.seedDepartments = async function (existingNames, actor) {
    var batch = db().batch();
    PP.RECOMMENDED_DEPARTMENTS.forEach(function (name) {
      if (existingNames.indexOf(name) !== -1) return;
      batch.set(db().collection('departments').doc(), {
        name: name,
        description: '',
        email: '',
        createdBy: actor.id,
        createdAt: ts(),
      });
    });
    await batch.commit();
  };

  /* ------------------------------------------------------------ staff + access */

  PP.inviteStaff = async function (values, actor) {
    var email = String(values.email || '').trim().toLowerCase();
    await db().collection('staffInvites').doc(email).set({
      email: email,
      name: values.name,
      departmentId: values.departmentId || null,
      departmentName: values.departmentName || null,
      invitedBy: actor.id,
      createdAt: ts(),
    });
  };

  PP.deleteInvite = function (email) {
    return db().collection('staffInvites').doc(String(email).toLowerCase()).delete();
  };

  PP.setUserRole = function (userId, role) {
    return db().collection('users').doc(userId).update({ role: role, updatedAt: ts() });
  };

  PP.setStaffDepartment = function (userId, department) {
    return db().collection('users').doc(userId).update({
      departmentId: department ? department.id : null,
      departmentName: department ? department.name : null,
      updatedAt: ts(),
    });
  };

  PP.listUsersByRole = function (role) {
    return db().collection('users').where('role', '==', role).get().then(function (snap) {
      return snap.docs.map(function (doc) { return mapDoc(doc.id, doc.data()); });
    });
  };

  PP.stamp = nowIso;
})();

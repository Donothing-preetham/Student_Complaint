/* ProofPoint — role-based dashboard, routes and complaint workflow. */
(function () {
  var state = {
    profile: null,
    notifications: [],
    viewUnsubs: [],
    globalUnsubs: [],
    started: false,
    detail: null,
    history: [],
  };

  var viewEl = document.getElementById('view');
  var shell = document.getElementById('shell');
  var navEl = document.getElementById('main-nav');

  var NAV = {
    student: [
      ['overview', 'Overview', 'layers'],
      ['submit', 'Submit complaint', 'plus'],
      ['complaints', 'My complaints', 'file'],
      ['track', 'Track complaints', 'activity'],
      ['notifications', 'Notifications', 'bell'],
      ['profile', 'Profile', 'user'],
    ],
    admin: [
      ['overview', 'Overview', 'layers'],
      ['complaints', 'All complaints', 'file'],
      ['departments', 'Departments', 'building'],
      ['staff', 'Staff & access', 'users'],
      ['analytics', 'Analytics & reports', 'chart'],
      ['notifications', 'Notifications', 'bell'],
    ],
    staff: [
      ['overview', 'Overview', 'layers'],
      ['assigned', 'Assigned work', 'wrench'],
      ['notifications', 'Notifications', 'bell'],
    ],
  };

  var TITLES = {
    overview: 'Overview',
    submit: 'Submit a complaint',
    complaints: 'Complaints',
    track: 'Track complaints',
    notifications: 'Notifications',
    profile: 'Your profile',
    departments: 'Departments',
    staff: 'Staff & access',
    analytics: 'Analytics & reports',
    assigned: 'Assigned work',
    complaint: 'Complaint detail',
  };

  function esc(value) { return PP.esc(value); }
  function icon(name, cls) { return PP.icon(name, cls); }

  function refreshView(callback) {
    var unsub = callback();
    if (typeof unsub === 'function') state.viewUnsubs.push(unsub);
  }

  function cleanupView() {
    state.viewUnsubs.forEach(function (unsub) { try { unsub(); } catch (error) { console.error(error); } });
    state.viewUnsubs = [];
  }

  function setBusy(button, busy, label) { PP.setBusy(button, busy, label); }

  function head(title, subtitle, actions) {
    document.getElementById('tb-title').textContent = title;
    document.getElementById('tb-sub').textContent = subtitle || 'ProofPoint';
    return '<div class="content-head"><div><h1>' + esc(title) + '</h1><p>' + esc(subtitle) + '</p></div>' +
      (actions ? '<div class="row wrap">' + actions + '</div>' : '') + '</div>';
  }

  function stat(label, value, iconName, tone, foot) {
    return '<div class="stat ' + (tone || '') + '"><div class="stat-top"><span>' + esc(label) + '</span>' + icon(iconName) + '</div>' +
      '<div class="num">' + esc(value) + '</div>' + (foot ? '<div class="foot">' + esc(foot) + '</div>' : '') + '</div>';
  }

  function badge(status) { return PP.statusBadge(status); }

  function thumbs(photos) {
    if (photos && photos[0]) return '<img src="' + esc(photos[0]) + '" alt="" loading="lazy">';
    return icon('image');
  }

  function complaintItem(complaint) {
    var meta = [complaint.ticketId, complaint.category, PP.timeAgo(complaint.createdAt)];
    return '<a class="list-item" href="#complaint/' + esc(complaint.id) + '">' +
      '<span class="list-thumb">' + thumbs(complaint.photos) + '</span>' +
      '<span class="li-main"><span class="li-title">' + esc(complaint.title) + '</span>' +
      '<span class="li-meta">' + meta.map(function (part) { return '<span>' + esc(part) + '</span>'; }).join('<span class="sep"></span>') + '</span></span>' +
      badge(complaint.status) + '</a>';
  }

  function emptyList(title, text, action) {
    return PP.emptyState('inbox', title, text, action);
  }

  function stepper(status) {
    var step = (PP.STATUS[status] || {}).step || 0;
    var reopened = status === 'REOPENED';
    return '<div class="stepper' + (reopened ? ' reopened' : '') + '">' + PP.STEPS.map(function (label, index) {
      var cls = index < step ? 'done' : index === step ? (reopened ? 'done' : 'current') : '';
      var inner = index < step ? icon('check') : String(index + 1);
      return '<div class="step ' + cls + '"><span class="dot">' + inner + '</span><span class="lbl">' + esc(label) + '</span></div>';
    }).join('') + '</div>';
  }

  function notifyBadge() {
    var count = state.notifications.filter(function (row) { return !row.read; }).length;
    var badgeEl = document.getElementById('notif-count');
    badgeEl.hidden = !count;
    badgeEl.textContent = count > 9 ? '9+' : String(count);
  }

  function currentRoute() {
    var hash = location.hash.replace(/^#\/?/, '');
    var parts = hash.split('/');
    return { name: parts[0] || 'overview', id: parts[1] || null };
  }

  function markActive(name) {
    var target = name === 'complaint' ? (state.profile.role === 'staff' ? 'assigned' : 'complaints') : name;
    navEl.querySelectorAll('a').forEach(function (link) {
      link.classList.toggle('active', link.dataset.route === target);
    });
  }

  function listHash() {
    return state.profile.role === 'staff' ? '#assigned' : '#complaints';
  }

  /* ------------------------------------------------------------ boot + chrome */

  if (!PP.configReady) {
    document.querySelector('.sidebar').style.display = 'none';
    document.querySelector('.main').style.marginLeft = '0';
    document.getElementById('top-avatar').style.display = 'none';
    viewEl.innerHTML = '<div style="max-width:620px;margin:8vh auto">' +
      '<div class="card card-pad">' +
      '<span class="eyebrow">' + icon('alert') + ' Setup needed</span>' +
      '<h1 style="font-size:26px;margin:16px 0 8px">Connect your Firebase project</h1>' +
      '<p class="muted" style="font-size:13.5px">Open <code>js/firebase-config.js</code> and paste the six values from Firebase Console → Project settings → Your apps. Then reload this page.</p>' +
      '<div class="alert alert-info mt-3">' + icon('info') + '<span>Full instructions, including Authentication, Firestore rules, Storage and indexes, are in <strong>SETUP.md</strong>.</span></div>' +
      '<a class="btn mt-3" href="index.html">Back to site</a>' +
      '</div></div>';
    return;
  }

  PP.auth.onAuthStateChanged(async function (user) {
    if (!user) {
      location.replace('login.html');
      return;
    }
    if (state.started) return;
    state.started = true;
    try {
      var profile = await PP.ensureProfile(user);
      start(profile);
    } catch (error) {
      console.error(error);
      viewEl.innerHTML = '<div style="max-width:560px;margin:8vh auto"><div class="card card-pad">' +
        '<h1 style="font-size:22px">Could not load your profile</h1>' +
        '<p class="muted mt-2" style="font-size:13px">' + esc(PP.friendlyError(error)) + '</p>' +
        '<p class="muted mt-2" style="font-size:12px">If this says permission denied, publish <code>firestore.rules</code> in Firebase Console → Firestore → Rules.</p>' +
        '<button class="btn mt-3" id="retry-profile">Sign out and retry</button></div></div>';
      document.getElementById('retry-profile').addEventListener('click', function () {
        PP.signOut().then(function () { location.replace('login.html'); });
      });
    }
  });

  function start(profile) {
    state.profile = profile;
    document.getElementById('role-avatar').textContent = PP.initials(profile.name);
    document.getElementById('role-who').innerHTML = esc(profile.name) + '<small>' + esc(PP.roleLabel(profile.role)) + (profile.departmentName ? ' · ' + esc(profile.departmentName) : '') + '</small>';
    document.getElementById('top-avatar').textContent = PP.initials(profile.name);

    var items = NAV[profile.role] || NAV.student;
    navEl.innerHTML = items.map(function (item) {
      return '<a href="#' + item[0] + '" data-route="' + item[0] + '">' + icon(item[2]) + ' ' + esc(item[1]) + '</a>';
    }).join('');

    navEl.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () { shell.classList.remove('nav-open'); });
    });

    state.globalUnsubs.push(PP.subscribeNotifications(profile.id, function (rows) {
      state.notifications = rows;
      notifyBadge();
      if (currentRoute().name === 'notifications') paintNotifications();
    }, function (error) {
      console.error('Notifications failed', error);
    }));

    window.addEventListener('hashchange', route);
    route();
  }

  document.getElementById('sign-out').addEventListener('click', function () {
    PP.confirm({ title: 'Sign out?', message: 'You will need to sign in again to see your complaints.', confirmLabel: 'Sign out' })
      .then(function (ok) {
        if (!ok) return;
        PP.signOut().then(function () { location.replace('index.html'); });
      });
  });

  document.getElementById('menu-btn').addEventListener('click', function () { shell.classList.add('nav-open'); });
  document.getElementById('nav-scrim').addEventListener('click', function () { shell.classList.remove('nav-open'); });
  document.getElementById('notif-link').addEventListener('click', function () { shell.classList.remove('nav-open'); });

  function route() {
    cleanupView();
    shell.classList.remove('nav-open');
    var routeState = currentRoute();
    markActive(routeState.name);

    var role = state.profile.role;
    var staffOnly = routeState.name === 'assigned';
    var studentOnly = routeState.name === 'submit' || routeState.name === 'track';
    var adminOnly = ['departments', 'staff', 'analytics'].indexOf(routeState.name) !== -1;

    if ((staffOnly && role !== 'staff') || (studentOnly && role !== 'student') || (adminOnly && role !== 'admin')) {
      location.hash = '#overview';
      return;
    }

    if (routeState.name === 'complaint' && routeState.id) return viewComplaint(routeState.id);
    if (routeState.name === 'overview') return viewOverview();
    if (routeState.name === 'submit') return viewSubmit();
    if (routeState.name === 'complaints') return state.profile.role === 'admin' ? viewAllComplaints() : viewMyComplaints();
    if (routeState.name === 'track') return viewTrack();
    if (routeState.name === 'notifications') return viewNotifications();
    if (routeState.name === 'profile') return viewProfile();
    if (routeState.name === 'departments') return viewDepartments();
    if (routeState.name === 'staff') return viewStaff();
    if (routeState.name === 'analytics') return viewAnalytics();
    if (routeState.name === 'assigned') return viewAssigned();
    location.hash = '#overview';
  }

  /* ------------------------------------------------------------ overview by role */

  function viewOverview() {
    if (state.profile.role === 'admin') return viewAdminOverview();
    if (state.profile.role === 'staff') return viewStaffOverview();
    return viewStudentOverview();
  }

  function viewStudentOverview() {
    document.getElementById('tb-title').textContent = 'Overview';
    viewEl.innerHTML = '<div class="page-loader"><span class="spinner"></span></div>';
    refreshView(function () {
      return PP.subscribeMyComplaints(state.profile.id, function (rows) {
        var open = rows.filter(function (row) { return row.status !== 'VERIFIED_RESOLVED'; }).length;
        var awaiting = rows.filter(function (row) { return row.status === 'AWAITING_CONFIRMATION'; }).length;
        var resolved = rows.filter(function (row) { return row.status === 'VERIFIED_RESOLVED'; }).length;
        var recent = rows.slice(0, 5);
        var first = state.profile.name.split(' ')[0];

        viewEl.innerHTML = head('Overview', 'Hello ' + first + '. Here is where your reports stand.',
          '<a class="btn" href="#submit">' + icon('plus') + ' Submit complaint</a>') +
          '<div class="stat-grid">' +
            stat('Total complaints', rows.length, 'file', 'accent') +
            stat('Open', open, 'activity', 'amber', 'not yet verified') +
            stat('Awaiting your confirmation', awaiting, 'shield', 'violet', awaiting ? 'action needed' : 'nothing waiting') +
            stat('Verified resolved', resolved, 'check-circle', 'green', 'closed by you') +
          '</div>' +
          (awaiting ? '<div class="alert alert-info mt-3">' + icon('shield') +
            '<span><strong>' + awaiting + ' complaint' + (awaiting > 1 ? 's need' : ' needs') + ' your verification.</strong> Compare the before and after photos, then confirm or reopen.</span></div>' : '') +
          '<div class="grid-2 mt-3">' +
            '<div class="panel"><div class="section-title"><h2>Recent complaints</h2><a class="small strong" href="#complaints" style="color:var(--sage-700)">View all</a></div>' +
              (recent.length ? '<div class="list">' + recent.map(complaintItem).join('') + '</div>' : emptyList('No complaints yet', 'Report a problem and it will appear here with live status.', '<a class="btn btn-sm" href="#submit">Submit your first complaint</a>')) +
            '</div>' +
            '<div class="panel"><div class="section-title"><h2>Your verification power</h2></div>' +
              '<div class="timeline">' +
                '<div class="tl-item"><span class="tl-dot">' + icon('camera') + '</span><div class="tl-body"><div class="tl-action">You report with photos</div><div class="tl-note">Original evidence is kept on the complaint.</div></div></div>' +
                '<div class="tl-item"><span class="tl-dot">' + icon('wrench') + '</span><div class="tl-body"><div class="tl-action">Staff submit proof</div><div class="tl-note">They describe the fix and upload after photos.</div></div></div>' +
                '<div class="tl-item"><span class="tl-dot">' + icon('shield') + '</span><div class="tl-body"><div class="tl-action">Only you can close it</div><div class="tl-note">Confirm fixed, or reopen with a reason.</div></div></div>' +
              '</div>' +
              '<a class="btn btn-outline btn-block mt-3" href="#track">Track active complaints</a>' +
            '</div>' +
          '</div>';
      }, function () {
        viewEl.innerHTML = head('Overview', 'Could not load complaints') + '<div class="alert alert-danger">' + icon('alert') + '<span>Check your connection and that the Firestore indexes are built. Details in SETUP.md.</span></div>';
      });
    });
  }

  function viewAdminOverview() {
    document.getElementById('tb-title').textContent = 'Overview';
    viewEl.innerHTML = '<div class="page-loader"><span class="spinner"></span></div>';
    refreshView(function () {
      return PP.subscribeAllComplaints(function (rows) {
        var count = function (status) { return rows.filter(function (row) { return row.status === status; }).length; };
        var attention = rows.filter(function (row) {
          return row.status === 'SUBMITTED' || row.status === 'REOPENED' || row.status === 'AWAITING_CONFIRMATION';
        }).slice(0, 6);
        var statuses = [
          { label: 'Submitted', value: count('SUBMITTED'), color: '#8a7a52' },
          { label: 'Assigned', value: count('ASSIGNED'), color: '#46598a' },
          { label: 'In progress', value: count('IN_PROGRESS'), color: '#d39a3a' },
          { label: 'Awaiting', value: count('AWAITING_CONFIRMATION'), color: '#9a7aa8' },
          { label: 'Verified', value: count('VERIFIED_RESOLVED'), color: '#2f7d5b' },
          { label: 'Reopened', value: count('REOPENED'), color: '#b3453c' },
        ];

        viewEl.innerHTML = head('Overview', 'Live complaint counts across the campus.',
          '<a class="btn btn-outline" href="#analytics">' + icon('chart') + ' Analytics</a>') +
          '<div class="stat-grid six">' +
            stat('Total', rows.length, 'file', 'accent') +
            stat('Pending', count('SUBMITTED'), 'clock', 'amber') +
            stat('In progress', count('IN_PROGRESS'), 'activity', '') +
            stat('Awaiting verification', count('AWAITING_CONFIRMATION'), 'shield', 'violet') +
            stat('Verified resolved', count('VERIFIED_RESOLVED'), 'check-circle', 'green') +
            stat('Reopened', count('REOPENED'), 'refresh', 'red') +
          '</div>' +
          '<div class="grid-2 mt-3">' +
            '<div class="panel"><div class="section-title"><h2>Needs attention</h2><a class="small strong" href="#complaints" style="color:var(--sage-700)">All complaints</a></div>' +
              (attention.length ? '<div class="list">' + attention.map(complaintItem).join('') + '</div>' : emptyList('Nothing waiting', 'New complaints and reopenings will surface here.')) +
            '</div>' +
            '<div class="panel"><div class="section-title"><h2>Status breakdown</h2></div>' + PP.charts.donut(statuses, 'complaints') + '</div>' +
          '</div>' +
          '<div class="panel mt-3"><div class="section-title"><h2>Recent complaints</h2></div>' +
            (rows.length ? '<div class="list">' + rows.slice(0, 6).map(complaintItem).join('') + '</div>' : emptyList('No complaints yet', 'Students will appear here as soon as they report an issue.')) +
          '</div>';
      }, function (error) {
        viewEl.innerHTML = head('Overview', 'Could not load complaints') + errorCard(error);
      });
    });
  }

  function viewStaffOverview() {
    document.getElementById('tb-title').textContent = 'Overview';
    viewEl.innerHTML = '<div class="page-loader"><span class="spinner"></span></div>';
    refreshView(function () {
      return PP.subscribeAssignedComplaints(state.profile.id, function (rows) {
        var active = rows.filter(function (row) { return ['ASSIGNED', 'REOPENED', 'IN_PROGRESS'].indexOf(row.status) !== -1; });
        var awaiting = rows.filter(function (row) { return row.status === 'AWAITING_CONFIRMATION'; }).length;
        var resolved = rows.filter(function (row) { return row.status === 'VERIFIED_RESOLVED'; }).length;

        viewEl.innerHTML = head('Overview', 'Work assigned to ' + state.profile.name + '.',
          '<a class="btn" href="#assigned">' + icon('wrench') + ' Open assigned work</a>') +
          '<div class="stat-grid">' +
            stat('Assigned total', rows.length, 'file', 'accent') +
            stat('Active now', active.length, 'activity', 'amber', 'assigned or in progress') +
            stat('Awaiting student', awaiting, 'shield', 'violet', 'you cannot close these') +
            stat('Verified by students', resolved, 'check-circle', 'green') +
          '</div>' +
          '<div class="grid-2 mt-3">' +
            '<div class="panel"><div class="section-title"><h2>Active work</h2><a class="small strong" href="#assigned" style="color:var(--sage-700)">See all</a></div>' +
              (active.length ? '<div class="list">' + active.slice(0, 6).map(complaintItem).join('') + '</div>' : emptyList('No active work', 'New assignments will appear here in real time.')) +
            '</div>' +
            '<div class="panel"><div class="section-title"><h2>Your department</h2></div>' +
              '<div class="kv"><dt>Department</dt><dd>' + esc(state.profile.departmentName || 'Not set') + '</dd>' +
              '<dt>Role</dt><dd>Staff member</dd>' +
              '<dt>Closure</dt><dd>Students confirm fixes</dd></div>' +
              '<div class="alert alert-warn mt-3">' + icon('alert') + '<span>You can submit resolution evidence, but only the reporting student can mark a complaint verified.</span></div>' +
            '</div>' +
          '</div>';
      }, function (error) {
        viewEl.innerHTML = head('Overview', 'Could not load your work') + errorCard(error);
      });
    });
  }

  function errorCard(error) {
    return '<div class="alert alert-danger">' + icon('alert') + '<span>' + esc(PP.friendlyError(error)) +
      ' If this mentions an index, open the link in the browser console and wait for it to build.</span></div>';
  }

  /* ------------------------------------------------------------ student: submit */

  function viewSubmit() {
    document.getElementById('tb-title').textContent = 'Submit a complaint';
    viewEl.innerHTML = head('Submit a complaint', 'Photos and a clear location help staff fix it faster.') +
      '<form id="submit-form" novalidate>' +
        '<div class="grid-2">' +
          '<div class="panel">' +
            PP.field({ id: 'title', label: 'Complaint title', placeholder: 'e.g. Flickering lights in the library', required: true }) +
            PP.field({ id: 'description', label: 'What is wrong?', type: 'textarea', placeholder: 'Describe the problem, when it started and anything staff should know.', required: true }) +
            '<div class="field-row">' +
              PP.field({ id: 'category', label: 'Category', type: 'select', options: PP.CATEGORIES, placeholder: 'Select a category', required: true }) +
              PP.field({ id: 'location', label: 'Location', type: 'select', options: PP.LOCATIONS, placeholder: 'Select a location', required: true }) +
            '</div>' +
            PP.field({ id: 'locationDetail', label: 'Exact spot (optional)', placeholder: 'e.g. 2nd floor, near the reading room' }) +
            '<p class="alert alert-danger" data-form-error hidden></p>' +
            '<div class="row-between mt-3">' +
              '<span class="hint">You can track this ticket immediately after submitting.</span>' +
              '<button class="btn" type="submit" id="submit-btn">' + icon('send') + ' Submit complaint</button>' +
            '</div>' +
          '</div>' +
          '<div class="panel">' +
            '<div class="section-title"><h2>Photo evidence</h2><span class="badge">1–3 photos</span></div>' +
            '<label class="uploader" for="photos">' +
              icon('upload') +
              '<div class="u-title">Click to add photos</div>' +
              '<div class="u-hint">JPG, PNG or WebP · resized automatically</div>' +
              '<input type="file" id="photos" accept="image/*" multiple>' +
            '</label>' +
            '<div class="preview-strip" id="preview-strip"></div>' +
            '<p class="hint mt-2">Original photos are permanently attached to this complaint. Staff will see them beside their own resolution photos.</p>' +
            '<div class="alert alert-info mt-3">' + icon('shield') + '<span>Your complaint cannot be closed by staff. You verify the fix.</span></div>' +
          '</div>' +
        '</div>' +
      '</form>';

    var files = [];
    var urls = [];
    var input = document.getElementById('photos');
    var strip = document.getElementById('preview-strip');

    function paintPreviews() {
      strip.innerHTML = files.map(function (file, index) {
        return '<div class="pv"><img src="' + urls[index] + '" alt=""><button type="button" data-remove="' + index + '" aria-label="Remove photo">' + icon('close') + '</button></div>';
      }).join('');
      strip.querySelectorAll('[data-remove]').forEach(function (button) {
        button.addEventListener('click', function () {
          var index = Number(button.dataset.remove);
          URL.revokeObjectURL(urls[index]);
          files.splice(index, 1);
          urls.splice(index, 1);
          paintPreviews();
        });
      });
    }

    input.addEventListener('change', function () {
      Array.prototype.slice.call(input.files).forEach(function (file) {
        if (files.length >= 3) return PP.toast('You can attach up to 3 photos.', 'error');
        if (!/^image\//.test(file.type)) return PP.toast(file.name + ' is not an image.', 'error');
        files.push(file);
        urls.push(URL.createObjectURL(file));
      });
      input.value = '';
      paintPreviews();
    });

    document.getElementById('submit-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      var form = event.currentTarget;
      var button = document.getElementById('submit-btn');
      var values = {
        title: document.getElementById('title').value.trim(),
        description: document.getElementById('description').value.trim(),
        category: document.getElementById('category').value,
        location: document.getElementById('location').value,
        locationDetail: document.getElementById('locationDetail').value.trim(),
      };

      if (values.title.length < 8) return PP.formError(form, 'Give the complaint a title of at least 8 characters.');
      if (values.description.length < 20) return PP.formError(form, 'Describe the problem in at least 20 characters.');
      if (!values.category) return PP.formError(form, 'Choose a category.');
      if (!values.location) return PP.formError(form, 'Choose a location.');
      if (!files.length) return PP.formError(form, 'Add at least one photo of the problem.');

      PP.formError(form, '');
      setBusy(button, true, 'Preparing photos…');
      try {
        var id = await PP.createComplaint(state.profile, values, files);
        PP.toast('Complaint submitted. Staff will be assigned shortly.');
        location.hash = '#complaint/' + id;
      } catch (error) {
        PP.formError(form, PP.friendlyError(error));
        setBusy(button, false);
      }
    });
  }

  /* ------------------------------------------------------------ student: my complaints + track */

  function viewMyComplaints() {
    document.getElementById('tb-title').textContent = 'My complaints';
    viewEl.innerHTML = head('My complaints', 'Every complaint you have reported, updated live.') +
      '<div class="toolbar"><div class="search">' + icon('search') +
      '<input class="input" id="complaint-search" placeholder="Search your complaints" aria-label="Search complaints"></div>' +
      '<select class="select" id="complaint-status" aria-label="Filter by status"><option value="">All statuses</option>' +
      PP.STATUS_ORDER.map(function (status) { return '<option value="' + status + '">' + esc(PP.statusLabel(status)) + '</option>'; }).join('') +
      '</select></div><div id="complaint-results"><div class="loading-block skeleton"></div><div class="loading-block skeleton"></div></div>';

    var rows = [];
    var searchEl = document.getElementById('complaint-search');
    var statusEl = document.getElementById('complaint-status');
    var results = document.getElementById('complaint-results');

    function paint() {
      var term = searchEl.value.trim().toLowerCase();
      var status = statusEl.value;
      var filtered = rows.filter(function (row) {
        var haystack = [row.title, row.ticketId, row.location, row.category, row.description].join(' ').toLowerCase();
        return (!term || haystack.indexOf(term) !== -1) && (!status || row.status === status);
      });
      results.innerHTML = filtered.length
        ? '<div class="list">' + filtered.map(complaintItem).join('') + '</div>'
        : emptyList('No matching complaints', term || status ? 'Try a different search or filter.' : 'Submit a complaint to start tracking it.', '<a class="btn btn-sm" href="#submit">Submit a complaint</a>');
    }

    searchEl.addEventListener('input', paint);
    statusEl.addEventListener('change', paint);

    refreshView(function () {
      return PP.subscribeMyComplaints(state.profile.id, function (next) { rows = next; paint(); }, function (error) {
        results.innerHTML = errorCard(error);
      });
    });
  }

  function viewTrack() {
    document.getElementById('tb-title').textContent = 'Track complaints';
    viewEl.innerHTML = head('Track complaints', 'Follow each stage from submission to your verification.') +
      '<div id="track-results"><div class="loading-block skeleton"></div><div class="loading-block skeleton"></div></div>';

    var results = document.getElementById('track-results');

    refreshView(function () {
      return PP.subscribeMyComplaints(state.profile.id, function (rows) {
        if (!rows.length) {
          results.innerHTML = emptyList('Nothing to track yet', 'Once you report a problem, its progress appears here.', '<a class="btn btn-sm" href="#submit">Submit a complaint</a>');
          return;
        }
        results.innerHTML = rows.map(function (complaint) {
          var note = complaint.status === 'AWAITING_CONFIRMATION'
            ? 'Staff submitted evidence. Compare the photos and confirm or reopen.'
            : complaint.status === 'REOPENED'
              ? 'You reopened this. Staff will resume work.'
              : complaint.status === 'VERIFIED_RESOLVED'
                ? 'You verified the fix. This complaint is closed.'
                : complaint.status === 'ASSIGNED'
                  ? 'Assigned to ' + (complaint.assignedStaffName || 'staff') + '. Waiting to start.'
                  : complaint.status === 'IN_PROGRESS'
                    ? 'Work is underway. Progress updates appear on the timeline.'
                    : 'Waiting for an administrator to assign a department.';
          return '<div class="card card-pad mb-3" style="cursor:pointer" data-href="#complaint/' + esc(complaint.id) + '">' +
            '<div class="row-between mb-3"><div><div class="ticket">' + esc(complaint.ticketId) + ' · ' + esc(complaint.category) + '</div>' +
            '<h3 style="font-size:15px;margin-top:4px">' + esc(complaint.title) + '</h3></div>' + badge(complaint.status) + '</div>' +
            stepper(complaint.status) +
            '<div class="row-between mt-3"><span class="small muted">' + esc(note) + '</span>' +
            '<a class="btn btn-sm btn-outline" href="#complaint/' + esc(complaint.id) + '">Open</a></div>' +
            '</div>';
        }).join('');
        results.querySelectorAll('[data-href]').forEach(function (card) {
          card.addEventListener('click', function (event) {
            if (event.target.closest('a')) return;
            location.hash = card.dataset.href;
          });
        });
      }, function (error) {
        results.innerHTML = errorCard(error);
      });
    });
  }

  /* ------------------------------------------------------------ notifications (all roles) */

  function viewNotifications() {
    document.getElementById('tb-title').textContent = 'Notifications';
    paintNotifications();
  }

  function paintNotifications() {
    var rows = state.notifications;
    var unread = rows.filter(function (row) { return !row.read; }).length;
    viewEl.innerHTML = head('Notifications', unread ? unread + ' unread update' + (unread > 1 ? 's' : '') : 'You are all caught up.',
      rows.length ? '<button class="btn btn-outline btn-sm" id="mark-all">' + icon('check') + ' Mark all read</button>' : '') +
      (rows.length ? '<div class="list" id="notif-list">' + rows.map(function (row) {
        return '<div class="notif ' + (row.read ? 'read' : 'unread') + '" data-id="' + esc(row.id) + '" data-complaint="' + esc(row.complaintId || '') + '">' +
          '<span class="n-dot"></span><div class="grow"><h4>' + esc(row.title) + '</h4><p>' + esc(row.message) + '</p></div>' +
          '<time>' + esc(PP.timeAgo(row.createdAt)) + '</time></div>';
      }).join('') + '</div>'
        : emptyList('No notifications yet', 'Assignments, progress updates and verification requests appear here.'));

    var markAll = document.getElementById('mark-all');
    if (markAll) {
      markAll.addEventListener('click', function () {
        setBusy(markAll, true, 'Marking…');
        PP.markAllNotificationsRead(rows).catch(function (error) { PP.toast(PP.friendlyError(error), 'error'); });
      });
    }

    viewEl.querySelectorAll('.notif').forEach(function (item) {
      item.addEventListener('click', function () {
        if (!item.classList.contains('read')) {
          PP.markNotificationRead(item.dataset.id).catch(function () {});
        }
        if (item.dataset.complaint) location.hash = '#complaint/' + item.dataset.complaint;
      });
    });
  }

  /* ------------------------------------------------------------ profile */

  function viewProfile() {
    var profile = state.profile;
    document.getElementById('tb-title').textContent = 'Your profile';
    viewEl.innerHTML = head('Your profile', 'Account details used on complaints and notifications.') +
      '<div class="grid-2">' +
        '<div class="panel">' +
          '<div class="row mb-3"><span class="avatar-lg">' + esc(PP.initials(profile.name)) + '</span>' +
            '<div><h2 style="font-size:17px">' + esc(profile.name) + '</h2>' +
            '<div class="row" style="gap:6px;margin-top:4px"><span class="badge badge-soft">' + esc(PP.roleLabel(profile.role)) + '</span>' +
            (profile.departmentName ? '<span class="badge">' + esc(profile.departmentName) + '</span>' : '') + '</div></div></div>' +
          '<form id="profile-form">' +
            PP.field({ id: 'profile-name', label: 'Full name', value: profile.name, required: true }) +
            (profile.role === 'student'
              ? '<div class="field-row">' +
                PP.field({ id: 'profile-student-id', label: 'Student ID', value: profile.studentId || '', placeholder: '1BM22CS001' }) +
                PP.field({ id: 'profile-phone', label: 'Phone', value: profile.phone || '', placeholder: '+91 98765 43210' }) +
                '</div>'
              : PP.field({ id: 'profile-phone', label: 'Phone', value: profile.phone || '', placeholder: '+91 98765 43210' })) +
            PP.field({ id: 'profile-email', label: 'Email', value: profile.email, type: 'email' }) +
            '<p class="alert alert-danger" data-form-error hidden></p>' +
            '<div class="row-between mt-2"><span class="hint">Email and role changes require an administrator.</span>' +
            '<button class="btn" type="submit" id="profile-save">Save changes</button></div>' +
          '</form>' +
          '<div class="divider"></div>' +
          '<button class="btn btn-ghost" id="profile-signout">' + icon('logout') + ' Sign out</button>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="section-title"><h2>Account</h2></div>' +
          '<div class="kv">' +
            '<dt>Role</dt><dd>' + esc(PP.roleLabel(profile.role)) + '</dd>' +
            '<dt>Email</dt><dd>' + esc(profile.email) + '</dd>' +
            '<dt>Member since</dt><dd>' + esc(PP.fmtDate(profile.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })) + '</dd>' +
          '</div>' +
          '<div class="alert alert-info mt-3">' + icon('lock') + '<span>Roles are controlled by administrators. Nobody can promote themselves to staff or admin.</span></div>' +
        '</div>' +
      '</div>';

    document.getElementById('profile-email').readOnly = true;
    document.getElementById('profile-email').style.background = 'var(--cream-100)';

    document.getElementById('profile-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      var form = event.currentTarget;
      var name = document.getElementById('profile-name').value.trim();
      if (name.length < 2) return PP.formError(form, 'Enter your full name.');
      var button = document.getElementById('profile-save');
      setBusy(button, true, 'Saving…');
      try {
        await PP.updateProfile(profile.id, {
          name: name,
          studentId: document.getElementById('profile-student-id') ? document.getElementById('profile-student-id').value.trim() : '',
          phone: document.getElementById('profile-phone').value.trim(),
        });
        state.profile.name = name;
        document.getElementById('role-who').innerHTML = esc(name) + '<small>' + esc(PP.roleLabel(profile.role)) + (profile.departmentName ? ' · ' + esc(profile.departmentName) : '') + '</small>';
        document.getElementById('role-avatar').textContent = PP.initials(name);
        document.getElementById('top-avatar').textContent = PP.initials(name);
        PP.toast('Profile updated.');
        setBusy(button, false);
      } catch (error) {
        PP.formError(form, PP.friendlyError(error));
        setBusy(button, false);
      }
    });

    document.getElementById('profile-signout').addEventListener('click', function () {
      PP.signOut().then(function () { location.replace('index.html'); });
    });
  }

  /* ------------------------------------------------------------ admin: all complaints */

  function viewAllComplaints() {
    document.getElementById('tb-title').textContent = 'All complaints';
    viewEl.innerHTML = head('All complaints', 'Every complaint on campus, live.') +
      '<div class="toolbar">' +
        '<div class="search">' + icon('search') + '<input class="input" id="a-search" placeholder="Search complaints" aria-label="Search"></div>' +
        '<select class="select" id="a-status" aria-label="Status"><option value="">All statuses</option>' +
        PP.STATUS_ORDER.map(function (status) { return '<option value="' + status + '">' + esc(PP.statusLabel(status)) + '</option>'; }).join('') + '</select>' +
        '<select class="select" id="a-dept" aria-label="Department"><option value="">All departments</option></select>' +
      '</div>' +
      '<div id="a-table"><div class="loading-block skeleton"></div></div>';

    var rows = [];
    var searchEl = document.getElementById('a-search');
    var statusEl = document.getElementById('a-status');
    var deptEl = document.getElementById('a-dept');
    var holder = document.getElementById('a-table');

    PP.db.collection('departments').orderBy('name').get().then(function (snap) {
      snap.docs.forEach(function (doc) {
        var option = document.createElement('option');
        option.value = doc.id;
        option.textContent = doc.data().name;
        deptEl.appendChild(option);
      });
    }).catch(function () {});

    function paint() {
      var term = searchEl.value.trim().toLowerCase();
      var status = statusEl.value;
      var dept = deptEl.value;
      var filtered = rows.filter(function (row) {
        var haystack = [row.title, row.ticketId, row.studentName, row.studentEmail, row.location, row.category, row.assignedStaffName].join(' ').toLowerCase();
        return (!term || haystack.indexOf(term) !== -1) && (!status || row.status === status) && (!dept || row.departmentId === dept);
      });

      if (!filtered.length) {
        holder.innerHTML = emptyList('No matching complaints', term || status || dept ? 'Try different filters.' : 'No complaints have been submitted yet.');
        return;
      }

      var table = '<div class="table-wrap"><table class="data"><thead><tr><th>Complaint</th><th>Student</th><th>Department</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>' +
        filtered.map(function (row) {
          return '<tr data-href="#complaint/' + esc(row.id) + '">' +
            '<td><div class="t-title">' + esc(row.title) + '</div><div class="cell-sub">' + esc(row.ticketId) + ' · ' + esc(row.category) + '</div></td>' +
            '<td>' + esc(row.studentName) + '<div class="cell-sub">' + esc(row.studentEmail) + '</div></td>' +
            '<td>' + esc(row.departmentName || '—') + '<div class="cell-sub">' + esc(row.assignedStaffName || 'Unassigned') + '</div></td>' +
            '<td>' + badge(row.status) + '</td>' +
            '<td>' + esc(PP.timeAgo(row.updatedAt || row.createdAt)) + '</td>' +
            '<td>' + icon('chevron-right') + '</td></tr>';
        }).join('') + '</tbody></table></div>';

      var cards = '<div class="cards-mobile">' + filtered.map(complaintItem).join('') + '</div>';
      holder.innerHTML = table + cards;
      holder.querySelectorAll('[data-href]').forEach(function (row) {
        row.addEventListener('click', function () { location.hash = row.dataset.href; });
      });
    }

    searchEl.addEventListener('input', paint);
    statusEl.addEventListener('change', paint);
    deptEl.addEventListener('change', paint);

    refreshView(function () {
      return PP.subscribeAllComplaints(function (next) { rows = next; paint(); }, function (error) {
        holder.innerHTML = errorCard(error);
      });
    });
  }

  /* ------------------------------------------------------------ admin: departments */

  function viewDepartments() {
    document.getElementById('tb-title').textContent = 'Departments';
    viewEl.innerHTML = head('Departments', 'The teams complaints can be routed to.',
      '<button class="btn btn-outline" id="seed-departments">' + icon('sparkle') + ' Add recommended</button>' +
      '<button class="btn" id="add-department">' + icon('plus') + ' Add department</button>') +
      '<div id="department-list"><div class="loading-block skeleton"></div></div>';

    var holder = document.getElementById('department-list');
    var departments = [];
    var staffRows = [];

    function paint() {
      holder.innerHTML = departments.length
        ? '<div class="grid-2e">' + departments.map(function (department) {
          var staffCount = staffRows.filter(function (person) { return person.departmentId === department.id; }).length;
          return '<div class="card dept-card">' +
            '<span class="d-icon">' + icon('building') + '</span>' +
            '<div class="grow"><h3>' + esc(department.name) + '</h3>' +
            '<p>' + esc(department.description || 'No description yet.') + (department.email ? ' · ' + esc(department.email) : '') + '</p>' +
            '<div class="row mt-2" style="gap:6px"><span class="badge">' + staffCount + ' staff</span>' +
            '<button class="btn btn-ghost btn-sm" data-edit="' + esc(department.id) + '">' + icon('edit') + ' Edit</button>' +
            '<button class="btn btn-ghost btn-sm" data-delete="' + esc(department.id) + '" style="color:var(--red-600)">' + icon('trash') + ' Delete</button></div></div></div>';
        }).join('') + '</div>'
        : emptyList('No departments yet', 'Create the teams that handle complaints, then invite staff into them.', '<button class="btn btn-sm" id="empty-add-department">Add department</button>');

      holder.querySelectorAll('[data-edit]').forEach(function (button) {
        button.addEventListener('click', function () {
          var department = departments.find(function (row) { return row.id === button.dataset.edit; });
          openDepartmentModal(department);
        });
      });
      holder.querySelectorAll('[data-delete]').forEach(function (button) {
        button.addEventListener('click', function () {
          var department = departments.find(function (row) { return row.id === button.dataset.delete; });
          PP.confirm({
            title: 'Delete ' + department.name + '?',
            message: 'Existing complaints and staff keep the department name they were assigned. You cannot delete a department that is still needed for routing.',
            confirmLabel: 'Delete department',
            danger: true,
          }).then(function (ok) {
            if (!ok) return;
            PP.deleteDepartment(department.id).then(function () { PP.toast('Department deleted.'); }).catch(function (error) { PP.toast(PP.friendlyError(error), 'error'); });
          });
        });
      });
      var emptyAdd = document.getElementById('empty-add-department');
      if (emptyAdd) emptyAdd.addEventListener('click', function () { openDepartmentModal(null); });
    }

    function openDepartmentModal(department) {
      var dialog = PP.openModal({
        title: department ? 'Edit department' : 'New department',
        subtitle: 'Complaints can be routed to this team.',
        body: '<form id="department-form">' +
          PP.field({ id: 'dept-name', label: 'Department name', value: department ? department.name : '', placeholder: 'e.g. Electrical', required: true }) +
          PP.field({ id: 'dept-email', label: 'Contact email (optional)', value: department ? department.email : '', type: 'email', placeholder: 'electrical@bmsit.in' }) +
          PP.field({ id: 'dept-description', label: 'What they handle (optional)', type: 'textarea', value: department ? department.description : '', placeholder: 'Lights, fans, wiring and power issues.' }) +
          '<p class="alert alert-danger" data-form-error hidden></p>' +
          '</form>',
        footer: '<button type="button" class="btn btn-outline" data-close>Cancel</button>' +
          '<button type="submit" form="department-form" class="btn" id="dept-save">' + (department ? 'Save changes' : 'Create department') + '</button>',
      });

      dialog.querySelector('#department-form').addEventListener('submit', async function (event) {
        event.preventDefault();
        var name = document.getElementById('dept-name').value.trim();
        if (name.length < 2) return PP.formError(event.currentTarget, 'Enter a department name.');
        var values = {
          name: name,
          email: document.getElementById('dept-email').value.trim(),
          description: document.getElementById('dept-description').value.trim(),
        };
        var button = document.getElementById('dept-save');
        setBusy(button, true, 'Saving…');
        try {
          if (department) await PP.updateDepartment(department.id, values, state.profile);
          else await PP.addDepartment(values, state.profile);
          dialog.close();
          PP.toast(department ? 'Department updated.' : 'Department created.');
        } catch (error) {
          PP.formError(event.currentTarget, PP.friendlyError(error));
          setBusy(button, false);
        }
      });
    }

    document.getElementById('add-department').addEventListener('click', function () { openDepartmentModal(null); });
    document.getElementById('seed-departments').addEventListener('click', async function () {
      var names = departments.map(function (row) { return row.name; });
      var missing = PP.RECOMMENDED_DEPARTMENTS.filter(function (name) { return names.indexOf(name) === -1; });
      if (!missing.length) return PP.toast('All recommended departments already exist.');
      try {
        await PP.seedDepartments(names, state.profile);
        PP.toast(missing.length + ' recommended department' + (missing.length > 1 ? 's' : '') + ' added.');
      } catch (error) {
        PP.toast(PP.friendlyError(error), 'error');
      }
    });

    refreshView(function () {
      var unsubDepartments = PP.subscribeDepartments(function (rows) { departments = rows; paint(); }, function (error) {
        holder.innerHTML = errorCard(error);
      });
      var unsubStaff = PP.subscribeStaff(function (rows) { staffRows = rows; paint(); }, function () {});
      return function () { unsubDepartments(); unsubStaff(); };
    });
  }

  /* ------------------------------------------------------------ admin: staff + access */

  function viewStaff() {
    document.getElementById('tb-title').textContent = 'Staff & access';
    viewEl.innerHTML = head('Staff & access', 'Invite staff and control privileged roles.',
      '<button class="btn" id="invite-staff">' + icon('plus') + ' Invite staff</button>') +
      '<div class="grid-2">' +
        '<div class="panel"><div class="section-title"><h2>Active staff</h2></div><div id="staff-list"><div class="loading-block skeleton"></div></div></div>' +
        '<div class="panel"><div class="section-title"><h2>Pending invites</h2></div><div id="invite-list"><div class="loading-block skeleton"></div></div></div>' +
      '</div>';

    var staff = [];
    var invites = [];
    var staffHolder = document.getElementById('staff-list');
    var inviteHolder = document.getElementById('invite-list');

    function paintStaff() {
      if (!staff.length) {
        staffHolder.innerHTML = emptyList('No staff yet', 'Invite a staff member, then ask them to register with the same email.');
        return;
      }
      staffHolder.innerHTML = '<div class="list">' + staff.map(function (person) {
        return '<div class="list-item"><span class="list-thumb" style="font-family:var(--font-display);font-weight:700;color:var(--sage-700);background:var(--sage-50)">' + esc(PP.initials(person.name)) + '</span>' +
          '<div class="li-main"><div class="li-title">' + esc(person.name) + '</div>' +
          '<div class="li-meta"><span>' + esc(person.email) + '</span><span class="sep"></span><span>' + esc(person.departmentName || 'No department') + '</span></div></div>' +
          '<button class="btn btn-ghost btn-sm" data-admin="' + esc(person.id) + '">Make admin</button>' +
          '<button class="btn btn-ghost btn-sm" data-revoke="' + esc(person.id) + '" style="color:var(--red-600)" title="Revoke staff access">' + icon('trash') + '</button></div>';
      }).join('') + '</div>';

      staffHolder.querySelectorAll('[data-admin]').forEach(function (button) {
        button.addEventListener('click', function () {
          var person = staff.find(function (row) { return row.id === button.dataset.admin; });
          PP.confirm({
            title: 'Make ' + person.name + ' an administrator?',
            message: 'Administrators can assign staff, manage departments and view every complaint. They still cannot mark a complaint verified.',
            confirmLabel: 'Grant admin access',
          }).then(function (ok) {
            if (!ok) return;
            PP.setUserRole(person.id, 'admin').then(function () { PP.toast(person.name + ' is now an administrator.'); })
              .catch(function (error) { PP.toast(PP.friendlyError(error), 'error'); });
          });
        });
      });
      staffHolder.querySelectorAll('[data-revoke]').forEach(function (button) {
        button.addEventListener('click', function () {
          var person = staff.find(function (row) { return row.id === button.dataset.revoke; });
          PP.confirm({
            title: 'Revoke staff access for ' + person.name + '?',
            message: 'Their account becomes a student account. Assigned complaints keep their name but should be reassigned.',
            confirmLabel: 'Revoke access',
            danger: true,
          }).then(function (ok) {
            if (!ok) return;
            PP.setUserRole(person.id, 'student').then(function () { PP.toast('Staff access revoked.'); })
              .catch(function (error) { PP.toast(PP.friendlyError(error), 'error'); });
          });
        });
      });
    }

    function paintInvites() {
      if (!invites.length) {
        inviteHolder.innerHTML = emptyList('No pending invites', 'Invited staff appear here until they register with the invited email.');
        return;
      }
      inviteHolder.innerHTML = '<div class="list">' + invites.map(function (invite) {
        return '<div class="invite-row"><div class="grow"><div class="strong">' + esc(invite.name || invite.email) + '</div>' +
          '<div class="code">' + esc(invite.email) + ' · ' + esc(invite.departmentName || 'No department') + '</div></div>' +
          '<button class="btn btn-ghost btn-sm" data-cancel="' + esc(invite.id) + '">' + icon('close') + ' Cancel</button></div>';
      }).join('') + '</div>';

      inviteHolder.querySelectorAll('[data-cancel]').forEach(function (button) {
        button.addEventListener('click', function () {
          PP.deleteInvite(button.dataset.cancel).then(function () { PP.toast('Invite cancelled.'); })
            .catch(function (error) { PP.toast(PP.friendlyError(error), 'error'); });
        });
      });
    }

    function openInviteModal() {
      PP.db.collection('departments').orderBy('name').get().then(function (snap) {
        var departments = snap.docs.map(function (doc) { return Object.assign({ id: doc.id }, doc.data()); });
        if (!departments.length) {
          PP.toast('Create a department first.', 'error');
          return;
        }
        var dialog = PP.openModal({
          title: 'Invite a staff member',
          subtitle: 'They register with this exact email to receive the staff role.',
          body: '<form id="invite-form">' +
            PP.field({ id: 'invite-name', label: 'Full name', placeholder: 'Ramesh Kumar', required: true }) +
            PP.field({ id: 'invite-email', label: 'College email', type: 'email', placeholder: 'ramesh@bmsit.in', required: true }) +
            PP.field({ id: 'invite-dept', label: 'Department', type: 'select', options: departments.map(function (dept) { return { value: dept.id, label: dept.name }; }), placeholder: 'Select a department', required: true }) +
            '<p class="alert alert-info">' + icon('info') + '<span>The invite is claimed automatically the first time they sign in or register with this email.</span></p>' +
            '<p class="alert alert-danger" data-form-error hidden></p>' +
            '</form>',
          footer: '<button type="button" class="btn btn-outline" data-close>Cancel</button>' +
            '<button type="submit" form="invite-form" class="btn" id="invite-save">Send invite</button>',
        });

        dialog.querySelector('#invite-form').addEventListener('submit', async function (event) {
          event.preventDefault();
          var name = document.getElementById('invite-name').value.trim();
          var email = document.getElementById('invite-email').value.trim().toLowerCase();
          var deptId = document.getElementById('invite-dept').value;
          if (name.length < 2) return PP.formError(event.currentTarget, 'Enter their full name.');
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return PP.formError(event.currentTarget, 'Enter a valid email address.');
          if (!deptId) return PP.formError(event.currentTarget, 'Choose a department.');
          var department = departments.find(function (row) { return row.id === deptId; });
          var button = document.getElementById('invite-save');
          setBusy(button, true, 'Saving…');
          try {
            await PP.inviteStaff({ email: email, name: name, departmentId: deptId, departmentName: department.name }, state.profile);
            dialog.close();
            PP.toast('Invite created for ' + email + '.');
          } catch (error) {
            PP.formError(event.currentTarget, PP.friendlyError(error));
            setBusy(button, false);
          }
        });
      });
    }

    document.getElementById('invite-staff').addEventListener('click', openInviteModal);

    refreshView(function () {
      var unsubStaff = PP.subscribeStaff(function (rows) {
        staff = rows;
        paintStaff();
      }, function (error) { staffHolder.innerHTML = errorCard(error); });
      var unsubInvites = PP.subscribeInvites(function (rows) { invites = rows; paintInvites(); }, function (error) { inviteHolder.innerHTML = errorCard(error); });
      return function () { unsubStaff(); unsubInvites(); };
    });
  }

  /* ------------------------------------------------------------ admin: analytics */

  function viewAnalytics() {
    document.getElementById('tb-title').textContent = 'Analytics & reports';
    viewEl.innerHTML = head('Analytics & reports', 'Computed from live complaints — no seeded numbers.',
      '<button class="btn btn-outline" id="export-csv">' + icon('download') + ' Export CSV</button>') +
      '<div id="analytics-body"><div class="loading-block skeleton"></div></div>';

    var holder = document.getElementById('analytics-body');
    var rows = [];

    function paint() {
      var total = rows.length;
      var verified = rows.filter(function (row) { return row.status === 'VERIFIED_RESOLVED'; });
      var reopened = rows.filter(function (row) { return (row.reopenedCount || 0) > 0; });
      var durations = verified.map(function (row) {
        var start = PP.toDate(row.createdAt);
        var end = PP.toDate(row.verifiedAt);
        return start && end ? (end - start) / 3600000 : null;
      }).filter(function (hours) { return hours !== null; });
      var avgHours = durations.length ? durations.reduce(function (sum, value) { return sum + value; }, 0) / durations.length : null;

      var countStatus = function (status) { return rows.filter(function (row) { return row.status === status; }).length; };
      var statusEntries = [
        { label: 'Submitted', value: countStatus('SUBMITTED'), color: '#8a7a52' },
        { label: 'Assigned', value: countStatus('ASSIGNED'), color: '#46598a' },
        { label: 'In progress', value: countStatus('IN_PROGRESS'), color: '#d39a3a' },
        { label: 'Awaiting', value: countStatus('AWAITING_CONFIRMATION'), color: '#9a7aa8' },
        { label: 'Verified', value: countStatus('VERIFIED_RESOLVED'), color: '#2f7d5b' },
        { label: 'Reopened', value: countStatus('REOPENED'), color: '#b3453c' },
      ];

      function group(key) {
        var counts = {};
        rows.forEach(function (row) {
          var label = row[key] || 'Unassigned';
          counts[label] = (counts[label] || 0) + 1;
        });
        return Object.keys(counts).map(function (label) { return { label: label, value: counts[label] }; })
          .sort(function (a, b) { return b.value - a.value; }).slice(0, 7);
      }

      var days = [];
      for (var offset = 13; offset >= 0; offset -= 1) {
        var day = new Date();
        day.setHours(0, 0, 0, 0);
        day.setDate(day.getDate() - offset);
        var next = new Date(day);
        next.setDate(next.getDate() + 1);
        days.push({
          label: day.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
          value: rows.filter(function (row) {
            var created = PP.toDate(row.createdAt);
            return created && created >= day && created < next;
          }).length,
        });
      }

      holder.innerHTML =
        '<div class="stat-grid">' +
          stat('Total complaints', total, 'file', 'accent') +
          stat('Closed by students', verified.length, 'check-circle', 'green', total ? Math.round((verified.length / total) * 100) + '% resolution rate' : 'no data yet') +
          stat('Avg time to verify', avgHours === null ? '—' : formatHours(avgHours), 'clock', 'amber', 'from report to student confirmation') +
          stat('Reopened complaints', reopened.length, 'refresh', 'red', total ? Math.round((reopened.length / total) * 100) + '% reopened rate' : 'no data yet') +
        '</div>' +
        '<div class="grid-2e mt-3">' +
          '<div class="panel"><div class="section-title"><h2>Status distribution</h2></div>' + PP.charts.donut(statusEntries, 'complaints') + '</div>' +
          '<div class="panel"><div class="section-title"><h2>By category</h2></div>' + (total ? PP.charts.bars(group('category')) : '<p class="muted small">No complaints yet.</p>') + '</div>' +
          '<div class="panel"><div class="section-title"><h2>By department</h2></div>' + (total ? PP.charts.bars(group('departmentName')) : '<p class="muted small">No complaints yet.</p>') + '</div>' +
          '<div class="panel"><div class="section-title"><h2>Submitted — last 14 days</h2></div>' + PP.charts.line(days) + '</div>' +
        '</div>' +
        '<div class="panel mt-3"><div class="section-title"><h2>Department workload</h2></div>' +
          (total ? '<div class="table-wrap"><table class="data"><thead><tr><th>Department</th><th>Total</th><th>Open</th><th>Verified</th><th>Reopened</th></tr></thead><tbody>' +
            departmentSummary(rows) + '</tbody></table></div>' : '<p class="muted small">No complaints yet.</p>') +
        '</div>';
    }

    function formatHours(hours) {
      if (hours < 24) return Math.max(1, Math.round(hours)) + 'h';
      return (hours / 24).toFixed(1) + 'd';
    }

    function departmentSummary(rows) {
      var map = {};
      rows.forEach(function (row) {
        var key = row.departmentName || 'Unassigned';
        if (!map[key]) map[key] = { total: 0, open: 0, verified: 0, reopened: 0 };
        map[key].total += 1;
        if (row.status !== 'VERIFIED_RESOLVED') map[key].open += 1;
        if (row.status === 'VERIFIED_RESOLVED') map[key].verified += 1;
        if ((row.reopenedCount || 0) > 0) map[key].reopened += 1;
      });
      return Object.keys(map).map(function (name) {
        var item = map[name];
        return '<tr><td class="t-title">' + esc(name) + '</td><td>' + item.total + '</td><td>' + item.open + '</td><td>' + item.verified + '</td><td>' + item.reopened + '</td></tr>';
      }).join('');
    }

    document.getElementById('export-csv').addEventListener('click', function () {
      if (!rows.length) return PP.toast('There are no complaints to export yet.', 'error');
      var header = ['Ticket', 'Title', 'Status', 'Category', 'Location', 'Student', 'Student email', 'Department', 'Staff', 'Reopened count', 'Created', 'Verified'];
      var data = rows.map(function (row) {
        return [
          row.ticketId, row.title, PP.statusLabel(row.status), row.category, row.location,
          row.studentName, row.studentEmail, row.departmentName || '', row.assignedStaffName || '',
          row.reopenedCount || 0, PP.fmtDate(row.createdAt), row.verifiedAt ? PP.fmtDate(row.verifiedAt) : '',
        ];
      });
      PP.downloadCsv('proofpoint-complaints-' + new Date().toISOString().slice(0, 10) + '.csv', [header].concat(data));
    });

    refreshView(function () {
      return PP.subscribeAllComplaints(function (next) { rows = next; paint(); }, function (error) { holder.innerHTML = errorCard(error); });
    });
  }

  /* ------------------------------------------------------------ staff: assigned work */

  function viewAssigned() {
    document.getElementById('tb-title').textContent = 'Assigned work';
    viewEl.innerHTML = head('Assigned work', 'Complaints routed to you. Update progress and submit evidence.') +
      '<div class="tabs-line" id="assigned-tabs">' +
        '<button class="active" data-tab="active">Active</button>' +
        '<button data-tab="awaiting">Awaiting student</button>' +
        '<button data-tab="done">Verified</button>' +
        '<button data-tab="all">All</button>' +
      '</div>' +
      '<div id="assigned-list"><div class="loading-block skeleton"></div></div>';

    var rows = [];
    var tab = 'active';
    var holder = document.getElementById('assigned-list');

    function filterRows() {
      if (tab === 'active') return rows.filter(function (row) { return ['ASSIGNED', 'REOPENED', 'IN_PROGRESS'].indexOf(row.status) !== -1; });
      if (tab === 'awaiting') return rows.filter(function (row) { return row.status === 'AWAITING_CONFIRMATION'; });
      if (tab === 'done') return rows.filter(function (row) { return row.status === 'VERIFIED_RESOLVED'; });
      return rows;
    }

    function paint() {
      var filtered = filterRows();
      holder.innerHTML = filtered.length
        ? '<div class="list">' + filtered.map(complaintItem).join('') + '</div>'
        : emptyList(tab === 'done' ? 'Nothing verified yet' : 'Nothing here', tab === 'active' ? 'New assignments will appear in real time.' : 'Nothing matches this tab.');
    }

    document.querySelectorAll('#assigned-tabs button').forEach(function (button) {
      button.addEventListener('click', function () {
        tab = button.dataset.tab;
        document.querySelectorAll('#assigned-tabs button').forEach(function (other) { other.classList.toggle('active', other === button); });
        paint();
      });
    });

    refreshView(function () {
      return PP.subscribeAssignedComplaints(state.profile.id, function (next) { rows = next; paint(); }, function (error) { holder.innerHTML = errorCard(error); });
    });
  }

  /* ------------------------------------------------------------ complaint detail */

  function viewComplaint(id) {
    document.getElementById('tb-title').textContent = 'Complaint detail';
    document.getElementById('tb-sub').textContent = 'ProofPoint';
    viewEl.innerHTML = '<div class="page-loader"><span class="spinner"></span></div>';
    state.detail = null;
    state.history = [];

    function paint() {
      var complaint = state.detail;
      if (!complaint) {
        viewEl.innerHTML = head('Complaint not found', 'It may have been removed or you may not have access.') +
          '<a class="btn btn-outline" href="' + listHash() + '">Back to complaints</a>';
        return;
      }
      var history = state.history;
      var role = state.profile.role;
      var isOwner = complaint.studentId === state.profile.id;
      var isAssigned = complaint.assignedStaffId === state.profile.id;
      var canAssign = role === 'admin' && ['SUBMITTED', 'ASSIGNED', 'REOPENED', 'IN_PROGRESS'].indexOf(complaint.status) !== -1;

      viewEl.innerHTML =
        '<div class="content-head"><div>' +
          '<a class="small strong" href="' + listHash() + '" style="color:var(--sage-700);display:inline-flex;align-items:center;gap:5px">' + icon('arrow-left') + ' Back to complaints</a>' +
          '<h1 style="margin-top:6px">' + esc(complaint.title) + '</h1>' +
          '<p>' + esc(complaint.ticketId) + ' · ' + esc(complaint.category) + ' · reported ' + esc(PP.timeAgo(complaint.createdAt)) + '</p>' +
        '</div><div class="row wrap">' + badge(complaint.status) + (canAssign ? '<button class="btn" id="detail-assign">' + icon('users') + ' ' + (complaint.assignedStaffId ? 'Reassign' : 'Assign') + '</button>' : '') + '</div></div>' +

        '<div class="panel mb-3">' + stepper(complaint.status) +
          (complaint.status === 'REOPENED' ? '<div class="alert alert-danger mt-3">' + icon('alert') + '<span><strong>Reopened by the student.</strong> ' + esc(complaint.rejection && complaint.rejection.reason || '') + '</span></div>' : '') +
        '</div>' +

        '<div class="grid-2">' +
          '<div>' +
            '<div class="panel mb-3"><div class="section-title"><h2>Before &amp; after evidence</h2>' +
              '<span class="small muted">' + esc(complaint.studentName) + ' vs staff</span></div>' +
              '<div class="photos">' +
                photoPanel('Original complaint', 'Reported by student', complaint.photos) +
                photoPanel('Resolution evidence', complaint.resolution ? 'Submitted by staff' : 'Not submitted yet', complaint.resolution ? complaint.resolution.photos : null) +
              '</div>' +
              (complaint.resolution ? '<div class="alert alert-success mt-3">' + icon('check-circle') + '<span><strong>Staff resolution:</strong> ' + esc(complaint.resolution.description) + '</span></div>'
                : (complaint.status === 'VERIFIED_RESOLVED' ? '' : '<p class="hint mt-2">The student compares both photo sets before confirming.</p>')) +
            '</div>' +

            '<div class="panel mb-3"><div class="section-title"><h2>What was reported</h2></div>' +
              '<p style="font-size:13.5px;color:var(--ink-700);white-space:pre-line">' + esc(complaint.description) + '</p>' +
              '<div class="row mt-3" style="gap:6px;flex-wrap:wrap"><span class="badge">' + esc(complaint.category) + '</span>' +
              '<span class="badge">' + icon('pin', 'ic-sm') + ' ' + esc(complaint.location) + (complaint.locationDetail ? ' · ' + esc(complaint.locationDetail) : '') + '</span>' +
              (complaint.reopenedCount ? '<span class="badge" style="background:var(--red-100);color:var(--red-600)">Reopened ' + complaint.reopenedCount + '×</span>' : '') + '</div>' +
            '</div>' +

            '<div class="panel"><div class="section-title"><h2>Activity timeline</h2></div>' + timeline(history) + '</div>' +
          '</div>' +

          '<div>' +
            '<div class="panel mb-3"><div class="section-title"><h2>Complaint details</h2></div>' +
              '<div class="kv">' +
                '<dt>Student</dt><dd>' + esc(complaint.studentName) + (complaint.studentNo ? ' · ' + esc(complaint.studentNo) : '') + '</dd>' +
                '<dt>Department</dt><dd>' + esc(complaint.departmentName || 'Not assigned') + '</dd>' +
                '<dt>Staff</dt><dd>' + esc(complaint.assignedStaffName || 'Not assigned') + '</dd>' +
                '<dt>Reported</dt><dd>' + esc(PP.fmtDate(complaint.createdAt)) + '</dd>' +
                '<dt>Last update</dt><dd>' + esc(PP.fmtDate(complaint.updatedAt || complaint.createdAt)) + '</dd>' +
                (complaint.verifiedAt ? '<dt>Verified</dt><dd>' + esc(PP.fmtDate(complaint.verifiedAt)) + '</dd>' : '') +
              '</div>' +
            '</div>' +
            '<div class="panel" id="action-panel">' + actionPanel(complaint, role, isOwner, isAssigned) + '</div>' +
          '</div>' +
        '</div>';

      bindDetail(complaint);
    }

    function photoPanel(title, tag, photos) {
      return '<div class="photo-panel"><div class="pp-head"><span>' + esc(title) + '</span><span class="eyebrow-mini">' + esc(tag) + '</span></div>' +
        (photos && photos.length
          ? '<div class="photo-grid' + (photos.length === 1 ? ' single' : '') + '">' + photos.map(function (url) {
            return '<img src="' + esc(url) + '" alt="' + esc(title) + ' photo" loading="lazy">';
          }).join('') + '</div>'
          : '<div class="photo-empty">' + icon('image') + '<span>' + esc(photos ? 'No photos' : 'Waiting for staff evidence') + '</span></div>') +
        '</div>';
    }

    function timeline(entries) {
      if (!entries.length) return '<p class="muted small">Activity will appear here.</p>';
      return '<div class="timeline">' + entries.map(function (entry) {
        return '<div class="tl-item"><span class="tl-dot">' + icon(entry.actorRole === 'staff' ? 'wrench' : entry.actorRole === 'admin' ? 'users' : 'user') + '</span>' +
          '<div class="tl-body"><div class="tl-action">' + esc(entry.action) + '</div>' +
          (entry.note ? '<div class="tl-note">' + esc(entry.note) + '</div>' : '') +
          '<div class="tl-meta">' + esc(entry.actorName || 'System') + ' · ' + esc(PP.fmtDate(entry.createdAt)) + '</div></div></div>';
      }).join('') + '</div>';
    }

    function actionPanel(complaint, role, isOwner, isAssigned) {
      if (role === 'student' && isOwner) {
        if (complaint.status === 'AWAITING_CONFIRMATION') {
          return '<div class="section-title"><h2>Your decision</h2></div>' +
            '<p class="small muted">Staff submitted evidence. Compare the photos above, then tell us whether the problem is actually fixed.</p>' +
            '<div class="alert alert-warn mt-2">' + icon('shield') + '<span>Only you can close this complaint. If it is not fixed, reopen it with a reason.</span></div>' +
            '<button class="btn btn-block mt-3" id="confirm-fix">' + icon('check-circle') + ' Yes, it is fixed</button>' +
            '<button class="btn btn-outline btn-block mt-2" id="reject-fix" style="color:var(--red-600);border-color:#f0cdc7">' + icon('x-circle') + ' No, reopen it</button>';
        }
        if (complaint.status === 'VERIFIED_RESOLVED') {
          return '<div class="section-title"><h2>Closed</h2></div><div class="alert alert-success">' + icon('check-circle') +
            '<span>You verified this fix on ' + esc(PP.fmtDate(complaint.verifiedAt)) + '. Thank you for closing the loop.</span></div>';
        }
        return '<div class="section-title"><h2>In progress</h2></div><p class="small muted">' + esc(complaint.status === 'REOPENED'
          ? 'You reopened this complaint. Staff will resume work and submit new evidence.'
          : complaint.status === 'SUBMITTED'
            ? 'Waiting for an administrator to assign the right department.'
            : complaint.status === 'ASSIGNED'
              ? 'Assigned to ' + (complaint.assignedStaffName || 'staff') + '. Work has not started yet.'
              : 'Staff are working on this. Progress updates appear on the timeline.') + '</p>' +
          '<div class="alert alert-info mt-2">' + icon('info') + '<span>You will be notified when evidence is ready for your verification.</span></div>';
      }

      if (role === 'staff' && isAssigned) {
        if (complaint.status === 'ASSIGNED' || complaint.status === 'REOPENED') {
          return '<div class="section-title"><h2>Your action</h2></div>' +
            (complaint.status === 'REOPENED' ? '<div class="alert alert-danger mb-2">' + icon('alert') + '<span>The student rejected the previous resolution. Review the reason and resume work.</span></div>' : '') +
            '<button class="btn btn-block" id="start-work">' + icon('wrench') + ' Start work</button>';
        }
        if (complaint.status === 'IN_PROGRESS') {
          return '<div class="section-title"><h2>Your action</h2></div>' +
            '<p class="small muted mb-2">Post progress or submit the resolution once the problem is actually fixed.</p>' +
            '<button class="btn btn-outline btn-block" id="progress-work">' + icon('activity') + ' Post progress update</button>' +
            '<button class="btn btn-block mt-2" id="resolve-work">' + icon('camera') + ' Submit resolution evidence</button>' +
            '<div class="alert alert-warn mt-3">' + icon('alert') + '<span>Submitting evidence moves this to the student. You cannot mark it verified.</span></div>';
        }
        if (complaint.status === 'AWAITING_CONFIRMATION') {
          return '<div class="section-title"><h2>Waiting on the student</h2></div><div class="alert alert-info">' + icon('clock') +
            '<span>Evidence submitted. The student must confirm or reopen. You cannot close this complaint.</span></div>';
        }
        if (complaint.status === 'VERIFIED_RESOLVED') {
          return '<div class="section-title"><h2>Verified</h2></div><div class="alert alert-success">' + icon('check-circle') +
            '<span>The student confirmed your fix on ' + esc(PP.fmtDate(complaint.verifiedAt)) + '.</span></div>';
        }
        return '<div class="section-title"><h2>Assigned to you</h2></div><p class="small muted">Start work when you are ready.</p>';
      }

      if (role === 'admin') {
        var canAssignNow = ['SUBMITTED', 'REOPENED', 'IN_PROGRESS'].indexOf(complaint.status) !== -1;
        var lines;
        if (complaint.status === 'SUBMITTED') {
          lines = canAssignNow ? 'Assign a department and staff member to begin work.' : 'Waiting to be assigned.';
        } else if (complaint.status === 'REOPENED') {
          lines = 'The student rejected the fix. Reassign or review with the department.';
        } else if (complaint.status === 'AWAITING_CONFIRMATION') {
          lines = 'Staff submitted evidence. Only the student can verify or reopen.';
        } else if (complaint.status === 'VERIFIED_RESOLVED') {
          lines = 'Closed by the student on ' + PP.fmtDate(complaint.verifiedAt) + '.';
        } else if (complaint.status === 'IN_PROGRESS') {
          lines = 'Work is underway. You can reassign the staff member if needed.';
        } else {
          lines = 'Assigned to ' + (complaint.assignedStaffName || 'staff') + '.';
        }
        return '<div class="section-title"><h2>Administration</h2></div><p class="small muted">' + esc(lines) + '</p>' +
          (canAssignNow ? '<button class="btn btn-block mt-3" id="detail-assign-2">' + icon('users') + ' ' + (complaint.assignedStaffId ? 'Reassign staff' : 'Assign department') + '</button>' : '') +
          '<div class="alert alert-info mt-3">' + icon('lock') + '<span>Administrators cannot mark complaints verified. That stays with the student.</span></div>';
      }

      return '<div class="section-title"><h2>Access</h2></div><p class="small muted">This complaint is not assigned to you.</p>';
    }

    function bindDetail(complaint) {
      viewEl.querySelectorAll('.photo-grid img').forEach(function (image) {
        image.addEventListener('click', function () { PP.lightbox(image.src); });
      });

      var assignButtons = [document.getElementById('detail-assign'), document.getElementById('detail-assign-2')].filter(Boolean);
      assignButtons.forEach(function (button) {
        button.addEventListener('click', function () { openAssignModal(complaint, paint); });
      });

      var start = document.getElementById('start-work');
      if (start) {
        start.addEventListener('click', async function () {
          setBusy(start, true, 'Starting…');
          try {
            await PP.startWork(complaint, state.profile);
            PP.toast('Work started. The student has been notified.');
          } catch (error) {
            PP.toast(PP.friendlyError(error), 'error');
            setBusy(start, false);
          }
        });
      }

      var progress = document.getElementById('progress-work');
      if (progress) progress.addEventListener('click', function () { openProgressModal(complaint); });

      var resolve = document.getElementById('resolve-work');
      if (resolve) resolve.addEventListener('click', function () { openResolveModal(complaint); });

      var confirm = document.getElementById('confirm-fix');
      if (confirm) {
        confirm.addEventListener('click', function () {
          PP.confirm({
            title: 'Confirm the problem is fixed?',
            message: 'This closes the complaint permanently and tells staff their fix was verified. Only confirm after checking the evidence.',
            confirmLabel: 'Yes, it is fixed',
          }).then(async function (ok) {
            if (!ok) return;
            try {
              await PP.confirmResolution(complaint, state.profile);
              PP.toast('Thank you — complaint verified and closed.');
            } catch (error) {
              PP.toast(PP.friendlyError(error), 'error');
            }
          });
        });
      }

      var reject = document.getElementById('reject-fix');
      if (reject) {
        reject.addEventListener('click', function () {
          var dialog = PP.openModal({
            title: 'Reopen this complaint?',
            subtitle: 'Tell staff what is still wrong.',
            body: '<form id="reject-form">' +
              PP.field({ id: 'reject-reason', label: 'What is still wrong?', type: 'textarea', placeholder: 'e.g. The lights still flicker when the AC is on.', required: true }) +
              '<p class="alert alert-danger" data-form-error hidden></p></form>',
            footer: '<button type="button" class="btn btn-outline" data-close>Cancel</button>' +
              '<button type="submit" form="reject-form" class="btn btn-danger" id="reject-save">Reopen complaint</button>',
          });
          dialog.querySelector('#reject-form').addEventListener('submit', async function (event) {
            event.preventDefault();
            var reason = document.getElementById('reject-reason').value.trim();
            if (reason.length < 10) return PP.formError(event.currentTarget, 'Explain what is still wrong (at least 10 characters).');
            var button = document.getElementById('reject-save');
            setBusy(button, true, 'Reopening…');
            try {
              await PP.rejectResolution(complaint, reason, state.profile);
              dialog.close();
              PP.toast('Complaint reopened. Staff have been notified.');
            } catch (error) {
              PP.formError(event.currentTarget, PP.friendlyError(error));
              setBusy(button, false);
            }
          });
        });
      }
    }

    refreshView(function () {
      var unsubComplaint = PP.subscribeComplaint(id, function (complaint) {
        state.detail = complaint;
        paint();
      }, function (error) {
        viewEl.innerHTML = head('Could not load complaint', '') + errorCard(error) + '<a class="btn btn-outline" href="' + listHash() + '">Back</a>';
      });
      var unsubHistory = PP.subscribeHistory(id, function (history) {
        state.history = history;
        if (state.detail) paint();
      }, function (error) { console.error('History failed', error); });
      return function () { unsubComplaint(); unsubHistory(); };
    });
  }

  function openAssignModal(complaint, onDone) {
    Promise.all([
      PP.db.collection('departments').orderBy('name').get(),
      PP.db.collection('users').where('role', '==', 'staff').get(),
    ]).then(function (results) {
      var departments = results[0].docs.map(function (doc) { return Object.assign({ id: doc.id }, doc.data()); });
      var staff = results[1].docs.map(function (doc) { return Object.assign({ id: doc.id }, doc.data()); });

      if (!departments.length) {
        PP.toast('Create a department first, then invite staff into it.', 'error');
        location.hash = '#departments';
        return;
      }
      if (!staff.length) {
        PP.toast('Invite a staff member first, then assign this complaint.', 'error');
        location.hash = '#staff';
        return;
      }

      var defaultDepartment = complaint.departmentId || departments[0].id;
      var dialog = PP.openModal({
        title: complaint.assignedStaffId ? 'Reassign complaint' : 'Assign complaint',
        subtitle: complaint.ticketId + ' · ' + complaint.title,
        body: '<form id="assign-form">' +
          PP.field({ id: 'assign-dept', label: 'Department', type: 'select', options: departments.map(function (department) { return { value: department.id, label: department.name }; }), value: defaultDepartment, required: true }) +
          PP.field({ id: 'assign-staff', label: 'Staff member', type: 'select', options: [], required: true }) +
          PP.field({ id: 'assign-note', label: 'Note for the timeline (optional)', placeholder: 'e.g. Please check the wiring on the second floor.' }) +
          '<p class="alert alert-danger" data-form-error hidden></p></form>',
        footer: '<button type="button" class="btn btn-outline" data-close>Cancel</button>' +
          '<button type="submit" form="assign-form" class="btn" id="assign-save">' + (complaint.assignedStaffId ? 'Reassign' : 'Assign complaint') + '</button>',
      });

      var deptSelect = document.getElementById('assign-dept');
      var staffSelect = document.getElementById('assign-staff');

      function paintStaff() {
        var list = staff.filter(function (person) { return person.departmentId === deptSelect.value; });
        staffSelect.innerHTML = list.length
          ? list.map(function (person) {
            return '<option value="' + esc(person.id) + '"' + (complaint.assignedStaffId === person.id ? ' selected' : '') + '>' + esc(person.name) + '</option>';
          }).join('')
          : '<option value="">No staff in this department</option>';
      }

      deptSelect.addEventListener('change', paintStaff);
      paintStaff();

      dialog.querySelector('#assign-form').addEventListener('submit', async function (event) {
        event.preventDefault();
        var department = departments.find(function (row) { return row.id === deptSelect.value; });
        var person = staff.find(function (row) { return row.id === staffSelect.value; });
        if (!person) return PP.formError(event.currentTarget, 'Choose a staff member in the selected department.');
        var button = document.getElementById('assign-save');
        setBusy(button, true, 'Assigning…');
        try {
          await PP.assignComplaint(complaint, department, person, state.profile, document.getElementById('assign-note').value.trim());
          dialog.close();
          PP.toast('Assigned to ' + person.name + ' · ' + department.name + '.');
          if (onDone) onDone();
        } catch (error) {
          PP.formError(event.currentTarget, PP.friendlyError(error));
          setBusy(button, false);
        }
      });
    }).catch(function (error) {
      PP.toast(PP.friendlyError(error), 'error');
    });
  }

  function openProgressModal(complaint) {
    var dialog = PP.openModal({
      title: 'Post a progress update',
      subtitle: complaint.ticketId + ' · ' + complaint.title,
      body: '<form id="progress-form">' +
        '<div class="field"><label for="progress-range">Progress · <span id="progress-value">' + (complaint.progress || 20) + '%</span></label>' +
        '<input type="range" id="progress-range" min="10" max="95" step="5" value="' + Math.max(10, complaint.progress || 20) + '" style="width:100%;accent-color:var(--sage-600)"></div>' +
        PP.field({ id: 'progress-note', label: 'What has been done?', type: 'textarea', placeholder: 'e.g. Replaced the faulty switch and tested the circuit.', required: true }) +
        '<p class="alert alert-danger" data-form-error hidden></p></form>',
      footer: '<button type="button" class="btn btn-outline" data-close>Cancel</button>' +
        '<button type="submit" form="progress-form" class="btn" id="progress-save">Post update</button>',
    });

    var range = document.getElementById('progress-range');
    range.addEventListener('input', function () {
      document.getElementById('progress-value').textContent = range.value + '%';
    });

    dialog.querySelector('#progress-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      var note = document.getElementById('progress-note').value.trim();
      if (note.length < 5) return PP.formError(event.currentTarget, 'Add a short note about the work done.');
      var button = document.getElementById('progress-save');
      setBusy(button, true, 'Saving…');
      try {
        await PP.updateProgress(complaint, Number(range.value), note, state.profile);
        dialog.close();
        PP.toast('Progress update posted.');
      } catch (error) {
        PP.formError(event.currentTarget, PP.friendlyError(error));
        setBusy(button, false);
      }
    });
  }

  function openResolveModal(complaint) {
    var files = [];
    var dialog = PP.openModal({
      wide: true,
      title: 'Submit resolution evidence',
      subtitle: complaint.ticketId + ' · the student will verify this',
      body: '<form id="resolve-form">' +
        PP.field({ id: 'resolve-desc', label: 'What was fixed?', type: 'textarea', placeholder: 'Describe the repair so the student knows what changed.', required: true }) +
        '<div class="field"><label>After photos</label>' +
        '<label class="uploader" for="resolve-photos">' + icon('camera') +
        '<div class="u-title">Add photos of the fixed problem</div>' +
        '<div class="u-hint">At least one photo · up to 3 photos</div>' +
        '<input type="file" id="resolve-photos" accept="image/*" multiple></label>' +
        '<div class="preview-strip" id="resolve-previews"></div></div>' +
        '<div class="alert alert-warn">' + icon('alert') + '<span>This moves the complaint to <strong>Awaiting confirmation</strong>. You cannot mark it verified.</span></div>' +
        '<p class="alert alert-danger" data-form-error hidden></p></form>',
      footer: '<button type="button" class="btn btn-outline" data-close>Cancel</button>' +
        '<button type="submit" form="resolve-form" class="btn" id="resolve-save">Submit evidence</button>',
    });

    var input = document.getElementById('resolve-photos');
    var previews = document.getElementById('resolve-previews');

    function paintPreviews() {
      previews.innerHTML = files.map(function (file, index) {
        return '<div class="pv"><img src="' + URL.createObjectURL(file) + '" alt=""><button type="button" data-remove="' + index + '">' + icon('close') + '</button></div>';
      }).join('');
      previews.querySelectorAll('[data-remove]').forEach(function (button) {
        button.addEventListener('click', function () {
          files.splice(Number(button.dataset.remove), 1);
          paintPreviews();
        });
      });
    }

    input.addEventListener('change', function () {
      Array.prototype.slice.call(input.files).forEach(function (file) {
        if (files.length >= 3) return PP.toast('You can attach up to 3 photos.', 'error');
        if (!/^image\//.test(file.type)) return PP.toast(file.name + ' is not an image.', 'error');
        files.push(file);
      });
      input.value = '';
      paintPreviews();
    });

    dialog.querySelector('#resolve-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      var description = document.getElementById('resolve-desc').value.trim();
      if (description.length < 10) return PP.formError(event.currentTarget, 'Describe the fix in at least 10 characters.');
      if (!files.length) return PP.formError(event.currentTarget, 'Add at least one photo of the fixed problem.');
      var button = document.getElementById('resolve-save');
      setBusy(button, true, 'Preparing photos…');
      try {
        await PP.submitResolution(complaint, description, files, state.profile);
        dialog.close();
        PP.toast('Evidence submitted. The student has been asked to verify.');
      } catch (error) {
        PP.formError(event.currentTarget, PP.friendlyError(error));
        setBusy(button, false);
      }
    });
  }
})();

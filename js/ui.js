/* ProofPoint — shared UI helpers, constants and small components. */
window.PP = window.PP || {};

(function () {
  PP.esc = function (value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  PP.icon = function (name, cls) {
    return '<svg class="ic ' + (cls || '') + '" aria-hidden="true"><use href="assets/icons.svg#i-' + name + '"></use></svg>';
  };

  PP.STATUS = {
    SUBMITTED: { label: 'Submitted', short: 'Submitted', step: 0 },
    ASSIGNED: { label: 'Assigned', short: 'Assigned', step: 1 },
    IN_PROGRESS: { label: 'In progress', short: 'In progress', step: 2 },
    AWAITING_CONFIRMATION: { label: 'Awaiting confirmation', short: 'Awaiting', step: 3 },
    VERIFIED_RESOLVED: { label: 'Verified resolved', short: 'Resolved', step: 4 },
    REOPENED: { label: 'Reopened', short: 'Reopened', step: 1 },
  };
  PP.STATUS_ORDER = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_CONFIRMATION', 'VERIFIED_RESOLVED', 'REOPENED'];
  PP.STEPS = ['Submitted', 'Assigned', 'In progress', 'Awaiting confirmation', 'Verified resolved'];

  PP.CATEGORIES = ['Maintenance', 'Electrical', 'Plumbing', 'Housekeeping', 'IT & Network', 'Hostel', 'Canteen', 'Security', 'Academic', 'Other'];
  PP.LOCATIONS = ['Academic Block', 'Library', 'Hostel', 'Canteen', 'Sports Complex', 'Auditorium', 'Admin Block', 'Parking', 'Campus Grounds', 'Other'];
  PP.RECOMMENDED_DEPARTMENTS = ['Maintenance', 'Electrical', 'Plumbing', 'Housekeeping', 'IT & Network', 'Hostel', 'Canteen', 'Security'];

  PP.toDate = function (value) {
    if (!value) return null;
    if (value instanceof Date) return value;
    if (typeof value.toDate === 'function') return value.toDate();
    var d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  };

  PP.fmtDate = function (value, opts) {
    var d = PP.toDate(value);
    if (!d) return '—';
    return d.toLocaleString('en-IN', opts || { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  };

  PP.timeAgo = function (value) {
    var d = PP.toDate(value);
    if (!d) return 'just now';
    var diff = Date.now() - d.getTime();
    var mins = Math.round(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + 'm ago';
    var hours = Math.round(mins / 60);
    if (hours < 24) return hours + 'h ago';
    var days = Math.round(hours / 24);
    if (days < 30) return days + 'd ago';
    return PP.fmtDate(d, { day: 'numeric', month: 'short' });
  };

  PP.initials = function (name) {
    return String(name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(function (part) { return part.charAt(0).toUpperCase(); })
      .join('') || '?';
  };

  PP.statusBadge = function (status) {
    return '<span class="status" data-status="' + PP.esc(status) + '">' + PP.esc((PP.STATUS[status] || {}).label || status) + '</span>';
  };

  PP.statusLabel = function (status) {
    return (PP.STATUS[status] || {}).label || status;
  };

  PP.roleLabel = function (role) {
    return { student: 'Student', staff: 'Staff', admin: 'Administrator' }[role] || role;
  };

  PP.friendlyError = function (error) {
    var code = (error && error.code) || '';
    var map = {
      'auth/invalid-email': 'That email address does not look right.',
      'auth/user-not-found': 'No account exists for this email.',
      'auth/wrong-password': 'Incorrect password. Try again.',
      'auth/invalid-credential': 'Email or password is incorrect.',
      'auth/invalid-login-credentials': 'Email or password is incorrect.',
      'auth/email-already-in-use': 'An account with this email already exists.',
      'auth/weak-password': 'Use a password with at least 6 characters.',
      'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
      'auth/network-request-failed': 'Network problem. Check your connection.',
      'auth/operation-not-allowed': 'Email/password sign-in is not enabled in Firebase yet.',
      'auth/configuration-not-found': 'Firebase Authentication is not enabled for this project. Open Authentication → Get started, enable Email/Password, then reload.',
      'permission-denied': 'You do not have permission to do that.',
      'unavailable': 'Cannot reach Firestore. Check that the database exists (Firebase Console → Firestore Database) and your connection is online.',
    };
    return map[code] || (error && error.message) || 'Something went wrong. Try again.';
  };

  PP.setBusy = function (button, busy, label) {
    if (!button) return;
    if (busy) {
      button.dataset.label = button.innerHTML;
      button.disabled = true;
      button.innerHTML = '<span class="spinner"></span> ' + PP.esc(label || 'Working…');
    } else {
      button.disabled = false;
      if (button.dataset.label) button.innerHTML = button.dataset.label;
    }
  };

  PP.toast = function (message, type) {
    var stack = document.querySelector('.toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    var toast = document.createElement('div');
    toast.className = 'toast' + (type === 'error' ? ' error' : '');
    toast.innerHTML = PP.icon(type === 'error' ? 'alert' : 'check-circle') + '<div>' + PP.esc(message) + '</div>';
    stack.appendChild(toast);
    setTimeout(function () {
      toast.classList.add('out');
      setTimeout(function () { toast.remove(); }, 260);
    }, type === 'error' ? 5200 : 3800);
  };

  PP.openModal = function (opts) {
    var dialog = document.getElementById('pp-modal');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'pp-modal';
      dialog.className = 'modal';
      document.body.appendChild(dialog);
      dialog.addEventListener('click', function (event) {
        if (event.target === dialog) dialog.close();
      });
    }
    dialog.className = 'modal' + (opts.wide ? ' wide' : '');
    dialog.innerHTML =
      '<div class="m-head"><div><h2>' + PP.esc(opts.title || '') + '</h2>' +
      (opts.subtitle ? '<p>' + PP.esc(opts.subtitle) + '</p>' : '') + '</div>' +
      '<button type="button" class="m-close" data-close aria-label="Close">' + PP.icon('close') + '</button></div>' +
      '<div class="m-body">' + (opts.body || '') + '</div>' +
      (opts.footer ? '<div class="m-foot">' + opts.footer + '</div>' : '');
    dialog.querySelectorAll('[data-close]').forEach(function (button) {
      button.addEventListener('click', function () { dialog.close(); });
    });
    if (!dialog.open) dialog.showModal();
    var first = dialog.querySelector('input:not([type=hidden]), select, textarea');
    if (first) setTimeout(function () { first.focus(); }, 40);
    return dialog;
  };

  PP.closeModal = function () {
    var dialog = document.getElementById('pp-modal');
    if (dialog && dialog.open) dialog.close();
  };

  PP.confirm = function (opts) {
    return new Promise(function (resolve) {
      var dialog = PP.openModal({
        title: opts.title,
        body: '<p style="font-size:13px;color:var(--ink-500);line-height:1.65">' + PP.esc(opts.message) + '</p>',
        footer: '<button type="button" class="btn btn-outline" data-close>Cancel</button>' +
          '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : '') + '" id="pp-confirm-ok">' + PP.esc(opts.confirmLabel || 'Confirm') + '</button>',
      });
      var settled = false;
      dialog.querySelector('#pp-confirm-ok').addEventListener('click', function () {
        settled = true;
        dialog.close();
        resolve(true);
      });
      dialog.addEventListener('close', function () {
        if (!settled) resolve(false);
      }, { once: true });
    });
  };

  PP.emptyState = function (icon, title, text, actionHtml) {
    return '<div class="empty"><div class="e-icon">' + PP.icon(icon) + '</div><h3>' + PP.esc(title) + '</h3>' +
      '<p>' + PP.esc(text) + '</p>' + (actionHtml ? '<div class="mt-3">' + actionHtml + '</div>' : '') + '</div>';
  };

  PP.field = function (opts) {
    var id = opts.id;
    var required = opts.required ? ' required' : '';
    var placeholder = opts.placeholder ? ' placeholder="' + PP.esc(opts.placeholder) + '"' : '';
    var control;
    if (opts.type === 'textarea') {
      control = '<textarea class="textarea" id="' + id + '" name="' + id + '"' + placeholder + required + '>' + PP.esc(opts.value || '') + '</textarea>';
    } else if (opts.type === 'select') {
      control = '<select class="select" id="' + id + '" name="' + id + '"' + required + '>' +
        (opts.placeholder ? '<option value="">' + PP.esc(opts.placeholder) + '</option>' : '') +
        (opts.options || []).map(function (option) {
          var value = typeof option === 'string' ? option : option.value;
          var label = typeof option === 'string' ? option : option.label;
          return '<option value="' + PP.esc(value) + '"' + (String(opts.value) === String(value) ? ' selected' : '') + '>' + PP.esc(label) + '</option>';
        }).join('') + '</select>';
    } else {
      control = '<input class="input" type="' + (opts.type || 'text') + '" id="' + id + '" name="' + id + '"' +
        placeholder + ' value="' + PP.esc(opts.value || '') + '"' + required + '>';
    }
    return '<div class="field">' +
      (opts.label ? '<label for="' + id + '">' + PP.esc(opts.label) + (opts.required ? ' *' : '') + '</label>' : '') +
      control +
      (opts.hint ? '<span class="hint">' + PP.esc(opts.hint) + '</span>' : '') +
      '<span class="error-text" hidden></span></div>';
  };

  PP.formError = function (form, message) {
    var box = form.querySelector('[data-form-error]');
    if (box) {
      box.hidden = !message;
      box.textContent = message || '';
    }
    if (message) PP.toast(message, 'error');
  };

  PP.showBanner = function (selector) {
    if (PP.configReady) return;
    var target = document.querySelector(selector);
    if (!target) return;
    target.innerHTML = '<div class="config-banner">' + PP.icon('alert') +
      '<div><strong>Firebase is not connected.</strong><br>' +
      'Open <code>js/firebase-config.js</code> and paste the values from Firebase Console → Project settings → Your apps. ' +
      'Full steps are in <a href="SETUP.md" style="text-decoration:underline">SETUP.md</a>.</div></div>';
  };

  PP.downloadCsv = function (filename, rows) {
    var csv = rows.map(function (row) {
      return row.map(function (cell) {
        var text = String(cell == null ? '' : cell).replace(/"/g, '""');
        return '"' + text + '"';
      }).join(',');
    }).join('\r\n');
    var blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
  };

  PP.lightbox = function (url) {
    var box = document.getElementById('pp-lightbox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'pp-lightbox';
      box.className = 'photo-lightbox';
      box.innerHTML = '<img alt="Evidence photo">';
      box.addEventListener('click', function () { box.classList.remove('open'); });
      document.body.appendChild(box);
    }
    box.querySelector('img').src = url;
    box.classList.add('open');
  };

  PP.initReveal = function () {
    var items = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (item) { item.classList.add('in'); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    items.forEach(function (item) { observer.observe(item); });
  };

  PP.isStaff = function (profile) { return profile && profile.role === 'staff'; };
  PP.isAdmin = function (profile) { return profile && profile.role === 'admin'; };
  PP.isStudent = function (profile) { return profile && profile.role === 'student'; };
})();

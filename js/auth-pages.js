(function () {
  var page = document.body.dataset.auth;
  PP.showBanner('#config-slot');

  function showError(id, message) {
    var box = document.getElementById(id);
    if (!box) return;
    box.hidden = !message;
    box.textContent = message || '';
  }

  function requireReady() {
    if (PP.configReady) return true;
    PP.showBanner('#config-slot');
    PP.toast('Firebase is not configured yet. Paste your config in js/firebase-config.js.', 'error');
    return false;
  }

  function redirectIfSignedIn(onSignedIn) {
    if (!PP.configReady) return;
    PP.auth.onAuthStateChanged(function (user) {
      if (!user) return;
      PP.ensureProfile(user)
        .then(function () { location.replace('dashboard.html'); })
        .catch(function (error) {
          console.error(error);
          PP.auth.signOut();
          if (onSignedIn) onSignedIn(error);
        });
    });
  }

  if (page === 'login') {
    var params = new URLSearchParams(location.search);
    var role = ['student', 'staff', 'admin'].indexOf(params.get('role')) !== -1 ? params.get('role') : 'student';
    var tabs = document.querySelectorAll('.auth-tabs [data-role]');
    var subtitle = document.getElementById('login-sub');
    var hint = document.getElementById('login-hint');
    var switchText = document.getElementById('login-switch');
    var submitting = false;

    var copy = {
      student: ['Sign in to submit, track and verify your complaints.', 'Administrators and invited staff sign in with the account created for them.'],
      staff: ['Sign in to work on the complaints assigned to your department.', 'Staff accounts are created when you accept an administrator invite.'],
      admin: ['Administrator access for routing complaints and monitoring the campus.', 'Administrator accounts can only be created by the college.'],
    };

    function selectRole(next) {
      role = next;
      tabs.forEach(function (tab) {
        tab.classList.toggle('active', tab.dataset.role === next);
        tab.setAttribute('aria-selected', String(tab.dataset.role === next));
      });
      subtitle.textContent = copy[next][0];
      hint.textContent = copy[next][1];
      if (next === 'admin') {
        switchText.hidden = true;
      } else if (next === 'staff') {
        switchText.hidden = false;
        switchText.innerHTML = 'Invited to join staff? <a href="register.html">Create an account with your invited email</a>';
      } else {
        switchText.hidden = false;
        switchText.innerHTML = 'New to ProofPoint? <a href="register.html">Create a student account</a>';
      }
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () { selectRole(tab.dataset.role); });
    });
    selectRole(role);

    var show = document.getElementById('show-password');
    show.addEventListener('change', function () {
      document.getElementById('password').type = show.checked ? 'text' : 'password';
    });

    redirectIfSignedIn(function (error) {
      showError('login-error', PP.friendlyError(error));
    });

    document.getElementById('login-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!requireReady()) return;
      showError('login-error', '');
      var email = document.getElementById('email').value.trim();
      var password = document.getElementById('password').value;
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('login-error', 'Enter a valid email address.');
        return;
      }
      if (!password) {
        showError('login-error', 'Enter your password.');
        return;
      }

      var button = document.getElementById('login-submit');
      submitting = true;
      PP.setBusy(button, true, 'Signing in…');
      try {
        var result = await PP.signIn(email, password);
        if (role === 'admin' && result.profile.role !== 'admin') {
          await PP.signOut();
          throw new Error('This account does not have administrator access.');
        }
        if (role === 'staff' && result.profile.role !== 'staff') {
          await PP.signOut();
          throw new Error('This account is not registered as staff. Ask an administrator for an invite.');
        }
        location.replace('dashboard.html');
      } catch (error) {
        submitting = false;
        showError('login-error', PP.friendlyError(error));
        PP.toast(PP.friendlyError(error), 'error');
      } finally {
        if (!submitting) PP.setBusy(button, false);
      }
    });
  }

  if (page === 'register') {
    var signingUp = false;
    redirectIfSignedIn(function (error) {
      if (!signingUp) showError('register-error', PP.friendlyError(error));
    });

    document.getElementById('register-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!requireReady()) return;
      showError('register-error', '');
      var values = {
        name: document.getElementById('name').value.trim(),
        email: document.getElementById('email').value.trim(),
        studentId: document.getElementById('studentId').value.trim(),
        phone: document.getElementById('phone').value.trim(),
        password: document.getElementById('password').value,
      };
      var confirm = document.getElementById('confirm').value;

      if (values.name.length < 2) return showError('register-error', 'Enter your full name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) return showError('register-error', 'Enter a valid college email address.');
      if (values.email.toLowerCase() === PP.adminEmail) {
        return showError('register-error', 'This email is reserved for the campus administrator. Use the administrator sign-in page.');
      }
      if (values.password.length < 6) return showError('register-error', 'Password must be at least 6 characters.');
      if (values.password !== confirm) return showError('register-error', 'The passwords do not match.');

      var button = document.getElementById('register-submit');
      signingUp = true;
      PP.setBusy(button, true, 'Creating account…');
      try {
        await PP.signUp(values);
        location.replace('dashboard.html');
      } catch (error) {
        showError('register-error', PP.friendlyError(error));
        PP.toast(PP.friendlyError(error), 'error');
        PP.setBusy(button, false);
        signingUp = false;
      }
    });
  }

  if (page === 'forgot') {
    var sent = false;
    if (PP.configReady) {
      PP.auth.onAuthStateChanged(function (user) {
        if (user && !sent) location.replace('dashboard.html');
      });
    }

    document.getElementById('forgot-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      if (!requireReady()) return;
      showError('forgot-error', '');
      var email = document.getElementById('email').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return showError('forgot-error', 'Enter a valid email address.');
      }
      var button = document.getElementById('forgot-submit');
      PP.setBusy(button, true, 'Sending…');
      try {
        await PP.resetPassword(email);
        sent = true;
        document.getElementById('sent-to').textContent = email;
        document.getElementById('forgot-view').hidden = true;
        document.getElementById('forgot-done').hidden = false;
      } catch (error) {
        showError('forgot-error', PP.friendlyError(error));
        PP.setBusy(button, false);
      }
    });
  }
})();

/* Initialises Firebase from js/firebase-config.js using the compat SDK. */
window.PP = window.PP || {};

(function () {
  var cfg = window.FIREBASE_CONFIG || {};
  var placeholder = function (value) {
    return !value || String(value).indexOf('PASTE') !== -1;
  };

  PP.configReady =
    !placeholder(cfg.apiKey) && !placeholder(cfg.projectId) && !placeholder(cfg.appId);

  PP.adminEmail = String(window.ADMIN_EMAIL || 'admin@bmsit.in').toLowerCase();
  PP.configTemplate = cfg;

  if (!PP.configReady) return;

  if (!firebase.apps.length) firebase.initializeApp(cfg);
  PP.auth = firebase.auth();
  PP.db = firebase.firestore();
  PP.fs = firebase.firestore.FieldValue;
  PP.Timestamp = firebase.firestore.Timestamp;
  PP.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(function () {});
})();

/* == Folio.store ==
   Thin wrapper over localStorage/sessionStorage. Every access is wrapped in
   try/catch, so private mode, blocked storage or file:// never throws. */
(function (Folio) {
  'use strict';

  function get(key, session) {
    try {
      var s = session ? window.sessionStorage : window.localStorage;
      return s.getItem(key);
    } catch (e) { return null; }
  }
  function set(key, value, session) {
    try {
      var s = session ? window.sessionStorage : window.localStorage;
      s.setItem(key, value);
      return true;
    } catch (e) { return false; }
  }
  function remove(key, session) {
    try {
      var s = session ? window.sessionStorage : window.localStorage;
      s.removeItem(key);
      return true;
    } catch (e) { return false; }
  }

  Folio.store = {
    get: function (k) { return get(k, false); },
    set: function (k, v) { return set(k, v, false); },
    remove: function (k) { return remove(k, false); },
    session: {
      get: function (k) { return get(k, true); },
      set: function (k, v) { return set(k, v, true); },
      remove: function (k) { return remove(k, true); }
    }
  };
})(window.Folio = window.Folio || {});

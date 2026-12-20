/* Instructor authentication only. Google exchange and private storage are injected. */
var InstructorAuth = (function () {
  'use strict';
  var REDIRECT = 'https://robertvandermolen.github.io/game/admin/';
  var TOKEN = /^[A-Za-z0-9_-]{43}$/;
  var HASH = /^[0-9a-f]{64}$/;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  var SUBJECT = /^[A-Za-z0-9_-]{1,255}$/;
  var SESSION_MS = 45 * 60 * 1000;
  var IDLE_MS = 15 * 60 * 1000;
  var CHALLENGE_MS = 5 * 60 * 1000;
  var SAFE = {};

  function fail(code, message) {
    var error = new Error(message);
    error.authErrorTag = SAFE;
    error.authCode = code;
    error.code = code;
    error.retryable = code === 'BUSY' || code === 'UNAVAILABLE';
    throw error;
  }
  function isKnownError(error) { return !!error && error.authErrorTag === SAFE; }
  function object(value) { return value !== null && Object.prototype.toString.call(value) === '[object Object]'; }
  function equal(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    var result = a.length ^ b.length;
    for (var i = 0; i < Math.max(a.length, b.length); i += 1) result |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return result === 0;
  }
  function iso(time) { return new Date(time).toISOString(); }
  function email(value) { return typeof value === 'string' ? value.trim().toLowerCase() : ''; }
  function base64FromHex(hex) {
    var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', output = '';
    for (var i = 0; i < hex.length; i += 6) {
      var part = hex.slice(i, i + 6), count = part.length / 2, bits = parseInt(part, 16) * Math.pow(256, 3 - count);
      output += alphabet[(bits >>> 18) & 63] + alphabet[(bits >>> 12) & 63];
      if (count > 1) output += alphabet[(bits >>> 6) & 63];
      if (count > 2) output += alphabet[bits & 63];
    }
    return output;
  }
  function trustedClaims(token) {
    // This parser is ONLY used on an id_token returned directly by the injected
    // server-to-Google HTTPS code exchange. It does not verify browser JWTs.
    if (typeof token !== 'string' || token.length > 12000) fail('AUTH', 'Google sign-in could not be verified.');
    var parts = token.split('.');
    if (parts.length !== 3 || parts.some(function (part) { return !/^[A-Za-z0-9_-]+$/.test(part); })) fail('AUTH', 'Google sign-in could not be verified.');
    var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    var bits = 0, count = 0, encoded = '';
    for (var i = 0; i < parts[1].length; i += 1) {
      bits = (bits << 6) | alphabet.indexOf(parts[1][i]); count += 6;
      if (count >= 8) {
        count -= 8;
        encoded += '%' + ('0' + ((bits >>> count) & 255).toString(16)).slice(-2);
      }
    }
    try {
      var claims = JSON.parse(decodeURIComponent(encoded));
      if (!object(claims)) fail('AUTH', 'Google sign-in could not be verified.');
      return claims;
    } catch (error) { fail('AUTH', 'Google sign-in could not be verified.'); }
  }

  function createService(dependencies) {
    var config = dependencies.config || {};
    function now() {
      var value = Date.parse(dependencies.now());
      if (!Number.isFinite(value)) fail('UNAVAILABLE', 'Instructor sign-in is temporarily unavailable.');
      return value;
    }
    function digest(value) {
      var hashed = dependencies.hash(value);
      if (typeof hashed !== 'string' || !HASH.test(hashed)) fail('UNAVAILABLE', 'Instructor sign-in is temporarily unavailable.');
      return hashed;
    }
    function keyConfigured() { return typeof config.adminTokenHash === 'string' && HASH.test(config.adminTokenHash) && typeof dependencies.isStudentCodeHash === 'function'; }
    function requireMasterKey(token) {
      if (!keyConfigured()) fail('NOT_CONFIGURED', 'Instructor key sign-in is not configured.');
      if (typeof token !== 'string' || !TOKEN.test(token)) fail('AUTH', 'Instructor access could not be verified.');
      var tokenHash = digest(token);
      if (!equal(tokenHash, config.adminTokenHash) || dependencies.isStudentCodeHash(tokenHash) !== false) fail('AUTH', 'Instructor access could not be verified.');
    }
    function googleConfigured() {
      return typeof config.clientId === 'string' && /^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(config.clientId) &&
        typeof config.clientSecret === 'string' && config.clientSecret.length >= 16 && config.clientSecret.length <= 200 &&
        config.redirectUri === REDIRECT &&
        ((typeof config.allowedSub === 'string' && SUBJECT.test(config.allowedSub)) || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email(config.allowedEmail))) &&
        typeof dependencies.exchangeCode === 'function';
    }
    function guarded(operation) {
      try {
        if (!dependencies.lock || !dependencies.lock.tryLock(3000)) fail('BUSY', 'Instructor sign-in is busy. Try again shortly.');
        try { return operation(); } finally { dependencies.lock.releaseLock(); }
      } catch (error) {
        if (isKnownError(error)) throw error;
        fail('UNAVAILABLE', 'Instructor sign-in is temporarily unavailable.');
      }
    }
    function throttle(action) {
      if (dependencies.throttle && dependencies.throttle('instructor-auth:' + action) === false) fail('BUSY', 'Too many sign-in attempts. Try again shortly.');
    }
    function state(time) {
      var raw = dependencies.readState();
      if (raw == null) raw = { schemaVersion: 1, pinnedSub: null, challenges: [], sessions: [] };
      if (!object(raw) || raw.schemaVersion !== 1 || !Array.isArray(raw.challenges) || !Array.isArray(raw.sessions) ||
          raw.challenges.length > 8 || raw.sessions.length > 8 || !(raw.pinnedSub === null || (typeof raw.pinnedSub === 'string' && SUBJECT.test(raw.pinnedSub)))) fail('UNAVAILABLE', 'Instructor sign-in storage needs attention.');
      var cloned = JSON.parse(JSON.stringify(raw));
      cloned.challenges.forEach(function (item) {
        if (!object(item) || !TOKEN.test(item.id) || !HASH.test(item.stateHash) || !HASH.test(item.verifierHash) || !HASH.test(item.nonceHash) ||
            !Number.isFinite(item.createdAt) || !Number.isFinite(item.expiresAt) || item.expiresAt - item.createdAt !== CHALLENGE_MS) fail('UNAVAILABLE', 'Instructor sign-in storage needs attention.');
      });
      cloned.sessions.forEach(function (item) {
        if (!object(item) || !HASH.test(item.tokenHash) || !HASH.test(item.bindingHash) || ['google', 'key'].indexOf(item.method) === -1 ||
            !Number.isFinite(item.issuedAt) || !Number.isFinite(item.lastSeenAt) || !Number.isFinite(item.expiresAt) ||
            item.expiresAt <= item.issuedAt || item.expiresAt - item.issuedAt > SESSION_MS || item.lastSeenAt < item.issuedAt || item.lastSeenAt > item.expiresAt) fail('UNAVAILABLE', 'Instructor sign-in storage needs attention.');
      });
      cloned.challenges = cloned.challenges.filter(function (item) { return item.expiresAt > time; });
      cloned.sessions = cloned.sessions.filter(function (item) { return item.expiresAt > time && time - item.lastSeenAt < IDLE_MS; });
      return cloned;
    }
    function persist(value) {
      if (JSON.stringify(value).length > 8500) fail('UNAVAILABLE', 'Instructor sign-in storage is full.');
      dependencies.writeState(value);
      if (dependencies.flush) dependencies.flush();
    }
    function fresh(used) {
      for (var attempt = 0; attempt < 5; attempt += 1) {
        var value = dependencies.newToken();
        if (typeof value === 'string' && TOKEN.test(value) && used.indexOf(digest(value)) === -1) return value;
      }
      fail('UNAVAILABLE', 'Instructor sign-in is temporarily unavailable.');
    }
    function event(type, method, requestId, time) {
      if (dependencies.recordAuthEvent) dependencies.recordAuthEvent({ type: type, actorId: 'owner', method: method, requestId: requestId, at: iso(time) });
    }
    function binding(value, method) {
      if (method === 'key') return keyConfigured() ? digest('key:' + config.adminTokenHash) : null;
      var subject = config.allowedSub || value.pinnedSub;
      return googleConfigured() && subject ? digest('google:' + config.clientId + ':' + subject) : null;
    }
    function session(value, method, time, requestId, tokenExpiry) {
      var token = fresh(value.sessions.map(function (entry) { return entry.tokenHash; }));
      var expires = Math.min(time + SESSION_MS, tokenExpiry || Infinity);
      value.sessions.push({ tokenHash: digest(token), bindingHash: binding(value, method), method: method, issuedAt: time, lastSeenAt: time, expiresAt: expires });
      value.sessions = value.sessions.slice(-8);
      persist(value);
      event('instructor.login', method, requestId, time);
      return { sessionToken: token, expiresAt: iso(expires), method: method };
    }
    function fields(request, extra, optional) {
      var required = ['apiVersion', 'action', 'requestId'].concat(extra), allowed = required.concat(optional || []);
      if (!object(request) || request.apiVersion !== 1 || typeof request.requestId !== 'string' || !UUID.test(request.requestId) ||
          required.some(function (key) { return !Object.prototype.hasOwnProperty.call(request, key); }) ||
          Object.keys(request).some(function (key) { return allowed.indexOf(key) === -1; })) fail('VALIDATION', 'Use a supported instructor sign-in request.');
    }
    function verifySession(token, value, time) {
      if (typeof token !== 'string' || !TOKEN.test(token)) fail('AUTH', 'Sign in as the instructor.');
      var tokenHash = digest(token);
      var found = value.sessions.filter(function (item) { return equal(item.tokenHash, tokenHash); })[0];
      if (!found) fail('AUTH_EXPIRED', 'Your instructor session ended. Sign in again.');
      if (!equal(found.bindingHash, binding(value, found.method))) fail('AUTH_EXPIRED', 'Instructor access changed. Sign in again.');
      // Only an authenticated request updates activity; the original deadline
      // remains fixed. Avoid writing for every read within the same minute.
      if (time - found.lastSeenAt >= 60000) { found.lastSeenAt = time; persist(value); }
      return { actorId: 'owner', method: found.method, issuedAt: iso(found.issuedAt), expiresAt: iso(found.expiresAt) };
    }
    function dispatch(request) {
      var actions = {
        'admin.auth.info': [], 'admin.auth.start': ['state', 'verifierHash'],
        'admin.auth.finish': ['challengeId', 'state', 'verifier', 'code'],
        'admin.auth.login': ['adminToken'], 'admin.auth.logout': ['sessionToken'], 'admin.auth.session': ['sessionToken'],
        'admin.auth.setupGoogle': ['adminToken', 'clientId', 'clientSecret', 'ownerEmail']
      };
      if (!object(request) || !Object.prototype.hasOwnProperty.call(actions, request.action)) fail('VALIDATION', 'Use a supported instructor sign-in request.');
      fields(request, actions[request.action], request.action === 'admin.auth.start' ? ['silent', 'switchAccount'] : []);
      return guarded(function () {
        var time = now();
        if (request.action === 'admin.auth.info') {
          var info = { googleConfigured: googleConfigured(), keyConfigured: keyConfigured(), sessionMinutes: SESSION_MS / 60000 };
          if (info.googleConfigured) { info.clientId = config.clientId; info.redirectUri = REDIRECT; }
          return info;
        }
        throttle(request.action);
        if (request.action === 'admin.auth.setupGoogle') {
          // One-time private bootstrap only; no browser dashboard control and no
          // credential-bearing receipt, event, auth-state or game journal.
          requireMasterKey(request.adminToken);
          if (googleConfigured() || config.googleSetupDone === true || config.googleSetupDone === 'true') fail('ALREADY_CONFIGURED', 'Google instructor sign-in is already configured.');
          if (typeof request.clientId !== 'string' || !/^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(request.clientId) ||
              typeof request.clientSecret !== 'string' || request.clientSecret.length < 16 || request.clientSecret.length > 200 || !/^[\x21-\x7e]+$/.test(request.clientSecret) ||
              typeof request.ownerEmail !== 'string' || request.ownerEmail.length > 254 || !/^[a-z0-9][a-z0-9.+_-]{0,63}@gmail\.com$/.test(email(request.ownerEmail))) fail('VALIDATION', 'Use the Google web client credentials and the authorized owner Gmail account.');
          if (typeof dependencies.configureGoogle !== 'function') fail('NOT_CONFIGURED', 'Private Google setup is unavailable.');
          // The adapter MUST recheck its current private setup marker under the
          // same held lock: this config snapshot may precede another request.
          if (dependencies.configureGoogle({ clientId: request.clientId, clientSecret: request.clientSecret, ownerEmail: email(request.ownerEmail) }) === false) fail('ALREADY_CONFIGURED', 'Google instructor sign-in is already configured.');
          config.clientId = request.clientId; config.clientSecret = request.clientSecret; config.allowedEmail = email(request.ownerEmail);
          config.redirectUri = REDIRECT; config.googleSetupDone = true;
          event('instructor.auth-configured', 'key', request.requestId, time);
          return { configured: true };
        }
        var value = state(time);
        if (request.action === 'admin.auth.start') {
          if (!googleConfigured()) fail('NOT_CONFIGURED', 'Google instructor sign-in is not configured.');
          if (typeof request.state !== 'string' || !TOKEN.test(request.state) || typeof request.verifierHash !== 'string' || !HASH.test(request.verifierHash) ||
              (Object.prototype.hasOwnProperty.call(request, 'silent') && typeof request.silent !== 'boolean') ||
              (Object.prototype.hasOwnProperty.call(request, 'switchAccount') && typeof request.switchAccount !== 'boolean') ||
              (request.silent === true && request.switchAccount === true)) fail('VALIDATION', 'Start a fresh Google sign-in.');
          var id = fresh(value.challenges.map(function (item) { return digest(item.id); }));
          var nonce = fresh([digest(id)]);
          value.challenges.push({ id: id, stateHash: digest(request.state), verifierHash: request.verifierHash, nonceHash: digest(nonce), createdAt: time, expiresAt: time + CHALLENGE_MS });
          value.challenges = value.challenges.slice(-8);
          persist(value);
          var params = { client_id: config.clientId, redirect_uri: REDIRECT, response_type: 'code', scope: 'openid email',
            state: request.state, nonce: nonce, code_challenge: base64FromHex(request.verifierHash), code_challenge_method: 'S256',
            access_type: 'online' };
          // Let Google reuse the browser's signed-in account normally. A
          // single silent attempt can ask whether interaction is unnecessary.
          if (request.silent === true) params.prompt = 'none';
          else if (request.switchAccount === true) params.prompt = 'select_account';
          var query = Object.keys(params).map(function (key) { return encodeURIComponent(key) + '=' + encodeURIComponent(params[key]); }).join('&');
          return { challengeId: id, authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?' + query, expiresAt: iso(time + CHALLENGE_MS) };
        }
        if (request.action === 'admin.auth.finish') {
          if (!googleConfigured()) fail('NOT_CONFIGURED', 'Google instructor sign-in is not configured.');
          if ([request.challengeId, request.state, request.verifier].some(function (token) { return typeof token !== 'string' || !TOKEN.test(token); }) ||
              typeof request.code !== 'string' || request.code.length < 1 || request.code.length > 2048 || !/^[\x21-\x7e]+$/.test(request.code)) fail('VALIDATION', 'Start a fresh Google sign-in.');
          var challenge = value.challenges.filter(function (item) { return equal(item.id, request.challengeId); })[0];
          if (!challenge || !equal(challenge.stateHash, digest(request.state)) || !equal(challenge.verifierHash, digest(request.verifier))) fail('AUTH', 'Google sign-in expired or did not match this browser. Sign in again.');
          // Consume before exchanging: Google codes and our browser challenge are
          // single-use. An uncertain exchange requires a fresh sign-in.
          value.challenges = value.challenges.filter(function (item) { return item.id !== challenge.id; });
          persist(value);
          var response;
          try {
            response = dependencies.exchangeCode({ code: request.code, clientId: config.clientId, clientSecret: config.clientSecret, redirectUri: REDIRECT, codeVerifier: request.verifier });
          } catch (error) { fail('AUTH', 'Google sign-in could not be verified. Sign in again.'); }
          if (!object(response) || response.token_type !== 'Bearer' || typeof response.id_token !== 'string') fail('AUTH', 'Google sign-in could not be verified. Sign in again.');
          time = now();
          if (challenge.expiresAt <= time) fail('AUTH', 'Google sign-in expired. Sign in again.');
          var claims = trustedClaims(response.id_token);
          var seconds = Math.floor(time / 1000);
          if (['accounts.google.com', 'https://accounts.google.com'].indexOf(claims.iss) === -1 || claims.aud !== config.clientId ||
              (claims.azp !== undefined && claims.azp !== config.clientId) || typeof claims.sub !== 'string' || !SUBJECT.test(claims.sub) ||
              !Number.isSafeInteger(claims.exp) || !Number.isSafeInteger(claims.iat) || claims.exp <= seconds || claims.iat > seconds + 60 ||
              claims.iat < Math.floor(challenge.createdAt / 1000) - 60 || claims.exp <= claims.iat ||
              typeof claims.nonce !== 'string' || !equal(challenge.nonceHash, digest(claims.nonce))) fail('AUTH', 'Google sign-in could not be verified. Sign in again.');
          var pinned = config.allowedSub || value.pinnedSub;
          if (pinned) {
            if (!equal(pinned, claims.sub)) fail('AUTH', 'This Google account does not have instructor access.');
          } else {
            var verified = claims.email_verified === true || claims.email_verified === 'true';
            var authoritative = /@gmail\.com$/.test(email(claims.email)) || (typeof claims.hd === 'string' && claims.hd.length > 0);
            if (!verified || !authoritative || !email(config.allowedEmail) || !equal(email(config.allowedEmail), email(claims.email))) fail('AUTH', 'This Google account does not have instructor access.');
            value.pinnedSub = claims.sub;
            if (dependencies.pinSubject) dependencies.pinSubject(claims.sub);
          }
          return session(value, 'google', time, request.requestId, claims.exp * 1000);
        }
        if (request.action === 'admin.auth.login') {
          requireMasterKey(request.adminToken);
          return session(value, 'key', time, request.requestId);
        }
        if (request.action === 'admin.auth.session') return verifySession(request.sessionToken, value, time);
        if (typeof request.sessionToken !== 'string' || !TOKEN.test(request.sessionToken)) fail('AUTH', 'Instructor access could not be verified.');
        var sessionHash = digest(request.sessionToken);
        var existing = value.sessions.filter(function (item) { return equal(item.tokenHash, sessionHash); })[0];
        value.sessions = value.sessions.filter(function (item) { return !equal(item.tokenHash, sessionHash); });
        persist(value);
        if (existing) event('instructor.logout', existing.method, request.requestId, time);
        return { loggedOut: true };
      });
    }
    function authenticate(token) {
      return guarded(function () {
        var time = now();
        return verifySession(token, state(time), time);
      });
    }
    function handle(request) {
      var requestId = object(request) && typeof request.requestId === 'string' && UUID.test(request.requestId) ? request.requestId : null;
      try { return { ok: true, apiVersion: 1, requestId: requestId, data: dispatch(request) }; }
      catch (error) {
        var known = isKnownError(error);
        return { ok: false, apiVersion: 1, requestId: requestId, error: { code: known ? error.authCode : 'UNAVAILABLE',
          message: known ? error.message : 'Instructor sign-in is temporarily unavailable.', retryable: known ? error.retryable : true } };
      }
    }
    return { handle: handle, authenticate: authenticate };
  }
  return { createService: createService, isKnownError: isKnownError };
}());
if (typeof module !== 'undefined' && module.exports) module.exports = InstructorAuth;

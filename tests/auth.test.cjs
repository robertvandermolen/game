const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Auth = require('../backend/apps_script/Auth.gs');

const hash = value => crypto.createHash('sha256').update(value, 'utf8').digest('hex');
const random = () => crypto.randomBytes(32).toString('base64url');
const clone = value => JSON.parse(JSON.stringify(value));
const MASTER = 'A'.repeat(43), STUDENT = 'B'.repeat(43);
const CLIENT = '123456789012-private_auth_fixture.apps.googleusercontent.com';
const SECRET = 'GOCSPX-private-fixture-only';
const REDIRECT = 'https://robertvandermolen.github.io/game/admin/';
const SUB = '111111111111111111111';
function jwt(claims) {
  return Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url') + '.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.serverTrustedTestSignature';
}
function fixture(overrides = {}) {
  let held = false, time = Date.parse('2026-12-19T12:00:00.000Z'), stored = null, writes = 0;
  const calls = [], events = [], pins = [];
  let claimsChange = () => {}, responseChange = value => value;
  const config = { clientId: CLIENT, clientSecret: SECRET, redirectUri: REDIRECT, allowedEmail: 'owner-fixture@gmail.com', allowedSub: '', adminTokenHash: hash(MASTER), ...overrides };
  const dependencies = {
    config, hash, newToken: random, now: () => new Date(time).toISOString(),
    lock: { tryLock() { if (held) return false; held = true; return true; }, releaseLock() { held = false; } },
    readState: () => clone(stored),
    writeState(value) { assert.equal(held, true); stored = clone(value); writes += 1; },
    isStudentCodeHash: value => value === hash(STUDENT),
    pinSubject: value => pins.push(value), recordAuthEvent: event => events.push(event),
    exchangeCode(args) {
      assert.equal(held, true);
      calls.push(args);
      const last = calls.authorization;
      const claims = { iss: 'https://accounts.google.com', aud: CLIENT, azp: CLIENT, sub: SUB, nonce: last.searchParams.get('nonce'),
        email: 'owner-fixture@gmail.com', email_verified: true, iat: Math.floor(time / 1000), exp: Math.floor(time / 1000) + 3600 };
      claimsChange(claims);
      return responseChange({ token_type: 'Bearer', id_token: jwt(claims), access_token: 'not-persisted-test-token' });
    }
  };
  const service = Auth.createService(dependencies);
  const request = (action, fields = {}) => ({ apiVersion: 1, action, requestId: crypto.randomUUID(), ...fields });
  function send(action, fields = {}) { return service.handle(request(action, fields)); }
  function start() {
    const state = random(), verifier = random();
    const result = send('admin.auth.start', { state, verifierHash: hash(verifier) });
    assert.equal(result.ok, true);
    calls.authorization = new URL(result.data.authorizationUrl);
    return { challengeId: result.data.challengeId, state, verifier, code: '4/fixture-one-time-code' };
  }
  function googleLogin() {
    const result = send('admin.auth.finish', start());
    assert.equal(result.ok, true);
    return result.data;
  }
  return { service, dependencies, config, send, request, start, googleLogin, calls, events, pins,
    get stored() { return stored && clone(stored); }, get writes() { return writes; },
    get locked() { return held; }, advance: milliseconds => { time += milliseconds; },
    changeClaims: fn => { claimsChange = fn; }, changeResponse: fn => { responseChange = fn; },
    replaceStored: value => { stored = value; } };
}
function known(code, operation) { assert.throws(operation, error => Auth.isKnownError(error) && error.authCode === code && error.code === code); }

test('public auth readiness reveals no owner, secret, master key or auth state', () => {
  const f = fixture();
  const response = f.send('admin.auth.info');
  assert.equal(response.ok, true);
  assert.deepEqual(response.data, { googleConfigured: true, keyConfigured: false, sessionMinutes: 45, clientId: CLIENT, redirectUri: REDIRECT });
  for (const secret of [SECRET, MASTER, 'owner-fixture@gmail.com', SUB]) assert.equal(JSON.stringify(response).includes(secret), false);
  assert.equal(f.writes, 0);
  assert.equal(f.locked, false);
  const noGoogle = fixture({ clientId: '', allowedEmail: '' });
  assert.deepEqual(noGoogle.send('admin.auth.info').data, { googleConfigured: false, keyConfigured: false, sessionMinutes: 45 });
  assert.equal(noGoogle.send('admin.auth.start', { state: random(), verifierHash: hash(random()) }).error.code, 'NOT_CONFIGURED');
});

test('Google start binds a single-use five-minute challenge to state, nonce and S256 browser verifier', () => {
  const f = fixture(), finish = f.start();
  const url = f.calls.authorization;
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(url.searchParams.get('client_id'), CLIENT);
  assert.equal(url.searchParams.get('redirect_uri'), REDIRECT);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('scope'), 'openid email');
  assert.equal(url.searchParams.get('access_type'), 'online');
  assert.equal(url.searchParams.has('prompt'), false, 'normal sign-in can reuse the active Google account');
  assert.equal(url.searchParams.get('state'), finish.state);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('code_challenge'), crypto.createHash('sha256').update(finish.verifier).digest('base64url'));
  const state = f.stored;
  assert.equal(state.challenges.length, 1);
  assert.equal(state.challenges[0].expiresAt - state.challenges[0].createdAt, 5 * 60000);
  for (const plaintext of [finish.state, finish.verifier, url.searchParams.get('nonce'), SECRET, MASTER]) assert.equal(JSON.stringify(state).includes(plaintext), false);
});

test('silent Google authorization remains bound to the same verifier and owner-only finish checks', () => {
  const f = fixture(), state = random(), verifier = random();
  const response = f.send('admin.auth.start', { state, verifierHash: hash(verifier), silent: true });
  assert.equal(response.ok, true);
  const url = f.calls.authorization = new URL(response.data.authorizationUrl);
  assert.equal(url.searchParams.get('prompt'), 'none');
  assert.equal(url.searchParams.get('state'), state);
  assert.equal(url.searchParams.get('code_challenge'), crypto.createHash('sha256').update(verifier).digest('base64url'));
  f.changeClaims(claims => { claims.email = 'another-instructor@gmail.com'; claims.sub = 'different-google-subject'; });
  assert.equal(f.send('admin.auth.finish', { challengeId: response.data.challengeId, state, verifier, code: '4/fixture-silent-code' }).error.code, 'AUTH');
  assert.equal(f.stored.sessions.length, 0);
  for (const silent of ['true', 1, null, {}]) assert.equal(f.send('admin.auth.start', { state: random(), verifierHash: hash(random()), silent }).error.code, 'VALIDATION');
  const selected = f.send('admin.auth.start', { state: random(), verifierHash: hash(random()), switchAccount: true });
  assert.equal(selected.ok, true);
  assert.equal(new URL(selected.data.authorizationUrl).searchParams.get('prompt'), 'select_account');
  assert.equal(f.send('admin.auth.start', { state: random(), verifierHash: hash(random()), silent: true, switchAccount: true }).error.code, 'VALIDATION');
});

test('trusted Google code exchange pins only the privately allowed owner and creates a bounded opaque session', () => {
  const f = fixture(), finish = f.start();
  const result = f.send('admin.auth.finish', finish);
  assert.equal(result.ok, true);
  assert.equal(result.data.method, 'google');
  assert.match(result.data.sessionToken, /^[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(f.calls[0], { code: finish.code, clientId: CLIENT, clientSecret: SECRET, redirectUri: REDIRECT, codeVerifier: finish.verifier });
  assert.deepEqual(f.pins, [SUB]);
  assert.equal(f.stored.pinnedSub, SUB);
  assert.equal(f.stored.challenges.length, 0);
  assert.equal(f.stored.sessions.length, 1);
  const serialized = JSON.stringify(f.stored);
  for (const plaintext of [result.data.sessionToken, SECRET, MASTER, finish.code, finish.verifier, 'owner-fixture@gmail.com', 'not-persisted-test-token']) assert.equal(serialized.includes(plaintext), false);
  const identity = f.service.authenticate(result.data.sessionToken);
  assert.deepEqual(identity, { actorId: 'owner', method: 'google', issuedAt: '2026-12-19T12:00:00.000Z', expiresAt: '2026-12-19T12:45:00.000Z' });
  assert.equal(f.events[0].type, 'instructor.login');
  assert.equal(JSON.stringify(f.events).includes(SUB), false);
  assert.equal(JSON.stringify(f.events).includes('owner-fixture@gmail.com'), false);
  assert.equal(f.send('admin.auth.finish', finish).error.code, 'AUTH');
  assert.equal(f.calls.length, 1, 'A browser challenge cannot exchange two codes');
});

test('mismatched state or verifier and expired challenges never call Google', () => {
  for (const field of ['state', 'verifier', 'challengeId']) {
    const f = fixture(), finish = f.start(); finish[field] = random();
    assert.equal(f.send('admin.auth.finish', finish).error.code, 'AUTH');
    assert.equal(f.calls.length, 0);
  }
  const f = fixture(), finish = f.start(); f.advance(5 * 60000);
  assert.equal(f.send('admin.auth.finish', finish).error.code, 'AUTH');
  assert.equal(f.calls.length, 0);
});

test('issuer, audience, presenter, subject, nonce and token time claims fail closed', () => {
  for (const mutate of [
    c => { c.iss = 'https://attacker.invalid'; }, c => { c.aud = 'another-client'; }, c => { c.azp = 'another-client'; },
    c => { c.sub = 'another-owner'; }, c => { c.sub = null; }, c => { c.nonce = random(); },
    c => { delete c.nonce; }, c => { c.exp -= 4000; }, c => { c.iat += 61; }, c => { c.iat -= 120; },
    c => { c.exp = '9999999999'; }, c => { c.iat = '1'; }, c => { c.email_verified = false; },
    c => { c.email = 'someone-else@gmail.com'; }
  ]) {
    const f = fixture({ allowedSub: SUB }), finish = f.start();
    // Email changes do not change a previously pinned Google identity.
    if (mutate.toString().includes('email')) f.config.allowedSub = '';
    f.changeClaims(mutate);
    const result = f.send('admin.auth.finish', finish);
    assert.equal(result.ok, false);
    assert.equal(result.error.code, 'AUTH');
    assert.equal(f.stored.sessions.length, 0);
    assert.equal(f.stored.challenges.length, 0);
    assert.equal(f.send('admin.auth.finish', finish).error.code, 'AUTH');
  }
});

test('first-use email binding requires Google authority; pinned subjects survive email changes', () => {
  const thirdParty = fixture({ allowedEmail: 'owner@thirdparty.example' }), badFinish = thirdParty.start();
  thirdParty.changeClaims(c => { c.email = 'owner@thirdparty.example'; });
  assert.equal(thirdParty.send('admin.auth.finish', badFinish).error.code, 'AUTH');
  const workspace = fixture({ allowedEmail: 'owner@college.example' }), goodFinish = workspace.start();
  workspace.changeClaims(c => { c.email = 'owner@college.example'; c.hd = 'college.example'; });
  assert.equal(workspace.send('admin.auth.finish', goodFinish).ok, true);
  const pinned = fixture({ allowedSub: SUB }), finish = pinned.start();
  pinned.changeClaims(c => { c.email = 'changed@example.org'; c.email_verified = false; });
  assert.equal(pinned.send('admin.auth.finish', finish).ok, true);
});

test('Google-only dashboard sign-in rejects all codes and never issues a key session', () => {
  for (const overrides of [{}, { clientId: '', clientSecret: '', allowedEmail: '' }, { adminTokenHash: hash(STUDENT) }]) {
    const f = fixture(overrides);
    let reads = 0;
    f.dependencies.readState = () => { reads += 1; return null; };
    assert.equal(f.send('admin.auth.info').data.keyConfigured, false);
    for (const adminToken of [MASTER, STUDENT, random(), '', 'short', null, 123, {}]) {
      const response = f.send('admin.auth.login', { adminToken });
      assert.equal(response.ok, false);
      assert.equal(response.error.code, 'AUTH');
      assert.equal(response.data, undefined);
    }
    assert.equal(reads, 0, 'Rejected code sign-ins never read private auth or game state');
    assert.equal(f.writes, 0);
    assert.equal(f.stored, null);
    assert.equal(f.events.length, 0);
    assert.equal(f.calls.length, 0);
    assert.equal(f.locked, false);
  }
});

test('Google-only authorization rejects stored key sessions while preserving valid Google sessions', () => {
  const f = fixture(), google = f.googleLogin(), keyToken = random();
  const previous = f.stored, issuedAt = Date.parse('2026-12-19T12:00:00.000Z');
  previous.sessions.push({ tokenHash: hash(keyToken), bindingHash: hash('key:' + f.config.adminTokenHash), method: 'key',
    issuedAt, lastSeenAt: issuedAt, expiresAt: issuedAt + 45 * 60000 });
  f.replaceStored(previous);
  const writes = f.writes;
  known('AUTH_EXPIRED', () => f.service.authenticate(keyToken));
  assert.equal(f.send('admin.auth.session', { sessionToken: keyToken }).error.code, 'AUTH_EXPIRED');
  assert.equal(f.writes, writes, 'Rejected key sessions cannot refresh their activity');
  assert.deepEqual(f.stored, previous, 'Old auth state remains parseable without rewriting it');
  assert.equal(f.service.authenticate(google.sessionToken).method, 'google');
  assert.equal(f.send('admin.auth.session', { sessionToken: google.sessionToken }).data.method, 'google');
  assert.equal(f.send('admin.auth.info').data.googleConfigured, true);
  assert.equal(f.send('admin.auth.login', { adminToken: MASTER }).error.code, 'AUTH');
  assert.deepEqual(f.stored, previous, 'A code cannot add a replacement key session');
  assert.equal(f.events.filter(event => event.type === 'instructor.login').length, 1);
  assert.equal(f.locked, false);
});

test('idle and absolute expiration are enforced server side even while the page remains open', () => {
  const idle = fixture(), a = idle.googleLogin();
  idle.advance(15 * 60000);
  known('AUTH_EXPIRED', () => idle.service.authenticate(a.sessionToken));
  const active = fixture(), b = active.googleLogin();
  for (let count = 0; count < 4; count++) { active.advance(10 * 60000); assert.equal(active.service.authenticate(b.sessionToken).actorId, 'owner'); }
  active.advance(5 * 60000);
  known('AUTH_EXPIRED', () => active.service.authenticate(b.sessionToken));
  const deadline = fixture(), finish = deadline.start();
  deadline.changeClaims(c => { c.exp = c.iat + 120; });
  const short = deadline.send('admin.auth.finish', finish).data;
  assert.equal(short.expiresAt, '2026-12-19T12:02:00.000Z');
  deadline.advance(120000);
  known('AUTH_EXPIRED', () => deadline.service.authenticate(short.sessionToken));
});

test('lightweight session checks authorize the current token without extending its deadline or issuing credentials', () => {
  const f = fixture(), login = f.googleLogin();
  const original = clone(f.stored.sessions[0]);
  f.advance(10 * 60000);
  const response = f.send('admin.auth.session', { sessionToken: login.sessionToken });
  assert.equal(response.ok, true);
  assert.deepEqual(response.data, { actorId: 'owner', method: 'google', issuedAt: '2026-12-19T12:00:00.000Z', expiresAt: login.expiresAt });
  assert.equal(f.stored.sessions[0].tokenHash, original.tokenHash);
  assert.equal(f.stored.sessions[0].expiresAt, original.expiresAt);
  assert.equal(f.stored.sessions[0].lastSeenAt, original.lastSeenAt + 10 * 60000);
  assert.equal(f.events.length, 1, 'verification neither logs in nor creates an instructor auth event');
  assert.equal(JSON.stringify(response).includes(login.sessionToken), false);
  f.config.allowedSub = 'another-subject';
  assert.equal(f.send('admin.auth.session', { sessionToken: login.sessionToken }).error.code, 'AUTH_EXPIRED');
  assert.equal(f.send('admin.auth.session', { sessionToken: STUDENT }).error.code, 'AUTH_EXPIRED');
  const idle = fixture(), idleLogin = idle.googleLogin();
  idle.advance(15 * 60000);
  assert.equal(idle.send('admin.auth.session', { sessionToken: idleLogin.sessionToken }).error.code, 'AUTH_EXPIRED');
});

test('logout revokes server authority, is safely repeatable and does not change game data', () => {
  const f = fixture(), login = f.googleLogin();
  assert.equal(f.send('admin.auth.logout', { sessionToken: login.sessionToken }).data.loggedOut, true);
  known('AUTH_EXPIRED', () => f.service.authenticate(login.sessionToken));
  assert.equal(f.send('admin.auth.logout', { sessionToken: login.sessionToken }).data.loggedOut, true);
  assert.equal(f.events.filter(e => e.type === 'instructor.logout').length, 1);
  assert.equal(Object.keys(f.stored).includes('rows'), false);
});

test('private bootstrap key changes preserve Google sessions while Google client and owner changes revoke them', () => {
  const key = fixture(), a = key.googleLogin();
  key.config.adminTokenHash = hash(random());
  assert.equal(key.service.authenticate(a.sessionToken).method, 'google');
  for (const change of [config => { config.clientId = '222222222222-other_client.apps.googleusercontent.com'; }, config => { config.allowedSub = 'another-subject'; }, config => { config.clientSecret = ''; }]) {
    const f = fixture(), finish = f.start();
    const session = f.send('admin.auth.finish', finish).data;
    change(f.config);
    known('AUTH_EXPIRED', () => f.service.authenticate(session.sessionToken));
  }
});

test('request allowlists reject forged JWTs, arbitrary redirects, fields, actions and malformed credentials', () => {
  const f = fixture();
  for (const request of [
    f.request('admin.auth.info', { adminToken: MASTER }), f.request('admin.auth.finish', { idToken: jwt({ sub: SUB }) }),
    f.request('admin.auth.start', { state: random(), verifierHash: hash(random()), redirectUri: 'https://attacker.invalid' }),
    { ...f.request('admin.auth.info'), apiVersion: 2 }, { ...f.request('admin.auth.info'), requestId: 'not-uuid' },
    f.request('admin.auth.unknown'), f.request('admin.list'), null
  ]) assert.equal(f.service.handle(request).error.code, 'VALIDATION');
  for (const key of ['', 'short', ' '.repeat(43), '<script>'.repeat(7)]) assert.equal(f.send('admin.auth.login', { adminToken: key }).error.code, 'AUTH');
  const wrongRedirect = fixture({ redirectUri: 'https://robertvandermolen.github.io/other/' });
  assert.equal(wrongRedirect.send('admin.auth.info').data.googleConfigured, false);
  assert.equal(f.calls.length, 0);
});

test('bounded private state fits one script property and evicts old sessions and challenges', () => {
  const f = fixture(), first = f.googleLogin();
  for (let i = 0; i < 12; i++) { f.googleLogin(); f.start(); }
  assert.equal(f.stored.sessions.length, 8);
  assert.equal(f.stored.challenges.length, 8);
  assert.ok(Buffer.byteLength(JSON.stringify(f.stored), 'utf8') < 8500);
  known('AUTH_EXPIRED', () => f.service.authenticate(first.sessionToken));
});

test('provider, storage, token generation and throttle failures are sanitized and locks are released', () => {
  const provider = fixture(), finish = provider.start();
  provider.dependencies.exchangeCode = () => { throw Error('private Google code and client secret'); };
  const result = provider.send('admin.auth.finish', finish);
  assert.equal(result.error.code, 'AUTH');
  assert.equal(JSON.stringify(result).includes('private Google'), false);
  assert.equal(provider.locked, false);
  for (const mutate of [
    d => { d.readState = () => { throw Error('private spreadsheet ID'); }; },
    d => { d.writeState = () => { throw Error('private spreadsheet ID'); }; },
    d => { d.newToken = () => 'bad'; }
  ]) {
    const f = fixture(), finish = f.start(); mutate(f.dependencies);
    const response = f.send('admin.auth.finish', finish);
    assert.equal(response.error.code, 'UNAVAILABLE');
    assert.equal(response.error.retryable, true);
    assert.equal(JSON.stringify(response).includes('private spreadsheet'), false);
    assert.equal(f.locked, false);
  }
  const f = fixture(); f.dependencies.throttle = () => false;
  assert.equal(f.send('admin.auth.start', { state: random(), verifierHash: hash(random()) }).error.code, 'BUSY');
  assert.equal(f.writes, 0);
  assert.equal(f.locked, false);
});

test('untrusted browser JWT claims never reach the trusted exchange parser and corrupt auth stores fail closed', () => {
  const f = fixture(), finish = f.start();
  const malicious = { ...finish, idToken: jwt({ sub: SUB }) };
  assert.equal(f.send('admin.auth.finish', malicious).error.code, 'VALIDATION');
  assert.equal(f.calls.length, 0);
  const before = f.stored; before.sessions = [{ tokenHash: hash('bad') }];
  f.replaceStored(before);
  assert.equal(f.send('admin.auth.start', { state: random(), verifierHash: hash(random()) }).error.code, 'UNAVAILABLE');
  assert.equal(f.locked, false);
  const invalidProvider = fixture(), request = invalidProvider.start();
  invalidProvider.changeResponse(() => ({ token_type: 'Bearer', id_token: 'not-a-jwt' }));
  assert.equal(invalidProvider.send('admin.auth.finish', request).error.code, 'AUTH');
});

test('one-time Google bootstrap requires the existing private master key and never stores or echoes its credentials', () => {
  const f = fixture({ clientId: '', clientSecret: '', allowedEmail: '' }), configured = [];
  f.dependencies.configureGoogle = value => { configured.push(clone(value)); return true; };
  const fields = { adminToken: MASTER, clientId: CLIENT, clientSecret: SECRET, ownerEmail: ' Owner-Fixture@Gmail.com ' };
  assert.equal(f.send('admin.auth.setupGoogle', { ...fields, adminToken: STUDENT }).error.code, 'AUTH');
  assert.equal(f.send('admin.auth.setupGoogle', { ...fields, adminToken: random() }).error.code, 'AUTH');
  assert.equal(configured.length, 0);
  const response = f.send('admin.auth.setupGoogle', fields);
  assert.equal(response.ok, true); assert.deepEqual(response.data, { configured: true });
  assert.deepEqual(configured, [{ clientId: CLIENT, clientSecret: SECRET, ownerEmail: 'owner-fixture@gmail.com' }]);
  assert.equal(f.writes, 0); assert.equal(f.stored, null, 'Bootstrap credentials must never enter auth state');
  assert.equal(f.send('admin.auth.info').data.googleConfigured, true);
  for (const secret of [MASTER, SECRET, 'owner-fixture@gmail.com']) {
    assert.equal(JSON.stringify(response).includes(secret), false);
    assert.equal(JSON.stringify(f.events).includes(secret), false);
  }
  assert.deepEqual(f.events.map(event => [event.type, event.method, event.actorId]), [['instructor.auth-configured', 'key', 'owner']]);
  assert.equal(f.send('admin.auth.setupGoogle', fields).error.code, 'ALREADY_CONFIGURED');
  assert.equal(configured.length, 1, 'There is no owner-change or rotation endpoint');
});

test('Google setup rejects marked, already configured, stale concurrent, malformed and throttled attempts without changing private settings', () => {
  const fields = { adminToken: MASTER, clientId: CLIENT, clientSecret: SECRET, ownerEmail: 'owner-fixture@gmail.com' };
  for (const marker of [true, 'true']) {
    const f = fixture({ clientId: '', clientSecret: '', allowedEmail: '', googleSetupDone: marker });
    f.dependencies.configureGoogle = () => { throw Error('Must not overwrite configured settings'); };
    assert.equal(f.send('admin.auth.setupGoogle', fields).error.code, 'ALREADY_CONFIGURED');
    assert.equal(f.writes, 0);
  }
  const already = fixture();
  already.dependencies.configureGoogle = () => { throw Error('Must not overwrite configured settings'); };
  assert.equal(already.send('admin.auth.setupGoogle', fields).error.code, 'ALREADY_CONFIGURED');
  const stale = fixture({ clientId: '', clientSecret: '', allowedEmail: '' });
  stale.dependencies.configureGoogle = () => false;
  assert.equal(stale.send('admin.auth.setupGoogle', fields).error.code, 'ALREADY_CONFIGURED');
  assert.equal(stale.config.clientId, ''); assert.equal(stale.events.length, 0);
  for (const change of [
    { clientId: 'not-a-web-client' }, { clientSecret: 'short' }, { clientSecret: SECRET + '\n' },
    { ownerEmail: 'someone@other.example' }, { ownerEmail: '<script>@gmail.com' }, { ownerEmail: '' }
  ]) {
    const f = fixture({ clientId: '', clientSecret: '', allowedEmail: '' });
    f.dependencies.configureGoogle = () => { throw Error('Malformed settings must not reach storage'); };
    const response = f.send('admin.auth.setupGoogle', { ...fields, ...change });
    assert.equal(response.error.code, 'VALIDATION'); assert.equal(f.writes, 0); assert.equal(f.events.length, 0);
  }
  const collision = fixture({ clientId: '', clientSecret: '', allowedEmail: '', adminTokenHash: hash(STUDENT) });
  collision.dependencies.configureGoogle = () => true;
  assert.equal(collision.send('admin.auth.setupGoogle', { ...fields, adminToken: STUDENT }).error.code, 'AUTH');
  const throttled = fixture({ clientId: '', clientSecret: '', allowedEmail: '' });
  throttled.dependencies.throttle = () => false;
  throttled.dependencies.configureGoogle = () => { throw Error('Throttled setup must not reach storage'); };
  assert.equal(throttled.send('admin.auth.setupGoogle', fields).error.code, 'BUSY');
  assert.equal(throttled.writes, 0);
});

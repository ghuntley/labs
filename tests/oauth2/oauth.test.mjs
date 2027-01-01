import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { AuthServer, callApi, makePkce, s256, sha256, base64url } from '../../games/oauth2/js/oauth.js';
import { rng } from '../../games/oauth2/js/util.js';

const CB = 'https://app.example/callback';
function setup(o = {}) {
  const rand = rng(4), as = new AuthServer({ rand, codeTtl: 60, accessTtl: 600, ...o });
  as.register('app', [CB]); as.register('other', ['https://other.example/cb']);
  const pk = makePkce(rand);
  const req = { response_type: 'code', client_id: 'app', redirect_uri: CB, scope: 'photos:read mail:send', state: 'xyz', code_challenge: pk.challenge, code_challenge_method: 'S256' };
  const code = (r = req) => as.authorize(r, 'ada', r.scope.split(' ')).params.code;
  const swap = (c, extra = {}) => as.token({ grant_type: 'authorization_code', code: c, redirect_uri: CB, client_id: 'app', code_verifier: pk.verifier, ...extra });
  const renew = (t, extra = {}) => as.token({ grant_type: 'refresh_token', refresh_token: t, client_id: 'app', ...extra });
  return { as, pk, req, code, swap, renew };
}

test('S256 matches RFC 7636 appendix B and node crypto', () => {
  assert.equal(s256('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  for (const n of [0, 1, 55, 56, 63, 64, 65, 128, 300]) {
    const s = 'a'.repeat(n), d = createHash('sha256').update(s).digest();
    assert.deepEqual(Buffer.from(sha256(s)), d);
    assert.equal(base64url([...d]), d.toString('base64url'));
  }
  assert.match(makePkce(rng(1)).verifier, /^[A-Za-z0-9\-._~]{43,128}$/);
});

test('authorization code flow echoes state and issues a scoped bearer token', () => {
  const { as, req, swap } = setup();
  const r = as.authorize(req, 'ada', ['photos:read', 'admin']);
  assert.equal(r.redirect, CB); assert.equal(r.params.state, 'xyz');
  assert.equal(callApi(as, r.params.code, 'photos:read').status, 401, 'a code is not a token');
  const t = swap(r.params.code);
  assert.equal(t.token_type, 'Bearer'); assert.equal(t.scope, 'photos:read'); assert.equal(t.expires_in, 600);
  assert.deepEqual(callApi(as, t.access_token, 'photos:read'), { status: 200, owner: 'ada' });
  assert.deepEqual(callApi(as, t.access_token, 'mail:send'), { status: 403, error: 'insufficient_scope' });
  as.now = 600;
  assert.deepEqual(callApi(as, t.access_token, 'photos:read'), { status: 401, error: 'invalid_token' });
});

test('denial, bad redirect, unknown client and response type', () => {
  const { as, req } = setup();
  const d = as.authorize(req, 'ada', null);
  assert.equal(d.params.error, 'access_denied'); assert.equal(d.params.state, 'xyz'); assert.ok(!d.params.code);
  for (const uri of [CB + '/', CB + '.evil.example', 'https://evil.example/callback']) {
    const r = as.authorize({ ...req, redirect_uri: uri }, 'ada', ['photos:read']);
    assert.ok(r.fatal && !r.redirect);
  }
  assert.ok(as.authorize({ ...req, client_id: 'nope' }, 'ada', ['photos:read']).fatal);
  assert.equal(as.authorize({ ...req, response_type: 'token' }, 'ada', ['x']).params.error, 'unsupported_response_type');
  assert.equal(as.authorize({ ...req, code_challenge_method: 'plain' }, 'ada', ['x']).params.error, 'invalid_request');
  assert.equal(as.token({ grant_type: 'password' }).error, 'unsupported_grant_type');
});

test('PKCE: a stolen code is useless without the verifier', () => {
  const { as, code, swap } = setup();
  const c = code();
  assert.equal(swap(c, { code_verifier: undefined }).error, 'invalid_grant');
  assert.equal(swap(c, { code_verifier: 'x'.repeat(43) }).error, 'invalid_grant');
  assert.equal(swap(c, { client_id: 'other' }).error, 'invalid_grant');
  assert.equal(swap(c, { redirect_uri: 'https://evil.example/cb' }).error, 'invalid_grant');
  const t = swap(c);
  assert.ok(t.access_token);
  assert.equal(swap(c, { code_verifier: undefined }).error, 'invalid_grant');
  assert.ok(as.introspect(t.access_token).active);
  const strict = setup({ requirePkce: true });
  const { code_challenge, ...bare } = strict.req;
  assert.equal(strict.as.authorize(bare, 'ada', ['photos:read']).params.error, 'invalid_request');
});

test('codes are single use and short lived; replay revokes what they bought', () => {
  const { as, code, swap } = setup();
  const c = code(), t = swap(c);
  assert.equal(swap(c).error, 'invalid_grant');
  assert.equal(as.introspect(t.access_token).active, false);
  const late = code(); as.now += 60;
  assert.equal(swap(late).error, 'invalid_grant');
});

test('refresh rotates, cannot widen scope, and reuse kills the family', () => {
  const { as, code, swap, renew } = setup();
  const t1 = swap(code());
  assert.equal(renew(t1.refresh_token, { scope: 'admin' }).error, 'invalid_scope');
  const t2 = renew(t1.refresh_token, { scope: 'photos:read' });
  assert.equal(t2.scope, 'photos:read'); assert.notEqual(t2.refresh_token, t1.refresh_token);
  assert.equal(renew(t2.refresh_token, { client_id: 'other' }).error, 'invalid_grant');
  assert.equal(renew(t1.refresh_token).error, 'invalid_grant');
  assert.equal(as.introspect(t2.access_token).active, false);
  assert.equal(renew(t2.refresh_token).error, 'invalid_grant');
});

test('revocation', () => {
  const { as, code, swap, renew } = setup();
  const t1 = swap(code());
  assert.deepEqual(as.revoke(t1.access_token), {}); assert.deepEqual(as.revoke('unknown'), {});
  assert.equal(as.introspect(t1.access_token).active, false);
  const t2 = renew(t1.refresh_token);
  as.revoke(t2.refresh_token);
  assert.equal(as.introspect(t2.access_token).active, false);
  as.now = 1e6; as.sweep();
  assert.equal(as.access.size + as.codes.size + as.refresh.size, 0);
});

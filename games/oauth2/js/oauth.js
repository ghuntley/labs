// A small, simulated OAuth 2 authorization server and resource server.
// Authorization code grant (RFC 6749 §4.1), PKCE S256 (RFC 7636), bearer
// errors (RFC 6750), revocation (RFC 7009) and refresh token rotation with
// reuse detection (RFC 9700). Every value is generated here; nothing leaves
// the page and no real credential is ever involved.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256(text) {
  const bytes = Array.from(text, c => c.charCodeAt(0) & 255);
  const bits = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bits >>> (i * 8)) & 255);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const a = W[i - 15], b = W[i - 2];
      W[i] = W[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + W[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10));
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] += v; });
  }
  const out = [];
  for (const v of H) out.push(v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255);
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function base64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) s += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) s += B64[n & 63];
  }
  return s;
}
export const s256 = verifier => base64url(sha256(verifier));
export const randomString = (rand, n = 43) => Array.from({ length: n }, () => B64[Math.floor(rand() * 64)]).join('');
export function makePkce(rand) {
  const verifier = randomString(rand, 43);
  return { verifier, challenge: s256(verifier), method: 'S256' };
}
const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;

export const query = params => Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

const err = (error, description) => ({ error, error_description: description });

export class AuthServer {
  constructor({ rand = Math.random, codeTtl = 60, accessTtl = 3600, refreshTtl = 86400, issueRefresh = true, requirePkce = false } = {}) {
    Object.assign(this, { rand, codeTtl, accessTtl, refreshTtl, issueRefresh, requirePkce });
    this.now = 0;
    this.clients = new Map();
    this.codes = new Map();
    this.access = new Map();
    this.refresh = new Map();
    this.grants = new Map();
    this.serial = 0;
  }
  id(prefix) { return `${prefix}_${randomString(this.rand, 10)}`; }
  register(clientId, redirectUris, opts = {}) { this.clients.set(clientId, { redirectUris, ...opts }); }

  // Checks made before the owner is ever asked. A bad client or redirect URI
  // is shown as an error page and never redirected (RFC 6749 §4.1.2.1).
  validate(req) {
    const client = this.clients.get(req.client_id);
    if (!client) return { fatal: true, ...err('invalid_request', 'unknown client') };
    if (!client.redirectUris.includes(req.redirect_uri)) return { fatal: true, ...err('invalid_request', 'redirect_uri mismatch') };
    const back = (e, d) => ({ redirect: req.redirect_uri, params: { ...err(e, d), ...(req.state ? { state: req.state } : {}) } });
    if (req.response_type !== 'code') return back('unsupported_response_type', 'only code is supported');
    if (!req.scope) return back('invalid_scope', 'empty scope');
    if (req.code_challenge !== undefined) {
      if (req.code_challenge_method !== 'S256') return back('invalid_request', 'S256 required');
    } else if (this.requirePkce || client.requirePkce) return back('invalid_request', 'code_challenge required');
    return null;
  }

  // `granted` is the list of scopes the owner approved, or null for Deny.
  authorize(req, owner, granted) {
    const bad = this.validate(req);
    if (bad) return bad;
    const state = req.state ? { state: req.state } : {};
    const asked = req.scope.split(' ');
    const scope = (granted ?? []).filter(s => asked.includes(s));
    if (!scope.length) return { redirect: req.redirect_uri, params: { ...err('access_denied', 'the owner said no'), ...state } };
    const code = this.id('code');
    this.codes.set(code, {
      client: req.client_id, redirect: req.redirect_uri, owner, scope, exp: this.now + this.codeTtl,
      challenge: req.code_challenge, used: false, grant: 0,
    });
    return { redirect: req.redirect_uri, params: { code, ...state } };
  }

  token(req) {
    if (req.grant_type === 'authorization_code') return this.exchange(req);
    if (req.grant_type === 'refresh_token') return this.renew(req);
    return err('unsupported_grant_type', 'unsupported grant');
  }

  exchange(req) {
    const c = this.codes.get(req.code);
    if (!c) return err('invalid_grant', 'unknown code');
    if (c.client !== req.client_id) return err('invalid_grant', 'code issued to another client');
    // PKCE is proven before anything else can happen, so a thief replaying a
    // stolen code without the verifier can neither use nor spoil it.
    if (c.challenge !== undefined) {
      if (!req.code_verifier || !VERIFIER.test(req.code_verifier) || s256(req.code_verifier) !== c.challenge)
        return err('invalid_grant', 'PKCE verification failed');
    } else if (req.code_verifier !== undefined) return err('invalid_grant', 'unexpected code_verifier');
    if (c.used) {
      if (c.grant) this.revokeGrant(c.grant); // replayed code: kill what it bought
      return err('invalid_grant', 'code already used');
    }
    if (this.now >= c.exp) return err('invalid_grant', 'code expired');
    if (c.redirect !== req.redirect_uri) return err('invalid_grant', 'redirect_uri mismatch');
    c.used = true;
    const g = { id: ++this.serial, client: c.client, owner: c.owner, scope: c.scope, revoked: false, gen: 0 };
    c.grant = g.id;
    this.grants.set(g.id, g);
    return this.issue(g, g.scope);
  }

  issue(g, scope) {
    const access = this.id('at');
    this.access.set(access, { grant: g.id, scope, exp: this.now + this.accessTtl, revoked: false });
    const out = { access_token: access, token_type: 'Bearer', expires_in: this.accessTtl, scope: scope.join(' ') };
    if (this.issueRefresh) {
      const r = this.id('rt');
      g.gen++;
      this.refresh.set(r, { grant: g.id, exp: this.now + this.refreshTtl, used: false, gen: g.gen });
      out.refresh_token = r;
    }
    return out;
  }

  renew(req) {
    const r = this.refresh.get(req.refresh_token);
    const g = r && this.grants.get(r.grant);
    if (!g || g.revoked) return err('invalid_grant', 'refresh token revoked or unknown');
    if (g.client !== req.client_id) return err('invalid_grant', 'issued to another client');
    if (r.used) { this.revokeGrant(g.id); return err('invalid_grant', 'refresh token reuse detected'); }
    if (this.now >= r.exp) return err('invalid_grant', 'refresh token expired');
    let scope = g.scope;
    if (req.scope) {
      scope = req.scope.split(' ');
      if (!scope.every(s => g.scope.includes(s))) return err('invalid_scope', 'cannot widen scope on refresh');
    }
    r.used = true; // rotation: every refresh token works once
    return this.issue(g, scope);
  }

  revokeGrant(id) { const g = this.grants.get(id); if (g) g.revoked = true; }

  // RFC 7009. Revoking a refresh token ends the grant. Revoking an access
  // token ends only that token here, which §2.1 leaves to server policy.
  revoke(token) {
    const a = this.access.get(token);
    if (a) a.revoked = true;
    const r = this.refresh.get(token);
    if (r) this.revokeGrant(r.grant);
    return {};
  }

  introspect(token) {
    const a = this.access.get(token);
    const g = a && this.grants.get(a.grant);
    if (!g || g.revoked || a.revoked || this.now >= a.exp) return { active: false };
    return { active: true, scope: a.scope.join(' '), client_id: g.client, sub: g.owner, exp: a.exp, grant: g.id };
  }
  grantOf(token) { return (this.access.get(token) ?? this.refresh.get(token))?.grant ?? 0; }

  // Forget dead records so long sessions stay small.
  sweep() {
    for (const [k, c] of this.codes) if (this.now > c.exp + 120) this.codes.delete(k);
    for (const [k, a] of this.access) if (this.now > a.exp + 120) this.access.delete(k);
    for (const [k, r] of this.refresh) if (this.now > r.exp + 120) this.refresh.delete(k);
    if (this.grants.size > 200) {
      const live = new Set([...this.access.values(), ...this.refresh.values()].map(t => t.grant));
      for (const id of this.grants.keys()) if (!live.has(id)) this.grants.delete(id);
    }
  }
}

// RFC 6750 §3.1
export function callApi(server, token, needed) {
  const info = token ? server.introspect(token) : { active: false };
  if (!info.active) return { status: 401, error: 'invalid_token' };
  if (!info.scope.split(' ').includes(needed)) return { status: 403, error: 'insufficient_scope' };
  return { status: 200, owner: info.sub };
}

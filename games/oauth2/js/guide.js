// Field guide copy and the one-line takeaway after each shift.
export const TAKEAWAYS = {
  errand: 'OAuth 2 lets an app act on your behalf with a limited token. Your password goes only to the authorization server.',
  scopes: 'Request the narrowest scopes that do the job. A token used outside its scopes gets 403 insufficient_scope.',
  state: 'Redirect URIs must match a registered one exactly. A one-time state value (or PKCE, which also covers this) ties each response to the request you started.',
  pkce: 'code_challenge = BASE64URL(SHA256(code_verifier)). The verifier never passes through the browser, so an intercepted code can’t be redeemed.',
  refresh: 'Short-lived access tokens limit damage. Rotating refresh tokens lets the server spot theft: if an old one is replayed, the whole grant is revoked.',
  bearer: 'Treat bearer tokens like cash. Keep them out of URLs and logs, send them only over TLS, and revoke any that leak (RFC 7009).',
};

export const GUIDE = `
<h3>How to play</h3>
<ol>
<li><b>Meet an owner</b> at the café and take their errand.</li>
<li><b>Choose scopes</b>, the permissions you’ll ask for. Pick exactly what the errand needs.</li>
<li><b>Redirect</b> the owner along the promenade to <code>/authorize</code>. They sign in privately and decide.</li>
<li><b>Carry the code</b> back to your own door, your registered <code>redirect_uri</code>, before it expires.</li>
<li><b>Exchange</b> happens automatically over the back channel. You receive an access token.</li>
<li><b>Call the API</b> by running through the glowing items around each vault your token opens.</li>
</ol>
<p><b>Keyboard:</b> <kbd>WASD</kbd> or arrows move, <kbd>Space</kbd> dash, <kbd>R</kbd> refresh or revoke, <kbd>1</kbd>–<kbd>4</kbd> pick scopes, <kbd>Q</kbd> back out, <kbd>G</kbd> wave, <kbd>Esc</kbd> pause.<br>
<b>Mouse:</b> hold the left button to walk, double-click to dash, right-click to refresh.<br>
<b>Touch:</b> drag on the left to move, use the buttons on the right.<br>
<b>Gamepad:</b> stick to move, A to dash, pick or confirm, X to refresh, Y to redirect, B to go back, Start to pause.</p>
<p>Dash through thieves to bonk them. Press dash once, just as the ring at your feet turns green during consent, for a speed boost.</p>

<h3>The four roles</h3>
<div class="roles">
<div style="--c:#e8a07a"><b>Resource owner</b>The person whose data it is. Only they can approve access.</div>
<div style="--c:#ffb21e"><b>Client</b>The app asking for access. That’s you.</div>
<div style="--c:#34408f"><b>Authorization server</b>Signs the owner in, asks for consent and issues tokens.</div>
<div style="--c:#2fc48d"><b>Resource server</b>The API holding the data. It checks the token on every call.</div>
</div>

<h3>The flow on the wire</h3>
<pre>1  GET /authorize?response_type=code
     &amp;client_id=pip.example
     &amp;redirect_uri=https://pip.example/callback
     &amp;scope=photos:read
     &amp;state=af0ifjsldkj
     &amp;code_challenge=E9Melhoa2Owv…&amp;code_challenge_method=S256

2  HTTP/1.1 302 Found
   Location: https://pip.example/callback?code=SplxlOBeZQ…&amp;state=af0ifjsldkj

3  POST /token
   grant_type=authorization_code&amp;code=SplxlOBeZQ…
   &amp;redirect_uri=…&amp;client_id=pip.example&amp;code_verifier=dBjftJeZ4CVP…

4  200 OK  { "access_token": "…", "token_type": "Bearer",
             "expires_in": 3600, "refresh_token": "…" }

5  GET /photos
   Authorization: Bearer …</pre>
<p>Steps 1–2 use the <b>front channel</b>, through the browser, where parameters can be seen or tampered with. Step 3 uses the <b>back channel</b>, directly between client and server.</p>

<h3>Scopes and consent</h3>
<p>A scope names one kind of access. Ask for the least you need. If the owner says no, the redirect carries <code>error=access_denied</code>. A valid token without the right scope gets <code>403 insufficient_scope</code>.</p>

<h3>Redirects and state</h3>
<p>The server compares <code>redirect_uri</code> against registered values by exact match, and won’t redirect anywhere else. <code>state</code> is an unguessable value bound to the user’s session. Checking it on return stops an attacker from slipping their own code into your session (CSRF).</p>

<h3>Authorization codes</h3>
<p>A code is short-lived and single use. It can’t call an API. If one is redeemed twice, the server refuses and should revoke the tokens it already issued.</p>

<h3>PKCE</h3>
<p>Mobile and browser apps are public clients: they can’t keep a secret. So for every request the client invents a random <code>code_verifier</code> and sends only <code>code_challenge = BASE64URL(SHA256(verifier))</code>. Redeeming the code requires the original verifier. RFC 9700 requires it for public clients and recommends it for all others; the OAuth 2.1 draft builds it into the code flow.</p>

<h3>Access and refresh tokens</h3>
<p>Access tokens expire, after which the API answers <code>401 invalid_token</code>. The client trades its refresh token (<code>grant_type=refresh_token</code>) for a new one without involving the owner. A refresh can narrow scope but never widen it. With rotation each refresh token works once, and replaying an old one revokes the whole family.</p>

<h3>Bearer tokens and revocation</h3>
<p>Whoever holds a bearer token can use it. <code>POST /revoke</code> invalidates a leaked token.</p>

<h3>Grand Rush</h3>
<p>Three minutes in a shared plaza with up to four valets. Bots fill in when you’re alone. Race for double-value VIPs, fill the shared plaza goal to start a ×1.5 festival, bonk raiders together, and knock thieves off other valets for an assist bonus.</p>

<h3>Where the game takes liberties</h3>
<ul class="note">
<li>Lifetimes are squeezed from minutes and hours into seconds.</li>
<li>You walk beside the owner to the server. Really the browser goes alone and your app waits.</li>
<li>Real clients don’t get a stolen code back, and intercepting one usually isn’t a footrace. Here thieves copy it so you can watch PKCE work.</li>
<li>The early shifts leave out PKCE and state to show why they exist. Always use PKCE.</li>
<li>Owners here point out missing scopes. A real server would issue the narrower token and the API would answer 403.</li>
<li>After revoking a stolen access token you carry on with a refresh. Some servers revoke the whole grant.</li>
</ul>
<p class="note">Sources: RFC 6749, 6750, 7009, 7636, 9700 and the OAuth 2.1 draft. All codes, tokens and people in this game are simulated.</p>`;

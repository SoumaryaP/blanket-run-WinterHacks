// One session per tab. Only the refresh token survives a reload. Never trust
// a cached username or a cached role to unlock a route or authorize a request.
export function createAuth({ provider, api, storage, key, showStaff = () => false }) {
  const listeners = new Set();
  let state = { status: "signedOut" };
  let current = null;
  const expired = "Your session expired. Sign in again to continue.";

  function publish(next) {
    state = next;
    for (const notify of listeners) notify();
  }

  function end(message = "") {
    clearTimeout(current?.timer);
    current?.controller.abort();
    current = null;
    try { storage().removeItem(key); } catch { /* Storage is disabled. */ }
    publish({ status: "signedOut", message });
  }

  function check(account) {
    if (account !== current) throw new Error(expired);
  }

  function accept(account, result) {
    check(account);
    const { AccessToken, RefreshToken, ExpiresIn } = result ?? {};
    if (!AccessToken || !Number.isFinite(ExpiresIn) || ExpiresIn <= 0) {
      throw new Error("Cognito returned an incomplete session. Please sign in again.");
    }
    account.access = AccessToken;
    account.expiresAt = Date.now() + ExpiresIn * 1000;
    account.refresh = RefreshToken || account.refresh;
    if (RefreshToken) {
      try { storage().setItem(key, RefreshToken); }
      catch { account.memoryOnly = true; }
    }
    if (!account.session) {
      // Keep the same object across renewals so ongoing forms and requests
      // stay mounted. Old callbacks can only use their original account.
      account.session = {
        request: (path, options) => request(account, path, options),
        hasPendingWrite: () => account.writes > 0,
        memoryOnly: account.memoryOnly || !account.refresh,
      };
    }
    const staffMenu = showStaff(account.access);
    if (state.session !== account.session || state.staffMenu !== staffMenu) {
      publish({ status: "ready", session: account.session, staffMenu });
    }
    schedule(account);
  }

  function schedule(account, retry = false) {
    clearTimeout(account.timer);
    const remaining = account.expiresAt - Date.now();
    const delay = retry ? Math.min(30000, remaining) :
      account.refresh ? remaining - Math.min(60000, remaining / 2) : remaining;
    account.timer = setTimeout(() => {
      if (account !== current) return;
      if (!account.refresh) return end(expired);
      // renew handles reconnects and expiry for both scheduled and manual use.
      renew(account).catch(() => {});
    }, Math.max(0, delay));
  }

  function renew(account) {
    check(account);
    if (account.pending) return account.pending;
    if (!account.refresh) {
      end(expired);
      throw new Error(expired);
    }
    account.pending = provider.refresh(account.refresh)
      .then(result => accept(account, result))
      .catch(error => {
        check(account);
        if (["NotAuthorizedException", "UserNotFoundException", "InvalidParameterException"].includes(error.name)) {
          end(expired);
        } else if (account.expiresAt > Date.now()) {
          schedule(account, true);
        } else {
          clearTimeout(account.timer);
          publish({ status: "offline" });
        }
        throw new Error("Could not renew your session. Check your connection and retry.");
      })
      .finally(() => { account.pending = null; });
    return account.pending;
  }

  async function request(account, path, options = {}) {
    check(account);
    if (Date.now() >= account.expiresAt) await renew(account);
    const write = options.method && options.method !== "GET";
    if (write) account.writes = (account.writes || 0) + 1;
    try {
      return await authorizedRequest(account, path, options);
    } finally {
      if (write) account.writes--;
    }
  }

  async function authorizedRequest(account, path, options) {
    const send = () => {
      check(account);
      const signal = account.controller.signal;
      return fetch(api + path, {
        ...options,
        cache: "no-store",
        signal: options.signal ? AbortSignal.any([options.signal, signal]) : signal,
        headers: { ...options.headers, Authorization: "Bearer " + account.access },
      });
    };
    const original = account.access;
    const response = await send();
    // Only replay a rejected request, once. Never retry a timed-out write
    // or treat a reviewer permission denial (403) as an expired session.
    if (response.status !== 401) return response;
    check(account);
    if (original === account.access) await renew(account);
    const retryToken = account.access;
    const retry = await send();
    if (retry.status === 401 && current === account && retryToken === account.access) end(expired);
    return retry;
  }

  async function restore() {
    if (!current) {
      let refresh;
      try { refresh = storage().getItem(key); } catch { return; }
      if (!refresh) return;
      current = { refresh, controller: new AbortController() };
    }
    publish({ status: "restoring" });
    try { await renew(current); } catch { /* renew publishes the recovery screen. */ }
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    restore,
    async signIn(username, password, challenge) {
      const attempt = state;
      const result = await provider.login(username, password, challenge);
      if (state !== attempt || state.status !== "signedOut") return;
      if (result.challenge) return result.challenge;
      current = { controller: new AbortController() };
      accept(current, result);
    },
    async signOut() {
      const token = current?.refresh;
      end();
      if (!token) return;
      const signedOut = state;
      try { await provider.revoke(token); }
      catch {
        if (state === signedOut) publish({ ...state, message: "Signed out of this tab. Cognito could not confirm revocation." });
      }
    },
  };
}


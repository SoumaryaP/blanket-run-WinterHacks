import { test } from "node:test";
import assert from "node:assert/strict";
import { createAuth } from "../src/services/session.js";

function setup(t) {
  const store = new Map();
  const provider = {
    login: async () => ({ AccessToken: "original", RefreshToken: "refresh", ExpiresIn: 3600 }),
    refresh: async () => ({ AccessToken: "renewed", ExpiresIn: 3600 }),
    revoke: async () => {},
  };
  const storage = () => ({
    setItem: (key, value) => store.set(key, value),
    getItem: key => store.get(key),
    removeItem: key => store.delete(key),
  });
  const auth = createAuth({ provider, storage, api: "https://api.example.invalid", key: "account" });
  t.after(() => auth.signOut());
  return { auth, provider, store };
}

test("scheduled renewal keeps the same session and uses the renewed credential", async t => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { auth } = setup(t);
  const send = t.mock.method(globalThis, "fetch", async () => new Response());
  await auth.signIn();
  const { session } = auth.getSnapshot();
  t.mock.timers.tick(3540000);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(auth.getSnapshot().session, session);
  await session.request("/inventory");
  assert.equal(send.mock.calls[0].arguments[1].headers.Authorization, "Bearer renewed");
});

test("simultaneous 401s renew once, preserve the submitted body and stop after one retry", async t => {
  const { auth, provider } = setup(t);
  const refresh = t.mock.method(provider, "refresh");
  const send = t.mock.method(globalThis, "fetch", async (_, options) =>
    new Response(null, { status: options.headers.Authorization === "Bearer original" ? 401 : 200 }));
  await auth.signIn();
  const { session } = auth.getSnapshot();
  const options = { method: "POST", body: JSON.stringify({ requestId: "same-id" }) };
  const responses = await Promise.all([session.request("/inventory", options), session.request("/surveys")]);
  assert.ok(responses.every(r => r.ok));
  assert.equal(refresh.mock.callCount(), 1);
  assert.equal(send.mock.callCount(), 4);
  assert.deepEqual(send.mock.calls.filter(c => c.arguments[0].endsWith("/inventory"))
    .map(c => c.arguments[1].body), [options.body, options.body]);
  send.mock.mockImplementation(async () => new Response(null, { status: 401 }));
  await session.request("/inventory");
  assert.equal(send.mock.callCount(), 6);
  assert.equal(auth.getSnapshot().status, "signedOut");
});

test("a 403 or dropped write never triggers an automatic replay", async t => {
  const { auth, provider } = setup(t);
  const refresh = t.mock.method(provider, "refresh");
  const send = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 403 }));
  await auth.signIn();
  const { session } = auth.getSnapshot();
  assert.equal((await session.request("/surveys")).status, 403);
  send.mock.mockImplementation(async () => { throw new Error("offline"); });
  await assert.rejects(session.request("/inventory", { method: "POST" }), /offline/);
  assert.equal(refresh.mock.callCount(), 0);
  assert.equal(send.mock.callCount(), 2);
  assert.equal(auth.getSnapshot().session, session);
});

test("sign-out during renewal prevents late completion and old callbacks using a new account", async t => {
  const { auth, provider, store } = setup(t);
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 401 }));
  const pending = Promise.withResolvers();
  provider.refresh = () => pending.promise;
  await auth.signIn();
  const { session } = auth.getSnapshot();
  const request = session.request("/inventory");
  await new Promise(resolve => setImmediate(resolve));
  await auth.signOut();
  assert.equal(store.size, 0);
  await auth.signIn();
  pending.resolve({ AccessToken: "stale", RefreshToken: "stale", ExpiresIn: 3600 });
  await assert.rejects(request);
  await assert.rejects(session.request("/inventory"));
  assert.equal(store.get("account"), "refresh");
  assert.notEqual(auth.getSnapshot().session, session);
});

test("transient restore failure allows retry, rejected credentials clear the cache", async t => {
  const { auth, provider, store } = setup(t);
  store.set("account", "refresh");
  provider.refresh = async () => { throw new Error("network"); };
  await auth.restore();
  assert.equal(auth.getSnapshot().status, "offline");
  assert.equal(store.size, 1);
  provider.refresh = async () => { throw Object.assign(new Error(), { name: "NotAuthorizedException" }); };
  await auth.restore();
  assert.equal(auth.getSnapshot().status, "signedOut");
  assert.equal(store.size, 0);
});

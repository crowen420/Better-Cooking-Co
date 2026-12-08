// Regression checks for the Kroger token refresh and admin recipe save merge logic.
// Run with: node --test tests/
const test = require("node:test");
const assert = require("node:assert/strict");

process.env.SESSION_SECRET = "test-only-session-secret";
process.env.KROGER_CLIENT_ID = "test-client";
process.env.KROGER_CLIENT_SECRET = "test-secret";
process.env.SUPABASE_URL = "https://supabase.test";
process.env.SUPABASE_SECRET_KEY = "test-service-key";
process.env.SUPABASE_PUBLISHABLE_KEY = "test-public-key";

const api = require("../api/index.js");
const t = api._internals;

function mockRes() {
  const headers = {};
  return {
    statusCode: 200, body: "",
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    getHeader(k) { return headers[k.toLowerCase()]; },
    end(b) { this.body = b || ""; },
    headers,
  };
}
function cookieList(res) { const v = res.headers["set-cookie"]; return v == null ? [] : Array.isArray(v) ? v : [v]; }
function reqWithSession(session, url = "/api/auth/status") {
  return { url, method: "GET", headers: { host: "example.test", cookie: session ? `cb_kroger_session=${encodeURIComponent(t.seal(session))}` : "" } };
}
function withFetch(impl, fn) {
  const orig = global.fetch; global.fetch = impl;
  return Promise.resolve().then(fn).finally(() => { global.fetch = orig; });
}

test("active Kroger session is returned without refreshing", async () => {
  await withFetch(() => { throw new Error("should not fetch"); }, async () => {
    const req = reqWithSession({ access_token: "a", refresh_token: "r", expires_at: Date.now() + 60000 });
    const s = await t.krogerUserSession(req, mockRes());
    assert.equal(s.access_token, "a");
    assert.equal(req.krogerSessionState, "active");
  });
});

test("expired Kroger session refreshes and renews the cookie (was: Assignment to constant variable)", async () => {
  let calls = 0;
  await withFetch(async (url, opts) => {
    calls++;
    assert.match(String(url), /oauth2\/token/);
    assert.equal(new URLSearchParams(opts.body).get("grant_type"), "refresh_token");
    return new Response(JSON.stringify({ access_token: "new-a", refresh_token: "new-r", expires_in: 1800 }), { status: 200 });
  }, async () => {
    const req = reqWithSession({ access_token: "old", refresh_token: "r", expires_at: Date.now() - 1000 });
    const res = mockRes();
    const s = await t.krogerUserSession(req, res);
    assert.equal(calls, 1);
    assert.equal(s.access_token, "new-a");
    assert.equal(s.refresh_token, "new-r");
    assert.ok(s.expires_at > Date.now());
    assert.equal(req.krogerSessionState, "refreshed");
    const c = cookieList(res);
    assert.equal(c.length, 1);
    assert.match(c[0], /^cb_kroger_session=[^;]+; Path=\/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax$/);
    const sealed = decodeURIComponent(c[0].split(";")[0].split("=")[1]);
    assert.equal(t.unseal(sealed).access_token, "new-a");
  });
});

test("failed refresh clears the cookie and asks to reconnect", async () => {
  await withFetch(async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }), async () => {
    const req = reqWithSession({ access_token: "old", refresh_token: "bad", expires_at: Date.now() - 1000 });
    const res = mockRes();
    await t.krogerStatus(req, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(JSON.parse(res.body), { connected: false, reconnect: true, state: "expired" });
    assert.match(cookieList(res)[0], /^cb_kroger_session=; .*Max-Age=0/);
  });
});

test("expired session without refresh token clears the cookie", async () => {
  await withFetch(() => { throw new Error("should not fetch"); }, async () => {
    const req = reqWithSession({ access_token: "old", expires_at: Date.now() - 1000 });
    const res = mockRes();
    assert.equal(await t.krogerUserSession(req, res), null);
    assert.equal(req.krogerSessionState, "expired");
    assert.match(cookieList(res)[0], /Max-Age=0/);
  });
});

test("network failure during refresh keeps the cookie for a later retry", async () => {
  await withFetch(async () => { throw new Error("ECONNRESET"); }, async () => {
    const req = reqWithSession({ access_token: "old", refresh_token: "r", expires_at: Date.now() - 1000 });
    const res = mockRes();
    assert.equal(await t.krogerUserSession(req, res), null);
    assert.equal(req.krogerSessionState, "error");
    assert.equal(cookieList(res).length, 0);
  });
});

test("cart/add with an expired session that cannot refresh returns 401 with reconnect", async () => {
  await withFetch(async () => new Response("{}", { status: 400 }), async () => {
    const req = reqWithSession({ access_token: "old", refresh_token: "bad", expires_at: Date.now() - 1000 }, "/api/cart/add");
    req.method = "PUT"; req.body = { items: [{ upc: "0001111041700", quantity: 1 }] };
    const res = mockRes();
    await api(req, res);
    assert.equal(res.statusCode, 401);
    assert.equal(JSON.parse(res.body).reconnect, true);
  });
});

test("refreshed cookie survives when a handler also sets cookies", () => {
  const res = mockRes();
  t.appendCookie(res, "a=1");
  t.appendCookie(res, ["b=2", "c=3"]);
  assert.deepEqual(cookieList(res), ["a=1", "b=2", "c=3"]);
});

test("parseAmount understands fractions and mixed numbers", () => {
  assert.equal(t.parseAmount("1/2"), 0.5);
  assert.equal(t.parseAmount("1 1/2"), 1.5);
  assert.equal(t.parseAmount("½"), 0.5);
  assert.equal(t.parseAmount("1½"), 1.5);
  assert.equal(t.parseAmount("1.5"), 1.5);
  assert.equal(t.parseAmount(3), 3);
  assert.equal(t.parseAmount("to taste"), 0);
  assert.equal(t.parseAmount(""), 0);
});

const customRow = {
  customRecipe: true, name: "Creamy Mac and Cheese", category: "Dinner", baseServings: 8, maxServings: 8,
  nutrition: { cal: 760, fat: 47, carbs: 51, protein: 35 }, nutritionNote: "Estimate", equipment: ["Stovetop"],
  ingredients: [["Gouda cheese", 8, "oz", "Gouda cheese", 8, "oz"]], instructions: ["Step 1"], tips: ["Tip"],
  sortOrder: 999, visible: true, spotlight: false, tags: ["New"], substitutions: { gouda: "fontina" },
};

test("reordering only changes sortOrder and keeps every other field", () => {
  const m = t.mergeRecipeContent(customRow, { sortOrder: 3 });
  assert.equal(m.sortOrder, 3);
  assert.deepEqual({ ...m, sortOrder: 999 }, customRow);
});

test("customRecipe marker cannot be removed by a later save", () => {
  const m = t.mergeRecipeContent(customRow, { customRecipe: false, name: "Mac" });
  assert.equal(m.customRecipe, true);
  assert.equal(m.name, "Mac");
});

test("fields the editor does not know about are preserved", () => {
  const m = t.mergeRecipeContent(customRow, { name: "X", ingredients: [["Milk", "1 1/2", "cups", "milk"]] });
  assert.deepEqual(m.substitutions, { gouda: "fontina" });
  assert.deepEqual(m.ingredients, [["Milk", 1.5, "cups", "milk"]]);
  assert.equal(m.nutritionNote, "Estimate");
});

test("a brand-new custom recipe still gets empty lists", () => {
  const m = t.mergeRecipeContent(null, { customRecipe: true, name: "New" });
  assert.deepEqual([m.ingredients, m.instructions, m.tips], [[], [], []]);
});

test("reordering a built-in recipe with no saved row does not blank its ingredients", () => {
  const m = t.mergeRecipeContent(null, { sortOrder: 4 });
  assert.deepEqual(m, { sortOrder: 4 });
});

test("adminRecipeSave merges with the stored row and keeps image, video and lock when omitted", async () => {
  const stored = { recipe_id: "creamyMacAndCheese", image_url: "https://img/x.jpg", video_url: "https://youtu.be/x", locked: true, content_json: customRow };
  let written = null;
  await withFetch(async (url, opts = {}) => {
    url = String(url);
    if (url.endsWith("/auth/v1/user")) return new Response(JSON.stringify({ id: "admin-1", email: "admin@test" }), { status: 200 });
    if (url.includes("/rest/v1/profiles")) return new Response(JSON.stringify([{ id: "admin-1", role: "admin", email: "admin@test" }]), { status: 200 });
    if (url.includes("/rest/v1/recipe_overrides?recipe_id=eq.")) return new Response(JSON.stringify([stored]), { status: 200 });
    if (url.endsWith("/rest/v1/recipe_overrides") && opts.method === "POST") { written = JSON.parse(opts.body); return new Response(JSON.stringify([written]), { status: 201 }); }
    return new Response(JSON.stringify([]), { status: 200 });
  }, async () => {
    const req = { url: "/api/admin/recipe", method: "POST", headers: { host: "example.test", cookie: "cb_account_session=" + encodeURIComponent(t.seal({ access_token: "tok", refresh_token: "r" })) }, body: { recipeId: "creamyMacAndCheese", contentJson: { sortOrder: 2 } } };
    const res = mockRes();
    await api(req, res);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(written.image_url, stored.image_url);
    assert.equal(written.video_url, stored.video_url);
    assert.equal(written.locked, true);
    assert.equal(written.content_json.sortOrder, 2);
    assert.equal(written.content_json.customRecipe, true);
    assert.equal(written.content_json.ingredients.length, 1);
    assert.ok(written.updated_at);
  });
});

async function runDelete(stored, role = "admin") {
  let deletedUrl = null;
  const res = mockRes();
  await withFetch(async (url, opts = {}) => {
    url = String(url);
    if (url.endsWith("/auth/v1/user")) return new Response(JSON.stringify({ id: "u1", email: "u@test" }), { status: 200 });
    if (url.includes("/rest/v1/profiles")) return new Response(JSON.stringify([{ id: "u1", role, email: "u@test" }]), { status: 200 });
    if (opts.method === "DELETE") { deletedUrl = url; return new Response(JSON.stringify([stored]), { status: 200 }); }
    if (url.includes("/rest/v1/recipe_overrides?recipe_id=eq.")) return new Response(JSON.stringify(stored ? [stored] : []), { status: 200 });
    return new Response("[]", { status: 200 });
  }, async () => {
    const req = { url: "/api/admin/recipe-delete", method: "POST", headers: { host: "example.test", cookie: "cb_account_session=" + encodeURIComponent(t.seal({ access_token: "tok" })) }, body: { recipeId: stored ? stored.recipe_id : "missing" } };
    await api(req, res);
  });
  return { res, deletedUrl };
}

test("admin can permanently delete a custom recipe", async () => {
  const { res, deletedUrl } = await runDelete({ recipe_id: "custom_test_1", content_json: { customRecipe: true } });
  assert.equal(res.statusCode, 200, res.body);
  assert.match(deletedUrl, /recipe_overrides\?recipe_id=eq\.custom_test_1$/);
});

test("built-in recipes cannot be deleted", async () => {
  const { res, deletedUrl } = await runDelete({ recipe_id: "tacos", content_json: { customRecipe: false } });
  assert.equal(res.statusCode, 400);
  assert.equal(deletedUrl, null);
});

test("managers cannot delete recipes", async () => {
  const { res, deletedUrl } = await runDelete({ recipe_id: "custom_test_1", content_json: { customRecipe: true } }, "manager");
  assert.equal(res.statusCode, 403);
  assert.equal(deletedUrl, null);
});

// ---------- Weekly meal plan shared by the website and the app ----------
test("meal plan keeps only dated days with recipe ids", () => {
  const out = t.cleanMealPlan({ updatedAt: "2026-12-07T10:00:00Z", days: { "2026-12-07": "tacos", "monday": "pasta", "2026-12-08": "", "2026-12-09": 42, "2026-12-10": " lasagna " } });
  assert.deepEqual(out, { updatedAt: "2026-12-07T10:00:00.000Z", days: { "2026-12-07": "tacos", "2026-12-10": "lasagna" } });
});

test("meal plan can be cleared, and junk is refused", () => {
  assert.equal(t.cleanMealPlan(null), null);
  assert.equal(t.cleanMealPlan("tacos"), undefined);
  assert.equal(t.cleanMealPlan({ days: ["tacos"] }), undefined);
  const long = t.cleanMealPlan({ days: { "2026-12-07": "x".repeat(500) } });
  assert.equal(long.days["2026-12-07"].length, 80);
});

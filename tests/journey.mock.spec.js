import { test, expect } from "@playwright/test";

test("runs sign-up, trip creation, and invite-link UI with an isolated Supabase mock", async ({ page }) => {
  const mockSdk = [
    "(() => {",
    "  let user = { id: 'mock-user-1', email: 'planner@example.test', user_metadata: {} };",
    "  let currentSession = null;",
    "  let sequence = 0;",
    "  const tables = { profiles: [], trips: [], trip_members: [], trip_invites: [], itinerary_items: [], expenses: [], settlements: [], checklist_items: [], reservations: [], polls: [], trip_comments: [], expense_splits: [], poll_options: [], poll_votes: [] };",
    "  const listeners = [];",
    "  class Query {",
    "    constructor(table) { this.table = table; this.mode = 'select'; this.payload = null; this.filters = []; this.returning = false; }",
    "    select() { if (this.mode === 'insert' || this.mode === 'update') this.returning = true; else this.mode = 'select'; return this; }",
    "    insert(payload) { this.mode = 'insert'; this.payload = payload; return this; }",
    "    update(payload) { this.mode = 'update'; this.payload = payload; return this; }",
    "    delete() { this.mode = 'delete'; return this; }",
    "    eq(field, value) { this.filters.push(row => row[field] === value); return this; }",
    "    in(field, values) { this.filters.push(row => values.includes(row[field])); return this; }",
    "    order() { return this; }",
    "    limit() { return this; }",
    "    run() {",
    "      const rows = tables[this.table] || (tables[this.table] = []);",
    "      if (this.mode === 'insert') {",
    "        const input = Array.isArray(this.payload) ? this.payload : [this.payload];",
    "        const created = input.map(record => ({ id: record.id || 'mock-row-' + (++sequence), created_at: new Date().toISOString(), joined_at: new Date().toISOString(), ...record }));",
    "        rows.push(...created);",
    "        return { data: this.returning ? (Array.isArray(this.payload) ? created : created[0]) : null, error: null };",
    "      }",
    "      if (this.mode === 'delete') {",
    "        const removed = rows.filter(row => this.filters.every(match => match(row)));",
    "        tables[this.table] = rows.filter(row => !this.filters.every(match => match(row)));",
    "        return { data: removed, error: null };",
    "      }",
    "      if (this.mode === 'update') {",
    "        const changed = rows.filter(row => this.filters.every(match => match(row))).map(row => Object.assign(row, this.payload));",
    "        return { data: this.returning ? changed : null, error: null };",
    "      }",
    "      return { data: rows.filter(row => this.filters.every(match => match(row))), error: null };",
    "    }",
    "    maybeSingle() { const result = this.run(); return Promise.resolve({ ...result, data: Array.isArray(result.data) ? (result.data[0] || null) : result.data }); }",
    "    single() { const result = this.run(); return Promise.resolve({ ...result, data: Array.isArray(result.data) ? (result.data[0] || null) : result.data }); }",
    "    then(resolve, reject) { return Promise.resolve(this.run()).then(resolve, reject); }",
    "  }",
    "  window.__laagMockStore = tables;",
    "  window.supabase = { createClient: () => ({",
    "    from: table => new Query(table),",
    "    rpc: async () => ({ data: null, error: null }),",
    "    auth: {",
    "      onAuthStateChange(callback) { listeners.push(callback); return { data: { subscription: { unsubscribe() {} } } }; },",
    "      async getSession() { return { data: { session: currentSession }, error: null }; },",
    "      async signUp({ email, options }) {",
    "        window.__laagSignupOptions = options;",
    "        user = { ...user, email, user_metadata: options?.data || {} };",
    "        currentSession = { access_token: 'mock-access-token', user };",
    "        listeners.forEach(callback => callback('SIGNED_IN', currentSession));",
    "        return { data: { user, session: currentSession }, error: null };",
    "      },",
    "      async signOut() { currentSession = null; listeners.forEach(callback => callback('SIGNED_OUT', null)); return { error: null }; }",
    "    },",
    "    channel: () => ({ on() { return this; }, subscribe() { return this; } }),",
    "    removeChannel: async () => ({})",
    "  }) };",
    "})();"
  ].join("\n");

  await page.route(/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\.120\.1/, route =>
    route.fulfill({ status: 200, contentType: "application/javascript", body: mockSdk })
  );

  await page.goto("/?invite=pending-demo-token");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.locator("#displayName").fill("Demo Planner");
  await page.locator("#email").fill("planner@example.test");
  await page.locator("#password").fill("LongSecurePass1!");
  await page.locator("#authSubmit").click();

  const redirectTo = await page.evaluate(() => window.__laagSignupOptions.emailRedirectTo);
  const confirmationRedirect = new URL(redirectTo);
  expect(confirmationRedirect.searchParams.get("invite")).toBe("pending-demo-token");

  await expect(page.locator("#appShell")).toBeVisible();
  await expect(page.locator("#mainContent")).toContainText("Your next adventure starts here.");

  await page.locator('[data-action="new-trip"]').first().click();
  await page.locator('#modalBody input[name="name"]').fill("Mock trip to Cebu");
  await page.locator('#modalBody input[name="destination"]').fill("Cebu, Philippines");
  await page.locator('#modalBody input[name="budget_amount"]').fill("12000");
  await page.locator('#modalBody button[type="submit"]').click();

  await expect(page.locator("#mainContent")).toContainText("Mock trip to Cebu");
  await expect(page.locator("#mainContent")).toContainText("Cebu, Philippines");

  await page.locator('.nav-link[data-view="crew"]').click();
  await page.locator('[data-action="invite"]').click();
  await page.locator("#createInvite").click();

  const shownUrl = await page.locator("#inviteUrl").textContent();
  expect(shownUrl).toBeTruthy();
  const inviteUrl = new URL(shownUrl);
  const rawToken = inviteUrl.searchParams.get("invite");
  expect(rawToken).toMatch(/^[a-f0-9]{64}$/);

  const mockData = await page.evaluate(() => window.__laagMockStore);
  expect(mockData.trips).toHaveLength(1);
  expect(mockData.trips[0]).toMatchObject({
    name: "Mock trip to Cebu",
    destination: "Cebu, Philippines",
    budget_amount: 12000,
    currency_code: "PHP",
    owner_id: "mock-user-1"
  });
  expect(mockData.trip_members).toHaveLength(1);
  expect(mockData.trip_members[0]).toMatchObject({ user_id: "mock-user-1", role: "owner" });
  expect(mockData.trip_invites).toHaveLength(1);
  expect(mockData.trip_invites[0].token_hash).toMatch(/^[a-f0-9]{64}$/);
  expect(mockData.trip_invites[0].token_hash).not.toBe(rawToken);

  const expiresAt = Date.parse(mockData.trip_invites[0].expires_at);
  expect(expiresAt).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000);
  expect(expiresAt).toBeLessThan(Date.now() + 8 * 24 * 60 * 60 * 1000);
});

import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("runs sign-up, trip creation, and invite-link UI with an isolated Supabase mock", async ({ page }) => {
  test.setTimeout(120000);
  const mockSdk = [
    "(() => {",
    "  let user = { id: 'mock-user-1', email: 'planner@example.test', user_metadata: {} };",
    "  let currentSession = null;",
    "  let sequence = 0;",
    "  const tables = { profiles: [], trips: [], trip_members: [], trip_invites: [], itinerary_items: [], expenses: [], settlements: [], checklist_items: [], reservations: [], polls: [], trip_comments: [], activity_events: [], trip_photos: [], expense_splits: [], poll_options: [], poll_votes: [], storageFiles: [], rpcCalls: [] };",
    "  const listeners = [];",
    "  const mockIsMember = tripId => tables.trip_members.some(member => member.trip_id === tripId && member.user_id === user.id);",
    "  const mockRowTripId = (table, row) => {",
    "    if (table === 'trips') return row.id;",
    "    if (row.trip_id) return row.trip_id;",
    "    if (table === 'expense_splits') return tables.expenses.find(expense => expense.id === row.expense_id)?.trip_id || null;",
    "    if (table === 'poll_options' || table === 'poll_votes') return tables.polls.find(poll => poll.id === row.poll_id)?.trip_id || null;",
    "    return null;",
    "  };",
    "  const mockCanRead = (table, row) => {",
    "    if (table === 'trips') return row.owner_id === user.id || mockIsMember(row.id);",
    "    if (table === 'profiles') return row.id === user.id || tables.trip_members.some(mine => mine.user_id === user.id && tables.trip_members.some(theirs => theirs.trip_id === mine.trip_id && theirs.user_id === row.id));",
    "    if (table === 'trip_notifications') return row.recipient_id === user.id;",
    "    if (table === 'notification_preferences') return row.user_id === user.id;",
    "    const tripId = mockRowTripId(table, row);",
    "    return !tripId || mockIsMember(tripId);",
    "  };",
    "  class Query {",
    "    constructor(table) { this.table = table; this.mode = 'select'; this.payload = null; this.filters = []; this.returning = false; }",
    "    select() { if (this.mode === 'insert' || this.mode === 'update') this.returning = true; else this.mode = 'select'; return this; }",
    "    insert(payload) { this.mode = 'insert'; this.payload = payload; return this; }",
    "    update(payload) { this.mode = 'update'; this.payload = payload; return this; }",
    "    delete() { this.mode = 'delete'; return this; }",
    "    eq(field, value) { this.filters.push(row => row[field] === value); return this; }",
    "    is(field, value) { this.filters.push(row => value === null ? row[field] == null : row[field] === value); return this; }",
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
    "      return { data: rows.filter(row => mockCanRead(this.table, row) && this.filters.every(match => match(row))), error: null };",
    "    }",
    "    maybeSingle() { const result = this.run(); return Promise.resolve({ ...result, data: Array.isArray(result.data) ? (result.data[0] || null) : result.data }); }",
    "    single() { const result = this.run(); return Promise.resolve({ ...result, data: Array.isArray(result.data) ? (result.data[0] || null) : result.data }); }",
    "    then(resolve, reject) { return Promise.resolve(this.run()).then(resolve, reject); }",
    "  }",
    "  window.__laagMockStore = tables;",
    "  window.__laagSetMockUser = nextUser => {",
    "    currentSession = null;",
    "    listeners.forEach(callback => callback('SIGNED_OUT', null));",
    "    user = { ...nextUser, user_metadata: nextUser.user_metadata || {} };",
    "    currentSession = { access_token: 'mock-access-token', user };",
    "    listeners.forEach(callback => callback('SIGNED_IN', currentSession));",
    "  };",
    "  window.supabase = { createClient: () => ({",
    "    from: table => new Query(table),",
    "    rpc: async (name, args) => {",
"      tables.rpcCalls.push({ name, args });",
    "      if (name === 'transfer_trip_ownership') {",
    "        const trip = tables.trips.find(row => row.id === args.p_trip_id);",
    "        const previousOwner = tables.trip_members.find(row => row.trip_id === args.p_trip_id && row.user_id === trip?.owner_id);",
    "        const nextOwner = tables.trip_members.find(row => row.trip_id === args.p_trip_id && row.user_id === args.p_new_owner_id);",
    "        if (!trip || !previousOwner || !nextOwner || !['editor', 'viewer'].includes(nextOwner.role)) {",
    "          return { data: null, error: { message: 'Ownership transfer is not allowed' } };",
    "        }",
    "        previousOwner.role = 'editor';",
    "        nextOwner.role = 'owner';",
    "        trip.owner_id = args.p_new_owner_id;",
    "        return { data: args.p_new_owner_id, error: null };",
    "      }",
    "      if (name === 'archive_trip' || name === 'restore_trip') {",
"        const trip = tables.trips.find(row => row.id === args.p_trip_id);",
"        if (!trip) return { data: null, error: { message: 'Trip not found' } };",
"        if (name === 'archive_trip') { trip.archived_at = new Date().toISOString(); trip.archived_by = user.id; }",
"        else { trip.archived_at = null; trip.archived_by = null; }",
"        return { data: null, error: null };",
"      }",
"      if (name === 'begin_trip_deletion') return { data: null, error: null };",
"      if (name === 'delete_trip') {",
"        const tripId = args.p_trip_id;",
"        const expenseIds = new Set(tables.expenses.filter(row => row.trip_id === tripId).map(row => row.id));",
"        const pollIds = new Set(tables.polls.filter(row => row.trip_id === tripId).map(row => row.id));",
"        const optionIds = new Set(tables.poll_options.filter(row => pollIds.has(row.poll_id)).map(row => row.id));",
"        tables.trips = tables.trips.filter(row => row.id !== tripId);",
"        for (const key of ['trip_members','itinerary_items','expenses','settlements','checklist_items','reservations','polls','trip_comments','trip_invites','trip_photos']) tables[key] = tables[key].filter(row => row.trip_id !== tripId);",
"        tables.expense_splits = tables.expense_splits.filter(row => !expenseIds.has(row.expense_id));",
"        tables.poll_options = tables.poll_options.filter(row => !pollIds.has(row.poll_id));",
"        tables.poll_votes = tables.poll_votes.filter(row => !pollIds.has(row.poll_id) && !optionIds.has(row.option_id));",
"        return { data: null, error: null };",
"      }",
"      if (name === 'update_expense_with_equal_splits') {",
"        const expense = tables.expenses.find(row => row.id === args.p_expense_id);",
"        if (!expense) return { data: null, error: { message: 'Expense not found' } };",
"        Object.assign(expense, { title: args.p_title, amount: args.p_amount, category: args.p_category, paid_by_user_id: args.p_paid_by_user_id, expense_date: args.p_expense_date, notes: args.p_notes });",
"        const shares = tables.expense_splits.filter(row => row.expense_id === args.p_expense_id).sort((a, b) => a.user_id.localeCompare(b.user_id));",
"        const cents = Math.round(Number(args.p_amount) * 100), base = Math.floor(cents / shares.length), remainder = cents % shares.length;",
"        shares.forEach((row, index) => { row.share_amount = (base + (index < remainder ? 1 : 0)) / 100; });",
"        return { data: null, error: null };",
"      }",
"      if (name === 'update_poll_with_options') {",
"        const poll = tables.polls.find(row => row.id === args.p_poll_id);",
"        if (!poll) return { data: null, error: { message: 'Poll not found' } };",
"        poll.question = args.p_question;",
"        poll.is_closed = args.p_is_closed;",
"        const options = tables.poll_options.filter(row => row.poll_id === args.p_poll_id).sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')) || String(a.id).localeCompare(String(b.id)));",
"        options.forEach((option, index) => { if (index < args.p_option_labels.length) option.label = args.p_option_labels[index]; });",
"        if (args.p_option_labels.length < options.length) { const removed = new Set(options.slice(args.p_option_labels.length).map(row => row.id)); tables.poll_options = tables.poll_options.filter(row => !removed.has(row.id)); }",
"        args.p_option_labels.slice(options.length).forEach(label => tables.poll_options.push({ id: 'mock-option-' + (++sequence), poll_id: args.p_poll_id, label, created_at: new Date().toISOString() }));",
"        return { data: null, error: null };",
"      }",
"      return { data: 'mock-expense-atomic-id', error: null };",
"    },",
"    storage: { from: () => ({",
"      async list(prefix, options = {}) { if (!mockIsMember(prefix)) return { data: [], error: null }; const folder = prefix + '/'; const rowsByName = new Map(); for (const file of tables.storageFiles.filter(file => file.path.startsWith(folder))) { const remainder = file.path.slice(folder.length); const segment = remainder.split('/')[0]; if (!segment) continue; const isFolder = remainder.includes('/'); rowsByName.set(segment, isFolder ? { id: null, name: segment, metadata: null, created_at: file.created_at } : { id: 'mock-file-id', name: segment, metadata: file.metadata, created_at: file.created_at }); } const rows = [...rowsByName.values()]; return { data: rows.slice(options.offset || 0, (options.offset || 0) + (options.limit || 100)), error: null }; },",
"      async upload(path, file) { if (tables.storageFiles.some(f => f.path === path)) return { error: { message: 'The resource already exists', status: 409 } }; const row = { path, name: path.split('/').pop(), metadata: { size: file.size }, created_at: new Date().toISOString(), body: file }; tables.storageFiles.push(row); return { data: row, error: null }; },",
"      async download(path) { const file = tables.storageFiles.find(f => f.path === path); return file ? { data: file.body, error: null } : { data: null, error: { message: 'Object not found' } }; },",
"      async remove(paths) { const requested = new Set(paths); tables.storageFiles = tables.storageFiles.filter(f => !requested.has(f.path)); return { data: [], error: null }; },",
"      async createSignedUrl(path) { return { data: { signedUrl: 'https://signed.example.test/' + encodeURIComponent(path) }, error: null }; }",
"    }) },",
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

  // Offline and reconnect events should update the sync status and trigger a workspace reload.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: false });
    window.dispatchEvent(new Event("offline"));
  });
  await expect(page.locator("#syncStatusText")).toHaveText("Offline · local drafts stay on this device");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
    window.dispatchEvent(new Event("online"));
  });
  await expect(page.locator("#syncStatusText")).toHaveText("Syncing…");
  await expect(page.locator("#mainContent")).toContainText("Mock trip to Cebu");

  const notificationTripId = await page.evaluate(() => window.__laagMockStore.trips[0].id);
  await page.evaluate((tripId) => {
    window.__laagMockStore.trip_notifications.push({
      id: "mock-notification-1", trip_id: tripId, recipient_id: "mock-user-1",
      notification_kind: "activity", category: "plans", activity_event_id: "mock-event-1",
      reminder_key: null, title: "Demo Traveler updated the itinerary",
      body: "Updated an itinerary activity", read_at: null, created_at: new Date().toISOString()
    });
  }, notificationTripId);
  await page.locator("#notificationToggle").click();
  await expect(page.locator("#notificationPanel")).toBeVisible();
  await expect(page.locator("#notificationPanel")).toContainText("Demo Traveler updated the itinerary");
  await page.locator("#notificationPreferences").click();
  await expect(page.locator("#notificationPanel")).toContainText("Notification preferences");
  await page.locator('[data-notification-pref="expenses"]').uncheck();
  await page.locator('#notificationPanel select[name="reminder_days_before"]').selectOption("3");
  await page.locator("#saveNotificationPreferences").click();
  await expect(page.locator("#toast")).toContainText("Notification preferences saved.");
  const savedPreferences = await page.evaluate(() => window.__laagMockStore.notification_preferences[0]);
  expect(savedPreferences).toMatchObject({ user_id: "mock-user-1", expenses: false, reminders: true, reminder_days_before: 3 });
  await page.locator("#notificationMarkAll").click();
  const notificationReadAt = await page.evaluate(() => window.__laagMockStore.trip_notifications[0].read_at);
  expect(notificationReadAt).toBeTruthy();
  await page.locator('[data-open-notification="mock-notification-1"]').click();
  await expect(page.locator("#mainContent h1")).toHaveText("Calendar & routes");

  await page.locator('.nav-link[data-view="crew"]').click();
  await page.locator('[data-action="invite"]').click();
  await page.locator("#createInvite").click();

  const shownUrl = await page.locator("#inviteUrlInput").inputValue();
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

  await page.evaluate(() => {
    window.__copiedInviteLinks = [];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async value => window.__copiedInviteLinks.push(value) }
    });
  });
  await page.locator("#copyInvite").click();
  const copyCheck = await page.evaluate(() => ({
    inviteCount: window.__laagMockStore.trip_invites.length,
    copied: window.__copiedInviteLinks[0]
  }));
  expect(copyCheck.inviteCount).toBe(1);
  expect(copyCheck.copied).toBe(shownUrl);

  const expiresAt = Date.parse(mockData.trip_invites[0].expires_at);
  expect(expiresAt).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000);

  await page.locator("#modalClose").click();

  const tripId = await page.evaluate(() => window.__laagMockStore.trips[0].id);
  await page.evaluate((id) => {
    const store = window.__laagMockStore;
    store.trip_members.push({ id: "member-2", trip_id: id, user_id: "mock-user-2", role: "editor", joined_at: new Date().toISOString() });
    store.trip_members.push({ id: "member-3", trip_id: id, user_id: "mock-user-3", role: "viewer", joined_at: new Date().toISOString() });
    store.profiles.push({ id: "mock-user-2", display_name: "Demo Traveler", avatar_url: null });
    store.profiles.push({ id: "mock-user-3", display_name: "Demo Viewer", avatar_url: null });
    store.settlements.push({ id: "settlement-1", trip_id: id, from_user_id: "mock-user-2", to_user_id: "mock-user-1", amount: 150, settled_at: "2026-12-22T06:00:00.000Z", created_by: "mock-user-1" });
    store.activity_events.push({ id: "event-1", trip_id: id, actor_id: "mock-user-1", actor_name: "Demo Planner", action: "updated", entity_type: "itinerary", entity_id: "activity-1", summary: "Updated an itinerary activity", created_at: new Date().toISOString() });
    store.itinerary_items.push({ id: "activity-1", trip_id: id, title: "Mock beach walk", activity_date: "2026-12-25", start_time: "09:00:00", end_time: "10:00:00", location: "Mactan", category: "activity", cost: 0, notes: "Meet at the lobby", created_by: "mock-user-1" });
    store.expenses.push({ id: "expense-1", trip_id: id, title: "Mock dinner", amount: 1200, category: "Food & drinks", paid_by_user_id: "mock-user-1", expense_date: "2026-12-22", notes: "Test expense", created_by: "mock-user-1" });
    store.expense_splits.push({ expense_id: "expense-1", user_id: "mock-user-1", share_amount: 600 });
    store.expense_splits.push({ expense_id: "expense-1", user_id: "mock-user-2", share_amount: 600 });
    store.checklist_items.push({ id: "task-1", trip_id: id, title: "Pack passport", list_name: "Before you go", assigned_to: "mock-user-1", due_date: "2026-12-24", is_done: false, created_by: "mock-user-1" });
    store.reservations.push({ id: "reservation-1", trip_id: id, title: "Flight to Cebu", reservation_type: "flight", status: "confirmed", provider: "Demo Air", confirmation_code: "TEST123", start_at: "2026-12-25T11:00:00.000Z", end_at: "2026-12-25T12:00:00.000Z", amount: 500, location: "Mactan airport", notes: "Test booking", created_by: "mock-user-1" });
    store.reservations.push({ id: "reservation-2", trip_id: id, title: "Mock overlap tour", reservation_type: "activity", status: "confirmed", provider: "Demo Tours", start_at: new Date(2026, 11, 26, 9, 30).toISOString(), end_at: new Date(2026, 11, 26, 10, 30).toISOString(), amount: 200, location: "Cebu City", notes: "Overlap fixture", created_by: "mock-user-1" });
    store.reservations.push({ id: "reservation-3", trip_id: id, title: "Hotel stay", reservation_type: "stay", status: "confirmed", provider: "Mock Hotel", start_at: "2026-12-27T14:00:00.000Z", end_at: "2026-12-29T10:00:00.000Z", amount: 3000, location: "Cebu City", notes: "Check-in and check-out", created_by: "mock-user-1" });
    store.polls.push({ id: "poll-1", trip_id: id, question: "Where should we eat?", is_closed: false, created_by: "mock-user-1" });
    store.poll_options.push({ id: "option-1", poll_id: "poll-1", label: "Beachside cafe", created_at: "2026-12-22T00:00:00.000Z" });
    store.poll_options.push({ id: "option-2", poll_id: "poll-1", label: "Sunset cruise", created_at: "2026-12-22T00:00:01.000Z" });
    store.trip_comments.push({ id: "comment-1", trip_id: id, body: "Meet at the lobby", author_id: "mock-user-1", created_at: new Date().toISOString() });
  }, tripId);
  await page.locator(".trip-item").click();

  // V2.0: hand ownership to an existing member. The current owner becomes an editor.
  await page.locator('.nav-link[data-view="crew"]').click();
  await expect(page.locator('[data-transfer-owner="mock-user-2"]')).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await page.locator('[data-transfer-owner="mock-user-2"]').click();
  await expect(page.locator("#toast")).toContainText("Ownership transferred to Demo Traveler. You are now an editor.");
  const ownershipHandover = await page.evaluate(() => {
    const store = window.__laagMockStore;
    return {
      ownerId: store.trips[0].owner_id,
      previousOwnerRole: store.trip_members.find(row => row.user_id === "mock-user-1").role,
      newOwnerRole: store.trip_members.find(row => row.user_id === "mock-user-2").role,
      calls: store.rpcCalls.filter(call => call.name === "transfer_trip_ownership")
    };
  });
  expect(ownershipHandover).toMatchObject({
    ownerId: "mock-user-2",
    previousOwnerRole: "editor",
    newOwnerRole: "owner"
  });
  expect(ownershipHandover.calls).toHaveLength(1);
  expect(ownershipHandover.calls[0].args).toMatchObject({ p_trip_id: tripId, p_new_owner_id: "mock-user-2" });
  await expect(page.locator('[data-transfer-owner]')).toHaveCount(0);
  await expect(page.locator('[data-action="invite"]')).toHaveCount(0);

  // Reset fixture ownership for the remaining owner-only journey checks.
  await page.evaluate(() => {
    const store = window.__laagMockStore;
    store.trips[0].owner_id = "mock-user-1";
    store.trip_members.find(row => row.user_id === "mock-user-1").role = "owner";
    store.trip_members.find(row => row.user_id === "mock-user-2").role = "editor";
  });
  await page.locator(".trip-item").click();

  const ownerPages = [
    ["itinerary", "Itinerary", "Mock beach walk"],
    ["calendar", "Calendar & routes", "Mock beach walk"],
    ["expenses", "Shared expenses", "Mock dinner"],
    ["checklists", "Trip checklists", "Pack passport"],
    ["reservations", "Reservations", "Flight to Cebu"],
    ["decisions", "Group polls", "Where should we eat?"],
    ["crew", "Your travel crew", "Demo Planner"],
    ["memories", "Trip memories", "No memories yet"],
    ["files", "Files & tickets", "Shared documents"]
  ];
  for (const [view, heading, content] of ownerPages) {
    await page.locator(`.nav-link[data-view="${view}"]`).click();
    await expect(page.locator("#mainContent h1")).toHaveText(heading);
    await expect(page.locator("#mainContent")).toContainText(content);
  }

  await page.locator('.nav-link[data-view="calendar"]').click();
  await page.locator('[data-calendar-mode="week"]').click();
  await expect(page.locator('.calendar-grid .calendar-day')).toHaveCount(7);
  await page.locator('[data-calendar-mode="day"]').click();
  await expect(page.locator('.calendar-grid .calendar-day')).toHaveCount(1);
  await page.locator('[data-calendar-mode="month"]').click();
  await expect(page.locator('.calendar-grid .calendar-day')).toHaveCount(42);
  await page.locator('[data-calendar-date="2026-12-28"]').click();
  await expect(page.locator("#mainContent")).toContainText("Hotel stay");
  await expect(page.locator("#mainContent")).toContainText("Continues");
  await page.locator('[data-calendar-date="2026-12-25"]').click();
  await expect(page.locator("#mainContent")).toContainText("Mock beach walk");
  await expect(page.locator("#mainContent")).toContainText("Flight to Cebu");
  await expect(page.locator(".calendar-route-button")).toHaveAttribute("href", /google\.com\/maps\/dir/);
  const exportPromise = page.waitForEvent("download");
  await page.locator("#calendarExport").click();
  const calendarDownload = await exportPromise;
  expect(calendarDownload.suggestedFilename()).toBe("mock-trip-to-cebu.ics");
  const calendarFile = await readFile(await calendarDownload.path(), "utf8");
  expect(calendarFile).toContain("BEGIN:VCALENDAR");
  expect(calendarFile).toContain("SUMMARY:Mock beach walk");
  expect(calendarFile).toContain("SUMMARY:Flight to Cebu");
  expect(calendarFile).toContain("DTEND:20261229T100000");
  page.once("dialog", dialog => dialog.accept());
  await page.locator('[data-calendar-event="activity-1"]').dragTo(page.locator('[data-calendar-date="2026-12-26"]'));
  await expect(page.locator("#toast")).toContainText("Activity moved with an overlap.");
  expect(await page.evaluate(() => window.__laagMockStore.itinerary_items.find(item => item.id === "activity-1").activity_date)).toBe("2026-12-26");

  await page.locator('.nav-link[data-view="itinerary"]').click();
  await page.locator('[data-edit-itinerary="activity-1"]').click();
  await expect(page.locator('#modalBody input[name="title"]')).toHaveValue("Mock beach walk");
  await page.locator('#modalBody input[name="title"]').fill("Updated beach walk");
  await page.locator('#modalBody input[name="location"]').fill("Shangri-La Mactan");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("#mainContent")).toContainText("Updated beach walk");
  const editedActivity = await page.evaluate(() => window.__laagMockStore.itinerary_items[0]);
  expect(editedActivity).toMatchObject({ title: "Updated beach walk", location: "Shangri-La Mactan" });

  await page.locator('.nav-link[data-view="expenses"]').click();
  await expect(page.locator("#mainContent")).toContainText("Repayment history");
  await expect(page.locator(".budget-dashboard")).toBeVisible();
  await expect(page.locator(".budget-dashboard")).toContainText("Spending by category");
  await expect(page.locator(".budget-dashboard")).toContainText("Member contributions");
  const reportPopupPromise=page.waitForEvent("popup");
  await page.locator('#mainContent [data-action="export-report"]').click();
  const reportPopup=await reportPopupPromise;
  await expect(reportPopup.locator("body")).toContainText("Mock trip to Cebu");
  await expect(reportPopup.locator("body")).toContainText("Trip itinerary");
  await expect(reportPopup.locator("body")).toContainText("Updated beach walk");
  await expect(reportPopup.locator("body")).toContainText("Mock dinner");
  await expect(reportPopup.locator("body")).toContainText("Member balances");
  await reportPopup.close();

  const suggestedRepayment=page.locator('[data-suggest-settlement]');
  await expect(suggestedRepayment).toHaveCount(1);
  await suggestedRepayment.click();
  await expect(page.locator('#modalBody select[name="from_user_id"]')).toHaveValue("mock-user-2");
  await expect(page.locator('#modalBody select[name="to_user_id"]')).toHaveValue("mock-user-1");
  await expect(page.locator('#modalBody input[name="amount"]')).toHaveValue("450");
  await page.locator("#modalClose").click();
  await expect(page.locator("#modalBackdrop")).toBeHidden();

  await page.evaluate(() => {
    const expense=window.__laagMockStore.expenses.find(row=>row.id==="expense-1");
    expense.title='=HYPERLINK("https://example.test","unsafe")';
    expense.notes='@SUM(1,1)';
  });
  const csvDownloadPromise=page.waitForEvent("download");
  await page.locator('#mainContent [data-action="export-csv"]').click();
  const csvDownload=await csvDownloadPromise;
  expect(csvDownload.suggestedFilename()).toBe("mock-trip-to-cebu-expenses.csv");
  const csvText=await readFile(await csvDownload.path(),"utf8");
  expect(csvText.charCodeAt(0)).toBe(0xFEFF);
  expect(csvText).toContain(`'=HYPERLINK(""https://example.test"",""unsafe"")`);
  expect(csvText).toContain("'@SUM(1,1)");
  await page.evaluate(() => {
    const expense=window.__laagMockStore.expenses.find(row=>row.id==="expense-1");
    expense.title="Mock dinner";
    expense.notes="Test expense";
  });

  await expect(page.locator("#mainContent")).toContainText("Demo Traveler paid Demo Planner");
  await page.locator('[data-edit-settlement="settlement-1"]').click();
  await expect(page.locator('#modalBody select[name="from_user_id"]')).toHaveValue("mock-user-2");
  await expect(page.locator('#modalBody select[name="to_user_id"]')).toHaveValue("mock-user-1");
  await expect(page.locator('#modalBody input[name="amount"]')).toHaveValue("150");
  await page.locator('#modalBody input[name="amount"]').fill("200");
  await page.getByRole("button", { name: "Save repayment changes" }).click();
  await expect(page.locator("#toast")).toContainText("Repayment updated");
  expect(await page.evaluate(() => window.__laagMockStore.settlements[0].amount)).toBe(200);
  page.once("dialog", dialog => dialog.accept());
  await page.locator('[data-delete-settlement="settlement-1"]').click();
  await expect(page.locator("#mainContent")).toContainText("No repayments recorded yet");
  await page.locator('[data-action="settlement"]').click();
  await page.locator('#modalBody input[name="amount"]').fill("125");
  await page.getByRole("button", { name: "Save repayment" }).click();
  await expect(page.locator("#toast")).toContainText("Repayment recorded");
  expect(await page.evaluate(() => window.__laagMockStore.settlements)).toHaveLength(1);
  await page.locator('[data-action="add-expense"]').click();
  await page.locator('#modalBody input[name="title"]').fill("Atomic RPC test");
  await page.locator('#modalBody input[name="amount"]').fill("125.50");
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page.locator("#toast")).toContainText("Expense and equal split saved");
  const expenseRpcCalls = await page.evaluate(() => window.__laagMockStore.rpcCalls.filter(call => call.name === "create_expense_with_equal_splits"));
  expect(expenseRpcCalls).toHaveLength(1);
  expect(expenseRpcCalls[0].args.p_amount).toBe(125.5);
  await page.locator('[data-edit-expense="expense-1"]').click();
  await expect(page.locator('#modalBody input[name="title"]')).toHaveValue("Mock dinner");
  await page.locator('#modalBody input[name="title"]').fill("Updated mock dinner");
  await page.locator('#modalBody input[name="amount"]').fill("1500.75");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("#toast")).toContainText("member shares updated");
  const editedExpense = await page.evaluate(() => ({ expense: window.__laagMockStore.expenses[0], splits: window.__laagMockStore.expense_splits }));
  expect(editedExpense.expense).toMatchObject({ title: "Updated mock dinner", amount: 1500.75 });
  expect(editedExpense.splits).toHaveLength(2);
  expect(editedExpense.splits.reduce((total, split) => total + split.share_amount, 0)).toBe(1500.75);
  expect(editedExpense.splits.map(split => split.share_amount).sort((a, b) => a - b)).toEqual([750.37, 750.38]);
  const expenseUpdateCalls = await page.evaluate(() => window.__laagMockStore.rpcCalls.filter(call => call.name === "update_expense_with_equal_splits"));
  expect(expenseUpdateCalls).toHaveLength(1);
  expect(expenseUpdateCalls[0].args.p_expense_id).toBe("expense-1");

  await page.locator('.nav-link[data-view="crew"]').click();
  await expect(page.locator("#activeInviteList")).toContainText("Unused invite");
  page.once("dialog", dialog => dialog.accept());
  await page.locator('[data-revoke-invite]').click();
  await expect(page.locator("#activeInviteList")).toContainText("No unused invitation links");
  const revokedInviteCount = await page.evaluate(() => window.__laagMockStore.trip_invites.length);
  expect(revokedInviteCount).toBe(0);

  await page.locator('.nav-link[data-view="checklists"]').click();
  await page.locator('[data-edit-task="task-1"]').click();
  await expect(page.locator('#modalBody input[name="title"]')).toHaveValue("Pack passport");
  await page.locator('#modalBody input[name="title"]').fill("Pack passport and visa");
  await page.locator('#modalBody input[name="due_date"]').fill("2026-12-23");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("#toast")).toContainText("Checklist item updated");
  const editedTask = await page.evaluate(() => window.__laagMockStore.checklist_items[0]);
  expect(editedTask).toMatchObject({ title: "Pack passport and visa", due_date: "2026-12-23", is_done: false });
  const taskRow = page.locator(".checklist-item").filter({ hasText: "Pack passport and visa" });
  await expect(taskRow.locator("label.checklist-toggle")).toHaveCount(1);
  await expect(taskRow.locator("label button")).toHaveCount(0);
  await expect(taskRow.locator("button[data-delete-task]")).toHaveCount(1);

  const legacyContent = "%PDF-1.4 mock flight ticket";
  await page.evaluate(({ id, content }) => {
    const body = new Blob([content], { type: "application/pdf" });
    const name = "12345678-1234-1234-1234-123456789abc-flight-ticket.pdf";
    window.__laagMockStore.storageFiles.push({
      path: id + "/" + name,
      name,
      metadata: { size: body.size },
      created_at: new Date().toISOString(),
      body
    });
  }, { id: tripId, content: legacyContent });

  await page.locator('.nav-link[data-view="memories"]').click();
  await expect(page.locator("#mainContent h1")).toHaveText("Trip memories");
  await expect(page.locator("#mainContent")).toContainText("No memories yet");
  const filesBeforePhotoUpload = await page.evaluate(() => window.__laagMockStore.storageFiles.length);
  await page.locator("#memoryPhotoFiles").setInputFiles({
    name: "cebu-sunset.png",
    mimeType: "image/png",
    buffer: Buffer.from("mock-image-bytes")
  });
  await page.locator('#memoriesUploadForm input[name="caption"]').fill("Sunset with the crew");
  await page.getByRole("button", { name: "Upload photos" }).click();
  await expect(page.locator(".memory-card")).toHaveCount(1);
  await expect(page.locator(".memory-card")).toContainText("Sunset with the crew");
  const photoRecord = await page.evaluate(() => window.__laagMockStore.trip_photos[0]);
  expect(photoRecord).toMatchObject({ trip_id: tripId, uploaded_by: "mock-user-1", caption: "Sunset with the crew" });
  expect(photoRecord.storage_path).toMatch(new RegExp("^" + tripId + "/photos/"));
  expect(await page.evaluate(() => window.__laagMockStore.storageFiles.length)).toBe(filesBeforePhotoUpload + 1);
  await page.locator('[data-photo-preview]').click();
  await expect(page.locator("#memoryCaption")).toHaveValue("Sunset with the crew");
  await page.locator("#memoryCaption").fill("Golden hour in Cebu");
  await page.getByRole("button", { name: "Save caption" }).click();
  await expect(page.locator(".memory-card")).toContainText("Golden hour in Cebu");
  await page.locator('[data-photo-preview]').click();
  await expect(page.locator("#memoryCaption")).toHaveValue("Golden hour in Cebu");
  page.once("dialog", dialog => dialog.accept());
  await page.locator("#deleteMemoryPhoto").click();
  await expect(page.locator(".memory-card")).toHaveCount(0);
  expect(await page.evaluate(() => window.__laagMockStore.trip_photos.length)).toBe(0);
  expect(await page.evaluate(() => window.__laagMockStore.storageFiles.length)).toBe(filesBeforePhotoUpload);
  await page.locator('.nav-link[data-view="files"]').click();
  await expect(page.locator("#fileUploadForm")).toHaveCount(1);
  await expect(page.locator('#fileUploadForm input[type="file"]')).toHaveCount(1);
  await expect(page.locator("#mainContent input[type=file]")).toHaveCount(1);
  const ticket = { name: "flight-ticket.pdf", mimeType: "application/pdf", buffer: Buffer.from(legacyContent) };
  await page.locator('#fileUploadForm input[type="file"]').setInputFiles(ticket);
  await page.getByRole("button", { name: "Upload file" }).click();
  await expect(page.locator(".file-card")).toHaveCount(1);
  await expect(page.locator(".file-card b")).toHaveText("flight-ticket.pdf");

  await page.locator('#fileUploadForm input[type="file"]').setInputFiles(ticket);
  await page.getByRole("button", { name: "Upload file" }).click();
  await expect(page.locator("#toast")).toContainText("already stored");
  await expect(page.locator(".file-card")).toHaveCount(1);
  const storedOnce = await page.evaluate(() => window.__laagMockStore.storageFiles.length);
  expect(storedOnce).toBe(1);

  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.locator(".file-card")).toHaveCount(0);
  const removedCount = await page.evaluate(() => window.__laagMockStore.storageFiles.length);
  expect(removedCount).toBe(0);

  await page.locator('#fileUploadForm input[type="file"]').setInputFiles(ticket);
  await page.getByRole("button", { name: "Upload file" }).click();
  await expect(page.locator(".file-card")).toHaveCount(1);

  await page.locator('#fileUploadForm input[type="file"]').setInputFiles(ticket);
  await page.getByRole("button", { name: "Upload file" }).click();
  await expect(page.locator("#toast")).toContainText("already stored");
  const hashStoredOnce = await page.evaluate(() => window.__laagMockStore.storageFiles.length);
  expect(hashStoredOnce).toBe(1);

  await page.locator('.nav-link[data-view="reservations"]').click();
  await expect(page.locator('#mainContent input[type="file"]')).toHaveCount(0);
  await page.locator('[data-edit-reservation="reservation-1"]').click();
  await expect(page.locator('#modalBody input[name="title"]')).toHaveValue("Flight to Cebu");
  await page.locator('#modalBody input[name="title"]').fill("Updated flight to Cebu");
  await page.locator('#modalBody input[name="end_at"]').fill("2026-12-25T19:00");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("#toast")).toContainText("Reservation updated");
  const editedReservation = await page.evaluate(() => window.__laagMockStore.reservations[0]);
  expect(editedReservation.title).toBe("Updated flight to Cebu");
  expect(editedReservation.end_at).toBeTruthy();

  await page.locator('.nav-link[data-view="overview"]').click();
  await expect(page.locator("#mainContent")).toContainText("WORKSPACE HISTORY");
  await expect(page.locator("#mainContent")).toContainText("Updated an itinerary activity");
  await expect(page.locator("#mainContent")).toContainText("NEXT BOOKINGS");
  await page.locator('[data-edit-comment="comment-1"]').click();
  await page.locator('#modalBody textarea[name="body"]').fill("Meet by the main lobby");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.locator("#mainContent")).toContainText("Meet by the main lobby");
  const changedNote = await page.evaluate(() => window.__laagMockStore.trip_comments[0].body);
  expect(changedNote).toBe("Meet by the main lobby");
  page.once("dialog", dialog => dialog.accept());
  await page.locator('[data-delete-comment="comment-1"]').click();
  await expect(page.locator("#mainContent")).toContainText("A place for updates, reminders and little ideas.");
  expect(await page.evaluate(() => window.__laagMockStore.trip_comments)).toHaveLength(0);

  await page.locator('.nav-link[data-view="decisions"]').click();
  await page.locator('[data-edit-poll="poll-1"]').click();
  await expect(page.locator('#modalBody input[name="question"]')).toHaveValue("Where should we eat?");
  await page.locator('#modalBody input[name="question"]').fill("Where should dinner be?");
  await page.locator('#modalBody input[name="option1"]').fill("Mactan seaside cafe");
  await page.locator('#modalBody input[name="option3"]').fill("Lapu-Lapu seafood");
  await page.locator('#modalBody select[name="is_closed"]').selectOption("true");
  await page.getByRole("button", { name: "Save poll changes" }).click();
  await expect(page.locator("#toast")).toContainText("Poll and options updated");
  await expect(page.locator("#mainContent")).toContainText("Where should dinner be?");
  const editedPoll = await page.evaluate(() => ({ poll: window.__laagMockStore.polls[0], options: window.__laagMockStore.poll_options.filter(option => option.poll_id === "poll-1") }));
  expect(editedPoll.poll.question).toBe("Where should dinner be?");
  expect(editedPoll.poll.is_closed).toBe(true);
  expect(editedPoll.options).toHaveLength(3);
  expect(editedPoll.options.map(option => option.label)).toEqual(["Mactan seaside cafe", "Sunset cruise", "Lapu-Lapu seafood"]);
  await page.locator('[data-edit-poll="poll-1"]').click();
  await page.locator('#modalBody select[name="is_closed"]').selectOption("false");
  await page.getByRole("button", { name: "Save poll changes" }).click();
  await expect(page.locator("#mainContent")).toContainText("CREW VOTE");

  await page.evaluate((id) => {
    const store = window.__laagMockStore;
    const path = id + "/photos/viewer-memory.png";
    store.storageFiles.push({ path, name: "viewer-memory.png", metadata: { size: 12 }, created_at: new Date().toISOString(), body: new Blob(["viewer-photo"], { type: "image/png" }) });
    store.trip_photos.push({ id: "viewer-memory-row", trip_id: id, uploaded_by: "mock-user-2", storage_path: path, caption: "Crew ferry ride", created_at: new Date().toISOString() });
  }, tripId);
  await page.evaluate(() => window.__laagSetMockUser({ id: "mock-user-2", email: "editor@example.test" }));
  await expect(page.locator("#commentForm")).toBeVisible();
  await expect(page.locator("#mainContent h1")).toHaveText("Let’s make this one count.");
  await expect(page.locator('[data-action="invite"]')).toHaveCount(0);
  await page.locator('.nav-link[data-view="itinerary"]').click();
  await expect(page.locator('[data-action="add-activity"]')).toBeVisible();
  await page.locator('.nav-link[data-view="decisions"]').click();
  await expect(page.locator('[data-vote]')).toHaveCount(3);
  await page.locator('.nav-link[data-view="crew"]').click();
  await expect(page.locator("#mainContent")).toContainText("EDITOR");
  await expect(page.locator('[data-member-role]')).toHaveCount(0);
  await expect(page.locator('[data-transfer-owner]')).toHaveCount(0);
  await expect(page.locator('[data-remove-member]')).toHaveCount(0);

  await page.evaluate(() => {
    window.__laagMockStore.trip_comments.push({ id: "comment-other", trip_id: window.__laagMockStore.trips[0].id, body: "Editor-only note", author_id: "mock-user-2", created_at: new Date().toISOString() });
    window.__laagSetMockUser({ id: "mock-user-3", email: "viewer@example.test" });
  });
  await expect(page.locator("#mainContent h1")).toHaveText("Let’s make this one count.");
  await expect(page.locator('[data-action="invite"]')).toHaveCount(0);
  await expect(page.locator("#commentForm")).toHaveCount(0);
  await expect(page.locator("#mainContent")).toContainText("You have view-only access. Owners and editors can post trip notes.");
  await expect(page.locator("#mainContent")).toContainText("Editor-only note");
  await expect(page.locator('[data-edit-comment]')).toHaveCount(0);
  await expect(page.locator('[data-delete-comment]')).toHaveCount(0);

  await page.locator('.nav-link[data-view="itinerary"]').click();
  await expect(page.locator('[data-action="add-activity"]')).toHaveCount(0);
  await expect(page.locator('[data-edit-itinerary]')).toHaveCount(0);
  await page.locator('.nav-link[data-view="expenses"]').click();
  await expect(page.locator('[data-action="add-expense"]')).toHaveCount(0);
  await expect(page.locator('[data-edit-expense]')).toHaveCount(0);
  await expect(page.locator('[data-action="settlement"]')).toHaveCount(0);
  await page.locator('.nav-link[data-view="calendar"]').click();
  await expect(page.locator('[data-calendar-event="activity-1"]')).toHaveAttribute("draggable", "false");
  await expect(page.locator('[data-calendar-edit-activity]')).toHaveCount(0);
  await expect(page.locator('[data-calendar-edit-reservation]')).toHaveCount(0);
  await expect(page.locator('[data-edit-settlement]')).toHaveCount(0);
  await expect(page.locator('[data-delete-settlement]')).toHaveCount(0);
  await page.locator('.nav-link[data-view="checklists"]').click();
  await expect(page.locator('[data-action="add-task"]')).toHaveCount(0);
  await expect(page.locator('[data-edit-task]')).toHaveCount(0);
  await expect(page.locator('[data-delete-task]')).toHaveCount(0);
  await expect(page.locator('[data-task-toggle]')).toBeDisabled();
  await page.locator('.nav-link[data-view="reservations"]').click();
  await expect(page.locator('[data-action="add-reservation"]')).toHaveCount(0);
  await expect(page.locator('[data-edit-reservation]')).toHaveCount(0);
  await expect(page.locator('[data-delete-reservation]')).toHaveCount(0);
  await page.locator('.nav-link[data-view="decisions"]').click();
  await expect(page.locator('[data-action="add-poll"]')).toHaveCount(0);
  await expect(page.locator('[data-edit-poll]')).toHaveCount(0);
  await expect(page.locator('[data-vote]')).toHaveCount(0);
  await expect(page.locator("#mainContent")).toContainText("CREW VOTE");
  await page.locator('.nav-link[data-view="memories"]').click();
  await expect(page.locator("#mainContent h1")).toHaveText("Trip memories");
  await expect(page.locator(".memory-card")).toHaveCount(1);
  await expect(page.locator(".memory-card")).toContainText("Crew ferry ride");
  await expect(page.locator("#memoriesUploadForm")).toHaveCount(0);
  await expect(page.locator("#memoryPhotoFiles")).toHaveCount(0);
  await page.locator('[data-photo-preview]').click();
  await expect(page.locator(".memory-preview-caption")).toContainText("Crew ferry ride");
  await expect(page.locator("#memoryCaption")).toHaveCount(0);
  await expect(page.locator("#deleteMemoryPhoto")).toHaveCount(0);
  await page.locator("#modalClose").click();
  await page.evaluate(() => {
    const store=window.__laagMockStore;
    store.trip_photos=store.trip_photos.filter(photo=>photo.id!=="viewer-memory-row");
    store.storageFiles=store.storageFiles.filter(file=>!file.path.endsWith("/photos/viewer-memory.png"));
  });
  await page.locator('.nav-link[data-view="files"]').click();
  await expect(page.locator("#fileUploadForm")).toHaveCount(0);
  await expect(page.locator('[data-remove-file]')).toHaveCount(0);
  await expect(page.locator(".file-card")).toHaveCount(1);
  await page.locator('.nav-link[data-view="crew"]').click();
  await expect(page.locator('[data-action="invite"]')).toHaveCount(0);
  await expect(page.locator("#mainContent")).toContainText("VIEWER");
  await page.locator('.nav-link[data-view="overview"]').click();
  await expect(page.getByRole("button", { name: "Edit trip" })).toHaveCount(0);

  await page.evaluate(() => window.__laagSetMockUser({ id: "mock-user-4", email: "outsider@example.test" }));
  const outsiderReads = await page.evaluate(async tripId => {
    const db = window.supabase.createClient();
    const [trips, members, comments, polls] = await Promise.all([
      db.from("trips").select("*"),
      db.from("trip_members").select("*").eq("trip_id", tripId),
      db.from("trip_comments").select("*").eq("trip_id", tripId),
      db.from("polls").select("*").eq("trip_id", tripId)
    ]);
    return { trips: trips.data.length, members: members.data.length, comments: comments.data.length, polls: polls.data.length };
  }, tripId);
  expect(outsiderReads).toEqual({ trips: 0, members: 0, comments: 0, polls: 0 });
  await expect(page.locator(".trip-item")).toHaveCount(0);

  await page.evaluate(() => window.__laagSetMockUser({ id: "mock-user-1", email: "planner@example.test" }));
  await expect(page.getByRole("button", { name: "Edit trip" })).toBeVisible();

  await page.evaluate((id) => {
    const store = window.__laagMockStore;
    store.storageFiles.push({
      path: id + "/photos/nested-photo.png",
      name: "nested-photo.png",
      metadata: { size: 12 },
      created_at: new Date().toISOString(),
      body: new Blob(["nested-photo"], { type: "image/png" })
    });
    store.trip_photos.push({
      id: "nested-photo-row", trip_id: id, uploaded_by: "mock-user-1",
      storage_path: id + "/photos/nested-photo.png", caption: "Nested folder cleanup test",
      created_at: new Date().toISOString()
    });
  }, tripId);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("#mobileTabBar")).toBeVisible();
  await expect(page.locator("#mobileMenu")).toBeHidden();
  await page.locator('[data-mobile-view="memories"]').click();
  const hasMemoriesOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasMemoriesOverflow).toBe(false);
  await page.locator("#mobileMore").click();
  await expect(page.locator("#sidebar")).toHaveClass(/open/);
  await page.locator('.nav-link[data-view="files"]').click();
  const hasHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasHorizontalOverflow).toBe(false);

  await page.evaluate(() => { window.__laagMockStore.trip_members[0].role = "owner"; });
  await page.locator("#mobileMore").click();
  await page.locator(".trip-item").click();
  await expect(page.getByRole("button", { name: "Edit trip" })).toBeVisible();
  const beforeArchiveData=await page.evaluate(()=>({
    trips:window.__laagMockStore.trips.length,
    activities:window.__laagMockStore.itinerary_items.length,
    expenses:window.__laagMockStore.expenses.length,
    photos:window.__laagMockStore.trip_photos.length,
    files:window.__laagMockStore.storageFiles.length
  }));

  await page.getByRole("button", { name: "Archive trip" }).click();
  await page.locator('#modalBody input[name="confirmName"]').fill("Mock trip to Cebu");
  await page.locator('#modalBody button[type="submit"]').click();
  await expect(page.locator("#mainContent h1")).toHaveText("Archived trips");
  await expect(page.locator(".archive-card")).toContainText("Mock trip to Cebu");
  const archiveCalls=await page.evaluate(()=>window.__laagMockStore.rpcCalls.filter(call=>call.name==="archive_trip"));
  expect(archiveCalls).toHaveLength(1);
  const preservedAfterArchive=await page.evaluate(()=>({
    trips:window.__laagMockStore.trips.length,
    activities:window.__laagMockStore.itinerary_items.length,
    expenses:window.__laagMockStore.expenses.length,
    photos:window.__laagMockStore.trip_photos.length,
    files:window.__laagMockStore.storageFiles.length
  }));
  expect(preservedAfterArchive).toEqual(beforeArchiveData);

  await page.locator('[data-open-archived-trip]').click();
  await expect(page.locator(".archived-trip-banner")).toBeVisible();
  await expect(page.locator(".archived-trip-banner")).toContainText("read-only");
  await expect(page.getByRole("button", { name: "Edit trip" })).toHaveCount(0);
  await expect(page.locator('[data-action="add-activity"]')).toHaveCount(0);
  await page.locator("#mobileMore").click();
  await page.locator('.nav-link[data-view="expenses"]').click();
  await expect(page.locator('[data-action="add-expense"]')).toHaveCount(0);
  await page.locator("#mobileMore").click();
  await page.locator('.nav-link[data-view="decisions"]').click();
  await expect(page.locator('[data-vote]')).toHaveCount(0);
  await expect(page.locator('[data-edit-poll]')).toHaveCount(0);
  await page.locator('[data-mobile-view="overview"]').click();
  await expect(page.locator("#commentForm")).toHaveCount(0);

  await page.evaluate(() => {
    window.__laagMockStore.trips[0].owner_id="mock-user-2";
    window.__laagMockStore.trip_members[0].role="viewer";
  });
  await page.locator("#mobileMore").click();
  await page.locator(".trip-item").click();
  await expect(page.locator(".archived-trip-banner")).toBeVisible();
  await expect(page.locator("#restoreArchivedTrip")).toHaveCount(0);
  await expect(page.locator('[data-action="invite"]')).toHaveCount(0);
  await expect(page.locator('[data-action="add-activity"]')).toHaveCount(0);

  await page.evaluate(() => {
    window.__laagMockStore.trips[0].owner_id="mock-user-1";
    window.__laagMockStore.trip_members[0].role="owner";
  });
  await page.locator("#mobileMore").click();
  await page.locator(".trip-item").click();
  await expect(page.locator("#restoreArchivedTrip")).toBeVisible();
  await page.locator("#restoreArchivedTrip").click();
  await expect(page.locator(".archived-trip-banner")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit trip" })).toBeVisible();
  const archiveLifecycle=await page.evaluate(()=>({
    archived_at:window.__laagMockStore.trips[0].archived_at,
    archived_by:window.__laagMockStore.trips[0].archived_by,
    restoreCalls:window.__laagMockStore.rpcCalls.filter(call=>call.name==="restore_trip").length
  }));
  expect(archiveLifecycle).toEqual({archived_at:null,archived_by:null,restoreCalls:1});

  await page.getByRole("button", { name: "Edit trip" }).click();
  await page.getByRole("button", { name: "Delete trip permanently" }).click();
  await expect(page.locator("#deleteTripConfirm")).toBeVisible();
  await page.locator("#confirmTripName").fill("Wrong trip name");
  await page.getByRole("button", { name: "Delete trip and all its data" }).click();
  await expect(page.locator("#deleteTripStatus")).toContainText("does not match");
  const tripStillExists = await page.evaluate(() => window.__laagMockStore.trips.length);
  expect(tripStillExists).toBe(1);

  await page.locator("#confirmTripName").fill("Mock trip to Cebu");
  await page.getByRole("button", { name: "Delete trip and all its data" }).click();
  await expect(page.locator("#toast")).toContainText("Trip and all associated data deleted");
  await expect(page.locator("#mainContent")).toContainText("Your next adventure starts here.");
  const deletionResult = await page.evaluate(() => ({
    trips: window.__laagMockStore.trips.length,
    members: window.__laagMockStore.trip_members.length,
    files: window.__laagMockStore.storageFiles.length,
    photos: window.__laagMockStore.trip_photos.length,
    deleteCalls: window.__laagMockStore.rpcCalls.filter(call => call.name === "delete_trip").length
  }));
  expect(deletionResult).toEqual({ trips: 0, members: 0, files: 0, photos: 0, deleteCalls: 1 });
  const tripDeletionCalls = await page.evaluate(() => window.__laagMockStore.rpcCalls.filter(call => call.name === "begin_trip_deletion"));
  expect(tripDeletionCalls).toHaveLength(1);
  expect(tripDeletionCalls[0].args.p_trip_id).toBe(tripId);
  expect(expiresAt).toBeLessThan(Date.now() + 8 * 24 * 60 * 60 * 1000);
});

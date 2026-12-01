import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import { build } from "esbuild";
import express from "express";
import { PgDialect } from "drizzle-orm/pg-core";

// Exercise the real staff router, validation, authorization middleware and CSV
// serialization. Only Clerk's identity lookup and database IO are test doubles.
const state = {};
const dialect = new PgDialect();
const tableName = table => table[Symbol.for("drizzle:Name")];
const fakeDb = {
  select(fields) {
    let table, condition, lock;
    const chain = {
      from(value) { table = value; return chain; },
      leftJoin() { return chain; },
      where(value) { condition = value; return chain; },
      orderBy() { return chain; },
      limit(value) { state.limits.push(value); return chain; },
      offset() { return chain; },
      for(value) { lock = value; return chain; },
      then(resolve, reject) {
        try {
          state.queries.push({ table: tableName(table), fields: Object.keys(fields ?? {}),
            condition: condition ? dialect.sqlToQuery(condition) : null });
          if (lock) return Promise.resolve([{ id: "actor", role: state.actorRole }]).then(resolve, reject);
          if (fields?.value) return Promise.resolve([{ value: state.total }]).then(resolve, reject);
          const now = new Date("2026-12-01T12:00:00Z");
          const rows = Array.from({ length: state.total }, (_, i) => tableName(table) === "applicant_accounts"
            ? { id: `account-${i}`, email: "user@example.test", role: "applicant", companyName: '=HYPERLINK("bad")',
                contactName: "مرحبا", createdAt: now, password: "SECRET_PASSWORD" }
            : { id: `app-${i}`, reference: `REF-${i}`, applicantId: null, company: '=HYPERLINK("bad")',
                email: "user@example.test", amount: "100000", tenor: "12", products: ["SME", "Trade"],
                status: "under_review", createdAt: now, updatedAt: now, staffNotes: "SECRET_NOTES",
                ownerHash: "SECRET_HASH", payload: { staffNotes: "SECRET_PAYLOAD" } });
          return Promise.resolve(rows).then(resolve, reject);
        } catch (e) { return Promise.reject(e).then(resolve, reject); }
      },
    };
    return chain;
  },
  insert(table) {
    assert.equal(tableName(table), "applicant_audit_events");
    return { async values(event) {
      if (state.auditFails) throw new Error("Audit unavailable");
      state.events.push(event);
    } };
  },
  async transaction(work, options) {
    assert.equal(options.isolationLevel, "repeatable read");
    return work(fakeDb);
  },
};
globalThis.__staffExportTestDb = fakeDb;

const dir = await mkdtemp(fileURLToPath(new URL("../../node_modules/.staff-export-tests-", import.meta.url)));
const schema = fileURLToPath(new URL("../../../../lib/db/src/schema/index.ts", import.meta.url));
const bundle = await build({
  entryPoints: [fileURLToPath(new URL("./staff.ts", import.meta.url))],
  bundle: true, platform: "node", format: "esm", write: false, external: ["express"],
  plugins: [{
    name: "export-test-boundaries",
    setup(builder) {
      builder.onResolve({ filter: /^@workspace\/db$/ }, () => ({ path: "db", namespace: "fixture" }));
      builder.onResolve({ filter: /^@clerk\/express$/ }, () => ({ path: "clerk", namespace: "fixture" }));
      builder.onResolve({ filter: /^\.\.\/lib\/accounts$/ }, () => ({ path: "identity", namespace: "fixture" }));
      builder.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({
        resolveDir: fileURLToPath(new URL("../../", import.meta.url)),
        contents: args.path === "db"
          ? `export * from ${JSON.stringify(schema)}; export const db = globalThis.__staffExportTestDb;`
          : args.path === "clerk"
          ? `export const getAuth = req => ({ userId: req.headers["x-test-role"] });`
          : `export const getVerifiedIdentity = async id => ({ id, verifiedEmails: ["fixture@example.test"] });
             export const provisionAccount = async identity => ({ id: "actor", role: identity.id });`,
      }));
    },
  }],
});
const modulePath = join(dir, "router.mjs");
await writeFile(modulePath, bundle.outputFiles[0].text);
const { default: staffRouter } = await import(pathToFileURL(modulePath).href);
const app = express();
app.use(express.json(), staffRouter);
app.use((_err, _req, res, _next) => res.status(500).json({ error: "Could not generate export" }));
const server = app.listen(0, "127.0.0.1");
await new Promise(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/staff/exports`;
async function request(path, body, role = "staff", headers = {}) {
  return fetch(`${base}/${path}`, { method: "POST", headers: {
    "content-type": "application/json", ...(role ? { "x-test-role": role } : {}), ...headers,
  }, body: JSON.stringify(body) });
}

beforeEach(() => Object.assign(state, {
  actorRole: "staff", total: 25, queries: [], limits: [], events: [], auditFails: false,
}));
after(async () => {
  await new Promise(resolve => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
  delete globalThis.__staffExportTestDb;
});

test("both endpoints reject anonymous and applicant access before reading records", async () => {
  for (const path of ["preview", "download"]) {
    assert.equal((await request(path, { kind: "applicants", expectedCount: 25 }, null)).status, 401);
    assert.equal((await request(path, { kind: "applicants", expectedCount: 25 }, "applicant")).status, 403);
  }
  assert.equal(state.queries.length, 0);
});

test("staff and admins preview full matching counts and allowed columns", async () => {
  for (const role of ["staff", "admin"]) {
    const response = await request("preview", { kind: "applications", search: "needle%_", status: "under_review" }, role);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.count, 25);
    assert.equal(data.maxRecords, 10000);
    assert.ok(data.columns.includes("Reference"));
    assert.doesNotMatch(data.columns.join(" "), /notes/i);
    const query = state.queries.at(-1).condition;
    assert.ok(query.params.includes("under_review"));
    assert.ok(query.params.includes("%needle\\%\\_%"));
  }
});

test("downloads all pages, escapes formulas, excludes secrets and records activity", async () => {
  for (const kind of ["applicants", "applications"]) {
    const response = await request("download", { kind, search: "needle", expectedCount: 25 });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/csv/);
    assert.match(response.headers.get("content-disposition"), /attachment; filename="finsouq-/);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-export-record-count"), "25");
    const text = await response.text();
    assert.equal(text.trimEnd().split("\r\n").length, 26);
    assert.match(text, /"'=HYPERLINK/);
    assert.doesNotMatch(text, /SECRET_|staffNotes|ownerHash/);
    assert.ok(state.limits.includes(10000));
    const event = state.events.at(-1);
    assert.equal(event.actorId, "actor");
    assert.match(event.action, /"count":25/);
    assert.match(event.action, /"search":"needle"/);
    assert.match(event.action, /"internalNotesIncluded":false/);
  }
});

test("download filter SQL matches preview filter SQL", async () => {
  for (const kind of ["applicants", "applications"]) {
    const filter = { kind, search: "a_b%", ...(kind === "applications" ? { status: "closed" } : {}) };
    await request("preview", filter);
    const previewQuery = state.queries.at(-1).condition;
    await request("download", { ...filter, expectedCount: 25 });
    assert.deepEqual(state.queries.at(-1).condition, previewQuery);
  }
});

test("rejects malformed filters, note opt-ins and irrelevant applicant statuses", async () => {
  for (const body of [
    { kind: "interests" }, { kind: "applicants", status: "closed" },
    { kind: "applications", status: "approved" }, { kind: "applications", search: "x".repeat(201) },
    { kind: "applications", includeNotes: true }, { kind: "applicants", page: 2 },
  ]) assert.equal((await request("preview", body)).status, 400);
  assert.equal((await request("download", { kind: "applications", expectedCount: "25" })).status, 400);
  assert.equal(state.queries.length, 0);
});

test("blocks empty, oversized and changed-count exports without audit events", async () => {
  state.total = 0;
  assert.equal((await request("download", { kind: "applicants", expectedCount: 25 })).status, 422);
  state.total = 10001;
  assert.equal((await request("download", { kind: "applicants", expectedCount: 25 })).status, 422);
  state.total = 26;
  assert.equal((await request("download", { kind: "applicants", expectedCount: 25 })).status, 409);
  assert.equal(state.events.length, 0);
});

test("rechecks revoked staff access within the export transaction", async () => {
  state.actorRole = "applicant";
  assert.equal((await request("download", { kind: "applications", expectedCount: 25 })).status, 403);
  assert.equal(state.events.length, 0);
  assert.equal(state.queries.length, 1);
});

test("never sends a CSV when its audit write fails", async () => {
  state.auditFails = true;
  const response = await request("download", { kind: "applications", expectedCount: 25 });
  assert.equal(response.status, 500);
  assert.doesNotMatch(response.headers.get("content-type"), /csv/);
  assert.doesNotMatch(await response.text(), /REF-/);
});

test("rejects cross-site export requests", async () => {
  const response = await request("download", { kind: "applicants", expectedCount: 25 }, "staff", { "sec-fetch-site": "cross-site" });
  assert.equal(response.status, 403);
  assert.equal(state.queries.length, 0);
});

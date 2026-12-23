import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612220003_phase1_s3_visitor_metrics_security.sql", import.meta.url), "utf8");
const service = readFileSync(new URL("../src/services/worldMetrics.ts", import.meta.url), "utf8");
const types = readFileSync(new URL("../src/lib/database.types.ts", import.meta.url), "utf8");

test("visitor RPC accepts no caller-provided identity", () => {
  assert.match(migration, /drop function if exists public\.record_site_visit\(text\)/i);
  assert.match(migration, /function public\.record_site_visit\(\)/i);
  assert.doesNotMatch(migration, /visitor_ip\s+text/i);
});

test("visitor identity is derived only from the trusted edge header", () => {
  assert.match(migration, /request_headers ->> 'cf-connecting-ip'/i);
  assert.doesNotMatch(migration, /x-forwarded-for|x-real-ip/i);
  assert.match(migration, /if trusted_ip is null then\s+return/i);
});

test("browser no longer fetches or submits a visitor IP", () => {
  assert.match(service, /rpc\("record_site_visit"\)/);
  assert.doesNotMatch(service, /api\.ipify\.org|visitor_ip|x-forwarded-for/i);
  assert.match(types, /record_site_visit: \{\s*Args: Record<PropertyKey, never>/);
});

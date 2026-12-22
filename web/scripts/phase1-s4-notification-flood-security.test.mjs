import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/migrations/202612220005_phase1_s4_notification_flood_protection.sql", import.meta.url), "utf8");

test("notification rate limiting runs in a database trigger", () => {
  assert.match(migration, /before insert on public\.platform_notifications/i);
  assert.match(migration, /ua_guard_notification_flood/i);
});

test("notification writes serialize per recipient before rate checks", () => {
  assert.match(migration, /pg_advisory_xact_lock/i);
  assert.match(migration, /new\.user_id::text/i);
});

test("notification flood guard caps volume per recipient", () => {
  assert.match(migration, /created_at > now\(\) - interval '10 minutes'/i);
  assert.match(migration, /v_recent_count >= 40/i);
});

test("rapid repeated actor and event notifications are suppressed", () => {
  assert.match(migration, /n\.event_type = new\.event_type/i);
  assert.match(migration, /n\.actor_id is not distinct from new\.actor_id/i);
  assert.match(migration, /created_at > now\(\) - interval '30 seconds'/i);
  assert.match(migration, /return null/i);
});

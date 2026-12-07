import { createClient } from "@supabase/supabase-js";

/**
 * Browser-safe Supabase configuration.
 *
 * The URL and publishable key are intentionally public values. Never place
 * a Supabase secret/service_role key in this file or any browser bundle.
 *
 * Database access must be protected by Row Level Security (RLS) policies.
 */
const supabaseUrl = "https://twetmcmdwfrhzilddnkd.supabase.co";
const supabasePublishableKey = "sb_publishable_1efVu2YVG0kE98QLReEJGQ_PwqU6Kqt";

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

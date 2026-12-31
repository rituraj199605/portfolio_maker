// src/lib/supabase/anon.ts
// Cookie-less anonymous client for the public page (design-spec F.3).

import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { supabaseUrl, supabaseKey } from "./env";

export function anonClient() {
  return createClient<Database>(supabaseUrl(), supabaseKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// src/lib/supabase/browser.ts
"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { supabaseUrl, supabaseKey } from "./env";

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

export function browserClient() {
  if (!client) {
    client = createBrowserClient<Database>(supabaseUrl(), supabaseKey());
  }
  return client;
}

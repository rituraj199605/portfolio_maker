// src/lib/supabase/server.ts
// Server-side Supabase client bound to Next's cookie store (@supabase/ssr). H.1.

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { supabaseUrl, supabaseKey } from "./env";

export async function serverClient() {
  const cookieStore = await cookies();
  return createServerClient<Database>(supabaseUrl(), supabaseKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // setAll from a Server Component — safe to ignore when middleware refreshes.
        }
      },
    },
  });
}

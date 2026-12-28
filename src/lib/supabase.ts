import { createClient, SupabaseClient } from "@supabase/supabase-js";
import type { StorageMode } from "@/types/database";

const PLACEHOLDER_MARKERS = ["your-project-ref", "your-anon-key", "your-service-role-key"];

function isConfiguredValue(value: string | undefined): value is string {
  if (!value || value.trim().length < 10) return false;
  return !PLACEHOLDER_MARKERS.some((marker) => value.includes(marker));
}

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return isConfiguredValue(url) && isConfiguredValue(serviceKey) && url.startsWith("http");
}

export function getStorageMode(): StorageMode {
  return isSupabaseConfigured() ? "supabase" : "local";
}

let cachedAdminClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase environment variables are not configured.");
  }
  if (!cachedAdminClient) {
    cachedAdminClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }
  return cachedAdminClient;
}

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type RuntimeConfig = {
  url?: string;
  publishableKey?: string;
  serviceRoleKey?: string;
};

function runtimeConfig(): RuntimeConfig {
  return {
    url: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey:
      process.env.SUPABASE_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

export function getSupabaseConfiguration() {
  const config = runtimeConfig();
  return {
    configured: Boolean(config.url && config.publishableKey),
    serviceRoleConfigured: Boolean(config.url && config.serviceRoleKey),
  };
}

/** Trusted server-only client. Never import this into browser components. */
export function createServiceClient(): SupabaseClient {
  const config = runtimeConfig();
  if (!config.url || !config.serviceRoleKey) {
    throw new Error("Supabase server credentials are not configured.");
  }
  return createClient(config.url, config.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

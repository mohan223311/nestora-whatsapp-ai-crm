import { getSupabaseConfiguration } from "@/lib/supabase/server";

export async function GET() {
  const supabase = getSupabaseConfiguration();
  return Response.json({
    ok: true,
    services: {
      database: supabase.configured ? "configured" : "needs_configuration",
      serverDatabase: supabase.serviceRoleConfigured ? "configured" : "needs_configuration",
      whatsapp: Boolean(process.env.META_APP_SECRET && process.env.WHATSAPP_ACCESS_TOKEN)
        ? "configured"
        : "needs_configuration",
      n8n: Boolean(process.env.N8N_BASE_URL) ? "configured" : "needs_configuration",
    },
  });
}

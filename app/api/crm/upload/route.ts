import { ORG_ID, requireStaff } from "@/lib/crm";
import { createServiceClient } from "@/lib/supabase/server";

const BUCKET = "chat-media";
const MAX_BYTES = 5 * 1024 * 1024; // WhatsApp's image limit
const fail = (message: string, status = 400) => Response.json({ ok: false, error: { message } }, { status });

function sniff(b: Uint8Array): { ext: string; type: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", type: "image/jpeg" };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", type: "image/png" };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { ext: "webp", type: "image/webp" };
  return null;
}

export async function POST(request: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return fail(auth.message, auth.status);
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return fail("Cross-origin request blocked", 403);
  let file: File | null = null;
  try { const form = await request.formData(); const f = form.get("file"); file = f instanceof File ? f : null; } catch { return fail("Upload failed — send the image as a form file"); }
  if (!file) return fail("Choose an image first");
  if (file.size === 0 || file.size > MAX_BYTES) return fail("Images must be under 5 MB (WhatsApp's limit)");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) return fail("Only JPG, PNG or WebP images can be sent on WhatsApp");

  const sb = createServiceClient();
  const existing = await sb.storage.getBucket(BUCKET);
  if (existing.error) {
    const created = await sb.storage.createBucket(BUCKET, { public: true, fileSizeLimit: MAX_BYTES, allowedMimeTypes: ["image/jpeg", "image/png", "image/webp"] });
    if (created.error && !/already exists/i.test(created.error.message)) return fail(`Could not prepare image storage: ${created.error.message}`, 500);
  }
  const path = `${ORG_ID}/${crypto.randomUUID()}.${kind.ext}`;
  const up = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: kind.type, upsert: false, cacheControl: "31536000" });
  if (up.error) return fail(`Upload failed: ${up.error.message}`, 500);
  return Response.json({ ok: true, data: { url: sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl } });
}

import { loadView, requireStaff, runAction, type Action } from "@/lib/crm";

const fail = (status: number, message: string) => Response.json({ ok: false, error: { message } }, { status });

export async function GET(request: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return fail(auth.status, auth.message);
  const url = new URL(request.url);
  if (url.searchParams.get("view") === "me") return Response.json({ ok: true, data: { name: auth.user.displayName, email: auth.user.email } });
  try {
    return Response.json({ ok: true, data: await loadView(url.searchParams.get("view") ?? "overview", url.searchParams) });
  } catch (error) {
    return fail(400, error instanceof Error ? error.message : "Request failed");
  }
}

export async function POST(request: Request) {
  const auth = await requireStaff();
  if (!auth.ok) return fail(auth.status, auth.message);
  // Same-origin guard against cross-site form posts.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== new URL(request.url).host) return fail(403, "Cross-origin request blocked");
  try {
    const body = await request.json();
    return Response.json({ ok: true, data: await runAction(body as Action) });
  } catch (error) {
    return fail(400, error instanceof Error ? error.message : "Request failed");
  }
}

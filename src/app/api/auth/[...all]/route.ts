import { accountsEnabled, getAuth } from "@/lib/auth";

// The Better Auth handler is built per request (lazily, once per instance) so
// the route imports cleanly with no env vars; it answers 404 until configured.
async function handle(request: Request): Promise<Response> {
  if (!accountsEnabled()) {
    return Response.json({ message: "Accounts are not configured on this deployment." }, { status: 404 });
  }
  return getAuth().handler(request);
}

export { handle as GET, handle as POST };

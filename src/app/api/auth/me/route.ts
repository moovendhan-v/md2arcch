import { env } from "@/server/env";
import { respond } from "@/server/http";
import { getSession } from "@/server/session";

export async function GET() {
  return respond(async () => {
    const configured = env.authConfigured();
    const s = configured ? await getSession() : null;
    return { configured, user: s ? { login: s.login, name: s.name, avatar: s.avatar } : null };
  });
}

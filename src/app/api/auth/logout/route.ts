import { respond } from "@/server/http";
import { clearSession } from "@/server/session";

export async function POST() {
  return respond(async () => {
    await clearSession();
    return { ok: true };
  });
}

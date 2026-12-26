import { MANUAL } from "@/domain/agent/pages";

export const dynamic = "force-static";
export const GET = () => Response.json(MANUAL, { headers: { "access-control-allow-origin": "*" } });

import { LLMS_FULL } from "@/domain/agent/pages";

export const dynamic = "force-static";
export const GET = () => new Response(LLMS_FULL, { headers: { "content-type": "text/plain; charset=utf-8", "access-control-allow-origin": "*" } });

import { LLMS } from "@/domain/agent/pages";

export const dynamic = "force-static";
export const GET = () => new Response(LLMS, { headers: { "content-type": "text/plain; charset=utf-8", "access-control-allow-origin": "*" } });

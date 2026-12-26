import { ICON_NAMES } from "@/domain/icons/registry";

export const dynamic = "force-static";
export const GET = () => new Response(`${ICON_NAMES.join("\n")}\n`, { headers: { "content-type": "text/plain; charset=utf-8", "access-control-allow-origin": "*" } });

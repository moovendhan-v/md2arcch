import { inputSchema, TOOL_NAMES, TOOLS } from "@/domain/agent/tools";
import { VERSION } from "./mcp";

/** The tools for UTCP clients (https://utcp.io), which call them as plain HTTP requests. */
export const manual = (origin: string) => ({
  utcp_version: "1.0.1",
  manual_version: VERSION,
  tools: TOOL_NAMES.map((name) => ({
    name,
    description: TOOLS[name].description,
    inputs: { type: "object", properties: { body: inputSchema(name) }, required: ["body"] },
    outputs: { type: "object", properties: { result: { description: "What the tool returned" }, error: { type: "string", description: "Set instead of result when it did not work" } } },
    tags: ["architecture", "diagram", "cloud"],
    tool_call_template: { call_template_type: "http", http_method: "POST", url: `${origin}/api/tools/${name}`, content_type: "application/json", body_field: "body" },
  })),
});

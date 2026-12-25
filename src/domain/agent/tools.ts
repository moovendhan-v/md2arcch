import { z } from "zod";
import { KINDS } from "@/domain/dsl/types";
import { editSchema } from "./edits";
import { MAX_SOURCE } from "./protocol";

/** The tools agents can use. MCP and UTCP are both made from this list. */

const diagram = z.string().max(100).describe("Diagram id from list_diagrams. Without it, the diagram the user has open").optional();
const source = z.string().min(1).max(MAX_SOURCE);
const summary = z.string().trim().min(1).max(300).describe("One sentence for the user on what this changes and why");
const request = z.string().max(100).optional().describe("Any unique string. Sending the same one again returns the first result instead of proposing twice");

export const TOOLS = {
  get_syntax: {
    description: "How md2arch diagrams are written. Read this before writing one.",
    input: z.strictObject({}),
    reads: true,
  },
  list_diagrams: {
    description: "The diagrams in the user's workspace, which one is open, and what you are allowed to do.",
    input: z.strictObject({}),
    reads: true,
  },
  get_diagram: {
    description: "A diagram's source text, nodes, groups, connections and version, with any proposals that still wait for the user.",
    input: z.strictObject({ diagram }),
    reads: true,
  },
  list_icons: {
    description: "Find icon names: AWS, Azure, Google Cloud, Kubernetes, technology logos, general symbols and the user's own icons.",
    input: z.strictObject({ query: z.string().max(100).optional().describe("Name or nickname, such as queue, alb or postgres"), provider: z.enum(["aws", "azure", "gcp", "k8s", "general", "mine"]).optional() }),
    reads: true,
  },
  list_templates: {
    description: "Sample architectures and workflows to start from, with their source text.",
    input: z.strictObject({ query: z.string().max(100).optional().describe("Words such as serverless, aks or release") }),
    reads: true,
  },
  validate_diagram: {
    description: "Check source text without proposing it: syntax problems and unknown icons.",
    input: z.strictObject({ source }),
    reads: true,
  },
  create_diagram: {
    description: "Propose a new diagram, from source text or a template. The user's other diagrams are left alone.",
    input: z.strictObject({ name: z.string().trim().min(1).max(100), source: source.optional(), template: z.string().max(60).optional().describe("Template id from list_templates, instead of source"), summary, request_id: request }),
    reads: false,
  },
  patch_diagram: {
    description: "Propose changes to a diagram: add, update, move, connect or remove nodes and groups. All edits are shown to the user as one change. Prefer this to rewrite_diagram.",
    input: z.strictObject({
      diagram,
      summary,
      edits: z.array(editSchema).min(1).max(200).describe("Applied in order, so later edits can use ids added by earlier ones"),
      expected_version: z.string().max(40).optional().describe("The version you read. The patch is refused if the diagram has changed since"),
      request_id: request,
    }),
    reads: false,
  },
  rewrite_diagram: {
    description: `Propose a complete new text for a diagram. Needed for ${KINDS[2]} columns or a different diagram type; otherwise use patch_diagram.`,
    input: z.strictObject({ diagram, summary, source, expected_version: z.string().max(40).describe("The version you read with get_diagram"), request_id: request }),
    reads: false,
  },
  get_proposal: {
    description: "Whether the user has accepted or rejected a proposal.",
    input: z.strictObject({ proposal: z.string().max(100) }),
    reads: true,
  },
  export_diagram: {
    description: "A diagram as an SVG picture, drawn by the user's open md2arch tab.",
    input: z.strictObject({ diagram }),
    reads: true,
  },
  request_commit: {
    description: "Ask the user to commit a diagram to GitHub. They review it and choose the repository; you cannot commit yourself.",
    input: z.strictObject({ diagram, message: z.string().trim().min(1).max(200).describe("Suggested commit message"), request_id: request }),
    reads: false,
  },
} satisfies Record<string, { description: string; input: z.ZodType; reads: boolean }>;

export type ToolName = keyof typeof TOOLS;
export type Input<T extends ToolName> = z.infer<(typeof TOOLS)[T]["input"]>;
export const TOOL_NAMES = Object.keys(TOOLS) as ToolName[];
export const isTool = (name: string): name is ToolName => Object.hasOwn(TOOLS, name);

export const inputSchema = (name: ToolName) => {
  const schema: Record<string, unknown> = z.toJSONSchema(TOOLS[name].input, { io: "input" });
  delete schema.$schema;
  return schema;
};

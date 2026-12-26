import { SYNTAX } from "./syntax";

/** What AI tools read on the website. Nothing here reaches a diagram: that is done by md2arch-mcp, on the user's own computer. */
const SITE = "https://md2arch.cybertechmind.com";

export const LLMS = `# md2arch

> Architecture, flowchart, entity relationship and sequence diagrams as text. They live in Markdown files in the user's GitHub repository. To make a diagram, write one into a Markdown file; no account or API is needed for that.

## Docs

- [The language, in one file](${SITE}/llms-full.txt): read this before writing a diagram
- [Icon names](${SITE}/icons.txt): AWS, Azure, Google Cloud, Kubernetes and technology logos, one name per line
- [Md2Magic files](https://md2magic.cybertechmind.com/llms-full.txt): a document, its diagrams and its slides in one Markdown file

## Guides

- [Diagrams with md2arch](https://md2magic.cybertechmind.com/docs/diagrams.md): the app, saving, sharing, and diagrams made from a repository
- [Present, read aloud and live traffic](https://md2magic.cybertechmind.com/docs/present.md): what steps, notes and the numbers in a diagram do

## Tools

- [UTCP manual](${SITE}/utcp.json): the language and the icon names over plain HTTP, without a key
- [md2arch-mcp](https://www.npmjs.com/package/md2arch-mcp): \`npx -y md2arch-mcp\`, MCP or UTCP on the user's computer, to read and change the diagram that is open in their browser
`;

export const LLMS_FULL = `${SYNTAX}
Icon names: ${SITE}/icons.txt. Only use names from that list.

## In a Markdown file

Every diagram is a page: a heading with a \`md2arch\` code block under it. One file can hold many. Everything else in the file is its text.

\`\`\`\`md
# Orders

## Checkout

@summary: The shop answers right away, and the workers do the rest.

\`\`\`md2arch
shop -> api : HTTPS
api --> queue -> workers
\`\`\`

@note 2: The API does not wait for the workers.
\`\`\`\`

- New files go to \`docs/architecture/\`, unless the repository keeps its documentation elsewhere.
- Present goes through the connections in order. Text beside the diagram is read aloud then: \`@summary: ...\` at the beginning, \`@note 2: ...\` in step 2, and \`@audio 2: ...\` is spoken without being shown.
- Keep lines such as \`![Checkout](orders.checkout.svg "md2arch")\` as they are. md2arch writes these pictures, for GitHub.
- Changing a diagram means changing its text. Leave the rest of the file as it is.
`;

const read = (name: string, description: string, file: string) => ({
  name,
  description,
  inputs: { type: "object", properties: {}, required: [] },
  outputs: { type: "string" },
  tags: ["architecture", "diagram", "cloud", "markdown"],
  tool_call_template: { call_template_type: "http", http_method: "GET", url: `${SITE}/${file}`, content_type: "text/plain" },
});
/** For UTCP clients (https://utcp.io). */
export const MANUAL = {
  utcp_version: "1.0.1",
  manual_version: "1.0.0",
  tools: [
    read("get_syntax", "How md2arch diagrams are written, and where they go in a Markdown file. Read this before writing one.", "llms-full.txt"),
    read("list_icons", "Every icon name that a diagram can use, one per line: AWS, Azure, Google Cloud, Kubernetes, technology logos and general symbols.", "icons.txt"),
  ],
};

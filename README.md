# md2arch

Diagrams as code, generated from your repositories and synced to GitHub.
Architecture, flowchart, entity relationship and sequence diagrams. See [docs/PLAN.md](docs/PLAN.md).

## Quick start

```bash
npm install
npm run dev   # http://localhost:3000
```

The editor, export and **From repo** (public repositories) work with no configuration.

To open and commit files, copy `.env.example` to `.env.local` and fill it in with a GitHub OAuth App
whose callback URL is `<app URL>/api/auth/github/callback`.

| Script | What it does |
| --- | --- |
| `npm test` | Unit tests |
| `npm run typecheck` / `lint` | TypeScript and ESLint |
| `npm run build` | Production build |

## Deploy to Cloudflare Workers

`wrangler.jsonc` deploys a Worker named `md2arcch`. In Cloudflare's Git integration keep the build
command `npm run build` and the deploy command `npx wrangler deploy`. From a terminal:
`npm run deploy`.

For GitHub sign-in, add `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `SESSION_SECRET` to the Worker
under **Settings → Variables and Secrets** (the last two as secrets), and set the OAuth App's callback
URL to `<worker URL>/api/auth/github/callback`.

## Using the app

- **Views:** Code, Split or Diagram. Drag the divider to resize; double-click it to reset.
- **Start from a sample:** the gallery has reference architectures for AWS, Azure, Google Cloud and Kubernetes,
  and workflows such as release approval, ticket routing and payment retries.
- **Services:** search by name or nickname ("alb", "queue"). Click to add, or drag onto a boundary to put it
  inside, onto a node to connect it, or onto a connection to insert it.
- **My icons:** add SVG, PNG or WebP files and use them like any service. They are written `icon: custom:name`,
  stay in your browser, and go to `.md2arch/icons/` when you commit a diagram that uses them.
- **Boundaries:** VPC, subnet, region, resource group, namespace and more. Drag nodes and boundaries between them,
  or select several nodes with Shift and draw one around them.
- **Edit on the diagram:** click a node, boundary or connection for its tools. Double-click renames, or adds a
  service on empty space. Drag a node's **+** to connect it. The code changes with every edit.
- **Undo and redo:** Ctrl/⌘ Z and Ctrl/⌘ Shift Z cover the code and the diagram in one history.
- **Keyboard:** with the diagram focused, arrow keys move between nodes, Tab adds what comes next,
  Enter renames, Ctrl/⌘ D duplicates, Delete removes, and / searches services.
- **Trace:** hover a node to see only its connections.
- **Ctrl / ⌘ K:** search actions, nodes and diagrams.
- **New:** templates with previews, a blank page, or a diagram read from a repository.
- **Phones:** diagrams are drawn top to bottom without changing the source.

## Agents: MCP and UTCP

Codex, Claude Code, Cursor and other agents can read and edit your diagrams. Open **Agents**, turn it on, and
copy the setting for your agent. You choose what agents may do:

- **Read only:** they can look, and nothing else.
- **Propose edits** (the default): each change is drawn on the canvas for you to accept or reject.
- **Edit drafts:** changes appear at once. Each one is a single undo step.

Agents can never commit to GitHub. They can ask, which opens the commit form for you.

| Protocol | Address | |
| --- | --- | --- |
| MCP (Streamable HTTP) | `/mcp` | |
| UTCP | `GET /utcp` | The manual; tools are `POST /api/tools/<name>` |

Both use `Authorization: Bearer <key>` and offer the same tools: `get_syntax`, `list_diagrams`, `get_diagram`,
`list_icons`, `list_templates`, `validate_diagram`, `create_diagram`, `patch_diagram`, `rewrite_diagram`,
`get_proposal`, `export_diagram` and `request_commit`.

Diagrams live in your browser. While agents are on, a copy of them is kept on the server (a Durable Object that
only your key can open) so that agents can read them. Turning agents off deletes it, as do 30 days without use.
A key is needed because there is no OAuth sign-in for agents, so clients that only accept OAuth, such as
connectors on claude.ai, cannot connect. To try agents locally use `npm run preview`; `npm run dev` runs without
the Worker.

## Editor

- Suggestions appear as you type (node ids, icons, shapes); **Ctrl+Space** lists them on demand.
- **Icons** browses every icon and applies one to the current line.
- Click a node or group in the preview to select its line.

## GitHub sync

- **Commit** writes to a branch. **Pull request** creates a branch, commits and opens a pull request;
  later saves update it.
- A rendered `.svg` is committed next to the `.arch` file (optional), so reviewers can see the change.
- The bar above the editor shows when the file changed on GitHub. **Pull** takes the new version;
  **Resolve** shows a diff when you also have local edits.
- After a merge or close, **Switch to** the target branch carries on from there.

## The language

```
diagram architecture          # architecture | flowchart | erd | sequence
title My app
direction right               # right | down

group app "Application" [color: #6366f1] {
  web "Web app" [icon: nextjs]
  db "PostgreSQL" [icon: postgres, shape: cylinder]
}

user -> web : HTTPS           # ->  solid    -->  dashed    <->  both ways
web -> db
```

- Node: `id "Label" [icon: name, shape: box|pill|diamond|cylinder, color: #hex]`. Nodes used only in
  an edge are created automatically.
- Groups nest. An edge may point at a group.
- ERD: `entity id "Label" { column type flags }`, one column per line.
- Sequence: nodes are participants and edges are messages, in order.
- Icons: line icons (`database`, `queue`), brand logos (`postgres`, `nextjs`) and cloud icons with a
  vendor prefix (`aws-lambda`, `azure-functions`, `gcp-cloud-run`, `k8s-pod`). Browse them with
  **Icons** in the editor. Sources and terms: [docs/ICONS.md](docs/ICONS.md).

## From a repository

| Choice | Reads |
| --- | --- |
| Architecture | `package.json` dependencies and docker compose services |
| Data model | `*.prisma` |
| CI/CD | `.github/workflows` |
| Terraform | `*.tf`: resources and modules, VPC and subnet nesting, references, IAM access |
| Kubernetes | Manifests: ingress to service to workload, config, secrets, volumes, autoscalers |

Both read at most 60 files. Terraform variables and locals are not evaluated, and Helm templates are
skipped. Signed out, GitHub allows 60 requests an hour, so sign in for larger repositories.

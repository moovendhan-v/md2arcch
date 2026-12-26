# md2arch

Diagrams as code, generated from your repositories and synced to GitHub.
Architecture, flowchart, entity relationship and sequence diagrams. See [docs/PLAN.md](docs/PLAN.md).

[**Documentation**](https://md2magic.cybertechmind.com/docs/diagrams)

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

## VS Code

[`vscode-extension`](vscode-extension/README.md) draws the diagrams beside the Markdown file, presents them, and shows them in the Markdown
preview. It is built from the sources of the website. `npm run vscode:test` tries it in a real VS Code, and `npm run vscode:package` makes the
`.vsix`. Raising its version on `main` publishes it.

## For AI tools

`/llms.txt` says where everything is, `/llms-full.txt` is the language with examples, `/icons.txt` has every icon name, and `/utcp.json` is a
[UTCP](https://utcp.io) manual for the last two. They are fixed files made from `src/domain/agent`. Tools that change an open diagram run on
the user's computer: see [md2arch-mcp](packages/mcp/README.md).

## Deploy to Cloudflare Workers

`wrangler.jsonc` deploys a Worker named `md2arcch`. In Cloudflare's Git integration keep the build
command `npm run build` and the deploy command `npx wrangler deploy`. From a terminal:
`npm run deploy`.

For GitHub sign-in, add `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` and `SESSION_SECRET` to the Worker
under **Settings → Variables and Secrets** (the last two as secrets), and set the OAuth App's callback
URL to `<worker URL>/api/auth/github/callback`.

## Using the app

- **Document:** the whole Markdown file beside the page it makes. Write text, and put diagrams in ` ```arch ` (or
  ` ```md2arch `) blocks. ` ```flows ` draws one row per workflow and ` ```columns ` short lists side by side. The line
  under the title can be `left | right | small`. Click a diagram to edit it on the canvas. **Print or PDF** prints the page.
- **Canvas, Split and Code:** one diagram at a time, with the code on the left. Drag the divider to resize; double-click it to reset.
- **Workspaces and pages:** a workspace is one Markdown file in one of your repositories, and holds as many pages as
  you like. The menu button lists them by repository. The name at the top switches between pages.
- **Steps:** numbers such as 1, 2, 3a and 3b on the connections show what happens next. The numbers button
  below the canvas adds them, renumbers, or goes through the diagram one step at a time. Click a connection to change its number.
- **Start from a sample:** the gallery has reference architectures for AWS, Azure, Google Cloud and Kubernetes,
  and workflows such as release approval, ticket routing and payment retries.
- **Add:** components from AWS, Azure, Google Cloud, Kubernetes and other tools, or your own. Search by name or nickname ("alb", "queue"). Click to add, or drag onto a boundary to put it
  inside, onto a node to connect it, or onto a connection to insert it.
- **My icons:** add SVG, PNG or WebP files and use them like any service. They are written `icon: custom:name`,
  stay in your browser, and go to `.md2arch/icons/` when you save a diagram that uses them.
- **Toolbar:** above the canvas: Add, Box (B), Arrow (C), Text (T) and the services used most, to click or drag.
  **All icons** opens the whole library beside the canvas.
- **Move:** drag a service or a box anywhere and it stays there; its connections find a new way. The text remembers it
  as `[move: +10-4]`, in steps from where it would go by itself. Shift and the arrow keys move what is selected a little.
  The wand puts everything back.
- **Small text and colours:** `"AWS Lambda | Create order"` puts the second part under the name, and
  `a -> b : SQL [color: #16a34a]` colours a connection.
- **Replace an icon:** select a service, press **Replace icon** in the Icons panel and click the new one.
- **Boundaries:** VPC, subnet, region, resource group, namespace and more. Drag nodes and boundaries between them,
  or select several nodes with Shift and draw one around them.
- **Edit on the diagram:** click a node, boundary or connection for its tools. Double-click renames, or adds a
  service on empty space. Drag a node's **+** or one of its dots to connect it. Drag a
  connection to move that piece of its line; the rest stretches with it. Drag either end along the edge to choose where it
  leaves or arrives, or onto another node or boundary. The text keeps it as `[from: right, to: top-left, path: +5-12]`,
  and **Straighten** lets it find its own way again. The code changes with every edit.
- **Components:** next to the code, the same diagram as a list: sections with their components, and the connections.
  Rename, change icons, add, connect, or drag a component to another section. The code follows, so there is no syntax to remember.
- **Present:** the diagram stays where it is while its arrows draw themselves, one step after the other. Go through them with
  the arrow keys, or press Play. It can read each step aloud (off until you turn it on; V mutes it),
  with the best voice of the device or with a natural one: [Kokoro](https://github.com/hexgrad/kokoro), an open model that is
  downloaded once from Hugging Face and then runs in the browser, so the text is not sent anywhere.
  Steps follow the numbers on the connections, or the order things happen. A numbered list beside the diagram, with one
  item for each step, says what happens in each. So do lines like these, also inside `<!-- -->`, where GitHub hides them:

  | In the Markdown | Shown | Read aloud |
  | --- | --- | --- |
  | `@summary How an order is paid.` | before the first step | yes |
  | `@note 2: The API checks the stock.` | in step 2 | yes |
  | `@audio 2: Now the API looks at the stock.` | no | in step 2, instead of what is shown |

- **Live traffic,** in Present: requests run through the diagram, with their answers, and what is busy glows. Choose how many
  there are each second, start a rush, and slow it down or speed it up. Services start and stop copies, queues fill up until
  enough workers run, and limits turn requests away. It is a model with a few plain rules (`src/domain/present/traffic.ts`), not a
  load test: 100 requests a second need two copies of what takes 50, and CPU is how much of what the copies can take is used.
  Without numbers in the diagram, one copy takes 50 a second and there are at most 10. See [the language](#the-language) for the numbers.
- **Share a link:** the whole workspace, or one page, packed into the link after the `#`, so it never reaches a server.
  Whoever opens it can present it, read it as a document, or edit a copy, without an account. Optional password and expiry date.
- **Undo and redo:** Ctrl/⌘ Z and Ctrl/⌘ Shift Z cover the code and the diagram in one history.
- **Keyboard:** with the diagram focused, arrow keys move between nodes, Tab adds what comes next,
  Enter renames, Ctrl/⌘ D duplicates, Delete removes, and / searches services.
- **Trace:** hover a node to see only its connections.
- **Ctrl / ⌘ K:** search actions, nodes and diagrams.
- **New:** templates with previews, a blank page, or a diagram read from a repository.
- **Phones:** diagrams are drawn top to bottom without changing the source.

## Agents: MCP and UTCP

Codex, Claude Code, Cursor and other agents can read and edit your diagrams through the
[`md2arch-mcp`](packages/mcp/README.md) npm package. It runs on your computer and talks to the open md2arch tab
directly; the website itself has no agent endpoints and never sees the diagrams.

```bash
codex mcp add md2arch -- npx -y md2arch-mcp
```

```bash
claude mcp add md2arch -- npx -y md2arch-mcp
```

Then open **Agents** in md2arch and turn it on. You choose what agents may do:

- **Read only:** they can look, and nothing else.
- **Propose edits** (the default): each change is drawn on the canvas for you to accept or reject.
- **Edit drafts:** changes appear at once. Each one is a single undo step.

Agents need no GitHub sign-in and can never commit. They can ask, which opens the save form in the tab where you
are signed in. For UTCP, run
`npx -y md2arch-mcp serve`; the manual is at `http://127.0.0.1:4127/utcp`.

The browser and the agent must be on the same computer, so agents that run in the cloud cannot connect.

### Publishing `md2arch-mcp`

Raise `version` in `packages/mcp/package.json` and merge to `main`. The **Publish md2arch-mcp** workflow tests it,
publishes it to npm, and adds the `mcp-v<version>` tag and a GitHub release. Pushing that tag yourself works too.

It signs in to npm with OpenID Connect, so no token is stored anywhere. Set up once, on your computer:

1. Publish the first version by hand, because npm can only trust a workflow for a package that exists: `npm ci`,
   `npm login`, then `npm publish` in `packages/mcp`.
2. Let this repository publish it (needs two-factor authentication on your npm account):
   `npx npm@^11.15.0 trust github md2arch-mcp --file publish.yml --repo moovendhan-v/md2arcch --allow-publish`
3. Release the next version through the workflow within 2 days, or npm drops the authorization and step 2 must be
   repeated.

## Editor

- Suggestions appear as you type (node ids, icons, shapes); **Ctrl+Space** lists them on demand.
- **Icons** browses every icon and applies one to the current line.
- Click a node or group in the preview to select its line.

## GitHub sync

Diagrams are kept in this browser until you save them to a repository of yours.

- A workspace is saved as `docs/architecture/<name>.md` unless you choose another path. Each page is a heading with a
  `md2arch` code block under it. Anything else you write in the file is kept.
- **Save** (Ctrl/⌘ S) writes to a branch. **Pull request** creates a branch, commits and opens a pull request;
  later saves update it.
- A picture of each page is saved next to the file (optional) and shown in it on GitHub.
- `.arch` files from earlier versions still open and save. Adding a page to one makes a new Markdown file.
- The bar above the editor shows when the file changed on GitHub. **Pull** takes the new version;
  **Resolve** shows a diff when you also have local edits.
- `/?repo=owner/name` starts a new workspace for that repository.
- A link opens a file: `/?repo=owner/name&file=docs/architecture/shop.md`. Add `&picture=shop.checkout.svg` for the
  page that picture shows, and `&branch=` for another branch than the default one.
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

Put a step in front of a connection to number it: `1. user -> web`, then `2a. web -> db` and `2b. web -> cache`.

- Node: `id "Label" [icon: name, shape: box|pill|diamond|cylinder, color: #hex]`. Nodes used only in
  an edge are created automatically.
- For the live traffic in Present a node can also say `handles: 50/s` (what one copy takes), `scale: 1-10` (least and most
  copies), `limit: 100/s` (more is turned away), `sends: 200/s` (for users) and `size: 0.25 vCPU 1 GB` (only shown). An
  edge named `80%` takes that part of the requests.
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

## Licence

[MIT](LICENSE). The cloud icons are explained in [docs/ICONS.md](docs/ICONS.md), and the voice library in [its own licence](public/voice/LICENSE). Names, logos and icons of other companies belong to them, and their own terms apply.
[How to contribute](CONTRIBUTING.md) and [how to report a security problem](SECURITY.md).

# md2arch: plan

## 1. Goal

Diagrams that live next to the code. Diagrams are text inside a Markdown file in your GitHub
repository, one file per workspace with a section per page: you write them, or generate them from the repository, review them in a pull request like any
other file, and export a picture when you need one.

Inspiration: Eraser (diagram-as-code, several diagram types, code-to-diagram, GitHub sync) and
[caru-ini/stack-diagram](https://github.com/caru-ini/stack-diagram) (clean stack diagrams with real
logos). No code or assets are taken from either. Folder layout follows
[md2-slides](https://github.com/moovendhan-v/md2-slides).

## 2. Principles

1. **Text is the source of truth.** The canvas is a view of the file, so diffs stay readable.
2. **Deterministic before AI.** Code-to-diagram reads real manifests; AI is an optional layer.
3. **Domain logic is pure TypeScript.** Parser, layout and analyzers run in the browser, on the
   server, and later in a CLI or GitHub Action.
4. **The GitHub token never reaches the browser.**

## 3. Feature map

| Area | v0.1 (in this repo) | Later |
| --- | --- | --- |
| Diagram types | Architecture, flowchart, ERD, sequence | BPMN, C4 levels, mind map |
| Editor | Syntax colours, autocomplete, icon browser, line errors | Format, find and replace |
| Canvas | Pan, zoom, fit, light/dark, add, connect, restyle and delete in place | Drag to adjust, highlight the node under the cursor |
| Icons | Generic set, tech brand logos, AWS, Azure, GCP and Kubernetes, your own | More services per vendor |
| From code | package.json, compose, Prisma, Actions, Terraform, Kubernetes | Helm, SQL, OpenAPI, imports graph |
| GitHub | OAuth, open, commit, pull requests, conflict diff, one Markdown file per workspace with pictures | Webhooks, Action, GitHub App |
| Export | SVG, PNG | Markdown embed, share link, draw.io |
| Agents | MCP and UTCP: read, propose, review on the canvas, ask to commit | PNG export |
| AI | none | Prompt to diagram inside the app, explain repo |

## 4. Architecture

```
text ──parse──▶ Diagram ──layout (ELK)──▶ Scene ──▶ SVG (screen and export)
                   ▲
repository ──analyzers──┘  (written back out as text, so it stays editable)
```

```
src/
  app/                Routes: editor page, api/auth, api/github, api/analyze
  app-shell/          Providers and workspace composition
  components/ui/      shadcn/ui
  components/shell/   Header, sidebar
  components/diagram/ SVG renderer and canvas
  domain/             dsl, layout, render, analyze, icons, agent (no React, no I/O)
  features/           agents, analyze, editor, export, github
  hooks/              useDiagram
  services/           Browser API client
  server/             Env, encrypted session, GitHub client, validation
  stores/             Zustand (documents, persisted to localStorage)
  data/               Starter templates
packages/mcp/         The md2arch-mcp npm package
```

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | Next.js App Router | Server routes keep the token and secrets server-side |
| Server state | TanStack Query | Caching and status for GitHub calls |
| Client state | Zustand | Small store, easy persistence |
| UI | shadcn/ui, Tailwind 4 | Same setup as md2-slides |
| Layout | elkjs | Handles nested groups and right-angled edges |
| Rendering | Own SVG | Export is the same markup as the screen |

"TanStack" here means the libraries (Query now; Table when there are lists that need it), not
TanStack Start, since Next.js is the framework.

### Agents

```
Codex, Claude Code ──MCP (stdio)──▶ md2arch-mcp ◀──WebSocket──▶ browser ──▶ GitHub
UTCP client ──────HTTP────────────▶ on 127.0.0.1               applies, commits
```

- Nothing for agents runs on the server. `packages/mcp` is an npm package that the agent starts itself.
- One table (`domain/agent/tools.ts`) defines the tools, so MCP and UTCP cannot differ.
- The browser holds the real diagrams. The package checks a change and passes it on; only the browser applies it,
  as one undo step, and only the user commits.
- A proposal is a list of edits, not a new text, so it still fits after the user has changed something else, and
  can be accepted after the agent has ended.
- Several agents can run at once. The first process listens; the others go through it, and one takes over when it ends.

Not done: saved positions or notes. Layout stays automatic, so the text is all there is.

## 5. GitHub sync

**Now.** A workspace may hold a link: repository, branch, path and blob `sha`.

- A save is one commit (the Markdown file and a picture of each page) made with the git data API. It is refused if the
  file no longer has the expected `sha`, and the branch is only ever fast-forwarded.
- A pull request gets its own branch; later saves update it until it is merged or closed.
- Linked documents are checked against GitHub. Remote-only changes can be pulled; changes on both
  sides are shown as a diff to choose from.

**Next.**
1. A `md2arch` GitHub Action that renders diagrams edited outside the app.
2. Drift check: rerun an analyzer on each pull request and comment when the diagram no longer
   matches the code.
3. Merge both sides line by line, instead of choosing one.
4. Move from an OAuth App (`repo` scope, all repositories) to a GitHub App with access per
   repository. Do this before inviting outside users.

## 6. Roadmap

Each phase is usable on its own.

| Phase | Scope | Done when |
| --- | --- | --- |
| 0. Foundation ✅ | DSL, four diagram types, editor, export, three analyses, open/commit | Tests and build pass |
| 1. Editor ✅ | Syntax colours, autocomplete for ids and icons, click-to-line, icon browser | A new user writes a diagram without reading the reference |
| 2. Cloud ✅ | Vendor icon packs (terms: [ICONS.md](ICONS.md)), Terraform and Kubernetes analyzers | A real Terraform project renders readably |
| 3. Sync (pull requests ✅) | Pull requests and conflict view (done), Action, GitHub App | A diagram change is reviewed entirely on GitHub |
| 4. AI | Prompt to DSL through one OpenAI-compatible endpoint (as in md2-slides), validated by the parser, rate limited | Output parses without manual fixes |
| Agents ✅ | MCP and UTCP with review on the canvas | An agent changes a diagram and the user accepts it |
| 5. Share | Read-only links, embeds, CLI, deploy | A link opens without signing in |

## 7. Risks

- **Large repositories:** analyzers read a capped number of files; GitHub truncates very large
  trees, and the app does not yet warn about that.
- **Rate limits:** anonymous analysis shares 60 requests an hour per server IP. A public deployment
  needs sign-in or its own limit.
- **Layout quality:** automatic layout can route a cycle the long way round. Manual hints or
  position overrides may be needed.
- **Text width** is estimated, so very wide labels may sit tight.
- **Storage** is this browser only until a document is committed.

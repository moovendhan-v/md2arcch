# md2arch: plan

## 1. Goal

Diagrams that live next to the code. A diagram is a small text file (`.arch`) in your GitHub
repository: you write it, or generate it from the repository, review it in a pull request like any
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
| Canvas | Pan, zoom, fit, light/dark, click to jump to the line | Drag to adjust, highlight the node under the cursor |
| Icons | Generic set + tech brand logos | AWS, Azure, GCP and Kubernetes vendor packs |
| From code | package.json, docker compose, Prisma, GitHub Actions | Terraform, Kubernetes, SQL, OpenAPI, imports graph |
| GitHub | OAuth, open and commit `.arch` files | Pull requests, diffs, webhooks, Action |
| Export | SVG, PNG | Markdown embed, share link, draw.io |
| AI | none | Prompt to diagram, edit by instruction, explain repo |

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
  domain/             dsl, layout, render, analyze, icons (no React, no I/O)
  features/           analyze, editor, export, github
  hooks/              useDiagram
  services/           Browser API client
  server/             Env, encrypted session, GitHub client, validation
  stores/             Zustand (documents, persisted to localStorage)
  data/               Starter templates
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

## 5. GitHub sync

**Now.** A document may hold a link: repository, branch, path and blob `sha`. Commit sends the
`sha`, so GitHub rejects the write if the file changed since it was read. Reopening a file pulls the
new version unless there are local edits.

**Next.**
1. Commit to a new branch and open a pull request.
2. Show the diff and let the user choose when local and remote both changed.
3. A `md2arch` GitHub Action that renders `.arch` files to SVG, so READMEs stay current.
4. Drift check: rerun an analyzer on each pull request and comment when the diagram no longer
   matches the code.
5. Move from an OAuth App (`repo` scope, all repositories) to a GitHub App with access per
   repository. Do this before inviting outside users.

## 6. Roadmap

Each phase is usable on its own.

| Phase | Scope | Done when |
| --- | --- | --- |
| 0. Foundation ✅ | DSL, four diagram types, editor, export, three analyses, open/commit | Tests and build pass |
| 1. Editor ✅ | Syntax colours, autocomplete for ids and icons, click-to-line, icon browser | A new user writes a diagram without reading the reference |
| 2. Cloud | Vendor icon packs (check each licence), Terraform and Kubernetes analyzers | A real Terraform project renders readably |
| 3. Sync | Pull requests, conflict view, Action, GitHub App | A diagram change is reviewed entirely on GitHub |
| 4. AI | Prompt to DSL through one OpenAI-compatible endpoint (as in md2-slides), validated by the parser, rate limited | Output parses without manual fixes |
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

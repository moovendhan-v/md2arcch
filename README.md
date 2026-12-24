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

## Editor

- Suggestions appear as you type (node ids, icons, shapes); **Ctrl+Space** lists them on demand.
- **Icons** browses every icon and applies one to the current line.
- Click a node or group in the preview to select its line.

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
- Icon names are listed in [`src/domain/icons/registry.ts`](src/domain/icons/registry.ts).

## From a repository

| Choice | Reads |
| --- | --- |
| Architecture | `package.json` dependencies and docker compose services |
| Data model | `*.prisma` |
| CI/CD | `.github/workflows` |

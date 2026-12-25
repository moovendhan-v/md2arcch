# md2arch-mcp

Lets Codex, Claude Code and other agents read and edit the diagrams in your open
[md2arch](https://md2arch.cybertechmind.com) tab. It runs on your computer: diagrams go from the browser
straight to your agent and never through a server.

## Set up

Add it to your agent. Node.js 20 or later is needed.

```bash
codex mcp add md2arch -- npx -y md2arch-mcp
```

```bash
claude mcp add md2arch -- npx -y md2arch-mcp
```

Other MCP clients, such as Cursor:

```json
{ "mcpServers": { "md2arch": { "command": "npx", "args": ["-y", "md2arch-mcp"] } } }
```

Then open md2arch in a browser **on the same computer** and turn on **Agents**. Your browser may ask whether the
site may connect to your local network or this device; allow it.

## UTCP

```bash
npx -y md2arch-mcp serve
```

The manual is at `http://127.0.0.1:4127/utcp`.

## Tools

`get_syntax`, `list_diagrams`, `get_diagram`, `list_icons`, `list_templates`, `validate_diagram`, `create_diagram`,
`patch_diagram`, `rewrite_diagram`, `get_proposal`, `export_diagram`, `request_commit`

In md2arch you choose whether agents may only read, propose changes for you to accept, or edit at once. They can
never commit to GitHub.

This package needs no GitHub sign-in. You sign in to GitHub in md2arch, and you save there.

A workspace is one Markdown file with several pages. `list_diagrams` lists both, and `create_diagram` can add a page to
a workspace or start a new one.

## Who can connect

It listens on `127.0.0.1:4127` only. Web pages other than md2arch are refused. Programs on your computer can use
it without a password, as they can most local tools, so do not run it on a computer you share with people you do
not trust. If you host md2arch yourself, set `MD2ARCH_SITE` to its address.

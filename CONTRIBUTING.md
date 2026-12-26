# Contributing to md2arch

Thanks for helping. Problems and ideas go into [issues](https://github.com/moovendhan-v/md2arcch/issues); for a wrong drawing, add the text of the diagram.

## Set it up

Needs Node.js 22 or later.

```bash
npm install
```

```bash
npm run dev
```

Everything but opening and saving files on GitHub works without settings. For that, see [Quick start](README.md#quick-start).

## Before you open a pull request

```bash
npm run lint && npm run typecheck && npm test
```

- `src/domain` has the language, the layout and the traffic model, without any React. Changes there need a test in `src/domain/__tests__`.
- A change to the language also belongs in `src/domain/agent/syntax.ts`, which AI tools read, and in the README.
- Icons of cloud vendors are generated: see [docs/ICONS.md](docs/ICONS.md).
- Changes in `vscode-extension` are tried in a real VS Code by the checks, or by you with `npm run vscode:test`.

## Pull requests

- One change in each pull request. Say what was wrong or missing, and how you tried your change.
- Add a picture for anything that can be seen, in light and dark.
- For something large, open an issue first, so that no work is lost.
- Leave out secrets, private data, and pictures you may not share.

Your contribution is published under the [MIT licence](LICENSE), like the rest.

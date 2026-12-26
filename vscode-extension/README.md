# md2arch for VS Code

Architecture diagrams as text, in your Markdown files. Write a `md2arch` block, and see it drawn beside you.

![A diagram drawn beside the text](https://raw.githubusercontent.com/moovendhan-v/md2arcch/main/vscode-extension/media/panel.png)

````md
## Checkout

```md2arch
customer -> api : HTTPS
group aws "AWS" {
  api "API" [icon: aws-fargate, handles: 100/s, scale: 2-12]
  db "Orders" [icon: aws-aurora]
}
api -> db : SQL
```
````

## What it does

- **Open diagram**: the button at the top of the editor, or above the block. The panel follows your typing and your cursor. Click a shape to go to its line.
- **Present**: goes through the connections one by one, and shows or reads aloud what you wrote as `@note 2: ...`.
- **Live traffic**: requests move through the diagram, and services scale up when there are too many. Add `handles`, `scale` and `sends` to say how much each part takes.
- **Markdown preview**: the preview that comes with VS Code shows the diagrams too.
- **While you write**: suggestions for names, nearly 200 AWS, Azure, Google Cloud, Kubernetes and technology icons, and a line under what cannot be read. Type `md2arch` for a first diagram.
- **AI instructions**: *md2arch: Add AI Instructions to This Repository* tells coding agents, in `AGENTS.md` or `CLAUDE.md`, how to write diagrams.

Everything is drawn on your computer. Your files are not sent anywhere.

To move things by hand, share a link or export pictures, use [md2arch.cybertechmind.com](https://md2arch.cybertechmind.com) with the same file.

## The language

[The whole language on one page](https://md2arch.cybertechmind.com/llms-full.txt), and [all icon names](https://md2arch.cybertechmind.com/icons.txt).

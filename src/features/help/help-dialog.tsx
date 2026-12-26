"use client";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const SYNTAX: [name: string, code: string][] = [
  ["Diagram type", "diagram flowchart   # architecture, erd, sequence"],
  ["A node", 'api "API" [icon: nodejs]'],
  ["Small text", 'api "AWS Lambda | Create order" [icon: aws-lambda]'],
  ["Shapes", "db [shape: cylinder]   # box, pill, diamond, text"],
  ["Connections", "a -> b : label\na --> b   # dashed\na <-> b   # both ways\na -> b : SQL [color: #16a34a]"],
  ["Steps", "1. users -> api\n2. api -> orders\n3a. orders -> db\n3b. orders -> queue"],
  ["A group", 'group cloud "Cloud" [color: #6366f1] {\n  api\n}'],
  ["A table", "entity users {\n  id uuid pk\n}"],
  ["In a document", "```arch\ndiagram architecture\nweb -> api\n```"],
  ["Workflow rows", "```flows\n# Place an order [color: #1d63b0]\nShop page | Cart and address\n-> Shop API [icon: aws-fargate] | Checks stock\n```"],
  ["Columns", "```columns\n# Network\n- Two zones\n```"],
];

const KEYS: [keys: string, does: string][] = [
  ["Ctrl / ⌘ K", "Search commands and diagrams"],
  ["Ctrl / ⌘ S", "Save the workspace to GitHub"],
  ["Ctrl Space", "Suggestions in the editor"],
  ["Scroll or pinch", "Zoom the diagram"],
  ["Drag the background", "Move the view"],
  ["Click", "Select a node, group or line and change it"],
  ["Double-click", "Rename"],
  ["Drag the + or a side dot", "Connect to another node, or add a new one"],
  ["Drag a line", "Move that piece of it up, down or sideways"],
  ["Drag the end of a line", "Slide it along the edge, or point it at another node or group"],
  ["Double-click empty space, /", "Add a service"],
  ["V, H, B, C, T", "Select, move the view, box, arrow, text"],
  ["Tab", "Add what comes after the selected node"],
  ["Drag a node or box", "Put it anywhere, also into or out of a box"],
  ["Shift + arrow keys", "Move what is selected a little"],
  ["Shift + click or drag", "Select several nodes"],
  ["Ctrl / ⌘ D", "Duplicate"],
  ["Arrow keys", "Move between nodes"],
  ["Enter, Delete", "Rename or remove what is selected"],
  ["Present: ← →, P, V, F", "Go through the steps, play, read aloud, full screen"],
  ["Live traffic: ↑ ↓, P", "More or fewer requests, pause"],
  ["Ctrl / ⌘ Z", "Undo, in the code and on the canvas"],
];

export function HelpDialog({ open, onOpenChange }: { open: boolean; onOpenChange(v: boolean): void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>How to write a diagram</DialogTitle>
          <DialogDescription>Each line adds a node, a group or a connection. The <a href="https://md2magic.cybertechmind.com/docs/diagrams" target="_blank" rel="noopener" className="text-foreground underline underline-offset-4">documentation</a> has all of it.</DialogDescription>
        </DialogHeader>
        <dl className="flex flex-col gap-2">
          {SYNTAX.map(([name, code]) => (
            <div key={name}>
              <dt className="mb-1 text-xs font-medium text-muted-foreground">{name}</dt>
              <dd><pre className="overflow-auto rounded-lg bg-muted px-3 py-2 font-mono text-xs">{code}</pre></dd>
            </div>
          ))}
        </dl>
        <h3 className="font-medium">Shortcuts</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
          {KEYS.map(([keys, does]) => (
            <div key={keys} className="contents">
              <dt><kbd className="rounded border bg-muted px-1.5 py-0.5 text-xs whitespace-nowrap">{keys}</kbd></dt>
              <dd className="text-muted-foreground">{does}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  );
}

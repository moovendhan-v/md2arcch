export const KINDS = ["architecture", "flowchart", "erd", "sequence"] as const;
export type DiagramKind = (typeof KINDS)[number];
export type Direction = "right" | "down";
export const SHAPES = ["box", "pill", "diamond", "cylinder", "text"] as const;
export type Shape = (typeof SHAPES)[number];

export interface Field {
  name: string;
  type: string;
  flags: string[];
}

/** How far something was moved by hand from where it would be, in steps of 8: right and down. */
export type Move = [x: number, y: number];

/** Where on something a connection leaves or arrives: the middle of a side, or towards one of its ends. */
export const ANCHORS = ["right", "right-top", "right-bottom", "left", "left-top", "left-bottom", "bottom", "bottom-left", "bottom-right", "top", "top-left", "top-right"] as const;
export type Anchor = (typeof ANCHORS)[number];

/** What is known about the requests something gets, to show them in Present. Rates are per second. */
export interface Traffic {
  /** It sends this many. */
  sends?: number;
  /** One copy of it can take this many. */
  handles?: number;
  /** The least and the most copies. */
  scale?: [min: number, max: number];
  /** More than this is turned away. */
  limit?: number;
  /** Of one copy, as written: `0.25 vCPU 1 GB`. */
  size?: string;
}

export interface DiagramNode {
  id: string;
  label: string;
  /** Small text under the name; more lines are separated by line breaks. */
  note?: string;
  icon?: string;
  shape: Shape;
  color?: string;
  /** Source line of the declaration, or of the first edge naming it. */
  line?: number;
  /** Id of the containing group. */
  parent?: string;
  move?: Move;
  /** ERD columns; only entities have them. */
  fields?: Field[];
  traffic?: Traffic;
}

export interface DiagramGroup {
  id: string;
  label: string;
  icon?: string;
  line?: number;
  color?: string;
  parent?: string;
  move?: Move;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
  dashed: boolean;
  both: boolean;
  color?: string;
  /** Its place in the flow, such as 1, 2, 3a or 3b. */
  step?: string;
  /** Chosen by hand. Without them it finds its place by itself. */
  fromAt?: Anchor;
  toAt?: Anchor;
  /** Its line as it was moved by hand, in steps; only with both sides. */
  path?: number[];
}

export interface Diagram {
  kind: DiagramKind;
  title?: string;
  direction: Direction;
  nodes: DiagramNode[];
  groups: DiagramGroup[];
  edges: DiagramEdge[];
}

export interface Problem {
  line: number;
  message: string;
}

export interface ParseResult {
  diagram: Diagram;
  problems: Problem[];
}

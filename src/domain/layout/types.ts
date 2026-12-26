import type { DiagramEdge, DiagramGroup, DiagramNode } from "@/domain/dsl/types";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export type Point = { x: number; y: number };

export interface SceneNode extends DiagramNode, Box {
  /** Drawn as a tile: where it is in the box, and whether its text is beside it instead of below. */
  tile?: { x: number; y: number; side: boolean };
}

export interface Scene {
  /** The top left corner. Not 0 once something was moved by hand past it, so that the rest can stay where it is. */
  x: number;
  y: number;
  width: number;
  height: number;
  nodes: SceneNode[];
  groups: (DiagramGroup & Box)[];
  edges: (DiagramEdge & { points: Point[]; labelAt?: Point })[];
  title?: { text: string; x: number; y: number };
  /** Sequence diagrams: vertical line under each participant. */
  lifelines: { x: number; y1: number; y2: number }[];
}

export const viewBox = (s: Scene) => `${s.x} ${s.y} ${s.width} ${s.height}`;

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
  width: number;
  height: number;
  nodes: SceneNode[];
  groups: (DiagramGroup & Box)[];
  edges: (DiagramEdge & { points: Point[]; labelAt?: Point })[];
  title?: { text: string; x: number; y: number };
  /** Sequence diagrams: vertical line under each participant. */
  lifelines: { x: number; y1: number; y2: number }[];
}

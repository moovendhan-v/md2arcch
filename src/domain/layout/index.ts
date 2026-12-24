import type { Diagram } from "@/domain/dsl/types";
import { layoutGraph } from "./graph";
import { layoutSequence } from "./sequence";
import type { Scene } from "./types";

export type { Scene } from "./types";

export async function layout(d: Diagram): Promise<Scene> {
  return d.kind === "sequence" ? layoutSequence(d) : layoutGraph(d);
}

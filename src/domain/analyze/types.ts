export interface RepoSource {
  name: string;
  /** Every file path in the repository. */
  paths: string[];
  read(path: string): Promise<string>;
}

export const ANALYSES = ["architecture", "erd", "pipeline", "terraform", "kubernetes"] as const;
export type Analysis = (typeof ANALYSES)[number];

export interface AnalysisResult {
  source: string;
  /** Files the diagram was built from. */
  files: string[];
}

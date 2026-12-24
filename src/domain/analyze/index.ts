import { analyzeArchitecture } from "./architecture";
import { analyzeErd } from "./erd";
import { analyzePipeline } from "./pipeline";
import type { Analysis, AnalysisResult, RepoSource } from "./types";

export * from "./types";

const ANALYZERS: Record<Analysis, (repo: RepoSource) => Promise<AnalysisResult>> = {
  architecture: analyzeArchitecture,
  erd: analyzeErd,
  pipeline: analyzePipeline,
};

export const analyze = (kind: Analysis, repo: RepoSource) => ANALYZERS[kind](repo);

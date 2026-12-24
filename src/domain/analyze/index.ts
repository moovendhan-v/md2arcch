import { analyzeArchitecture } from "./architecture";
import { analyzeErd } from "./erd";
import { analyzeKubernetes } from "./kubernetes";
import { analyzePipeline } from "./pipeline";
import { analyzeTerraform } from "./terraform";
import type { Analysis, AnalysisResult, RepoSource } from "./types";

export * from "./types";

const ANALYZERS: Record<Analysis, (repo: RepoSource) => Promise<AnalysisResult>> = {
  architecture: analyzeArchitecture,
  erd: analyzeErd,
  pipeline: analyzePipeline,
  terraform: analyzeTerraform,
  kubernetes: analyzeKubernetes,
};

export const analyze = (kind: Analysis, repo: RepoSource) => ANALYZERS[kind](repo);

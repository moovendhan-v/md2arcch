import {
  Box, Boxes, Brain, Cloud, Cpu, Database, FileText, Globe, HardDrive, KeyRound, Layers, ListOrdered, Lock, Mail, Monitor,
  Network, Server, Shield, Smartphone, User, Users, Workflow, Zap, type LucideIcon,
} from "lucide-react";
import {
  siAngular, siAnthropic, siApachekafka, siAuth0, siClerk, siCloudflare, siDjango, siDocker, siDrizzle, siElasticsearch,
  siExpress, siFastapi, siFastify, siFirebase, siFlask, siGithub, siGithubactions, siGo, siGooglecloud, siGraphql, siHono,
  siKubernetes, siMongodb, siMysql, siNestjs, siNextdotjs, siNginx, siNodedotjs, siNpm, siOpenjdk, siPnpm, siPostgresql,
  siPrisma, siPython, siRabbitmq, siReact, siRedis, siRust, siSentry, siSpring, siSqlite, siStripe, siSupabase, siSvelte,
  siTailwindcss, siTerraform, siTypescript, siVercel, siVuedotjs, type SimpleIcon,
} from "simple-icons";
import cloud from "@/data/cloud-icons.generated.json";

/** AWS, Azure, Google Cloud and Kubernetes icons, drawn in the vendor's colours. */
export const CLOUD: Record<string, { viewBox: string; body: string }> = cloud;

export const GENERIC: Record<string, LucideIcon> = {
  box: Box, services: Boxes, ai: Brain, cloud: Cloud, compute: Cpu, database: Database, file: FileText, web: Globe,
  storage: HardDrive, key: KeyRound, layers: Layers, queue: ListOrdered, lock: Lock, mail: Mail, desktop: Monitor,
  network: Network, server: Server, shield: Shield, mobile: Smartphone, user: User, users: Users, workflow: Workflow, function: Zap,
};

export const BRANDS: Record<string, SimpleIcon> = {
  angular: siAngular, anthropic: siAnthropic, kafka: siApachekafka, auth0: siAuth0, clerk: siClerk, cloudflare: siCloudflare,
  django: siDjango, docker: siDocker, drizzle: siDrizzle, elasticsearch: siElasticsearch, express: siExpress, fastapi: siFastapi,
  fastify: siFastify, firebase: siFirebase, flask: siFlask, github: siGithub, githubactions: siGithubactions, go: siGo,
  gcp: siGooglecloud, graphql: siGraphql, hono: siHono, kubernetes: siKubernetes, mongodb: siMongodb, mysql: siMysql,
  nestjs: siNestjs, nextjs: siNextdotjs, nginx: siNginx, nodejs: siNodedotjs, npm: siNpm, java: siOpenjdk, pnpm: siPnpm,
  postgres: siPostgresql, prisma: siPrisma, python: siPython, rabbitmq: siRabbitmq, react: siReact, redis: siRedis, rust: siRust,
  sentry: siSentry, spring: siSpring, sqlite: siSqlite, stripe: siStripe, supabase: siSupabase, svelte: siSvelte,
  tailwind: siTailwindcss, terraform: siTerraform, typescript: siTypescript, vercel: siVercel, vue: siVuedotjs,
};

export const ICON_NAMES = [...Object.keys(GENERIC), ...Object.keys(BRANDS), ...Object.keys(CLOUD)];

/** Dependency name (or prefix ending in `/`) to the thing it shows the app talks to. */
export const FRAMEWORKS: Record<string, [label: string, icon: string]> = {
  next: ["Next.js", "nextjs"], react: ["React", "react"], vue: ["Vue", "vue"], svelte: ["Svelte", "svelte"],
  "@angular/core": ["Angular", "angular"], express: ["Express", "express"], fastify: ["Fastify", "fastify"],
  "@nestjs/core": ["NestJS", "nestjs"], hono: ["Hono", "hono"],
};

export interface Service {
  id: string;
  label: string;
  icon: string;
  group: "data" | "external";
}

const service = (id: string, label: string, icon: string, group: Service["group"]): Service => ({ id, label, icon, group });
const postgres = service("postgres", "PostgreSQL", "postgres", "data");
const redis = service("redis", "Redis", "redis", "data");
const mongo = service("mongodb", "MongoDB", "mongodb", "data");
const mysql = service("mysql", "MySQL", "mysql", "data");

export const SERVICES: Record<string, Service> = {
  pg: postgres, postgres, "@neondatabase/serverless": postgres,
  redis, ioredis: redis, "@upstash/redis": redis,
  mongodb: mongo, mongoose: mongo,
  mysql, mysql2: mysql,
  "@supabase/supabase-js": service("supabase", "Supabase", "supabase", "data"),
  firebase: service("firebase", "Firebase", "firebase", "data"),
  kafkajs: service("kafka", "Kafka", "kafka", "data"),
  amqplib: service("rabbitmq", "RabbitMQ", "rabbitmq", "data"),
  "@elastic/elasticsearch": service("elasticsearch", "Elasticsearch", "elasticsearch", "data"),
  stripe: service("stripe", "Stripe", "stripe", "external"),
  "@clerk/nextjs": service("clerk", "Clerk", "clerk", "external"),
  openai: service("openai", "OpenAI", "ai", "external"),
  "@anthropic-ai/sdk": service("anthropic", "Anthropic", "anthropic", "external"),
  "@sentry/nextjs": service("sentry", "Sentry", "sentry", "external"),
  "@sentry/node": service("sentry", "Sentry", "sentry", "external"),
  "@aws-sdk/client-s3": service("s3", "Amazon S3", "storage", "external"),
  resend: service("email", "Resend", "mail", "external"),
  nodemailer: service("email", "Email", "mail", "external"),
};

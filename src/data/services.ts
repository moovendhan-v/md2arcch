import { BRANDS, GENERIC } from "@/domain/icons/registry";
import type { DiagramKind, Shape } from "@/domain/dsl/types";

export const PROVIDERS = [
  ["aws", "AWS"],
  ["azure", "Azure"],
  ["gcp", "Google Cloud"],
  ["k8s", "Kubernetes"],
  ["general", "Tools and logos"],
  ["mine", "My icons"],
] as const;
export type Provider = (typeof PROVIDERS)[number][0];
/** What the palette can list. */
export type Library = Provider | "all";

/** Something that can be placed on a diagram. */
export interface Service {
  key: string;
  name: string;
  provider: Provider;
  category: string;
  icon?: string;
  shape?: Shape;
  color?: string;
  /** Other words people search for. */
  words: string;
  /** Drawn around other things. */
  boundary?: boolean;
  /** Its name is a placeholder, so ask for a real one. */
  unnamed?: boolean;
}

type Category = "Network" | "Compute" | "Containers" | "Database" | "Storage" | "Messaging" | "Security" | "Analytics" | "AI" | "Operations";

const CLOUD: Partial<Record<Provider, Record<string, [icon: string, name: string, words?: string][]>>> = {
  aws: {
    Network: [["cloudfront", "CloudFront", "cdn"], ["route53", "Route 53", "dns domain"], ["elb", "Load Balancer", "alb nlb elb"], ["api-gateway", "API Gateway", "rest http"], ["appsync", "AppSync", "graphql"]],
    Compute: [["lambda", "Lambda", "function serverless"], ["ec2", "EC2", "vm server instance"], ["auto-scaling", "Auto Scaling", "asg"], ["batch", "Batch", "jobs"]],
    Containers: [["fargate", "Fargate", "container task service"], ["ecs", "ECS", "container"], ["eks", "EKS", "kubernetes"], ["ecr", "ECR", "registry image"]],
    Database: [["rds", "RDS", "sql postgres mysql"], ["aurora", "Aurora", "sql postgres mysql"], ["dynamodb", "DynamoDB", "nosql table"], ["elasticache", "ElastiCache", "redis cache"], ["documentdb", "DocumentDB", "mongodb"], ["redshift", "Redshift", "warehouse"], ["opensearch", "OpenSearch", "elasticsearch search"]],
    Storage: [["s3", "S3", "bucket object files"], ["ebs", "EBS", "disk volume"], ["efs", "EFS", "file system nfs"]],
    Messaging: [["sqs", "SQS", "queue"], ["sns", "SNS", "topic notification pubsub"], ["eventbridge", "EventBridge", "events bus schedule"], ["step-functions", "Step Functions", "workflow"], ["kinesis", "Kinesis", "stream"], ["msk", "MSK", "kafka"], ["mq", "Amazon MQ", "rabbitmq"], ["ses", "SES", "email mail"]],
    Security: [["cognito", "Cognito", "auth login users"], ["iam", "IAM", "role permission"], ["waf", "WAF", "firewall"], ["secrets-manager", "Secrets Manager", "password"], ["kms", "KMS", "encryption key"], ["certificate", "Certificate Manager", "acm tls ssl"]],
    Analytics: [["glue", "Glue", "etl"], ["athena", "Athena", "query sql"]],
    AI: [["bedrock", "Bedrock", "llm model claude"]],
    Operations: [["cloudwatch", "CloudWatch", "logs metrics monitoring alarm"], ["cloudtrail", "CloudTrail", "audit"], ["codebuild", "CodeBuild", "ci"], ["codepipeline", "CodePipeline", "ci cd deploy"], ["cloudformation", "CloudFormation", "iac"], ["systems-manager", "Systems Manager", "ssm parameter"]],
  },
  azure: {
    Network: [["front-door", "Front Door", "cdn waf"], ["application-gateway", "Application Gateway", "load balancer waf"], ["load-balancer", "Load Balancer"], ["api-management", "API Management", "gateway apim"], ["cdn", "CDN"], ["dns", "DNS", "domain"]],
    Compute: [["app-service", "App Service", "web app"], ["functions", "Functions", "lambda serverless"], ["vm", "Virtual Machine", "server ec2"], ["static-web-apps", "Static Web Apps", "site"]],
    Containers: [["container-apps", "Container Apps"], ["aks", "AKS", "kubernetes"], ["container-instances", "Container Instances"], ["container-registry", "Container Registry", "acr image"]],
    Database: [["sql-database", "SQL Database"], ["cosmos-db", "Cosmos DB", "nosql mongodb"], ["postgresql", "PostgreSQL", "postgres sql"], ["mysql", "MySQL", "sql"], ["redis", "Cache for Redis", "cache"]],
    Storage: [["storage", "Storage Account", "blob bucket files"]],
    Messaging: [["service-bus", "Service Bus", "queue topic"], ["event-hubs", "Event Hubs", "stream kafka"], ["event-grid", "Event Grid", "events"], ["logic-apps", "Logic Apps", "workflow"]],
    Security: [["key-vault", "Key Vault", "secrets"], ["firewall", "Firewall"]],
    AI: [["openai", "Azure OpenAI", "llm model gpt"]],
    Operations: [["monitor", "Monitor", "metrics alerts"], ["app-insights", "Application Insights", "tracing"], ["log-analytics", "Log Analytics", "logs"]],
  },
  gcp: {
    Network: [["networking", "Load Balancing", "vpc network cdn dns"], ["apigee", "Apigee", "api gateway"]],
    Compute: [["cloud-run", "Cloud Run", "container serverless"], ["compute-engine", "Compute Engine", "vm server"], ["serverless", "Cloud Functions", "function lambda"]],
    Containers: [["gke", "GKE", "kubernetes"], ["containers", "Artifact Registry", "image container"]],
    Database: [["cloud-sql", "Cloud SQL", "postgres mysql"], ["spanner", "Spanner", "sql"], ["alloydb", "AlloyDB", "postgres"], ["databases", "Firestore", "nosql memorystore bigtable database"]],
    Storage: [["cloud-storage", "Cloud Storage", "bucket object files gcs"], ["storage", "Filestore", "disk"]],
    Messaging: [["integration", "Pub/Sub", "queue topic events tasks"]],
    Security: [["security", "Secret Manager", "iam armor identity"]],
    Analytics: [["bigquery", "BigQuery", "warehouse sql"], ["analytics", "Dataflow", "stream etl looker"]],
    AI: [["vertex-ai", "Vertex AI", "llm model gemini ml"]],
    Operations: [["observability", "Cloud Monitoring", "logs metrics"], ["devops", "Cloud Build", "ci cd deploy"]],
  },
  k8s: {
    Network: [["ingress", "Ingress", "gateway"], ["service", "Service", "svc"]],
    Containers: [["deployment", "Deployment"], ["pod", "Pod"], ["statefulset", "StatefulSet"], ["daemonset", "DaemonSet"], ["job", "Job"], ["cronjob", "CronJob", "schedule"], ["hpa", "Autoscaler", "hpa horizontal"]],
    Storage: [["pvc", "Volume Claim", "pvc"], ["pv", "Volume", "pv disk"]],
    Security: [["configmap", "ConfigMap"], ["secret", "Secret"], ["serviceaccount", "Service Account"]],
  },
};

const cloud: Service[] = Object.entries(CLOUD).flatMap(([provider, categories]) =>
  Object.entries(categories).flatMap(([category, list]) =>
    list.map(([id, name, words = ""]) => ({ key: `${provider}-${id}`, icon: `${provider}-${id}`, name, provider: provider as Provider, category, words })),
  ),
);

const NAMES: Record<string, [name: string, category: Category, words?: string]> = {
  users: ["Users", "Network", "people clients"], user: ["User", "Network", "person"], web: ["Browser", "Network", "website internet"],
  mobile: ["Mobile app", "Network", "phone ios android"], desktop: ["Desktop", "Network", "pc"], network: ["Network", "Network"], cloud: ["Cloud", "Network", "internet"],
  server: ["Server", "Compute", "service backend"], function: ["Function", "Compute", "worker lambda"], compute: ["Compute", "Compute", "cpu"], box: ["Service", "Compute", "component"],
  services: ["Services", "Compute", "microservices"], layers: ["Layer", "Compute"], database: ["Database", "Database", "db sql"], storage: ["Storage", "Storage", "disk"], file: ["File", "Storage", "document"],
  queue: ["Queue", "Messaging", "jobs"], mail: ["Email", "Messaging"], workflow: ["Workflow", "Messaging"], key: ["Key", "Security", "secret"], lock: ["Auth", "Security", "login"], shield: ["Firewall", "Security", "security"], ai: ["AI model", "AI", "llm"],
};
const BRAND_CATEGORY: Record<string, Category> = {
  postgres: "Database", mysql: "Database", mongodb: "Database", redis: "Database", sqlite: "Database", elasticsearch: "Database", supabase: "Database", firebase: "Database",
  kafka: "Messaging", rabbitmq: "Messaging", nginx: "Network", cloudflare: "Network", graphql: "Network", docker: "Containers", kubernetes: "Containers",
  auth0: "Security", clerk: "Security", anthropic: "AI", github: "Operations", githubactions: "Operations", terraform: "Operations", sentry: "Operations", vercel: "Operations", gcp: "Operations",
};
const general: Service[] = [
  ...Object.keys(GENERIC).map((icon) => {
    const [name, category, words = ""] = NAMES[icon] ?? [icon, "Compute"];
    return { key: icon, icon, name, provider: "general" as const, category, words, shape: icon === "database" ? ("cylinder" as const) : undefined };
  }),
  ...Object.entries(BRANDS).map(([icon, brand]) => ({ key: icon, icon, name: brand.title, provider: "general" as const, category: BRAND_CATEGORY[icon] ?? "Frameworks", words: icon })),
];

const area = (provider: Provider, name: string, color: string, icon: string | undefined, words = ""): Service => ({
  key: `${provider}:${name}`, name, provider, category: "Boundaries", icon, color, words: `group boundary container ${words}`, boundary: true,
});
const boundaries: Service[] = [
  area("aws", "AWS Cloud", "#f59e0b", "cloud", "account"),
  area("aws", "Region", "#14b8a6", "web"),
  area("aws", "VPC", "#8b5cf6", "aws-vpc", "network"),
  area("aws", "Availability Zone", "#64748b", "layers", "az"),
  area("aws", "Public subnet", "#22c55e", "web"),
  area("aws", "Private subnet", "#0ea5e9", "lock"),
  area("azure", "Azure", "#0078d4", "cloud", "subscription"),
  area("azure", "Resource group", "#64748b", "azure-resource-group"),
  area("azure", "Virtual network", "#0ea5e9", "azure-vnet", "vnet"),
  area("azure", "Subnet", "#22c55e", "azure-subnet"),
  area("gcp", "Google Cloud", "#4285f4", "cloud", "project"),
  area("gcp", "Region", "#14b8a6", "web"),
  area("gcp", "VPC network", "#8b5cf6", "network"),
  area("k8s", "Cluster", "#326ce5", "kubernetes"),
  area("k8s", "Namespace", "#0ea5e9", "k8s-namespace"),
  { ...area("general", "Group", "", undefined), color: undefined, unnamed: true },
];

export const SERVICES: Service[] = [...boundaries, ...cloud, ...general];
const BY_ICON = new Map([...cloud, ...general].map((s) => [s.icon, s]));
export const serviceOf = (icon: string | undefined) => (icon ? BY_ICON.get(icon) : undefined);

const step = (name: string, shape?: Shape, icon?: string): Service => ({ key: `basic:${name}`, name, shape, icon, provider: "general", category: "Basics", words: "", unnamed: true });
/** What the other kinds of diagram are made of. */
export const BASICS: Record<DiagramKind, Service[]> = {
  architecture: [],
  flowchart: [step("Step"), step("Decision", "diamond"), step("Start or end", "pill"), step("Data", "cylinder", "database")],
  erd: [step("Table")],
  sequence: [step("Participant", undefined, "server"), step("Person", undefined, "user")],
};

export function servicesFor(kind: DiagramKind): Service[] {
  if (kind === "architecture") return SERVICES;
  if (kind === "erd") return BASICS.erd;
  return [...BASICS[kind], ...SERVICES.filter((s) => kind === "flowchart" || !s.boundary)];
}

/** Best matches first: the start of the name, then of a word in it, then the other words. */
export function search(list: Service[], query: string): Service[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return list;
  const score = (s: Service): number => {
    const name = s.name.toLowerCase();
    const provider = PROVIDERS.find(([id]) => id === s.provider)![1].toLowerCase();
    let total = 0;
    for (const t of terms) {
      const at = name.startsWith(t) ? 0 : name.split(/\W+/).some((w) => w.startsWith(t)) ? 1 : s.words.split(" ").some((w) => w.startsWith(t)) ? 2 : `${s.provider} ${provider}`.includes(t) ? 3 : name.includes(t) ? 4 : -1;
      if (at < 0) return -1;
      total += at;
    }
    return total + (name.length === query.trim().length ? 0 : 0.5);
  };
  return list
    .map((s) => ({ s, at: score(s) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.s);
}

const NEXT: Record<string, Category[]> = {
  Network: ["Compute", "Containers", "Storage", "Security"],
  Compute: ["Database", "Messaging", "Storage", "Security"],
  Containers: ["Database", "Messaging", "Storage", "Operations"],
  Database: ["Analytics", "Compute", "Storage"],
  Storage: ["Compute", "Analytics", "Network"],
  Messaging: ["Compute", "Containers", "Analytics", "Storage"],
  Security: ["Compute", "Operations"],
  Analytics: ["Storage", "Analytics", "Database"],
  AI: ["Database", "Storage", "Operations"],
  Operations: ["Messaging", "Storage", "Operations"],
};

const HANDY: Record<"aws" | "azure" | "gcp" | "k8s", string[]> = {
  aws: ["cloudfront", "elb", "api-gateway", "lambda", "fargate", "rds", "dynamodb", "s3", "sqs", "cloudwatch"],
  azure: ["front-door", "api-management", "app-service", "functions", "aks", "sql-database", "cosmos-db", "storage", "service-bus", "monitor"],
  gcp: ["networking", "cloud-run", "serverless", "gke", "cloud-sql", "databases", "cloud-storage", "integration", "bigquery", "observability"],
  k8s: ["ingress", "service", "deployment", "pod", "statefulset", "cronjob", "configmap", "secret", "pvc", "hpa"],
};
/** The ones to have at hand while drawing, from the cloud the diagram uses. */
export function handy(kind: DiagramKind, used: (string | undefined)[]): Service[] {
  if (kind !== "architecture") return BASICS[kind];
  const count = (p: string) => used.filter((icon) => icon?.startsWith(`${p}-`)).length;
  const main = (["aws", "azure", "gcp", "k8s"] as const).toSorted((a, b) => count(b) - count(a))[0];
  return ["users", "web", "mobile", ...HANDY[main].map((id) => `${main}-${id}`), "postgres", "redis", "kafka", "docker"].flatMap((icon) => serviceOf(icon) ?? []);
}

/** What usually follows a service, from the cloud the diagram uses. */
export function suggest(from: string | undefined, used: (string | undefined)[]): Service[] {
  const source = serviceOf(from);
  const count = (p: Provider) => used.filter((icon) => icon?.startsWith(`${p}-`)).length;
  const main = (["aws", "azure", "gcp", "k8s"] as const).toSorted((a, b) => count(b) - count(a))[0];
  const provider = source && source.provider !== "general" ? source.provider : count(main) ? main : "aws";
  const wanted = NEXT[source?.category ?? "Network"] ?? NEXT.Network;
  const pool = [...cloud.filter((s) => s.provider === provider), ...(provider === "k8s" ? general : [])];
  // A few of each, so that one long category does not crowd out the rest.
  return wanted.flatMap((c, i) => pool.filter((s) => s.category === c && s.icon !== from).slice(0, i === 0 ? 3 : 2)).slice(0, 7);
}

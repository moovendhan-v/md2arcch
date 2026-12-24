// Writes src/data/cloud-icons.generated.json from the vendor icon packages.
// Run with `npm run icons` after changing the lists below.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = path.resolve(import.meta.dirname, "..");
const modules = path.join(root, "node_modules");
const read = (...p) => readFileSync(path.join(modules, ...p), "utf8");

const AWS = {
  "api-gateway": "AmazonAPIGateway", appsync: "AWSAppSync", athena: "AmazonAthena", aurora: "AmazonAurora", "auto-scaling": "AWSAutoScaling",
  batch: "AWSBatch", bedrock: "AmazonBedrock", certificate: "AWSCertificateManager", cloudformation: "AWSCloudFormation",
  cloudfront: "AmazonCloudFront", cloudtrail: "AWSCloudTrail", cloudwatch: "AmazonCloudWatch", codebuild: "AWSCodeBuild",
  codepipeline: "AWSCodePipeline", cognito: "AmazonCognito", documentdb: "AmazonDocumentDB", dynamodb: "AmazonDynamoDB",
  ebs: "AmazonElasticBlockStore", ec2: "AmazonEC2", ecr: "AmazonElasticContainerRegistry", ecs: "AmazonElasticContainerService",
  efs: "AmazonEFS", eks: "AmazonElasticKubernetesService", elasticache: "AmazonElastiCache", elb: "ElasticLoadBalancing",
  eventbridge: "AmazonEventBridge", fargate: "AWSFargate", glue: "AWSGlue", iam: "AWSIdentityandAccessManagement",
  kinesis: "AmazonKinesis", kms: "AWSKeyManagementService", lambda: "AWSLambda", msk: "AmazonManagedStreamingforApacheKafka",
  mq: "AmazonMQ", opensearch: "AmazonOpenSearchService", rds: "AmazonRDS", redshift: "AmazonRedshift", route53: "AmazonRoute53",
  s3: "AmazonSimpleStorageService", "secrets-manager": "AWSSecretsManager", ses: "AmazonSimpleEmailService",
  sns: "AmazonSimpleNotificationService", sqs: "AmazonSimpleQueueService", "step-functions": "AWSStepFunctions",
  "systems-manager": "AWSSystemsManager", vpc: "AmazonVirtualPrivateCloud", waf: "AWSWAF",
};
const GCP = {
  "compute-engine": "computeengine-512-color-rgb", "cloud-run": "cloudrun-512-color-rgb", gke: "gke-512-color",
  "cloud-storage": "cloud-storage-512-color", "cloud-sql": "cloudsql-512-color", spanner: "cloudspanner-512-color",
  alloydb: "alloydb-512-color", bigquery: "bigquery-512-color", "vertex-ai": "vertexai-512-color", apigee: "apigee-512-color-rgb",
  networking: "networking-512-color-rgb", databases: "databases-512-color", storage: "storage-512-color",
  serverless: "serverlesscomputing-512-color", integration: "integrationservices-512-color", analytics: "dataanalytics-512-color",
  security: "securityidentity-512-color", observability: "observability-512-color", devops: "devops-512-color", containers: "containers-512-color",
};
const AZURE = {
  functions: "FunctionAppsCompute", "app-service": "AppServicesCompute", vm: "VirtualMachine", storage: "StorageAccounts",
  "sql-database": "SQLDatabase", "cosmos-db": "AzureCosmosDBDatabases", postgresql: "AzureDatabasePostgreSQLServer",
  mysql: "AzureDatabaseMySQLServer", redis: "CacheRedis", "service-bus": "AzureServiceBus", "event-hubs": "EventHubsAnalytics",
  "event-grid": "EventGridTopics", "api-management": "APIManagementServicesIntegration", "load-balancer": "LoadBalancers",
  "application-gateway": "ApplicationGateways", vnet: "VirtualNetworks", subnet: "Subnet", aks: "KubernetesServicesContainers",
  "container-instances": "ContainerInstancesContainers", "container-registry": "ContainerRegistries",
  "container-apps": "ContainerAppsEnvironments", "key-vault": "KeyVaults", "logic-apps": "LogicAppsIntegration",
  "front-door": "FrontDoorAndCDNProfilesNetworking", cdn: "CDNProfilesNetworking", dns: "DNSZones", monitor: "MonitorMonitor",
  "app-insights": "ApplicationInsightsMonitor", "resource-group": "ResourceGroups", openai: "AzureOpenAI",
  "static-web-apps": "StaticApps", "log-analytics": "LogAnalyticsWorkspacesMonitor", firewall: "Firewalls",
};
const K8S = {
  pod: "pod", deployment: "deploy", statefulset: "sts", daemonset: "ds", job: "job", cronjob: "cronjob", service: "svc",
  ingress: "ing", configmap: "cm", secret: "secret", pvc: "pvc", pv: "pv", hpa: "hpa", namespace: "ns", serviceaccount: "sa",
};

/** Strip editor metadata and make ids and class names unique to this icon. */
function normalise(name, svg, fallbackViewBox) {
  svg = svg
    .replace(/<\?xml[\s\S]*?\?>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/g, "")
    .replace(/<(metadata|title|desc)\b[\s\S]*?<\/\1>|<(metadata|title|desc|sodipodi:namedview)\b[^>]*\/>/g, "")
    .replace(/<sodipodi:namedview\b[\s\S]*?<\/sodipodi:namedview>/g, "");
  const open = /<svg\b[^>]*>/.exec(svg);
  const viewBox = /viewBox="([^"]+)"/.exec(open[0])?.[1] ?? fallbackViewBox;
  if (!viewBox) throw new Error(`${name} has no viewBox`);
  let body = svg.slice(open.index + open[0].length, svg.lastIndexOf("</svg>"));
  body = body
    .replace(/\s(?:inkscape|sodipodi|xmlns)(?::[\w-]+)?="[^"]*"/g, "")
    .replace(/\sid="([^"]+)"/g, ` id="${name}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${name}-$1)`)
    .replace(/((?:xlink:)?href)="#([^"]+)"/g, `$1="#${name}-$2"`)
    .replace(/class="([^"]+)"/g, (_, c) => `class="${c.split(/\s+/).map((x) => `${name}-${x}`).join(" ")}"`)
    .replace(/<style\b[^>]*>([\s\S]*?)<\/style>/g, (_, css) => `<style>${css.replace(/\.([A-Za-z_][\w-]*)(?=[^{}]*\{)/g, `.${name}-$1`)}</style>`)
    .replace(/>\s+</g, "><")
    .replace(/\s+/g, " ")
    .trim();
  if (/<script|<foreignObject|\son\w+=/i.test(body)) throw new Error(`${name} contains active content`);
  return { viewBox, body };
}

// The Azure package is published for bundlers only.
const { outputFiles } = await build({
  stdin: { contents: `export * from "${path.join(modules, "@threeveloper/azure-react-icons/dist/index.js")}"`, resolveDir: root },
  bundle: true, format: "cjs", platform: "node", write: false, external: ["react", "react/jsx-runtime"], logLevel: "error",
});
const azureModule = { exports: {} };
const { createRequire } = await import("node:module");
new Function("module", "exports", "require", outputFiles[0].text)(azureModule, azureModule.exports, createRequire(import.meta.url));

const icons = {};
const add = (name, svg, viewBox) => (icons[name] = normalise(name, svg, viewBox));
for (const [key, file] of Object.entries(AWS)) add(`aws-${key}`, read("aws-icons/icons/architecture-service", `${file}.svg`));
for (const [key, file] of Object.entries(GCP)) add(`gcp-${key}`, read("gcp-icons/dist/icons", `${file}.svg`));
for (const [key, component] of Object.entries(AZURE)) {
  const Icon = azureModule.exports[component];
  if (typeof Icon !== "function") throw new Error(`Azure icon ${component} is missing`);
  // The package drops the viewBox; Microsoft draws the set on an 18px grid.
  add(`azure-${key}`, renderToStaticMarkup(createElement(Icon, { size: "18" })), "0 0 18 18");
}
for (const [key, file] of Object.entries(K8S)) add(`k8s-${key}`, read("kubernetes-icons/k8s-community/icons/svg/resources/unlabeled", `${file}.svg`));

const out = path.join(root, "src/data/cloud-icons.generated.json");
writeFileSync(out, JSON.stringify(icons) + "\n");
console.log(`${Object.keys(icons).length} icons, ${Math.round(readFileSync(out).length / 1024)} KB`);

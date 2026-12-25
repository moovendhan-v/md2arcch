export const TEMPLATE_GROUPS = ["AWS", "Azure", "Google Cloud", "Kubernetes", "General"] as const;

export interface Template {
  id: string;
  name: string;
  group: (typeof TEMPLATE_GROUPS)[number];
  about: string;
  source: string;
}

/** The first one is the diagram a new visitor starts with. */
export const TEMPLATES: Template[] = [
  {
    id: "aws-web-app",
    name: "Three-tier web app",
    group: "AWS",
    about: "Load balancer, app servers and a database in a VPC",
    source: `diagram architecture
title Three-tier web app
direction right

users "Users" [icon: users]
dns "Route 53" [icon: aws-route53]

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  cdn "CloudFront" [icon: aws-cloudfront]
  assets "Static assets" [icon: aws-s3]
  group vpc "VPC" [icon: aws-vpc, color: #8b5cf6] {
    group public "Public subnet" [icon: web, color: #22c55e] {
      alb "Load Balancer" [icon: aws-elb]
    }
    group private "Private subnet" [icon: lock, color: #0ea5e9] {
      app "App servers" [icon: aws-ec2]
      cache "ElastiCache" [icon: aws-elasticache]
      db "RDS" [icon: aws-rds]
    }
  }
}

users -> dns
users -> cdn : HTTPS
cdn -> assets
cdn -> alb
alb -> app
app -> cache
app -> db
`,
  },
  {
    id: "aws-serverless",
    name: "Serverless API",
    group: "AWS",
    about: "API Gateway, Lambda and DynamoDB, with emails sent in the background",
    source: `diagram architecture
title Serverless API
direction right

app "Web app" [icon: web]

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  api "API Gateway" [icon: aws-api-gateway]
  auth "Cognito" [icon: aws-cognito]
  orders "Orders" [icon: aws-lambda]
  table "Orders table" [icon: aws-dynamodb]
  events "Order events" [icon: aws-sqs]
  mailer "Mailer" [icon: aws-lambda]
  ses "SES" [icon: aws-ses]
}

app -> api : HTTPS
api -> auth : verify
api -> orders
orders -> table
orders --> events : order.created
events --> mailer
mailer -> ses
`,
  },
  {
    id: "aws-containers",
    name: "Containers on Fargate",
    group: "AWS",
    about: "Two ECS services behind a load balancer, with a queue and Aurora",
    source: `diagram architecture
title Containers on Fargate
direction right

users "Users" [icon: users]

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  waf "WAF" [icon: aws-waf]
  registry "ECR" [icon: aws-ecr]
  jobs "Jobs" [icon: aws-sqs]
  logs "CloudWatch" [icon: aws-cloudwatch]
  group vpc "VPC" [icon: aws-vpc, color: #8b5cf6] {
    group public "Public subnet" [icon: web, color: #22c55e] {
      alb "Load Balancer" [icon: aws-elb]
    }
    group private "Private subnet" [icon: lock, color: #0ea5e9] {
      api "API service" [icon: aws-fargate]
      worker "Worker" [icon: aws-fargate]
      db "Aurora" [icon: aws-aurora]
    }
  }
}

users -> waf : HTTPS
waf -> alb
alb -> api
api -> db
api --> jobs : enqueue
jobs --> worker
worker -> db
registry --> api : image
worker --> logs
`,
  },
  {
    id: "aws-eks",
    name: "EKS platform",
    group: "AWS",
    about: "A Kubernetes cluster with managed data services beside it",
    source: `diagram architecture
title EKS platform
direction right

users "Users" [icon: users]

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  alb "Load Balancer" [icon: aws-elb]
  group cluster "EKS cluster" [icon: aws-eks, color: #326ce5] {
    ingress "Ingress" [icon: k8s-ingress]
    group shop "shop" [icon: k8s-namespace, color: #0ea5e9] {
      web "Web" [icon: k8s-deployment]
      orders "Orders" [icon: k8s-deployment]
      catalog "Catalog" [icon: k8s-deployment]
    }
  }
  db "Aurora" [icon: aws-aurora]
  search "OpenSearch" [icon: aws-opensearch]
  events "MSK" [icon: aws-msk]
}

users -> alb : HTTPS
alb -> ingress
ingress -> web
web -> orders
web -> catalog
orders -> db
orders --> events : order.placed
catalog -> search
`,
  },
  {
    id: "aws-events",
    name: "Event-driven services",
    group: "AWS",
    about: "One event bus, many listeners, and a queue for failures",
    source: `diagram architecture
title Event-driven services
direction right

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  orders "Orders" [icon: aws-lambda]
  payments "Payments" [icon: aws-lambda]
  bus "EventBridge" [icon: aws-eventbridge]
  stock "Stock queue" [icon: aws-sqs]
  notify "Notifications" [icon: aws-sns]
  flow "Refund flow" [icon: aws-step-functions]
  stockfn "Update stock" [icon: aws-lambda]
  table "Inventory" [icon: aws-dynamodb]
  failed "Failed messages" [icon: aws-sqs, color: #ef4444]
}
email "Email" [icon: mail]

orders --> bus : order.placed
payments --> bus : payment.failed
bus --> stock
bus --> notify
bus --> flow
stock --> stockfn
stockfn -> table
stockfn --> failed : after 3 tries
notify -> email
`,
  },
  {
    id: "aws-data",
    name: "Data lake",
    group: "AWS",
    about: "Streams and files into S3, queried with Athena and Redshift",
    source: `diagram architecture
title Data lake
direction right

apps "Apps" [icon: services]
files "Partner files" [icon: file]

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  stream "Kinesis" [icon: aws-kinesis]
  group lake "Data lake" [icon: storage, color: #22c55e] {
    raw "Raw" [icon: aws-s3]
    etl "Glue" [icon: aws-glue]
    clean "Curated" [icon: aws-s3]
  }
  athena "Athena" [icon: aws-athena]
  warehouse "Redshift" [icon: aws-redshift]
}
team "Analysts" [icon: users]

apps --> stream : events
stream --> raw
files -> raw
raw -> etl
etl -> clean
clean -> athena
clean -> warehouse
athena -> team
warehouse -> team
`,
  },
  {
    id: "aws-rag",
    name: "AI assistant (RAG)",
    group: "AWS",
    about: "Answers from your own documents with Bedrock and OpenSearch",
    source: `diagram architecture
title AI assistant over your documents
direction right

user "User" [icon: user]

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  api "API Gateway" [icon: aws-api-gateway]
  chat "Chat" [icon: aws-lambda]
  history "Chat history" [icon: aws-dynamodb]
  model "Bedrock" [icon: aws-bedrock]
  vectors "Vector search" [icon: aws-opensearch]
  group ingest "Ingestion" [icon: workflow, color: #22c55e] {
    docs "Documents" [icon: aws-s3]
    index "Split and embed" [icon: aws-lambda]
  }
}

user -> api : question
api -> chat
chat -> history
chat -> vectors : find passages
chat -> model : prompt
docs --> index : on upload
index -> vectors
`,
  },
  {
    id: "azure-web-app",
    name: "Web app",
    group: "Azure",
    about: "Front Door, App Service and SQL, with secrets in Key Vault",
    source: `diagram architecture
title Azure web app
direction right

users "Users" [icon: users]

group azure "Azure" [icon: cloud, color: #0078d4] {
  door "Front Door" [icon: azure-front-door]
  files "Storage Account" [icon: azure-storage]
  group vnet "Virtual network" [icon: azure-vnet, color: #0ea5e9] {
    app "App Service" [icon: azure-app-service]
    cache "Cache for Redis" [icon: azure-redis]
    db "SQL Database" [icon: azure-sql-database]
  }
  vault "Key Vault" [icon: azure-key-vault]
  insights "Application Insights" [icon: azure-app-insights]
}

users -> door : HTTPS
door -> files : static files
door -> app
app -> cache
app -> db
app -> vault : secrets
app --> insights
`,
  },
  {
    id: "azure-aks",
    name: "Microservices on AKS",
    group: "Azure",
    about: "An AKS cluster with Service Bus, Cosmos DB and API Management",
    source: `diagram architecture
title Microservices on AKS
direction right

clients "Clients" [icon: users]

group azure "Azure" [icon: cloud, color: #0078d4] {
  apim "API Management" [icon: azure-api-management]
  registry "Container Registry" [icon: azure-container-registry]
  group vnet "Virtual network" [icon: azure-vnet, color: #0ea5e9] {
    gateway "Application Gateway" [icon: azure-application-gateway]
    group aks "AKS cluster" [icon: azure-aks, color: #326ce5] {
      orders "Orders" [icon: k8s-deployment]
      billing "Billing" [icon: k8s-deployment]
    }
  }
  bus "Service Bus" [icon: azure-service-bus]
  cosmos "Cosmos DB" [icon: azure-cosmos-db]
  sql "SQL Database" [icon: azure-sql-database]
}

clients -> apim : HTTPS
apim -> gateway
gateway -> orders
gateway -> billing
orders -> cosmos
orders --> bus : order.placed
bus --> billing
billing -> sql
registry --> orders : image
`,
  },
  {
    id: "azure-events",
    name: "Event processing",
    group: "Azure",
    about: "Event Hubs into Functions, stored in Cosmos DB and watched live",
    source: `diagram architecture
title Event processing
direction right

devices "Devices" [icon: mobile]

group azure "Azure" [icon: cloud, color: #0078d4] {
  hubs "Event Hubs" [icon: azure-event-hubs]
  fn "Process events" [icon: azure-functions]
  cosmos "Cosmos DB" [icon: azure-cosmos-db]
  archive "Archive" [icon: azure-storage]
  alerts "Logic Apps" [icon: azure-logic-apps]
  monitor "Monitor" [icon: azure-monitor]
}
ops "On call" [icon: users]

devices --> hubs : telemetry
hubs --> fn
hubs --> archive : capture
fn -> cosmos
fn --> alerts : too hot
fn --> monitor
alerts -> ops
`,
  },
  {
    id: "gcp-cloud-run",
    name: "Cloud Run web app",
    group: "Google Cloud",
    about: "A container app with Cloud SQL, storage and background tasks",
    source: `diagram architecture
title Cloud Run web app
direction right

users "Users" [icon: users]

group gcp "Google Cloud" [icon: cloud, color: #4285f4] {
  lb "Load Balancing" [icon: gcp-networking]
  assets "Cloud Storage" [icon: gcp-cloud-storage]
  web "Web" [icon: gcp-cloud-run]
  api "API" [icon: gcp-cloud-run]
  db "Cloud SQL" [icon: gcp-cloud-sql]
  topic "Pub/Sub" [icon: gcp-integration]
  worker "Worker" [icon: gcp-cloud-run]
}

users -> lb : HTTPS
lb -> assets
lb -> web
web -> api
api -> db
api --> topic : publish
topic --> worker
worker -> db
`,
  },
  {
    id: "gcp-data",
    name: "Streaming analytics",
    group: "Google Cloud",
    about: "Pub/Sub and Dataflow into BigQuery, with a model on top",
    source: `diagram architecture
title Streaming analytics
direction right

apps "Apps" [icon: mobile]

group gcp "Google Cloud" [icon: cloud, color: #4285f4] {
  topic "Pub/Sub" [icon: gcp-integration]
  flow "Dataflow" [icon: gcp-analytics]
  lake "Raw events" [icon: gcp-cloud-storage]
  warehouse "BigQuery" [icon: gcp-bigquery]
  model "Vertex AI" [icon: gcp-vertex-ai]
  api "Predictions API" [icon: gcp-cloud-run]
}

apps --> topic : events
topic --> flow
flow -> lake
flow -> warehouse
warehouse -> model : train
model -> api
api -> apps
`,
  },
  {
    id: "k8s-app",
    name: "App on Kubernetes",
    group: "Kubernetes",
    about: "Ingress, services, deployments and a database with its volume",
    source: `diagram architecture
title App on Kubernetes
direction right

users "Users" [icon: users]

group cluster "Cluster" [icon: kubernetes, color: #326ce5] {
  ingress "Ingress" [icon: k8s-ingress]
  group app "app" [icon: k8s-namespace, color: #0ea5e9] {
    websvc "web" [icon: k8s-service]
    web "web" [icon: k8s-deployment]
    apisvc "api" [icon: k8s-service]
    api "api" [icon: k8s-deployment]
    scaler "Autoscaler" [icon: k8s-hpa]
    config "Settings" [icon: k8s-configmap]
  }
  group data "data" [icon: k8s-namespace, color: #22c55e] {
    db "postgres" [icon: k8s-statefulset]
    disk "Volume" [icon: k8s-pvc]
  }
}

users -> ingress : HTTPS
ingress -> websvc -> web
ingress -> apisvc -> api
web -> apisvc
api -> db
db -> disk
scaler --> api : scales
config --> api
`,
  },
  {
    id: "k8s-gitops",
    name: "GitOps delivery",
    group: "Kubernetes",
    about: "From a merge to a running release, without touching the cluster",
    source: `diagram architecture
title GitOps delivery
direction right

dev "Developer" [icon: user]
repo "App repository" [icon: github]
ci "Build and test" [icon: githubactions]
registry "Image registry" [icon: docker]
config "Config repository" [icon: github]

group cluster "Cluster" [icon: kubernetes, color: #326ce5] {
  sync "Argo CD" [icon: workflow]
  app "App" [icon: k8s-deployment]
  metrics "Monitoring" [icon: k8s-daemonset]
}

dev -> repo : merge
repo -> ci
ci -> registry : push image
ci -> config : new tag
sync -> config : watch
sync -> app : apply
registry --> app : pull
metrics --> app
`,
  },
  {
    id: "architecture",
    name: "Web platform",
    group: "General",
    about: "A product on your own stack, without a cloud vendor",
    source: `diagram architecture
title Web platform
direction down

user "Users" [icon: users]

group edge "Edge" {
  cdn "CDN" [icon: cloudflare]
}

group app "Application" [color: #6366f1] {
  web "Web app" [icon: nextjs]
  api "API" [icon: nodejs]
  worker "Worker" [icon: function]
}

group data "Data" {
  db "PostgreSQL" [icon: postgres, shape: cylinder]
  cache "Redis" [icon: redis, shape: cylinder]
  queue "Jobs" [icon: queue]
}

user -> cdn : HTTPS
cdn -> web -> api
api -> db
api <-> cache
api --> queue : enqueue
queue --> worker
worker -> db
`,
  },
  {
    id: "flowchart",
    name: "Flowchart",
    group: "General",
    about: "Steps, decisions and loops",
    source: `diagram flowchart
title Pull request flow
direction down

start "Open pull request" [shape: pill, icon: github]
ci "Run CI" [icon: githubactions]
ok "Checks pass?" [shape: diamond]
review "Code review"
fix "Push a fix"
merge "Merge and deploy" [shape: pill]

start -> ci -> ok
ok -> review : yes
ok -> fix : no
fix -> ci
review -> merge : approved
`,
  },
  {
    id: "erd",
    name: "Database schema",
    group: "General",
    about: "Tables, columns and how they relate",
    source: `diagram erd
title Blog

entity users "users" {
  id uuid pk
  email text unique
  name text
}

entity posts "posts" {
  id uuid pk
  author_id uuid
  title text
}

entity comments "comments" {
  id uuid pk
  post_id uuid
  author_id uuid
  body text
}

posts -> users : author_id
comments -> posts : post_id
comments -> users : author_id
`,
  },
  {
    id: "sequence",
    name: "Sequence",
    group: "General",
    about: "Who calls whom, in order",
    source: `diagram sequence
title GitHub sign-in

browser "Browser" [icon: web]
app "md2arch" [icon: nextjs]
gh "GitHub" [icon: github]

browser -> app : Sign in
app --> browser : redirect with state
browser -> gh : authorize
gh --> browser : code
browser -> app : callback
app -> gh : exchange code
gh --> app : access token
app --> browser : session cookie
`,
  },
];

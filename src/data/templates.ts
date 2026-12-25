export const TEMPLATE_GROUPS = ["AWS", "Azure", "Google Cloud", "Kubernetes", "Workflows", "Documents", "General"] as const;

export interface Template {
  id: string;
  name: string;
  group: (typeof TEMPLATE_GROUPS)[number];
  about: string;
  source: string;
  /** A whole file: text with diagrams in it. */
  document?: string;
}

const SHOP = `diagram architecture
direction right

group store "Customers" [icon: users] {
  shopper "Shoppers | Web and mobile app" [icon: users]
  staff "Store staff | Back office" [icon: user]
}

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  cdn "CloudFront | Cached pages" [icon: aws-cloudfront]
  login "Cognito | Sign-in and MFA" [icon: aws-cognito]
  assets "S3 | Product pictures" [icon: aws-s3]
  group vpc "VPC / Two AZs" [icon: aws-vpc, color: #8b5cf6] {
    group public "Public subnets" [color: #22c55e] {
      alb "Load Balancer | Path-based routing" [icon: aws-elb]
    }
    group private "Private subnets" [color: #0ea5e9] {
      api "Shop API | Orders and stock" [icon: aws-fargate]
      admin "Admin API | Prices and refunds" [icon: aws-fargate]
      db "Aurora | PostgreSQL, Multi-AZ" [icon: aws-aurora]
    }
  }
  bus "EventBridge | Order events" [icon: aws-eventbridge]
  mail "SES | Order emails" [icon: aws-ses]
}

shopper -> cdn : HTTPS [color: #7c3aed]
shopper -> login : Sign in [color: #7c3aed]
cdn -> assets [color: #7c3aed]
cdn -> alb : /api [color: #2563eb]
staff -> alb : HTTPS [color: #2563eb]
alb -> api [color: #2563eb]
alb -> admin [color: #2563eb]
api -> db [color: #2563eb]
admin -> db [color: #2563eb]
api --> bus : OrderCreated [color: #0f766e]
bus --> mail [color: #0f766e]
`;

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

1. users -> dns
2. users -> cdn : HTTPS
3a. cdn -> assets
3b. cdn -> alb
4. alb -> app
5a. app -> cache
5b. app -> db
`,
  },
  {
    id: "shop-document",
    name: "Architecture on one page",
    group: "Documents",
    about: "Text, a diagram, one row per workflow, and the facts at the bottom",
    source: SHOP,
    document: `# Web shop on AWS

Proposed architecture / eu-west-1 | One page | For review

## Overview

Shoppers reach the shop through **CloudFront**. Everything that changes data goes through the load balancer to two small services that share one database.

\`\`\`arch
${SHOP}\`\`\`

## Workflows

\`\`\`flows
# Web access [color: #4f46e5]
Browser | Shop and back office | Shoppers and staff
-> CloudFront [icon: aws-cloudfront] | Route 53 for DNS | Edge delivery
-> Amazon S3 [icon: aws-s3] | Pages and pictures | Private origin

# Place an order [color: #1d63b0]
Shop page | Cart and address | Signed-in shopper
-> Load Balancer [icon: aws-elb] | Forwards to private tasks | HTTPS 443
-> Shop API [icon: aws-fargate] | Checks stock and price | ECS on Fargate
-> Aurora [icon: aws-aurora] | Saves the order | PostgreSQL

# After the order [color: #0f766e]
Shop API [icon: aws-fargate] | Sends OrderCreated | Event
--> EventBridge [icon: aws-eventbridge] | Routes to who needs it | Event bus
--> Amazon SES [icon: aws-ses] | Confirms the order | Email

# Delivery [color: #9a4f12]
GitHub [icon: github] | App and infrastructure code | Source control
-> CodeBuild [icon: aws-codebuild] | Test and build images | Every merge
-> Amazon ECR [icon: aws-ecr] | Stores the images | Registry
-> Fargate [icon: aws-fargate] | Rolls out without downtime | Deployment
\`\`\`

\`\`\`columns
# Network
- Two Availability Zones
- Private subnets for apps and data
- NAT and VPC endpoints

# Security
- IAM roles per service
- Secrets Manager and KMS
- WAF in front of CloudFront

# Operations
- CloudWatch logs and alarms
- Daily database backups
- Terraform for everything
\`\`\`
`,
  },
  {
    id: "aws-event-driven",
    name: "Event-driven orders",
    group: "AWS",
    about: "One event, three services that react to it",
    source: `diagram architecture
title AWS Event-Driven Architecture
direction right

group aws "AWS Cloud" [icon: cloud] {
  gateway "Amazon API Gateway" [icon: aws-api-gateway]
  create "AWS Lambda | Create order" [icon: aws-lambda]
  bus "Amazon EventBridge" [icon: aws-eventbridge]
  stock "AWS Lambda | Update inventory" [icon: aws-lambda]
  notify "Amazon SNS | Notify subscribers" [icon: aws-sns]
  stream "Amazon Kinesis | Stream order data" [icon: aws-kinesis]
}

gateway -> create
create -> bus : OrderCreated
bus -> stock
bus -> notify
bus -> stream
`,
  },
  {
    id: "aws-bulk-notifications",
    name: "Bulk notifications",
    group: "AWS",
    about: "Send email, SMS and push to a long list, with a queue for what fails",
    source: `diagram architecture
title AWS Bulk Notification Service
direction right

group aws "AWS Cloud" [icon: cloud] {
  list "Amazon S3 | Recipient CSV" [icon: aws-s3]
  split "AWS Lambda | Queue recipients" [icon: aws-lambda]
  queue "Amazon SQS | Delivery queue" [icon: aws-sqs]
  send "AWS Lambda | Send messages" [icon: aws-lambda]
  email "Amazon SES | Email" [icon: aws-ses]
  sms "Amazon SNS | SMS" [icon: aws-sns]
  push "Amazon SNS | Mobile push" [icon: aws-sns]
  dead "Dead-letter queue" [icon: aws-sqs]
}

list -> split -> queue -> send
send -> email
send -> sms
send -> push
queue --> dead : After retries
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

1. app -> api : HTTPS
2a. api -> auth : verify
2b. api -> orders
3a. orders -> table
3b. orders --> events : order.created
4. events --> mailer
5. mailer -> ses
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

1. users -> waf : HTTPS
2. waf -> alb
3. alb -> api
4a. api -> db
4b. api --> jobs : enqueue
5. jobs --> worker
6. worker -> db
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

1. users -> alb : HTTPS
2. alb -> ingress
3. ingress -> web
4a. web -> orders
4b. web -> catalog
5a. orders -> db
5b. orders --> events : order.placed
5c. catalog -> search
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

1a. orders --> bus : order.placed
1b. payments --> bus : payment.failed
2a. bus --> stock
2b. bus --> notify
2c. bus --> flow
3a. stock --> stockfn
4a. stockfn -> table
4b. stockfn --> failed : after 3 tries
3b. notify -> email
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

1. user -> api : question
2. api -> chat
3. chat -> history
4. chat -> vectors : find passages
5. chat -> model : prompt
6. docs --> index : on upload
7. index -> vectors
`,
  },
  {
    id: "aws-static-site",
    name: "Static site with CI/CD",
    group: "AWS",
    about: "A site on S3 and CloudFront, built and published on every push",
    source: `diagram architecture
title Static site with CI/CD
direction right

dev "Developer" [icon: user]
repo "GitHub" [icon: github]
visitors "Visitors" [icon: users]

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  group delivery "Delivery" [icon: workflow, color: #6366f1] {
    pipeline "CodePipeline" [icon: aws-codepipeline]
    build "CodeBuild" [icon: aws-codebuild]
  }
  group hosting "Hosting" [icon: web, color: #22c55e] {
    dns "Route 53" [icon: aws-route53]
    waf "WAF" [icon: aws-waf]
    cdn "CloudFront" [icon: aws-cloudfront]
    cert "Certificate" [icon: aws-certificate]
    site "Site bucket" [icon: aws-s3]
  }
}

dev -> repo : push
repo -> pipeline
pipeline -> build
build -> site : publish
build --> cdn : invalidate
visitors -> dns
dns -> waf
waf -> cdn
cert --> cdn : TLS
cdn -> site
`,
  },
  {
    id: "aws-multi-region",
    name: "Multi-region failover",
    group: "AWS",
    about: "Two regions with a replicated database and DNS failover",
    source: `diagram architecture
title Multi-region failover
direction right

users "Users" [icon: users]
dns "Route 53" [icon: aws-route53]

group primary "Primary: us-east-1" [icon: cloud, color: #22c55e] {
  alb1 "Load Balancer" [icon: aws-elb]
  app1 "App" [icon: aws-ecs]
  db1 "Aurora writer" [icon: aws-aurora]
  files1 "Files" [icon: aws-s3]
}

group standby "Standby: eu-west-1" [icon: cloud, color: #f59e0b] {
  alb2 "Load Balancer" [icon: aws-elb]
  app2 "App" [icon: aws-ecs]
  db2 "Aurora replica" [icon: aws-aurora]
  files2 "Files" [icon: aws-s3]
}

users -> dns
dns -> alb1 : healthy
dns --> alb2 : failover
alb1 -> app1
app1 -> db1
app1 -> files1
alb2 -> app2
app2 -> db2
app2 -> files2
db1 --> db2 : replicate
files1 --> files2 : replicate
`,
  },
  {
    id: "aws-order-pipeline",
    name: "Order processing pipeline",
    group: "AWS",
    about: "Step Functions run payment, stock and shipping, with alerts on failure",
    source: `diagram architecture
title Order processing pipeline
direction right

shop "Shop" [icon: web]
stripe "Stripe" [icon: stripe]

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  api "API Gateway" [icon: aws-api-gateway]
  flow "Order workflow" [icon: aws-step-functions]
  group steps "Steps" [icon: function, color: #ec4899] {
    pay "Take payment" [icon: aws-lambda]
    stock "Reserve stock" [icon: aws-lambda]
    ship "Book shipping" [icon: aws-lambda]
  }
  orders "Orders" [icon: aws-dynamodb]
  failed "Failed orders" [icon: aws-sqs]
  alerts "Alerts" [icon: aws-sns]
}

1. shop -> api : POST /orders
2. api -> flow : start
3a. flow -> pay
3b. flow -> stock
3c. flow -> ship
4a. pay -> stripe
4b. stock -> orders
4c. ship -> orders
flow --> failed : on failure
failed --> alerts
`,
  },
  {
    id: "aws-observability",
    name: "Monitoring and alerting",
    group: "AWS",
    about: "Logs, metrics and an audit trail, with alerts to the team on call",
    source: `diagram architecture
title Monitoring and alerting
direction right

group workloads "Workloads" [icon: services, color: #0ea5e9] {
  ecs "Services" [icon: aws-ecs]
  fn "Functions" [icon: aws-lambda]
  db "RDS" [icon: aws-rds]
}

group observe "Observability" [icon: cloud, color: #f59e0b] {
  metrics "CloudWatch" [icon: aws-cloudwatch]
  trail "CloudTrail" [icon: aws-cloudtrail]
  archive "Log archive" [icon: aws-s3]
  search "OpenSearch" [icon: aws-opensearch]
  rules "EventBridge" [icon: aws-eventbridge]
  topic "Alarms" [icon: aws-sns]
}

oncall "On call" [icon: mobile]
analyst "Security team" [icon: shield]

ecs --> metrics : logs
fn --> metrics : logs
db --> metrics : metrics
workloads --> trail : API calls
metrics --> search : stream
trail --> archive
trail --> rules
metrics --> topic : alarm
rules --> topic
topic --> oncall
analyst -> search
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

1. users -> door : HTTPS
2a. door -> files : static files
2b. door -> app
3a. app -> cache
3b. app -> db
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

1. clients -> apim : HTTPS
2. apim -> gateway
3a. gateway -> orders
3b. gateway -> billing
4a. orders -> cosmos
4b. orders --> bus : order.placed
5. bus --> billing
4c. billing -> sql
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

1. devices --> hubs : telemetry
2a. hubs --> fn
2b. hubs --> archive : capture
3a. fn -> cosmos
3b. fn --> alerts : too hot
fn --> monitor
alerts -> ops
`,
  },
  {
    id: "azure-openai-rag",
    name: "AI assistant with your documents",
    group: "Azure",
    about: "Azure OpenAI answers from documents that are indexed as they arrive",
    source: `diagram architecture
title AI assistant with your documents
direction right

users "Staff" [icon: users]

group azure "Azure" [icon: cloud, color: #0078d4] {
  web "Chat app" [icon: azure-static-web-apps]
  apim "API Management" [icon: azure-api-management]
  chat "Chat API" [icon: azure-container-apps]
  llm "Azure OpenAI" [icon: azure-openai]
  vectors "Vectors" [icon: azure-cosmos-db]
  group ingest "Ingestion" [icon: workflow, color: #8b5cf6] {
    docs "Documents" [icon: azure-storage]
    events "Event Grid" [icon: azure-event-grid]
    index "Index documents" [icon: azure-functions]
  }
  vault "Key Vault" [icon: azure-key-vault]
}

1. users -> web
2. web -> apim
3. apim -> chat
4. chat -> vectors : search
5. chat -> llm : prompt
chat -> vault : secrets
6. docs --> events : new file
7. events --> index
8a. index -> llm : embed
8b. index -> vectors
`,
  },
  {
    id: "azure-hub-spoke",
    name: "Hub and spoke network",
    group: "Azure",
    about: "A shared firewall in the hub, with separate production and test networks",
    source: `diagram architecture
title Hub and spoke network
direction right

internet "Internet" [icon: web]
office "Office" [icon: network]

group hub "Hub network" [icon: azure-vnet, color: #0078d4] {
  firewall "Firewall" [icon: azure-firewall]
  dns "Private DNS" [icon: azure-dns]
  logs "Log Analytics" [icon: azure-log-analytics]
}

group prod "Production" [icon: azure-vnet, color: #22c55e] {
  gateway "Application Gateway" [icon: azure-application-gateway]
  aks "AKS" [icon: azure-aks]
  sql "SQL Database" [icon: azure-sql-database]
}

group test "Test" [icon: azure-vnet, color: #f59e0b] {
  vm "Test VMs" [icon: azure-vm]
  testdb "Test database" [icon: azure-postgresql]
}

internet -> firewall
office -> firewall : VPN
firewall -> gateway
gateway -> aks
aks -> sql
firewall -> vm
vm -> testdb
firewall -> dns
firewall --> logs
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

1. users -> lb : HTTPS
2a. lb -> assets
2b. lb -> web
3. web -> api
4a. api -> db
4b. api --> topic : publish
5. topic --> worker
6. worker -> db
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

1. apps --> topic : events
2. topic --> flow
3a. flow -> lake
3b. flow -> warehouse
4. warehouse -> model : train
5. model -> api
6. api -> apps
`,
  },
  {
    id: "gcp-gke",
    name: "Microservices on GKE",
    group: "Google Cloud",
    about: "Services in a cluster with Cloud SQL, storage and deliveries from CI",
    source: `diagram architecture
title Microservices on GKE
direction right

users "Users" [icon: users]
repo "GitHub Actions" [icon: githubactions]

group gcp "Google Cloud" [icon: gcp, color: #4285f4] {
  lb "Load Balancing" [icon: gcp-networking]
  registry "Artifact Registry" [icon: gcp-containers]
  group cluster "GKE cluster" [icon: gcp-gke, color: #22c55e] {
    web "Web" [icon: k8s-deployment]
    catalog "Catalog" [icon: k8s-deployment]
    orders "Orders" [icon: k8s-deployment]
  }
  sql "Cloud SQL" [icon: gcp-cloud-sql]
  media "Media" [icon: gcp-cloud-storage]
  ops "Observability" [icon: gcp-observability]
}

1. users -> lb
2. lb -> web
3a. web -> catalog
3b. web -> orders
4a. catalog -> media
4b. catalog -> sql
4c. orders -> sql
repo -> registry : push image
registry --> cluster : deploy
cluster --> ops : logs, metrics
`,
  },
  {
    id: "gcp-ml",
    name: "Machine learning pipeline",
    group: "Google Cloud",
    about: "Train on BigQuery with Vertex AI and serve predictions from Cloud Run",
    source: `diagram architecture
title Machine learning pipeline
direction right

sources "App data" [icon: database]
client "Client app" [icon: mobile]

group gcp "Google Cloud" [icon: gcp, color: #4285f4] {
  group training "Training" [icon: ai, color: #8b5cf6] {
    raw "Raw data" [icon: gcp-cloud-storage]
    warehouse "BigQuery" [icon: gcp-bigquery]
    train "Vertex AI training" [icon: gcp-vertex-ai]
    models "Models" [icon: gcp-cloud-storage]
  }
  group serving "Serving" [icon: web, color: #22c55e] {
    api "Prediction API" [icon: gcp-cloud-run]
    endpoint "Vertex AI endpoint" [icon: gcp-vertex-ai]
  }
}

1. sources --> raw : daily export
2. raw -> warehouse
3. warehouse -> train : features
4. train -> models
5. models --> endpoint : deploy
6. client -> api
7a. api -> endpoint
7b. api --> warehouse : feedback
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
    id: "k8s-observability",
    name: "Metrics and logs",
    group: "Kubernetes",
    about: "Collectors on every node, with storage, dashboards and alerts",
    source: `diagram architecture
title Metrics and logs
direction right

engineer "Engineer" [icon: user]
pager "On call" [icon: mobile]

group cluster "Cluster" [icon: kubernetes, color: #326ce5] {
  group apps "apps" [icon: k8s-namespace, color: #22c55e] {
    api "API" [icon: k8s-deployment]
    worker "Worker" [icon: k8s-deployment]
  }
  group monitoring "monitoring" [icon: k8s-namespace, color: #f59e0b] {
    agent "Log collector" [icon: k8s-daemonset]
    prometheus "Prometheus" [icon: k8s-statefulset]
    loki "Loki" [icon: k8s-statefulset]
    volume "Volumes" [icon: k8s-pvc]
    alerts "Alertmanager" [icon: k8s-deployment]
    grafana "Grafana" [icon: k8s-deployment]
  }
}

prometheus -> api : scrape
prometheus -> worker : scrape
api --> agent : logs
worker --> agent : logs
agent -> loki
prometheus -> volume
loki -> volume
prometheus --> alerts
alerts --> pager
engineer -> grafana
grafana -> prometheus
grafana -> loki
`,
  },
  {
    id: "workflow-release",
    name: "Release workflow",
    group: "Workflows",
    about: "Test, approve, deploy and roll back when it is not healthy",
    source: `diagram flowchart
title Release workflow
direction right

push "Push to main" [shape: pill, icon: github]
test "Run tests" [icon: githubactions]
passed "Tests passed?" [shape: diamond]
fix "Push a fix"
approve "Release approved?" [shape: diamond]
hold "Hold release" [shape: pill]
deploy "Deploy to ECS"
healthy "Healthy?" [shape: diamond]
live "Live" [shape: pill]
rollback "Roll back"
notify "Notify team" [shape: pill]

push -> test -> passed
passed -> approve : Yes
passed -> fix : No
fix -> test : Retry
approve -> deploy : Yes
approve -> hold : No
deploy -> healthy
healthy -> live : Yes
healthy -> rollback : No
rollback -> notify
`,
  },
  {
    id: "workflow-tickets",
    name: "Ticket routing",
    group: "Workflows",
    about: "Answer common questions at once and send urgent ones to the on-call team",
    source: `diagram flowchart
title Ticket routing
direction right

new "New ticket" [shape: pill, icon: mail]
known "Known question?" [shape: diamond]
reply "Send the answer"
urgent "Is it urgent?" [shape: diamond]
oncall "Page on call" [icon: mobile]
team "Assign to a team" [icon: users]
solved "Solved?" [shape: diamond]
escalate "Escalate"
closed "Closed" [shape: pill]

new -> known
known -> reply : Yes
known -> urgent : No
urgent -> oncall : Yes
urgent -> team : No
reply -> solved
oncall -> solved
team -> solved
solved -> closed : Yes
solved -> escalate : No
escalate -> team
`,
  },
  {
    id: "workflow-payments",
    name: "Payment retries",
    group: "Workflows",
    about: "Retry failed payments, then ask for a new card before cancelling",
    source: `diagram flowchart
title Payment retries
direction right

due "Payment due" [shape: pill]
charge "Charge the card" [icon: stripe]
paid "Paid?" [shape: diamond]
receipt "Send receipt" [icon: mail]
tries "Fewer than 3 tries?" [shape: diamond]
wait "Wait 2 days"
ask "Ask for a new card" [icon: mail]
updated "Card updated?" [shape: diamond]
cancel "Cancel subscription"
done "Done" [shape: pill]

due -> charge -> paid
paid -> receipt : Yes
receipt -> done
paid -> tries : No
tries -> wait : Yes
wait -> charge : Retry
tries -> ask : No
ask -> updated
updated -> charge : Yes
updated -> cancel : No
cancel -> done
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
    id: "multi-cloud",
    name: "Multi-cloud with Cloudflare",
    group: "General",
    about: "Cloudflare in front of AWS and Google Cloud, with analytics in BigQuery",
    source: `diagram architecture
title Multi-cloud with Cloudflare
direction right

users "Users" [icon: users]
edge "Cloudflare" [icon: cloudflare]
login "Auth0" [icon: auth0]

group aws "AWS" [icon: cloud, color: #f59e0b] {
  api "API" [icon: aws-fargate]
  db "Aurora" [icon: aws-aurora]
  events "Kinesis" [icon: aws-kinesis]
}

group gcp "Google Cloud" [icon: gcp, color: #4285f4] {
  web "Web app" [icon: gcp-cloud-run]
  load "Loader" [icon: gcp-serverless]
  warehouse "BigQuery" [icon: gcp-bigquery]
}

users -> edge
users -> login : sign in
edge -> web : pages
edge -> api : /api
web -> api
api -> login : verify
api -> db
api --> events
events --> load
load -> warehouse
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

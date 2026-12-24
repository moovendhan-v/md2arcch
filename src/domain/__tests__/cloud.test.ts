import { describe, expect, it } from "vitest";
import { analyze, type Analysis, type RepoSource } from "@/domain/analyze";
import { parseBlocks } from "@/domain/analyze/hcl";
import { ICONS } from "@/domain/analyze/terraform-catalog";
import { parse } from "@/domain/dsl/parse";
import { BRANDS, CLOUD, GENERIC } from "@/domain/icons/registry";
import { layout } from "@/domain/layout";

const repo = (files: Record<string, string>): RepoSource => ({ name: "shop", paths: Object.keys(files), read: async (p) => files[p] });

async function run(kind: Analysis, files: Record<string, string>) {
  const { source } = await analyze(kind, repo(files));
  const { diagram, problems } = parse(source);
  expect(problems).toEqual([]);
  await layout(diagram);
  return { ...diagram, links: diagram.edges.map((e) => `${e.from}>${e.to}`).sort(), node: (id: string) => diagram.nodes.find((n) => n.id === id) };
}

describe("parseBlocks", () => {
  it("is not confused by braces in strings, comments and heredocs", () => {
    const blocks = parseBlocks(`
      # resource "x_y" "commented" {
      /* } */
      resource "aws_sqs_queue" "q" {
        name   = "a-\${var.env}-{" // }
        policy = <<EOF
{ "a": "}"
EOF
        tags { x = 1 }
      }
      module "net" { source = "./net" }
    `);
    expect(blocks.map((b) => [b.kind, ...b.labels])).toEqual([["resource", "aws_sqs_queue", "q"], ["module", "net"]]);
    expect(blocks[0].body).toContain("tags { x = 1 }");
  });
});

describe("terraform", () => {
  const main = `
    resource "aws_vpc" "main" {}
    resource "aws_subnet" "a" { vpc_id = aws_vpc.main.id }
    resource "aws_subnet" "b" { vpc_id = aws_vpc.main.id }
    resource "aws_lb" "web" { subnets = [aws_subnet.a.id, aws_subnet.b.id] }
    resource "aws_lb_target_group" "api" { vpc_id = aws_vpc.main.id }
    resource "aws_lb_listener" "http" {
      load_balancer_arn = aws_lb.web.arn
      default_action {
        type             = "forward"
        target_group_arn = aws_lb_target_group.api.arn
      }
    }
    resource "aws_ecs_task_definition" "api" { container_definitions = jsonencode([{ environment = [{ value = aws_db_instance.db.address }] }]) }
    resource "aws_ecs_service" "api" {
      task_definition = aws_ecs_task_definition.api.arn
      load_balancer { target_group_arn = aws_lb_target_group.api.arn }
      network_configuration { subnets = [aws_subnet.a.id] }
    }
    resource "aws_db_instance" "db" {}
    resource "aws_sqs_queue" "jobs" {}
    resource "aws_lambda_function" "worker" {
      role = aws_iam_role.worker.arn
      environment { variables = { BUCKET = aws_s3_bucket.files.id } }
    }
    resource "aws_lambda_event_source_mapping" "jobs" {
      event_source_arn = aws_sqs_queue.jobs.arn
      function_name    = aws_lambda_function.worker.arn
    }
    resource "aws_iam_role" "worker" {}
    resource "aws_s3_bucket" "files" {}
  `;

  it("nests resources in their network and follows connectors", async () => {
    const d = await run("terraform", { "main.tf": main });
    expect(d.links).toEqual([
      "aws_ecs_service.api>aws_db_instance.db",
      "aws_lambda_function.worker>aws_s3_bucket.files",
      "aws_lb.web>aws_ecs_service.api",
      "aws_sqs_queue.jobs>aws_lambda_function.worker",
    ]);
    expect(d.groups.map((g) => [g.id, g.parent])).toEqual([["aws_vpc.main", undefined], ["aws_subnet.a", "aws_vpc.main"]]);
    expect(d.node("aws_ecs_service.api")!.parent).toBe("aws_subnet.a");
    expect(d.node("aws_lb.web")!.parent).toBe("aws_vpc.main");
    // An empty subnet is just a resource; noise and glue are gone.
    expect(d.node("aws_subnet.b")!.parent).toBe("aws_vpc.main");
    expect(d.nodes.some((n) => /iam|listener|mapping|target_group|task/.test(n.id))).toBe(false);
    expect(d.node("aws_lambda_function.worker")!.icon).toBe("aws-lambda");
  });

  it("reads access from IAM, path rules, permissions and EventBridge", async () => {
    const d = await run("terraform", {
      "main.tf": `
        resource "aws_lambda_function" "fn" { role = aws_iam_role.fn.arn }
        resource "aws_iam_role" "fn" {}
        resource "aws_iam_role_policy_attachment" "fn" {
          role       = aws_iam_role.fn.name
          policy_arn = aws_iam_policy.fn.arn
        }
        resource "aws_iam_policy" "fn" { policy = data.aws_iam_policy_document.fn.json }
        data "aws_iam_policy_document" "fn" {
          statement { resources = [aws_dynamodb_table.t.arn] }
        }
        resource "aws_dynamodb_table" "t" {}
        resource "aws_cloudwatch_event_rule" "nightly" {}
        resource "aws_cloudwatch_event_target" "t" {
          rule = aws_cloudwatch_event_rule.nightly.name
          arn  = aws_lambda_function.fn.arn
        }
        resource "aws_s3_bucket" "b" {}
        resource "aws_lambda_permission" "b" {
          source_arn    = aws_s3_bucket.b.arn
          function_name = aws_lambda_function.fn.function_name
        }
        resource "aws_alb" "web" {}
        resource "aws_alb_listener" "l" { load_balancer_arn = aws_alb.web.arn }
        resource "aws_alb_listener_rule" "r" {
          listener_arn = aws_alb_listener.l.arn
          action { target_group_arn = aws_alb_target_group.g.arn }
        }
        resource "aws_alb_target_group" "g" {}
        resource "aws_alb_target_group_attachment" "a" {
          target_group_arn = aws_alb_target_group.g.arn
          target_id        = aws_lambda_function.fn.arn
        }
      `,
    });
    expect(d.links).toEqual([
      "aws_alb.web>aws_lambda_function.fn",
      "aws_cloudwatch_event_rule.nightly>aws_lambda_function.fn",
      "aws_lambda_function.fn>aws_dynamodb_table.t",
      "aws_s3_bucket.b>aws_lambda_function.fn",
    ]);
    expect(d.edges.find((e) => e.to === "aws_dynamodb_table.t")).toMatchObject({ label: "access", dashed: true });
  });

  it("keeps directories apart", async () => {
    const d = await run("terraform", {
      "dev/main.tf": 'resource "aws_sqs_queue" "q" {}\nmodule "m" { queue = aws_sqs_queue.q.arn }',
      "prod/main.tf": 'resource "aws_sqs_queue" "q" {}',
    });
    expect(d.nodes.map((n) => n.id).sort()).toEqual(["dev.aws_sqs_queue.q", "dev.module.m", "prod.aws_sqs_queue.q"]);
    expect(d.links).toEqual(["dev.module.m>dev.aws_sqs_queue.q"]);
  });

  it("only names icons that exist", () => {
    for (const [, icon] of ICONS) expect(icon in CLOUD || icon in BRANDS || icon in GENERIC, icon).toBe(true);
  });
});

describe("kubernetes", () => {
  it("connects ingress, services, workloads and configuration", async () => {
    const d = await run("kubernetes", {
      "k8s/app.yaml": `
kind: Ingress
metadata: { name: web }
spec: { rules: [{ http: { paths: [{ backend: { service: { name: api } } }] } }] }
---
kind: Service
metadata: { name: api }
spec: { selector: { app: api } }
---
kind: Deployment
metadata: { name: api }
spec:
  template:
    metadata: { labels: { app: api, tier: back } }
    spec:
      containers: [{ envFrom: [{ configMapRef: { name: cfg } }], env: [{ valueFrom: { secretKeyRef: { name: db } } }] }]
---
kind: ConfigMap
metadata: { name: cfg }
---
kind: Secret
metadata: { name: db }
---
kind: HorizontalPodAutoscaler
metadata: { name: api }
spec: { scaleTargetRef: { kind: Deployment, name: api } }
`,
      "k8s/chart.yaml": "kind: {{ .Values.kind }}",
      "other.yaml": "kind: Deployment\nmetadata: { name: ignored }",
    });
    expect(d.links).toEqual([
      "default.deployment.api>default.configmap.cfg",
      "default.deployment.api>default.secret.db",
      "default.horizontalpodautoscaler.api>default.deployment.api",
      "default.ingress.web>default.service.api",
      "default.service.api>default.deployment.api",
    ]);
    expect(d.nodes).toHaveLength(6);
    expect(d.groups).toEqual([]);
  });
});

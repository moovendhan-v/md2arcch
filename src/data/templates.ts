export const TEMPLATES = [
  {
    id: "architecture",
    name: "Cloud architecture",
    source: `diagram architecture
title Web platform
direction right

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
    id: "aws",
    name: "AWS serverless",
    source: `diagram architecture
title Serverless API

user "Users" [icon: users]

group aws "AWS" [color: #ed7100] {
  cdn "CloudFront" [icon: aws-cloudfront]
  site "Static site" [icon: aws-s3]
  api "API Gateway" [icon: aws-api-gateway]
  auth "Cognito" [icon: aws-cognito]
  fn "Orders function" [icon: aws-lambda]
  table "Orders table" [icon: aws-dynamodb]
  queue "Order events" [icon: aws-sqs]
  mailer "Mailer function" [icon: aws-lambda]
  ses "SES" [icon: aws-ses]
}

user -> cdn : HTTPS
cdn -> site
user -> api
api -> auth : verify
api -> fn
fn -> table
fn --> queue : publish
queue --> mailer
mailer -> ses
`,
  },
  {
    id: "flowchart",
    name: "Flowchart",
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
    name: "Entity relationship",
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

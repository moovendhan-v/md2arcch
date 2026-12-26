# Shop

How an order travels from the browser to the warehouse.

## Checkout

@summary: The shop answers right away, and the workers do the rest.

```md2arch
title Checkout

customer "Customer" [icon: user, sends: 300/s]
group aws "AWS" [icon: cloud] {
  alb "Load balancer" [icon: aws-elb]
  api "API | ECS Fargate" [icon: aws-fargate, handles: 100/s, scale: 2-12]
  jobs "Orders | SQS" [icon: aws-sqs]
  workers "Workers | ECS" [icon: aws-ecs, handles: 60/s, scale: 1-10]
  db "Orders | Aurora" [icon: aws-aurora]
}

1. customer -> alb : HTTPS
2. alb -> api
3. api -> jobs : Order placed
4. jobs --> workers
5. workers -> db : Save
```

@note 3: The API does not wait for the workers.

## Data

```md2arch
diagram erd
entity orders {
  id uuid pk
  customer_id uuid fk
  total numeric
}
entity customers {
  id uuid pk
  email text
}
orders -> customers : customer_id
```

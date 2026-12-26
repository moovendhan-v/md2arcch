/** The language, for agents. */
export const SYNTAX = `# md2arch diagrams

One statement per line. \`#\` after a space starts a comment.

\`\`\`
diagram architecture        # or flowchart, erd, sequence
title Orders API
direction right             # or down

users "Users" [icon: users]

group aws "AWS Cloud" [icon: cloud, color: #f59e0b] {
  api "API Gateway" [icon: aws-api-gateway]
  group vpc "VPC" [icon: aws-vpc, color: #8b5cf6] {
    app "Orders | places and tracks orders" [icon: aws-fargate]
    db "Aurora" [icon: aws-aurora]
  }
}

1. users -> api : HTTPS
2. api -> app -> db
4. app --> jobs : enqueue
\`\`\`

- A node is \`id "Label" [icon: name, shape: box|pill|diamond|cylinder|text, color: #hex]\`. Everything but the id is optional.
- An id starts with a letter and holds letters, digits, \`_\`, \`.\` and \`-\`. Labels cannot hold double quotes.
- \`|\` in a label starts small text under the name: \`"Lambda | Create order"\`. Say what the service does here, in a few words.
- For the live traffic in Present: \`handles: 50/s\` is what one copy takes, \`scale: 1-10\` the least and most copies, \`limit: 100/s\` what it lets in, \`sends: 200/s\` what a client sends, \`size: 0.25 vCPU 1 GB\` is shown. A percentage in the label of a connection is the part of the requests that take it. Only write numbers you were given or found.
- \`shape: text\` is free text without a box: \`why "Data isolation | One database per tenant" [shape: text]\`. Each further \`|\` is a new line.
- A group (account, VPC, subnet, namespace) is \`group id "Label" [icon, color] { ... }\`. Groups nest. Connections may end at a group.
- \`->\` is a call, \`-->\` is dashed for asynchronous work, \`<->\` goes both ways. \`: text\` adds a label. \`[color: #16a34a]\` at the end colours the line, to tell kinds of traffic apart.
- A number in front shows the order of the flow, drawn as a badge: \`1.\`, \`2.\`, then \`3a.\` and \`3b.\` for what happens side by side. Along a chain it counts up. Number either the main flow or nothing.
- Positions are worked out automatically. Do not write coordinates. \`move: +10-4\` in the brackets means a person dragged it there: keep it as it is, and never add one. The same goes for \`[from: right, to: top-left]\` at the end of a connection: the side a person chose for it, and for \`path: +5-12\` there: the way they drew its line.
- In a sequence diagram each connection is a message, in order. In an erd diagram, tables are blocks:

\`\`\`
diagram erd
entity orders "orders" {
  id uuid pk
  user_id uuid fk
}
users -> orders : has many
\`\`\`

Good practice: put cloud services inside the boundaries they run in, use the vendor's icon (find names with list_icons), and label only the connections that need it.
`;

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
    app "Orders" [icon: aws-fargate]
    db "Aurora" [icon: aws-aurora]
  }
}

users -> api : HTTPS
api -> app -> db
app --> jobs : enqueue
\`\`\`

- A node is \`id "Label" [icon: name, shape: box|pill|diamond|cylinder, color: #hex]\`. Everything but the id is optional.
- An id starts with a letter and holds letters, digits, \`_\`, \`.\` and \`-\`. Labels cannot hold double quotes.
- A group (account, VPC, subnet, namespace) is \`group id "Label" [icon, color] { ... }\`. Groups nest. Connections may end at a group.
- \`->\` is a call, \`-->\` is dashed for asynchronous work, \`<->\` goes both ways. \`: text\` adds a label.
- Positions are worked out automatically. Do not write coordinates.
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

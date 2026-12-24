# Icons

`src/data/cloud-icons.generated.json` holds the vendor icons. Rebuild it with `npm run icons` after
editing the lists in `scripts/build-cloud-icons.mjs`.

| Prefix | Source package (build time only) | Origin |
| --- | --- | --- |
| `aws-` | `aws-icons` | AWS Architecture Icons |
| `gcp-` | `gcp-icons` | Google Cloud's official icon downloads |
| `azure-` | `@threeveloper/azure-react-icons` | A community conversion of Microsoft's Azure icon download |
| `k8s-` | `kubernetes-icons` | The Kubernetes community icon set |

Brand logos come from `simple-icons` and line icons from `lucide-react`.

The package licences cover their code, not the artwork. The icons and logos remain trademarks of
their owners, and each vendor sets its own terms for using them, mostly to show its products in
architecture diagrams. Check those terms before a public launch, and do not recolour, crop or
distort the icons. The Azure set in particular was not compared with Microsoft's own download.

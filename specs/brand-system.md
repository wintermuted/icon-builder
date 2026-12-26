# Brand System Diagram

This markdown spec demonstrates the markdown-driven lane for architecture and process diagrams.

```mermaid
flowchart LR
  accDescr: A straight line of six steps, each feeding the next: an asset request, SVG source authoring, preview in the browser, PNG generation, screenshot capture, then review and iterate.
  A[Asset Request] --> B[SVG Source Authoring]
  B --> C[Preview in Browser]
  C --> D[PNG Generation]
  D --> E[Screenshot Capture]
  E --> F[Review + Iterate]
```

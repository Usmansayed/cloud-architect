# Well-Architected Review Agent — Frontend Specification

## Product vibe

- **Modern SaaS**, **dark mode first**, **action-oriented** (clear CTAs: Upload → Analyze → Review findings → Apply fixes).
- Density: comfortable reading; prioritize **severity**, **cost**, and **diff** over decorative chrome.

## Tech stack (efficiency)

- **Framework:** React + TypeScript (Vite or Next.js — either is fine for the hackathon).
- **Styling:** Tailwind CSS + **shadcn/ui** (or Radix primitives) for buttons, cards, dialogs, tabs, badges.
- **Charts:** **Recharts** (`RadarChart`) for 6-pillar scores — fast to wire and matches “radar” in project rules.
- **Code diff:** **react-diff-view** or **@monaco-editor/react** diff mode for Original vs Fixed — avoid building a diff engine.
- **State:** TanStack Query for server state (`poll` `/api/v1/artifacts/{id}`); local UI state in React (or Zustand if needed).
- **Upload:** `react-dropzone` or native `<input type="file" multiple>` inside a styled zone.

## Required UI surfaces

1. **Upload zone** — Multi-file Terraform/CloudFormation + optional architecture image; show file list + remove.
2. **Analysis progress** — Stepper or linear progress while `status` is `queued` | `running` (poll every 1–2s).
3. **Dashboard summary** — Overall health copy + **radar chart** from `pillar_radar` (or `pillar_scores`).
4. **Findings table** — Sortable/filterable by severity and pillar; row links to remediation.
5. **Cost panel** — `cost_report.total_monthly_usd` + breakdown; optional before/after if backend fills `total_monthly_after_remediation`.
6. **Remediation workspace** — Side-by-side: `original` | `fixed` with copy-to-clipboard; optional unified diff view.

## API integration

- **Base URL:** `/api/v1` (configure `VITE_API_URL` or equivalent to point at the FastAPI server).
- `POST /api/v1/analyze` — multipart with either uploaded `files` or `github_url`; optional `github_token`, `run_live_audit`, `prowler_check_ids`, and `metadata` JSON string field.
- `GET /api/v1/artifacts/{analysis_id}` — poll until `status === "completed"` or `"failed"`.
- `GET /api/v1/health` — connectivity check.

## Data mapping (quick reference)

| UI area | JSON path |
|--------|-----------|
| Radar | `pillar_radar.values` + `labels` |
| Findings | `findings[]` |
| Cost | `cost_report` |
| Diffs | `remediations[]` → `original`, `fixed`, `diff_unified` |

## UX notes

- On `failed`, surface `errors[]` in a toast or alert.
- Empty states: explain supported file types and diagram tips.
- Accessibility: keyboard-focus upload, sufficient contrast in dark mode.

## Out of scope (hackathon)

- Auth/multi-tenant — skip unless time permits.


Mode A: The "IaC Upload" (Local File)
Target: Developers working on a single project.

Data Source: User uploads .tf, .tfvars, or .yaml files directly.

Processing: Primarily processed via Checkov and Infracost.

Mode B: The "Architecture Vision" (Diagram)
Target: Architects or Product Managers who only have a high-level design.

Data Source: Image files (.png, .jpg).

Processing: Gemini 1.5 Pro Vision identifies components (e.g., "ALB", "RDS", "VPC") and passes a text description to Bedrock for a qualitative WAF review.

Mode C: The "DevOps Bridge" (GitHub/GitLab Link)
Target: Teams using CI/CD.

Data Source: A public or private repository URL.

Processing: Your backend clones the repo into a temporary workspace, then runs the standard IaC pipeline.

Tip: This is a "next step" in your plan.

Mode D: The "Live Audit" (AWS Access)
Target: Security Officers auditing an existing production environment.

Data Source: Temporary AWS Access Keys or a cross-account IAM Role ARN.

Processing: Triggers Prowler or Steampipe to query live resource configurations.

Critical Value: This detects "Architecture Drift" where the live cloud doesn't match the code.
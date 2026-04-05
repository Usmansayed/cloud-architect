# Current implementation (layman’s guide)

This page explains **what the Well-Architected Review Agent does today** without assuming you know the codebase. Technical paths point to the actual files if you want to go deeper.

---

## What problem does it solve?

Reviewing an AWS architecture against the **AWS Well-Architected Framework** usually takes expert time and often happens **too late** (after things are built). This project is a **software assistant** that helps you run an **early, repeatable review** using:

- Your **infrastructure-as-code** (Terraform or CloudFormation-style files), and/or  
- An **architecture diagram** (image).

It returns **scores across six pillars**, **findings** with severity, **cost estimates** where possible, and **suggested fixed code** for some issues—not a replacement for a human architect or AWS’s official Well-Architected Tool, but a **fast feedback loop** for teams.

---

## What you do as a user (simple journey)

1. **Submit analysis input** as one of:
   - one or more uploaded files (for example `.tf`, `.yaml`, `.png`), or
   - a `github_url` (optionally with `github_token`) for direct repo analysis.
2. The server gives you an **`analysis_id`** and a **URL to poll** (like a ticket number).
3. You **check back** on that URL until the status is **completed** (or **failed**).
4. You read the **results**: pillar scores, findings, cost summary, and optional **original vs fixed** code snippets.

The API shape is documented for frontend developers in [FRONTEND_SPEC.md](../FRONTEND_SPEC.md) at the repo root.

**Analogy:** Think of it like dropping documents at a service counter—you get a receipt (`analysis_id`), the work happens in the back, and you pick up the full report when it’s ready.

---

## What runs under the hood (still plain language)

### 1. A web API receives your files

- The main application is built with **FastAPI** (a Python web framework).
- Entry points: [`server/app/main.py`](../server/app/main.py) wires the app and security-related settings (for example **CORS** so a browser UI can call the API safely).
- Routes live under **`/api/v1`**, including:
  - **Health** — “Is the server up?” [`server/app/api/routes_health.py`](../server/app/api/routes_health.py)
  - **Analyze** — upload files and start a job [`server/app/api/routes_analyze.py`](../server/app/api/routes_analyze.py)

### 2. Your source is staged in a temporary workspace

- The pipeline [`server/app/services/analysis_pipeline.py`](../server/app/services/analysis_pipeline.py) stages either uploads or a cloned GitHub repository in a **temporary folder**.
- Files are stored with **indexed names** (for example `0000_main.tf`, `0001_main.tf`) so two uploads with the same filename do not overwrite each other.
- GitHub cloning for Mode C is handled by [`server/app/services/github_linker.py`](../server/app/services/github_linker.py).

### 3. Specialized tools scan what can be measured automatically

- **Checkov** — scans infrastructure code for **security and compliance-style** misconfigurations and returns structured results (invoked as a **command-line** tool; the server parses JSON).
- **Infracost** — estimates **monthly cost** from Terraform-style layouts where applicable (also **CLI + JSON**).
- **Prowler** (optional) — performs **live AWS security audit** checks when `run_live_audit=true` (CLI + JSON), then normalizes into findings [`server/app/services/prowler_runner.py`](../server/app/services/prowler_runner.py).
- If you uploaded a **diagram**, **Gemini** (Google’s multimodal model) can describe **components and short notes** from the image when an API key is configured.

These tools do **not** “understand” the Well-Architected Framework by themselves; they produce **signals** (failed checks, cost breakdown, diagram text).

### 4. The “brain” ties it to AWS guidance and six pillars

- **Amazon Bedrock** runs a **Claude** model that:
  - Reads **relevant excerpts** from documents under [`server/docs/`](../server/docs/) (a simple **RAG-style** retrieval from local text—see [`server/app/rag/retrieval.py`](../server/app/rag/retrieval.py)).
  - Combines those excerpts with proposed (IaC/repo) and optional actual (live audit) context to produce **pillar scores**, **narrative findings**, severities, and drift-aware reasoning [`server/app/services/bedrock_orchestrator.py`](../server/app/services/bedrock_orchestrator.py).

If Bedrock is unavailable in an environment, the code can still return **fallback-style** scores and Checkov-backed findings so the demo does not silently do nothing.

### 5. Optional “fix my code” suggestions

- For a limited number of findings, another Bedrock call can propose **updated Terraform-style text** and a **unified diff** for comparison [`server/app/services/remediation.py`](../server/app/services/remediation.py).

### 6. Where results are kept (for a short time)

- Completed results are stored **in memory** on the server for the demo [`server/app/store.py`](../server/app/store.py). Restarting the server clears them—fine for a hackathon, not for production.

---

## Honest scope: docs vs code

The project’s **[`server/.cursorrules`](../server/.cursorrules)** describes a **target** stack: Streamlit UI, Pluralith, Prowler, Steampipe, etc.

**What is implemented in code today:**

| Area | Implemented today |
|------|-------------------|
| API | **FastAPI** (not Streamlit for the backend) |
| Static IaC checks | **Checkov** (subprocess) |
| Cost estimates | **Infracost** (subprocess) |
| Diagram understanding | **Gemini** (optional API key) |
| Reasoning + RAG | **Bedrock Claude** + local docs under `server/docs/` |
| Remediation snippets | **Bedrock** |
| Frontend | Spec’d as **React** in [FRONTEND_SPEC.md](../FRONTEND_SPEC.md) (separate from backend) |
| Mode C (GitHub direct) | **Implemented** (`github_url`, optional `github_token`) |
| Mode D (AWS live audit) | **Implemented** (`run_live_audit`, optional `prowler_check_ids`) |

**Still not wired in the backend yet** (but named in `.cursorrules`): Steampipe, Pluralith, CloudMapper, Cloud Custodian—see [02_WAF_PILLARS_AND_TOOLS.md](02_WAF_PILLARS_AND_TOOLS.md) and [03_NEXT_WORKING_PLAN.md](03_NEXT_WORKING_PLAN.md).

This gap is intentional to document so expectations stay aligned with the repository.

---

## Configuration (high level)

Secrets and keys belong in environment variables (see [`server/.env.example`](../server/.env.example)), for example AWS credentials for Bedrock, optional Infracost API key, and optional Gemini key—**never** committed to git.

---

## Where to read next

- [02_WAF_PILLARS_AND_TOOLS.md](02_WAF_PILLARS_AND_TOOLS.md) — six pillars and open-source tools  
- [03_NEXT_WORKING_PLAN.md](03_NEXT_WORKING_PLAN.md) — what to build next  

# AWS Well-Architected Framework: what we cover and how

This document maps the **six Well-Architected pillars** to **what the agent does today**, what is **inferred by the LLM**, and how **open-source tools** fit. It aligns with the intent of [`server/.cursorrules`](../server/.cursorrules) while staying honest about **implemented vs planned** work.

---

## Six pillars at a glance

| Pillar | What “good” means (short) | Signals **today** (implemented) | Typical **next** enhancements |
|--------|-----------------------------|-----------------------------------|-------------------------------|
| **Operational Excellence** | Run systems effectively, improve operations over time | LLM + RAG narrative; async job lifecycle; drift-focused reasoning from proposed vs actual findings | CI hooks, runbooks, change visibility (Pluralith-style diagrams—see tools below) |
| **Security** | Protect data, systems, assets; strong identity and monitoring | **Checkov** on static IaC + optional **Prowler** live audit; LLM ties to WAF concepts | IAM-scoped expansion, deeper compliance bundles |
| **Reliability** | Recover from failure; meet demand | Checkov flags some misconfigs; LLM infers redundancy from code/diagrams | Live resilience tests, multi-AZ validation from **live** APIs (Steampipe, etc.) |
| **Performance Efficiency** | Right resources, evolve with demand | Mostly LLM assessment from IaC + diagram notes | Metrics-backed review (Steampipe/CloudWatch queries), load patterns |
| **Cost Optimization** | Deliver value at lowest **appropriate** price | **Infracost** monthly estimates; LLM “risk vs cost” narrative | Savings plans, rightsizing signals from **live** usage |
| **Sustainability** | Minimize environmental impact of cloud workloads | LLM pillar score and narrative | Graviton/efficiency hints, utilization data from **live** sources |

**Important:** The **AWS Well-Architected Tool** in the AWS console is the official guided review. This agent is a **complementary** developer-side assistant focused on **IaC + diagrams + automation**, not a licensed replacement for AWS’s process.

---

## Data flow (current implementation)

How a request becomes scores, findings, cost, and remediations:

```mermaid
flowchart LR
  upload[User uploads IaC diagram or github_url]
  api[FastAPI POST analyze]
  temp[Temp workspace indexed files]
  github[GitHub clone optional]
  checkov[Checkov JSON]
  infracost[Infracost JSON]
  prowler[Prowler JSON optional]
  gemini[Gemini Vision optional]
  rag[Retrieve WAF text from server docs]
  bedrock[Bedrock Claude synthesis]
  remediate[Remediation snippets]
  poll[GET artifacts by id]

  upload --> api --> temp
  api --> github
  github --> temp
  temp --> checkov
  temp --> infracost
  temp --> gemini
  api --> prowler
  checkov --> bedrock
  infracost --> bedrock
  gemini --> bedrock
  prowler --> bedrock
  rag --> bedrock
  bedrock --> remediate
  bedrock --> poll
  remediate --> poll
```

**Integration rule (from `.cursorrules`):** Prefer **subprocess** calls to official CLI tools and parse **JSON** outputs—do **not** vendor or clone tool repositories into this project.

---

## Open-source tools: roles and expert-style notes

Below: **fit** for this agent, **operational cost** (rough), **hackathon feasibility**, and **caveats**. All assume **CLI install** on the runner and safe AWS credentials where needed.

### 1. CloudMapper

- **Project:** [duo-labs/cloudmapper](https://github.com/duo-labs/cloudmapper)  
- **Fit:** Account-level **discovery** and **auditing**; historically useful for **network visualization**.  
- **Critical limitation:** The **network visualization** path (e.g. **`prepare`** for browser diagrams) is **no longer maintained**—treat diagram generation as **legacy / unsupported**; focus on **audit and reporting** features if you adopt it.  
- **Cost / complexity:** Needs **broad AWS read access**; setup and IAM are non-trivial for a demo.  
- **Verdict:** **Phase 2+** enrichment—not core to a minimal IaC-first demo.

### 2. Checkov

- **Project:** [bridgecrewio/checkov](https://github.com/bridgecrewio/checkov)  
- **Fit:** **Static** analysis for Terraform, CloudFormation, Kubernetes, Dockerfiles, and more—strong **Security** and **compliance-style** signal for IaC.  
- **Cost / complexity:** Low marginal cost; runs locally in CI or on the API host.  
- **Verdict:** **Core** to the current backend—keep as primary **objective** signal for misconfigurations.

### 3. Prowler

- **Project:** [prowler-cloud/prowler](https://github.com/prowler-cloud/prowler)  
- **Fit:** **Live** cloud security and compliance checks against **real accounts**—excellent **Security** pillar depth when IaC is not the whole story.  
- **Cost / complexity:** Requires **scoped IAM**, longer runs, output parsing, and clear **read-only** guardrails.  
- **Verdict:** **Now implemented as optional live-audit path**; continue hardening IAM scope and report normalization.

### 4. Infracost

- **Project:** [infracost/infracost](https://github.com/infracost/infracost)  
- **Fit:** **Cost Optimization** and FinOps awareness **before apply**—breakdown by resource.  
- **Cost / complexity:** CLI + API key for cloud pricing; low overhead.  
- **Verdict:** **Core** to the current pipeline for Terraform-style folders.

### 5. Steampipe

- **Project:** [turbot/steampipe](https://github.com/turbot/steampipe)  
- **Fit:** **SQL** over live APIs—inventory, cost drivers, configuration drift queries. Bridges **Performance**, **Cost**, and **Security** when you define good queries.  
- **Cost / complexity:** Needs **credentials**, maintained queries, and discipline (avoid expensive ad-hoc scans).  
- **Verdict:** **Selective**—add one or two **curated** queries rather than “all of Steampipe.”

### 6. Cloud Custodian (c7n)

- **Project:** [cloud-custodian/cloud-custodian](https://github.com/cloud-custodian/cloud-custodian)  
- **Fit:** **Policy-as-code** for governance—security, tags, garbage collection, off-hours schedules—**live** enforcement or reporting.  
- **Cost / complexity:** YAML policies, IAM, and operational ownership; overlaps partly with Prowler for **detection**.  
- **Verdict:** **Later**—valuable when moving from **review-only** to **continuous governance**, not required for the first demo.

### 7. Pluralith CLI

- **Project:** [Pluralith/pluralith-cli](https://github.com/Pluralith/pluralith-cli)  
- **Fit:** **Terraform** visualization, drift awareness, and **Infracost** overlays—supports **Operational Excellence** (communication and change clarity).  
- **Cost / complexity:** Product is **alpha**; CLI contracts and CI behavior may change; needs Terraform state/plan inputs.  
- **Verdict:** **Optional** polish—integrate only after core flows work end-to-end.

---

## Summary

- **Today:** **Checkov** + **Infracost** supply proposed-state signals; optional **Prowler** supplies live-state signals; **Bedrock** + **local RAG** map them to the **six pillars** (including drift-oriented operational findings); **Gemini** helps with **diagrams**; remediation is **LLM-assisted**.  
- **Tomorrow:** Harden live-audit quality (Prowler profiles), then add **Steampipe** selectively; keep **CloudMapper** (audit-only mindset), **Custodian**, and **Pluralith** as stretch goals—see [03_NEXT_WORKING_PLAN.md](03_NEXT_WORKING_PLAN.md).

# Next working plan

This is a **practical, ordered roadmap** to evolve the Well-Architected Review Agent. It aligns with [`server/.cursorrules`](../server/.cursorrules) and the current codebase under [`server/app/`](../server/app/), without promising every tool at once.

---

## Principles

1. **Ship a credible demo first** — one golden path: upload/repo URL -> poll -> scores, findings, cost, diffs.  
2. **One new external integration at a time** — each tool (Prowler, Steampipe, etc.) adds IAM, parsing, and failure modes.  
3. **Subprocess + JSON** — keep calling published CLIs and parsing structured output (no vendoring upstream repos).  
4. **Document env vars** — keys stay in `.env` ([`server/.env.example`](../server/.env.example)).

---

## Phase 1 — Stabilize the core demo

| Step | Action | Done when |
|------|--------|-----------|
| 1.1 | **Golden sample** — Maintain one small Terraform project + optional diagram that exercises Checkov + Infracost + Bedrock | Repeatable demo in under a few minutes |
| 1.2 | **API + UI** — Backend [`/api/v1`](../server/app/main.py); frontend follows [FRONTEND_SPEC.md](../FRONTEND_SPEC.md) (poll `GET /api/v1/artifacts/{id}`) | End-to-end from browser or API client |
| 1.3 | **Environment** — Document required vs optional: AWS/Bedrock auth, `INFRACOST_API_KEY`, `GEMINI_API_KEY`, `GITHUB_TOKEN` | New teammate can run from `.env.example` |
| 1.4 | **Failure behavior** — Clarify UX when CLI/model dependencies are missing (warnings in API) | No silent "empty success" |

**Exit criteria:** Stakeholders can run the demo without editing Python; results are understandable from the JSON contract.

---

## Phase 2 — Hardening current live integrations

Mode C (GitHub URL) and Mode D (Prowler live audit) are now implemented. Focus this phase on hardening and reliability.

| Focus | Pillar emphasis | Why now |
|--------|-----------------|---------|
| **A. Prowler profiles/check sets** | Security (live), operational confidence | Improve signal quality and reduce noisy checks |
| **B. GitHub source controls** | Operational Excellence | Better token handling, repo constraints, branch/ref controls |

**Implementation pattern:** Mirror [`server/app/services/checkov_runner.py`](../server/app/services/checkov_runner.py):

- Subprocess with timeout  
- Parse JSON  
- Map to internal finding objects  
- Merge into Bedrock context in [`server/app/services/analysis_pipeline.py`](../server/app/services/analysis_pipeline.py)

**Guardrails:** Read-only IAM role, explicit allowlist of regions/accounts for demos, and clear errors in API responses.

**Exit criteria:** One documented API path produces stable merged findings (proposed + actual) with clear warnings and drift narratives.

---

## Phase 3 — Knowledge and RAG quality

| Step | Action |
|------|--------|
| 3.1 | Expand curated excerpts under [`server/docs/`](../server/docs/) (WAF summaries, pillar questions) |
| 3.2 | Optional: **Amazon Bedrock Knowledge Bases** with S3 sync if you outgrow simple chunk retrieval ([`server/app/rag/retrieval.py`](../server/app/rag/retrieval.py)) |
| 3.3 | Tune prompts in [`server/app/services/bedrock_orchestrator.py`](../server/app/services/bedrock_orchestrator.py) so findings cite **which signal** (Checkov id, Infracost line item, Prowler check) |

**Exit criteria:** Fewer generic findings; more traceable "why we flagged this."

---

## Phase 4 — Stretch goals (only if Phases 1-3 are green)

| Tool | Role | Notes |
|------|------|--------|
| **CloudMapper** | Account audit / discovery | Do **not** rely on deprecated **network diagram browser** (`prepare` unmaintained); evaluate **audit/report** paths only; heavy IAM |
| **Cloud Custodian** | Policy reporting or dry-run | Good for governance story; separate from "review agent" unless you need enforcement narratives |
| **Pluralith** | Terraform diagrams + drift + cost overlay | **Alpha** CLI-pin versions; define expected artifacts for the UI |

---

## Phase 5 — Product hardening (post-hackathon)

- Persist jobs in a **database** or queue instead of in-memory [`store`](../server/app/store.py)  
- Authentication and tenancy if deployed beyond internal demos  
- Rate limits and max upload sizes  
- CI: lint, tests, and optional contract tests for JSON API responses  

---

## Mapping back to `.cursorrules`

| `.cursorrules` theme | Where it lands in this plan |
|----------------------|-----------------------------|
| Ingest Terraform / CFN / diagrams | Phase 1 + existing pipeline |
| Six-pillar evaluation | Phase 1 (LLM + tools); Phase 3 (better RAG) |
| Checkov / Infracost | Phase 1 stable |
| Prowler / Steampipe | Prowler in Phase 2 hardening; Steampipe candidate in Phase 4+ |
| Auto-remediation | Phase 1; refine prompts in Phase 3 |
| Pluralith / CloudMapper / Custodian | Phase 4 stretch |

---

## Quick reference: what to do next week

1. Freeze **Phase 1** demo script and sample files.  
2. Harden Prowler check profiles and GitHub source controls for Phase 2.  
3. Add **one page** to `server/docs/` per pillar question you care about most for retrieval quality.

For the human overview of today's behavior, start at [01_CURRENT_IMPLEMENTATION_LAYMAN.md](01_CURRENT_IMPLEMENTATION_LAYMAN.md).
For a companion critique with risks and input modes, see [04_INPUT_MODES_AND_RISKS.md](04_INPUT_MODES_AND_RISKS.md).


# Strengths, risks, and input modes (companion)

This companion note captures your unbiased feedback in implementation language, without rewriting the existing docs.

Related docs:
- [01_CURRENT_IMPLEMENTATION_LAYMAN.md](01_CURRENT_IMPLEMENTATION_LAYMAN.md)
- [02_WAF_PILLARS_AND_TOOLS.md](02_WAF_PILLARS_AND_TOOLS.md)
- [03_NEXT_WORKING_PLAN.md](03_NEXT_WORKING_PLAN.md)

---

## 1) Unbiased feedback: strengths and risks

### The strengths

1. **Sensors vs Brain split is the right architecture**
   - **Sensors**: deterministic tools extract facts (Checkov, Infracost, optional diagram parsing).
   - **Brain**: Bedrock (Claude) converts those facts into WAF pillar reasoning and priority.
   - Why this matters: the system behaves like a senior reviewer, not just a rules scanner.

2. **Multi-modal ingestion is a real differentiator**
   - IaC code and architecture images are both first-class inputs.
   - This reduces the common "diagram says one thing, code says another" review gap.

3. **Async lifecycle is demo-safe**
   - `analysis_id` + polling protects UX from long-running CLIs and LLM latency.
   - This avoids request timeout failure during presentations.

### The risks (with mitigations)

1. **Context fragmentation (RAG precision risk)**
   - Risk: specific findings may get generic "why" explanations if retrieval misses exact WAF wording.
   - Mitigation checklist:
     - Curate `server/docs` with concise pillar question snippets.
     - Add retrieval diagnostics (matched chunk IDs/headers in internal logs).
     - Encourage finding text to cite originating signal (`CKV_*`, cost line item, etc.).

2. **In-memory volatility (`store.py`)**
   - Risk: active `analysis_id` data is lost on server restart/crash.
   - Mitigation checklist:
     - Move job metadata/results to SQLite or Redis.
     - Persist status transitions (`queued/running/completed/failed`).
     - Expose clear API response when an unknown `analysis_id` is requested.

3. **Dependency and fallback clarity**
   - Risk: multiple CLIs + two model providers can fail independently and look like "the whole app is broken."
   - Mitigation checklist:
     - Keep partial-result behavior explicit in API `errors[]`.
     - Surface missing key/tool messages in UI as non-fatal warnings.
     - Add a preflight endpoint/section showing tool availability.

---

## 2) Defined input modes (A-D)

### Mode A - IaC Upload (current)
- **Target user**: developer reviewing a project folder.
- **Input**: `.tf`, `.tfvars`, `.yaml`, `.json` uploads.
- **Current processing**:
  - Save files into temp workspace via [server/app/services/analysis_pipeline.py](../server/app/services/analysis_pipeline.py)
  - Run [server/app/services/checkov_runner.py](../server/app/services/checkov_runner.py)
  - Run [server/app/services/infracost_runner.py](../server/app/services/infracost_runner.py)
  - Merge into Bedrock synthesis.

### Mode B - Architecture Vision (current)
- **Target user**: architect/product owner with only a diagram.
- **Input**: `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`.
- **Current processing**:
  - Extract components/notes via [server/app/services/gemini_vision.py](../server/app/services/gemini_vision.py)
  - Pass notes into the same Bedrock WAF reasoning path.

### Mode C - DevOps Bridge (implemented)
- **Target user**: teams with GitHub/GitLab workflows.
- **Input**: repository URL + ref/branch.
- **Current processing**:
  - Clone into sandbox temp dir.
  - Reuse Mode A pipeline (Checkov + Infracost + Bedrock).
- **Value**: review pull-request changes before merge.

### Mode D - Live Audit (implemented, optional per request)
- **Target user**: cloud security / platform team auditing deployed environments.
- **Input**: temporary AWS credentials or cross-account role ARN.
- **Current processing**:
  - Run Prowler or Steampipe against live resources.
  - Normalize findings and merge with Bedrock reasoning.
- **Critical value**: detect architecture drift between code and actual cloud state.

---

## 3) Current vs next matrix

| Mode | Status | Backend path anchors | Notes |
|------|--------|----------------------|-------|
| Mode A: IaC Upload | **Implemented** | [analysis_pipeline.py](../server/app/services/analysis_pipeline.py), [checkov_runner.py](../server/app/services/checkov_runner.py), [infracost_runner.py](../server/app/services/infracost_runner.py) | Core path today |
| Mode B: Diagram Vision | **Implemented (key-dependent)** | [gemini_vision.py](../server/app/services/gemini_vision.py), [analysis_pipeline.py](../server/app/services/analysis_pipeline.py) | Falls back when `GEMINI_API_KEY` missing |
| Mode C: Repo Link | **Implemented** | [github_linker.py](../server/app/services/github_linker.py), [analysis_pipeline.py](../server/app/services/analysis_pipeline.py), [routes_analyze.py](../server/app/api/routes_analyze.py) | Supports `github_url` + optional `github_token` |
| Mode D: Live Audit | **Implemented (optional)** | [prowler_runner.py](../server/app/services/prowler_runner.py), [analysis_pipeline.py](../server/app/services/analysis_pipeline.py), [routes_analyze.py](../server/app/api/routes_analyze.py) | Triggered by `run_live_audit`; optional `prowler_check_ids` override |

---

## 4) Judge/demo guardrails: what to show if X fails

- **Checkov missing**
  - Show: analysis still returns with warning in `errors[]`.
  - Explain: security depth reduced for this run.

- **Infracost missing/API key absent**
  - Show: findings still render; cost panel shows warning state.
  - Explain: cost optimization score is less evidence-backed.

- **Bedrock credentials missing/unavailable**
  - Show: fallback behavior and warning surfaced; no silent blank response.
  - Explain: deterministic tool signals still collected.

- **Gemini key missing**
  - Show: diagram mode produces heuristic note and warning.
  - Explain: visual extraction was skipped, not a total failure.

- **Server restart**
  - Show: old `analysis_id` not found due to in-memory storage.
  - Explain: expected in demo architecture; durable storage is roadmap item.

---

## 5) Roadmap deltas from this feedback

1. **Improve RAG precision first**
   - Add better chunk ranking and internal traceability of retrieved context.

2. **Add durable job store**
   - Replace volatile in-memory job registry with SQLite/Redis.

3. **Harden Mode C (Repo Link)**
   - Add allowlists, branch/ref controls, and clone guardrails.

4. **Harden Mode D (Live Audit)**
   - Tune default Prowler check sets, IAM least privilege, and evidence mapping quality.

---

## Visual: input modes converge to one analysis core

```mermaid
flowchart LR
  modeA[ModeA_IaCUpload] --> analysisCore[AnalysisCore]
  modeB[ModeB_DiagramVision] --> analysisCore
  modeC[ModeC_RepoLink] --> analysisCore
  modeD[ModeD_LiveAudit] --> analysisCore
  analysisCore --> output[Findings_Scores_Remediation]
```

This companion doc is intentionally implementation-aware and should be read together with the phased roadmap in [03_NEXT_WORKING_PLAN.md](03_NEXT_WORKING_PLAN.md).

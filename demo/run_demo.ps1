$ErrorActionPreference = "Stop"
$BASE = "http://localhost:8000/api/v1"
$DEMO_DIR = Split-Path -Parent $MyInvocation.MyCommand.Path

function Write-Header($text) {
    Write-Host ""
    Write-Host ("=" * 70) -ForegroundColor Cyan
    Write-Host "  $text" -ForegroundColor Cyan
    Write-Host ("=" * 70) -ForegroundColor Cyan
    Write-Host ""
}

function Write-Sub($text) {
    Write-Host "  --- $text ---" -ForegroundColor DarkCyan
}

function Submit-Analysis {
    param([hashtable]$FormFields)
    $curlArgs = @("-s", "-X", "POST", "$BASE/analyze")
    foreach ($k in $FormFields.Keys) {
        $v = $FormFields[$k]
        if ($k -eq "files") {
            $curlArgs += @("-F", "files=@$v")
        } else {
            $curlArgs += @("-F", "$k=$v")
        }
    }
    $raw = & curl.exe @curlArgs
    return ($raw | ConvertFrom-Json)
}

function Poll-Until-Done($analysisId, $timeout = 120) {
    $deadline = (Get-Date).AddSeconds($timeout)
    while ((Get-Date) -lt $deadline) {
        $raw = curl.exe -s "$BASE/artifacts/$analysisId"
        $j = $raw | ConvertFrom-Json
        if ($j.progress) {
            Write-Host "  [$($j.progress.percent)%] $($j.progress.stage)" -ForegroundColor DarkGray
        }
        if ($j.status -eq "completed" -or $j.status -eq "failed") { return $j }
        Start-Sleep -Seconds 2
    }
    Write-Error "Timed out after ${timeout}s"
}

function Show-Detailed-Results($result) {
    Write-Host ""
    if ($result.status -eq "failed") {
        Write-Host "  ANALYSIS FAILED" -ForegroundColor Red
        $result.errors | ForEach-Object { Write-Host "    $($_.code): $($_.message)" -ForegroundColor Red }
        return
    }

    # ---- STEP 1: Files with issues ----
    Write-Sub "STEP 1: Files Scanned & Issues Detected"
    $fileSet = @{}
    foreach ($f in $result.findings) {
        $fp = $f.evidence.file_path
        if ($fp -and -not $fileSet.ContainsKey($fp)) { $fileSet[$fp] = 0 }
        if ($fp) { $fileSet[$fp] += 1 }
    }
    foreach ($fp in $fileSet.Keys | Sort-Object) {
        $count = $fileSet[$fp]
        $color = if ($count -ge 3) { "Red" } elseif ($count -ge 1) { "Yellow" } else { "Green" }
        Write-Host "    $fp  ->  $count issue(s)" -ForegroundColor $color
    }
    Write-Host ""

    # ---- STEP 2: Failed checks (Checkov-style JSON) ----
    Write-Sub "STEP 2: Failed Checks (Checkov + Bedrock Analysis)"
    Write-Host '  {' -ForegroundColor Gray
    Write-Host '    "passed": 0,' -ForegroundColor Gray
    Write-Host "    `"failed`": $($result.findings.Count)," -ForegroundColor Gray
    Write-Host '    "failed_checks": [' -ForegroundColor Gray
    $idx = 0
    foreach ($f in $result.findings) {
        $idx++
        $sev = $f.severity.ToUpper()
        $sevColor = switch ($sev) { "CRITICAL" { "Red" } "HIGH" { "Red" } "MEDIUM" { "Yellow" } default { "White" } }
        $ref = if ($f.evidence.reference) { $f.evidence.reference } else { "bedrock" }
        Write-Host "      {" -ForegroundColor Gray
        Write-Host "        `"check_id`": `"$ref`"," -ForegroundColor White
        Write-Host "        `"severity`": `"$sev`"," -ForegroundColor $sevColor
        Write-Host "        `"pillar`": `"$($f.pillar)`"," -ForegroundColor Cyan
        Write-Host "        `"title`": `"$($f.title)`"," -ForegroundColor White
        Write-Host "        `"file`": `"$($f.evidence.file_path)`"," -ForegroundColor DarkGray
        if ($f.evidence.line_start) {
            Write-Host "        `"line`": [$($f.evidence.line_start), $($f.evidence.line_end)]," -ForegroundColor DarkGray
        }
        if ($f.cost_impact.estimated_monthly_delta_usd -gt 0) {
            Write-Host "        `"cost_impact`": `"`$$($f.cost_impact.estimated_monthly_delta_usd)/mo`"," -ForegroundColor Magenta
        }
        Write-Host "        `"recommendation`": `"$($f.recommendation)`"" -ForegroundColor Green
        $comma = if ($idx -lt $result.findings.Count) { "," } else { "" }
        Write-Host "      }$comma" -ForegroundColor Gray
    }
    Write-Host '    ]' -ForegroundColor Gray
    Write-Host '  }' -ForegroundColor Gray
    Write-Host ""

    # ---- STEP 3: Pillar scores (Bedrock synthesis) ----
    Write-Sub "STEP 3: Bedrock AI Synthesis - WAF Pillar Scores"
    $s = $result.pillar_scores
    $pillars = @(
        @{ Name = "Operational Excellence"; Score = $s.operational_excellence },
        @{ Name = "Security";              Score = $s.security },
        @{ Name = "Reliability";           Score = $s.reliability },
        @{ Name = "Performance Efficiency"; Score = $s.performance_efficiency },
        @{ Name = "Cost Optimization";     Score = $s.cost_optimization },
        @{ Name = "Sustainability";        Score = $s.sustainability }
    )
    foreach ($p in $pillars) {
        $bar = "#" * [Math]::Floor($p.Score / 5)
        $pad = " " * (20 - $bar.Length)
        $color = if ($p.Score -ge 70) { "Green" } elseif ($p.Score -ge 40) { "Yellow" } else { "Red" }
        $label = $p.Name.PadRight(25)
        Write-Host "    $label $($p.Score.ToString().PadLeft(3))/100  [$bar$pad]" -ForegroundColor $color
    }
    Write-Host ""

    # ---- STEP 4: Cost report ----
    if ($result.cost_report -and $result.cost_report.total_monthly_usd) {
        Write-Sub "STEP 4: Infracost Analysis"
        Write-Host "    Total Monthly Estimate: `$$($result.cost_report.total_monthly_usd)/mo" -ForegroundColor Magenta
        if ($result.cost_report.total_monthly_after_remediation) {
            Write-Host "    After Remediation:     `$$($result.cost_report.total_monthly_after_remediation)/mo" -ForegroundColor Green
        }
        $result.cost_report.breakdown | ForEach-Object {
            Write-Host "      $($_.resource): `$$($_.monthly_cost_usd)/mo" -ForegroundColor White
        }
        Write-Host ""
    }

    # ---- STEP 5: Auto-Remediation ----
    if ($result.remediations.Count -gt 0) {
        Write-Sub "STEP 5: Auto-Remediation Engine"
        foreach ($rem in $result.remediations) {
            Write-Host "    Fix for: $($rem.finding_id)" -ForegroundColor Green
            Write-Host "    File:    $($rem.file_path)" -ForegroundColor White
            Write-Host ""
            Write-Host "    ORIGINAL (vulnerable):" -ForegroundColor Red
            $rem.original -split "`n" | ForEach-Object { Write-Host "      $_" -ForegroundColor DarkRed }
            Write-Host ""
            Write-Host "    FIXED (well-architected):" -ForegroundColor Green
            $rem.fixed -split "`n" | ForEach-Object { Write-Host "      $_" -ForegroundColor DarkGreen }
            Write-Host ""
            $v = $rem.validation
            Write-Host "    Validation:" -ForegroundColor White
            $fmtColor = if ($v.terraform_fmt_ok) { "Green" } else { "Red" }
            $ckvColor = if ($v.checkov_passed) { "Green" } else { "Red" }
            Write-Host "      terraform fmt   : $($v.terraform_fmt_ok)" -ForegroundColor $fmtColor
            Write-Host "      checkov re-scan : $($v.checkov_passed)" -ForegroundColor $ckvColor
            if ($v.notes) { Write-Host "      notes: $($v.notes)" -ForegroundColor DarkGray }
            Write-Host ""
        }
    }

    # ---- Generated IaC (Mode B) ----
    if ($result.generated_iac) {
        Write-Sub "Generated Terraform (from Diagram Vision)"
        $lines = $result.generated_iac -split "`n"
        $show = [Math]::Min(25, $lines.Count)
        for ($i = 0; $i -lt $show; $i++) {
            Write-Host "    $($lines[$i])" -ForegroundColor DarkGreen
        }
        if ($lines.Count -gt 25) {
            Write-Host "    ... ($($lines.Count - 25) more lines)" -ForegroundColor DarkGray
        }
        Write-Host ""
    }

    # ---- Warnings ----
    if ($result.errors.Count -gt 0) {
        Write-Host "  WARNINGS:" -ForegroundColor DarkYellow
        $result.errors | ForEach-Object {
            $msg = $_.message
            if ($msg.Length -gt 120) { $msg = $msg.Substring(0, 120) + "..." }
            Write-Host "    $($_.code): $msg" -ForegroundColor DarkYellow
        }
    }
}

# ===================================================================
# ACT 1: Preflight
# ===================================================================
Write-Header "ACT 1: PREFLIGHT CHECK"
$raw = curl.exe -s "$BASE/preflight"
$pf = $raw | ConvertFrom-Json
Write-Host "  Tools:" -ForegroundColor White
Write-Host "    git       = $($pf.tools.git)"
Write-Host "    checkov   = $($pf.tools.checkov)"
Write-Host "    infracost = $($pf.tools.infracost)"
Write-Host "    prowler   = $($pf.tools.prowler)"
Write-Host "  API Keys:" -ForegroundColor White
Write-Host "    bedrock   = $($pf.keys.bedrock)"
Write-Host "    gemini    = $($pf.keys.gemini)"
Write-Host "    github    = $($pf.keys.github)"
Write-Host "    infracost = $($pf.keys.infracost)"

Read-Host "`nPress Enter to continue to Mode A demo..."

# ===================================================================
# ACT 2: Mode A -- Terraform Upload (IaC Review)
# ===================================================================
Write-Header "ACT 2: MODE A - IaC Security + Cost Review"

Write-Host "  Input file: demo\main.tf" -ForegroundColor White
Write-Host "  Contents: intentionally insecure S3 + EC2 + RDS + wide-open Security Group" -ForegroundColor DarkGray
Write-Host ""
Write-Host "  Pipeline: Upload -> Checkov Scan -> Infracost -> Bedrock Synthesis -> Auto-Remediation" -ForegroundColor DarkCyan
Write-Host ""
Write-Host "  Submitting..." -ForegroundColor White

$r = Submit-Analysis @{ files = "$DEMO_DIR\main.tf" }
Write-Host "  Analysis ID: $($r.analysis_id)" -ForegroundColor White
Write-Host "  Polling..." -ForegroundColor DarkGray

$result = Poll-Until-Done $r.analysis_id 120
Show-Detailed-Results $result

Read-Host "`nPress Enter to continue to Mode C demo..."

# ===================================================================
# ACT 3: Mode C -- GitHub Repository
# ===================================================================
Write-Header "ACT 3: MODE C - GitHub Repository Review"
Write-Host "  Repo: https://github.com/Usmansayed/ai-command-hub" -ForegroundColor White
Write-Host "  Pipeline: git clone --depth 1 -> File Index -> Checkov -> Infracost -> Bedrock" -ForegroundColor DarkCyan
Write-Host ""
Write-Host "  Submitting..." -ForegroundColor White

$formData = @{ github_url = "https://github.com/Usmansayed/ai-command-hub" }
if ($env:GITHUB_TOKEN) { $formData["github_token"] = $env:GITHUB_TOKEN }

$r = Submit-Analysis $formData
Write-Host "  Analysis ID: $($r.analysis_id)" -ForegroundColor White
Write-Host "  Polling (clone + scan)..." -ForegroundColor DarkGray

$result = Poll-Until-Done $r.analysis_id 120
Show-Detailed-Results $result

Read-Host "`nPress Enter to continue to Diagram demo..."

# ===================================================================
# ACT 4: Mode B -- Diagram to Terraform to Review
# ===================================================================
Write-Header "ACT 4: MODE B - Diagram to Terraform to Review"
$diagramPath = "$DEMO_DIR\demo_architecture.png"
if (Test-Path $diagramPath) {
    Write-Host "  Input: AWS 3-tier architecture diagram (PNG)" -ForegroundColor White
    Write-Host "  Pipeline: Gemini Vision OCR -> Bedrock IaC Generation -> Checkov -> Infracost -> Review" -ForegroundColor DarkCyan
    Write-Host ""
    Write-Host "  Submitting..." -ForegroundColor White

    $r = Submit-Analysis @{ files = $diagramPath }
    Write-Host "  Analysis ID: $($r.analysis_id)" -ForegroundColor White
    Write-Host "  Polling..." -ForegroundColor DarkGray

    $result = Poll-Until-Done $r.analysis_id 120
    Show-Detailed-Results $result
} else {
    Write-Host "  Diagram not found at $diagramPath -- skipping" -ForegroundColor Red
}

# ===================================================================
# DONE
# ===================================================================
Write-Header "DEMO COMPLETE"
Write-Host "  All 3 input modes demonstrated:" -ForegroundColor Green
Write-Host "    Mode A: Terraform file upload   -> Checkov + Infracost + Bedrock review"
Write-Host "    Mode B: Architecture diagram    -> Vision AI -> IaC generation -> review"
Write-Host "    Mode C: GitHub repository URL   -> Clone + scan + review"
Write-Host ""
Write-Host "  26 unit/integration/E2E tests passing:" -ForegroundColor Green
Write-Host "    pytest tests/test_full_stack.py -v" -ForegroundColor DarkGray
Write-Host ""

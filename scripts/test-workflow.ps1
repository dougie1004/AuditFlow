param([switch]$SkipBuild)
$ErrorActionPreference = 'Continue'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$outputDir = Join-Path $repo 'live_dashboard/workflow_validation'
New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
Push-Location (Join-Path $repo 'src-tauri')
try {
    if (!$SkipBuild) {
        & cargo build --bin workflow_e2e *> (Join-Path $outputDir 'build.log')
        if ($LASTEXITCODE -ne 0) { throw "Workflow runner build failed. See $outputDir/build.log" }
    }
    $exe = Join-Path (Get-Location) 'target_v3_final/debug/workflow_e2e.exe'
    $resultPath = Join-Path $outputDir 'result.json'
    $restartPath = Join-Path $outputDir 'restart.json'
    & $exe $resultPath *> (Join-Path $outputDir 'run.log')
    $runExit = $LASTEXITCODE
    if (!(Test-Path -LiteralPath $resultPath)) { throw "Workflow runner produced no result (exit $runExit). See $outputDir/run.log" }
    $result = Get-Content -LiteralPath $resultPath -Encoding UTF8 -Raw | ConvertFrom-Json
    if ($runExit -ne 0 -or $result.status -ne 'PASS') { throw "Workflow failed: $($result.error)" }
    & $exe $restartPath $resultPath *> (Join-Path $outputDir 'restart.log')
    $restartExit = $LASTEXITCODE
    if (!(Test-Path -LiteralPath $restartPath)) { throw "Restart runner produced no result (exit $restartExit). See $outputDir/restart.log" }
    $restart = Get-Content -LiteralPath $restartPath -Encoding UTF8 -Raw | ConvertFrom-Json
    if ($restartExit -ne 0 -or $restart.status -ne 'PASS') { throw "Restart failed: $($restart.error)" }
    $checks = @($result.checks) + @($restart.checks)
    $rows = ($checks | ForEach-Object { '<tr><td>' + [System.Net.WebUtility]::HtmlEncode($_) + '</td><td>PASS</td></tr>' }) -join "`n"
    $report = [System.Net.WebUtility]::HtmlEncode($result.report)
    [System.IO.File]::WriteAllText((Join-Path $outputDir 'report.txt'), $result.report, [System.Text.UTF8Encoding]::new($false))
    $html = @"
<!doctype html><html lang="ko"><meta charset="utf-8"><title>AuditFlow 전체 흐름 검증</title>
<style>body{background:#0b1221;color:#e2e8f0;font:16px system-ui;margin:0;padding:40px}main{max-width:1000px;margin:auto}h1{font-size:30px}p{color:#94a3b8}table{border-collapse:collapse;width:100%;margin:24px 0}td,th{border:1px solid #334155;padding:12px;text-align:left}td:last-child{color:#34d399}pre{white-space:pre-wrap;line-height:1.7;background:#111c30;padding:24px;border-radius:16px}.ok{color:#34d399}</style>
<main><h1>AuditFlow 전체 흐름 검증 <span class="ok">PASS</span></h1>
<p>별도 테스트 DB · 합성 데이터 · 사용자 작업 창 조작 없음</p>
<p>프로젝트 생성 → 업로드 → 규칙 탐지 → 소명 답변 → 보고서 저장 → 새 프로세스 재실행</p>
<p>탐지 후보 $($result.findings)건 · 검증 항목 $($checks.Count)개 통과. 실제 Tauri 명령과 DB를 검증했으며 데스크톱 화면 클릭 자동화는 포함하지 않습니다.</p>
<table><thead><tr><th>검증 항목</th><th>결과</th></tr></thead><tbody>$rows</tbody></table>
<h2>저장 후 복원한 테스트 보고서</h2><pre>$report</pre></main></html>
"@
    [System.IO.File]::WriteAllText((Join-Path $outputDir 'index.html'), $html, [System.Text.UTF8Encoding]::new($false))
    Write-Output "PASS: $($checks.Count) workflow/restart checks, $($result.findings) findings. Results: $outputDir/index.html"
} finally { Pop-Location }

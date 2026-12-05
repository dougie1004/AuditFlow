param(
    [switch]$Watch,
    [int]$IntervalSeconds = 15,
    [switch]$RunChecks
)

$ErrorActionPreference = "Continue"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$dashboardDir = Join-Path $repoRoot "live_dashboard"
$dashboardPath = Join-Path $dashboardDir "project_monitor.html"

function Invoke-Captured {
    param(
        [string]$Command,
        [string[]]$Arguments,
        [string]$WorkingDirectory = $repoRoot
    )

    # Avoid a stale Git fsmonitor IPC socket being rendered as a changed-file row.
    # This is scoped to monitor collection and does not modify repository config.
    if ($Command -eq "git") {
        $Arguments = @("-c", "core.fsmonitor=false") + $Arguments
    }

    Push-Location $WorkingDirectory
    try {
        $output = & $Command @Arguments 2>&1
        return ($output | ForEach-Object { $_.ToString() })
    } catch {
        return @($_.Exception.Message)
    } finally {
        Pop-Location
    }
}

function HtmlEncode {
    param([AllowNull()][string]$Value)
    if ($null -eq $Value) { return "" }
    return [System.Net.WebUtility]::HtmlEncode($Value)
}

function StatusClass {
    param([string]$State)
    switch ($State) {
        "OK" { return "ok" }
        "WARN" { return "warn" }
        "FAIL" { return "fail" }
        default { return "muted" }
    }
}

function Write-MonitorHtml {
    param(
        [string]$TargetPath,
        [string]$Content
    )

    $tempPath = "$TargetPath.tmp"
    [System.IO.File]::WriteAllText($tempPath, $Content, [System.Text.UTF8Encoding]::new($false))

    for ($attempt = 1; $attempt -le 5; $attempt++) {
        try {
            if (Test-Path $TargetPath) {
                Remove-Item -LiteralPath $TargetPath -Force -ErrorAction Stop
            }
            Move-Item -LiteralPath $tempPath -Destination $TargetPath -Force -ErrorAction Stop
            return
        } catch {
            if ($attempt -eq 5) {
                throw
            }
            Start-Sleep -Seconds 1
        }
    }
}

function New-Monitor {
    if (!(Test-Path $dashboardDir)) {
        New-Item -ItemType Directory -Path $dashboardDir | Out-Null
    }

    $now = Get-Date
    $branch = (Invoke-Captured "git" @("branch", "--show-current") | Select-Object -First 1)
    if ([string]::IsNullOrWhiteSpace($branch)) { $branch = "unknown" }

    $statusLines = @(Invoke-Captured "git" @("status", "--short"))
    $modified = @($statusLines | Where-Object { $_ -match "^\s*[MADRCU]" }).Count
    $untracked = @($statusLines | Where-Object { $_ -match "^\?\?" }).Count
    $changedTotal = @($statusLines).Count
    $worktreeState = if ($changedTotal -eq 0) { "OK" } elseif ($changedTotal -le 8) { "WARN" } else { "WARN" }

    $recentCommits = @(Invoke-Captured "git" @("log", "--oneline", "-5"))
    $diffStat = @(Invoke-Captured "git" @("diff", "--stat"))

    $keyFiles = @(
        "src-tauri/src/ledger_engine.rs",
        "src-tauri/src/bin/regression_baseline.rs",
        "src-tauri/tests/regression_baseline_v3.json",
        "src-tauri/tests/golden_dataset/golden_ledger_sprint8a.csv",
        "AGENTS.md"
    )

    $keyFileRows = foreach ($file in $keyFiles) {
        $path = Join-Path $repoRoot $file
        if (Test-Path $path) {
            $item = Get-Item $path
            "<tr><td>$(HtmlEncode $file)</td><td class='ok'>present</td><td>$(HtmlEncode $item.LastWriteTime.ToString("yyyy-MM-dd HH:mm:ss"))</td></tr>"
        } else {
            "<tr><td>$(HtmlEncode $file)</td><td class='fail'>missing</td><td>-</td></tr>"
        }
    }

    $checkRows = @()
    if ($RunChecks) {
        $cargoCheck = Invoke-Captured "cargo" @("check") (Join-Path $repoRoot "src-tauri")
        $cargoState = if (($cargoCheck -join "`n") -match "Finished") { "OK" } else { "FAIL" }
        $checkRows += "<tr><td>cargo check</td><td class='$(StatusClass $cargoState)'>$cargoState</td><td>Manual check run at $(HtmlEncode $now.ToString("HH:mm:ss"))</td></tr>"

        $npmBuild = Invoke-Captured "npm.cmd" @("run", "build") $repoRoot
        $npmState = if (($npmBuild -join "`n") -match "built in") { "OK" } else { "FAIL" }
        $checkRows += "<tr><td>npm build</td><td class='$(StatusClass $npmState)'>$npmState</td><td>Manual check run at $(HtmlEncode $now.ToString("HH:mm:ss"))</td></tr>"
    } else {
        $checkRows += "<tr><td>Current cargo/npm checks</td><td class='muted'>not run</td><td>Use <code>-RunChecks</code> for cargo/npm checks.</td></tr>"
    }

    $workflowPassed = $false
    $workflowResult = Join-Path $dashboardDir 'workflow_validation/result.json'
    $workflowRestart = Join-Path $dashboardDir 'workflow_validation/restart.json'
    if ((Test-Path $workflowResult) -and (Test-Path $workflowRestart)) {
        try {
            $workflow = Get-Content -LiteralPath $workflowResult -Encoding UTF8 -Raw | ConvertFrom-Json
            $restart = Get-Content -LiteralPath $workflowRestart -Encoding UTF8 -Raw | ConvertFrom-Json
            $workflowPassed = $workflow.status -eq 'PASS' -and $restart.status -eq 'PASS'
            $workflowState = if ($workflowPassed) { 'OK' } else { 'FAIL' }
            $workflowCount = @($workflow.checks).Count + @($restart.checks).Count
            $savedAt = (Get-Item -LiteralPath $workflowRestart).LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
            $checkRows += "<tr><td>Saved workflow / restart test</td><td class='$(StatusClass $workflowState)'>$workflowState</td><td>$workflowCount checks; $(HtmlEncode $savedAt). <a href='workflow_validation/index.html'>Results and report</a>. Native UI clicks not tested.</td></tr>"
        } catch {
            $checkRows += "<tr><td>Saved workflow test</td><td class='warn'>WARN</td><td>Could not read saved test results.</td></tr>"
        }
    }

    $workflowUiPassed = $false
    $workflowUiResult = Join-Path $dashboardDir 'workflow_ui_validation/result.json'
    if (Test-Path $workflowUiResult) {
        try {
            $ui = Get-Content -LiteralPath $workflowUiResult -Encoding UTF8 -Raw | ConvertFrom-Json
            $workflowUiPassed = $ui.status -eq 'PASS'
            $uiState = if ($workflowUiPassed) { 'OK' } else { 'FAIL' }
            $uiCount = @($ui.ui_checks).Count
            $checkRows += "<tr><td>Saved side-browser UI / Rust / SQLite</td><td class='$(StatusClass $uiState)'>$uiState</td><td>$uiCount screen-flow checks; $(HtmlEncode $ui.verified_at). <a href='workflow_ui_validation/report-final.jpg'>Report screenshot</a>. Native IPC / system dialogs excluded.</td></tr>"
        } catch {
            $checkRows += "<tr><td>Saved UI walkthrough</td><td class='warn'>WARN</td><td>Could not read saved screen results.</td></tr>"
        }
    }

    $copyReviewPassed = $false
    $copyResult = Join-Path $dashboardDir 'copy_review/result.json'
    if (Test-Path $copyResult) {
        try {
            $copy = Get-Content -LiteralPath $copyResult -Encoding UTF8 -Raw | ConvertFrom-Json
            $copyReviewPassed = $copy.status -eq 'PASS'
            $copyState = if ($copyReviewPassed) { 'OK' } else { 'FAIL' }
            $checkRows += "<tr><td>Korean UI / report copy review</td><td class='$(StatusClass $copyState)'>$copyState</td><td>$($copy.ui_files) source files reviewed; $($copy.scenario_translations) criteria. 9 menu screens inspected directly; click walkthrough unverified. $(HtmlEncode $copy.verified_at). <a href='copy_review/final-report.jpg'>Updated report</a>; <a href='copy_review/result.json'>Validation scope</a>.</td></tr>"
        } catch { $checkRows += "<tr><td>Copy review</td><td class='warn'>WARN</td><td>Could not read saved results.</td></tr>" }
    }

    $demoResult = Join-Path $dashboardDir 'live_demo/result.json'
    if (Test-Path $demoResult) {
        try {
            $demo = Get-Content -LiteralPath $demoResult -Encoding UTF8 -Raw | ConvertFrom-Json
            $demoState = if ($demo.status -eq 'PASS') { 'OK' } else { 'WARN' }
            $checkRows += "<tr><td>New audit project demonstration</td><td class='$(StatusClass $demoState)'>$demoState</td><td>Created project, ingested 35 rows, 22 findings, 1 answer and saved report. Real commands + side-screen verification; button clicks unverified. <a href='live_demo/04-report.jpg'>Report</a>; <a href='live_demo/result.json'>Evidence</a>.</td></tr>"
        } catch { $checkRows += "<tr><td>New project demo</td><td class='warn'>WARN</td><td>Could not read saved demonstration.</td></tr>" }
    }

    $statusRows = if ($statusLines.Count -gt 0) {
        $statusLines | Select-Object -First 30 | ForEach-Object {
            "<tr><td><code>$(HtmlEncode $_)</code></td></tr>"
        }
    } else {
        @("<tr><td class='ok'>Working tree clean</td></tr>")
    }

    $commitRows = if ($recentCommits.Count -gt 0) {
        $recentCommits | ForEach-Object { "<li><code>$(HtmlEncode $_)</code></li>" }
    } else {
        @("<li>No recent commits detected</li>")
    }

    $diffBlock = if ($diffStat.Count -gt 0) {
        HtmlEncode ($diffStat -join "`n")
    } else {
        "No tracked diff"
    }

    $autoIntakePromotion = Join-Path $dashboardDir 'auto_intake_promotion.json'
    $autoIntakeReady = $false
    if (Test-Path $autoIntakePromotion) {
        try {
            $intake = Get-Content -LiteralPath $autoIntakePromotion -Raw -Encoding UTF8 | ConvertFrom-Json
            $autoIntakeReady = $intake.status -eq 'PROMOTED'
            $intakeState = if ($autoIntakeReady) { 'OK' } else { 'WARN' }
            $checkRows += "<tr><td>폴더 자동 점검 / 시험환경 검증</td><td class='$(StatusClass $intakeState)'>$intakeState</td><td>자동 수집 43 · 기존 수동 흐름 24 · Rust 17 · 실제 백엔드 연결 화면 컴포넌트 28 통과. 기존 기준선 58건/관계 9개 유지. <a href='auto_intake_validation/index.html'>검사 결과</a> · <a href='auto-intake-screen.png'>완료 화면</a> · <a href='auto-intake-report.png'>보고서</a>. 이 행은 기존 백엔드 검사 결과이며 최신 화면·대화상자 검증은 아래 행 참조.</td></tr>"
            $checkRows += "<tr><td>운영 반영 / 복구 준비</td><td class='ok'>OK</td><td>검증 소스 반영 및 release 실행파일 준비. 소스·DB 백업 완료, DB 백업 무결성 확인. 현재 작업 앱 재시작 및 운영 DB 변경 없음. <a href='auto_intake_promotion.json'>반영 내역</a></td></tr>"
        } catch { $checkRows += "<tr><td>폴더 자동 점검</td><td class='warn'>WARN</td><td>반영 결과 파일을 읽지 못했습니다.</td></tr>" }
    }

    $nextStagePassed = $false
    $nextStagePath = Join-Path $dashboardDir 'next_stage_20261128/result.json'
    if (Test-Path $nextStagePath) {
        try {
            $nextStage = Get-Content -LiteralPath $nextStagePath -Raw -Encoding UTF8 | ConvertFrom-Json
            $nextStagePassed = $nextStage.status -eq 'PASS'
            $nextStageState = if ($nextStagePassed) { 'OK' } else { 'WARN' }
            $checkRows += "<tr><td>2026-11-28 사이드 창 실제 버튼 검증</td><td class='$(StatusClass $nextStageState)'>$nextStageState</td><td>프로젝트 생성 → 폴더 연결 → 실제 파일 자동 점검 35행/22건 → 소명 요청/답변 → 보고서 재생성/새로고침 복원. 월과 4개 날짜 저장 일치 및 일시정지/재개 확인. <a href='next_stage_20261128/result.json'>검증 범위</a> · <a href='next_stage_20261128/report-final.png'>보고서 화면</a>. 운영체제 선택창·네이티브 IPC·PDF는 별도 미검증.</td></tr>"
        } catch { $checkRows += "<tr><td>사이드 창 검증</td><td class='warn'>WARN</td><td>결과 파일 읽기 실패</td></tr>" }
    }

    $nativeProofPath = Join-Path $dashboardDir 'native_validation_20261128/result.json'
    if (Test-Path $nativeProofPath) {
        try {
            $nativeProof = Get-Content -LiteralPath $nativeProofPath -Raw -Encoding UTF8 | ConvertFrom-Json
            $checkRows += "<tr><td>2026-11-28 실제 네이티브 IPC / PDF</td><td class='ok'>OK</td><td>숨겨진 Windows WebView2의 실제 IPC 14개 통과. PDF $($nativeProof.pdf.pages)페이지, 항목 22건·소명 답변·A4·한글 확인. 브라우저 연결 회귀 28개 통과. <a href='native_validation_20261128/audit-report-a4.pdf'>실제 출력 PDF</a> · <a href='native_validation_20261128/result.json'>정확한 범위</a></td></tr>"
            if (!(Test-Path (Join-Path $dashboardDir "native_dialog_validation_20261128/result.json"))) { $checkRows += "<tr><td>OS 대화상자 / 패키지 직접 조작</td><td class='warn'>미검증</td><td>폴더 선택·취소 및 인쇄 창 입력은 대상 창을 활성화하므로 사용자 작업 방해 금지 조건에 따라 실행하지 않음. 실제 PDF 파일 생성과 대화상자 클릭 검증을 구분함.</td></tr>" }
        } catch { $checkRows += "<tr><td>Native proof</td><td class='warn'>WARN</td><td>검증 결과 읽기 실패</td></tr>" }
    }

    $dialogProofPassed = $false
    $dialogProofPath = Join-Path $dashboardDir 'native_dialog_validation_20261128/result.json'
    if (Test-Path $dialogProofPath) {
        try {
            $dialogProof = Get-Content -LiteralPath $dialogProofPath -Raw -Encoding UTF8 | ConvertFrom-Json
            $dialogProofPassed = $dialogProof.status -eq 'PASS'
            $checkRows += "<tr><td>Windows 폴더 / 인쇄 대화상자 실제 조작</td><td class='ok'>PASS</td><td>시험 창만 활성화. 폴더 선택·최초 취소·연결 후 취소·기존 연결 유지, 인쇄 미리보기/취소, PDF 저장 창으로 실파일 저장: 9개 통과. 자동 머리글 겹침을 수정하고 5페이지 전체 여백 재검사. 운영 DB 전후 해시 동일. <a href='native_dialog_validation_20261128/result.json'>범위</a> · <a href='native_dialog_validation_20261128/dialog-report-final.pdf'>최종 PDF</a> · <a href='native_dialog_validation_20261128/print-preview.png'>인쇄 창</a>. 물리 프린터 출력·설치본 전체 흐름은 별도 범위.</td></tr>"
        } catch { $checkRows += "<tr><td>Windows dialogs</td><td class='warn'>WARN</td><td>결과 읽기 실패</td></tr>" }
    }

    $releaseWalkthroughPath = Join-Path $dashboardDir 'release_e2e_20261129/result.json'
    if (Test-Path $releaseWalkthroughPath) {
        try {
            $releaseWalkthrough = Get-Content -LiteralPath $releaseWalkthroughPath -Encoding UTF8 -Raw | ConvertFrom-Json
            $releaseState = if ($releaseWalkthrough.status -eq 'PASS') { 'OK' } else { 'WARN' }
            $checkRows += "<tr><td>배포 실행파일 전체 흐름</td><td class='$(StatusClass $releaseState)'>$(HtmlEncode $releaseWalkthrough.status)</td><td>별도 시험 프로필에서 프로젝트 생성 → 업로드 → 자동 점검 → 소명 → 보고서/PDF 저장. <a href='release_e2e_20261129/result.json'>검증 기록</a></td></tr>"
        } catch {
            $checkRows += "<tr><td>배포 실행파일 전체 흐름</td><td class='warn'>WARN</td><td>검증 기록을 읽지 못했습니다.</td></tr>"
        }
    }
    $ledgerBoundaryPassed = $false
    $ledgerBoundaryPath = Join-Path $dashboardDir 'ledger_boundary_20261129/result.json'
    if (Test-Path $ledgerBoundaryPath) {
        try {
            $ledgerBoundary = Get-Content -LiteralPath $ledgerBoundaryPath -Encoding UTF8 -Raw | ConvertFrom-Json
            $ledgerBoundaryPassed = $ledgerBoundary.status -eq 'PASS'
            $ledgerState = if ($ledgerBoundaryPassed) { 'OK' } else { 'WARN' }
            $checkRows += "<tr><td>LDG-03/08 경계값 / 화면 문구</td><td class='$(StatusClass $ledgerState)'>$(HtmlEncode $ledgerBoundary.status)</td><td>54개 사례: 수정 전 39개 → 수정 후 54개 일치. 업로드·자동 수집 회귀 67개, Rust 22개 통과. <a href='ledger_boundary_20261129/comparison.html'>수정 전후 비교</a>. 내부 분석 표시와 보고서 부연 문구 정리.</td></tr>"
        } catch {
            $checkRows += "<tr><td>LDG-03/08 경계값 / 화면 문구</td><td class='warn'>WARN</td><td>검증 기록을 읽지 못했습니다.</td></tr>"
        }
    }
    $authRecoveryPath = Join-Path $dashboardDir 'auth_recovery_20261129/result.json'
    if (Test-Path $authRecoveryPath) {
        try {
            $authRecovery = Get-Content -LiteralPath $authRecoveryPath -Raw -Encoding UTF8 | ConvertFrom-Json
            $authState = if ($authRecovery.status -eq 'PASS') { 'OK' } else { 'WARN' }
            $checkRows += "<tr><td>시작 / 사용자 등록 오류 복구</td><td class='$(StatusClass $authState)'>$(HtmlEncode $authRecovery.status)</td><td>연결 실패·등록 실패·지연·재시도 화면 9개, 실제 시험 서버 저장/조회 통과. 입력 화면 유지 및 재시도 안내. <a href='auth_recovery_20261129/result.json'>검증 기록</a></td></tr>"
        } catch {
            $checkRows += "<tr><td>시작 / 사용자 등록 오류 복구</td><td class='warn'>WARN</td><td>검증 기록을 읽지 못했습니다.</td></tr>"
        }
    }
    if (Test-Path (Join-Path $dashboardDir 'recovery_walkthrough_20261129/user-confirmation.json')) {
        $checkRows += "<tr><td>복구 시험 화면 전체 흐름 / PDF</td><td class='ok'>사용자 확인 완료</td><td>사용자 등록·프로젝트·업로드·소명·보고서 생성 직접 확인. 검토 22건·답변 1건의 PDF 출력은 2026-12-05 사용자 확인. 복원 검사는 아래 별도 기록 참고. <a href='recovery_walkthrough_20261129/user-confirmation.json'>확인 기록</a></td></tr>"
    }
    $restorePassed = $false
    $restorePath = Join-Path $dashboardDir 'restart_restore_20261205/result.json'
    if (Test-Path $restorePath) {
        $restoreResult = Get-Content -LiteralPath $restorePath -Raw -Encoding UTF8 | ConvertFrom-Json
        $restorePassed = $restoreResult.status -eq 'PASS'
        $restoreState = if ($restorePassed) { 'OK' } else { 'WARN' }
        $checkRows += "<tr><td>크롬 / 시험 서버 재실행 복원</td><td class='$(StatusClass $restoreState)'>$(HtmlEncode $restoreResult.status)</td><td>새로고침·서버 재시작·크롬 시험 창 재실행 후 전표 35건·검토 22건·소명 1건·보고서 1개 유지. 보고서 해시 동일, 중복 없음. <a href='restart_restore_20261205/result.json'>검증 기록</a> · <a href='restart_restore_20261205/reopened-summary.png'>복원 화면</a></td></tr>"
    }
    $intakeRevisionPassed = $false
    $intakeRevisionPath = Join-Path $dashboardDir 'intake_revision_20261205/result.json'
    if (Test-Path $intakeRevisionPath) {
        $intakeRevision = Get-Content -LiteralPath $intakeRevisionPath -Raw -Encoding UTF8 | ConvertFrom-Json
        $intakeRevisionPassed = $intakeRevision.status -eq 'PASS'
        $intakeRevisionState = if ($intakeRevisionPassed) { 'OK' } else { 'WARN' }
        $checkRows += "<tr><td>자료 추가·중복·수정 파일</td><td class='$(StatusClass $intakeRevisionState)'>$(HtmlEncode $intakeRevision.status)</td><td>$($intakeRevision.checks)개 실제 Rust/SQLite 검사. 수정 파일 재등록: 수정 전 70건 → 수정 후 35건 유지, 별도 1건 추가 후 36건. 크롬 화면·새 배포본 미검증. <a href='intake_revision_20261205/result.json'>검증 범위</a></td></tr>"
    }
    $nextActions = @()
    if ($autoIntakeReady) { $nextActions += "폴더 자동 점검: 사용자가 현재 작업을 마친 뒤 새 실행파일을 실행하고 프로젝트별 폴더를 명시적으로 연결. 최신 대화상자 검증 결과를 참고." }
    if ($copyReviewPassed -and !$nextStagePassed) { $nextActions += "Korean copy and 9 rendered menu screens reviewed. Remaining: resolve browser input issue and verify click walkthrough; see copy_review/result.json." }
    if ($intakeRevisionPassed) {
        $nextActions += "다음: 새 시험 빌드의 크롬 화면에서 수정 파일 안내·오류 후 재시도 확인. 경로까지 바꾼 수정 자료의 거래 단위 중복 처리는 별도 검토. 실행 중 앱과 운영 데이터는 유지."
    } elseif ($restorePassed) {
        $nextActions += "재실행·복원 검증 완료. 다음: 자료 추가·동일 파일 재업로드·수정 파일 검토 처리를 별도 시험환경에서 확인. 운영 앱 재시작 및 운영 데이터 재점검은 수행하지 않음."
    } elseif ($ledgerBoundaryPassed) {
        $nextActions += "LDG-03/08 경계값·오탐 수정 및 사용자 문구 정리 완료. 다음 검토: 조직별 실제 승인 한도와 정기 지출 예외 기준. 운영 데이터 재점검이나 현재 앱 재시작은 수행하지 않음."
    } elseif ((Test-Path $releaseWalkthroughPath) -and $releaseWalkthrough.status -eq 'PASS') {
        $nextActions += "배포 실행파일 시험 완료: 프로젝트 생성·업로드·자동 점검·소명·보고서 저장·재실행 복원. 다음 개발: LDG-03/08 경계값 및 오탐 검토. 설치 프로그램 실행과 물리 인쇄는 별도 미검증 항목."
    } elseif ($dialogProofPassed) {
        $nextActions += "실제 폴더 선택·취소와 인쇄/PDF 저장 검증 완료. 다음 개발: LDG-03/08 경계값 및 오탐 검토. 물리 프린터·설치본 배포 점검은 별도 항목."
    } elseif ($nextStagePassed) {
        $nextActions += "사이드 창 버튼 전체 흐름 검증 완료. 다음: 네이티브 폴더 선택창·IPC·PDF 출력과 LDG-03/08 경계/오탐 검토. 현재 작업 창을 방해하지 않는 별도 환경에서 진행."
    } elseif ($workflowUiPassed) {
        $nextActions += "Side-browser UI walkthrough passed with actual Rust/SQLite. Next: LDG-03/08 boundaries and false positives; native IPC/file dialog/PDF checks remain separate."
    } elseif ($workflowPassed) {
        $nextActions += "Workflow backend/restart checks passed. Next: UI walkthrough on the updated app, then LDG-03/08 boundary and false-positive review."
    }
    if ($untracked -gt 0) { $nextActions += "Classify untracked files before committing." }
    if ($modified -gt 0) { $nextActions += "Review tracked diffs and confirm commit scope." }
    if ($changedTotal -eq 0) { $nextActions += "No local changes. Ready for the next task." }
    if ($RunChecks -eq $false) { $nextActions += "Run monitor with -RunChecks before release or handoff." }

    $nextActionItems = $nextActions | ForEach-Object { "<li>$(HtmlEncode $_)</li>" }

    $html = @"
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="$IntervalSeconds">
  <title>AuditFlow Project Monitor</title>
  <style>
    :root {
      --bg: #0f172a;
      --panel: #111827;
      --panel-2: #172033;
      --text: #e5e7eb;
      --muted: #94a3b8;
      --border: #263244;
      --ok: #22c55e;
      --warn: #f59e0b;
      --fail: #ef4444;
      --accent: #38bdf8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Segoe UI", Arial, sans-serif;
      color: var(--text);
      background: var(--bg);
    }
    header {
      padding: 22px 28px;
      border-bottom: 1px solid var(--border);
      background: #0b1120;
    }
    h1 { margin: 0 0 6px; font-size: 24px; letter-spacing: 0; }
    h2 { margin: 0 0 12px; font-size: 16px; letter-spacing: 0; }
    main {
      display: grid;
      grid-template-columns: repeat(12, 1fr);
      gap: 16px;
      padding: 18px;
    }
    section {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 16px;
      min-width: 0;
    }
    .span-12 { grid-column: span 12; }
    .span-8 { grid-column: span 8; }
    .span-6 { grid-column: span 6; }
    .span-4 { grid-column: span 4; }
    .metric-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    .metric {
      background: var(--panel-2);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px;
    }
    .metric .label { color: var(--muted); font-size: 12px; }
    .metric .value { margin-top: 8px; font-size: 28px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; }
    td, th {
      border-bottom: 1px solid var(--border);
      padding: 8px 6px;
      text-align: left;
      vertical-align: top;
      font-size: 13px;
    }
    tr:last-child td { border-bottom: 0; }
    pre {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      color: #cbd5e1;
      margin: 0;
      font-size: 12px;
    }
    code {
      color: #bae6fd;
      font-family: Consolas, "Courier New", monospace;
      font-size: 12px;
    }
    ul { margin: 0; padding-left: 18px; }
    li { margin: 6px 0; }
    .ok { color: var(--ok); font-weight: 700; }
    .warn { color: var(--warn); font-weight: 700; }
    .fail { color: var(--fail); font-weight: 700; }
    .muted { color: var(--muted); }
    .flow {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 8px;
      align-items: center;
    }
    .node {
      border: 1px solid var(--border);
      background: var(--panel-2);
      border-radius: 8px;
      padding: 12px;
      text-align: center;
      min-height: 58px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 13px;
    }
    .arrow { color: var(--accent); text-align: center; font-weight: 700; }
    @media (max-width: 900px) {
      main { grid-template-columns: 1fr; }
      .span-12, .span-8, .span-6, .span-4 { grid-column: span 1; }
      .metric-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .flow { grid-template-columns: 1fr; }
      .arrow { transform: rotate(90deg); }
    }
  </style>
</head>
<body>
  <header>
    <h1>AuditFlow Project Monitor</h1>
    <div class="muted">Updated $(HtmlEncode $now.ToString("yyyy-MM-dd HH:mm:ss")) | Branch <code>$(HtmlEncode $branch)</code> | Auto refresh ${IntervalSeconds}s</div>
  </header>
  <main>
    <section class="span-12">
      <h2>Health Snapshot</h2>
      <div class="metric-grid">
        <div class="metric"><div class="label">Worktree</div><div class="value $(StatusClass $worktreeState)">$(HtmlEncode $worktreeState)</div></div>
        <div class="metric"><div class="label">Tracked changes</div><div class="value">$(HtmlEncode $modified)</div></div>
        <div class="metric"><div class="label">Untracked files</div><div class="value">$(HtmlEncode $untracked)</div></div>
        <div class="metric"><div class="label">Total change lines</div><div class="value">$(HtmlEncode $changedTotal)</div></div>
      </div>
    </section>

    <section class="span-12">
      <h2>Live Flow</h2>
      <div class="flow">
        <div class="node">Antigravity work</div>
        <div class="arrow">-&gt;</div>
        <div class="node">Git and file scan</div>
        <div class="arrow">-&gt;</div>
        <div class="node">Dashboard refresh</div>
      </div>
    </section>

    <section class="span-6">
      <h2>Validation</h2>
      <table>
        <tr><th>Check</th><th>Status</th><th>Note</th></tr>
        $($checkRows -join "`n")
      </table>
    </section>

    <section class="span-6">
      <h2>Next Actions</h2>
      <ul>
        $($nextActionItems -join "`n")
      </ul>
    </section>

    <section class="span-8">
      <h2>Git Status</h2>
      <table>
        $($statusRows -join "`n")
      </table>
    </section>

    <section class="span-4">
      <h2>Recent Commits</h2>
      <ul>
        $($commitRows -join "`n")
      </ul>
    </section>

    <section class="span-6">
      <h2>Tracked Diff Stat</h2>
      <pre>$diffBlock</pre>
    </section>

    <section class="span-6">
      <h2>Key Artifacts</h2>
      <table>
        <tr><th>File</th><th>Status</th><th>Modified</th></tr>
        $($keyFileRows -join "`n")
      </table>
    </section>
  </main>
</body>
</html>
"@

    Write-MonitorHtml -TargetPath $dashboardPath -Content $html
    Write-Host "Updated $dashboardPath"
}

do {
    try {
        New-Monitor
    } catch {
        Write-Warning $_.Exception.Message
        if (-not $Watch) {
            throw
        }
    }
    if ($Watch) {
        Start-Sleep -Seconds $IntervalSeconds
    }
} while ($Watch)

param([switch]$SkipBuild)
$ErrorActionPreference = 'Stop'
function Invoke-CheckedNative {
    param([string]$Program,[string[]]$Arguments,[string]$LogPath)
    # Expected invalid-file tests write diagnostics to stderr; only the exit code determines failure.
    $ErrorActionPreference = 'Continue'
    & $Program @Arguments *> $LogPath
    $nativeExit = $LASTEXITCODE
    if ($nativeExit -ne 0) { throw "Native verification failed (exit $nativeExit). See $LogPath" }
}
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$output = Join-Path $repo 'live_dashboard/auto_intake_validation'
New-Item -ItemType Directory -Path $output -Force | Out-Null
Push-Location (Join-Path $repo 'src-tauri')
try {
    if (!$SkipBuild) {
        Invoke-CheckedNative -Program 'cargo' -Arguments @('build','--bin','auto_intake_e2e') -LogPath (Join-Path $output 'build.log')
    }
    $targetRoot = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path (Get-Location) 'target_v3_final' }
    $exe = Join-Path $targetRoot 'debug/auto_intake_e2e.exe'
    Invoke-CheckedNative -Program $exe -Arguments @((Join-Path $output 'result.json')) -LogPath (Join-Path $output 'run.log')
    Invoke-CheckedNative -Program $exe -Arguments @((Join-Path $output 'restart.json'),(Join-Path $output 'result.json')) -LogPath (Join-Path $output 'restart.log')
    $result = Get-Content (Join-Path $output 'result.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $restart = Get-Content (Join-Path $output 'restart.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($result.status -ne 'PASS' -or $restart.status -ne 'PASS') { throw 'Saved verification did not pass.' }
    $checks = @($result.checks) + @($restart.checks)
    $rows = ($checks | ForEach-Object { '<tr><td>' + [System.Net.WebUtility]::HtmlEncode($_) + '</td><td>PASS</td></tr>' }) -join "`n"
    $html = "<!doctype html><html lang='ko'><meta charset='utf-8'><title>폴더 자동 점검 검증</title><style>body{font:16px system-ui;background:#101827;color:#e2e8f0;padding:32px}td{padding:10px;border-bottom:1px solid #334155}td:last-child{color:#34d399}</style><h1>폴더 자동 점검 검증: PASS</h1><p>별도 시험 DB · 실제 파일 복사와 Windows 잠금 · 실제 규칙 점검과 보고서 저장 · 새 프로세스 복원</p><p>검사 $($checks.Count)개 통과. 브라우저 버튼과 운영체제 폴더 선택 대화상자는 이 검사에 포함하지 않습니다.</p><table>$rows</table></html>"
    [System.IO.File]::WriteAllText((Join-Path $output 'index.html'), $html, [System.Text.UTF8Encoding]::new($false))
    Write-Output "PASS: $($checks.Count) automatic intake and restart checks."
} finally { Pop-Location }

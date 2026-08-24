# deploy.ps1 — Token Monitor 重打包部署(win-unpacked 原地跑,不用便携 exe)
# 用法: 在 source\ 下直接跑 .\deploy.ps1;背景见 Obsidian 项目\Token Monitor.md
$src = $PSScriptRoot
$app = Join-Path (Split-Path $src -Parent) 'app'

Get-Process 'Token Monitor' -ErrorAction SilentlyContinue | Stop-Process -Force
Write-Host '1/3 npm run dist:win ...'
Push-Location $src
npm run dist:win
$build = $LASTEXITCODE
Pop-Location
if ($build -ne 0) { Write-Host "❌ 打包失败(exit $build),中止"; exit 1 }

Write-Host "2/3 覆盖 $app ..."
robocopy (Join-Path $src 'dist\win-unpacked') $app /MIR /NFL /NDL /NJH /NJS
if ($LASTEXITCODE -ge 8) {
    Write-Host "❌ robocopy 失败(exit $LASTEXITCODE)。若是文件占用/权限异常,先把 app\ 整目录改名保底再重跑(参考 07-18 部署记录)"
    exit 1
}

Write-Host '3/3 启动新版 ...'
Start-Process (Join-Path $app 'Token Monitor.exe')
Write-Host '✅ 部署完成'

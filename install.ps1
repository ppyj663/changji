[CmdletBinding()]
param(
    [string]$BinDirectory = (Join-Path $env:LOCALAPPDATA 'changji\bin'),
    [switch]$NoPathUpdate
)

$ErrorActionPreference = 'Stop'

function Invoke-Step {
    param([string]$Executable, [string[]]$Arguments, [string]$Failure)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Failure（退出码 $LASTEXITCODE）。" }
}

function Test-PathEntry {
    param([string]$Entries, [string]$Directory)
    foreach ($item in ($Entries -split ';')) {
        if ([Environment]::ExpandEnvironmentVariables($item.Trim().Trim('"')).TrimEnd('\') -ieq $Directory.TrimEnd('\')) {
            return $true
        }
    }
    return $false
}

try {
    $root = $PSScriptRoot
    $node = Get-Command 'node.exe' -CommandType Application -ErrorAction SilentlyContinue
    if (-not $node) { throw '请先安装 Node.js 22.13 或更新版本，再打开新的 PowerShell。' }
    $nodeVersion = & $node.Source -p 'process.versions.node'
    if ($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^\d+\.\d+\.\d+$' -or [version]$nodeVersion -lt [version]'22.13.0') {
        throw "需要 Node.js 22.13 或更新版本，当前版本为 $nodeVersion。"
    }
    Write-Host "通过 · Node.js $nodeVersion"

    $manifest = Get-Content -LiteralPath (Join-Path $root 'package.json') -Encoding UTF8 -Raw | ConvertFrom-Json
    if ($manifest.packageManager -notmatch '^pnpm@(\d+\.\d+\.\d+)$') { throw 'package.json 缺少有效的 pnpm 版本。' }
    $pnpmVersion = $Matches[1]
    $bin = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BinDirectory)
    $cmdPath = Join-Path $bin 'changji.cmd'
    $loaderPath = Join-Path $bin 'changji-launcher.mjs'
    foreach ($file in @($cmdPath, $loaderPath)) {
        if (Test-Path -LiteralPath $file) {
            $existing = Get-Item -LiteralPath $file -Force
            if ($existing.PSIsContainer -or ($existing.Attributes -band [IO.FileAttributes]::ReparsePoint) -or
                (Get-Content -LiteralPath $file -Encoding UTF8 -TotalCount 1) -notmatch '^(?:@rem|//) changji installer$') {
                throw "安装位置已有其他文件 $file。请指定另一个 -BinDirectory。"
            }
        }
    }

    Push-Location -LiteralPath $root
    try {
        $pnpm = Get-Command 'pnpm.cmd' -CommandType Application -ErrorAction SilentlyContinue
        $detected = if ($pnpm) { & $pnpm.Source --version }
        if ($detected -ne $pnpmVersion) {
            $toolBin = Join-Path $bin 'tools'
            [void][IO.Directory]::CreateDirectory($toolBin)
            $env:Path = "$toolBin;$env:Path"
            $corepack = Get-Command 'corepack.cmd' -CommandType Application -ErrorAction SilentlyContinue
            if ($corepack) {
                Write-Host "启用 Corepack · pnpm $pnpmVersion"
                $downloadPrompt = $env:COREPACK_ENABLE_DOWNLOAD_PROMPT
                try {
                    $env:COREPACK_ENABLE_DOWNLOAD_PROMPT = '0'
                    Invoke-Step $corepack.Source @('enable', '--install-directory', $toolBin, 'pnpm') 'Corepack 启用失败'
                    $detected = & (Join-Path $toolBin 'pnpm.cmd') --version
                    if ($LASTEXITCODE -ne 0) { $detected = $null }
                } catch {
                    Write-Host "Corepack 无法准备 pnpm，将尝试 npm。$($_.Exception.Message)"
                } finally {
                    $env:COREPACK_ENABLE_DOWNLOAD_PROMPT = $downloadPrompt
                }
            }
            if ($detected -ne $pnpmVersion) {
                $npm = Get-Command 'npm.cmd' -CommandType Application -ErrorAction SilentlyContinue
                if (-not $npm) { throw '找不到 npm。请修复 Node.js 安装后重试。' }
                Write-Host "安装 pnpm 到用户目录 · $pnpmVersion"
                $toolBin = Join-Path $bin 'npm-tools'
                [void][IO.Directory]::CreateDirectory($toolBin)
                Invoke-Step $npm.Source @('install', '--global', '--prefix', $toolBin, "pnpm@$pnpmVersion") 'pnpm 安装失败，请检查网络和目录权限'
                $env:Path = "$toolBin;$env:Path"
            }
            $pnpm = Get-Command 'pnpm.cmd' -CommandType Application -ErrorAction Stop
        }

        Write-Host '安装场记依赖'
        Invoke-Step $pnpm.Source @('install', '--frozen-lockfile') '依赖安装失败，请检查网络和 pnpm 输出'
        Write-Host '构建场记'
        Invoke-Step $pnpm.Source @('build') '场记构建失败，请查看上方构建输出'
    } finally {
        Pop-Location
    }

    [void][IO.Directory]::CreateDirectory($bin)
    $entry = Join-Path $root 'packages\cli\bin\changji.js'
    $pathJson = ConvertTo-Json -Compress -InputObject $entry
    $loader = @(
        '// changji installer'
        "import { pathToFileURL } from 'node:url';"
        "import { existsSync } from 'node:fs';"
        "const entry = $pathJson;"
        "if (existsSync(entry)) await import(pathToFileURL(entry).href);"
        "else { console.error('找不到场记源码目录。请在新位置重新运行 install.ps1。'); process.exitCode = 1; }"
    ) -join [Environment]::NewLine
    $launcher = @(
        '@rem changji installer'
        '@echo off'
        'node "%~dp0changji-launcher.mjs" %*'
        'exit /b %errorlevel%'
    ) -join [Environment]::NewLine
    $utf8 = New-Object System.Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($loaderPath, $loader + [Environment]::NewLine, $utf8)
    [IO.File]::WriteAllText($cmdPath, $launcher + [Environment]::NewLine, [Text.Encoding]::ASCII)
    if (-not (Test-PathEntry $env:Path $bin)) { $env:Path = "$bin;$env:Path" }
    Invoke-Step $cmdPath @('--version') '安装后的命令验证失败'
    Write-Host "安装完成 · $cmdPath"

    if (-not $NoPathUpdate) {
        try {
            $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey('Environment')
            try {
                $userPath = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
                if (-not (Test-PathEntry $userPath $bin)) {
                    $newPath = if ($userPath) { "$bin;$userPath" } else { $bin }
                    [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
                }
            } finally {
                $key.Dispose()
            }
            Write-Host '已配置用户 PATH。重新打开终端后可直接运行 changji。'
        } catch {
            Write-Warning "无法更新用户 PATH。请手动将以下目录加入用户 PATH，或直接运行启动器。$bin"
        }
    }
} catch {
    throw "场记安装失败。$($_.Exception.Message)"
}

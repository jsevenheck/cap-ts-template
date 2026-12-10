# Installs RTK and Trail for the current Windows user, then offers opt-in,
# user-global integrations for Claude Code and Pi. Does not edit this repository.
$ErrorActionPreference = 'Stop'

function Confirm-Action([string]$Prompt) {
    return (Read-Host "$Prompt [y/N]") -match '^(y|yes)$'
}

function Test-Rtk {
    try {
        & rtk --version *> $null
        if ($LASTEXITCODE -ne 0) { return $false }
        & rtk gain *> $null
        return ($LASTEXITCODE -eq 0)
    } catch { return $false }
}

function Install-Rtk {
    if ($env:PROCESSOR_ARCHITECTURE -notin @('AMD64', 'x86_64')) {
        throw "Automatic RTK download supports Windows x64 only. Install the matching binary from https://github.com/rtk-ai/rtk/releases"
    }

    $installDir = Join-Path $HOME '.local\bin'
    $target = Join-Path $installDir 'rtk.exe'
    if (Test-Path $target) {
        throw "Refusing to replace existing $target. Verify/remove it manually, then rerun."
    }
    New-Item -ItemType Directory -Force -Path $installDir | Out-Null

    Write-Host 'Finding the latest official RTK Windows x64 release...'
    $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/rtk-ai/rtk/releases/latest'
    $asset = $release.assets | Where-Object { $_.name -eq 'rtk-x86_64-pc-windows-msvc.zip' } | Select-Object -First 1
    if (-not $asset) { throw "No official Windows x64 asset found in RTK release $($release.tag_name)." }

    $tempDir = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
    New-Item -ItemType Directory -Path $tempDir | Out-Null
    try {
        $zipPath = Join-Path $tempDir $asset.name
        Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $zipPath
        Expand-Archive -LiteralPath $zipPath -DestinationPath (Join-Path $tempDir 'unpacked')
        $binary = Get-ChildItem -Path (Join-Path $tempDir 'unpacked') -Filter 'rtk.exe' -File -Recurse | Select-Object -First 1
        if (-not $binary) { throw 'The official RTK archive did not contain rtk.exe.' }
        Copy-Item -LiteralPath $binary.FullName -Destination $target
    } finally {
        Remove-Item -LiteralPath $tempDir -Recurse -Force -ErrorAction SilentlyContinue
    }

    # Add a single user-level PATH entry; never replace the user's PATH.
    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $entries = @($userPath -split ';' | Where-Object { $_ })
    if (-not ($entries | Where-Object { $_.TrimEnd('\') -ieq $installDir.TrimEnd('\') })) {
        $newPath = (@($entries) + $installDir) -join ';'
        [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
    }
    if (($env:Path -split ';' | Where-Object { $_.TrimEnd('\') -ieq $installDir.TrimEnd('\') }).Count -eq 0) {
        $env:Path = "$installDir;$env:Path"
    }
}

$rtkCommand = Get-Command rtk -ErrorAction SilentlyContinue
if (-not $rtkCommand) {
    Write-Host 'Installing RTK (Rust Token Killer) from its official GitHub release...'
    Install-Rtk
} else {
    Write-Host "RTK command found at $($rtkCommand.Source); verifying it is Rust Token Killer..."
}
if (-not (Test-Rtk)) {
    throw "'rtk --version' or 'rtk gain' failed. Refusing to replace or configure this command. See https://github.com/rtk-ai/rtk"
}
& rtk --version

if (-not (Get-Command trail -ErrorAction SilentlyContinue)) {
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'Node.js/npm is required to install the Trail CLI.' }
    Write-Host 'Installing Trail CLI globally with npm...'
    & npm install --global '@trailhq/trail-code'
    if ($LASTEXITCODE -ne 0) { throw 'npm failed to install Trail.' }
} else {
    Write-Host 'Trail command already exists; leaving it installed as-is.'
    & trail --version *> $null
    if ($LASTEXITCODE -ne 0) { throw "An unrelated or broken 'trail' command is on PATH; refusing to replace it." }
}
if (-not (Get-Command trail -ErrorAction SilentlyContinue)) { throw "Trail is not on PATH. Check npm's global bin directory." }

Write-Host "`nGlobal CLI installation is complete. Integration setup is optional and does not touch this repository."

if (Confirm-Action 'Preview and install RTK global Claude Code hook/instructions?') {
    & rtk init --global --dry-run
    if ($LASTEXITCODE -eq 0) {
        if (Confirm-Action 'Apply the RTK Claude Code changes shown above?') {
            & rtk init --global
            if ($LASTEXITCODE -ne 0) { throw 'RTK Claude Code setup failed.' }
        }
    } else {
        Write-Warning 'RTK dry-run failed; skipped Claude Code changes. Update RTK or review its help first.'
    }
}

if (Confirm-Action 'Preview and install RTK global Pi extension?') {
    & rtk init --agent pi --global --dry-run
    if ($LASTEXITCODE -eq 0) {
        if (Confirm-Action 'Apply the RTK Pi extension shown above?') {
            & rtk init --agent pi --global
            if ($LASTEXITCODE -ne 0) { throw 'RTK Pi setup failed.' }
        }
    } else {
        Write-Warning 'This RTK version may not support Pi integration; skipped.'
    }
}

if ((Get-Command pi -ErrorAction SilentlyContinue) -and (Confirm-Action 'Install third-party pi-graft globally in Pi? (It runs extension code.)')) {
    & pi install npm:pi-graft
    if ($LASTEXITCODE -ne 0) { throw 'Pi failed to install pi-graft.' }
} elseif (-not (Get-Command pi -ErrorAction SilentlyContinue)) {
    Write-Host 'Pi CLI not found; skipped pi-graft. After installing Pi, run: pi install npm:pi-graft'
}

if (Get-Command claude -ErrorAction SilentlyContinue) {
    & claude mcp get trail *> $null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Claude Code already has an MCP server named 'trail'; leaving it unchanged."
    } elseif (Confirm-Action 'Register Trail MCP for all Claude Code projects (user scope)?') {
        & claude mcp add --scope user trail -- npx -y '@trailhq/trail-code' mcp
        if ($LASTEXITCODE -ne 0) { throw 'Claude Code failed to register the Trail MCP server.' }
    }
} else {
    Write-Host 'Claude Code CLI not found; skipped user-scoped Trail MCP registration.'
}

Write-Host "`nDone. Trail creates a separate local graph per repo; in each repo run: trail build"
Write-Host 'For Trail project-local Claude wiring, preview first: trail init --agents claude --dry-run'
Write-Host 'For Pi instructions, pi-graft documents: trail init --agents agents'

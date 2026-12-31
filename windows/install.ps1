# Puts DocDesk on this PC and adds an icon to the Desktop and Start menu.
# Run it again at any time to update. Your documents are kept in a separate folder and are not touched.
$ErrorActionPreference = 'Stop'
try {
    $source = Join-Path (Split-Path -Parent $PSScriptRoot) 'app'
    $folder = Join-Path $env:LOCALAPPDATA 'DocDesk'
    $app    = Join-Path $folder 'app'
    $data   = Join-Path $folder 'data'

    # Microsoft Edge comes with Windows 10 and 11. It shows DocDesk in its own window.
    $edge = @(
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\Application\msedge.exe')
    ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $edge) { throw 'Microsoft Edge was not found. Install it from microsoft.com/edge, then run this again.' }

    New-Item -ItemType Directory -Force -Path $folder, $data | Out-Null
    if (Test-Path -LiteralPath $app) { Remove-Item -LiteralPath $app -Recurse -Force }
    Copy-Item -LiteralPath $source -Destination $app -Recurse
    Get-ChildItem -LiteralPath $app -Recurse -File | Unblock-File

    $page = ([Uri](Join-Path $app 'index.html')).AbsoluteUri
    $shell = New-Object -ComObject WScript.Shell
    foreach ($place in 'Desktop', 'Programs') {
        $link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath($place)) 'DocDesk.lnk'))
        $link.TargetPath = $edge
        $link.Arguments = "--app=`"$page`" --user-data-dir=`"$data`" --no-first-run --no-default-browser-check"
        $link.IconLocation = (Join-Path $app 'icon.ico') + ',0'
        $link.WorkingDirectory = $folder
        $link.Description = 'Business documents on your letterhead'
        $link.Save()
    }
    Write-Host ''
    Write-Host '  DocDesk is ready. Double-click the DocDesk icon on your Desktop.' -ForegroundColor Green
    Write-Host '  You can delete the folder you downloaded.'
} catch {
    Write-Host ''
    Write-Host "  Setup did not finish. $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

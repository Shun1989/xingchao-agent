# Windows PowerShell 5.1, x64, STA. Trusted application resource, no user-provided code.
param([switch]$CompileOnly)
$ErrorActionPreference = "Stop"
$WarningPreference = "SilentlyContinue"
$ProgressPreference = "SilentlyContinue"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

try {
    if (-not [Environment]::Is64BitProcess -or [Threading.Thread]::CurrentThread.ApartmentState -ne 'STA') {
        throw 'unsupported'
    }
    # Prefer the installed x64 PIAs. No downloads, user search paths, or COM server activation.
    $folder = [Environment]::GetFolderPath('ProgramFiles')
    $installations = @(Get-ChildItem -LiteralPath 'HKLM:\SOFTWARE\SolidWorks' -ErrorAction SilentlyContinue |
        Where-Object { $_.PSChildName -match '^SOLIDWORKS 20[2-9]\d$' } |
        Sort-Object PSChildName -Descending |
        ForEach-Object { (Get-ItemProperty -LiteralPath ($_.PSPath + '\Setup') -ErrorAction SilentlyContinue).'SolidWorks Folder' })
    $installations += [IO.Path]::Combine($folder, 'SOLIDWORKS Corp', 'SOLIDWORKS')
    $interop = $null
    foreach ($item in $installations) {
        if (-not $item -or $item -notmatch '^[a-zA-Z]:\\') { continue }
        $candidate = [IO.Path]::Combine($item, 'api', 'redist', 'SolidWorks.Interop.sldworks.dll')
        if ([IO.File]::Exists($candidate)) { $interop = $candidate; break }
    }
    if (-not $interop) { throw 'unsupported' }
    $lib = [Reflection.Assembly]::LoadFrom($interop)
    Add-Type -AssemblyName System.Web.Extensions
    $web = [System.Web.Script.Serialization.JavaScriptSerializer].Assembly
    $source = [IO.File]::ReadAllText([IO.Path]::Combine($PSScriptRoot, 'SolidWorksInspection.cs'))
    Add-Type -TypeDefinition $source -Language CSharp -ReferencedAssemblies @('System.dll', 'System.Core.dll', $lib.Location, $web.Location)
    if ($CompileOnly) { [Console]::WriteLine('compiled'); exit 0 }
    $target = $env:XINGCHAO_SW_TARGET
    if (-not $target -or $target -notmatch '^[a-zA-Z]:\\.*\.sldasm$' -or -not [IO.File]::Exists($target)) {
        throw 'invalid'
    }
    [Console]::WriteLine([Xingchao.SolidWorksInspection]::Read($target, $env:XINGCHAO_SW_OPTIONS))
} catch {
    # Only fixed stage names cross the pipe, never a COM diagnostic, path or document title.
    if ($CompileOnly) { [Console]::Error.WriteLine($_.Exception.Message) }
    else {
        $issue = $_.Exception.GetBaseException().Message
        if ($issue -notmatch '^sw-[a-z-]{1,40}$') {
            $issue = 'sw-unavailable'
            if ('Xingchao.SolidWorksInspection' -as [type]) {
                $issue = 'sw-failed-' + [Xingchao.SolidWorksInspection]::Stage
            }
        }
        [Console]::Error.WriteLine($issue)
    }
    exit 1
}

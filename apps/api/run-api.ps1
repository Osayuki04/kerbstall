# Runs the API from its built jar, without a Gradle daemon beside it, so it uses far less memory than
# `./gradlew bootRun`. Reads .env.local like bootRun does.
#
#   ./run-api.ps1              run the last build (builds first if there is none)
#   ./run-api.ps1 -Build       build the current code, then run it
#   ./run-api.ps1 -Port 8091   another port
param([int]$Port = 0, [switch]$Build)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

function Find-Jar {
    Get-ChildItem build/libs -Filter *.jar -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -notlike "*-plain.jar" } |
        Sort-Object LastWriteTime -Descending | Select-Object -First 1
}

$jar = Find-Jar
if ($Build -or -not $jar) {
    ./gradlew.bat bootJar --no-daemon -q
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $jar = Find-Jar
}
if (-not $env:SPRING_PROFILES_ACTIVE) { $env:SPRING_PROFILES_ACTIVE = "local" }
if ($Port -gt 0) { $env:PORT = "$Port" }
Write-Host "Starting $($jar.Name) (built $($jar.LastWriteTime))"
java -Xmx768m -XX:+UseSerialGC -jar $jar.FullName

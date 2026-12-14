# Lab 7 (T-068 / T-070) coverage gate recompute script (Windows / PowerShell)
#
# Single source of truth: merged unit + integration test line coverage.
# Unit and IT run in two Maven invocations and append into one exec file, so every
# recompute uses a timestamped exec to prevent leftovers from a previous build.
# The gate (BUNDLE line >= 0.70 plus 10 core aggregate classes) is evaluated in the
# co-coverage module during the verify phase of the second invocation.
#
# Prerequisites: Docker reachable (`docker info` prints a Server Version).
# The integration phase pulls its own mysql:8.4 and redis:7-alpine through Testcontainers, so no local
# MySQL / Redis instance or fixed port (3307 / 6379) is required any more.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/lab7/verify-coverage.ps1

$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = (Resolve-Path (Join-Path $scriptDir '..\..')).Path
Set-Location $repoRoot
$pom = Join-Path $repoRoot 'backend\pom.xml'
$execName = 'jacoco-all-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.exec'
$execPath = Join-Path $repoRoot ('target\' + $execName)

Write-Host "[1/2] unit test pass (gate skipped): $execName"
$cmd1 = 'mvn.cmd -B -ntp -f "' + $pom + '" clean verify -DskipITs -Djacoco.check.skip=true -Djacoco.merged.datafile="' + $execPath + '"'
& cmd /c $cmd1
if ($LASTEXITCODE -ne 0) { throw "unit pass failed, exit=$LASTEXITCODE" }

Write-Host "[2/2] integration test pass + two level coverage gate"
$cmd2 = 'mvn.cmd -B -ntp -f "' + $pom + '" verify -Dsurefire.skip=true -Djacoco.merged.datafile="' + $execPath + '"'
& cmd /c $cmd2
if ($LASTEXITCODE -ne 0) { throw "coverage gate failed, exit=$LASTEXITCODE" }

Write-Host ""
Write-Host "GATE PASSED. artifacts:"
Write-Host "  merged exec : $execPath"
Write-Host "  html report : $repoRoot\backend\co-coverage\target\site\jacoco\index.html"
Write-Host "  csv detail  : $repoRoot\backend\co-coverage\target\site\jacoco\jacoco.csv"


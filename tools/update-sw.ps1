# Cập nhật danh sách file và số phiên bản trong sw.js trước mỗi lần upload bản mới.
# Chạy trong thư mục pdf-tool:  powershell -File tools\update-sw.ps1
$root = Split-Path -Parent $PSScriptRoot
$skip = '^(sw\.js|README\.md|vendor/README\.md|tools/.*|vendor/tesseract/.*)$'
$files = Get-ChildItem -Path $root -Recurse -File |
  ForEach-Object { $_.FullName.Substring($root.Length + 1).Replace('\', '/') } |
  Where-Object { $_ -notmatch $skip -and $_ -notmatch '(^|/)\.' } |
  Sort-Object
$list = (@("  './'") + ($files | ForEach-Object { "  '$_'" })) -join ",`r`n"
$swPath = Join-Path $root 'sw.js'
$sw = [IO.File]::ReadAllText($swPath)
$sw = [regex]::Replace($sw, '(?s)// FILES-START.*?// FILES-END', "// FILES-START`r`nconst FILES = [`r`n$list`r`n];`r`n// FILES-END")
$ver = Get-Date -Format 'yyyy-MM-dd-HHmm'
$sw = [regex]::Replace($sw, "const VERSION = '[^']*';", "const VERSION = '$ver';")
[IO.File]::WriteAllText($swPath, $sw, (New-Object System.Text.UTF8Encoding $false))
"sw.js: phien ban $ver, $($files.Count + 1) file"

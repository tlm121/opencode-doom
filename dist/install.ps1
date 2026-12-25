$c=$env:XDG_CONFIG_HOME;if(!$c){$c="$HOME/.config"}
$c=$c -replace '\\','/'
$p="$c/opencode/doom";ni -ItemType Directory -Force $p >$null;cpi "$PSScriptRoot/tui.tsx" $p -Force
$f="$c/opencode/cli.json";$j=[pscustomobject]@{}
if(Test-Path $f){try{$j=gc $f -Raw|ConvertFrom-Json}catch{}}
$l=@($j.plugins);if($null -eq $j.plugins){$l=@("*")}
if($l -notcontains $p){$l+=$p}
$j|Add-Member -Force NoteProperty plugins $l
[IO.File]::WriteAllText($f,($j|ConvertTo-Json -Depth 99))
echo "Restart OpenCode, run /doom"

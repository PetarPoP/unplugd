# loadout on Windows

This machine runs Windows. The Bash tool runs Git Bash. These notes
change the loadout rules where Windows is different.

- `sec` stores secrets in the Windows Credential Manager. Use
  `$(sec get NAME)` in Git Bash as usual.
- `cccc` is `cccc.exe` in `~/.local/bin`. If it is missing, report it and
  continue.
- `vfy` and `pr-wait` are bash scripts. Run them from the Bash tool.
- If `rg` is missing, tell the user to run
  `winget install BurntSushi.ripgrep.MSVC`. Use the Grep tool until then.
- Write paths with forward slashes, for example `C:/Users/...`.
- Do not use `chmod`, `ln -s`, or `/proc`. They do not work as on Linux.

# loadout on Windows

`install.sh` needs Linux or macOS. This folder holds a Windows port of it.
The files in the rest of the repository stay as they are, so `git pull`
keeps working.

## Install

In PowerShell, from the repository folder:

```powershell
powershell -ExecutionPolicy Bypass -File windows\install.ps1
```

Then start a new Claude Code session. After `git pull`, run the same
command again: it refreshes the patched helpers.

Options: `--force`, `--extras`, `--no-plugins`, `--no-cccc` (same as
`install.sh`).

Requirements: Python 3.8+ (`winget install Python.Python.3.13`), Git for
Windows (Git Bash). Optional: `jq` and `gh` (for `vfy` and `pr-wait`),
`rg`, and `psutil` (for `session-peers`).

## What differs from install.sh

| Part | Windows |
| --- | --- |
| Skills, agents, `~/.claude/loadout` | Symlink if Windows allows it, else a junction (folders) or a copy (files). |
| Python helpers | Copied into `~/.claude/helpers` with small patches, so they run without a shebang. |
| `sec` | `sec-win.py`: the Windows Credential Manager, target `claude-helper:NAME`. |
| Hooks | Call Python by its full path. `session-peers.py` replaces the bash version. |
| Status line | `statusline.py`, so `jq` is not needed. |
| `~/.local/bin` | Shims for Git Bash (no extension) and for cmd/PowerShell (`.cmd`). Added to the user PATH. |
| `cccc` | The `x86_64-pc-windows-msvc` release, with the SHA-256 check. |
| Rules | Also imports `windows/CLAUDE-windows.md`. |

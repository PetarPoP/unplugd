# Team loadout

The loadout is required for everyone (see [AGENTS.md](../../AGENTS.md) §0).
These scripts install it, or update it, with one command.

| OS | Command (from the repo root) |
| --- | --- |
| Windows | `powershell -ExecutionPolicy Bypass -File tools\loadout\setup.ps1` |
| Linux / macOS | `tools/loadout/setup.sh` |

Both accept the loadout options: `--force`, `--extras`, `--no-plugins`,
`--no-cccc`. Then start a new Claude Code session.

What they do:

1. Clone https://github.com/omznc/loadout into `~/loadout` (or the
   folder in `LOADOUT_DIR`), or pull it if it is already there.
2. Windows only: copy the Windows port from `tools/loadout/windows/`
   into `~/loadout/windows/`, then run its `install.ps1`.
3. Linux / macOS: run the loadout's own `install.sh`.

Run the same command again after a `git pull` of this repo or to update
the loadout.

## Windows port

`windows/` is Pop's Windows port of the loadout installer (Python
helpers, Windows Credential Manager for `sec`, junctions instead of
symlinks). Requirements: Python 3.8+ (`winget install Python.Python.3.13`)
and Git for Windows. Optional: `jq`, `gh`, `rg`, `psutil`. Details are in
[windows/README.md](windows/README.md).

Change the port only here, through a PR, so everyone gets the same one.

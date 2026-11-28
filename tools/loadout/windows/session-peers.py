#!/usr/bin/env python3
"""session-peers for Windows: list the other Claude sessions in the same git repository.

Needs psutil (`python -m pip install --user psutil`). Without it, the hook prints nothing.
SessionStart hook: reads the hook JSON on stdin. No output means no peer.
"""
import json
import os
import subprocess
import sys


def common_dir(path):
    try:
        r = subprocess.run(
            ["git", "-C", path, "rev-parse", "--path-format=absolute", "--git-common-dir"],
            capture_output=True, text=True, timeout=5,
        )
    except Exception:
        return None
    out = r.stdout.strip()
    return os.path.normcase(os.path.normpath(out)) if r.returncode == 0 and out else None


def is_claude(proc):
    name = (proc.info.get("name") or "").lower()
    if name in ("claude.exe", "claude"):
        return True
    if name == "node.exe":
        cmd = " ".join(proc.info.get("cmdline") or []).lower()
        return "claude-code" in cmd or "@anthropic-ai" in cmd
    return False


def main():
    try:
        import psutil
    except ImportError:
        return
    cwd = ""
    if not sys.stdin.isatty():
        try:
            cwd = json.loads(sys.stdin.read() or "{}").get("cwd") or ""
        except Exception:
            cwd = ""
    mine = common_dir(cwd or os.getcwd())
    if not mine:
        return
    me = psutil.Process()
    self_pids = {me.pid} | {p.pid for p in me.parents()}
    lines = []
    for proc in psutil.process_iter(["pid", "name", "cmdline"]):
        try:
            if proc.pid in self_pids or not is_claude(proc):
                continue
            d = proc.cwd()
        except (psutil.Error, OSError):
            continue
        if d and common_dir(d) == mine:
            lines.append("- pid %d in %s" % (proc.pid, d))
    if lines:
        print("Other Claude sessions work in this repository:")
        print("\n".join(lines))
        print(
            "Tell the user about them. Before you edit, send each session a message with the "
            "files you will change. Use a worktree if git status shows changes that you did not make."
        )


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass

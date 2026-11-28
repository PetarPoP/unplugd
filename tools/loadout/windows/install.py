#!/usr/bin/env python3
"""Install loadout into the Claude Code config folder on Windows.

The Windows port of install.sh. Run it with windows/install.ps1, or with
`python windows/install.py`. A second run changes nothing, and a run after
`git pull` refreshes the patched helpers.

Usage: install.py [--force] [--extras] [--no-plugins] [--no-cccc]
"""
import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
import zipfile

IS_WIN = os.name == "nt"
WIN = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(WIN)
HOME = os.path.expanduser("~")
DEFAULT_DIR = os.path.join(HOME, ".claude")
CLAUDE_DIR = os.environ.get("CLAUDE_CONFIG_DIR") or DEFAULT_DIR
BIN = os.path.join(HOME, ".local", "bin")
HELPERS = os.path.join(CLAUDE_DIR, "helpers")
MANIFEST = os.path.join(CLAUDE_DIR, "loadout-windows.json")
STAMP = time.strftime("%Y%m%d-%H%M%S")

OFFICIAL_PLUGINS = ["context7", "claude-security", "mattpocock-skills"]
EXTRA_MARKETPLACES = ["DietrichGebert/ponytail"]
EXTRA_PLUGINS = ["ponytail@ponytail"]

# Python helpers are copied with small patches, so that they run on Windows.
# Each patch: (file, old text, new text). The run warns if old text is gone.
PATCHES = {
    "secret-lib.py": [(
        '_SEC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sec")',
        '_SEC = [__import__("sys").executable, '
        'os.path.join(os.path.dirname(os.path.abspath(__file__)), "sec-win.py")]',
    ), ("[_SEC, ", "_SEC + [")],
    "secret-guard.py": [(
        '[os.path.join(HERE, "scrub-transcripts"), ',
        '[sys.executable, os.path.join(HERE, "scrub-transcripts"), ',
    )],
    "scrub-transcripts": [],
    "bash-guard": [],
}
WIN_HELPERS = ["sec-win.py", "statusline.py", "session-peers.py"]
BASH_HELPERS = ["vfy", "pr-wait"]

FORCE = "--force" in sys.argv
EXTRAS = "--extras" in sys.argv
PLUGINS = "--no-plugins" not in sys.argv
CCCC = "--no-cccc" not in sys.argv
WARNINGS = []


def say(msg):
    print(msg)


def warn(msg):
    WARNINGS.append(msg)
    print("warn: " + msg, file=sys.stderr)


def fwd(path):
    """Path with forward slashes. cmd, PowerShell and Git Bash all accept it."""
    return path.replace("\\", "/")


def load_manifest():
    try:
        with open(MANIFEST, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {"copies": []}


MAN = load_manifest()


def same_target(dst, src):
    try:
        return os.path.normcase(os.path.realpath(dst)) == os.path.normcase(os.path.realpath(src))
    except OSError:
        return False


def is_link(path):
    if os.path.islink(path):
        return True
    return IS_WIN and hasattr(os.path, "isjunction") and os.path.isjunction(path)


def backup(dst):
    rel = os.path.relpath(dst, HOME) if dst.startswith(HOME) else os.path.basename(dst)
    bak = os.path.join(CLAUDE_DIR, "backups", "loadout-" + STAMP, rel)
    os.makedirs(os.path.dirname(bak), exist_ok=True)
    shutil.move(dst, bak)
    say("backup " + bak)


def make_dir_link(src, dst):
    try:
        os.symlink(src, dst, target_is_directory=True)
        return "link"
    except OSError:
        if not IS_WIN:
            raise
    # A junction needs no admin rights and no Developer Mode.
    r = subprocess.run(["cmd", "/c", "mklink", "/J", dst, src], capture_output=True, text=True)
    if r.returncode != 0:
        raise OSError(r.stderr.strip() or "mklink /J failed")
    return "junction"


def make_file_link(src, dst):
    try:
        os.symlink(src, dst)
        return "link"
    except OSError:
        shutil.copy2(src, dst)
        MAN["copies"].append(os.path.normcase(dst))
        return "copy"


def owned_copy(dst):
    return os.path.normcase(dst) in MAN["copies"]


def link(src, dst):
    """Make dst point to src. Keep a foreign dst unless --force (then back it up)."""
    is_dir = os.path.isdir(src)
    if is_link(dst) and same_target(dst, src):
        return
    if os.path.lexists(dst):
        if not is_dir and owned_copy(dst) and os.path.isfile(dst):
            with open(src, "rb") as a, open(dst, "rb") as b:
                if a.read() == b.read():
                    return
            shutil.copy2(src, dst)
            say("update " + dst)
            return
        if not FORCE:
            warn("skip %s (exists; use --force to back it up and replace it)" % dst)
            return
        backup(dst)
    kind = make_dir_link(src, dst) if is_dir else make_file_link(src, dst)
    say("%s %s" % (kind, dst))


def write_if_changed(path, text, mode=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    try:
        with open(path, encoding="utf-8", newline="") as f:
            if f.read() == text:
                return
    except OSError:
        pass
    if os.path.lexists(path) and not os.path.isfile(path):
        if not FORCE:
            warn("skip %s (exists; use --force to back it up and replace it)" % path)
            return
        backup(path)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(text)
    if mode:
        os.chmod(path, mode)
    say("write " + path)


def resolve_skill(path):
    """Return the folder of a skill. Git on Windows checks out a symlink as a text file."""
    if os.path.isdir(path):
        return path
    try:
        with open(path, encoding="utf-8") as f:
            target = f.read().strip()
    except OSError:
        return None
    full = os.path.normpath(os.path.join(os.path.dirname(path), target))
    return full if target and os.path.isdir(full) else None


def find_bash():
    candidates = [os.environ.get("CLAUDE_CODE_GIT_BASH_PATH")]
    git = shutil.which("git")
    if git:
        root = os.path.dirname(os.path.dirname(os.path.realpath(git)))
        candidates += [os.path.join(root, "bin", "bash.exe"), os.path.join(root, "usr", "bin", "bash.exe")]
    candidates += [r"C:\Program Files\Git\bin\bash.exe", r"C:\Program Files (x86)\Git\bin\bash.exe"]
    if not IS_WIN:
        candidates.append(shutil.which("bash"))
    for c in candidates:
        if c and os.path.isfile(c):
            return c
    return None


BASH = find_bash()
PY = sys.executable


def check_deps():
    if not BASH:
        warn("Git Bash is not found; install Git for Windows (winget install Git.Git)")
    for cmd, pkg in [("git", "Git.Git"), ("jq", "jqlang.jq"), ("gh", "GitHub.cli"), ("rg", "BurntSushi.ripgrep.MSVC")]:
        if not shutil.which(cmd):
            warn("%s is not installed (winget install %s)" % (cmd, pkg))
    try:
        import psutil  # noqa: F401
    except ImportError:
        warn("psutil is missing; session-peers stays quiet (%s -m pip install --user psutil)" % PY)


def init_submodules():
    if os.path.exists(os.path.join(REPO, ".git")):
        r = subprocess.run(["git", "-C", REPO, "submodule", "update", "--init", "--depth", "1", "--quiet"])
        if r.returncode != 0:
            warn("git submodule update failed")


def install_helpers():
    """Copy the Python helpers with patches. A copy, not a link: the patch must not touch the repo."""
    os.makedirs(HELPERS, exist_ok=True)
    for name, patches in PATCHES.items():
        with open(os.path.join(REPO, "helpers", name), encoding="utf-8") as f:
            text = f.read()
        for old, new in patches:
            if old not in text:
                warn("patch for %s no longer matches; update windows/install.py" % name)
                continue
            text = text.replace(old, new)
        write_if_changed(os.path.join(HELPERS, name), text)
    for name in WIN_HELPERS:
        with open(os.path.join(WIN, name), encoding="utf-8") as f:
            write_if_changed(os.path.join(HELPERS, name), f.read())
    for name in BASH_HELPERS:
        link(os.path.join(REPO, "helpers", name), os.path.join(HELPERS, name))


def shims():
    """Commands in ~/.local/bin: an extensionless file for Git Bash, a .cmd for cmd and PowerShell."""
    helpers = fwd(HELPERS)
    py_tools = {"sec": "sec-win.py", "scrub-transcripts": "scrub-transcripts"}
    for cmd, script in py_tools.items():
        write_if_changed(os.path.join(BIN, cmd),
                         '#!/usr/bin/env bash\nexec "%s" "%s/%s" "$@"\n' % (fwd(PY), helpers, script), 0o755)
        write_if_changed(os.path.join(BIN, cmd + ".cmd"),
                         '@"%s" "%s\\%s" %%*\r\n' % (PY, HELPERS, script))
    for cmd in BASH_HELPERS:
        script = fwd(os.path.join(REPO, "helpers", cmd))
        write_if_changed(os.path.join(BIN, cmd), '#!/usr/bin/env bash\nexec bash "%s" "$@"\n' % script, 0o755)
        if BASH:
            write_if_changed(os.path.join(BIN, cmd + ".cmd"), '@"%s" "%s" %%*\r\n' % (BASH, script))


def add_to_path():
    if not IS_WIN:
        return
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment", 0, winreg.KEY_READ | winreg.KEY_WRITE) as key:
        try:
            cur, kind = winreg.QueryValueEx(key, "Path")
        except FileNotFoundError:
            cur, kind = "", winreg.REG_EXPAND_SZ
        parts = [p for p in cur.split(";") if p]
        expanded = [os.path.normcase(os.path.expandvars(p)).rstrip("\\") for p in parts]
        if os.path.normcase(BIN) in expanded:
            return
        winreg.SetValueEx(key, "Path", 0, kind, ";".join(parts + [BIN]))
    try:
        import ctypes
        ctypes.windll.user32.SendMessageTimeoutW(0xFFFF, 0x1A, 0, "Environment", 2, 5000, None)
    except Exception:
        pass
    say("added %s to your user PATH (open a new terminal)" % BIN)


def link_files():
    for d in ("skills", "agents"):
        os.makedirs(os.path.join(CLAUDE_DIR, d), exist_ok=True)
    for name in sorted(os.listdir(os.path.join(REPO, "skills"))):
        src = resolve_skill(os.path.join(REPO, "skills", name))
        if not src:
            warn("skill %s has no folder (run: git submodule update --init)" % name)
            continue
        link(src, os.path.join(CLAUDE_DIR, "skills", name))
    for name in sorted(os.listdir(os.path.join(REPO, "agents"))):
        if name.endswith(".md"):
            link(os.path.join(REPO, "agents", name), os.path.join(CLAUDE_DIR, "agents", name))
    link(REPO, os.path.join(CLAUDE_DIR, "loadout"))


def import_rules():
    path = os.path.join(CLAUDE_DIR, "CLAUDE.md")
    base = "~/.claude" if os.path.normcase(CLAUDE_DIR) == os.path.normcase(DEFAULT_DIR) else fwd(CLAUDE_DIR)
    lines = ["@%s/loadout/CLAUDE.md" % base, "@%s/loadout/windows/CLAUDE-windows.md" % base]
    try:
        with open(path, encoding="utf-8") as f:
            text = f.read()
    except OSError:
        text = ""
    have = set(text.splitlines())
    missing = [line for line in lines if line not in have]
    if not missing:
        return
    with open(path, "a", encoding="utf-8") as f:
        f.write(("\n" if text and not text.endswith("\n") else "") + "\n" + "\n".join(missing) + "\n")
    say("import added to " + path)


def hook(cmd):
    return {"type": "command", "command": cmd, "timeout": 10}


def loadout_settings():
    py, h = '"%s"' % fwd(PY), fwd(HELPERS)
    guard = lambda mode: hook('%s "%s/secret-guard.py" %s' % (py, h, mode))  # noqa: E731
    end = guard("sessionend")
    end["timeout"] = 60
    bash_guard = hook('%s "%s/bash-guard"' % (py, h))
    bash_guard["timeout"] = 5
    return {
        "attribution": {"commit": "", "pr": ""},
        "statusLine": {"type": "command", "command": '%s "%s/statusline.py"' % (py, h)},
        "hooks": {
            "UserPromptSubmit": [{"hooks": [guard("prompt")]}],
            "PreToolUse": [
                {"matcher": "Bash|Write|Edit", "hooks": [guard("pretool")]},
                {"matcher": "Bash|Agent", "hooks": [bash_guard]},
            ],
            "SessionStart": [{"hooks": [hook('%s "%s/session-peers.py"' % (py, h))]}],
            "SessionEnd": [{"hooks": [end]}],
        },
    }


def deep_merge(base, over):
    """Merge over into base. Keys in over win, as in jq `base * over`."""
    out = dict(base)
    for k, v in over.items():
        out[k] = deep_merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def is_loadout_group(group):
    marker = fwd(HELPERS) + "/"
    return any(marker in str(h.get("command", "")) for h in group.get("hooks", []))


def merge_settings():
    path = os.path.join(CLAUDE_DIR, "settings.json")
    try:
        with open(path, encoding="utf-8") as f:
            raw = f.read()
        cur = json.loads(raw) if raw.strip() else {}
    except FileNotFoundError:
        raw, cur = None, {}
    except ValueError:
        warn("%s is not valid JSON; settings not merged" % path)
        return
    frag = loadout_settings()
    hooks = frag.pop("hooks")
    new = deep_merge(frag, cur)
    merged_hooks = dict(cur.get("hooks") or {})
    for event, groups in hooks.items():
        # Drop loadout groups from an earlier run (the Python path may have changed), then add.
        kept = [g for g in merged_hooks.get(event, []) if not is_loadout_group(g)]
        merged_hooks[event] = kept + groups
    new["hooks"] = merged_hooks
    if new == cur:
        return
    if raw is not None:
        shutil.copy2(path, "%s.bak.%s" % (path, STAMP))
    with open(path, "w", encoding="utf-8") as f:
        json.dump(new, f, indent=2)
        f.write("\n")
    say("settings merged into %s%s" % (path, "" if raw is None else " (backup: %s.bak.%s)" % (path, STAMP)))


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "loadout-windows"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def install_cccc():
    if not CCCC or shutil.which("cccc"):
        return
    if not IS_WIN:
        warn("not Windows; use install.sh for cccc")
        return
    try:
        tag = json.loads(fetch("https://api.github.com/repos/moznion/cccc/releases/latest"))["tag_name"]
        base = "https://github.com/moznion/cccc/releases/download/%s/cccc-%s-x86_64-pc-windows-msvc" % (tag, tag)
        data = fetch(base + ".zip")
        want = fetch(base + ".sha256").decode().split()[0].lower()
        if hashlib.sha256(data).hexdigest() != want:
            warn("cccc checksum does not match; not installed")
            return
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            member = next(n for n in z.namelist() if n.lower().endswith("cccc.exe"))
            os.makedirs(BIN, exist_ok=True)
            with z.open(member) as src, open(os.path.join(BIN, "cccc.exe"), "wb") as dst:
                shutil.copyfileobj(src, dst)
        say("cccc %s installed in %s" % (tag, BIN))
    except Exception as e:  # network, missing asset, bad zip
        warn("cccc not installed: %s" % e)


def install_plugins():
    if not PLUGINS:
        return
    claude = shutil.which("claude")
    if not claude:
        warn("claude is not on PATH; skip plugins")
        return
    run = lambda *a: subprocess.run([claude, "plugin", *a], capture_output=True).returncode == 0  # noqa: E731
    run("marketplace", "add", "anthropics/claude-plugins-official")
    for p in OFFICIAL_PLUGINS:
        say("plugin " + p) if run("install", p + "@claude-plugins-official") else warn("plugin %s did not install" % p)
    if EXTRAS:
        for m in EXTRA_MARKETPLACES:
            run("marketplace", "add", m)
        for p in EXTRA_PLUGINS:
            say("plugin " + p) if run("install", p) else warn("plugin %s did not install" % p)


def save_manifest():
    MAN["copies"] = sorted(set(MAN["copies"]))
    write_if_changed(MANIFEST, json.dumps(MAN, indent=2) + "\n")


def main():
    for a in sys.argv[1:]:
        if a in ("-h", "--help"):
            print(__doc__)
            return 0
        if a not in ("--force", "--extras", "--no-plugins", "--no-cccc"):
            print("unknown option: " + a, file=sys.stderr)
            return 2
    os.makedirs(CLAUDE_DIR, exist_ok=True)
    check_deps()
    init_submodules()
    link_files()
    install_helpers()
    shims()
    add_to_path()
    import_rules()
    merge_settings()
    install_cccc()
    install_plugins()
    save_manifest()
    say("done. Start a new Claude Code session to load the changes.")
    if WARNINGS:
        say("%d warning(s) above." % len(WARNINGS))
    return 0


if __name__ == "__main__":
    sys.exit(main())

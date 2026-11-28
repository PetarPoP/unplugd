#!/usr/bin/env python3
"""sec for Windows: read and write secrets in the Windows Credential Manager.

Same commands as helpers/sec. Each secret is a generic credential with the
target name "claude-helper:NAME". The tool never takes a secret value as an
argument. Use stdin.
"""
import ctypes
import os
import re
import subprocess
import sys
from ctypes import wintypes

SERVICE = "claude-helper"
NAME_RX = re.compile(r"^[A-Za-z0-9._-]+$")
CRED_TYPE_GENERIC = 1
CRED_PERSIST_LOCAL_MACHINE = 2
MAX_BLOB = 5 * 512

USAGE = """Usage:
  sec get NAME                 Print the value. No trailing newline. Exit 1 if missing.
  sec set NAME                 Read the value from stdin. Store it in the keyring.
  sec list                     Print the names only.
  sec del NAME                 Delete the secret.
  sec run VAR=NAME ... -- CMD  Run CMD with the secrets in its environment only.

Example:
  printf '%s' "$TOKEN" | sec set my-token
  curl -H "Authorization: Bearer $(sec get my-token)" https://example.com
  sec run API_KEY=my-token -- ./deploy.sh
"""


class CREDENTIAL(ctypes.Structure):
    _fields_ = [
        ("Flags", wintypes.DWORD),
        ("Type", wintypes.DWORD),
        ("TargetName", wintypes.LPWSTR),
        ("Comment", wintypes.LPWSTR),
        ("LastWritten", wintypes.FILETIME),
        ("CredentialBlobSize", wintypes.DWORD),
        ("CredentialBlob", ctypes.POINTER(ctypes.c_ubyte)),
        ("Persist", wintypes.DWORD),
        ("AttributeCount", wintypes.DWORD),
        ("Attributes", ctypes.c_void_p),
        ("TargetAlias", wintypes.LPWSTR),
        ("UserName", wintypes.LPWSTR),
    ]


PCRED = ctypes.POINTER(CREDENTIAL)


def _api():
    adv = ctypes.WinDLL("advapi32", use_last_error=True)
    adv.CredReadW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.POINTER(PCRED)]
    adv.CredWriteW.argtypes = [PCRED, wintypes.DWORD]
    adv.CredDeleteW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD]
    adv.CredEnumerateW.argtypes = [
        wintypes.LPCWSTR, wintypes.DWORD, ctypes.POINTER(wintypes.DWORD), ctypes.POINTER(ctypes.POINTER(PCRED))
    ]
    adv.CredFree.argtypes = [ctypes.c_void_p]
    return adv


def die(msg):
    sys.stderr.write("sec: %s\n" % msg)
    sys.exit(1)


def check_name(name):
    if not name or not NAME_RX.match(name):
        die("bad name: use letters, digits, dot, underscore, or hyphen")


def target(name):
    return "%s:%s" % (SERVICE, name)


def kr_lookup(name):
    adv = _api()
    p = PCRED()
    if not adv.CredReadW(target(name), CRED_TYPE_GENERIC, 0, ctypes.byref(p)):
        return None
    try:
        c = p.contents
        return bytes(c.CredentialBlob[: c.CredentialBlobSize])
    finally:
        adv.CredFree(p)


def kr_store(name, value):
    if len(value) > MAX_BLOB:
        die("the value is too long for the Credential Manager (max %d bytes)" % MAX_BLOB)
    adv = _api()
    buf = (ctypes.c_ubyte * len(value)).from_buffer_copy(value)
    cred = CREDENTIAL()
    cred.Type = CRED_TYPE_GENERIC
    cred.TargetName = target(name)
    cred.Comment = "%s %s" % (SERVICE, name)
    cred.CredentialBlobSize = len(value)
    cred.CredentialBlob = ctypes.cast(buf, ctypes.POINTER(ctypes.c_ubyte))
    cred.Persist = CRED_PERSIST_LOCAL_MACHINE
    cred.UserName = name
    if not adv.CredWriteW(ctypes.byref(cred), 0):
        die("the keyring refused the value")


def kr_list():
    adv = _api()
    count = wintypes.DWORD()
    arr = ctypes.POINTER(PCRED)()
    if not adv.CredEnumerateW(SERVICE + ":*", 0, ctypes.byref(count), ctypes.byref(arr)):
        return []
    try:
        prefix = SERVICE + ":"
        names = {arr[i].contents.TargetName[len(prefix):] for i in range(count.value)}
    finally:
        adv.CredFree(arr)
    return sorted(names)


def kr_clear(name):
    if not _api().CredDeleteW(target(name), CRED_TYPE_GENERIC, 0):
        die("secret not found: " + name)


def cmd_get(args):
    name = args[0] if args else ""
    check_name(name)
    value = kr_lookup(name)
    if value is None:
        sys.exit(1)
    sys.stdout.buffer.write(value)


def cmd_set(args):
    name = args[0] if args else ""
    check_name(name)
    value = sys.stdin.buffer.read()
    # Match `value=$(cat)` in the bash version: drop trailing newlines.
    value = value.rstrip(b"\r\n")
    if not value:
        die("the value on stdin is empty")
    kr_store(name, value)


def cmd_run(args):
    if "--" not in args:
        die("missing '--' before the command")
    i = args.index("--")
    pairs, cmd = args[:i], args[i + 1:]
    if not cmd:
        die("missing command")
    env = dict(os.environ)
    for pair in pairs:
        if "=" not in pair:
            die("bad pair '%s': use VAR=NAME" % pair)
        var, name = pair.split("=", 1)
        if not re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", var):
            die("bad variable name in '%s'" % pair)
        check_name(name)
        value = kr_lookup(name)
        if value is None:
            die("secret not found: " + name)
        env[var] = value.decode("utf-8", "surrogateescape")
    sys.exit(subprocess.call(cmd, env=env))


def main(argv):
    sub, args = (argv[0], argv[1:]) if argv else ("", [])
    if sub == "get":
        cmd_get(args)
    elif sub == "set":
        cmd_set(args)
    elif sub == "list":
        for n in kr_list():
            print(n)
    elif sub == "del":
        check_name(args[0] if args else "")
        kr_clear(args[0])
    elif sub == "run":
        cmd_run(args)
    elif sub in ("", "-h", "--help", "help"):
        sys.stdout.write(USAGE)
    else:
        sys.stderr.write(USAGE)
        sys.exit(2)


if __name__ == "__main__":
    main(sys.argv[1:])

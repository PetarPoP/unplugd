#!/usr/bin/env python3
"""Status line for Windows: the same output as the jq one in settings.json, with no jq."""
import json
import sys


def pct(v):
    return "%.0f%%" % v if isinstance(v, (int, float)) else None


def main():
    try:
        data = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    except Exception:
        data = {}
    out = (data.get("model") or {}).get("display_name") or "?"
    limits = data.get("rate_limits") or {}
    parts = [
        ("ctx", (data.get("context_window") or {}).get("used_percentage")),
        ("5h", (limits.get("five_hour") or {}).get("used_percentage")),
        ("7d", (limits.get("seven_day") or {}).get("used_percentage")),
    ]
    for label, value in parts:
        if pct(value):
            out += " | %s: %s" % (label, pct(value))
    print(out)


if __name__ == "__main__":
    main()

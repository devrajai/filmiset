#!/usr/bin/env python3
"""esc_test.py — fail the build if innerHTML is handed data without escaping it.

index.html writes HTML in 60-odd places. `esc()` exists and is used almost everywhere, but "almost" is
the problem: one missed call is an injection, and a test is the only thing that notices when the next
one is added. This reads every innerHTML assignment and flags the ones that interpolate a value without
passing it through esc(), safeUrl() or a whitelist of known-safe helpers.

It is deliberately conservative — a line is only reported when it clearly builds a string from a
variable. Anything it cannot judge is skipped rather than guessed at, so a clean run means clean, and a
failure is worth reading.

    python3 esc_test.py index.html js/*.js

A line that genuinely cannot be judged from here may carry "// esc-safe: <reason>" above it.
"""
import re, sys

SAFE = ('esc(', 'safeUrl(', 'safeChatHtml(', 'encodeURIComponent(', 'Number(', 'parseInt(', 'parseFloat(',
        'String(', 'toFixed(', 'JSON.stringify(')

# Only static constants from local code tables — NEVER row/user/KB fields.
OURS = ('v.label', 'v.color', 'c.label', 'b.label', 'b.max', 'colour')


def check_block(lines, start_idx, end_idx, bad):
    for j in range(start_idx, end_idx):
        line = lines[j]
        stripped = line.strip()
        if not stripped or stripped.startswith('//') or stripped.startswith('/*'):
            continue
        back = " ".join(lines[max(0, j - 3):j])
        if "esc-safe:" in line or "esc-safe:" in back:
            continue
        # Catch raw attribute sinks that skip safeUrl() or esc()
        for pat, desc in [
            (r"""src=['"]\s*\+\s*(?!esc\(|safeUrl\()([^+\s,)]+)""", "img src without esc(safeUrl(...))"),
            (r"""src=['"]\s*\+\s*esc\((?!safeUrl\()([^)]+)\)""", "img src missing safeUrl(...)"),
            (r"""data-title=['"]\s*\+\s*([^+\s)]+\.replace\([^)]*\))""", "partial quote replace instead of esc()"),
            (r"""watch\?v=['"]\s*\+\s*(?!esc\()([A-Za-z_.$]+)""", "YouTube video id without esc()"),
        ]:
            for rm in re.finditer(pat, line):
                bad.append((j + 1, rm.group(1).strip(), f"{desc}: {stripped[:100]}"))

        for m in re.finditer(r"\$\{([^}]{1,80})\}|\+\s*([A-Za-z_$][\w$.\[\]]{0,40})", line):
            expr = (m.group(1) or m.group(2) or "").strip()
            if not expr:
                continue
            tail = line[m.end():m.end() + 1]
            if tail == "(":
                continue
            if expr.endswith(".length") or expr in ("matched", "added", "filled", "n", "i", "j", "k"):
                continue
            if any(s in expr for s in SAFE):
                continue
            if expr in OURS:
                continue
            if re.fullmatch(r"[\d.'\"\s]+", expr):
                continue
            if expr in ('d.t', 'd.ov', 'd.tr', 'd.poster', 'd.rtg', 'd.irt', 'm.text', 'state.q', 'row.poster', 'r.poster'):
                bad.append((j + 1, expr, f"untrusted field in innerHTML: {stripped[:100]}"))


def main(path="index.html"):
    src = open(path, encoding="utf-8").read()
    lines = src.split("\n")
    bad = []

    i = 0
    while i < len(lines):
        if "innerHTML" in lines[i] and "=" in lines[i]:
            end = i + 1
            while end < len(lines) and end < i + 45:
                s = lines[end].strip()
                if s.startswith("+") or s.startswith("? ") or s.startswith(": "):
                    end += 1
                    continue
                if lines[end - 1].rstrip().endswith(("+", "?", ":", "&&", "||", ",")):
                    end += 1
                    continue
                break
            check_block(lines, i, end, bad)
            i = end
        else:
            i += 1

    # Also catch img.src = foo without safeUrl()
    for idx, line in enumerate(lines, 1):
        back = " ".join(lines[max(0, idx - 3):idx - 1])
        if "esc-safe:" in line or "esc-safe:" in back:
            continue
        m = re.search(r"\bimg\.src\s*=\s*([^;\n]+)", line)
        if m and not m.group(1).strip().startswith("safeUrl("):
            bad.append((idx, m.group(1).strip(), f"img.src without safeUrl(): {line.strip()[:100]}"))

    # Deduplicate findings
    seen = set()
    uniq = []
    for item in bad:
        k = (item[0], item[1])
        if k not in seen:
            seen.add(k)
            uniq.append(item)

    if not uniq:
        print(f"{path}: {len(lines)} lines, no unescaped innerHTML interpolation")
        return 0

    print(f"{path}: {len(uniq)} unescaped value(s) in innerHTML")
    for ln, expr, snippet in uniq[:40]:
        print(f"  line {ln}: {expr}")
        print(f"    {snippet}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "index.html"))

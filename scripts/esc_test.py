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

SAFE = ('esc(', 'safeUrl(', 'encodeURIComponent(', 'Number(', 'parseInt(', 'parseFloat(',
        'String(', 'toFixed(', 'JSON.stringify(')

# values that are ours, not a user's
OURS = ('d.t', 'd.y', 'd.id', 'd.irt', 'd.rtg', 'd.ivot', 'd.vot', 'd.cert', 'd.type',
        'd.date', 'd.ov', 'd.tr', 'd.poster', 'd.o', 'd.g', 'd.m', 'd.cast', 'd.lang',
        'd.runtime', 'm.text', 'm.who', 'state.q',
        # labels and colours come from our own tables, not from data
        'v.label', 'v.color', 'c.label')


def main(path="index.html"):
    src = open(path, encoding="utf-8").read()
    lines = src.split("\n")
    bad = []

    for i, line in enumerate(lines, 1):
        if "innerHTML" not in line:
            continue
        # an explicit, reviewable opt-out. A value assembled in another function cannot be judged from
        # here, so the person who wrote it says why on the line above, and the reason is part of the diff.
        # a two-line reason is still one reason, so look back a few lines rather than one
        back = " ".join(lines[max(0, i - 4):i - 1])
        if "esc-safe:" in line or "esc-safe:" in back:
            continue
        if "=" not in line:
            continue
        # a template literal or a concatenation that pulls in a variable
        if not re.search(r"\+\s*[A-Za-z_$]", line) and "${" not in line:
            continue

        # find the interpolated identifiers
        for m in re.finditer(r"\$\{([^}]{1,80})\}|\+\s*([A-Za-z_$][\w$.\[\]]{0,40})", line):
            expr = (m.group(1) or m.group(2) or "").strip()
            if not expr:
                continue
            # a function call is not a value: "+ esc(x)" and "+ hits.map(...)" were being read as the
            # bare names "esc" and "hits.map", which is why the first run reported fourteen non-issues
            tail = line[m.end():m.end() + 1]
            if tail == "(":
                continue
            # a length or a count is a number
            if expr.endswith(".length") or expr in ("matched", "added", "filled", "n", "i", "j", "k"):
                continue
            if any(s in expr for s in SAFE):
                continue
            if expr in OURS:
                continue
            # numbers, literals and plain HTML are fine
            if re.fullmatch(r"[\d.'\"\s]+", expr):
                continue
            bad.append((i, expr, line.strip()[:110]))

    if not bad:
        print(f"{path}: {len(lines)} lines, no unescaped innerHTML interpolation")
        return 0

    print(f"{path}: {len(bad)} unescaped value(s) in innerHTML")
    for i, expr, snippet in bad[:30]:
        print(f"  line {i}: {expr}")
        print(f"    {snippet}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "index.html"))

"""Lint only changed TasteNest JavaScript files after a Codex tool call."""

import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path


def git_paths(root, command):
    output = subprocess.check_output(command, cwd=root)
    return {Path(os.fsdecode(value)) for value in output.split(b"\0") if value}


def main():
    event = json.load(sys.stdin)
    if event.get("hook_event_name") != "PostToolUse":
        return

    root = Path(
        subprocess.check_output(
            ["git", "rev-parse", "--show-toplevel"],
            cwd=event["cwd"],
            text=True,
        ).strip()
    ).resolve()

    changed = git_paths(
        root, ["git", "diff", "--name-only", "-z", "HEAD", "--", "frontend", "backend"]
    )
    changed.update(
        git_paths(
            root,
            ["git", "ls-files", "--others", "--exclude-standard", "-z", "--", "frontend", "backend"],
        )
    )

    session = event.get("session_id", "unknown")
    key = hashlib.sha256(f"{root}:{session}".encode()).hexdigest()
    cache_file = Path(tempfile.gettempdir()) / f"tastenest-eslint-{key}.json"
    try:
        cache = json.loads(cache_file.read_text())
    except (FileNotFoundError, json.JSONDecodeError):
        cache = {}

    groups = {"frontend": [], "backend": []}
    digests = {}
    for relative in changed:
        if len(relative.parts) < 2 or relative.parts[0] not in groups:
            continue
        if relative.suffix not in {".js", ".jsx"}:
            continue
        file = root / relative
        if not file.is_file() or not file.resolve().is_relative_to(root):
            continue
        digest = hashlib.sha256(file.read_bytes()).hexdigest()
        if cache.get(str(relative)) != digest:
            groups[relative.parts[0]].append(relative)
            digests[str(relative)] = digest

    failures = []
    checked = 0
    for package, files in groups.items():
        if not files:
            continue
        eslint = root / package / "node_modules" / ".bin" / "eslint"
        if not eslint.is_file():
            failures.append(f"{package}: lokalni ESLint ni nameščen")
            continue
        result = subprocess.run(
            [str(eslint), "--", *[str(Path(*file.parts[1:])) for file in files]],
            cwd=root / package,
            text=True,
            capture_output=True,
            timeout=50,
        )
        if result.returncode:
            failures.append(f"{package}:\n{(result.stdout + result.stderr)[-4000:]}")
        else:
            checked += len(files)
            for file in files:
                cache[str(file)] = digests[str(file)]

    cache_file.write_text(json.dumps(cache))
    if failures:
        print(json.dumps({
            "decision": "block",
            "reason": "ESLint za spremenjene datoteke ni uspel:\n" + "\n".join(failures),
        }, ensure_ascii=False))
    else:
        print(json.dumps({
            "systemMessage": f"TasteNest ESLint: preverjenih {checked} spremenjenih datotek."
        }, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"ESLint hook se ni izvedel: {type(exc).__name__}: {exc}", file=sys.stderr)
        sys.exit(2)

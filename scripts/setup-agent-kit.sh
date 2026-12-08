#!/usr/bin/env bash
# One-time setup per clone. Run from anywhere inside the repo:
#   bash scripts/setup-agent-kit.sh
# - Links .claude/skills and .github/skills to the single copy in .agents/skills
# - Turns on the git hooks in .githooks (commit message + branch/push rules)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# 1. Skills: one source folder, symlinked for each tool's expected location.
for dir in .claude .github; do
  mkdir -p "$dir"
  target="$dir/skills"
  if [ -e "$target" ] && [ ! -L "$target" ]; then
    echo "skip:   $target is a real folder - move its contents into .agents/skills, delete it, re-run"
    continue
  fi
  ln -sfn ../.agents/skills "$target"
  echo "linked: $target -> .agents/skills"
done

# 2. Git hooks (core.hooksPath is per-clone, so every collaborator runs this once).
chmod +x .githooks/*
git config core.hooksPath .githooks
echo "hooks:  core.hooksPath = .githooks"

echo "done."

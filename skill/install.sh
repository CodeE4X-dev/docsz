#!/usr/bin/env bash
# Installs the Luau executor reference as a Claude Code skill.
#
#   curl -fsSL https://raw.githubusercontent.com/CodeE4X-dev/docsz/main/skill/install.sh | bash
#
# Pass --project to install into ./.claude/skills instead of your home directory.

set -euo pipefail

RAW="https://raw.githubusercontent.com/CodeE4X-dev/docsz/main"
SCOPE="personal"
[ "${1:-}" = "--project" ] && SCOPE="project"

if [ "$SCOPE" = "project" ]; then
  DEST=".claude/skills/luau-executor"
else
  DEST="${HOME}/.claude/skills/luau-executor"
fi

echo "Installing luau-executor skill -> ${DEST}"
mkdir -p "${DEST}/references"

curl -fsSL "${RAW}/skill/SKILL.md"           -o "${DEST}/SKILL.md"
curl -fsSL "${RAW}/luau-executor-api.md"     -o "${DEST}/references/REFERENCE.md"

skill_kb=$(( $(wc -c < "${DEST}/SKILL.md") / 1024 ))
ref_kb=$(( $(wc -c < "${DEST}/references/REFERENCE.md") / 1024 ))

cat <<EOF

Installed.

  ${DEST}/SKILL.md                 ${skill_kb} KB  loaded when the skill triggers
  ${DEST}/references/REFERENCE.md  ${ref_kb} KB  read on demand, not up front

Restart Claude Code, then check it is registered with:

  /skills

It activates on its own whenever you work on Lua or Luau. To force it:

  /luau-executor
EOF

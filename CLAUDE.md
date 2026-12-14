# Project instructions

<!--
Maintainers: Claude loads this file in every session. The Code Mode rules live in
.claude/rules/code-mode.md, which loads on its own; facts and trade-offs are in
README.md, setup in CONTRIBUTING.md. Keep this file to facts Claude can't read
from the code.
-->

This repository is worked in Code Mode. Its rules are in
`.claude/rules/code-mode.md`, which Claude Code loads alongside this file.

## This project

<!-- When you create a repository from the template, replace this section with your
build and test commands, conventions that differ from tool defaults, and pitfalls. -->

- This repository is the Claude Code Mode template. Changes follow "Keeping the
  template current" in `CONTRIBUTING.md`.
- Check a change with `actionlint .github/workflows/ccc.yaml`,
  `wc -l .claude/rules/code-mode.md`, `claude plugin validate .`,
  `claude plugin validate mods/context`, and `claude plugin test mods/context`.

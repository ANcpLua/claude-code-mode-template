# Handoff: Code Mode fixes in Claude Code 2.1.334 (2026-12-03)

Open task for one agent; Sonnet is enough. Delete this file in the same commit that finishes it.

Mode: `hootl`. `code-mode.md` reaches every Code Mode session on the Mac through chezmoi, so the
result is a pull request, never a push to `main`; Alexander or a later session merges it.

## Prompt

> Check whether `.claude/rules/code-mode.md` and `README.md` in this repository still match Claude Code
> 2.1.334, which fixed six Code Mode problems (list below). Read the 2.1.334 section of the changelog
> (https://code.claude.com/docs/en/changelog, or `~/.claude/cache/changelog.md` on Alexander's Mac while
> it still holds 2.1.334). For each fix, say whether a rule or a fact in this repository rests on the old
> behaviour; change only those lines, date them, and name 2.1.334 as the source. If nothing rests on it,
> change nothing and say so in the commit that deletes this file. Follow `CLAUDE.md` and `CONTRIBUTING.md`.

## The six fixes (summarised from the 2.1.334 notes, read 2026-12-03)

1. A script's tool calls no longer count toward the context size; before, they caused early compaction.
2. Subagents no longer fail with "Agent stalled" and lose their command when a script runs more than
   10 minutes (a regression in 2.1.333).
3. After `/compact`, a script no longer overwrites an edit made to a file from outside.
4. Checking a script's `rm` of many files no longer freezes the terminal; a hook-allowed MCP skill is no
   longer refused; an MCP call is no longer shown as called after Esc at its permission prompt.
5. When a mod adds to or rewrites tool results, tool calls are no longer drawn as empty rows, a script's
   error is no longer hidden, and a finished script is no longer called lost after a resume.
6. An image or PDF is no longer sent again after the API rejected it.

2.1.335 has no Code Mode entry. Code Mode stays off on the Mac
(`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE` in `~/.claude/settings.json`); a single session tries it with
`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1 claude`. Fix 1 removes a reason to keep it off; trying it is
Alexander's call after the usage reset on 2026-12-06.

# Claude Code Mode template

A starting point for repositories you work in with Claude Code's **Code Mode**.
People and Claude both read this file. It holds the facts and the reasons.
`.claude/rules/code-mode.md` holds Claude's working rules, and `CONTRIBUTING.md`
holds setup and upkeep. Each fact lives in one file.

Checked against Claude Code **v2.1.355** and the
[Code Mode docs](https://code.claude.com/docs/en/code-mode) on **2026-12-22**. The
`ccc` workflow keeps this current. The trade-offs below describe that version. An
older one has more limits: the docs' requirements list them.

## What Code Mode is

Without Code Mode, Claude asks for one tool call at a time, such as Bash, Read or
Edit, and reads each result before it decides what to do next. With Code Mode,
Claude writes a short JavaScript program that makes the calls, and Claude Code runs
it in the session. One program can run commands in parallel, feed one result into
the next call, and return only the part of the output Claude needs to read.

You still see the tool calls, such as each edit's diff, but not the program. Press
`Ctrl+O` and expand a **Code** row to read it.

Code Mode is **experimental**, off by default, and may change or be removed in any
release. A repository can't turn it on: each person opts in for themselves, as
`CONTRIBUTING.md` describes. Where Code Mode isn't on, including in CI, Claude works
the usual way.

## What's in this repository

| Path | Read by | What it does |
| --- | --- | --- |
| `README.md` | People and Claude | What Code Mode is, its trade-offs, and what works well with it. |
| `.claude/rules/code-mode.md` | Claude, every session | How to work in Code Mode: when to batch calls in code, how to write and report that code, time limits and safety. Applies only while Code Mode is on, so you can also use it in every project on your machine (see `CONTRIBUTING.md`). |
| `mods/context/` | Claude Code | A Claude Code mod that draws the live **Context** sidebar pane (window fill bar, category breakdown, deferred schemas, and expandable MCP tools, agents, skills, and memory lists) in terminal and Desktop sessions. |
| `.claude-plugin/marketplace.json` | Claude Code | Plugin marketplace manifest exposing `mods/context` as `context`. |
| `CLAUDE.md` | Claude, every session | Your project's own facts: build and test commands, conventions, pitfalls. |
| `CONTRIBUTING.md` | People and the ccc agent | Turning Code Mode on and off, using the rules everywhere, setting up `ccc`, and which file holds what. |
| `.github/workflows/ccc.yaml` | GitHub Actions | **ccc**, Claude Code changelog aware: reviews each new Claude Code release for Code Mode. |
| `.github/workflows/claude.yml` | GitHub Actions | Answers a comment, review or issue that mentions `@claude`. |
| `.github/ccc/` | ccc | The Claude Code version and the docs page hash the template was last checked against. |
| `.gitignore` | Git | Keeps personal `CLAUDE.local.md` files out of the repository. |

## Pros

- **Fewer round trips.** One program can find a file, edit it and run the tests.
  Without Code Mode each of those is a separate step.
- **Less to read.** Code filters and trims output before Claude sees it, so a long
  search or log costs a few lines of context, not thousands.
- **Parallel work.** Independent commands run at the same time.
- **Fits repetitive work.** The same change across many files is one program, not
  dozens of edits.
- **Background runs.** In a session started in auto or `bypassPermissions` mode,
  code can run for up to two hours while you keep talking to Claude.
- **The same per-call guardrails.** Every tool call inside the code still goes
  through your `deny` and `ask` rules and `PreToolUse` hooks under its usual name,
  and shell commands still run in your sandbox.
- **You can inspect it.** `Ctrl+O` shows the code. A `PreToolUse` hook that matches
  `REPL`, the tool that runs the code, can check code before it runs, and a
  `PostToolUse` hook can check or redact what it returns.
- **Opt-in by design.** A repository you clone can't switch it on for you.

## Cons

- **Experimental.** It can change or disappear in any release.
- **Lost tools.** Claude in Chrome, computer use and MCP events don't work in Code
  Mode sessions. Code can't send files to a connector with file transfers.
- **Terminal only.** Not in the VS Code panel, the Desktop app or cloud sessions. A
  session can't move to the Desktop app. Agent-team teammates run in Code Mode in
  the default in-process display mode and start without it in split panes.
- **Resume lock-in.** A Code Mode session resumes in Code Mode only with Code Mode
  on. Resumed with it off, it usually moves to the ordinary tools for good. A
  session that has run on a Claude subscription or a Console account can't be
  resumed on a cloud provider. A resumed session keeps no variables from its
  earlier code.
- **Narrow eligibility.** The native install (on Windows, with Git for Windows),
  with Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.2 or a later model such as Opus 5.6
  or Sonnet 5.6 (v2.1.354), on a Claude subscription, a Console account or a cloud provider:
  Amazon Bedrock, Google Cloud's Agent Platform, Microsoft Foundry or Claude
  Platform on AWS. With an Enterprise Admin Console sign-in, only Agent Platform or
  Bedrock without the Mantle endpoint. Not through a gateway or with Claude for
  Government; not under HIPAA.
- **Settings that block it.** On a direct connection to Anthropic, an
  `apiKeyHelper`, `ANTHROPIC_AUTH_TOKEN`, or an `Authorization` or `X-Api-Key`
  header in `ANTHROPIC_CUSTOM_HEADERS`. Also a custom `ANTHROPIC_BASE_URL` and
  launch options that take the `REPL` tool away:
  `--restricted`, a `--tools` list without it, `REPL` in `--disallowedTools`, or a
  `deny` rule on it.
  OpenTelemetry doesn't block it, and neither does `DISABLE_TELEMETRY` or another
  setting that turns feature-flag fetching off.
- **Less visible by default.** You see the tool calls, not the code, unless you open
  it. Values found along the way are used inside the code without Claude reading
  each one first.
- **Weaker auto-mode review.** The auto-mode classifier reviews each program, not
  each call, and doesn't see values computed while it runs, such as a path taken
  from search output. Keep rules or hooks for calls you must control.
- **Countdown prompts in auto mode.** Once you approve code yourself, after
  repeated classifier blocks or through an `ask` rule or a `PreToolUse` hook on
  `REPL`, its tool calls can prompt with a two-minute countdown. Unanswered, the
  call is refused, and so are later ones until you send Claude a message.
- **No pause between steps in `bypassPermissions`.** A whole program of edits and
  commands runs start to finish. Only your `ask` rules and the actions no mode
  auto-approves still prompt.
- **Sandbox covers shell only.** The JavaScript and its file, web and MCP calls run
  outside the sandbox. Full isolation needs a container or VM.
- **Ten-minute limit.** Code you wait on stops after ten minutes; in Manual and
  `acceptEdits` modes, time at a permission prompt doesn't count. Code runs in the
  background only in a session started in auto or `bypassPermissions` mode and
  still in it, and not started with a `--tools` list. A session begun in a mode
  that asks, such as Manual or `acceptEdits`, keeps waiting when you resume it in
  another mode: start a new session in auto mode instead.
- **Hook edge cases.** A `PreToolUse` hook that times out, or an agent hook that
  ends without a decision, refuses the call with `the hook did not finish`; after
  code has run, calls outside code can get this error too. A `command` or `http`
  hook with `"onFailure": "continue"` lets a timed-out call go on to permission
  checks instead. One that fails another way, such as a missing script, lets the
  call go on to permission checks unless it sets `"onFailure": "block"`.
  A command can reach the hook with a `cd` in front,
  such as `cd 'app' && git push`, so a hook that allows or blocks shell commands
  has to check each part of a command. `UserPromptSubmit` hooks don't receive code
  output: check it in a `PostToolUse` hook on `REPL`. A hook that redacts there must
  also leave `uncutOutputNote`, the path to the uncut text, out of the copy it
  returns, and set `images`, `documents` and `imagePagesFailed` to `[]` to hide
  them. Return the `code`, `stdout` and `stderr` fields as strings, or Claude can
  get the unredacted output. It also does when the hook blocks without returning
  a redacted copy beside `"decision": "block"`, or crashes, times out or prints
  invalid JSON: catch errors and return a copy with placeholder text.
  Don't rely on that hook to hide a value in a refused call's input, such
  as a Bash command: the `refusedCalls` field can repeat it, and Claude reads it
  unchanged.

## Context sidebar mod

`mods/context/` brings Claude Code on the web's right-hand **Context** panel to
local Claude Code sessions (CLI and Desktop, with or without Code Mode). It reads
`$.session.usage({ breakdown })` and docks beside the transcript in wide fullscreen
terminals (or inline above the prompt when narrower):

- **Header and segmented bar:** percentage used, tokens against the window, and a
  category-colored fill bar.
- **Breakdown rows:** used categories heaviest first (`Messages`, `System tools`,
  `Skills`, `System prompt`, `Memory files`, `MCP server instructions`, `MCP tools`,
  `Custom agents`), followed by compaction buffer / free space and deferred schemas.
- **Expandable lists:** `MCP tools`, `Custom agents`, `Skills`, deferred tools,
  `Memory files` (paths redacted when persisted off box), and `Messages breakdown`.
- **Automatic refresh:** updates locally (`summary`, no API calls) at startup, after
  a 3-second settle for async MCP servers, after each main-loop turn, after
  `/compact`, `/clear`, `/resume`, and `/model`. Press `f` (**Exact**) or run
  `/context full` for an exact API token count; run `/context text` for Claude
  Code's built-in transcript printout, or `/context-pane` to toggle the sidebar.

Install in Claude Code:

```text
/plugin install context --marketplace ANcpLua/claude-code-mode-template
```

Single-session testing and development checks are in `CONTRIBUTING.md`.

## Works well with Code Mode

| Feature | Since | Why it helps |
| --- | --- | --- |
| Remote Control | v2.1.339 | Works in Code Mode sessions from this version, so you can follow one away from the terminal; View live output shows a running command's output there. |
| `/background` and `/fork` | v2.1.339 | Work in Code Mode sessions from this version: move a session to the background, or start a background copy of it. |
| `/tasks` | v2.1.329 | Lists background code, subagents, scheduled tasks, `/loop` wakeups and forks in one place; `x` stops one after asking. |
| `rm` guard | v2.1.347 | Refuses `rm` of your home folder, the whole disk or a top-level system folder, even in a script, on macOS, Linux and WSL. It catches a command built from a computed path that the auto-mode classifier never saw, or one in a `bypassPermissions` program. Not on self-hosted runners or with a temporary config folder. On Windows, from v2.1.348, only for an `rm` typed directly in a Git Bash command, not one in a script, `bash -c` or PowerShell. |
| `/status` | v2.1.327 | Lists hook matchers that never match, so a misspelled `REPL` matcher shows up. |
| `"onFailure": "block"` on hooks | v2.1.328 (`mcp_tool`), v2.1.329 (`command`, `http`) | A guarding hook that fails stops the call instead of letting it run. From v2.1.354, an `mcp_tool` hook whose server restarts or keeps dropping is retried, so it may run twice; with `block`, the call stops if the retry fails. |
| `deny` and `ask` rules on one MCP parameter | v2.1.352 | A rule such as `mcp__github__create_pull_request(repo:acme*)` checks an MCP call's input, so it catches a call from code whose value the auto-mode classifier never saw, without blocking the whole tool. |
| `sandbox.filesystem.ask` | v2.1.354 | Sandboxed commands can't open the paths it lists until you allow them on a prompt, so a command that code builds from a computed path still asks. |
| `/permissions` | v2.1.332 | Refuses a rule that would be skipped at the next start and shows the reason, so a mistyped `ask` or `deny` rule doesn't fail without a word. |
| easel, the built-in chart mod | v2.1.330 | Code can gather the numbers and easel draws the chart; it works in Code Mode from this version. |
| OpenTelemetry events and metrics | v2.1.329 | Monitoring no longer has to be off. Each tool call the code makes sends its `tool_decision` and `tool_result` events under the tool's usual name; their `tool_use_id` starts with `repl_` or `toolu_cc_`. In auto mode such a call has no `classifier_verdict`: find it on the `REPL` call's `tool_decision` event with the same `request_id`. |
| OpenTelemetry tracing | v2.1.333 | Tracing no longer has to be off. Each tool call the code makes gets its own spans, so a trace shows the calls inside a program. Older versions start without Code Mode while tracing is on. |

## Use v2.1.340 or later

v2.1.348 fixes two problems with stopped and backgrounded work:

- A background command, agent, monitor or MCP call that you stopped, for example
  one that code started, starting again after Claude Code restarts or you reopen
  the session
- A slow commit or push moving to the background when a subagent reported back,
  where a failing commit hook could erase Claude's next edits

v2.1.345 fixes rules in `~/.claude/rules` being ignored when that folder holds a
link Claude Code can't read, which could drop the rules file you keep there for
every project (see `CONTRIBUTING.md`).

v2.1.340 fixes Code Mode problems you would otherwise hit:

- Questions and permission prompts sometimes closing before you could answer
- Your messages held back while a background agent was busy
- Code stopping when reading or editing a file took over 20 seconds; it now waits
  up to 5 minutes

v2.1.339 makes Remote Control, `/background` and `/fork` work in Code Mode. The
docs page, checked the same day, still lists them as unavailable and says to start
without `--remote-control`; follow the docs' fix if `/status` names that flag as
the reason Code Mode didn't start.

v2.1.337 lowers memory use in long fullscreen sessions where code makes many MCP
calls.

v2.1.334 fixes Code Mode problems you would otherwise hit:

- Subagents failing again in v2.1.333 with "Agent stalled" and losing their
  command when code ran for more than ten minutes
- Tool calls inside code counting toward the context size, which caused early
  compaction
- Code overwriting an outside edit of a file after `/compact`, in some cases
- A freeze while checking code that runs `rm` on many files, a hook-allowed MCP
  skill being refused, and an MCP call shown as called after `Esc` at its prompt
- With a mod that adds to or rewrites tool results: tool calls drawn as empty
  rows, a hidden error from the code, and finished code called lost after a resume
- An image or PDF sent again after the API rejected it

v2.1.333 fixes high memory use while code made many calls with large MCP results
or command output, and after that code ended.

v2.1.332 fixes Code Mode problems you would otherwise hit:

- A tool call whose input has a list of over 4,096 items being skipped without a
  word, and a freeze on a very large typed array in a tool's input, which is now
  refused
- Subagents failing with "Agent stalled" and losing their command when code ran for
  more than ten minutes
- Claude not being told that a slow command moved to the background and left the
  code with empty output
- Waits of minutes on a command that had already been stopped, and on resuming a
  paused workflow while other background work ran
- A message typed during a command going unanswered when you pressed `Esc` before
  Claude replied; it now starts a new turn, which a second `Esc` stops
- A typed slash command's inline shell commands not running after background code's
  output arrived
- Code Mode's tool search cutting long MCP tool descriptions short, which could lead
  to wrong calls

It also tells Claude at a resume that its earlier variables are gone, and Claude now
confirms before it discards worktree changes.

Earlier releases fixed more. The
[changelog](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md) lists
them under each version.

## When to use it

| Good fit | Poor fit |
| --- | --- |
| The same change across many files | Work in a browser or on the desktop |
| Searches whose results need filtering | Sessions in VS Code, the Desktop app or the cloud |
| Several independent commands | Teams behind a gateway or on Claude for Government |
| Find, edit and test in one chain | Organizations under HIPAA |

## Guardrails worth adding

In `~/.claude/settings.json`:

- Approve each program before it runs: `"permissions": { "ask": ["REPL"] }`. In
  auto mode this brings the countdown prompts described under **Cons**, and code
  you approve starts even if the classifier would block it, with its project edits
  and read-only commands running without a prompt. The main conversation's
  `Ctrl+O` view doesn't show a subagent's code. If Claude reports that code can't
  start a subagent, remove the rule.
- Approve a specific command even in auto or bypass mode, for example
  `"permissions": { "ask": ["Bash(git push *)"] }`
- If you check file searches with `Bash` rules or hooks, cover `Grep` and `Glob`
  too: code can search with them without running a command. Use a `Grep|Glob`
  hook matcher, add both tools to `ask` or `deny`, or limit paths with a `Read`
  deny rule such as `Read(./secrets/**)`.
- Keep commands in the sandbox when code asks to leave it: turn on strict sandbox
  mode. In auto mode, the classifier reviews only the code that asks, not the
  command.
- If you export OpenTelemetry events, leave `OTEL_LOG_TOOL_DETAILS` unset unless
  your backend may receive values that code reads and passes on, such as a token
  from a file. From v2.1.352, `OTEL_LOG_TOOL_NAMES` logs which MCP tools, skills
  and plugins were used, without tool inputs. With tracing on, also leave `OTEL_LOG_TOOL_CONTENT` unset, and with
  it `OTEL_LOG_RAW_API_BODIES`, `OTEL_LOG_ASSISTANT_RESPONSES` and
  `OTEL_LOG_USER_PROMPTS`, unless your backend may receive what calls from code
  return. Export events too and audit from those: spans can be lost after code
  makes many calls.

An organization can block Code Mode for everyone by setting
`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE` to `0` in managed settings. Where people can
connect through a cloud provider, deliver it through MDM or a managed settings
file: server-managed settings don't reach someone who sets a provider variable
such as `CLAUDE_CODE_USE_BEDROCK` themselves. If you already deploy a policy, add
the variable to its existing `env` block, to server-managed settings that already
deliver one, and to each `managedSettings` object a policy helper outputs. Put in
a new, higher-ranked source alone, it makes Claude Code ignore the existing
policy's permission rules and most of its other settings by default.

## How this stays current

Once a day, `ccc` checks the
[Claude Code changelog](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md)
for releases newer than the version above. For each one it opens a pull request,
and a Claude agent reviews the release. If nothing affects Code Mode, the agent
closes the pull request and says why. If a release changes Code Mode or adds
something that works well with it, the agent updates the rules and docs and the
pull request is merged. Setup is in `CONTRIBUTING.md`.

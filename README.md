# claude-mods

Mods for [Claude Code](https://code.claude.com/docs/en/plugins/mods/overview), published as one plugin marketplace.

| Mod | What it does |
| --- | --- |
| [agent-panel](mods/agent-panel) | One context bar split by content, with output, cost and plan limits, plus every agent's model, context and output. Finished agents clear after 10s, or at once with `x` |
| [always-on](mods/always-on) | Puts the ponytail, caveman and swarm rules in every session's system prompt and every subagent's brief, with no skill to load |
| [cheap-compact](mods/cheap-compact) | Runs conversation compaction on Haiku instead of the session's main model |
| [model-keys](mods/model-keys) | Pick model and effort with `ctrl+alt+arrows` or a click, plus a context breakdown pane with compact and clear buttons |
| [no-self-clone](mods/no-self-clone) | Stops the planner from spawning copies of itself: subagents, forks and workflow agents must run on a cheaper model, unless you accept the reason for an Opus worker |
| [prompt-sharpen](mods/prompt-sharpen) | Rewrites each prompt you send to be more explicit before Claude reads it |
| [strict-prose](mods/strict-prose) | Enforces plain house writing rules on every file, commit, post and copy reply: no em dashes, hype words, emoji or stock AI phrasing |
| [surface](mods/surface) | Holds edits and commits until Claude can state their consequences, and makes it ask you when it can't. Also ships as a plain settings hook and a skill |
| [think-first](mods/think-first) | Attaches think-first rules to every prompt. Claude judges each message itself (decision, idea, learning or fact) and keeps you in the reasoning. `just do it` skips them |
| [usage-bars](mods/usage-bars) | Plan usage bars above the prompt: 5-hour session, weekly, per-model weekly, reset countdowns and extra usage |

model-keys and prompt-sharpen are also ported to [pi](https://pi.dev) and [opencode](https://opencode.ai); see [pi and opencode](#pi-and-opencode).

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install model-keys --marketplace kygura/claude-mods
```

Answer `y` to add the marketplace, then pick a scope (user scope is first; press Enter).

From a shell:

```sh
claude plugin install model-keys --marketplace kygura/claude-mods
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `kygura/claude-mods`, then **Add plugin**.

### Install script (adds keybindings too)

Some mods need key bindings in `~/.claude/keybindings.json`. The script installs the mods and merges those bindings without overwriting any key you already bound:

```sh
git clone https://github.com/kygura/claude-mods && cd claude-mods
./install.sh               # every mod
./install.sh model-keys    # just one
```

Then run `/reload-plugins` in open sessions.

### Windows (Claude Desktop)

Claude Desktop on Windows reads `%USERPROFILE%\.claude`. Running `./install.sh` inside WSL installs into the Linux home instead, so Desktop never sees the mods. Install on the Windows side, from whichever shell you have open:

```powershell
irm https://raw.githubusercontent.com/kygura/claude-mods/main/install.ps1 | iex
```

```sh
./install.sh --windows               # from a WSL clone: runs install.ps1 through powershell.exe
./install.sh --windows model-keys    # just one
```

From a Windows clone: `.\install.ps1` for every mod, `.\install.ps1 model-keys` for one. One mod without a clone:

```powershell
& ([scriptblock]::Create((irm https://raw.githubusercontent.com/kygura/claude-mods/main/install.ps1))) always-on
```

With the Windows `claude` CLI on `PATH`, the script runs `claude plugin install`. Without it (Desktop only), it adds the marketplace and mods to `extraKnownMarketplaces` and `enabledPlugins` in `%USERPROFILE%\.claude\settings.json`, and Claude installs them on next start. It also makes Claude fetch the marketplace again on that start, so mods added since your last install are found. Either way it merges keybindings into `%USERPROFILE%\.claude\keybindings.json` without overwriting your keys. Restart Claude Desktop afterwards.

### pi and opencode

```sh
./install.sh --pi                        # every pi port, registered with `pi install <path>`
./install.sh --opencode                  # symlinks plugins into ~/.config/opencode/plugins, merges tui.json keybinds
./install.sh --pi prompt-sharpen         # just one
```

The ports import shared code from `mods/`, so keep the clone where it is. `--pi` needs `pi` on `PATH`; `--opencode` never replaces a file or a symlink it did not create.

**prompt-sharpen**

- pi ([`ports/pi/prompt-sharpen.ts`](ports/pi/prompt-sharpen.ts)): the rewrite uses the first available model whose id contains `haiku`, else the current model. The original wording reaches the model as a hidden custom message. Prompts starting with `/` (templates, skills) and messages typed while a run streams (steering, follow-ups) are not rewritten. `/sharpen` state: `~/.pi/agent/prompt-sharpen.json`.
- opencode ([`ports/opencode/prompt-sharpen.ts`](ports/opencode/prompt-sharpen.ts)): the rewrite runs in a throwaway child session on `small_model` (else the current model), with tools disabled and a system prompt of just the rewrite rules. The original wording is a synthetic part: the model sees it, the UI does not. Command prompts and subagent sessions are not rewritten. `/sharpen` is registered by the plugin; commands always reach the model in opencode, so toggling costs one short reply. State: `~/.config/opencode/prompt-sharpen.json`.
- Both: 10s limit, and any failure sends your original prompt.

**model-keys**

- pi ([`ports/pi/model-keys.ts`](ports/pi/model-keys.ts)): `ctrl+alt+↑/↓` step through your scoped models (`--models` / `enabledModels`), or every model with credentials when none are scoped. `ctrl+alt+←/→` step through the thinking levels the model supports. `/model-keys reset` returns to the model and level the session started with. A line above the editor shows the model, the level and the context fill bar. No reply stamp (pi's footer already shows the real model) and no breakdown pane (pi exposes only total context usage).
- opencode: no code. opencode already cycles models and variants and shows context usage, so the port is the keybinds in [`ports/opencode/model-keys.tui.json`](ports/opencode/model-keys.tui.json), merged into `~/.config/opencode/tui.json`: `ctrl+alt+↑/↓` cycle favorite models (mark favorites with `ctrl+f` in the model list), `ctrl+alt+→` cycles variants (effort), `ctrl+alt+←` opens the variant list (opencode has no reverse variant cycle). Actions you already bound are kept.

## Layout

```
.claude-plugin/marketplace.json   generated by scripts/build_marketplace.py
mods/<name>/                      one mod per folder (plugin.json, hooks/, optional keybindings.json, skills/)
ports/pi/<name>.ts                pi extension ports
ports/opencode/<name>.*           opencode plugin (.ts) or tui.json keybinds (.tui.json)
install.sh                        install mods + merge keybindings (--pi / --opencode for the ports)
sync.sh [-m msg] [folders]        import mods from dev folders, validate, commit, push
```

## Adding or updating a mod

```sh
./sync.sh ~/path/to/my-mod     # copies it into mods/<name>/, rebuilds the marketplace, pushes
./sync.sh                      # just rebuild and push what's in mods/
./sync.sh -m "feat(model-keys): add context pane" ~/path/to/my-mod   # custom commit message
```

`sync.sh` runs `claude plugin validate` on every mod and, when [gitleaks](https://github.com/gitleaks/gitleaks) is installed, scans the staged files for secrets before committing.

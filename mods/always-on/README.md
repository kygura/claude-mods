# always-on

Makes three rule sets the default in every Claude Code session. A hook puts them in place, so nothing depends on Claude choosing to load a skill.

- **ponytail**: the smallest change that fully solves the task.
- **caveman**: terse replies with every fact, command and number kept exact.
- **swarm**: parallel Opus workers, only when a task splits into independent parts.

## Where it hooks

| Event | What happens |
| --- | --- |
| `prompt.compose` | The rules are a section of the system prompt. They are sent with every request, so they survive compaction and `/clear`. |
| `agent.spawn` | Every new subagent, teammate and workflow agent gets ponytail and caveman at the end of its brief, plus a short worker rule: do your slice, do not start more agents, report with evidence. Forks and resumed agents already have the rules. |

Say "stop ponytail", "stop caveman", "stop swarm" or "normal mode" to drop rules for the rest of a session. To turn the mod off, disable the plugin.

## With no-self-clone

no-self-clone wins over this mod's choice of worker model. With both installed, a Fable session gets Opus workers. An Opus session gets Sonnet workers, unless the planner gives a reason for an Opus worker and you accept it.

## Sources

The rules in `hooks/rules.ts` are condensed and changed from these projects. The license files are in [`licenses/`](licenses). The rest of the mod is MIT.

| Rules | Source | License |
| --- | --- | --- |
| ponytail | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) | MIT |
| caveman | [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman), without its proxy, installer and modes | Apache-2.0 |
| swarm | [cursor/plugins](https://github.com/cursor/plugins/tree/main/harness/pstack/claude-code/skills/swarm), without its Cursor model file, cloud environments and slash command | MIT |

Install: `/plugin install always-on --marketplace kygura/claude-mods`

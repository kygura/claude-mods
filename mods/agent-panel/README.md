# agent-panel

A band above the prompt with one context bar and every running agent, plus an `/agent-panel` pane with full figures and task progress. It replaces the `context-bar` and `agent-deck` uploads.

```
ctx ██████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ 17% 167k/1.0M
    ■ system 9k  ■ tools 12k  ■ messages 146k
    out 52k · ~$1.25 · 5h 34%
agents 1 running · 1 done                       d: less  x: clear done
● Tokens and Night theme pass    sonnet 5.5 · medium  102k ctx   5k out  1m02
✓ Geo data rebuild               sonnet 5.5           106k ctx   7k out   48s
```

- **Context bar.** One bar for the main loop's window. The filled part (one color per category) is split by content (system prompt, tools, memory, skills, messages and the rest of the `/context` categories), sized to the live token figure; the rest is free space. The percentage turns yellow at 80% (with one toast suggesting `/compact`) and red at 90%.
- **Usage line.** Output tokens across all loops, the session cost estimate, and each plan limit the last response reported (`5h`, `7d`).
- **Agents.** One row per subagent, nested under its parent: status, description, model and effort, context, output and elapsed time, in fixed columns cut to the band's width. Columns drop on narrow terminals (model under 64 columns, time under 52).
- **Clearing.** A finished, failed or aborted agent keeps its row for 10 seconds, then leaves. `x` (with the band focused: `ctrl+x tab`, or click) clears every finished agent now. `d` hides the content legend and live tool names.
- **Pane.** `/agent-panel` opens the main loop and every agent with steps, tool calls and the tool running now, then the session's task list with a progress bar.

The content split is the local `/context` estimate (no token-count API calls), scaled to the live figure. The cost is a client-side estimate, not your bill.

Install: `/plugin install agent-panel --marketplace kygura/claude-mods`

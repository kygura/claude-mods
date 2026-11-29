# think-first

Adds think-first rules to prompts that involve a real decision. With the rules attached, Claude asks for your take first, restates the problem, gives 2-3 options with tradeoffs instead of a verdict, states its confidence, and stops before anything hard to undo. The rules go in as hidden context: your prompt is not changed.

## How it decides

Each prompt you send goes through two steps:

1. A local keyword check settles clear cases with no model call. Two or more decision signals (design, tradeoff, should we, why does, migration, deploy, trade, and so on) attach the rules. A mechanical prompt with no decision signal (rename, run, format, fix typo, "yes", "sounds good") skips them. Prompts under 4 words skip them.
2. Anything else goes to Haiku at low effort with a one-word YES or NO question, limited to 4 seconds. YES attaches the rules. NO, a timeout or an error attaches nothing, and the prompt is never held up longer than that.

## Controls

- Put `just do it` anywhere in a prompt to skip the rules for that task. Claude gets a short note telling it to proceed directly. The phrase is also found in context another mod attached, so it still works after prompt-sharpen rewrites your text.
- `/think-first-toggle` turns the mod on or off. The setting is kept across sessions. (`/think-first` is taken by the think-first skill itself.)
- Slash commands, hidden prompts and prompts that did not come from you (notifications, peers, other mods) are never touched.

Install: `/plugin install think-first --marketplace kygura/claude-mods`

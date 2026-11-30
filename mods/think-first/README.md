# think-first

Attaches the think-first rules to every prompt you type. Claude reads each message, decides for itself which kind it is, and acts on that. For a decision it asks your take first, restates the problem, gives 2-3 options with tradeoffs instead of a verdict, states its confidence, and stops before anything hard to undo. For an idea you share it builds on your framing. For a learning question it asks what you already know first. For a plain fact or mechanical task it just answers. The rules go in as hidden context: your prompt is not changed.

## How it decides

The mod itself decides nothing. It makes no keyword check and no model call. The model that answers your prompt has the full conversation, so it reads the rules and makes the call. The cost is the rules' tokens on every prompt.

## Controls

- Put `just do it` anywhere in a prompt to skip the rules for that task. Claude gets a short note telling it to proceed directly. The phrase is also found in context another mod attached, so it still works after prompt-sharpen rewrites your text.
- `/think-first-toggle` turns the mod on or off. The setting is kept across sessions. (`/think-first` is taken by the think-first skill itself.)
- Slash commands, hidden prompts and prompts that did not come from you (notifications, peers, other mods) are never touched.

Install: `/plugin install think-first --marketplace kygura/claude-mods`

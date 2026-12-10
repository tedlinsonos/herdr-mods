# Agents sidebar

The default Herdr window, with two changes to the Agents list in the
sidebar. Each agent shows the machine it runs on, so that spaces with the
same name on two machines are easy to tell apart. In priority view, you can
snooze an idle agent: it moves to a folded "Snoozed" section and stays
there until the agent changes state.

## What you see

All of the window is the same as the shipped `main` layout and `sheet-side`
mod (0.1.21), except the Agents list:

- **Machine label.** Each agent row shows the name of its machine at the
  right of the title: 10 pt, theme `dim` color. Agents on this computer
  show this computer's hostname (`local` until `hostname` replies). The
  row tooltip is `<space> · <detail> · <machine>`.
- **Grouped by space.** Each space header is `<space> · <machine>`. The rows
  under a space header do not show the machine label. Rows under "Pinned"
  still show it, because that header names no machine.
- **Snoozed section (priority view).** A section "Snoozed" with a count is
  at the bottom of the list, after "Idle". It has the same look as "Idle"
  (theme `muted` header, a chevron). It starts folded.
- **Snooze button.** On hover, an idle row that is not pinned shows a
  clock icon (`mods/workspace-chrome/clock.svg`, 13 px) to the left of the
  pin button. A snoozed row shows an x icon (`x.svg`) in the same place.

## How it behaves

- **Snooze.** Click the clock on an idle row. The row moves to "Snoozed"
  at once. Herdr writes the core label `herdr.snoozed=<since>` on the
  terminal, where `<since>` is the agent's `since` at that time.
- **Unsnooze.** Click the x on a snoozed row. The label becomes empty and
  the row goes back to "Idle".
- **Wake.** Looking at an agent (focus, click) does not change `since`, so
  the agent stays snoozed. Any change to the agent's own state changes
  `since`: a prompt you send, or a change the agent makes on its own. The
  label then no longer matches, the agent goes back to its normal section,
  and the stale label is cleared one time.
- **Helpers.** While a helper of a snoozed agent works, the agent shows in
  "Working". When the helpers stop, the agent goes back to "Snoozed",
  because the agent's own `since` did not change.
- **Pins and grouped view ignore snoozes.** A pinned agent is never
  snoozed. Grouped view lists snoozed agents in their space.
- **Shared state.** The label is a core label, as `herdr.pinned` is, so
  every Herdr client sees the snooze, and it stays after a restart.
- **Fold state.** "Snoozed" remembers if it is open in the mod's
  `localStorage` key `snoozed.open`, as "Idle" does with `idle.open`.
- **Agent order.** `setAgentOrder` puts snoozed agents last, so
  `agent.next` reaches them after all other agents.

## Built from

- `herdr-app do layout.clone '{"name":"main","as":"agents-sidebar"}'`, then
  change the four `"mod": "sheet-side"` blocks to `"agents-sidebar"`.
- `herdr-app do mod.clone '{"name":"sheet-side","as":"agents-sidebar"}'`.
  `mod.clone` also renames the overlay mod in `main.js` and `spaces.js`.
- All changes are in `mods/agents-sidebar/agents.js`, class `AgentList`:
  - Constructor: `this.host` from `exec("hostname", [])`;
    `this.snoozedOpen`, `this.snoozeOverride` (the click shows before the
    label write is done) and `this.clearing` (one clear for each stale
    label).
  - `row()`: the machine label (`full`, that is priority view or pinned,
    only) and the snooze button (from the new `snooze` argument).
  - `rows()`: read `herdr.snoozed` from `terminals()[i].labels`, mark each
    top-level item `snoozed`, move the snoozed items to a last group
    `status-snoozed`, and give that group its own fold.
  - `writeSnooze()` and `clearStaleSnooze()` write the label with
    `hc(["label", <address>, "herdr.snoozed=<value>"])`.
- `herdr` functions: `agents`, `terminals`, `exec`, `hc`, `setAgentOrder`.

## Watch out

- An agent's address has a `<machine>/` prefix only when it is remote. Use
  the prefix for the machine name, and the hostname for no prefix.
- `rows()` has no `cx`. Call `hc()` as a promise there, not in `cx.spawn`.
- An agent with `since: null` (older remote cores) gets no snooze button:
  an empty label means "not snoozed", so there is no value to compare.
- The mod's `localStorage` belongs to the mod's name. A rename resets the
  fold of "Idle" and "Snoozed" and the helper folds. Snoozes and pins stay,
  because they are core labels.
- Do not edit the shipped `sheet-side`: Herdr restores it on each start.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/agents-sidebar` passes.
- `herdr-app status` shows `"layout": "agents-sidebar"`.
- In priority view, local rows show this computer's hostname and remote
  rows show their machine.
- In grouped view, each header is `<space> · <machine>`, and only pinned
  rows show a machine label.
- Snooze an idle agent: it moves to "Snoozed", and
  `hc get <address> --json | jq '.labels["herdr.snoozed"]'` shows its
  `since` (`hc ls` does not show labels).
- Click the snoozed agent to look at it: it stays in "Snoozed".
- Send it a prompt: it leaves "Snoozed", and its label is empty.

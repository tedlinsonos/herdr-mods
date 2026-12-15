# Agents sidebar

The default Herdr window, with two changes to the Agents list in the
sidebar, and a tab count in the Spaces list. Each agent shows the machine it runs on, so that spaces with the
same name on two machines are easy to tell apart. In priority view, you can
snooze an idle agent: it moves to a folded "Snoozed" section and stays
there until the agent changes state. A space or tab where all agents are
snoozed shows a clock. The tab bar shows the machine of the
active space, and its "+" starts new work in the space's folder. The
Changes pane shows diffs with GitHub's colors.

## What you see

All of the window is the same as the shipped `main` layout, `sheet-side`,
`sheet-tabs`, `new-menu` and `changes` mods (0.1.21), except the Agents list, the tab
count, the host chip, the new space buttons, the snooze marks, the tab bar "+" menu
and the diff colors:

- **Host chip (tab bar).** At the right of the tab row, before the Files
  and Changes buttons, a chip shows the machine of the active space: a
  `monitor.svg` icon and this computer's hostname for a local space, a
  `server.svg` icon and the machine name for a remote space. 11.5 pt, theme
  `muted` text on `raised`, as the "more tabs" chip. When the row is
  narrow, the chip goes before the active tab gets smaller, but after the
  Files and Changes labels and icons.

- **Tab count (Spaces list).** A space with two or more tabs shows
  `layers.svg` (11 px) and the count at the right of its row, after the
  git tail: 11.5 pt, theme `dim`, tooltip `<n> tabs`. It never shrinks.
  The count includes settled tabs. In the rail, the tooltip is
  `<space> · <n> tabs`. A space takes its repo and branch from its first
  pane, so the count tells you that other tabs can be in other folders.

- **New space buttons (Spaces list).** Each connected machine header has a
  `plus.svg` (12 px) button of 26×22, tooltip `New space in ~ on <machine>`.
  It and the "New space there" row start the space in that machine's home,
  never in the focused folder. The "+" in the Spaces heading shows only where
  no machine header does (the rail, or no remote machines). It is 44 px wide
  when not narrow and starts in `~` on the active space's machine.

- **Tab bar "+" menu.** Terminal, the agents, "New space", "New worktree…"
  and "Open worktree…" start in the active space's folder: its first
  terminal's live folder (the folder the Spaces list names it after), else
  the folder it was made in. They do not use the focused pane's folder.
  "New space" also uses the active space's machine. `ctrl-shift-t` is
  Herdr's `tab.new`, so it still starts in the focused pane's folder.

- **Diff colors (Changes pane).** Added and removed lines use GitHub dark's
  green and red, not the theme's ANSI colors, in three strengths: the line
  (15%), its line-number gutter (30%) and the changed words (40%). A colored
  `+` or `−` follows the line number. The shipped tint (9%) made the two
  kinds of line look the same, mostly with protan color vision.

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
- **Snooze marks (Spaces list, tab bar).** A space or tab that has at least
  one agent, and where every agent is snoozed, shows `clock.svg` in theme
  `dim`: 11 px at the right end of the space row (tooltip `All agents
  snoozed`), 12 px in the status slot of the tab and of its row in the
  "more tabs" menu. Its name is in `dim` too, except on the active space or
  tab. Panes with no agent do not count. The rail shows no mark.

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
  snoozed. Grouped view lists snoozed agents in their space, and shows no
  snooze marks.
- **Marks follow the label.** The snooze marks read only the label, not
  the click override of the Agents list, so they can show a moment after
  the row moves. A busy helper removes the mark, as it moves its agent to
  "Working".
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
- The snooze rule is in `mods/agents-sidebar/snooze.js`: `SNOOZE`,
  `groupedBySpace()`, `isSnoozed()` and `snoozedPlaces()` (the tab and space
  ids for the marks). `mods/agents-tabs/snooze.js` is an identical copy, as
  `sidebar.js` is.
- Changes to the Agents list are in `mods/agents-sidebar/agents.js`,
  class `AgentList`:
  - Constructor: `this.host` from `exec("hostname", [])`;
    `this.snoozedOpen`, `this.snoozeOverride` (the click shows before the
    label write is done) and `this.clearing` (one clear for each stale
    label).
  - `row()`: the machine label (`full`, that is priority view or pinned,
    only) and the snooze button (from the new `snooze` argument).
  - `rows()`: read `herdr.snoozed` from `terminals()[i].labels`, mark each
    top-level item `snoozed` with `isSnoozed()`, move the snoozed items to a last group
    `status-snoozed`, and give that group its own fold.
  - `writeSnooze()` and `clearStaleSnooze()` write the label with
    `hc(["label", <address>, "herdr.snoozed=<value>"])`.
- The tab count is in `mods/agents-sidebar/spaces.js`: `tabCount()`
  (`spaces()[i].tabs.length`), the chip at the end of `row()`, and the
  tooltip in `compact()`. The snooze mark: `rows()` sets `this.snoozed` from
  `snoozedPlaces()`, and `row()` dims the name and adds the clock.
- The new space buttons use `newSpaceAtHome()` in
  `mods/agents-sidebar/spaces.js`: `space.new` with `folder: ""` is home;
  with no folder, it is the focused folder, and `"~"` fails. The heading "+"
  is in `spaceList()` in `main.js`, and reads `SpaceList.hasRemote`.
- `herdr` functions: `agents`, `terminals`, `exec`, `hc`, `setAgentOrder`.
- `herdr-app do mod.clone '{"name":"sheet-tabs","as":"agents-tabs"}'`, then
  change the layout's `"mod": "sheet-tabs"` block to `"agents-tabs"`. The
  changes are in `mods/agents-tabs/main.js`, class `Tabs`:
  - `init()`: `this.host` from `exec("hostname", [])`.
  - `render()`: `host` is `space.machine ?? this.host` (`machine` is null
    for this computer). An estimated chip width comes off `tabRoom` before
    the panel buttons get room. The `tab-host` chip is the first child of
    the right-hand group.
  - The `tab-new` button opens `agents-new-menu`, not `new-menu`.
  - `render()` and `renderMenu()`: `snoozedPlaces().tabs` dims the ink of
    a tab that is not active, and adds the clock after the status dot.
- `herdr-app do mod.clone '{"name":"new-menu","as":"agents-new-menu"}'`. In
  `render()` of `mods/agents-new-menu/main.js`, `folder` is the space's
  folder, with the same rule as `place()` in `mods/agents-sidebar/spaces.js`
  (a copy, not an import). Each row passes it:
  `tab.new {space, folder}`, `space.new {machine, folder}` (no arguments
  when no space is active) and the worktree dialog's `folder` prop.

- `herdr-app do mod.clone '{"name":"changes","as":"agents-changes"}'`, then
  change the layout's `"mod": "changes"` block to `"agents-changes"`. In
  `mods/agents-changes/main.js`: `DIFF_TINT` holds the colors;
  `markWords()` (called from `diffRows()`) pairs the n-th "-" row of a block
  with the n-th "+" row after it and marks the span between their common
  prefix and suffix; `diffRow()` draws the gutter and sign, `lineText()`
  the marked span. The diff's minimum width in `render()` has room for the
  sign.

## Watch out

- An agent's address has a `<machine>/` prefix only when it is remote. Use
  the prefix for the machine name, and the hostname for no prefix.
- `rows()` has no `cx`. Call `hc()` as a promise there, not in `cx.spawn`.
- An agent with `since: null` (older remote cores) gets no snooze button:
  an empty label means "not snoozed", so there is no value to compare.
- The mod's `localStorage` belongs to the mod's name. A rename resets the
  fold of "Idle" and "Snoozed" and the helper folds. Snoozes and pins stay,
  because they are core labels.
- Do not edit the shipped `sheet-side`, `sheet-tabs`, `new-menu` or `changes`: Herdr
  restores them on each start.
- Change `snooze.js` in one mod, then copy it to the other: `cmp` the two
  files before a capture.
- The layout's `preview` still points to `mods/sheet-tabs/preview.svg`.

## Done when

- `herdr-app check ~/.config/herdr-app/mods/agents-sidebar`,
  `.../mods/agents-tabs` and `.../mods/agents-new-menu` pass.
- The tab bar shows this computer's hostname for a local space, and the
  machine name for a remote space.
- `herdr-app status` shows `"layout": "agents-sidebar"`.
- In priority view, local rows show this computer's hostname and remote
  rows show their machine.
- A space with two or more tabs shows the layers icon and its count; a
  space with one tab shows none.
- Focus a terminal in a folder, then click the "+" of its machine: the new
  space starts in `~`. Also for a remote machine.
- In a space whose first pane is in folder A, focus a pane in folder B,
  then click the tab bar "+": Terminal, an agent and "New space" start in
  A, and "New worktree…" uses A's repo. `ctrl-shift-t` starts in B.
- The Spaces heading has no "+" when there are remote machines and the
  sidebar is wide; it has one in the rail.
- In grouped view, each header is `<space> · <machine>`, and only pinned
  rows show a machine label.
- Snooze an idle agent: it moves to "Snoozed", and
  `hc get <address> --json | jq '.labels["herdr.snoozed"]'` shows its
  `since` (`hc ls` does not show labels).
- Click the snoozed agent to look at it: it stays in "Snoozed".
- Send it a prompt: it leaves "Snoozed", and its label is empty.
- Snooze the only agent of a space: its space row and its tab show the
  clock and a dim name. Send it a prompt: both marks go.
- A space with a snoozed agent and an agent that is not snoozed shows no
  mark; only the snoozed agent's tab shows the clock.
- In grouped view, no space or tab shows the clock.

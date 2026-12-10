# herdr-mods

Layouts and mods for the Herdr app. Read `~/.config/herdr-app/AGENTS.md`
first: it is Herdr's manual for layouts, mods and `herdr-app` commands.

## Live copy and repo copy

Herdr loads files only from `~/.config/herdr-app`. This repo holds the
versioned copy, and the live files are copies, not symlinks. The live copy
can be ahead of the repo while you try a change.

1. Edit the live files in `~/.config/herdr-app`. Herdr reloads a mod on save.
2. Run `herdr-app check ~/.config/herdr-app/mods/<name>` after each change.
3. When the change works, run `./herdr-mods capture`, then commit.

Do not leave a working change only in the live copy: a reinstall from the
repo replaces it.

`./herdr-mods` copies between the two:

| Command | Does |
|---|---|
| `status` (default) | Lists files that differ, are not installed, or are only live. |
| `diff` | Shows the differences, repo to live. |
| `install` | Copies repo to live, then runs `herdr-app check` on each mod. Refuses when a live file differs from the repo. |
| `install --force` | Copies repo to live, and replaces live changes. |
| `capture` | Copies live to repo, also new files in a tracked mod. |

`install` never deletes a live file. To remove a file from a mod, delete it
in both places.

## Layout of a unit

```
<unit>/
  layouts/<unit>.json   the layout (a clone of a shipped layout)
  mods/<mod>/           each mod it needs
  RECIPE.md             the brief to build it again
```

Do not commit files that Herdr writes into a mod folder: `jsconfig.json` and
`*.d.ts`.

## Clones of shipped files

A unit that clones a shipped layout or mod records the base in
`cloned_from` (layout JSON, `mod.json`). Herdr does not update clones. To
take a newer base, clone the shipped file again and apply the changes that
`RECIPE.md` describes.

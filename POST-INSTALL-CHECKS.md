# Command & Shortcut Kit for VS Code: post-install checks

In desktop VS Code, switch to the profile where you installed the kit.
In **Extensions**, confirm **Command & Shortcut Kit for VS Code** is enabled and shows the version you
installed. Run **Developer: Reload Window** before checking the shortcuts.

## Commands and shortcuts

- [ ] **Ctrl+Alt+Shift+M** (**Cmd+Option+Shift+M** on macOS) opens the favorites
  menu. On a fresh install, look for **Command Kit: Open**, **Command Kit:
  Manage**, **Snippets: Insert Snippet**, **Developer: Toggle Keyboard
  Shortcuts Troubleshooting**, **Command Kit: Copy Snippet**, and **Open VS
  Code Shortcut Reference**. On upgrade, existing favorites and custom names
  should be preserved. Previously removed favorites may stay absent.
- [ ] **Command Kit: Manage** opens the menu for adding, renaming, moving,
  removing, exporting, and restoring favorites. Press **Esc** to leave
  everything unchanged.
- [ ] **Ctrl+4** opens the Integrated Browser in VS Code.
- [ ] In a writable editor, **F9** opens the snippet picker. Press **Esc**
  without selecting a snippet. On a Mac with media keys, try **Fn+F9** if
  plain **F9** does not reach VS Code.
- [ ] **Ctrl+5** opens the same reference as **Command Kit: Open VS Code
  Shortcut Reference** in the Command Palette. If **Markdown Preview
  Enhanced** is enabled, its preview should open too. Without it, the file
  stays open and VS Code may report that the preview command was not found.
- [ ] Press **Ctrl+6**, pick **Handle reviewer findings**, and paste into the
  Claude Code chat box. The prompt appears as plain text ending with
  `<review>`, `[PASTE REVIEW HERE]` and `</review>`.
- [ ] Save any work, then press **Ctrl+3**. The VS Code window should reload.
- [ ] Pick **Developer: Toggle Keyboard Shortcuts Troubleshooting** from the
  favorites menu, press a shortcut, and check that the **Output** panel logs
  the key and the command it ran. Pick it again to stop logging.

Use **Control**, not **Command**, for **Ctrl+3** to **Ctrl+6** on
macOS. If a key runs a different action, look it up in **Preferences: Open
Keyboard Shortcuts**. User bindings take priority over extension defaults.

## Reference deployment

- [ ] Confirm the opened `my-shortcuts.md` is in the VS Code user folder,
  not inside the extension:
  - Linux: `~/.config/Code/User/my-shortcuts.md` (or under `$XDG_CONFIG_HOME`).
  - macOS: `~/Library/Application Support/Code/User/my-shortcuts.md`.
  - Windows: `%APPDATA%\Code\User\my-shortcuts.md`.
- [ ] After an upgrade, an unedited copy the extension previously deployed
  should show the latest reference. If VS Code reports that it kept a local
  copy, click **Compare with Package**. The packaged copy should be on the
  left and your local copy on the right. The comparison does not replace or
  merge either file. No notification is expected when the copies match.

## Snippet deployment

- [ ] Confirm `my-snippets.code-snippets` exists in the `snippets` folder of
  the VS Code user folder:
  - Linux: `~/.config/Code/User/snippets/` (or under `$XDG_CONFIG_HOME`).
  - macOS: `~/Library/Application Support/Code/User/snippets/`.
- [ ] In any editor, press **F9** and pick **Handle reviewer findings**. The
  review prompt is inserted with **[PASTE REVIEW HERE]** selected.
- [ ] If the file already had your own snippets, they are still there,
  unchanged, with the kit snippets added after them.
- [ ] After an upgrade, a kit snippet you edited keeps your version, and VS
  Code shows **Kept your edited snippet(s)** with **Open Snippets**.

For an optional backup check, use **Command Kit: Manage → Export backup** and
confirm the JSON file was written. To test restoring it, use a disposable VS
Code profile: **Restore backup** replaces that profile's favorites.

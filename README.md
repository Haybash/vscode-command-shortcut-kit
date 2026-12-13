# Command & Shortcut Kit for VS Code

Formerly **My Commands**. The extension ID remains `local-workflows.my-commands`,
so existing installations can upgrade in place.

Keep a searchable list of favorite VS Code commands. The list starts with
Configure Snippets, Insert Snippet, Reload Window, Open Integrated Browser,
the MCP commands Open User Configuration, List Servers, Add Server, and Browse
MCP Servers, and **Command Kit: Open** and **Command Kit: Manage**.

## Install and use

1. In desktop VS Code, select the profile you want to use.
2. Open the Command Palette (**Ctrl+Shift+P** on Linux/Windows,
   **Cmd+Shift+P** on macOS), run **Extensions: Install from VSIX...**, and
   select `my-commands-1.0.0.vsix`. Run **Developer: Reload Window** before
   testing the shortcuts.
3. Press **Ctrl+Alt+Shift+M** (Mac: **Cmd+Option+Shift+M**).
   Type to filter and press **Enter** to run a favorite.

See `POST-INSTALL-CHECKS.md` in the project folder for a quick verification
checklist.

You can also run **Command Kit: Open** from the Command Palette. To change the
shortcut, open **Keyboard Shortcuts** (**Ctrl+K, then Ctrl+S** on Linux/Windows)
and search for **Command Kit: Open**.

## Versioning and rollback

Set the release version in `package.json` when cutting a new VSIX, not for
every edit. From `1.0.0`, use `1.0.1` for fixes, `1.1.0` for compatible
features, and `2.0.0` for breaking changes. Once a build is shared, do not
reuse its version number for different contents.

Run `npm test`, build the matching VSIX, install it over the current version,
and reload VS Code. Use [POST-INSTALL-CHECKS.md](./POST-INSTALL-CHECKS.md) to
verify it. Keep the extension ID (`local-workflows.my-commands`) unchanged
so the install replaces the existing version.

Keep only the **current verified VSIX** and **one previous known-good VSIX**
for rollback. For example, once `1.0.2` is verified, keep `1.0.2` and `1.0.1`
and delete `1.0.0`. If a new build fails verification, keep the known-good
installers. Use Git commits and release tags for source history instead of
keeping every installer. Personal shortcut notes are not part of this cleanup.

## Manage favorites

Run **Command Kit: Manage** from the Command Palette. To add a favorite, first
find the action in **Keyboard Shortcuts**, right-click it, and choose
**Copy Command ID**. Then use **Add a favorite**, paste the ID, and give it a
name. To reorder, use **Move a favorite** and choose its new numbered position.
Manage also lets you rename and remove entries.
The old default labels for **Open** and **Manage** are updated on upgrade
without changing custom labels. Selecting **Open** from the list reopens the
menu. You can remove either favorite.

Command Kit adds **Open VS Code Shortcut Reference** to the list once. This
replaces the old default label **Open Copilot Shortcuts** without duplicating
the favorite or changing a custom label.

The list is shared across workspaces in the active profile. Favorite commands
run without extra arguments; some require a particular VS Code version,
extension, setting, or editor context. An unavailable command can stay in your
list until it becomes available again.

## Shortcut reference

The package includes `my-shortcuts.md` as the source. When the
extension activates in desktop VS Code, it copies the file to the stable VS Code
user folder. It is shared across profiles and does not require Copilot or Claude:

- Linux: `~/.config/Code/User/my-shortcuts.md` (or under `$XDG_CONFIG_HOME`).
- macOS: `~/Library/Application Support/Code/User/my-shortcuts.md`.
- Windows: `%APPDATA%\Code\User\my-shortcuts.md`.

If the current copy still matches a previously deployed release recorded by this
profile, newer packages update it automatically. If it contains local edits or
is of unknown origin, the extension keeps it. After VS Code opens or reloads,
select **Compare with Package** in the notification to see both copies in a
diff editor. To include your changes in future installs, merge them into the
package source before rebuilding. If only an old `copilot-shortcuts.md` exists,
the extension carries forward any local edits and leaves the old file untouched.

To ship reference changes to other machines, edit the package's
`my-shortcuts.md`, bump the extension version, and rebuild the VSIX. Editing
the Markdown only changes the reference; to change a shipped keybinding, also
update `contributes.keybindings` in `package.json`.

**Open VS Code Shortcut Reference** opens the local copy in an editor and tries
to launch Markdown Preview Enhanced. If that extension is unavailable, the
file stays open even though the preview fails.

Command Kit installs these VS Code shortcut defaults: **Ctrl+3** reloads the window,
**Ctrl+4** opens the integrated browser, and **Ctrl+5** opens the shortcut
reference. On macOS, use **Control**, not Command. These three bindings can
replace built-in editor-group shortcuts. **F9** opens the snippet picker instead
of toggling a breakpoint. User bindings take priority; the extension does not
edit the user's keybindings file. Personal remaps in the reference are documented
but not installed.

## Back up or move the list

Use **Command Kit: Manage → Export backup** to save the list as JSON. Keep a
copy somewhere you can find it before switching machines or profiles. Install
the extension in the destination profile, then use **Restore backup** and
confirm **Replace**. Restore replaces the whole list, so export the destination
list first if you want to keep it.

Import only backups you trust. Backups contain display names and command IDs,
not your shortcuts, snippets, MCP settings, or credentials.

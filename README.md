# Command & Shortcut Kit for VS Code

Formerly **My Commands**. The extension ID remains `local-workflows.my-commands`,
so existing installations can upgrade in place.

Keep a searchable list of favorite VS Code commands. The list starts with
Configure Snippets, Insert Snippet, Reload Window, Open Integrated Browser,
the MCP commands Open User Configuration, List Servers, Add Server, and Browse
MCP Servers, **Command Kit: Open**, **Command Kit: Manage**, **Developer:
Toggle Keyboard Shortcuts Troubleshooting**, and **Command Kit: Copy Snippet**.
Keyboard Shortcuts Troubleshooting logs each key press and the command it runs
to the **Output** panel, which helps when a shortcut runs the wrong command. Run
it again to stop logging. The kit also installs a shortcut reference and a set
of global snippets.

## Install and use

1. In desktop VS Code, select the profile you want to use.
2. Open the Command Palette (**Ctrl+Shift+P** on Linux/Windows,
   **Cmd+Shift+P** on macOS), run **Extensions: Install from VSIX...**, and
   select `my-commands-1.1.0.vsix`. Run **Developer: Reload Window** before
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
and reload VS Code. Use `POST-INSTALL-CHECKS.md` to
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
On upgrade, **Developer: Toggle Keyboard Shortcuts Troubleshooting** and
**Command Kit: Copy Snippet** are added to the end of an existing list once. If
you remove one, it stays removed.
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
**Ctrl+4** opens the integrated browser, **Ctrl+5** opens the shortcut
reference, and **Ctrl+6** runs **Command Kit: Copy Snippet**. On macOS, use
**Control**, not Command. These four bindings can replace built-in
editor-group shortcuts. **F9** opens the snippet picker instead
of toggling a breakpoint. User bindings take priority; the extension does not
edit the user's keybindings file. Personal remaps in the reference are documented
but not installed.

## Global snippets

The package includes `my-snippets.code-snippets` as the source. When the
extension activates in desktop VS Code, it merges these snippets into a global
snippets file in the `snippets` folder of the same VS Code user folder. Global
snippets work in every language and every profile:

- Linux: `~/.config/Code/User/snippets/my-snippets.code-snippets` (or under
  `$XDG_CONFIG_HOME`).
- macOS: `~/Library/Application Support/Code/User/snippets/my-snippets.code-snippets`.
- Windows: `%APPDATA%\Code\User\snippets\my-snippets.code-snippets`.

The kit matches snippets by name and changes only its own entries:

- **Missing:** the kit adds the snippet, including one you deleted. To stop
  using a kit snippet, edit it rather than deleting it.
- **Unchanged since the kit last deployed it:** the kit updates it to the
  packaged version.
- **Edited by you:** the kit keeps your version and shows a notification
  with **Open Snippets**.

Your own snippets, comments and formatting in the file are left as they are.
If the file is open with unsaved changes, or is not valid JSON with comments,
the kit leaves it untouched and shows an error. Save or fix it, then reload VS
Code.

To use a snippet, press **F9** (**Fn+F9** on a Mac with media keys) in an
editor and pick it, or type its prefix where suggestions appear. This also works
in chat boxes that are VS Code editors, such as Copilot Chat.

Some chat boxes, such as Claude Code's, are web pages inside VS Code, and
snippets cannot run there. For those, press **Ctrl+6** (**Command Kit: Copy
Snippet**), pick a snippet from `my-snippets.code-snippets`, and paste it. The
copy is plain text: placeholders keep their text (for example
`[PASTE REVIEW HERE]`), a choice uses its first option, and tab stops and
variables without a default are left empty.

Included snippets:

| Name | Prefix | Inserts |
|---|---|---|
| Handle reviewer findings | `review-findings` | A prompt for handling a reviewer agent's findings, with the cursor on the review placeholder |

To add or change a shipped snippet, edit the package's
`my-snippets.code-snippets`, bump the extension version, and rebuild the VSIX.
Write each body as snippet syntax: escape a literal `$` as `\\$`.

## Back up or move the list

Use **Command Kit: Manage → Export backup** to save the list as JSON. Keep a
copy somewhere you can find it before switching machines or profiles. Install
the extension in the destination profile, then use **Restore backup** and
confirm **Replace**. Restore replaces the whole list, so export the destination
list first if you want to keep it.

Import only backups you trust. Backups contain display names and command IDs,
not your shortcuts, snippets, MCP settings, or credentials. To move your
snippets, copy `my-snippets.code-snippets` from the `snippets` folder above.

## License

[MIT](LICENSE) © 2026 Haybash. You can use, change and share this kit, including
in your own projects, as long as you keep the copyright notice and the license
text with any copy or substantial part of it.

'use strict';

const { homedir } = require('node:os');
const { deployReference, userDirectory } = require('./shortcut-reference.cjs');
const { deploySnippets, parseJsonc, snippetText, snippetsFileName } = require('./snippets.cjs');

const insertSnippet = { label: 'Snippets: Insert Snippet', id: 'editor.action.insertSnippet' };
const keybindingsLog = {
  label: 'Developer: Toggle Keyboard Shortcuts Troubleshooting',
  id: 'workbench.action.toggleKeybindingsLog',
};
const copySnippet = { label: 'Command Kit: Copy Snippet', id: 'myCommands.copySnippet' };
const openShortcuts = { label: 'Open VS Code Shortcut Reference', id: 'myCommands.openCopilotShortcuts' };
const menuCommands = [
  { label: 'Command Kit: Open', id: 'myCommands.open' },
  { label: 'Command Kit: Manage', id: 'myCommands.manage' },
];
const defaults = [
  { label: 'Snippets: Configure Snippets', id: 'workbench.action.openSnippets' },
  { label: 'Developer: Reload Window', id: 'workbench.action.reloadWindow' },
  { label: 'Browser: Open Integrated Browser', id: 'workbench.action.browser.open' },
  { label: 'MCP: Open User Configuration', id: 'workbench.mcp.openUserMcpJson' },
  { label: 'MCP: List Servers', id: 'workbench.mcp.listServer' },
  { label: 'MCP: Add Server...', id: 'workbench.mcp.addConfiguration' },
  { label: 'MCP: Browse MCP Servers', id: 'workbench.mcp.browseServers' },
  insertSnippet,
  ...menuCommands,
  keybindingsLog,
  copySnippet,
];

const storageKey = 'favorites';
const insertSnippetMigrationKey = 'insertSnippetDefaultAdded';
// Defaults added after release: each is appended to an existing list once.
const addedDefaults = [
  ['keybindingsLogDefaultAdded', keybindingsLog],
  ['copySnippetDefaultAdded', copySnippet],
];
const menuFavoritesMigrationKey = 'menuFavoritesUpdated';
const menuLabelsMigrationKey = 'commandKitLabelsUpdated';
const shortcutsMigrationKey = 'copilotShortcutsDefaultAdded';
const validId = (id) => typeof id === 'string' && /^\S+$/.test(id) && !id.startsWith('_');

function updateMenuLabel(item) {
  return menuCommands.find(({ id, label }) => item.id === id &&
    item.label === label.replace('Command Kit:', 'My Commands:')) ?? item;
}

function parseBackup(bytes) {
  const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (data?.version !== 1 || !Array.isArray(data.favorites)) {
    throw new Error('Expected a Command Kit version 1 backup.');
  }
  const ids = new Set();
  return data.favorites.map((item, index) => {
    if (!validId(item?.id) || typeof item.label !== 'string' || !item.label.trim() ||
        /[\r\n]/.test(item.label) || ids.has(item.id)) {
      throw new Error(`Invalid or duplicate favorite at position ${index + 1}.`);
    }
    ids.add(item.id);
    return updateMenuLabel({ id: item.id, label: item.label.trim() });
  });
}

function activate(context, vscode = require('vscode')) {
  const { commands, window, workspace, Uri } = vscode;
  const notifyError = (error) => window.showErrorMessage(`Command Kit: ${error.message ?? error}`);
  const reference = deployReference(context, vscode, Uri.file(userDirectory())).then((result) => {
    if (result.needsComparison) {
      void window.showWarningMessage(
        'Command Kit: Kept your local my-shortcuts.md because it differs from the packaged copy.',
        'Compare with Package',
      ).then((choice) => {
        if (choice === 'Compare with Package') {
          return commands.executeCommand('vscode.diff', result.source, result.target,
            'Shortcut Reference: Packaged ↔ Local');
        }
      }).catch(notifyError);
    }
    return result;
  }, async (error) => {
    await notifyError(error);
    return undefined;
  });
  const snippets = deploySnippets(context, vscode, Uri.file(userDirectory())).then((result) => {
    if (result.kept.length) {
      void window.showWarningMessage(
        `Command Kit: Kept your edited snippet(s) in ${snippetsFileName}: ${result.kept.join(', ')}.`,
        'Open Snippets',
      ).then(async (choice) => {
        if (choice === 'Open Snippets') {
          await window.showTextDocument(await workspace.openTextDocument(result.target));
        }
      }).catch(notifyError);
    }
    return result;
  }, async (error) => {
    await notifyError(error);
    return undefined;
  });
  const favorites = () => context.globalState.get(storageKey, defaults);
  const save = (list) => context.globalState.update(storageKey, list);
  let migration;
  const migrate = () => migration ??= (async () => {
    if (!context.globalState.get(insertSnippetMigrationKey)) {
      const saved = context.globalState.get(storageKey);
      if (saved && !saved.some((item) => item.id === insertSnippet.id)) {
        await save([...saved, insertSnippet]);
      }
      await context.globalState.update(insertSnippetMigrationKey, true);
    }
    for (const [key, favorite] of addedDefaults) {
      if (context.globalState.get(key)) continue;
      const saved = context.globalState.get(storageKey);
      if (saved && !saved.some((item) => item.id === favorite.id)) {
        await save([...saved, favorite]);
      }
      await context.globalState.update(key, true);
    }
    if (!context.globalState.get(menuFavoritesMigrationKey)) {
      const saved = context.globalState.get(storageKey);
      if (saved) {
        const missing = menuCommands.filter(({ id }) => !saved.some((item) => item.id === id));
        const renamed = saved.map((item) => item.id === openShortcuts.id &&
          item.label === 'Open Copilot Shortcuts' ? openShortcuts : item);
        if (missing.length || renamed.some((item, index) => item !== saved[index])) {
          await save([...renamed, ...missing]);
        }
      }
      await context.globalState.update(menuFavoritesMigrationKey, true);
    }
    if (!context.globalState.get(menuLabelsMigrationKey)) {
      const saved = context.globalState.get(storageKey);
      if (saved) {
        const renamed = saved.map(updateMenuLabel);
        if (renamed.some((item, index) => item !== saved[index])) await save(renamed);
      }
      await context.globalState.update(menuLabelsMigrationKey, true);
    }
    if (context.globalState.get(shortcutsMigrationKey)) return;
    if (!await reference) return;
    const list = favorites();
    if (!list.some((item) => item.id === openShortcuts.id)) {
      await save([...list, openShortcuts]);
    }
    await context.globalState.update(shortcutsMigrationKey, true);
  })();
  const pick = (items, title) => window.showQuickPick(items, { title, matchOnDescription: true });
  const rows = (list) => list.map(({ id, label }, index) => ({ label, description: id, id, index }));
  const nameInput = (value) => window.showInputBox({
    title: 'Command Kit: Display name',
    value,
    validateInput: (name) => name.trim() ? undefined : 'Enter a display name.',
  });

  async function open() {
    const list = favorites();
    if (!list.length) {
      if (await window.showInformationMessage('Command Kit: No favorites yet.', 'Manage') === 'Manage') {
        await commands.executeCommand('myCommands.manage');
      }
      return;
    }
    const registered = new Set(await commands.getCommands(true));
    const items = rows(list).map((row) => registered.has(row.id) ? row : {
      ...row, description: `${row.id} (unavailable)`,
    });
    let selected;
    do {
      selected = await pick(items, 'Command Kit');
    } while (selected?.id === 'myCommands.open');
    if (!selected) return;
    if (!registered.has(selected.id)) {
      await window.showWarningMessage(`Command Kit: ${selected.id} is not available in this window.`);
      return;
    }
    await commands.executeCommand(selected.id);
  }

  async function manage() {
    const choice = await pick([
      'Add a favorite',
      'Rename a favorite',
      'Move a favorite',
      'Remove a favorite',
      'Export backup',
      'Restore backup',
    ], 'Command Kit: Manage');
    if (!choice) return;
    if (choice === 'Export backup') {
      const destination = await window.showSaveDialog({
        defaultUri: Uri.joinPath(Uri.file(homedir()), 'my-commands-backup.json'),
        filters: { JSON: ['json'] },
      });
      if (destination) {
        await workspace.fs.writeFile(destination, Buffer.from(`${JSON.stringify({
          version: 1, favorites: favorites(),
        }, null, 2)}\n`));
        await window.showInformationMessage('Command Kit: Backup saved.');
      }
      return;
    }
    if (choice === 'Restore backup') {
      const [source] = await window.showOpenDialog({ filters: { JSON: ['json'] } }) ?? [];
      if (!source) return;
      const restored = parseBackup(await workspace.fs.readFile(source));
      if (await window.showWarningMessage(
        `Replace your current Command Kit list with ${restored.length} saved favorite(s)?`,
        { modal: true }, 'Replace',
      ) === 'Replace') {
        await save(restored);
        await window.showInformationMessage('Command Kit: Backup restored.');
      }
      return;
    }
    const list = [...favorites()];
    if (choice === 'Add a favorite') {
      const registered = new Set(await commands.getCommands(true));
      const input = await window.showInputBox({
        title: 'Command Kit: Add a favorite',
        prompt: 'In Keyboard Shortcuts, right-click a command and choose Copy Command ID.',
        placeHolder: 'Paste the command ID',
        validateInput: (input) => {
          const id = input.trim();
          if (!validId(id) || !registered.has(id)) return 'Enter a registered command ID.';
          if (list.some((item) => item.id === id)) return 'This command is already a favorite.';
          return undefined;
        },
      });
      if (input === undefined) return;
      const id = input.trim();
      const label = await nameInput(id);
      if (label !== undefined) await save([...list, { id, label: label.trim() }]);
      return;
    }
    if (!list.length) {
      await window.showInformationMessage('Command Kit: No favorites to edit.');
      return;
    }
    const selected = await pick(rows(list), `Command Kit: ${choice}`);
    if (!selected) return;
    const { id, label, index } = selected;
    if (choice === 'Rename a favorite') {
      const name = await nameInput(label);
      if (name === undefined) return;
      list[index] = { id, label: name.trim() };
    } else if (choice === 'Move a favorite') {
      const position = await pick(rows(list).map((row) => ({
        label: `${row.index + 1}. ${row.label}`, index: row.index,
      })), 'Command Kit: Choose the new position');
      if (!position) return;
      const [item] = list.splice(index, 1);
      list.splice(position.index, 0, item);
    } else if (choice === 'Remove a favorite') {
      if (await window.showWarningMessage(`Remove "${label}" from Command Kit?`,
        { modal: true }, 'Remove') !== 'Remove') return;
      list.splice(index, 1);
    }
    await save(list);
  }

  async function copySnippetText() {
    const target = (await snippets)?.target ??
      Uri.joinPath(Uri.file(userDirectory()), 'snippets', snippetsFileName);
    let bytes;
    try {
      bytes = await workspace.fs.readFile(target);
    } catch (error) {
      if (error.code !== 'FileNotFound') throw error;
      throw new Error(`${snippetsFileName} was not found. Reload VS Code to install the kit snippets.`);
    }
    const items = Object.entries(parseJsonc(new TextDecoder().decode(bytes)))
      .filter(([, snippet]) => snippet && typeof snippet === 'object' && 'body' in snippet)
      .map(([name, snippet]) => ({
        label: name,
        description: [snippet.prefix].flat().filter(Boolean).join(', '),
        detail: typeof snippet.description === 'string' ? snippet.description : undefined,
        snippet,
      }));
    if (!items.length) {
      await window.showInformationMessage(`Command Kit: No snippets in ${snippetsFileName}.`);
      return;
    }
    const selected = await window.showQuickPick(items, {
      title: 'Command Kit: Copy Snippet', matchOnDescription: true, matchOnDetail: true,
    });
    if (!selected) return;
    await vscode.env.clipboard.writeText(snippetText(selected.snippet.body));
    const paste = process.platform === 'darwin' ? 'Cmd+V' : 'Ctrl+V';
    await window.showInformationMessage(`Command Kit: Copied "${selected.label}". Paste it with ${paste}.`);
  }

  const reportErrors = (fn) => async () => {
    try {
      await migrate();
      await fn();
    } catch (error) {
      await notifyError(error);
    }
  };
  context.subscriptions.push(
    commands.registerCommand('myCommands.open', reportErrors(open)),
    commands.registerCommand('myCommands.manage', reportErrors(manage)),
    commands.registerCommand(copySnippet.id, reportErrors(copySnippetText)),
    commands.registerCommand(openShortcuts.id, reportErrors(async () => {
      const deployed = await reference;
      if (!deployed) return;
      const document = await workspace.openTextDocument(deployed.target);
      await window.showTextDocument(document);
      await commands.executeCommand('markdown-preview-enhanced.openPreview');
    })),
  );
  return Promise.all([reference, snippets]).then(() => undefined);
}

module.exports = { activate };

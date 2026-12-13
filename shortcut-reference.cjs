'use strict';

const { createHash } = require('node:crypto');
const { homedir } = require('node:os');
const { join } = require('node:path');
const { version } = require('./package.json');

// The known, unmodified reference from before it was bundled with the VSIX.
const legacyHash = 'ac5bc0289ad396278f5e816b5f12aa01bedcec150cae7d241809799010a6d072';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const versions = new Intl.Collator('en', { numeric: true });

function userDirectory(platform = process.platform, home = homedir(), env = process.env) {
  if (platform === 'darwin') return join(home, 'Library', 'Application Support', 'Code', 'User');
  if (platform === 'win32') return join(env.APPDATA || join(home, 'AppData', 'Roaming'), 'Code', 'User');
  return join(env.XDG_CONFIG_HOME || join(home, '.config'), 'Code', 'User');
}

async function deployReference(context, vscode, directory) {
  const { Uri, workspace } = vscode;
  const source = Uri.joinPath(context.extensionUri, 'my-shortcuts.md');
  const target = Uri.joinPath(directory, 'my-shortcuts.md');
  const legacy = Uri.joinPath(directory, 'copilot-shortcuts.md');
  const readIfPresent = async (uri) => {
    try {
      return await workspace.fs.readFile(uri);
    } catch (error) {
      if (error.code !== 'FileNotFound') throw error;
      return undefined;
    }
  };
  const isDirty = (uri) => workspace.textDocuments.some((doc) =>
    doc.isDirty && doc.uri.toString() === uri.toString());
  const packaged = await workspace.fs.readFile(source);
  const hash = digest(packaged);
  const stateKey = `shortcutReference:${target.toString()}`;
  let previous = context.globalState.get(stateKey);
  // Rebase the matching 1.0.8 test build without touching the user's notes.
  if (version === '1.0.0' && previous?.version === '1.0.8' && previous.hash === hash) {
    previous = { hash, version };
    await context.globalState.update(stateKey, previous);
  }
  const olderPackage = previous && versions.compare(version, previous.version) < 0;
  const local = await readIfPresent(target);
  if (!local) {
    const old = await readIfPresent(legacy);
    if (isDirty(legacy)) throw new Error('Save the old copilot-shortcuts.md and reload VS Code to migrate it.');
    await workspace.fs.createDirectory(directory);
    if (old && ![legacyHash, hash].includes(digest(old))) {
      await workspace.fs.copy(legacy, target, { overwrite: false });
      return { source, target, needsComparison: true };
    }
    await workspace.fs.copy(source, target, { overwrite: false });
  } else {
    const localHash = digest(local);
    const dirty = isDirty(target);
    if (localHash !== hash || dirty) {
      if (dirty || olderPackage || localHash !== previous?.hash) {
        return { source, target, needsComparison: true };
      }
      await workspace.fs.copy(source, target, { overwrite: true });
    }
  }
  if (!olderPackage && (previous?.hash !== hash || previous.version !== version)) {
    await context.globalState.update(stateKey, { hash, version });
  }
  return { source, target, needsComparison: false };
}

module.exports = { deployReference, userDirectory };

'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const { activate } = require('./extension.cjs');
const { version: packageVersion } = require('./package.json');
const { userDirectory } = require('./shortcut-reference.cjs');
const { parseJsonc, snippetText } = require('./snippets.cjs');

const source = `${__dirname}/my-shortcuts.md`;
const notes = `${userDirectory()}/my-shortcuts.md`;
const legacyNotes = `${userDirectory()}/copilot-shortcuts.md`;
const packagedNotes = readFileSync(source);
const snippetSource = `${__dirname}/my-snippets.code-snippets`;
const userSnippets = `${userDirectory()}/snippets/my-snippets.code-snippets`;
const packagedSnippets = readFileSync(snippetSource);
const kitSnippets = parseJsonc(packagedSnippets.toString());
const reviewSnippet = 'Handle reviewer findings';
const snippetHash = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function harness(initialState = [], localFiles = [], options = {}) {
  const state = new Map(initialState);
  const handlers = new Map();
  const files = new Map([[source, packagedNotes], [snippetSource, packagedSnippets], ...localFiles]);
  const registered = new Set(['example.run']);
  const events = [];
  const answers = [];
  // The extension reports errors in a notification, so keep the test's own
  // assertion failures here and rethrow them from invoke().
  const failures = [];
  const check = async (step) => {
    try {
      return await step();
    } catch (error) {
      failures.push(error);
      throw error;
    }
  };
  const context = {
    extensionUri: __dirname,
    subscriptions: [],
    globalState: {
      get: (key, fallback) => state.get(key) ?? fallback,
      update: async (key, list) => { state.set(key, list); },
    },
  };
  const vscode = {
    commands: {
      getCommands: async () => [...registered, ...handlers.keys()],
      registerCommand: (id, fn) => { handlers.set(id, fn); },
      executeCommand: async (id, ...args) => {
        if (handlers.has(id)) return handlers.get(id)();
        events.push(['run', id, ...args]);
      },
    },
    window: {
      showQuickPick: (rows) => check(() => {
        const next = answers.shift();
        if (typeof next === 'function') return next(rows);
        return typeof next === 'number' ? rows[next] : next;
      }),
      showInputBox: (options) => check(() => {
        const next = answers.shift();
        if (typeof next === 'function') return next(options);
        if (next !== undefined) assert.equal(options.validateInput(next), undefined);
        return next;
      }),
      showWarningMessage: async (message, action) => {
        events.push(['warning', message]);
        if (action?.modal) return answers.shift();
        if (options.compare && action === 'Compare with Package') return action;
      },
      showInformationMessage: async () => {},
      showErrorMessage: async (message) => { events.push(['error', message]); },
      showSaveDialog: async () => answers.shift(),
      showOpenDialog: async () => answers.shift(),
      showTextDocument: async (document) => { events.push(['show', document]); },
    },
    workspace: {
      textDocuments: [options.dirty && notes, options.dirtySnippets && userSnippets]
        .filter(Boolean).map((uri) => ({ isDirty: true, uri })),
      openTextDocument: async (path) => path,
      fs: {
        writeFile: async (path, bytes) => { files.set(path, bytes); },
        readFile: async (path) => {
          if (!files.has(path)) throw Object.assign(new Error('File not found'), { code: 'FileNotFound' });
          return files.get(path);
        },
        createDirectory: async () => {},
        copy: async (from, to, { overwrite }) => {
          assert.ok(overwrite || !files.has(to));
          files.set(to, files.get(from));
        },
      },
    },
    Uri: { file: (path) => path, joinPath: (...parts) => parts.join('/') },
    env: { clipboard: { writeText: async (text) => { events.push(['copy', text]); } } },
  };
  const activateAgain = () => activate(context, vscode);
  const startup = activateAgain();
  async function invoke(id, ...steps) {
    answers.push(...steps);
    await handlers.get(`myCommands.${id}`)();
    if (failures.length) throw failures.shift();
    assert.equal(answers.length, 0, 'Unused interaction steps');
  }
  return { invoke, files, events, activateAgain, startup, state };
}

const findFavorite = (id) => (rows) => {
  const row = rows.find((row) => row.id === id);
  assert.ok(row, `Missing favorite: ${id}`);
  return row;
};
const exampleFavorite = findFavorite('example.run');

test('add, rename, and reorder a favorite; launch after reactivation; remove it', async () => {
  const { invoke, events, activateAgain } = harness();
  await invoke('manage', 0, 'example.run', 'My Example');
  await invoke('manage', 1, exampleFavorite, 'Run Example');
  await invoke('manage', 2, exampleFavorite, 0);
  activateAgain();
  await invoke('open', (rows) => {
    assert.equal(rows[0].label, 'Run Example');
    assert.equal(rows[1].label, 'Snippets: Configure Snippets');
    return rows[0];
  });
  await invoke('manage', 3, 0, 'Remove');
  await invoke('open', (rows) => {
    assert.ok(!rows.some((row) => row.id === 'example.run'));
  });
  assert.deepEqual(events.filter(([kind]) => kind === 'run'), [['run', 'example.run']]);
});

test('reject an unknown or duplicate command while adding', async () => {
  const { invoke, events } = harness();
  await invoke('manage', 0, 'example.run', 'Example');
  await invoke('manage', 0, (options) => {
    assert.match(options.validateInput('unknown.command'), /registered/);
    assert.match(options.validateInput('example.run'), /already/);
  });
  assert.deepEqual(events, []);
});

test('round-trip a backup and keep the list on invalid or cancelled restore', async () => {
  const { invoke, files, events } = harness();
  await invoke('manage', 0, 'example.run', 'Example');
  await invoke('manage', 4, 'backup.json');
  await invoke('manage', 3, exampleFavorite, 'Remove');
  await invoke('manage', 5, ['backup.json'], undefined);
  await invoke('open', (rows) => assert.ok(!rows.some((row) => row.id === 'example.run')));
  await invoke('manage', 5, ['backup.json'], 'Replace');
  files.set('bad.json', Buffer.from(JSON.stringify({ version: 1, favorites: [
    { id: 'example.run', label: 'First' }, { id: 'example.run', label: 'Duplicate' },
  ] })));
  await invoke('manage', 5, ['bad.json']);
  await invoke('open', (rows) => assert.equal(exampleFavorite(rows).label, 'Example'));
  assert.match(events.find(([kind]) => kind === 'error')[1], /duplicate/);
});

test('restoring a favorite for an uninstalled extension does not run it', async () => {
  const { invoke, files, events } = harness();
  files.set('from-other-profile.json', Buffer.from(JSON.stringify({ version: 1, favorites: [
    { id: 'other.extension.action', label: 'Other action' },
  ] })));
  await invoke('manage', 5, ['from-other-profile.json'], 'Replace');
  await invoke('open', (rows) => {
    assert.match(rows[0].description, /unavailable/);
    return rows[0];
  });
  assert.match(events.at(-1)[1], /not available/);
  assert.ok(!events.some(([kind]) => kind === 'run'));
});

test('adds Insert Snippet to defaults and allows it to be removed permanently', async () => {
  const { invoke, activateAgain } = harness();
  await invoke('open', (rows) => {
    assert.ok(rows.some((row) => row.id === 'editor.action.insertSnippet' &&
      row.label === 'Snippets: Insert Snippet'));
  });
  await invoke('manage', 3, 7, 'Remove');
  activateAgain();
  await invoke('open', (rows) => {
    assert.ok(!rows.some((row) => row.id === 'editor.action.insertSnippet'));
  });
});

test('adds later defaults to new and existing lists once', async () => {
  for (const [id, label, saved] of [
    ['workbench.action.toggleKeybindingsLog', 'Developer: Toggle Keyboard Shortcuts Troubleshooting'],
    ['myCommands.copySnippet', 'Command Kit: Copy Snippet'],
  ].flatMap(([id, label]) => [undefined, [{ id: 'example.run', label: 'Example' }],
    [{ id, label: 'Key log' }, { id: 'example.run', label: 'Example' }]].map((saved) => [id, label, saved]))) {
    const { invoke, activateAgain } = harness(saved ? [['favorites', saved]] : []);
    await invoke('open', (rows) => {
      const matches = rows.filter((row) => row.id === id);
      assert.equal(matches.length, 1);
      assert.equal(matches[0].label, saved?.[0].id === id ? 'Key log' : label);
      if (saved) assert.equal(rows[0].label, saved[0].label);
    });
    await invoke('manage', 3, findFavorite(id), 'Remove');
    activateAgain();
    await invoke('open', (rows) => assert.ok(!rows.some((row) => row.id === id)));
  }
});

test('migrates existing favorites once without duplicating an existing snippet entry', async () => {
  for (const saved of [
    [{ id: 'example.run', label: 'Example' }],
    [{ id: 'example.run', label: 'Example' },
      { id: 'editor.action.insertSnippet', label: 'My snippets' }],
  ]) {
    const { invoke, activateAgain } = harness([['favorites', saved]]);
    await invoke('open', (rows) => {
      assert.equal(rows[0].label, 'Example');
      assert.equal(rows.filter((row) => row.id === 'editor.action.insertSnippet').length, 1);
      assert.equal(rows[1].label, saved[1]?.label ?? 'Snippets: Insert Snippet');
    });

    await invoke('manage', 3, 1, 'Remove');
    activateAgain();
    await invoke('open', (rows) => {
      assert.ok(!rows.some((row) => row.id === 'editor.action.insertSnippet'));
    });
  }
});

test('adds and opens personal shortcut notes without replacing favorites or restoring a removed entry', async () => {
  const { invoke, files, events, activateAgain } = harness([
    ['favorites', [{ id: 'example.run', label: 'Example' }]],
    ['insertSnippetDefaultAdded', true],
  ]);
  await invoke('open', (rows) => {
    assert.equal(rows[0].label, 'Example');
    const shortcut = findFavorite('myCommands.openCopilotShortcuts')(rows);
    assert.equal(shortcut.label, 'Open VS Code Shortcut Reference');
    return shortcut;
  });
  assert.deepEqual(events, [
    ['show', notes],
    ['run', 'markdown-preview-enhanced.openPreview'],
  ]);
  assert.deepEqual(files.get(notes), packagedNotes);
  await invoke('manage', 3, findFavorite('myCommands.openCopilotShortcuts'), 'Remove');
  activateAgain();
  await invoke('open', (rows) => {
    assert.ok(!rows.some((row) => row.id === 'myCommands.openCopilotShortcuts'));
  });
});

test('startup migrates edited legacy notes and keeps the original', async () => {
  const local = Buffer.from('# My newer legacy notes');
  const { startup, files, events } = harness([], [[legacyNotes, local]]);
  await startup;
  assert.deepEqual(files.get(legacyNotes), local);
  assert.deepEqual(files.get(notes), local);
  assert.match(events[0][1], /Kept your local/);
});

test('startup updates an untouched deployed copy but not local edits, dirty buffers or a newer release', async () => {
  const previous = Buffer.from('# Previous packaged reference');
  const edited = Buffer.from('# Local changes');
  for (const [local, version, dirty, expected, conflict] of [
    [previous, '0.9.0', false, packagedNotes, false],
    [edited, '0.9.0', false, edited, true],
    [previous, '0.9.0', true, previous, true],
    [previous, '99.0.0', false, previous, true],
  ]) {
    const hash = createHash('sha256').update(previous).digest('hex');
    const { startup, files, events } = harness(
      [[`shortcutReference:${notes}`, { hash, version }]], [[notes, local]], { dirty, compare: true },
    );
    await startup;
    assert.deepEqual(files.get(notes), expected);
    assert.equal(events.some(([kind]) => kind === 'warning'), conflict);
    assert.equal(events.some(([, id, left, right]) =>
      id === 'vscode.diff' && left === source && right === notes), conflict);
  }
});

test('version reset rebases the matching 1.0.8 test reference without changing user notes', {
  skip: packageVersion !== '1.0.0',
}, async () => {
  const hash = createHash('sha256').update(packagedNotes).digest('hex');
  const key = `shortcutReference:${notes}`;
  for (const local of [packagedNotes, Buffer.from('# Local changes')]) {
    const { startup, files, state } = harness([[key, { hash, version: '1.0.8' }]], [[notes, local]]);
    await startup;
    assert.deepEqual(state.get(key), { hash, version: '1.0.0' });
    assert.deepEqual(files.get(notes), local);
  }
});

test('stable VS Code path follows the macOS user folder and Linux XDG config', () => {
  assert.equal(userDirectory('darwin', '/Users/test', {}),
    '/Users/test/Library/Application Support/Code/User');
  assert.equal(userDirectory('linux', '/home/test', { XDG_CONFIG_HOME: '/config' }), '/config/Code/User');
});

test('new favorites can reopen the menu and launch Manage from it', async () => {
  const { invoke } = harness();
  await invoke('open', findFavorite('myCommands.open'), findFavorite('myCommands.manage'),
    'Add a favorite', 'example.run', 'Example');
  await invoke('open', (rows) => assert.equal(exampleFavorite(rows).label, 'Example'));
});

test('upgrading updates the old shortcut label and adds only missing menu favorites once', async () => {
  for (const label of ['Open Copilot Shortcuts', 'My keybindings']) {
    const { invoke, activateAgain } = harness([
      ['favorites', [
        { id: 'myCommands.openCopilotShortcuts', label },
        { id: 'myCommands.open', label: 'My menu' },
      ]],
      ['insertSnippetDefaultAdded', true],
      ['keybindingsLogDefaultAdded', true],
      ['copySnippetDefaultAdded', true],
      ['copilotShortcutsDefaultAdded', true],
    ]);
    await invoke('open', (rows) => {
      assert.deepEqual(rows.map(({ id, label }) => [id, label]), [
        ['myCommands.openCopilotShortcuts', label === 'Open Copilot Shortcuts'
          ? 'Open VS Code Shortcut Reference' : label],
        ['myCommands.open', 'My menu'],
        ['myCommands.manage', 'Command Kit: Manage'],
      ]);
    });

    await invoke('manage', 3, findFavorite('myCommands.manage'), 'Remove');
    activateAgain();
    await invoke('open', (rows) => {
      assert.deepEqual(rows.map(({ id }) => id), ['myCommands.openCopilotShortcuts', 'myCommands.open']);
    });
  }
});

test('renames legacy menu labels in saved favorites and backups without changing custom labels', async () => {
  const legacy = [
    { id: 'myCommands.open', label: 'My menu' },
    { id: 'myCommands.manage', label: 'My Commands: Manage' },
  ];
  const { invoke, files, activateAgain } = harness([
    ['favorites', legacy],
    ['insertSnippetDefaultAdded', true],
    ['keybindingsLogDefaultAdded', true],
    ['copySnippetDefaultAdded', true],
    ['menuFavoritesUpdated', true],
    ['copilotShortcutsDefaultAdded', true],
  ]);
  const check = (rows) => assert.deepEqual(rows.map(({ label }) => label),
    ['My menu', 'Command Kit: Manage']);
  await invoke('open', check);
  activateAgain();
  await invoke('open', check);
  files.set('legacy.json', Buffer.from(JSON.stringify({ version: 1, favorites: legacy })));
  await invoke('manage', 5, ['legacy.json'], 'Replace');
  await invoke('open', check);
});

const startWith = async (snippetsText, state = [], options = {}) => {
  const local = snippetsText === undefined ? [] : [[userSnippets, Buffer.from(snippetsText)]];
  const run = harness([['favorites', []], ...state], local, options);
  await run.startup;
  const text = run.files.get(userSnippets)?.toString();
  let snippets;
  try {
    snippets = parseJsonc(text);
  } catch {
    // Invalid files are checked by text instead.
  }
  return { ...run, text, snippets };
};

test('fresh install creates the global snippets file and later startups leave it alone', async () => {
  const { text, snippets, events, state, activateAgain, files } = await startWith(undefined);
  assert.deepEqual(snippets, kitSnippets);
  assert.match(text, /^\{\n\t"Handle reviewer findings": \{\n\t\t"prefix"/);
  assert.deepEqual(events, []);
  assert.deepEqual(state.get(`snippets:${userSnippets}`), { [reviewSnippet]: snippetHash(kitSnippets[reviewSnippet]) });
  await activateAgain();
  assert.equal(files.get(userSnippets).toString(), text);
});

test('appends missing kit snippets and keeps the existing file text, comments and snippets', async () => {
  const userBlock = '  // My own snippets\n  "Log": {\n    "prefix": "log",\n    "body": ["console.log($1)"], // keep\n  }';
  for (const [original, kept, indent] of [
    [`{\n${userBlock}\n  /* end */\n}\n`, `{\n${userBlock}`, '  '],
    [`{\n${userBlock},\n}\n`, `{\n${userBlock},`, '  '],
    ['{\r\n\t"Log": { "prefix": "log", "body": "x" }\r\n}\r\n', '{\r\n\t"Log": { "prefix": "log", "body": "x" }', '\t'],
    ['{}', '{', '\t'],
    ['// Only a comment\n{\n  // Nothing yet\n}\n', '// Only a comment\n{\n  // Nothing yet', '\t'],
    ['', '', '\t'],
  ]) {
    const { text, snippets, events } = await startWith(original);
    assert.ok(text.startsWith(kept), `Changed existing text:\n${text}`);
    assert.ok(text.includes(`${indent}"${reviewSnippet}": {`), `Wrong indent:\n${text}`);
    assert.deepEqual(snippets[reviewSnippet], kitSnippets[reviewSnippet]);
    if (original.includes('"Log"')) assert.equal(snippets.Log.prefix, 'log');
    if (original.includes('/* end */')) assert.ok(text.includes('/* end */'));
    assert.equal(text.includes('\r\n'), original.includes('\r\n'));
    assert.deepEqual(events, []);
  }
});

test('updates an unedited kit snippet, keeps an edited one and re-adds a missing one', async () => {
  const old = { prefix: 'review-findings', body: ['Old prompt'] };
  const stateKey = `snippets:${userSnippets}`;
  const previous = [[stateKey, { [reviewSnippet]: snippetHash(old) }]];
  const file = (value) => `{\n\t"Mine": { "prefix": "m", "body": "x" },\n\t"${reviewSnippet}": ${JSON.stringify(value)}\n}\n`;

  const updated = await startWith(file(old), previous);
  assert.deepEqual(updated.snippets[reviewSnippet], kitSnippets[reviewSnippet]);
  assert.equal(updated.snippets.Mine.prefix, 'm');
  assert.deepEqual(updated.events, []);
  assert.deepEqual(updated.state.get(stateKey), { [reviewSnippet]: snippetHash(kitSnippets[reviewSnippet]) });

  const editedValue = { ...old, body: ['My edited prompt'] };
  const edited = await startWith(file(editedValue), previous);
  assert.equal(edited.text, file(editedValue));
  assert.match(edited.events[0][1], /Kept your edited snippet\(s\) in my-snippets\.code-snippets: Handle reviewer findings/);
  assert.deepEqual(edited.state.get(stateKey), { [reviewSnippet]: snippetHash(old) });

  const removed = await startWith('{\n\t"Mine": { "prefix": "m", "body": "x" }\n}\n', previous);
  assert.deepEqual(removed.snippets[reviewSnippet], kitSnippets[reviewSnippet]);
});

test('leaves an invalid or unsaved snippets file unchanged and reports why', async () => {
  for (const [original, options, message] of [
    ['{ "Mine": { "body": "x" } oops', {}, /not a valid snippets file/],
    ['{ "Mine": { "body": "x" }', {}, /not a valid snippets file/],
    ['[]', {}, /not a valid snippets file/],
    ['{ "Mine": { "body": "x" } }', { dirtySnippets: true }, /Save my-snippets\.code-snippets/],
  ]) {
    const { text, events } = await startWith(original, [], options);
    assert.equal(text, original);
    assert.match(events.find(([kind]) => kind === 'error')?.[1] ?? '', message);
  }
});

test('the packaged snippets are valid and the review prompt has its placeholder', () => {
  for (const [name, snippet] of Object.entries(kitSnippets)) {
    assert.ok(snippet.prefix && Array.isArray(snippet.body) && snippet.description, name);
  }
  const body = kitSnippets[reviewSnippet].body.join('\n');
  assert.match(body, /<review>\n\$\{1:\[PASTE REVIEW HERE\]\}\n<\/review>/);
  assert.doesNotMatch(body.replace(/\$\{1:|\$0/g, ''), /\$|\\/);
});

test('snippet text keeps placeholders, defaults and first choices and drops tab stops', () => {
  for (const [body, expected] of [
    [['Hi ${1:name},', '$0'], 'Hi name,\n'],
    ['${1:outer ${2:inner}} $2 ${3} $TM_FILENAME ${TM_FILENAME}', 'outer inner    '],
    ['${1|one,two|} ${UNKNOWN_VAR:fallback} ${1/(.*)/$1/}', 'one fallback '],
    ['Cost: \\$5 \\} \\\\ $ ${ x}', 'Cost: $5 } \\ $ ${ x}'],
    [['<review>', '${1:[PASTE REVIEW HERE]}', '</review>'], '<review>\n[PASTE REVIEW HERE]\n</review>'],
  ]) {
    assert.equal(snippetText(body), expected, JSON.stringify(body));
  }
});

test('Copy Snippet copies the picked snippet from the user file as plain text', async () => {
  const own = '{ "Mine": { "prefix": ["m", "mine"], "body": "Hello ${1:there}", "description": "Mine" }, ' +
    `"${reviewSnippet}": ${JSON.stringify(kitSnippets[reviewSnippet])} }`;
  const { invoke, events } = await startWith(own);
  await invoke('copySnippet', (rows) => {
    assert.deepEqual(rows.map(({ label, description }) => [label, description]),
      [['Mine', 'm, mine'], [reviewSnippet, 'review-findings']]);
    return rows[1];
  });
  const copied = events.find(([kind]) => kind === 'copy')[1];
  assert.equal(copied, snippetText(kitSnippets[reviewSnippet].body));
  assert.match(copied, /^Below is a review[\s\S]*<review>\n\[PASTE REVIEW HERE\]\n<\/review>\n$/);
  assert.doesNotMatch(copied, /\$\{|\$0/);
  await invoke('copySnippet', undefined);
  assert.equal(events.filter(([kind]) => kind === 'copy').length, 1);
});

test('Copy Snippet reports an invalid snippets file instead of copying', async () => {
  const { invoke, events } = await startWith('{ "Mine": oops }');
  await invoke('copySnippet');
  assert.ok(!events.some(([kind]) => kind === 'copy'));
  assert.match(events.filter(([kind]) => kind === 'error').at(-1)[1], /not a valid snippets file/);
});

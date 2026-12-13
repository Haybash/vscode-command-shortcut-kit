'use strict';

const { createHash } = require('node:crypto');

const fileName = 'my-snippets.code-snippets';
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const invalid = () => new Error(`${fileName} is not a valid snippets file (JSON with comments). ` +
  'Fix it and reload VS Code to add the kit snippets.');

// Finds the end of the JSON string that starts at index `i`.
function stringEnd(text, i) {
  let j = i + 1;
  while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
  if (j >= text.length) throw invalid();
  return j + 1;
}

// Parses JSON with comments and trailing commas, as VS Code reads snippet files.
function parseJsonc(text) {
  let out = '';
  let comma = -1;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length;) {
    const c = text[i];
    if (c === '"') {
      const end = stringEnd(text, i);
      out += text.slice(i, end);
      i = end;
      comma = -1;
    } else if (text.startsWith('//', i)) {
      const end = text.indexOf('\n', i);
      i = end < 0 ? text.length : end;
    } else if (text.startsWith('/*', i)) {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) throw invalid();
      i = end + 2;
    } else {
      if ((c === '}' || c === ']') && comma >= 0) out = out.slice(0, comma) + out.slice(comma + 1);
      if (c === ',') comma = out.length;
      else if (!/\s/.test(c)) comma = -1;
      out += c;
      i += 1;
    }
  }
  try {
    return JSON.parse(out);
  } catch {
    throw invalid();
  }
}

// Returns the text ranges of the top-level object's properties, so the file can be
// edited in place without touching comments, formatting or other snippets.
function scanObject(text) {
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const skip = () => {
    for (;;) {
      if (i < text.length && /\s/.test(text[i])) i += 1;
      else if (text.startsWith('//', i)) {
        const end = text.indexOf('\n', i);
        i = end < 0 ? text.length : end + 1;
      } else if (text.startsWith('/*', i)) {
        const end = text.indexOf('*/', i + 2);
        if (end < 0) throw invalid();
        i = end + 2;
      } else return;
    }
  };
  const value = () => {
    if (text[i] === '"') {
      i = stringEnd(text, i);
    } else if (text[i] === '{' || text[i] === '[') {
      let depth = 0;
      do {
        if (text[i] === '"') i = stringEnd(text, i);
        else if (text.startsWith('//', i) || text.startsWith('/*', i)) skip();
        else {
          if (text[i] === '{' || text[i] === '[') depth += 1;
          else if (text[i] === '}' || text[i] === ']') depth -= 1;
          i += 1;
        }
      } while (depth > 0 && i < text.length);
      if (depth) throw invalid();
    } else {
      const literal = /^[^\s,}\]/]+/.exec(text.slice(i));
      if (!literal) throw invalid();
      i += literal[0].length;
    }
  };
  skip();
  if (i === text.length) return undefined;
  if (text[i] !== '{') throw invalid();
  const open = i;
  const properties = [];
  let trailingComma;
  i += 1;
  skip();
  while (text[i] !== '}') {
    if (text[i] !== '"') throw invalid();
    const keyStart = i;
    i = stringEnd(text, i);
    const name = JSON.parse(text.slice(keyStart, i));
    skip();
    if (text[i] !== ':') throw invalid();
    i += 1;
    skip();
    const start = i;
    value();
    properties.push({ name, keyStart, start, end: i });
    skip();
    trailingComma = undefined;
    if (text[i] === ',') {
      trailingComma = i;
      i += 1;
      skip();
    } else if (text[i] !== '}') throw invalid();
  }
  const close = i;
  i += 1;
  skip();
  if (i !== text.length) throw invalid();
  return { open, close, properties, trailingComma };
}

// Adds missing kit snippets to the global snippets file and updates the ones the
// kit deployed before, unless the user edited them. Everything else is kept.
async function deploySnippets(context, vscode, directory) {
  const { Uri, workspace } = vscode;
  const source = Uri.joinPath(context.extensionUri, fileName);
  const folder = Uri.joinPath(directory, 'snippets');
  const target = Uri.joinPath(folder, fileName);
  const decode = (bytes) => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const packaged = parseJsonc(decode(await workspace.fs.readFile(source)));
  if (workspace.textDocuments.some((doc) => doc.isDirty && doc.uri.toString() === target.toString())) {
    throw new Error(`Save ${fileName} and reload VS Code to update the kit snippets.`);
  }
  let local;
  try {
    local = decode(await workspace.fs.readFile(target));
  } catch (error) {
    if (error.code !== 'FileNotFound') throw error instanceof TypeError ? invalid() : error;
  }
  const text = local ?? '';
  const scanned = scanObject(text);
  const existing = new Map(scanned?.properties.map((property) => [property.name, property]));
  const first = scanned?.properties[0];
  const leading = first ? text.slice(text.lastIndexOf('\n', first.keyStart) + 1, first.keyStart) : '';
  const indent = /^[ \t]+$/.test(leading) ? leading : '\t';
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const format = (value) => JSON.stringify(value, null, indent).split('\n').join(eol + indent);
  const stateKey = `snippets:${target.toString()}`;
  const previous = context.globalState.get(stateKey) ?? {};
  const deployed = { ...previous };
  const edits = [];
  const added = [];
  const updated = [];
  const kept = [];
  for (const [name, snippet] of Object.entries(packaged)) {
    const hash = digest(snippet);
    const found = existing.get(name);
    if (!found) {
      added.push(name);
    } else {
      const current = digest(parseJsonc(text.slice(found.start, found.end)));
      if (current !== hash) {
        if (current !== previous[name]) {
          kept.push(name);
          continue;
        }
        edits.push({ start: found.start, end: found.end, text: format(snippet) });
        updated.push(name);
      }
    }
    deployed[name] = hash;
  }
  const entries = added.map((name) => `${indent}${JSON.stringify(name)}: ${format(packaged[name])}`);
  let result = text;
  if (!scanned) {
    if (entries.length) result = `{${eol}${entries.join(`,${eol}`)}${eol}}${eol}`;
  } else {
    if (entries.length) {
      const { open, close, properties, trailingComma } = scanned;
      const last = properties.at(-1);
      if (!last) {
        const blank = !text.slice(open + 1, close).trim();
        edits.push({ start: blank ? open + 1 : close, end: close, text: `${eol}${entries.join(`,${eol}`)}${eol}` });
      } else if (trailingComma !== undefined) {
        edits.push({ start: trailingComma + 1, end: trailingComma + 1,
          text: entries.map((entry) => `${eol}${entry},`).join('') });
      } else {
        edits.push({ start: last.end, end: last.end, text: entries.map((entry) => `,${eol}${entry}`).join('') });
      }
    }
    for (const edit of edits.sort((a, b) => b.start - a.start)) {
      result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
    }
  }
  if (result !== text) {
    const check = parseJsonc(result);
    if (Object.keys(packaged).some((name) => !kept.includes(name) && digest(check[name]) !== deployed[name])) {
      throw new Error(`Could not update ${fileName} safely. It was left unchanged.`);
    }
    await workspace.fs.createDirectory(folder);
    await workspace.fs.writeFile(target, Buffer.from(result));
  }
  if (Object.keys(deployed).some((name) => deployed[name] !== previous[name])) {
    await context.globalState.update(stateKey, deployed);
  }
  return { source, target, added, updated, kept };
}

// Turns a snippet body into the plain text it would insert, for pasting where
// snippets cannot run: placeholders and variable defaults keep their text, the
// first choice is used, and tab stops, other variables and transforms are empty.
function snippetText(body) {
  const text = Array.isArray(body) ? body.join('\n') : String(body ?? '');
  let i = 0;
  const parse = (nested) => {
    let out = '';
    while (i < text.length) {
      const c = text[i];
      if (c === '\\' && '$}\\'.includes(text[i + 1] ?? '')) {
        out += text[i + 1];
        i += 2;
      } else if (nested && c === '}') {
        return out;
      } else if (c === '$') {
        const start = i;
        const simple = /^\$(\d+|[A-Za-z_]\w*)/.exec(text.slice(i));
        const braced = /^\$\{(\d+|[A-Za-z_]\w*)/.exec(text.slice(i));
        if (simple) {
          i += simple[0].length;
        } else if (braced) {
          i += braced[0].length;
          if (text[i] === '}') {
            i += 1;
          } else if (text[i] === ':') {
            i += 1;
            out += parse(true);
            i += 1;
          } else if (text[i] === '|' && text.indexOf('|}', i + 1) > i) {
            const end = text.indexOf('|}', i + 1);
            out += text.slice(i + 1, end).split(/(?<!\\),/)[0].replace(/\\([,|\\$}])/g, '$1');
            i = end + 2;
          } else if (text[i] === '/') {
            while (i < text.length && text[i] !== '}') i += text[i] === '\\' ? 2 : 1;
            i += 1;
          } else {
            i = start + 1;
            out += '$';
          }
        } else {
          out += c;
          i += 1;
        }
      } else {
        out += c;
        i += 1;
      }
    }
    return out;
  };
  return parse(false);
}

module.exports = { deploySnippets, parseJsonc, snippetText, snippetsFileName: fileName };

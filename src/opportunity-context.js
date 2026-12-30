import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { FinderError } from './contracts.js';

// Only registry-backed physical directories. Never use the process cwd or a profile fallback.
export const OPPORTUNITY_CONTEXT_LIMITS = Object.freeze({ maxFiles: 8, maxFileBytes: 32768, maxTotalBytes: 98304, maxEntries: 100 });
const TEXT_EXTENSIONS = new Set(['.md', '.markdown', '.txt', '.rst', '.csv', '.tsv', '.json', '.yaml', '.yml', '.js', '.jsx', '.ts', '.tsx', '.py', '.sql', '.html', '.css']);
const BLOCKED_PARTS = new Set(['node_modules', 'vendor', 'dist', 'build', 'credentials', 'secrets']);
const CREDENTIAL_NAME = /(?:^|[._-])(?:credentials?|secrets?|tokens?|passwords?|passwd|id_rsa|id_ed25519|private[_-]?keys?)(?:[._-]|$)/iu;
const PRIVATE_EXTENSION = /\.(?:pem|key|p12|pfx|keystore|jks|sqlite|sqlite3|db|db3)$/iu;
const SECRET_CONTENT = /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16})\b|\bBearer\s+[A-Za-z0-9._~-]{20,}|\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|passwd)\b\s*["']?\s*[:=]\s*["'][^"'\r\n]{8,}["']/iu;
const UNQUOTED_SECRET = /\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|passwd)\b\s*[:=]\s*(?!(?:process\.env\.|import\.meta\.env\.|YOUR_|REDACTED\b|PLACEHOLDER\b|EXAMPLE\b))[A-Za-z0-9_./+~=\-]{8,}/iu;
const inside = (root, candidate) => { const relative = path.relative(root, candidate); return relative === '' || relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative); };
const sameFile = (left, right) => left.dev === right.dev && left.ino === right.ino;
const reject = code => { throw new FinderError(code); };
const aborted = signals => { if (signals.some(signal => signal?.aborted)) reject('MODEL_ABORTED'); };

function safeRelative(value, { directory = false } = {}) {
  if (directory && value === '') return '';
  if (typeof value !== 'string' || !value || value.length > 1000 || value !== value.trim() || /[\u0000-\u001f\u007f\\:]/u.test(value) || path.isAbsolute(value)) reject('CONTEXT_FILE_BLOCKED');
  const segments = value.split('/');
  if (segments.some(segment => !segment || segment === '.' || segment === '..' || segment.startsWith('.') || BLOCKED_PARTS.has(segment.toLowerCase()) || CREDENTIAL_NAME.test(segment) || PRIVATE_EXTENSION.test(segment))) reject('CONTEXT_FILE_BLOCKED');
  if (!directory && !TEXT_EXTENSIONS.has(path.extname(value).toLowerCase()) && !/^(?:README|LICENSE)$/u.test(path.basename(value))) reject('CONTEXT_FILE_BLOCKED');
  return segments.join('/');
}

function safeArguments(input, names) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !names.includes(key))) reject('CONTEXT_FILE_BLOCKED');
  if (typeof input.workspaceId !== 'string' || !input.workspaceId.trim() || input.workspaceId.length > 200 || /[\u0000-\u001f\u007f]/u.test(input.workspaceId)) reject('CONTEXT_UNAVAILABLE');
  return input;
}

function limitsFrom(options) {
  return Object.freeze(Object.fromEntries(Object.entries(OPPORTUNITY_CONTEXT_LIMITS).map(([key, max]) => [key, Number.isSafeInteger(options[key]) && options[key] > 0 ? Math.min(options[key], max) : max])));
}

// A projected WorkspaceView.path only describes where a new session starts.
// Finder selects a workspace and relative names, never a resource within a list.
export function workspaceDirectories(registry, entity) {
  if (!entity) reject('CONTEXT_UNAVAILABLE');
  if (!('defaultEnvironmentId' in entity)) {
    if (registry.environments || typeof entity.path !== 'string' || !path.isAbsolute(entity.path)) reject('CONTEXT_UNAVAILABLE');
    return { paths: [entity.path] };
  }
  const id = entity.defaultEnvironmentId, store = registry.environments;
  const env = typeof id === 'string' && id && store?.get(id);
  if (!env || env.id !== id || typeof env.updatedAt !== 'string' || !env.updatedAt ||
      !Array.isArray(env.resources) || !env.resources.length) reject('CONTEXT_UNAVAILABLE');
  const paths = env.resources.map(resource => {
    if (resource?.kind !== 'dir' || typeof resource.path !== 'string' || !path.isAbsolute(resource.path)) reject('CONTEXT_UNAVAILABLE');
    return resource.path;
  });
  if (store.mainDirectory(id) !== paths[0] || entity.path !== undefined && entity.path !== paths[0]) reject('CONTEXT_UNAVAILABLE');
  return { paths, environment: [id, env.updatedAt] };
}

export async function workspaceDirectory(registry, entity) {
  try {
    const { paths, environment } = workspaceDirectories(registry, entity);
    if (paths.length !== 1) reject('CONTEXT_UNAVAILABLE');
    const root = paths[0];
    if (await fs.realpath(root) !== root) reject('CONTEXT_UNAVAILABLE');
    const stat = await fs.lstat(root, { bigint: true });
    if (!stat.isDirectory() || stat.isSymbolicLink()) reject('CONTEXT_UNAVAILABLE');
    const directoryKey = createHash('sha256').update(JSON.stringify([
      entity.id, environment, root, String(stat.dev), String(stat.ino), String(stat.birthtimeNs),
    ])).digest('hex');
    return { root, directoryKey, environment };
  } catch { reject('CONTEXT_UNAVAILABLE'); }
}

/**
 * Read only explicitly selected text files from a registered Host workspace.
 * The caller owns user-action/grant gating. Metadata never reads file content;
 * discovery must not call this reader until the corresponding grant is valid.
 */
export function createOpportunityContextReader(ctx, options = {}) {
  const limits = limitsFrom(options), lifetime = options.signal;
  const registry = () => { try { return ctx.get('workspaceRegistry', false); } catch { return undefined; } };

  async function workspace(workspaceId, signal, expected) {
    const signals = [signal, lifetime]; aborted(signals);
    const service = registry();
    let entity;
    try { entity = service?.get?.(workspaceId); } catch { reject('CONTEXT_UNAVAILABLE'); }
    if (!entity || entity.id !== workspaceId) reject('CONTEXT_UNAVAILABLE');
    const location = await workspaceDirectory(service, entity);
    aborted(signals);
    if (expected !== undefined && expected !== location.directoryKey) reject('CONTEXT_UNAVAILABLE');
    return { workspaceId, title: typeof entity.title === 'string' ? entity.title.slice(0, 300) : '当前工作区', ...location, signals };
  }

  async function confirmWorkspace(context) {
    await workspace(context.workspaceId, context.signals[0], context.directoryKey);
  }

  async function walk(context, relative, { directory = false } = {}) {
    aborted(context.signals);
    const segments = relative ? relative.split('/') : [], parents = [];
    let current = context.root;
    for (let index = 0; index < segments.length; index += 1) {
      current = path.join(current, segments[index]);
      if (!inside(context.root, current)) reject('CONTEXT_FILE_BLOCKED');
      let stat; try { stat = await fs.lstat(current); } catch { reject('CONTEXT_FILE_BLOCKED'); }
      aborted(context.signals);
      const needsDirectory = directory || index < segments.length - 1;
      if (stat.isSymbolicLink() || needsDirectory && !stat.isDirectory() || !needsDirectory && !stat.isFile()) reject('CONTEXT_FILE_BLOCKED');
      if (needsDirectory) parents.push({ file: current, stat });
      else return { file: current, stat, parents };
    }
    return { file: current, stat: parents.at(-1)?.stat, parents };
  }

  async function confirmParents(context, parents) {
    await confirmWorkspace(context);
    for (const parent of parents) {
      let now; try { now = await fs.lstat(parent.file); } catch { reject('CONTEXT_FILE_BLOCKED'); }
      if (now.isSymbolicLink() || !now.isDirectory() || !sameFile(parent.stat, now)) reject('CONTEXT_FILE_BLOCKED');
      aborted(context.signals);
    }
  }

  const readWorkspaceContext = async (input = {}) => {
    const { workspaceId, paths, signal, directoryKey } = safeArguments(input, ['workspaceId', 'paths', 'signal', 'directoryKey']);
    if (!Array.isArray(paths) || paths.length < 1 || paths.length > limits.maxFiles) reject('CONTEXT_LIMIT');
    const selected = paths.map(value => safeRelative(value));
    if (new Set(selected).size !== selected.length) reject('CONTEXT_FILE_BLOCKED');
    const context = await workspace(workspaceId, signal, directoryKey), items = [];
    let totalBytes = 0;
    for (const relative of selected) {
      const target = await walk(context, relative);
      if (target.stat.nlink !== 1) reject('CONTEXT_FILE_BLOCKED');
      if (target.stat.size > limits.maxFileBytes || totalBytes + target.stat.size > limits.maxTotalBytes) reject('CONTEXT_LIMIT');
      let handle;
      try {
        handle = await fs.open(target.file, constants.O_RDONLY | constants.O_NOFOLLOW);
        const opened = await handle.stat();
        if (!opened.isFile() || opened.nlink !== 1 || !sameFile(target.stat, opened)) reject('CONTEXT_FILE_BLOCKED');
        await confirmParents(context, target.parents);
        aborted(context.signals);
        const data = Buffer.alloc(limits.maxFileBytes + 1);
        let length = 0;
        while (length < data.length) {
          const result = await handle.read(data, length, data.length - length, length);
          aborted(context.signals);
          if (!result.bytesRead) break;
          length += result.bytesRead;
        }
        if (length > limits.maxFileBytes || totalBytes + length > limits.maxTotalBytes) reject('CONTEXT_LIMIT');
        const after = await handle.stat(), current = await fs.lstat(target.file);
        if (!sameFile(opened, current) || current.isSymbolicLink() || after.size !== opened.size || after.mtimeMs !== opened.mtimeMs || after.ctimeMs !== opened.ctimeMs || length !== opened.size) reject('CONTEXT_FILE_BLOCKED');
        await confirmParents(context, target.parents);
        const bytes = data.subarray(0, length);
        let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { reject('CONTEXT_FILE_BLOCKED'); }
        if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text) || SECRET_CONTENT.test(text) || UNQUOTED_SECRET.test(text)) reject('CONTEXT_FILE_BLOCKED');
        totalBytes += length;
        items.push({ id: `workspace:${workspaceId}:${encodeURIComponent(relative)}`, title: relative, text, source: { workspaceId, path: relative, sha256: createHash('sha256').update(bytes).digest('hex') } });
      } catch (error) {
        if (error instanceof FinderError) throw error;
        reject('CONTEXT_FILE_BLOCKED');
      } finally { if (handle) await handle.close().catch(() => {}); }
    }
    await confirmWorkspace(context);
    return { workspaceId, workspaceTitle: context.title, items, totalBytes, limits };
  };

  readWorkspaceContext.metadata = async (input = {}) => {
    const { workspaceId, path: directoryPath = '', signal } = safeArguments(input, ['workspaceId', 'path', 'signal']);
    const relative = safeRelative(directoryPath, { directory: true }), context = await workspace(workspaceId, signal);
    const directory = await walk(context, relative, { directory: true });
    const files = []; let truncated = false, directoryHandle, scanned = 0;
    try {
      directoryHandle = await fs.opendir(directory.file);
      for await (const entry of directoryHandle) {
        aborted(context.signals);
        if (scanned++ >= limits.maxEntries * 10) { truncated = true; break; }
        if (!entry.isFile() || entry.isSymbolicLink()) continue;
        const candidate = relative ? relative + '/' + entry.name : entry.name;
        try { safeRelative(candidate); } catch { continue; }
        const stat = await fs.lstat(path.join(directory.file, entry.name));
        if (stat.isSymbolicLink() || !stat.isFile() || stat.nlink !== 1 || stat.size > limits.maxFileBytes) continue;
        if (files.length >= limits.maxEntries) { truncated = true; break; }
        files.push({ path: candidate, name: entry.name, size: stat.size });
      }
    } catch (error) {
      if (error instanceof FinderError) throw error;
      reject('CONTEXT_UNAVAILABLE');
    } finally { if (directoryHandle) await directoryHandle.close().catch(() => {}); }
    await confirmParents(context, directory.parents);
    files.sort((left, right) => left.path.localeCompare(right.path));
    return { workspaceId, title: context.title, directoryKey: context.directoryKey, files, truncated };
  };

  // Compare a saved selection even when the workspace id and title are unchanged.
  readWorkspaceContext.binding = async ({workspaceId, signal, directoryKey, environment}) => {
    const context = await workspace(workspaceId, signal, directoryKey);
    if (environment !== undefined && JSON.stringify(context.environment ?? null) !== JSON.stringify(environment)) reject('CONTEXT_UNAVAILABLE');
    await confirmWorkspace(context);
    return context.directoryKey;
  };

  readWorkspaceContext.validateWorkspace = async (input = {}) => {
    const { workspaceId, signal } = safeArguments(input, ['workspaceId', 'signal']);
    const context = await workspace(workspaceId, signal);
    await confirmWorkspace(context);
    return { workspaceId, title: context.title };
  };
  readWorkspaceContext.limits = limits;
  return readWorkspaceContext;
}

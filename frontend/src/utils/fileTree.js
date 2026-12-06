export function normalizeRelPath(filePath) {
  return String(filePath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/');
}

export function toLeadingSlashPath(filePath) {
  const clean = normalizeRelPath(filePath);
  return clean ? `/${clean}` : '/';
}

/**
 * Converts a flat array of file paths into a sorted hierarchical tree.
 * Folders appear before files, both sorted alphabetically (case-insensitive).
 */
export function buildFileTree(flatPaths = []) {
  const root = {
    name: '',
    path: '',
    type: 'folder',
    children: [],
  };

  const folderMap = new Map([['', root]]);

  const ensureFolder = (folderPath) => {
    if (folderMap.has(folderPath)) {
      return folderMap.get(folderPath);
    }
    const parts = folderPath.split('/');
    const name = parts[parts.length - 1];
    const parentPath = parts.slice(0, -1).join('/');
    const parent = ensureFolder(parentPath);

    const node = {
      name,
      path: folderPath,
      type: 'folder',
      children: [],
    };
    parent.children.push(node);
    folderMap.set(folderPath, node);
    return node;
  };

  const seenFiles = new Set();

  for (const rawPath of flatPaths) {
    const clean = normalizeRelPath(rawPath);
    if (!clean || seenFiles.has(clean)) continue;
    seenFiles.add(clean);

    const parts = clean.split('/');
    const fileName = parts[parts.length - 1];
    const parentPath = parts.slice(0, -1).join('/');
    const parent = ensureFolder(parentPath);

    parent.children.push({
      name: fileName,
      path: clean,
      type: 'file',
    });
  }

  const sortNodes = (nodes) => {
    nodes.sort((a, b) => {
      if (a.type !== b.type) {
        return a.type === 'folder' ? -1 : 1;
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
    for (const node of nodes) {
      if (node.type === 'folder' && node.children) {
        sortNodes(node.children);
      }
    }
  };

  sortNodes(root.children);
  return root.children;
}

const LANGUAGE_MAP = {
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  json: 'json',
  html: 'html',
  htm: 'html',
  css: 'css',
  scss: 'scss',
  less: 'less',
  md: 'markdown',
  mdx: 'markdown',
  py: 'python',
  yml: 'yaml',
  yaml: 'yaml',
  xml: 'xml',
  svg: 'xml',
  sh: 'shell',
  bash: 'shell',
  sql: 'sql',
  dockerfile: 'dockerfile',
  env: 'ini',
  txt: 'plaintext',
};

export function getLanguageFromPath(filePath) {
  const clean = normalizeRelPath(filePath);
  const fileName = clean.split('/').pop()?.toLowerCase() || '';

  if (fileName === 'dockerfile') return 'dockerfile';
  if (fileName.startsWith('.env')) return 'ini';
  if (fileName === '.gitignore' || fileName === '.dockerignore') return 'plaintext';

  const ext = fileName.includes('.') ? fileName.split('.').pop() : '';
  return LANGUAGE_MAP[ext] || 'plaintext';
}

export function getFileBadgeMeta(filePath) {
  const clean = normalizeRelPath(filePath);
  const fileName = clean.split('/').pop()?.toLowerCase() || '';
  const ext = fileName.includes('.') ? fileName.split('.').pop() : '';

  if (fileName === 'package.json') return { label: '{}', color: 'text-emerald-400' };
  if (fileName === 'dockerfile') return { label: 'DK', color: 'text-sky-400' };
  if (ext === 'jsx' || ext === 'tsx') return { label: 'RX', color: 'text-cyan-400' };
  if (ext === 'js' || ext === 'mjs' || ext === 'cjs') return { label: 'JS', color: 'text-yellow-400' };
  if (ext === 'ts') return { label: 'TS', color: 'text-blue-400' };
  if (ext === 'css' || ext === 'scss') return { label: '#', color: 'text-sky-300' };
  if (ext === 'html') return { label: '<>', color: 'text-orange-400' };
  if (ext === 'json') return { label: '{}', color: 'text-amber-300' };
  if (ext === 'md') return { label: 'MD', color: 'text-slate-300' };
  if (ext === 'svg' || ext === 'png' || ext === 'jpg' || ext === 'jpeg') {
    return { label: 'IM', color: 'text-purple-400' };
  }
  return { label: '··', color: 'text-zinc-400' };
}

export function isBinaryAsset(filePath) {
  const ext = normalizeRelPath(filePath).split('.').pop()?.toLowerCase() || '';
  return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'woff', 'woff2', 'ttf', 'eot', 'zip'].includes(ext);
}

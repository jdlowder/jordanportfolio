import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { extname, join, relative, sep } from 'node:path';

const mimeTypes = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

export async function listStaticFiles(directory) {
  const files = new Map();
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    const file = join(entry.parentPath, entry.name);
    const segments = relative(directory, file).split(sep);
    // Match the candidate upload boundary. Hidden paths and links are unsuitable.
    if (
      segments.some((segment) => segment.startsWith('.')) ||
      (!entry.isDirectory() && !entry.isFile())
    ) {
      throw new Error(`Unsupported release artifact entry: ${segments.join('/')}`);
    }
    if (entry.isFile()) files.set(segments.join('/'), file);
  }
  return files;
}

export async function readPagesArtifact(directory) {
  const files = new Map();
  for (const [key, path] of await listStaticFiles(directory)) files.set(key, await readFile(path));
  if (!files.has('404.html')) throw new Error('The Pages artifact is missing 404.html.');
  return files;
}

// Read the currently selected immutable artifact for each simulated deployment request.
export async function startPagesStaticServer(base, getFiles, { handleRequest } = {}) {
  const server = createServer((request, response) => {
    const { pathname, search } = new URL(request.url, 'http://127.0.0.1');
    const files = getFiles(request);
    if (handleRequest?.(request, response)) return;
    if (pathname === base.slice(0, -1)) {
      response.writeHead(301, { Location: `${base}${search}` }).end();
      return;
    }
    const relativePath = pathname.startsWith(base) ? pathname.slice(base.length) : null;
    const entry =
      relativePath === '' || relativePath?.endsWith('/')
        ? `${relativePath}index.html`
        : relativePath;
    const file = files.get(entry);
    if (file) {
      response.writeHead(200, {
        'Content-Type': mimeTypes[extname(entry)] ?? 'application/octet-stream',
      });
      response.end(file);
    } else if (relativePath !== null && files.has(`${relativePath}/index.html`)) {
      response.writeHead(301, { Location: `${pathname}/${search}` }).end();
    } else if (relativePath !== null && request.headers.accept?.includes('text/html')) {
      response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(files.get('404.html'));
    } else {
      response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

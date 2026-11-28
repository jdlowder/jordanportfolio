import { once } from 'node:events';
import {
  createServer,
  type IncomingMessage,
  type RequestListener,
  type Server,
  type ServerResponse,
} from 'node:http';

const checklistPath = '/checklist';
const checklist = `<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <title>Synthetic checklist</title>
  <main>
    <h1>Checklist</h1>
    <label><input type="checkbox" autocomplete="off"> Mark reviewed</label>
  </main>
</html>`;

function sendDocument(response: ServerResponse, html: string, policy: string) {
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': policy,
  });
  response.end(html);
}

function serveChecklist(request: IncomingMessage, response: ServerResponse) {
  if (request.method === 'GET' && request.url === checklistPath) {
    sendDocument(response, checklist, "default-src 'none'; base-uri 'none'; form-action 'none'");
  } else {
    response.writeHead(404).end();
  }
}

function close(server: Server) {
  return new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
    server.closeAllConnections();
  });
}

async function listen(handler: RequestListener) {
  const server = createServer(handler);
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  const address = server.address();
  if (!address || typeof address === 'string') {
    await close(server);
    throw new Error('No HTTP fixture address.');
  }
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

export async function withFrameOrigins(
  run: (origins: { parent: string; child: string; path: string }) => Promise<void>,
) {
  const child = await listen(serveChecklist);
  try {
    const parent = await listen((request, response) => {
      if (request.method !== 'GET' || request.url !== '/') {
        serveChecklist(request, response);
        return;
      }
      sendDocument(
        response,
        `<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <title>HTTP frame origin fixture</title>
  <main>
    <h1>HTTP frame origins</h1>
    <iframe title="Same-origin checklist" src="${checklistPath}"></iframe>
    <iframe title="Other-origin checklist" src="${child.origin}${checklistPath}"></iframe>
  </main>
</html>`,
        `default-src 'none'; frame-src 'self' ${child.origin}; base-uri 'none'; form-action 'none'`,
      );
    });
    try {
      await run({ parent: parent.origin, child: child.origin, path: checklistPath });
    } finally {
      await close(parent.server);
    }
  } finally {
    await close(child.server);
  }
}

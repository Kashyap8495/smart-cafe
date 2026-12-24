/**
 * Persistent Socket.IO service. The app POSTs events here after database commits; browsers connect with a
 * short-lived token that lists exactly which rooms they may join. Payloads carry identifiers only.
 */
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { config } from 'dotenv';
import { jwtVerify } from 'jose';
import { Server } from 'socket.io';

config({ quiet: true });

const { SOCKET_INTERNAL_SECRET = '', SESSION_SECRET = '', NEXT_PUBLIC_APP_URL = 'http://localhost:3000' } = process.env;
const port = Number(process.env.SOCKET_PORT ?? process.env.PORT_REALTIME ?? 4000);
if (SOCKET_INTERNAL_SECRET.length < 16 || SESSION_SECRET.length < 32) {
  throw new Error('SOCKET_INTERNAL_SECRET and SESSION_SECRET must be configured');
}

const authorised = (given: string) =>
  given.length === SOCKET_INTERNAL_SECRET.length && timingSafeEqual(Buffer.from(given), Buffer.from(SOCKET_INTERNAL_SECRET));

const http = createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/health') return void res.writeHead(200).end('ok');
  if (req.method !== 'POST' || req.url !== '/publish') return void res.writeHead(404).end();
  if (!authorised(String(req.headers['x-internal-secret'] ?? ''))) return void res.writeHead(401).end();
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 64_000) req.destroy();
  });
  req.on('end', () => {
    try {
      const { rooms, event, data } = JSON.parse(body) as { rooms: string[]; event: string; data: object };
      if (rooms.length) io.to(rooms).emit('event', { id: randomUUID(), event, data });
      res.writeHead(204).end();
    } catch {
      res.writeHead(400).end();
    }
  });
});

const io = new Server(http, { cors: { origin: NEXT_PUBLIC_APP_URL.replace(/\/$/, '') }, maxHttpBufferSize: 4_000 });

io.use(async (socket, next) => {
  try {
    const { payload } = await jwtVerify(String(socket.handshake.auth.token ?? ''), new TextEncoder().encode(SESSION_SECRET), {
      audience: 'realtime',
      algorithms: ['HS256'],
    });
    socket.data.rooms = payload.rooms as string[];
    next();
  } catch {
    next(new Error('unauthorized'));
  }
});

// Clients cannot ask to join rooms; membership comes only from the signed token.
io.on('connection', (socket) => void socket.join([...(socket.data.rooms as string[]), 'public']));

http.listen(port, () => console.log(`Realtime service listening on :${port}`));

import { startServers } from '../helpers/server';

export default async function globalSetup() {
  // The browser bundle connects to the realtime URL baked in at build time (port 4000 by default).
  const socketPort = Number(new URL(process.env.NEXT_PUBLIC_SOCKET_URL ?? 'http://localhost:4000').port);
  const server = await startServers(3101, socketPort);
  return () => server.stop();
}

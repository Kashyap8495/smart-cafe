import { SignJWT } from 'jose';
import { env } from '@/config/env';

/** The realtime server only joins the rooms listed in a token the API has signed. */
export const socketToken = (rooms: string[]) =>
  new SignJWT({ rooms })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience('realtime')
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(new TextEncoder().encode(env().SESSION_SECRET));

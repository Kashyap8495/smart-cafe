import type { NextRequest } from 'next/server';
import { dispatch } from '@/server/router';
import { routes } from '@/server/routes';

export const dynamic = 'force-dynamic';

const handler = async (req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) => dispatch(routes, req, (await ctx.params).path);

export { handler as GET, handler as POST, handler as PUT, handler as PATCH, handler as DELETE };

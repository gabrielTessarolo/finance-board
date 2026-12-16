import { withSession } from '@/lib/api/route';
import * as h from '@/lib/api/handlers/cards';

export const GET = withSession(h.get);
export const PATCH = withSession(h.update);

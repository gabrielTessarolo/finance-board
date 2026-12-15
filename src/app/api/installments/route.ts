import { withSession } from '@/lib/api/route';
import * as h from '@/lib/api/handlers/installments';

export const GET = withSession(h.list);
export const POST = withSession(h.create);

import { withSession } from '@/lib/api/route';
import * as h from '@/lib/api/handlers/installments';

export const GET = withSession(h.getItem);
export const PATCH = withSession(h.updateItem);
export const DELETE = withSession(h.removeItem);

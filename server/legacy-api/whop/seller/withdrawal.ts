import type { IncomingMessage, ServerResponse } from 'node:http';
import handler from '../../../server/whop-routes/seller/withdrawal.js';
export default function route(req: IncomingMessage, res: ServerResponse) { return handler(req, res); }

// Explicit Vercel entrypoint for Whop's payment webhook.
// Keep the raw request body intact so the Whop signature can be verified.
export const config = { api: { bodyParser: false } };

export { default } from '../../server/whop-routes/webhook.js';

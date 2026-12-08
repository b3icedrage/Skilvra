export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // This legacy endpoint creates an unlinked checkout from client-supplied
  // provider and price fields. The supported flow is booking request ->
  // seller delivery -> buyer approval -> authenticated Whop checkout.
  return res.status(410).json({
    error: 'This checkout route is retired. Create a booking and approve payment after delivery.',
  });
}

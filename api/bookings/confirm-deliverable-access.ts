import { adminDb, verifyFirebaseRequest } from '../../server/firebase-admin.js';
import { supabaseAdmin } from '../../server/supabase.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await verifyFirebaseRequest(req);
    const bookingId = String(req.body?.bookingId ?? '');
    const fileId = String(req.body?.fileId ?? '');
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(bookingId) || !/^file_[A-Za-z0-9_-]+$/.test(fileId)) return res.status(400).json({ error: 'Invalid booking or file ID.' });
    const bookingSnap = await adminDb().collection('bookings').doc(bookingId).get();
    if (!bookingSnap.exists) return res.status(404).json({ error: 'Booking not found.' });
    const booking = bookingSnap.data()!;
    if (booking.clientId !== user.uid || booking.paymentStatus !== 'paid') return res.status(403).json({ error: 'Only the paid booking recipient can confirm access.' });
    const { data, error } = await supabaseAdmin().rpc('record_oryveka_deliverable_access', { p_booking_id: bookingId, p_file_id: fileId });
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'Delivery file not found.' });
    return res.status(200).json({ accessed: true });
  } catch (error) {
    console.error('Deliverable access confirmation failed:', error);
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Could not record successful access.' });
  }
}

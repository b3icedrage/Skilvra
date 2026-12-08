import { adminDb, verifyFirebaseRequest } from '../../server/firebase-admin.js';
import { DELIVERABLES_BUCKET, supabaseAdmin } from '../../server/supabase.js';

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
    if (booking.clientId !== user.uid || booking.paymentStatus !== 'paid') return res.status(403).json({ error: 'Only the paid booking recipient can download this file.' });
    const { data: file, error } = await supabaseAdmin().from('oryveka_deliverables')
      .select('storage_path,file_name,expires_at,first_accessed_at,deleted_at')
      .eq('booking_id', bookingId).eq('file_id', fileId).maybeSingle();
    if (error) throw error;
    if (!file || file.deleted_at) return res.status(404).json({ error: 'File not found.' });
    if (!file.first_accessed_at && new Date(file.expires_at).getTime() <= Date.now()) return res.status(410).json({ error: 'This file expired because it was never accessed within 20 days.' });
    const { data: signed, error: signedError } = await supabaseAdmin().storage.from(DELIVERABLES_BUCKET)
      .createSignedUrl(file.storage_path, 90, { download: file.file_name });
    if (signedError) throw signedError;
    return res.status(200).json({ url: signed.signedUrl });
  } catch (error) {
    console.error('Deliverable download authorization failed:', error);
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Could not prepare download.' });
  }
}

import { adminDb, adminDefaultDb, verifyFirebaseRequest } from '../../server/firebase-admin.js';
import { DELIVERABLES_BUCKET, ensureDeliverablesBucket, supabaseAdmin } from '../../server/supabase.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const user = await verifyFirebaseRequest(req);
    const { bookingId, fileId, fileName, size } = req.body ?? {};
    if (typeof bookingId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(bookingId)) {
      return res.status(400).json({ error: 'Booking ID is missing or invalid.' });
    }
    if (typeof fileId !== 'string' || !/^file_[A-Za-z0-9_-]+$/.test(fileId)) {
      return res.status(400).json({ error: 'Upload file ID is invalid. Please select the file again.' });
    }
    if (typeof fileName !== 'string' || !fileName.trim()) {
      return res.status(400).json({ error: 'The selected file has no valid filename.' });
    }
    if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) {
      return res.status(400).json({ error: 'The selected file size could not be read. Please select it again.' });
    }
    if (size > 50 * 1024 * 1024) {
      return res.status(400).json({ error: 'This file is larger than the 50 MB upload limit.' });
    }
    const bookingSnap = await adminDb().collection('bookings').doc(bookingId).get();
    if (!bookingSnap.exists) return res.status(404).json({ error: 'Booking not found.' });
    const booking = bookingSnap.data()!;
    if (booking.providerOwnerId !== user.uid || booking.status !== 'confirmed') {
      return res.status(403).json({ error: 'Only the assigned seller can upload work to a confirmed booking.' });
    }
    await ensureDeliverablesBucket();
    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'delivery';
    const storagePath = 'bookings/' + bookingId + '/' + fileId + '/' + safeName;
    const { data, error } = await supabaseAdmin().storage.from(DELIVERABLES_BUCKET).createSignedUploadUrl(storagePath);
    if (error) throw error;
    const expiresAt = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
    await adminDefaultDb().collection('storageBookings').doc(bookingId).set({
      clientId: String(booking.clientId), providerOwnerId: String(booking.providerOwnerId),
      status: 'confirmed', paymentStatus: 'pending', updatedAt: new Date(),
    }, { merge: true });
    return res.status(200).json({ path: storagePath, token: data.token, expiresAt: expiresAt.toISOString() });
  } catch (error) {
    console.error('Supabase upload authorization failed:', error);
    return res.status(503).json({ error: error instanceof Error ? error.message : 'Could not authorize file upload.' });
  }
}

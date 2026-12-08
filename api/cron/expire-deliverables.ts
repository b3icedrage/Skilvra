import { adminDb, adminDefaultDb } from '../../server/firebase-admin.js';
import { DELIVERABLES_BUCKET, supabaseAdmin } from '../../server/supabase.js';

export default async function handler(req: any, res: any) {
  const expected = process.env.CRON_SECRET?.trim();
  const auth = String(req.headers?.authorization ?? '');
  if (!expected || auth !== `Bearer ${expected}`) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const client = supabaseAdmin();
    const { data: expired, error } = await client.from('oryveka_deliverables')
      .select('booking_id,file_id,storage_path')
      .is('first_accessed_at', null).is('deleted_at', null)
      .lte('expires_at', new Date().toISOString()).limit(100);
    if (error) throw error;
    let removed = 0;
    for (const file of expired ?? []) {
      const { error: storageError } = await client.storage.from(DELIVERABLES_BUCKET).remove([file.storage_path]);
      if (storageError) throw storageError;
      const { error: markError } = await client.from('oryveka_deliverables')
        .update({ deleted_at: new Date().toISOString() })
        .eq('booking_id', file.booking_id).eq('file_id', file.file_id);
      if (markError) throw markError;
      const bookingRef = adminDb().collection('bookings').doc(file.booking_id);
      await bookingRef.collection('deliverables').doc(file.file_id).delete().catch(() => undefined);
      await adminDefaultDb().collection('storageBookings').doc(file.booking_id)
        .collection('deliverables').doc(file.file_id).delete().catch(() => undefined);
      removed += 1;
    }
    return res.status(200).json({ removed, rule: 'Delete only files never successfully accessed within 20 days.' });
  } catch (error) {
    console.error('Deliverable expiry cleanup failed:', error);
    return res.status(500).json({ error: 'Cleanup failed.' });
  }
}

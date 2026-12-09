import { adminDb, adminDefaultDb } from '../firebase-admin.js';
import { DELIVERABLES_BUCKET, supabaseAdmin } from '../supabase.js';

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;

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
    const files = expired ?? [];
    if (!files.length) {
      return res.status(200).json({ removed: 0, rule: 'Delete only files never successfully accessed within 20 days.' });
    }

    // Validate identifiers before constructing a single PostgREST OR expression.
    for (const file of files) {
      if (!SAFE_ID.test(String(file.booking_id)) || !SAFE_ID.test(String(file.file_id)) ||
          typeof file.storage_path !== 'string' || !file.storage_path.trim()) {
        throw new Error('Expired deliverable contains an invalid identifier or storage path; cleanup stopped safely.');
      }
    }

    // Batch the object-store deletion and Supabase row update instead of issuing
    // two network requests for every expired file.
    const storagePaths = [...new Set(files.map((file) => file.storage_path).filter((path): path is string => typeof path === 'string' && path.length > 0))];
    if (storagePaths.length) {
      const { error: storageError } = await client.storage.from(DELIVERABLES_BUCKET).remove(storagePaths);
      if (storageError) throw storageError;
    }

    const pairFilters = files.map((file) =>
      `and(booking_id.eq.${file.booking_id},file_id.eq.${file.file_id})`
    ).join(',');
    const deletedAt = new Date().toISOString();
    const { data: marked, error: markError } = await client.from('oryveka_deliverables')
      .update({ deleted_at: deletedAt })
      .is('first_accessed_at', null)
      .is('deleted_at', null)
      .or(pairFilters)
      .select('booking_id,file_id');
    if (markError) throw markError;

    // Firestore supports up to 500 writes per batch. This cron selects at most
    // 100 rows, so each database can delete its metadata in one commit.
    const primaryDb = adminDb();
    const legacyDb = adminDefaultDb();
    const primaryBatch = primaryDb.batch();
    const legacyBatch = legacyDb.batch();
    for (const file of marked ?? []) {
      primaryBatch.delete(primaryDb.collection('bookings').doc(file.booking_id).collection('deliverables').doc(file.file_id));
      legacyBatch.delete(legacyDb.collection('storageBookings').doc(file.booking_id).collection('deliverables').doc(file.file_id));
    }
    await Promise.all([primaryBatch.commit(), legacyBatch.commit()]);

    return res.status(200).json({ removed: marked?.length ?? 0, rule: 'Delete only files never successfully accessed within 20 days.' });
  } catch (error) {
    console.error('Deliverable expiry cleanup failed:', error);
    return res.status(500).json({ error: 'Cleanup failed.' });
  }
}

import { adminDb } from '../server/firebase-admin.js';

function xmlEscape(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character] as string);
}

function slugify(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'service';
}

export default async function handler(_req: any, res: any) {
  try {
    const providers = await adminDb().collection('providers')
      .where('isActive', '==', true).get();
    const urls = [
      '<url><loc>https://getrich1.vercel.app/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>',
      ...providers.docs.map((document) => {
        const data = document.data();
        const slug = `${slugify(String(data.headline ?? 'service'))}--${document.id}`;
        const updatedAt = data.updatedAt?.toDate?.();
        const lastmod = updatedAt instanceof Date && !Number.isNaN(updatedAt.getTime())
          ? `<lastmod>${updatedAt.toISOString()}</lastmod>` : '';
        return `<url><loc>${xmlEscape(`https://getrich1.vercel.app/services/${slug}`)}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.8</priority></url>`;
      }),
    ];
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1800');
    return res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`);
  } catch (error) {
    console.error('Sitemap generation failed:', error);
    return res.status(503).send('Sitemap temporarily unavailable');
  }
}

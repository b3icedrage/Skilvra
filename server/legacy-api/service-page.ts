import { adminDb } from '../server/firebase-admin.js';

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] as string);
}

function slugify(value: string): string {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'service';
}

export default async function handler(req: any, res: any) {
  const routeSlug = typeof req.query?.slug === 'string' ? req.query.slug : '';
  const separator = routeSlug.lastIndexOf('--');
  const providerId = separator >= 0 ? routeSlug.slice(separator + 2) : '';
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(providerId)) {
    res.setHeader('X-Robots-Tag', 'noindex');
    return res.status(404).send('Service not found');
  }

  try {
    const snapshot = await adminDb().collection('providers').doc(providerId).get();
    if (!snapshot.exists || snapshot.data()?.isActive !== true) {
      res.setHeader('X-Robots-Tag', 'noindex');
      return res.status(404).send('Service not found');
    }

    const provider = snapshot.data()!;
    const name = String(provider.fullName ?? 'Oryveka professional');
    const headline = String(provider.headline ?? 'Professional services');
    const bio = String(provider.bio ?? 'Discover this professional on Oryveka.');
    const category = String(provider.category ?? 'Professional services');
    const location = String(provider.location ?? 'Location available on request');
    const mode = String(provider.serviceMode ?? 'online');
    const rate = Number(provider.hourlyRate);
    const skills: string[] = Array.isArray(provider.skills) ? provider.skills.map((skill: unknown) => String(skill)).slice(0, 12) : [];
    const avatarUrl = typeof provider.avatarUrl === 'string' && /^https:\/\//i.test(provider.avatarUrl)
      ? provider.avatarUrl : '';
    const title = `${headline} | ${name} | Oryveka`;
    const description = `${headline}. ${category} services by ${name} in ${location}. Discover and book on Oryveka.`.slice(0, 160);
    const canonical = `https://getrich1.vercel.app/services/${slugify(headline)}--${providerId}`;
    const bookingUrl = `https://getrich1.vercel.app/?provider=${encodeURIComponent(providerId)}`;
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: headline,
      description: bio,
      serviceType: category,
      provider: { '@type': 'Person', name },
      areaServed: location,
      url: canonical,
      ...(Number.isFinite(rate) && rate > 0 ? {
        offers: { '@type': 'Offer', price: rate, priceCurrency: 'USD', description: 'Hourly starting rate' },
      } : {}),
    };

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).send(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${escapeHtml(canonical)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Oryveka">
<meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(canonical)}">
<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
${avatarUrl ? `<meta property="og:image" content="${escapeHtml(avatarUrl)}">` : ''}
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>
<style>
:root{color-scheme:light;font-family:Inter,system-ui,-apple-system,sans-serif;color:#18181b;background:#fafafa}
*{box-sizing:border-box}body{margin:0}.wrap{max-width:760px;margin:0 auto;padding:48px 22px}
nav{font-size:14px;margin-bottom:40px}a{color:#1d4ed8;text-decoration:none}a:hover{text-decoration:underline}
article{background:white;border:1px solid #e4e4e7;border-radius:22px;padding:30px}
h1{font-size:clamp(28px,5vw,42px);line-height:1.12;letter-spacing:-.04em;margin:10px 0 14px}
.muted{color:#71717a;line-height:1.7}.eyebrow{font-size:12px;text-transform:uppercase;letter-spacing:.12em;color:#1d4ed8;font-weight:700}
.profile{display:flex;align-items:center;gap:14px;margin-bottom:24px}.avatar{width:64px;height:64px;border-radius:16px;object-fit:cover;background:#f4f4f5}
.pill{display:inline-block;background:#f4f4f5;border-radius:99px;padding:7px 11px;font-size:12px;margin:4px 4px 0 0}
.rate{font-size:22px;font-weight:700;margin:24px 0}.cta{display:inline-block;background:#18181b;color:white;border-radius:12px;padding:13px 18px;font-weight:650;margin-top:12px}
footer{font-size:12px;color:#71717a;margin-top:28px}
</style></head>
<body><main class="wrap">
<nav><a href="/">Oryveka</a> / Service profile</nav>
<article>
<div class="profile">${avatarUrl ? `<img class="avatar" src="${escapeHtml(avatarUrl)}" alt="">` : ''}
<div><div class="eyebrow">${escapeHtml(category)}</div><strong>${escapeHtml(name)}</strong><div class="muted">${escapeHtml(location)}</div></div></div>
<h1>${escapeHtml(headline)}</h1>
<p class="muted">${escapeHtml(bio)}</p>
<p><span class="pill">${escapeHtml(mode === 'physical' ? 'In-person service' : mode === 'both' ? 'Online & in-person' : 'Online / remote')}</span>
<span class="pill">${escapeHtml(location)}</span></p>
${skills.length ? `<h2>Skills</h2><div>${skills.map((skill) => `<span class="pill">${escapeHtml(skill)}</span>`).join('')}</div>` : ''}
${Number.isFinite(rate) && rate > 0 ? `<p class="rate">From $${rate.toLocaleString('en-US')} / hour</p>` : ''}
<a class="cta" href="${escapeHtml(bookingUrl)}">View profile &amp; request a booking</a>
</article>
<footer>Oryveka connects customers with online and local professionals. Confirm scope, price and availability before booking.</footer>
</main></body></html>`);
  } catch (error) {
    console.error('Public service page rendering failed:', error);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).send('Service page temporarily unavailable');
  }
}

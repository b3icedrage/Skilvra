import { WhopClient, WhopEnvironment } from '@whop/sdk';
import { FirebaseRequestAuthError, verifySellerRequest } from '../../../server/firebase-admin.js';
import { isWhopPayoutSandbox } from '../../../server/whop-payouts.js';

type Diagnostic = {
  id: string;
  route: string;
  stage: string;
  file: string;
  line: number | null;
  function: string;
  httpStatus: number;
  passed: string[];
  failed: string;
  nextAction: string;
};

function safeErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message.slice(0, 240);
  if (typeof error === 'string') return error.slice(0, 240);
  return 'Unknown server error';
}

function sourceLocation(error: unknown): { file: string; line: number | null; function: string } {
  const stack = error instanceof Error ? String(error.stack ?? '') : '';
  const frames = stack.split('\n').slice(1);
  const frame = frames.find((line) => /server\/whop-routes\/seller\/onboard|server\/firebase-admin|node_modules\/@whop/.test(line)) ?? frames[0] ?? '';
  const match = frame.match(/(?:at\s+)?(?:(.*?)\s+\()?((?:file:\/\/)?[^()]+?):(\d+):(\d+)\)?$/);
  if (!match) return { file: 'server/whop-routes/seller/onboard.ts', line: null, function: 'handler' };
  const rawFile = match[2].replace(/^.*?\/((?:server|node_modules)\/)/, '$1').replace(/^file:\/\//, '');
  return { file: rawFile.slice(-160), line: Number(match[3]) || null, function: (match[1] || 'handler').slice(0, 80) };
}

function whopErrorMessage(error: unknown): string {
  if (!error || typeof error !== 'object') return safeErrorMessage(error);
  const value = error as {
    body?: { error?: { message?: unknown; code?: unknown } | string; message?: unknown };
    response?: { status?: number; data?: { error?: { message?: unknown; code?: unknown } | string } };
    error?: { message?: unknown; code?: unknown } | string;
    message?: unknown;
    status?: number;
    statusCode?: number;
    code?: unknown;
  };
  const nested = value.body?.error ?? value.response?.data?.error;
  const nestedMessage = typeof nested === 'string' ? nested : nested?.message;
  const candidates = [nestedMessage, value.error && typeof value.error === 'object' ? value.error.message : value.error, value.body?.message, value.message];
  const status = value.status ?? value.statusCode ?? value.response?.status;
  const code = typeof nested === 'object' && nested ? nested.code : value.code;
  if (status === 403) return 'Whop denied account creation (403). Check the Account API key permissions for seller subaccount creation.';
  if (status === 401) return 'Whop rejected the configured API key (401). Check that the key belongs to the configured Whop environment.';
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim() && !/request failed/i.test(candidate)) {
      return `Whop: ${candidate.trim().slice(0, 180)}${status ? ` (HTTP ${status})` : ''}`;
    }
  }
  return `Whop account creation failed${status ? ` (HTTP ${status})` : ''}${code ? ` · ${String(code).slice(0, 50)}` : ''}.`;
}

function whopClient() {
  const token = process.env.WHOP_PAYOUTS_API_KEY?.trim();
  if (!token) throw new Error('WHOP_PAYOUTS_API_KEY is not configured.');
  return new WhopClient({
    token,
    environment: isWhopPayoutSandbox() ? WhopEnvironment.Sandbox : WhopEnvironment.Production,
  });
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  let stage = 'Firebase seller authentication';
  const passed: string[] = [];
  try {
    const { user, providerRef, providerData } = await verifySellerRequest(req);
    passed.push('Firebase bearer token verified; seller role and professional profile found.');
    stage = 'Seller email validation';
    if (!user.email) return res.status(400).json({ error: 'A verified email is required for seller onboarding.' });
    passed.push('Seller email is present and verified.');
    stage = 'Country validation';
    const country = String(req.body?.country ?? 'KE').toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) return res.status(400).json({ error: 'Enter a valid two-letter country code.' });
    passed.push(`Country code accepted: ${country}.`);
    stage = 'Existing Whop account lookup';
    const payoutSandbox = isWhopPayoutSandbox();
    const existing = String(payoutSandbox ? providerData.whopSandboxConnectedAccountId ?? '' : providerData.whopConnectedAccountId ?? '');
    if (existing.startsWith('biz_')) {
      passed.push('An existing Whop seller account is already linked.');
      return res.status(200).json({ companyId: existing, alreadyConnected: true, diagnostics: { route: '/api/whop/seller/onboard', stage: 'Complete', passed } });
    }
    passed.push('No previously linked Whop seller account found.');
    stage = 'Whop API key and environment initialization';
    const client = whopClient();
    passed.push(`Whop SDK initialized for ${isWhopPayoutSandbox() ? 'sandbox' : 'production'} environment; API key is present (value hidden).`);
    stage = 'Whop seller subaccount creation';
    const account = await client.accounts.create({
      email: user.email,
      title: `${String(providerData.fullName ?? user.name ?? 'Oryveka seller').trim().slice(0, 48)} ${user.uid.slice(0, 6)}`.slice(0, 60),
      country: country as never,
      send_customer_emails: false,
      external_id: user.uid,
      metadata: { getrich1_user_id: user.uid },
    });
    if (!account.id) throw new Error('Whop response did not contain an account ID.');
    passed.push('Whop created a seller account and returned an account ID.');
    stage = 'Save Whop account reference to Firestore';
    await providerRef.update({
      ...(payoutSandbox ? {
        whopSandboxConnectedAccountId: account.id,
        whopSandboxKycStatus: 'not_started',
        whopSandboxPayoutReady: false,
      } : {
        whopConnectedAccountId: account.id,
        whopKycStatus: 'not_started',
        whopPayoutReady: false,
      }),
      updatedAt: new Date(),
    });
    passed.push('Whop account reference saved to the provider profile.');
    return res.status(201).json({
      companyId: account.id,
      alreadyConnected: false,
      diagnostics: { route: '/api/whop/seller/onboard', stage: 'Complete', passed },
    });
  } catch (error) {
    const location = sourceLocation(error);
    const status = error instanceof FirebaseRequestAuthError ? error.statusCode : 503;
    const failed = error instanceof FirebaseRequestAuthError ? error.message : whopErrorMessage(error);
    const nextAction = stage.includes('authentication')
      ? 'Check the signed-in session, email verification, seller role and professional profile.'
      : stage.includes('API key')
        ? 'Check WHOP_API_KEY is configured for the same sandbox/production environment selected in Vercel.'
        : stage.includes('Whop seller')
          ? 'Inspect the Whop API response and Account API key permissions for creating seller subaccounts. The report includes the failing source location.'
          : stage.includes('Firestore')
            ? 'Check Firebase Admin credentials and provider document write permissions.'
            : 'Inspect the failing stage and source location shown below.';
    const diagnostic: Diagnostic = {
      id: `WHOP-${Date.now().toString(36).toUpperCase()}`,
      route: '/api/whop/seller/onboard',
      stage,
      file: location.file,
      line: location.line,
      function: location.function,
      httpStatus: status,
      passed,
      failed,
      nextAction,
    };
    console.error('[ORYVEKA_DIAGNOSTIC]', JSON.stringify(diagnostic), error);
    return res.status(status).json({ error: failed, diagnostics: diagnostic });
  }
}

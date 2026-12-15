import crypto from 'crypto';
import type { Express, Request, Response } from 'express';

// In-memory active session tokens with timestamps (for stateful Node servers)
export const activeAdminSessions = new Map<string, number>();
export const SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE_MAX_AGE_SEC = 365 * 24 * 60 * 60;
const ADMIN_COOKIE_NAME = 'baan_steak_admin_session';

const SERVER_SALT = 'baan_steak_online_secure_salt_2026';
const DEFAULT_PIN_HASH = crypto
  .createHash('sha256')
  .update(`0850451606_${SERVER_SALT}`)
  .digest('hex');

function getTargetPinHash(): string {
  const envPin = (process.env.ADMIN_PIN || '').trim();
  if (envPin) {
    return crypto.createHash('sha256').update(`${envPin}_${SERVER_SALT}`).digest('hex');
  }
  return DEFAULT_PIN_HASH;
}

// Stateless HMAC signing secret fallback for serverless environments (e.g. Vercel)
const TOKEN_HMAC_SECRET =
  (process.env.ADMIN_SESSION_SECRET || '').trim() ||
  crypto.createHash('sha256').update(`baan_steak_stateless_${SERVER_SALT}`).digest('hex');

function issueAdminSessionToken(): string {
  const issuedAt = Date.now();
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${issuedAt}.${nonce}`;
  const sig = crypto.createHmac('sha256', TOKEN_HMAC_SECRET).update(payload).digest('hex');
  const token = `${payload}.${sig}`;
  activeAdminSessions.set(token, issuedAt);
  return token;
}

function getCookieValue(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw || typeof raw !== 'string') return null;
  const parts = raw.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return Boolean(req.secure || forwardedProto.includes('https'));
}

function setAdminSessionCookie(req: Request, res: Response, token: string): void {
  const attrs = isHttpsRequest(req)
    ? `Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE_SEC}; HttpOnly; Secure; SameSite=None; Partitioned`
    : `Path=/; Max-Age=${SESSION_COOKIE_MAX_AGE_SEC}; HttpOnly; SameSite=Lax`;
  res.setHeader('Set-Cookie', `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}; ${attrs}`);
}

function clearAdminSessionCookie(req: Request, res: Response): void {
  const attrs = isHttpsRequest(req)
    ? 'Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned'
    : 'Path=/; Max-Age=0; HttpOnly; SameSite=Lax';
  res.setHeader('Set-Cookie', `${ADMIN_COOKIE_NAME}=; ${attrs}`);
}

function hasValidCsrfCheck(req: Request): boolean {
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

function isValidAdminTokenString(token: string | null | undefined): boolean {
  if (!token) return false;

  if (activeAdminSessions.has(token)) {
    const createdAt = activeAdminSessions.get(token)!;
    if (Date.now() - createdAt <= SESSION_TTL_MS) {
      return true;
    }
    activeAdminSessions.delete(token);
  }

  // Verify signed stateless token (for serverless invocations across cold starts)
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [issuedAtStr, nonce, sigHex] = parts;
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt) || !nonce || !sigHex || Date.now() - issuedAt > SESSION_TTL_MS) {
    return false;
  }
  const expectedHex = crypto
    .createHmac('sha256', TOKEN_HMAC_SECRET)
    .update(`${issuedAtStr}.${nonce}`)
    .digest('hex');
  const bufSig = Buffer.from(sigHex, 'utf8');
  const bufExp = Buffer.from(expectedHex, 'utf8');
  return bufSig.length === bufExp.length && crypto.timingSafeEqual(bufSig, bufExp);
}

export function isValidAdminBearer(req: Request): boolean {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.replace('Bearer ', '').trim();
  if (isValidAdminTokenString(bearerToken)) {
    return true;
  }
  const cookieToken = getCookieValue(req, ADMIN_COOKIE_NAME);
  if (cookieToken && isValidAdminTokenString(cookieToken) && hasValidCsrfCheck(req)) {
    return true;
  }
  return false;
}

export function isSafeHttpsEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function resolveSlipOkEndpoint(): string {
  const rawUrl = (process.env.SLIPOK_API_URL || '').trim();
  const rawBranch = (process.env.SLIPOK_BRANCH_ID || '').trim();
  const candidate = (rawUrl || rawBranch).replace(/^#/, '').trim();
  if (!candidate) return '';
  // Allow entering just the numeric SlipOK branch ID (e.g. "82618" or "#82618") or full URL
  if (/^\d{3,12}$/.test(candidate)) {
    return `https://api.slipok.com/api/line/apikey/${candidate}`;
  }
  return candidate.replace(/\/+$/, '');
}

export interface GatewayPaymentSession {
  orderId: string;
  orderNumber: string;
  amount: number;
  provider: 'omise_promptpay' | 'promptpay_emv' | 'slip_verify' | 'manual';
  chargeId?: string;
  qrImageUrl?: string;
  qrPayload?: string;
  lockAmount?: boolean;
  expiresAt?: string;
  paid: boolean;
  paidAmount?: number;
  paymentRef?: string;
  paidAt?: string;
  createdAtMs: number;
}

const paymentSessionsByOrderId = new Map<string, GatewayPaymentSession>();
const paymentOrderIdByChargeId = new Map<string, string>();
const usedSlipRefs = new Map<string, number>();

function prunePaymentCaches() {
  const now = Date.now();
  const maxAgeMs = 24 * 60 * 60 * 1000;
  for (const [k, v] of paymentSessionsByOrderId.entries()) {
    if (now - v.createdAtMs > maxAgeMs) {
      if (v.chargeId) paymentOrderIdByChargeId.delete(v.chargeId);
      paymentSessionsByOrderId.delete(k);
    }
  }
  for (const [ref, ts] of usedSlipRefs.entries()) {
    if (now - ts > 7 * maxAgeMs) {
      usedSlipRefs.delete(ref);
    }
  }
  while (paymentSessionsByOrderId.size > 500) {
    const oldest = paymentSessionsByOrderId.keys().next().value;
    if (!oldest) break;
    const sess = paymentSessionsByOrderId.get(oldest);
    if (sess?.chargeId) paymentOrderIdByChargeId.delete(sess.chargeId);
    paymentSessionsByOrderId.delete(oldest);
  }
  while (usedSlipRefs.size > 1000) {
    const oldest = usedSlipRefs.keys().next().value;
    if (!oldest) break;
    usedSlipRefs.delete(oldest);
  }
}

function buildServerPromptPayPayload(promptPayRaw?: string, amount?: number): string | null {
  if (!promptPayRaw || typeof promptPayRaw !== 'string') return null;
  const digits = promptPayRaw.replace(/[^0-9]/g, '');
  let subTag: '01' | '02' | '03' | null = null;
  let formatted = '';

  if (digits.length === 10 && digits.startsWith('0')) {
    subTag = '01';
    formatted = `0066${digits.slice(1)}`;
  } else if (digits.length === 11 && digits.startsWith('66')) {
    subTag = '01';
    formatted = `00${digits}`;
  } else if (digits.length === 13 && digits.startsWith('0066')) {
    subTag = '01';
    formatted = digits;
  } else if (digits.length === 13) {
    subTag = '02';
    formatted = digits;
  } else if (digits.length === 15) {
    subTag = '03';
    formatted = digits;
  }
  if (!subTag || !formatted) return null;

  const tlv = (tag: string, value: string) => `${tag}${String(value.length).padStart(2, '0')}${value}`;
  const hasAmount = typeof amount === 'number' && Number.isFinite(amount) && amount > 0;
  const merchantInfo = `${tlv('00', 'A000000677010111')}${tlv(subTag, formatted)}`;
  const parts = [
    tlv('00', '01'),
    tlv('01', hasAmount ? '12' : '11'),
    tlv('29', merchantInfo),
    tlv('58', 'TH'),
    tlv('53', '764'),
  ];
  if (hasAmount) {
    parts.push(tlv('54', amount!.toFixed(2)));
  }
  const unsigned = `${parts.join('')}6304`;
  let crc = 0xffff;
  for (let i = 0; i < unsigned.length; i++) {
    crc ^= unsigned.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return `${unsigned}${crc.toString(16).toUpperCase().padStart(4, '0')}`;
}

export function getGatewayEnvStatus() {
  const omiseSecret = (process.env.OMISE_SECRET_KEY || '').trim();
  const slipOkUrl = resolveSlipOkEndpoint();
  const slipOkKey = (process.env.SLIPOK_API_KEY || '').trim();
  const thunderKey = (process.env.THUNDER_API_KEY || '').trim();
  const webhookSecret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

  const omiseConfigured = Boolean(omiseSecret);
  const isOmiseTestMode = omiseSecret.startsWith('skey_test_');
  const slipOkConfigured = Boolean(slipOkUrl && slipOkKey && isSafeHttpsEndpoint(slipOkUrl));
  const slipOkPartialMissing = Boolean((slipOkUrl && !slipOkKey) || (!slipOkUrl && slipOkKey));
  const thunderConfigured = Boolean(thunderKey);
  const slipVerifyProvider = slipOkConfigured ? 'slipok' : thunderConfigured ? 'thunder' : null;

  return {
    omiseConfigured,
    isOmiseTestMode,
    slipVerifyConfigured: Boolean(slipVerifyProvider),
    slipVerifyProvider,
    slipOkKeyPresent: Boolean(slipOkKey),
    slipOkUrlPresent: Boolean(slipOkUrl && isSafeHttpsEndpoint(slipOkUrl)),
    slipOkPartialMissing,
    webhookConfigured: Boolean(webhookSecret) || omiseConfigured,
    webhookEndpointPath: '/api/payments/webhook',
  };
}

export function registerSharedApiRoutes(app: Express): void {
  // POST /api/admin/login - Verify PIN securely on backend
  app.post('/api/admin/login', (req: Request, res: Response) => {
    try {
      const { pin } = req.body || {};
      if (!pin || typeof pin !== 'string') {
        return res.status(400).json({ success: false, error: 'กรุณากรอก PIN' });
      }

      const inputHash = crypto
        .createHash('sha256')
        .update(`${pin.trim()}_${SERVER_SALT}`)
        .digest('hex');

      const bufInput = Buffer.from(inputHash, 'utf8');
      const bufTarget = Buffer.from(getTargetPinHash(), 'utf8');

      if (bufInput.length === bufTarget.length && crypto.timingSafeEqual(bufInput, bufTarget)) {
        const sessionToken = issueAdminSessionToken();
        setAdminSessionCookie(req, res, sessionToken);
        return res.json({ success: true, token: sessionToken });
      }

      return res.status(401).json({ success: false, error: 'PIN ไม่ถูกต้อง' });
    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดภายในระบบ' });
    }
  });

  // POST /api/admin/verify - Verify session token or persistent HttpOnly cookie & slide expiry
  app.post('/api/admin/verify', (req: Request, res: Response) => {
    if (isValidAdminBearer(req)) {
      const authHeader = req.headers.authorization;
      const prevBearer = authHeader?.replace('Bearer ', '').trim();
      const prevCookie = getCookieValue(req, ADMIN_COOKIE_NAME);
      if (prevBearer) activeAdminSessions.delete(prevBearer);
      if (prevCookie) activeAdminSessions.delete(prevCookie);
      const refreshedToken = issueAdminSessionToken();
      setAdminSessionCookie(req, res, refreshedToken);
      return res.json({ valid: true, token: refreshedToken });
    }
    return res.status(401).json({ valid: false });
  });

  // POST /api/admin/logout - Explicit logout clears server session and HttpOnly cookie
  app.post('/api/admin/logout', (req: Request, res: Response) => {
    if (!hasValidCsrfCheck(req) && !req.headers.authorization) {
      return res.status(403).json({ success: false, error: 'Forbidden' });
    }
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.replace('Bearer ', '').trim();
    const cookieToken = getCookieValue(req, ADMIN_COOKIE_NAME);
    if (bearerToken) activeAdminSessions.delete(bearerToken);
    if (cookieToken) activeAdminSessions.delete(cookieToken);
    clearAdminSessionCookie(req, res);
    return res.json({ success: true });
  });

  // POST /api/notify/line - Proxy LINE Notify requests avoiding browser CORS
  app.post('/api/notify/line', async (req: Request, res: Response) => {
    try {
      const { token, message } = req.body || {};
      if (!token || typeof token !== 'string' || !token.trim()) {
        return res.status(400).json({ success: false, error: 'Token is required' });
      }
      if (!message || typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ success: false, error: 'Message is required' });
      }

      const params = new URLSearchParams();
      params.append('message', message);

      const lineResponse = await fetch('https://notify-api.line.me/api/notify', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token.trim()}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const data = (await lineResponse.json().catch(() => ({}))) as Record<string, unknown>;
      if (lineResponse.ok) {
        return res.json({ success: true, status: lineResponse.status, data });
      }

      return res.status(lineResponse.status).json({
        success: false,
        error: (data.message as string) || `LINE Notify error (${lineResponse.status})`,
        status: lineResponse.status,
      });
    } catch (err: unknown) {
      const errText = err instanceof Error ? err.message : String(err);
      console.error('LINE Notify endpoint error:', errText);
      return res.status(500).json({ success: false, error: errText || 'Server error' });
    }
  });

  // POST /api/notify/line-oa - Official LINE Messaging API Push
  app.post('/api/notify/line-oa', async (req: Request, res: Response) => {
    try {
      const { channelAccessToken, destinationId, message } = req.body || {};
      if (!channelAccessToken || typeof channelAccessToken !== 'string' || !channelAccessToken.trim()) {
        return res.status(400).json({ success: false, error: 'Channel Access Token is required' });
      }
      if (!destinationId || typeof destinationId !== 'string' || !destinationId.trim()) {
        return res.status(400).json({ success: false, error: 'Destination ID (User ID หรือ Group ID) is required' });
      }
      if (!message || typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ success: false, error: 'Message is required' });
      }

      const cleanToken = channelAccessToken.trim();
      const cleanTo = destinationId.trim();

      const lineResponse = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cleanToken}`,
        },
        body: JSON.stringify({
          to: cleanTo,
          messages: [{ type: 'text', text: message }],
        }),
      });

      const data = (await lineResponse.json().catch(() => ({}))) as Record<string, unknown>;
      if (lineResponse.ok) {
        return res.json({ success: true, status: lineResponse.status, data });
      }

      const details =
        Array.isArray(data.details) && data.details[0] && typeof (data.details[0] as any).message === 'string'
          ? String((data.details[0] as any).message)
          : null;
      const errorMsg = details || (data.message as string) || `LINE Messaging API error (${lineResponse.status})`;

      return res.status(lineResponse.status).json({
        success: false,
        error: errorMsg,
        status: lineResponse.status,
        data,
      });
    } catch (err: unknown) {
      const errText = err instanceof Error ? err.message : String(err);
      console.error('LINE OA Push endpoint error:', errText);
      return res.status(500).json({ success: false, error: errText || 'Server error' });
    }
  });

  // POST /api/notify/webhook - Proxy generic Webhook
  app.post('/api/notify/webhook', async (req: Request, res: Response) => {
    try {
      const { webhookUrl, message, payload } = req.body || {};
      if (!webhookUrl || typeof webhookUrl !== 'string' || !isSafeHttpsEndpoint(webhookUrl.trim())) {
        return res.status(400).json({ success: false, error: 'Valid HTTPS Webhook URL is required' });
      }

      const bodyPayload = payload || {
        content: message,
        text: message,
        message,
        timestamp: new Date().toISOString(),
      };

      const webhookResponse = await fetch(webhookUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });

      const responseText = await webhookResponse.text().catch(() => '');
      if (webhookResponse.ok) {
        return res.json({ success: true, status: webhookResponse.status, responseText });
      }

      return res.status(webhookResponse.status).json({
        success: false,
        error: `Webhook returned status ${webhookResponse.status}`,
        responseText,
      });
    } catch (err: unknown) {
      const errText = err instanceof Error ? err.message : String(err);
      console.error('Webhook endpoint error:', errText);
      return res.status(500).json({ success: false, error: errText || 'Server error' });
    }
  });

  // GET /api/payments/gateway-config (non-secret status only)
  app.get('/api/payments/gateway-config', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      success: true,
      ...getGatewayEnvStatus(),
    });
  });

  // POST /api/payments/create-qr
  app.post('/api/payments/create-qr', async (req: Request, res: Response) => {
    try {
      prunePaymentCaches();
      const { orderId, orderNumber, amount, promptPayNumber, preferredMode, lockAmount } = req.body || {};

      if (!orderId || typeof orderId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
        return res.status(400).json({ success: false, error: 'รหัสออเดอร์ไม่ถูกต้อง' });
      }
      const cleanAmount = Number(amount);
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0 || cleanAmount > 500000) {
        return res.status(400).json({ success: false, error: 'ยอดชำระไม่ถูกต้อง' });
      }
      const lockAmountInQr = lockAmount === true;
      const cleanOrderNumber = typeof orderNumber === 'string' ? orderNumber.slice(0, 40) : orderId;

      const existing = paymentSessionsByOrderId.get(orderId);
      if (
        existing &&
        !existing.paid &&
        Math.abs(existing.amount - cleanAmount) < 0.01 &&
        Boolean(existing.lockAmount) === lockAmountInQr &&
        Date.now() - existing.createdAtMs < 10 * 60 * 1000 &&
        (existing.qrImageUrl || existing.qrPayload)
      ) {
        return res.json({
          success: true,
          provider: existing.provider,
          chargeId: existing.chargeId,
          qrImageUrl: existing.qrImageUrl,
          qrPayload: existing.qrPayload,
          expiresAt: existing.expiresAt,
          amount: existing.amount,
          ...getGatewayEnvStatus(),
        });
      }

      const omiseSecret = (process.env.OMISE_SECRET_KEY || '').trim();
      const allowOmise = Boolean(omiseSecret) && preferredMode === 'omise_promptpay';

      if (allowOmise) {
        const authHeader = `Basic ${Buffer.from(`${omiseSecret}:`).toString('base64')}`;
        const amountSatang = Math.round(cleanAmount * 100);

        const sourceParams = new URLSearchParams();
        sourceParams.set('type', 'promptpay');
        sourceParams.set('amount', String(amountSatang));
        sourceParams.set('currency', 'thb');

        const sourceResp = await fetch('https://api.omise.co/sources', {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: sourceParams.toString(),
        });
        const sourceData = (await sourceResp.json().catch(() => ({}))) as Record<string, any>;
        if (!sourceResp.ok || !sourceData.id) {
          return res.status(502).json({
            success: false,
            error: sourceData.message || 'ไม่สามารถสร้าง PromptPay Source จาก Payment Gateway ได้',
          });
        }

        const originHeader =
          typeof req.headers.origin === 'string' && isSafeHttpsEndpoint(req.headers.origin)
            ? req.headers.origin
            : process.env.APP_URL && isSafeHttpsEndpoint(process.env.APP_URL)
            ? process.env.APP_URL
            : 'https://localhost';

        const chargeParams = new URLSearchParams();
        chargeParams.set('amount', String(amountSatang));
        chargeParams.set('currency', 'thb');
        chargeParams.set('source', String(sourceData.id));
        chargeParams.set('return_uri', originHeader);
        chargeParams.set('description', `Order ${cleanOrderNumber}`);
        chargeParams.set('metadata[orderId]', orderId);
        chargeParams.set('metadata[orderNumber]', cleanOrderNumber);

        const chargeResp = await fetch('https://api.omise.co/charges', {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: chargeParams.toString(),
        });
        const chargeData = (await chargeResp.json().catch(() => ({}))) as Record<string, any>;
        if (!chargeResp.ok || !chargeData.id) {
          return res.status(502).json({
            success: false,
            error: chargeData.message || 'ไม่สามารถสร้างรายการ PromptPay Charge ได้',
          });
        }

        const qrImageUrl: string | undefined = chargeData.source?.scannable_code?.image?.download_uri;
        const expiresAt: string | undefined = chargeData.expires_at;

        const session: GatewayPaymentSession = {
          orderId,
          orderNumber: cleanOrderNumber,
          amount: cleanAmount,
          provider: 'omise_promptpay',
          chargeId: String(chargeData.id),
          qrImageUrl,
          expiresAt,
          paid: Boolean(chargeData.paid === true && chargeData.status === 'successful'),
          paidAmount: cleanAmount,
          paymentRef: String(chargeData.id),
          createdAtMs: Date.now(),
        };
        paymentSessionsByOrderId.set(orderId, session);
        paymentOrderIdByChargeId.set(String(chargeData.id), orderId);

        return res.json({
          success: true,
          provider: 'omise_promptpay',
          chargeId: chargeData.id,
          qrImageUrl,
          expiresAt,
          amount: cleanAmount,
          ...getGatewayEnvStatus(),
        });
      }

      const qrPayload = buildServerPromptPayPayload(
        typeof promptPayNumber === 'string' ? promptPayNumber : undefined,
        lockAmountInQr ? cleanAmount : undefined
      );

      if (!qrPayload) {
        return res.status(400).json({
          success: false,
          error: 'ยังไม่ได้ตั้งค่าเบอร์พร้อมเพย์ร้าน หรือตั้งค่า Payment Gateway (OMISE_SECRET_KEY)',
        });
      }

      const session: GatewayPaymentSession = {
        orderId,
        orderNumber: cleanOrderNumber,
        amount: cleanAmount,
        provider: 'promptpay_emv',
        qrPayload,
        lockAmount: lockAmountInQr,
        paid: false,
        createdAtMs: Date.now(),
      };
      paymentSessionsByOrderId.set(orderId, session);

      return res.json({
        success: true,
        provider: 'promptpay_emv',
        qrPayload,
        amount: cleanAmount,
        lockAmount: lockAmountInQr,
        ...getGatewayEnvStatus(),
      });
    } catch (err) {
      console.error('Create payment QR error:', err);
      return res.status(500).json({ success: false, error: 'ไม่สามารถสร้าง QR ชำระเงินได้' });
    }
  });

  // GET /api/payments/check-status?orderId=...&chargeId=...
  app.get('/api/payments/check-status', async (req: Request, res: Response) => {
    try {
      const orderId = typeof req.query.orderId === 'string' ? req.query.orderId.trim() : '';
      const chargeId = typeof req.query.chargeId === 'string' ? req.query.chargeId.trim() : '';

      if (orderId && !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
        return res.status(400).json({ success: false, error: 'Invalid orderId' });
      }
      if (chargeId && !/^chrg_(test_)?[a-zA-Z0-9]+$/.test(chargeId)) {
        return res.status(400).json({ success: false, error: 'Invalid chargeId' });
      }

      const omiseSecret = (process.env.OMISE_SECRET_KEY || '').trim();
      if (chargeId && omiseSecret) {
        const authHeader = `Basic ${Buffer.from(`${omiseSecret}:`).toString('base64')}`;
        const chargeResp = await fetch(`https://api.omise.co/charges/${encodeURIComponent(chargeId)}`, {
          headers: { Authorization: authHeader },
        });
        if (chargeResp.ok) {
          const chargeData = (await chargeResp.json().catch(() => ({}))) as Record<string, any>;
          const isPaid = Boolean(chargeData.paid === true && chargeData.status === 'successful');
          const paidAmount = typeof chargeData.amount === 'number' ? chargeData.amount / 100 : undefined;
          const resolvedOrderId =
            orderId || paymentOrderIdByChargeId.get(chargeId) || String(chargeData.metadata?.orderId || '');

          if (isPaid && resolvedOrderId) {
            const existing = paymentSessionsByOrderId.get(resolvedOrderId);
            if (existing) {
              existing.paid = true;
              existing.paidAmount = paidAmount ?? existing.amount;
              existing.paymentRef = chargeId;
              existing.paidAt =
                typeof chargeData.paid_at === 'string' ? chargeData.paid_at : new Date().toISOString();
            }
          }

          return res.json({
            success: true,
            paid: isPaid,
            status: chargeData.status || (isPaid ? 'successful' : 'pending'),
            amount: paidAmount,
            chargeId,
            provider: 'omise_promptpay',
            paymentRef: chargeId,
            paidAt: chargeData.paid_at || null,
          });
        }
      }

      const session =
        (orderId ? paymentSessionsByOrderId.get(orderId) : undefined) ||
        (chargeId && paymentOrderIdByChargeId.get(chargeId)
          ? paymentSessionsByOrderId.get(paymentOrderIdByChargeId.get(chargeId)!)
          : undefined);

      return res.json({
        success: true,
        paid: Boolean(session?.paid),
        status: session?.paid ? 'successful' : 'pending',
        amount: session?.paidAmount ?? session?.amount,
        chargeId: session?.chargeId,
        provider: session?.provider || 'promptpay_emv',
        paymentRef: session?.paymentRef,
        paidAt: session?.paidAt || null,
      });
    } catch (err) {
      console.error('Check payment status error:', err);
      return res.status(500).json({ success: false, error: 'ไม่สามารถตรวจสอบสถานะชำระเงินได้' });
    }
  });

  // POST /api/payments/webhook
  app.post('/api/payments/webhook', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, any>;
      const omiseSecret = (process.env.OMISE_SECRET_KEY || '').trim();
      const webhookSecret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

      if (body.key === 'charge.complete' && body.data?.id && typeof body.data.id === 'string') {
        const chargeId = body.data.id.trim();
        if (!/^chrg_(test_)?[a-zA-Z0-9]+$/.test(chargeId) || !omiseSecret) {
          return res.status(401).json({ success: false, error: 'Unauthorized Omise webhook' });
        }
        const authHeader = `Basic ${Buffer.from(`${omiseSecret}:`).toString('base64')}`;
        const chargeResp = await fetch(`https://api.omise.co/charges/${encodeURIComponent(chargeId)}`, {
          headers: { Authorization: authHeader },
        });
        if (!chargeResp.ok) {
          return res.status(401).json({ success: false, error: 'Failed to verify Omise charge' });
        }
        const charge = (await chargeResp.json().catch(() => ({}))) as Record<string, any>;
        if (charge.paid === true && charge.status === 'successful') {
          const orderId =
            paymentOrderIdByChargeId.get(chargeId) ||
            (typeof charge.metadata?.orderId === 'string' ? charge.metadata.orderId : '');
          const paidAmount = typeof charge.amount === 'number' ? charge.amount / 100 : 0;
          if (orderId && /^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
            const prev = paymentSessionsByOrderId.get(orderId);
            paymentSessionsByOrderId.set(orderId, {
              orderId,
              orderNumber: prev?.orderNumber || String(charge.metadata?.orderNumber || orderId),
              amount: paidAmount || prev?.amount || 0,
              provider: 'omise_promptpay',
              chargeId,
              paid: true,
              paidAmount: paidAmount || prev?.amount || 0,
              paymentRef: chargeId,
              paidAt: typeof charge.paid_at === 'string' ? charge.paid_at : new Date().toISOString(),
              createdAtMs: prev?.createdAtMs || Date.now(),
            });
            paymentOrderIdByChargeId.set(chargeId, orderId);
          }
        }
        return res.json({ received: true });
      }

      if (!webhookSecret) {
        return res.status(403).json({
          success: false,
          error: 'PAYMENT_WEBHOOK_SECRET is not configured on server',
        });
      }

      const headerSecret =
        (typeof req.headers['x-webhook-secret'] === 'string' ? req.headers['x-webhook-secret'] : '') ||
        (typeof req.headers.authorization === 'string'
          ? req.headers.authorization.replace(/^Bearer\s+/i, '')
          : '');

      const bufProvided = Buffer.from(headerSecret.trim(), 'utf8');
      const bufExpected = Buffer.from(webhookSecret, 'utf8');
      if (bufProvided.length !== bufExpected.length || !crypto.timingSafeEqual(bufProvided, bufExpected)) {
        return res.status(401).json({ success: false, error: 'Invalid webhook signature' });
      }

      const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
      const amount = Number(body.amount);
      const paymentRef = typeof body.paymentRef === 'string' ? body.paymentRef.slice(0, 120) : `wh_${Date.now()}`;

      if (!orderId || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId) || !Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ success: false, error: 'Invalid webhook payload' });
      }

      const prev = paymentSessionsByOrderId.get(orderId);
      paymentSessionsByOrderId.set(orderId, {
        orderId,
        orderNumber: prev?.orderNumber || (typeof body.orderNumber === 'string' ? body.orderNumber.slice(0, 40) : orderId),
        amount: prev?.amount || amount,
        provider: 'promptpay_emv',
        paid: true,
        paidAmount: amount,
        paymentRef,
        paidAt: new Date().toISOString(),
        createdAtMs: prev?.createdAtMs || Date.now(),
      });

      return res.json({ success: true, received: true });
    } catch (err) {
      console.error('Payment webhook error:', err);
      return res.status(500).json({ success: false, error: 'Webhook processing failed' });
    }
  });

  // POST /api/payments/verify-slip - Verify Thai bank transfer slip via SlipOK or Thunder API
  app.post('/api/payments/verify-slip', async (req: Request, res: Response) => {
    try {
      prunePaymentCaches();
      const { orderId, expectedAmount, slipBase64 } = req.body || {};

      if (!orderId || typeof orderId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
        return res.status(400).json({ success: false, error: 'รหัสออเดอร์ไม่ถูกต้อง' });
      }
      const minAmount = Math.max(0, Number(expectedAmount) || 0);
      if (!slipBase64 || typeof slipBase64 !== 'string' || slipBase64.length > 10 * 1024 * 1024) {
        return res.status(400).json({ success: false, error: 'กรุณาแนบไฟล์รูปภาพสลิปขนาดไม่เกิน 8 MB' });
      }

      const matches = slipBase64.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!matches) {
        return res.status(400).json({ success: false, error: 'รองรับเฉพาะไฟล์รูปภาพ PNG, JPG หรือ WebP เท่านั้น' });
      }
      const mimeType = matches[1];
      const fileBuffer = Buffer.from(matches[2], 'base64');

      const slipOkUrl = resolveSlipOkEndpoint();
      const slipOkKey = (process.env.SLIPOK_API_KEY || '').trim();
      const thunderKey = (process.env.THUNDER_API_KEY || '').trim();

      if (slipOkUrl && slipOkKey && isSafeHttpsEndpoint(slipOkUrl)) {
        const form = new FormData();
        form.append('files', new Blob([fileBuffer], { type: mimeType }), 'slip.jpg');
        form.append('log', 'true');
        if (minAmount > 0) {
          form.append('amount', String(minAmount));
        }

        const apiResp = await fetch(slipOkUrl, {
          method: 'POST',
          headers: { 'x-authorization': slipOkKey },
          body: form,
        });
        const result = (await apiResp.json().catch(() => ({}))) as Record<string, any>;
        if (!apiResp.ok || !result.success || !result.data) {
          const codeNote = result.code ? ` (รหัส ${result.code})` : '';
          return res.status(400).json({
            success: false,
            error: `${result.message || 'ตรวจสอบสลิปไม่ผ่าน กรุณาตรวจสอบ API Key/ยอดโอน หรือรูปสลิปอีกครั้ง'}${codeNote}`,
          });
        }

        const slipAmount = Number(result.data.amount) || 0;
        const transRef = String(result.data.transRef || result.data.ref || '').trim();
        if (!transRef || usedSlipRefs.has(transRef)) {
          return res.status(400).json({
            success: false,
            error: 'สลิปนี้ถูกใช้งานไปแล้วหรือไม่มีเลขอ้างอิงธุรกรรม',
          });
        }
        if (minAmount > 0 && slipAmount + 0.01 < minAmount) {
          return res.status(400).json({
            success: false,
            error: `ยอดเงินในสลิป (฿${slipAmount.toLocaleString()}) น้อยกว่ายอดที่ต้องชำระ (฿${minAmount.toLocaleString()})`,
          });
        }

        usedSlipRefs.set(transRef, Date.now());
        const prev = paymentSessionsByOrderId.get(orderId);
        paymentSessionsByOrderId.set(orderId, {
          orderId,
          orderNumber: prev?.orderNumber || orderId,
          amount: minAmount || slipAmount,
          provider: 'slip_verify',
          paid: true,
          paidAmount: slipAmount,
          paymentRef: transRef,
          paidAt: new Date().toISOString(),
          createdAtMs: prev?.createdAtMs || Date.now(),
        });

        return res.json({
          success: true,
          verified: true,
          provider: 'slip_verify',
          amount: slipAmount,
          transRef,
        });
      }

      if (thunderKey) {
        const form = new FormData();
        form.append('file', new Blob([fileBuffer], { type: mimeType }), 'slip.jpg');
        form.append('checkDuplicate', 'true');

        const apiResp = await fetch('https://api.thunder.in.th/v1/verify', {
          method: 'POST',
          headers: { Authorization: `Bearer ${thunderKey}` },
          body: form,
        });
        const result = (await apiResp.json().catch(() => ({}))) as Record<string, any>;
        const data = result.data as Record<string, any> | undefined;
        if (!apiResp.ok || !data) {
          return res.status(400).json({
            success: false,
            error: result.message || 'ตรวจสอบสลิปไม่ผ่าน กรุณาลองใหม่อีกครั้ง',
          });
        }

        const slipAmount = Number(data.amount?.amount ?? data.amount) || 0;
        const transRef = String(data.transRef || '').trim();
        if (!transRef || usedSlipRefs.has(transRef)) {
          return res.status(400).json({
            success: false,
            error: 'สลิปนี้ถูกใช้งานไปแล้วหรือไม่มีเลขอ้างอิงธุรกรรม',
          });
        }
        if (minAmount > 0 && slipAmount + 0.01 < minAmount) {
          return res.status(400).json({
            success: false,
            error: `ยอดเงินในสลิป (฿${slipAmount.toLocaleString()}) น้อยกว่ายอดที่ต้องชำระ (฿${minAmount.toLocaleString()})`,
          });
        }

        usedSlipRefs.set(transRef, Date.now());
        const prev = paymentSessionsByOrderId.get(orderId);
        paymentSessionsByOrderId.set(orderId, {
          orderId,
          orderNumber: prev?.orderNumber || orderId,
          amount: minAmount || slipAmount,
          provider: 'slip_verify',
          paid: true,
          paidAmount: slipAmount,
          paymentRef: transRef,
          paidAt: new Date().toISOString(),
          createdAtMs: prev?.createdAtMs || Date.now(),
        });

        return res.json({
          success: true,
          verified: true,
          provider: 'slip_verify',
          amount: slipAmount,
          transRef,
        });
      }

      return res.status(400).json({
        success: false,
        error: 'ยังไม่ได้ตั้งค่า API Key สำหรับตรวจสลิปอัตโนมัติ (SLIPOK_API_KEY + SLIPOK_API_URL หรือ THUNDER_API_KEY)',
      });
    } catch (err) {
      console.error('Verify slip error:', err);
      return res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการตรวจสอบสลิป' });
    }
  });

  // POST /api/payments/test-confirm - Admin-authenticated gateway simulator
  app.post('/api/payments/test-confirm', async (req: Request, res: Response) => {
    try {
      if (!isValidAdminBearer(req)) {
        return res.status(401).json({ success: false, error: 'ต้องเข้าสู่ระบบ Admin ก่อนจึงจะทดสอบจำลอง Gateway ได้' });
      }
      const { orderId, orderNumber, amount, chargeId } = req.body || {};
      if (!orderId || typeof orderId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(orderId)) {
        return res.status(400).json({ success: false, error: 'Invalid orderId' });
      }
      const cleanAmount = Math.max(1, Number(amount) || 0);
      const paymentRef =
        typeof chargeId === 'string' && /^chrg_(test_)?[a-zA-Z0-9]+$/.test(chargeId)
          ? chargeId
          : `gw_test_${Date.now()}`;

      const prev = paymentSessionsByOrderId.get(orderId);
      paymentSessionsByOrderId.set(orderId, {
        orderId,
        orderNumber: prev?.orderNumber || (typeof orderNumber === 'string' ? orderNumber.slice(0, 40) : orderId),
        amount: cleanAmount,
        provider: prev?.provider || 'promptpay_emv',
        chargeId: prev?.chargeId,
        paid: true,
        paidAmount: cleanAmount,
        paymentRef,
        paidAt: new Date().toISOString(),
        createdAtMs: prev?.createdAtMs || Date.now(),
      });

      return res.json({
        success: true,
        paid: true,
        amount: cleanAmount,
        paymentRef,
      });
    } catch (err) {
      console.error('Admin test confirm error:', err);
      return res.status(500).json({ success: false, error: 'ไม่สามารถจำลองการรับเงินได้' });
    }
  });
}

import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import JSZip from 'jszip';

const app = express();
const envPort = Number(process.env.PORT);
const PORT =
  process.env.NODE_ENV !== 'production' || !envPort || envPort === 8080
    ? 3000
    : envPort;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static uploads directory
const uploadsDir = path.resolve(process.cwd(), 'public/uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// Helper to save base64 image to public/uploads
function saveBase64Image(imageBase64: string, prefix = 'img'): string {
  const matches = imageBase64.match(/^data:([A-Za-z-+/]+);base64,(.+)$/);
  let ext = 'jpg';
  let buffer: Buffer;

  if (matches) {
    const mime = matches[1];
    if (mime === 'image/png') ext = 'png';
    else if (mime === 'image/webp') ext = 'webp';
    else if (mime === 'image/gif') ext = 'gif';
    buffer = Buffer.from(matches[2], 'base64');
  } else {
    buffer = Buffer.from(imageBase64, 'base64');
  }

  const filename = `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const filePath = path.join(uploadsDir, filename);
  fs.writeFileSync(filePath, buffer);

  return `/uploads/${filename}`;
}

// POST /api/upload-hero - Upload and save hero banner
app.post('/api/upload-hero', (req, res) => {
  try {
    const { imageBase64 } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ success: false, error: 'กรุณาส่งข้อมูลรูปภาพ' });
    }

    const url = saveBase64Image(imageBase64, 'hero');
    return res.json({ success: true, url });
  } catch (err) {
    console.error('Upload hero error:', err);
    return res.status(500).json({ success: false, error: 'บันทึกรูปภาพไม่สำเร็จ' });
  }
});

// POST /api/upload-image - Upload and save image
app.post('/api/upload-image', (req, res) => {
  try {
    const { imageBase64, prefix = 'menu' } = req.body || {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ success: false, error: 'กรุณาส่งข้อมูลรูปภาพ' });
    }

    const safePrefix = prefix === 'hero' ? 'hero' : 'menu';
    const url = saveBase64Image(imageBase64, safePrefix);
    return res.json({ success: true, url });
  } catch (err) {
    console.error('Upload image error:', err);
    return res.status(500).json({ success: false, error: 'บันทึกรูปภาพไม่สำเร็จ' });
  }
});

// In-memory active session tokens with timestamps
const activeSessions = new Map<string, number>();

// Clean expired sessions periodically (valid for 24 hours)
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [token, createdAt] of activeSessions.entries()) {
    if (now - createdAt > SESSION_TTL_MS) {
      activeSessions.delete(token);
    }
  }
}, 60 * 60 * 1000);

// Secret Salt for backend PIN verification
const SERVER_SALT = 'baan_steak_online_secure_salt_2026';
// Target PIN: 0850451606 hashed with server salt
const TARGET_PIN_HASH = crypto
  .createHash('sha256')
  .update(`0850451606_${SERVER_SALT}`)
  .digest('hex');

// POST /api/admin/login - Verify PIN securely on backend
app.post('/api/admin/login', (req, res) => {
  try {
    const { pin } = req.body || {};
    if (!pin || typeof pin !== 'string') {
      return res.status(400).json({ success: false, error: 'กรุณากรอก PIN' });
    }

    const inputHash = crypto
      .createHash('sha256')
      .update(`${pin.trim()}_${SERVER_SALT}`)
      .digest('hex');

    // Constant-time buffer comparison to prevent timing attacks
    const bufInput = Buffer.from(inputHash, 'utf8');
    const bufTarget = Buffer.from(TARGET_PIN_HASH, 'utf8');

    if (bufInput.length === bufTarget.length && crypto.timingSafeEqual(bufInput, bufTarget)) {
      const sessionToken = crypto.randomBytes(32).toString('hex');
      activeSessions.set(sessionToken, Date.now());
      return res.json({ success: true, token: sessionToken });
    }

    return res.status(401).json({ success: false, error: 'PIN ไม่ถูกต้อง' });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดภายในระบบ' });
  }
});

// POST /api/admin/verify - Verify session token
app.post('/api/admin/verify', (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace('Bearer ', '').trim();
  if (token && activeSessions.has(token)) {
    const createdAt = activeSessions.get(token)!;
    if (Date.now() - createdAt <= SESSION_TTL_MS) {
      return res.json({ valid: true });
    }
    activeSessions.delete(token);
  }
  return res.status(401).json({ valid: false });
});

// POST /api/admin/logout - Clear session token
app.post('/api/admin/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace('Bearer ', '').trim();
  if (token) {
    activeSessions.delete(token);
  }
  return res.json({ success: true });
});

// Helper to read live revision from src/revisionInfo.ts
function getServerRevisionMeta(): { version: string; revisionCode: string } {
  try {
    const revPath = path.resolve(process.cwd(), 'src', 'revisionInfo.ts');
    if (fs.existsSync(revPath)) {
      const content = fs.readFileSync(revPath, 'utf8');
      const vMatch = content.match(/version:\s*'([^']+)'/);
      if (vMatch?.[1]) {
        const version = vMatch[1].trim();
        return { version, revisionCode: `rev-${version}` };
      }
    }
  } catch {
    // fallback below
  }
  return { version: '2.30.0', revisionCode: 'rev-2.30.0' };
}

let serverExportRunSeq = 0;

// GET /api/revision-info - Return current revision and pre-deployment file check
app.get('/api/revision-info', (_req, res) => {
  const rootDir = process.cwd();
  const hasVercelJson = fs.existsSync(path.resolve(rootDir, 'vercel.json'));
  const hasFirebaseConfig = fs.existsSync(path.resolve(rootDir, 'firebase-applet-config.json'));
  const hasPackageJson = fs.existsSync(path.resolve(rootDir, 'package.json'));
  const hasIndexHtml = fs.existsSync(path.resolve(rootDir, 'index.html'));
  const hasSrcDir = fs.existsSync(path.resolve(rootDir, 'src'));
  const revMeta = getServerRevisionMeta();

  return res.json({
    success: true,
    revision: revMeta.version,
    revisionCode: revMeta.revisionCode,
    nextRunSeq: serverExportRunSeq + 1,
    deployReady: hasVercelJson && hasFirebaseConfig && hasPackageJson && hasIndexHtml && hasSrcDir,
    filesCheck: {
      hasVercelJson,
      hasFirebaseConfig,
      hasPackageJson,
      hasIndexHtml,
      hasSrcDir,
    },
    nodeModulesExcluded: true,
    timestamp: new Date().toISOString(),
  });
});

// GET /api/export-source - Stream project source ZIP (full or patch only)
app.get('/api/export-source', async (req, res) => {
  try {
    const rootDir = process.cwd();
    const zip = new JSZip();
    const exportType = (req.query.type as string) || 'full';
    const isPatch = exportType === 'patch';
    const revMeta = getServerRevisionMeta();
    const now = new Date();

    const parts = new Intl.DateTimeFormat('en-GB', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: 'Asia/Bangkok',
    }).formatToParts(now);
    const tsMap: Record<string, string> = {};
    for (const p of parts) tsMap[p.type] = p.value;
    const timeStampStr = `${tsMap.year}${tsMap.month}${tsMap.day}-${tsMap.hour}${tsMap.minute}${tsMap.second}`;

    const customRev = typeof req.query.rev === 'string' && req.query.rev.trim() ? req.query.rev.trim() : revMeta.revisionCode;
    const normalizedRev = customRev.startsWith('rev-') ? customRev : `rev-${customRev}`;
    const cleanRev = normalizedRev.replace(/[^a-zA-Z0-9.-]/g, '') || revMeta.revisionCode;

    const requestedSeq = typeof req.query.seq === 'string' ? parseInt(req.query.seq, 10) : NaN;
    const runSeq = Number.isFinite(requestedSeq) && requestedSeq >= 1 ? requestedSeq : ++serverExportRunSeq;
    if (runSeq > serverExportRunSeq) serverExportRunSeq = runSeq;
    const seqStr = `r${String(runSeq).padStart(2, '0')}`;

    let fileCount = 0;

    if (isPatch) {
      const addPatchSrcRecursively = (dir: string, relBase: string) => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          const rel = `${relBase}/${entry.name}`;
          if (entry.isDirectory()) {
            addPatchSrcRecursively(full, rel);
          } else if (!entry.name.endsWith('.jpg') && !entry.name.endsWith('.png') && !entry.name.endsWith('.zip')) {
            zip.file(rel, fs.readFileSync(full));
            fileCount++;
          }
        }
      };

      const srcPath = path.resolve(rootDir, 'src');
      if (fs.existsSync(srcPath)) {
        addPatchSrcRecursively(srcPath, 'src');
      }

      const rootConfigs = [
        'firestore.rules',
        'firebase-blueprint.json',
        'firebase-applet-config.json',
        'vercel.json',
        'index.html',
        'vite.config.ts',
        'tsconfig.json',
        'package.json',
        'server.ts',
        '.env.example',
      ];

      for (const relPath of rootConfigs) {
        const fullPath = path.resolve(rootDir, relPath);
        if (fs.existsSync(fullPath)) {
          zip.file(relPath, fs.readFileSync(fullPath));
          fileCount++;
        }
      }

      const patchGuide = `==========================================================
คำแนะนำการอัปเดตไฟล์โค้ดล่าสุด (${cleanRev} | รอบที่ ${seqStr})
==========================================================
ร้าน บ้าน สเต็กออนไลน์ (Baan Steak Online)
เวลาสร้างแพ็กเกจ: ${timeStampStr} (เวลาไทย)

รายละเอียดการอัปเดตล่าสุดใน ${cleanRev}:
- QR Code พร้อมเพย์ (แบบกำหนดยอดโอนเองได้) + API เชื่อมต่อ Payment Gateway (/api/payments/*)
- เสียงพูดแจ้งเตือน "เงินเข้าแล้ว ยอดโอน X บาท" ทันทีเมื่อรับยอดโอน
- แถบเมนูวงกลม 3 มิติพร้อมปุ่มพับเก็บ + Popup จัดการออเดอร์
- รันเลข Revision และหมายเลขรอบดาวน์โหลดในชื่อไฟล์ ZIP ทุกครั้งที่กดส่งออก

วิธีอัปโหลดขึ้น GitHub / Vercel:
1. แตกไฟล์ ZIP นี้แล้วอัปโหลดไฟล์ใน src/ และไฟล์ Config ที่รากโปรเจกต์ขึ้นทับบน GitHub
2. Vercel จะ Deploy อัตโนมัติภายใน 30-60 วินาที
==========================================================`;
      zip.file('PATCH_GUIDE.txt', patchGuide);
    } else {
      const excludePatterns = [
        'node_modules',
        'dist',
        'build',
        '.git',
        '.aistudio',
        '.DS_Store',
        'server.js',
        'bun.lock',
      ];

      const shouldExclude = (relativeFilePath: string) => {
        const normalized = relativeFilePath.replace(/\\/g, '/');
        return (
          normalized.endsWith('.zip') ||
          normalized.endsWith('.log') ||
          excludePatterns.some((p) => {
            return (
              normalized === p ||
              normalized.startsWith(`${p}/`) ||
              normalized.endsWith(`/${p}`)
            );
          })
        );
      };

      const addFilesRecursively = (dir: string, baseDir: string) => {
        const items = fs.readdirSync(dir);
        for (const item of items) {
          const fullPath = path.join(dir, item);
          const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');

          if (shouldExclude(relPath)) {
            continue;
          }

          const stat = fs.statSync(fullPath);
          if (stat.isDirectory()) {
            addFilesRecursively(fullPath, baseDir);
          } else if (stat.isFile()) {
            const fileBuffer = fs.readFileSync(fullPath);
            zip.file(relPath, fileBuffer);
            fileCount++;
          }
        }
      };

      addFilesRecursively(rootDir, rootDir);
    }

    const prefixName = isPatch ? 'baan-steak-patch' : 'baan-steak-source';
    const filename = `${prefixName}-${cleanRev}-${seqStr}-${timeStampStr}.zip`;

    // Add manifest inside the zip
    const manifest = {
      project: 'บ้าน สเต็กออนไลน์ (Baan Steak Online)',
      revision: cleanRev,
      runSequence: seqStr,
      exportType: isPatch ? 'patch-only' : 'full-project',
      exportedAt: now.toISOString(),
      formattedThaiTime: new Intl.DateTimeFormat('th-TH', {
        dateStyle: 'full',
        timeStyle: 'medium',
        timeZone: 'Asia/Bangkok',
      }).format(now),
      totalFilesCount: fileCount,
      targetPlatforms: ['GitHub', 'Vercel'],
      vercelSpaConfig: 'vercel.json included with rewrite rules',
      instructions: isPatch
        ? 'Replace modified files in src/ and root configs on GitHub'
        : 'Upload all files to GitHub, then Import in Vercel with zero config required',
    };
    zip.file('REVISION_MANIFEST.json', JSON.stringify(manifest, null, 2));

    const zipBuffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', zipBuffer.length.toString());
    res.setHeader('X-Revision', `${cleanRev}-${seqStr}`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Revision');

    return res.end(zipBuffer);
  } catch (err) {
    console.error('Export source error:', err);
    return res.status(500).json({ success: false, error: 'ไม่สามารถสร้างไฟล์ ZIP ได้' });
  }
});

// GET /api/download-single-file?path=src/services/menuService.ts
app.get('/api/download-single-file', (req, res) => {
  try {
    const rawPath = (req.query.path as string) || '';
    if (!rawPath) {
      return res.status(400).json({ error: 'Path is required' });
    }

    // Security check: only allow files inside workspace and exclude sensitive files
    const normalized = path.normalize(rawPath).replace(/^(\.\.[\/\\])+/, '');
    const allowedPrefixes = ['src/', 'public/', 'package.json', 'vercel.json', 'index.html', 'vite.config.ts'];
    const isAllowed = allowedPrefixes.some((prefix) => normalized.startsWith(prefix) || normalized === prefix);

    if (!isAllowed) {
      return res.status(403).json({ error: 'Access denied to this file path' });
    }

    const fullPath = path.resolve(process.cwd(), normalized);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      return res.status(404).json({ error: 'File not found' });
    }

    const filename = path.basename(fullPath);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.sendFile(fullPath);
  } catch (err) {
    console.error('Single file download error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/notify/line - Proxy LINE Notify requests avoiding browser CORS
app.post('/api/notify/line', async (req, res) => {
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
        'Authorization': `Bearer ${token.trim()}`,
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

// POST /api/notify/line-oa - Official LINE Messaging API Push (Direct to LINE OA / Admin / Group)
app.post('/api/notify/line-oa', async (req, res) => {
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
        'Authorization': `Bearer ${cleanToken}`,
      },
      body: JSON.stringify({
        to: cleanTo,
        messages: [
          {
            type: 'text',
            text: message,
          },
        ],
      }),
    });

    const data = (await lineResponse.json().catch(() => ({}))) as Record<string, unknown>;
    if (lineResponse.ok) {
      return res.json({ success: true, status: lineResponse.status, data });
    }

    const details = Array.isArray(data.details) && data.details[0] && typeof data.details[0].message === 'string'
      ? data.details[0].message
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

// POST /api/notify/webhook - Proxy generic Webhook (Discord, Make, Zapier, n8n, etc.)
app.post('/api/notify/webhook', async (req, res) => {
  try {
    const { webhookUrl, message, payload } = req.body || {};
    if (!webhookUrl || typeof webhookUrl !== 'string' || !webhookUrl.trim()) {
      return res.status(400).json({ success: false, error: 'Webhook URL is required' });
    }

    const bodyPayload = payload || {
      content: message,
      text: message,
      message,
      timestamp: new Date().toISOString(),
    };

    const webhookResponse = await fetch(webhookUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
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

// ============================================================
// Payment Gateway & Thai PromptPay QR API Routes (/api/payments/*)
// Private API keys stay strictly in server-side process.env.
// ============================================================

interface GatewayPaymentSession {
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

function isValidAdminBearer(req: express.Request): boolean {
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace('Bearer ', '').trim();
  if (!token || !activeSessions.has(token)) return false;
  const createdAt = activeSessions.get(token)!;
  if (Date.now() - createdAt > SESSION_TTL_MS) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

function isSafeHttpsEndpoint(rawUrl: string): boolean {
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
  const parts = [tlv('00', '01'), tlv('01', hasAmount ? '12' : '11'), tlv('29', merchantInfo), tlv('58', 'TH'), tlv('53', '764')];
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

function getGatewayEnvStatus() {
  const omiseSecret = (process.env.OMISE_SECRET_KEY || '').trim();
  const slipOkUrl = (process.env.SLIPOK_API_URL || '').trim();
  const slipOkKey = (process.env.SLIPOK_API_KEY || '').trim();
  const thunderKey = (process.env.THUNDER_API_KEY || '').trim();
  const webhookSecret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

  const omiseConfigured = Boolean(omiseSecret);
  const isOmiseTestMode = omiseSecret.startsWith('skey_test_');
  const slipOkConfigured = Boolean(slipOkUrl && slipOkKey && isSafeHttpsEndpoint(slipOkUrl));
  const thunderConfigured = Boolean(thunderKey);
  const slipVerifyProvider = slipOkConfigured ? 'slipok' : thunderConfigured ? 'thunder' : null;

  return {
    omiseConfigured,
    isOmiseTestMode,
    slipVerifyConfigured: Boolean(slipVerifyProvider),
    slipVerifyProvider,
    webhookConfigured: Boolean(webhookSecret) || omiseConfigured,
    webhookEndpointPath: '/api/payments/webhook',
  };
}

// GET /api/payments/gateway-config (non-secret status only)
app.get('/api/payments/gateway-config', (_req, res) => {
  return res.json({
    success: true,
    ...getGatewayEnvStatus(),
  });
});

// POST /api/payments/create-qr
app.post('/api/payments/create-qr', async (req, res) => {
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

    // Return existing unpaid session if same order, amount & lockAmount setting already created within 10 mins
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

      const originHeader = typeof req.headers.origin === 'string' && isSafeHttpsEndpoint(req.headers.origin)
        ? req.headers.origin
        : (process.env.APP_URL && isSafeHttpsEndpoint(process.env.APP_URL) ? process.env.APP_URL : 'https://localhost');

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

    // Standard EMVCo Thai PromptPay QR payload (open-amount by default so customer enters transfer amount themselves)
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
app.get('/api/payments/check-status', async (req, res) => {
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
            existing.paidAt = typeof chargeData.paid_at === 'string' ? chargeData.paid_at : new Date().toISOString();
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

// POST /api/payments/webhook - Receive Omise charge.complete or secret-verified gateway webhook
app.post('/api/payments/webhook', async (req, res) => {
  try {
    const body = (req.body || {}) as Record<string, any>;
    const omiseSecret = (process.env.OMISE_SECRET_KEY || '').trim();
    const webhookSecret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();

    // 1. Omise webhook event verification (always re-fetch authoritative charge from Omise API)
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

    // 2. Generic signed webhook (fail-closed if PAYMENT_WEBHOOK_SECRET is not configured)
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
app.post('/api/payments/verify-slip', async (req, res) => {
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

    const slipOkUrl = (process.env.SLIPOK_API_URL || '').trim();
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
        return res.status(400).json({
          success: false,
          error: result.message || 'ตรวจสอบสลิปไม่ผ่าน กรุณาตรวจสอบยอดหรือรูปสลิปอีกครั้ง',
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
      error: 'ยังไม่ได้ตั้งค่า API Key สำหรับตรวจสลิปอัตโนมัติ (SLIPOK_API_KEY หรือ THUNDER_API_KEY)',
    });
  } catch (err) {
    console.error('Verify slip error:', err);
    return res.status(500).json({ success: false, error: 'เกิดข้อผิดพลาดในการตรวจสอบสลิป' });
  }
});

// POST /api/payments/test-confirm - Admin-authenticated gateway simulator for testing QR -> Voice Alert flow
app.post('/api/payments/test-confirm', async (req, res) => {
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

async function main() {
  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(process.cwd(), 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(process.cwd(), 'dist', 'index.html'));
    });

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Backend server running on http://0.0.0.0:${PORT}`);
    });
    return;
  }

  let viteMiddlewares: express.RequestHandler | null = null;
  const viteReadyPromise = createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  }).then((vite) => {
    viteMiddlewares = vite.middlewares;
    console.log('Vite dev middleware ready');
    return vite;
  });

  app.use(async (req, res, next) => {
    if (!viteMiddlewares) {
      try {
        await viteReadyPromise;
      } catch (err) {
        return next(err);
      }
    }
    if (viteMiddlewares) {
      return viteMiddlewares(req, res, next);
    }
    return next();
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Backend server running on http://0.0.0.0:${PORT}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

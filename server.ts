import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import JSZip from 'jszip';
import { registerSharedApiRoutes } from './api/_apiRoutes.js';

const app = express();
app.set('trust proxy', 1);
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

// Admin session, notification proxy, and payment routes are registered via registerSharedApiRoutes(app)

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

      const apiPath = path.resolve(rootDir, 'api');
      if (fs.existsSync(apiPath)) {
        addPatchSrcRecursively(apiPath, 'api');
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
    const allowedPrefixes = ['src/', 'api/', 'public/', 'package.json', 'vercel.json', 'index.html', 'vite.config.ts'];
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

// Shared admin auth, notification proxy, and payment gateway routes (/api/admin/*, /api/notify/*, /api/payments/*)
registerSharedApiRoutes(app);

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

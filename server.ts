import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import crypto from 'crypto';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import QRCode from 'qrcode';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

// Boot the REAL Neara WhatsApp Bot CommonJS engine (otak.js -> Neara.js -> PluginManager -> DB)
const BOT_ROOT = path.resolve(__dirname, 'whatsapp-bot');
const otak = require(path.join(BOT_ROOT, 'otak.js'));
const core = otak.initializeCore({ startAutomation: true, silentLogs: false });
const { db, pluginManager, settings, config, logger, handleMessage } = core;

let cachedQrRaw: string | null = null;
let cachedQrDataUrl: string | null = null;

async function buildWhatsAppPayload() {
  const snap = otak.getConnectionSnapshot();
  if (snap.qr && snap.qr !== cachedQrRaw) {
    try {
      cachedQrRaw = snap.qr;
      cachedQrDataUrl = await QRCode.toDataURL(snap.qr, {
        width: 280,
        margin: 2,
        color: { dark: '#0F172A', light: '#FFFFFF' },
      });
    } catch {
      cachedQrDataUrl = null;
    }
  } else if (!snap.qr) {
    cachedQrRaw = null;
    cachedQrDataUrl = null;
  }

  return {
    ...snap,
    qrDataUrl: cachedQrDataUrl,
    uptimeSec: Math.floor(process.uptime()),
    memoryMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
    nodeVersion: process.version,
  };
}

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '6mb' }));

const QRIS_DIR = path.resolve(BOT_ROOT, 'database', 'qris');

function ensureQrisDir() {
  if (!fs.existsSync(QRIS_DIR)) {
    fs.mkdirSync(QRIS_DIR, { recursive: true });
  }
}

function resolveConfinedQrisFile(fileName: string): string {
  ensureQrisDir();
  const safe = path.basename(String(fileName || ''));
  const resolved = path.resolve(QRIS_DIR, safe);
  if (!resolved.startsWith(QRIS_DIR + path.sep)) {
    throw new Error('Akses file QRIS ditolak.');
  }
  return resolved;
}

function getQrisWithPreviews() {
  const list = db.read('qris') as Array<{
    id: string;
    name: string;
    description?: string;
    imageFile?: string | null;
    imageUrl?: string | null;
    mimeType?: string;
    isPrimary?: boolean;
    addedBy?: string;
    createdAt?: string;
  }>;
  return list.map((q) => {
    let previewUrl: string | null = q.imageUrl || null;
    if (q.imageFile) {
      try {
        const target = resolveConfinedQrisFile(q.imageFile);
        if (fs.existsSync(target) && fs.statSync(target).isFile()) {
          const buf = fs.readFileSync(target);
          previewUrl = `data:${q.mimeType || 'image/png'};base64,${buf.toString('base64')}`;
        }
      } catch {
        previewUrl = q.imageUrl || null;
      }
    }
    return { ...q, previewUrl };
  });
}

// Shared server-side Gemini client (only called server-side when GEMINI_API_KEY is present)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ALLOWED_AI_MODELS = new Set(['gemini-helium', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
const MINIMAL_THINKING_MODELS = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);
const ALLOWED_THINKING_LEVELS = new Set(['minimal', 'low', 'medium', 'high']);
const ALLOWED_PERSONA_PRESETS = new Set(['friendly', 'professional', 'concise', 'custom']);

async function runAiPrompt({
  prompt,
  systemInstruction,
  model,
  thinkingLevel,
}: {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  thinkingLevel?: string;
}): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'Layanan Neara AI belum aktif karena GEMINI_API_KEY belum tersedia di Settings > Secrets.'
    );
  }
  const chosenModel = model && ALLOWED_AI_MODELS.has(model) ? model : 'gemini-helium';
  let chosenThinking =
    thinkingLevel && ALLOWED_THINKING_LEVELS.has(thinkingLevel) ? thinkingLevel : 'low';
  if (chosenThinking === 'minimal' && !MINIMAL_THINKING_MODELS.has(chosenModel)) {
    chosenThinking = 'low';
  }
  const interaction = await ai.interactions.create({
    model: chosenModel,
    input: prompt,
    system_instruction: systemInstruction || config.ai.systemInstruction,
    generation_config: {
      thinking_level: chosenThinking as 'minimal' | 'low' | 'medium' | 'high',
    },
    store: false,
  });
  return interaction.output_text || 'Maaf, Neara belum dapat menyusun jawaban teks saat ini.';
}

function buildStatePayload() {
  const botSettings = db.getSettings();
  const products = db.read('products');
  const orders = db.read('orders');
  const transactions = db.read('transactions');
  const users = db.read('users');
  const groups = db.read('groups');
  const owners = db.read('owners');
  const premium = db.read('premium');
  const reminders = db.read('reminders');
  const promotions = db.read('promotions');
  const vouchers = db.read('vouchers');
  const faq = db.read('faq');
  const qris = getQrisWithPreviews();
  const plugins = pluginManager.list();

  const verifiedRevenue = transactions
    .filter((t: { paymentStatus?: string }) => t.paymentStatus === 'Lunas')
    .reduce((sum: number, t: { amount?: number }) => sum + Number(t.amount || 0), 0);
  const pendingOrdersCount = orders.filter(
    (o: { paymentStatus?: string }) => o.paymentStatus === 'Belum Dibayar'
  ).length;

  return {
    identity: {
      botName: settings.botName,
      tagline: settings.tagline,
      version: settings.version,
      owner: settings.owner,
      business: settings.business,
    },
    botSettings,
    summary: {
      totalProducts: products.length,
      totalOrders: orders.length,
      pendingOrders: pendingOrdersCount,
      verifiedRevenue,
      totalTransactions: transactions.length,
      paidTransactions: transactions.filter((t: { paymentStatus?: string }) => t.paymentStatus === 'Lunas').length,
      totalUsers: users.length,
      totalGroups: groups.length,
      totalOwners: owners.length,
      totalPremium: premium.length,
      activePlugins: plugins.filter((p: { enabled: boolean }) => p.enabled).length,
      totalPlugins: plugins.length,
      totalCommands: botSettings.stats?.totalCommands || 0,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      paymentGatewayConfigured: Boolean(process.env.PAYMENT_GATEWAY_SERVER_KEY),
    },
    data: {
      products,
      orders,
      transactions,
      users,
      groups,
      owners,
      premium,
      reminders,
      promotions,
      vouchers,
      faq,
      qris,
      plugins,
      logs: logger.getRecent(40),
    },
  };
}

const EXCLUDED_DIRS = new Set(['node_modules', '.git', '.backups', 'sessions', 'temp']);

function listFilesRecursive(baseDir: string, currentDir = baseDir): Array<{ path: string; size: number; dir: string }> {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const results: Array<{ path: string; size: number; dir: string }> = [];
  for (const entry of entries) {
    if (EXCLUDED_DIRS.has(entry.name)) {
      continue;
    }
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(baseDir, full));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      if (rel.endsWith('.tmp')) continue;
      try {
        const stat = fs.statSync(full);
        results.push({
          path: rel,
          size: stat.size,
          dir: path.dirname(rel).replace(/^\.$/, 'root'),
        });
      } catch {
        // Skip files deleted mid-scan
      }
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function resolveConfinedBotFile(relativePath: string): string {
  const normalized = String(relativePath || '').replace(/^\/+/, '');
  const resolved = path.resolve(BOT_ROOT, normalized);
  if (!resolved.startsWith(BOT_ROOT + path.sep)) {
    throw new Error('Akses file di luar direktori whatsapp-bot/ ditolak.');
  }
  if (normalized.startsWith('.backups/') || normalized === '.backups') {
    throw new Error('Direktori backup internal tidak dapat diakses langsung.');
  }
  return resolved;
}

const BACKUPS_ROOT = path.resolve(BOT_ROOT, '.backups');
const MAX_BACKUPS_PER_FILE = 15;
const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.mp4', '.mp3', '.wav', '.ogg', '.zip', '.pdf', '.ttf', '.otf', '.woff', '.woff2',
]);

function isEditableTextFile(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, '/');
  if (normalized.startsWith('sessions/') || normalized.startsWith('.backups/') || normalized.startsWith('node_modules/')) {
    return false;
  }
  const ext = path.extname(normalized).toLowerCase();
  return !BINARY_EXTENSIONS.has(ext);
}

function getFileBackupDir(relPath: string): string {
  const hash = crypto.createHash('sha256').update(relPath.replace(/\\/g, '/')).digest('hex').slice(0, 16);
  const dir = path.join(BACKUPS_ROOT, hash);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

interface BackupMeta {
  id: string;
  createdAt: string;
  size: number;
  note: string;
}

function readBackupIndex(relPath: string): BackupMeta[] {
  const dir = getFileBackupDir(relPath);
  const idxPath = path.join(dir, 'index.json');
  if (!fs.existsSync(idxPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveFileBackup(relPath: string, content: string, note = 'Sebelum disimpan'): BackupMeta {
  const dir = getFileBackupDir(relPath);
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const bakFile = path.join(dir, `${id}.bak`);
  fs.writeFileSync(bakFile, content, 'utf8');

  const meta: BackupMeta = {
    id,
    createdAt: new Date().toISOString(),
    size: Buffer.byteLength(content, 'utf8'),
    note,
  };

  const index = [meta, ...readBackupIndex(relPath)];
  const trimmed = index.slice(0, MAX_BACKUPS_PER_FILE);
  const dropped = index.slice(MAX_BACKUPS_PER_FILE);
  for (const old of dropped) {
    const oldPath = path.join(dir, `${old.id}.bak`);
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(trimmed, null, 2), 'utf8');
  return meta;
}

function validateTextFileSyntax(relPath: string, content: string): { valid: boolean; error?: string; line?: number } {
  const ext = path.extname(relPath).toLowerCase();
  try {
    if (ext === '.js' || ext === '.cjs') {
      // Syntax-only check via vm.Script (never executes the script)
      new vm.Script(content, { filename: relPath });
    } else if (ext === '.json') {
      JSON.parse(content);
    }
    return { valid: true };
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error && err.stack ? err.stack : '';
    const lineMatch = stack.match(new RegExp(`${relPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:(\\d+)`));
    return {
      valid: false,
      error: raw,
      line: lineMatch ? Number(lineMatch[1]) : undefined,
    };
  }
}

function writeFileAtomic(targetPath: string, content: string) {
  const tmpPath = `${targetPath}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

// ---- API Routes ----
app.get('/api/state', (_req: Request, res: Response) => {
  try {
    res.json(buildStatePayload());
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal membaca status bot.';
    res.status(500).json({ error: message });
  }
});

// Panel Neara — Native WhatsApp Connection & Process Controls
app.get('/api/whatsapp/status', async (_req: Request, res: Response) => {
  try {
    const whatsapp = await buildWhatsAppPayload();
    res.json({
      whatsapp,
      logs: logger.getRecent(50),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal membaca status WhatsApp.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/whatsapp/start', async (req: Request, res: Response) => {
  try {
    const method = req.body?.method === 'pairing' ? 'pairing' : 'qr';
    const rawNumber = String(req.body?.pairingNumber || '').replace(/[^0-9]/g, '');
    const normalizedNumber = rawNumber.startsWith('0') ? '62' + rawNumber.slice(1) : rawNumber;

    if (method === 'pairing' && (normalizedNumber.length < 8 || normalizedNumber.length > 15)) {
      res.status(400).json({
        error: 'Nomor WhatsApp untuk Pairing Code tidak valid. Gunakan format 628xxxxxxxxxx.',
      });
      return;
    }

    // Start asynchronously so the request responds immediately while QR/Pairing arrives
    otak
      .startWhatsAppBot({
        method,
        pairingNumber: method === 'pairing' ? normalizedNumber : undefined,
        aiClient: runAiPrompt,
        listeners: {
          onStatus: () => {},
          onQR: () => {},
          onPairingCode: () => {},
        },
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        logger.error('WA', `Gagal memulai sesi WhatsApp: ${msg}`);
      });

    // Brief wait so fast errors or immediate state changes are reflected
    await new Promise((resolve) => setTimeout(resolve, 400));
    const whatsapp = await buildWhatsAppPayload();
    res.json({ whatsapp, logs: logger.getRecent(50) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menjalankan koneksi WhatsApp.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/whatsapp/stop', async (_req: Request, res: Response) => {
  try {
    await otak.stopWhatsAppBot();
    const whatsapp = await buildWhatsAppPayload();
    res.json({ whatsapp, logs: logger.getRecent(50) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menghentikan koneksi WhatsApp.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/whatsapp/reset', async (_req: Request, res: Response) => {
  try {
    await otak.resetSession();
    const whatsapp = await buildWhatsAppPayload();
    res.json({ whatsapp, logs: logger.getRecent(50) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menghapus sesi WhatsApp.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/command', async (req: Request, res: Response) => {
  try {
    const message = String(req.body?.message || '').trim();
    const senderNumber = String(req.body?.senderNumber || settings.owner.number).trim();
    const senderName = String(req.body?.senderName || '').trim();
    const isGroup = Boolean(req.body?.isGroup);
    const isGroupAdmin = Boolean(req.body?.isGroupAdmin);

    if (!message) {
      res.status(400).json({ error: 'Pesan atau command tidak boleh kosong.' });
      return;
    }

    const result = await handleMessage(message, {
      senderNumber,
      senderName: senderName || undefined,
      chatId: isGroup ? '120363000000000001@g.us' : `${senderNumber}@s.whatsapp.net`,
      isGroup,
      isGroupAdmin,
      aiClient: runAiPrompt,
      silentSend: true,
    });

    res.json({
      result,
      state: buildStatePayload(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memproses command.';
    res.status(500).json({ error: message });
  }
});

// Plugin Management API
app.post('/api/plugins/:name/toggle', (req: Request, res: Response) => {
  try {
    const name = String(req.params.name || '');
    const enabled = Boolean(req.body?.enabled);
    const updated = pluginManager.setEnabled(name, enabled);
    res.json({ plugin: updated, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal mengubah status plugin.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/plugins/:name/reload', (req: Request, res: Response) => {
  try {
    const name = String(req.params.name || 'all');
    const result = pluginManager.reload(name);
    res.json({ result, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat ulang plugin.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/plugins/:name/source', (req: Request, res: Response) => {
  try {
    const name = String(req.params.name || '');
    const data = pluginManager.getSource(name);
    res.json(data);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Plugin tidak ditemukan.';
    res.status(404).json({ error: message });
  }
});

app.post('/api/plugins/install', (req: Request, res: Response) => {
  try {
    const category = String(req.body?.category || 'custom');
    const filename = String(req.body?.filename || '');
    const sourceCode = String(req.body?.sourceCode || '');
    const installed = pluginManager.install(category, filename, sourceCode);
    res.json({ plugin: installed, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memasang plugin.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/plugins/:name', (req: Request, res: Response) => {
  try {
    const name = String(req.params.name || '');
    const removed = pluginManager.remove(name);
    res.json({ removed, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menghapus plugin.';
    res.status(400).json({ error: message });
  }
});

// Direct Business Management APIs (wired through real Neara.js plugins or DB)
app.post('/api/products', async (req: Request, res: Response) => {
  try {
    const id = String(req.body?.id || '').trim();
    const name = String(req.body?.name || '').trim();
    const price = Number(req.body?.price);
    const stock = Number(req.body?.stock ?? 10);
    const category = String(req.body?.category || 'Hosting').trim();
    const description = String(req.body?.description || '').trim();
    const cmd = `.addproduct ${id}|${name}|${price}|${stock}|${category}|${description}`;
    const result = await handleMessage(cmd, {
      senderNumber: settings.owner.number,
      senderName: settings.owner.name,
      silentSend: true,
    });
    if (result.meta?.error) {
      res.status(400).json({ error: result.reply });
      return;
    }
    res.json({ result, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menambah produk.';
    res.status(400).json({ error: message });
  }
});

app.patch('/api/products/:id', (req: Request, res: Response) => {
  try {
    const prodId = String(req.params.id || '').toLowerCase();
    const products = db.read('products');
    const idx = products.findIndex((p: { id: string }) => p.id.toLowerCase() === prodId);
    if (idx === -1) {
      res.status(404).json({ error: 'Produk tidak ditemukan.' });
      return;
    }
    const current = products[idx];
    if (req.body?.name !== undefined) current.name = String(req.body.name).trim();
    if (req.body?.price !== undefined) current.price = Math.max(0, Math.round(Number(req.body.price) || 0));
    if (req.body?.stock !== undefined) current.stock = Math.max(0, Math.round(Number(req.body.stock) || 0));
    if (req.body?.discountPercent !== undefined) {
      current.discountPercent = Math.min(95, Math.max(0, Math.round(Number(req.body.discountPercent) || 0)));
    }
    if (req.body?.category !== undefined) current.category = String(req.body.category).trim();
    if (req.body?.description !== undefined) current.description = String(req.body.description).trim();
    current.updatedAt = new Date().toISOString();
    products[idx] = current;
    db.write('products', products);
    res.json({ product: current, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui produk.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/products/:id', async (req: Request, res: Response) => {
  try {
    const prodId = String(req.params.id || '').trim();
    const result = await handleMessage(`.delproduct ${prodId}`, {
      senderNumber: settings.owner.number,
      senderName: settings.owner.name,
      silentSend: true,
    });
    res.json({ result, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menghapus produk.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/orders/:id/confirm', async (req: Request, res: Response) => {
  try {
    const orderId = String(req.params.id || '').trim();
    const ref = String(req.body?.reference || '').trim();
    const result = await handleMessage(`.confirmtx ${orderId}|${ref}`, {
      senderNumber: settings.owner.number,
      senderName: settings.owner.name,
      silentSend: true,
    });
    res.json({ result, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/orders/:id/status', (req: Request, res: Response) => {
  try {
    const orderId = String(req.params.id || '').toUpperCase();
    const nextStatus = String(req.body?.status || '').trim();
    const allowed = ['Menunggu Pembayaran', 'Diproses', 'Selesai', 'Dibatalkan'];
    if (!allowed.includes(nextStatus)) {
      res.status(400).json({ error: 'Status pesanan tidak valid.' });
      return;
    }
    const orders = db.read('orders');
    const idx = orders.findIndex((o: { id: string }) => o.id.toUpperCase() === orderId);
    if (idx === -1) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    orders[idx].status = nextStatus;
    orders[idx].updatedAt = new Date().toISOString();
    db.write('orders', orders);
    res.json({ order: orders[idx], state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.';
    res.status(400).json({ error: message });
  }
});

// Owners API (strict Main Owner protection)
app.post('/api/owners', (req: Request, res: Response) => {
  try {
    const added = db.addOwner({
      number: req.body?.number,
      name: req.body?.name,
      role: req.body?.role || 'Administrator',
      addedBy: settings.owner.number,
    });
    res.json({ owner: added, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menambahkan owner.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/owners/:number', (req: Request, res: Response) => {
  try {
    const removed = db.removeOwner(String(req.params.number || ''));
    res.json({ removed, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Owner tidak dapat dihapus.';
    res.status(403).json({ error: message });
  }
});

// Project Settings API
app.patch('/api/settings', (req: Request, res: Response) => {
  try {
    const patch: Record<string, unknown> = {};
    if (req.body?.prefix !== undefined) {
      const p = String(req.body.prefix).trim();
      if (p.length >= 1 && p.length <= 2) patch.prefix = p;
    }
    if (req.body?.mode === 'public' || req.body?.mode === 'self') {
      patch.mode = req.body.mode;
    }
    if (typeof req.body?.autoRead === 'boolean') {
      patch.autoRead = req.body.autoRead;
    }
    if (typeof req.body?.autoReplyFaq === 'boolean') {
      patch.autoReplyFaq = req.body.autoReplyFaq;
    }
    if (typeof req.body?.antiSpam === 'boolean') {
      patch.antiSpam = req.body.antiSpam;
    }
    if (typeof req.body?.handleSelfMessages === 'boolean') {
      patch.handleSelfMessages = req.body.handleSelfMessages;
    }
    if (typeof req.body?.stickerPackname === 'string' && req.body.stickerPackname.trim()) {
      patch.stickerPackname = req.body.stickerPackname.trim().slice(0, 64);
    }
    if (typeof req.body?.stickerAuthor === 'string' && req.body.stickerAuthor.trim()) {
      patch.stickerAuthor = req.body.stickerAuthor.trim().slice(0, 64);
    }
    if (typeof req.body?.welcomeMessage === 'string') {
      patch.welcomeMessage = req.body.welcomeMessage.trim().slice(0, 600);
    }
    if (req.body?.ai && typeof req.body.ai === 'object') {
      const incoming = req.body.ai as Record<string, unknown>;
      const aiPatch: Record<string, unknown> = {
        updatedAt: new Date().toISOString(),
      };
      if (typeof incoming.enabled === 'boolean') {
        aiPatch.enabled = incoming.enabled;
      }
      if (typeof incoming.displayName === 'string' && incoming.displayName.trim()) {
        aiPatch.displayName = incoming.displayName.trim().slice(0, 32);
      }
      if (typeof incoming.model === 'string' && ALLOWED_AI_MODELS.has(incoming.model)) {
        aiPatch.model = incoming.model;
      }
      if (typeof incoming.thinkingLevel === 'string' && ALLOWED_THINKING_LEVELS.has(incoming.thinkingLevel)) {
        aiPatch.thinkingLevel = incoming.thinkingLevel;
      }
      if (typeof incoming.personaPreset === 'string' && ALLOWED_PERSONA_PRESETS.has(incoming.personaPreset)) {
        aiPatch.personaPreset = incoming.personaPreset;
      }
      if (typeof incoming.systemInstruction === 'string') {
        aiPatch.systemInstruction = incoming.systemInstruction.trim().slice(0, 1200);
      }
      const nextModel = String(aiPatch.model || db.getSettings().ai?.model || 'gemini-helium');
      if (aiPatch.thinkingLevel === 'minimal' && !MINIMAL_THINKING_MODELS.has(nextModel)) {
        aiPatch.thinkingLevel = 'low';
      }
      patch.ai = aiPatch;
    }
    db.updateSettings(patch);
    res.json({ state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.';
    res.status(400).json({ error: message });
  }
});

// Live Neara AI quick-test endpoint (runs server-side using current dashboard settings)
app.post('/api/ai/test', async (req: Request, res: Response) => {
  try {
    const prompt = String(req.body?.prompt || 'Halo, perkenalkan dirimu secara singkat!').trim().slice(0, 800);
    if (!prompt) {
      res.status(400).json({ error: 'Pertanyaan uji tidak boleh kosong.' });
      return;
    }
    const aiPlugin = require(path.join(BOT_ROOT, 'plugins', 'productivity', 'ai.js'));
    const aiCfg = aiPlugin.resolveAiSettings(db);
    if (!aiCfg.enabled) {
      res.status(400).json({ error: `${aiCfg.displayName} AI sedang nonaktif. Aktifkan terlebih dahulu.` });
      return;
    }
    const startedAt = Date.now();
    const reply = await runAiPrompt({
      prompt,
      systemInstruction: aiCfg.systemInstruction,
      model: aiCfg.model,
      thinkingLevel: aiCfg.thinkingLevel,
    });
    const latencyMs = Date.now() - startedAt;
    db.updateSettings({
      ai: {
        totalRequests: aiCfg.totalRequests + 1,
        lastUsedAt: new Date().toISOString(),
        lastModel: aiCfg.model,
        lastLatencyMs: latencyMs,
        lastStatus: 'ok',
      },
    });
    res.json({
      reply,
      displayName: aiCfg.displayName,
      model: aiCfg.model,
      thinkingLevel: aiCfg.thinkingLevel,
      latencyMs,
      state: buildStatePayload(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menghubungi layanan Neara AI.';
    db.updateSettings({
      ai: {
        lastUsedAt: new Date().toISOString(),
        lastStatus: 'error',
      },
    });
    res.status(502).json({ error: message, state: buildStatePayload() });
  }
});

// Multi-QRIS Management API
app.post('/api/qris', (req: Request, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    const description = String(req.body?.description || 'Scan QRIS untuk pembayaran resmi').trim();
    const imageDataUrl = typeof req.body?.imageDataUrl === 'string' ? req.body.imageDataUrl.trim() : '';
    const imageUrlRaw = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';

    if (!name) {
      res.status(400).json({ error: 'Nama QRIS wajib diisi.' });
      return;
    }

    const id = `qris-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    let imageFile: string | null = null;
    let imageUrl: string | null = null;
    let mimeType = 'image/png';

    if (imageDataUrl) {
      const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Format gambar harus PNG, JPG, atau WEBP.' });
        return;
      }
      mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
      const ext = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
      const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
      if (buffer.length > 4 * 1024 * 1024) {
        res.status(400).json({ error: 'Ukuran gambar QRIS maksimal 4 MB.' });
        return;
      }
      ensureQrisDir();
      imageFile = `${id}.${ext}`;
      fs.writeFileSync(resolveConfinedQrisFile(imageFile), buffer);
    } else if (imageUrlRaw) {
      let parsed: URL;
      try {
        parsed = new URL(imageUrlRaw);
      } catch {
        res.status(400).json({ error: 'URL gambar QRIS tidak valid.' });
        return;
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        res.status(400).json({ error: 'URL gambar QRIS harus menggunakan http:// atau https://.' });
        return;
      }
      imageUrl = parsed.toString();
    } else {
      res.status(400).json({ error: 'Upload file gambar QRIS atau isi URL gambar terlebih dahulu.' });
      return;
    }

    const qrisList = db.read('qris');
    const isFirst = qrisList.length === 0;
    const entry = {
      id,
      name,
      description,
      imageFile,
      imageUrl,
      mimeType,
      isPrimary: isFirst,
      addedBy: settings.owner.number,
      createdAt: new Date().toISOString(),
    };
    qrisList.push(entry);
    db.write('qris', qrisList);

    res.json({ qris: entry, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menambahkan QRIS.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/qris/:id/primary', (req: Request, res: Response) => {
  try {
    const targetId = String(req.params.id || '').toLowerCase();
    const qrisList = db.read('qris');
    const found = qrisList.find((q: { id: string }) => q.id.toLowerCase() === targetId);
    if (!found) {
      res.status(404).json({ error: 'QRIS tidak ditemukan.' });
      return;
    }
    for (const q of qrisList) {
      q.isPrimary = q.id.toLowerCase() === targetId;
    }
    db.write('qris', qrisList);
    res.json({ qris: found, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal mengatur QRIS utama.';
    res.status(400).json({ error: message });
  }
});

app.delete('/api/qris/:id', (req: Request, res: Response) => {
  try {
    const targetId = String(req.params.id || '').toLowerCase();
    const qrisList = db.read('qris');
    const target = qrisList.find((q: { id: string }) => q.id.toLowerCase() === targetId);
    if (!target) {
      res.status(404).json({ error: 'QRIS tidak ditemukan.' });
      return;
    }
    if (target.imageFile) {
      try {
        const filePath = resolveConfinedQrisFile(target.imageFile);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // ignore missing file
      }
    }
    const remaining = qrisList.filter((q: { id: string }) => q.id.toLowerCase() !== targetId);
    if (target.isPrimary && remaining.length > 0) {
      remaining[0].isPrimary = true;
    }
    db.write('qris', remaining);
    res.json({ removed: target, state: buildStatePayload() });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menghapus QRIS.';
    res.status(400).json({ error: message });
  }
});

// Real File Explorer (confined strictly inside whatsapp-bot/)
app.get('/api/files', (_req: Request, res: Response) => {
  try {
    const files = listFilesRecursive(BOT_ROOT);
    res.json({ root: 'whatsapp-bot', files });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal membaca daftar file.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/files/content', (req: Request, res: Response) => {
  try {
    const relPath = String(req.query.path || '').replace(/^\/+/, '');
    if (!relPath) {
      res.status(400).json({ error: 'Parameter path wajib diisi.' });
      return;
    }
    const target = resolveConfinedBotFile(relPath);
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.status(404).json({ error: 'File tidak ditemukan.' });
      return;
    }
    const editable = isEditableTextFile(relPath);
    const content = editable ? fs.readFileSync(target, 'utf8') : '';
    const backups = editable ? readBackupIndex(relPath) : [];
    res.json({ path: relPath, content, editable, backups });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Akses file ditolak.';
    res.status(403).json({ error: message });
  }
});

app.get('/api/files/history', (req: Request, res: Response) => {
  try {
    const relPath = String(req.query.path || '').replace(/^\/+/, '');
    if (!relPath) {
      res.status(400).json({ error: 'Parameter path wajib diisi.' });
      return;
    }
    resolveConfinedBotFile(relPath);
    res.json({ path: relPath, backups: readBackupIndex(relPath) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal membaca riwayat file.';
    res.status(403).json({ error: message });
  }
});

app.put('/api/files/content', (req: Request, res: Response) => {
  try {
    const relPath = String(req.body?.path || '').replace(/^\/+/, '').replace(/\\/g, '/');
    const content = typeof req.body?.content === 'string' ? req.body.content : null;
    if (!relPath || content === null) {
      res.status(400).json({ error: 'Parameter path dan content wajib diisi.' });
      return;
    }
    if (!isEditableTextFile(relPath)) {
      res.status(403).json({ error: 'File ini tidak dapat diedit melalui editor web.' });
      return;
    }
    const target = resolveConfinedBotFile(relPath);
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.status(404).json({ error: 'File tidak ditemukan.' });
      return;
    }
    if (Buffer.byteLength(content, 'utf8') > 2 * 1024 * 1024) {
      res.status(400).json({ error: 'Ukuran file melebihi batas maksimal 2MB.' });
      return;
    }

    const check = validateTextFileSyntax(relPath, content);
    if (!check.valid) {
      res.status(400).json({
        error: `Error sintaks${check.line ? ` di baris ${check.line}` : ''}: ${check.error}`,
        validationError: true,
        line: check.line || null,
      });
      return;
    }

    const prevContent = fs.readFileSync(target, 'utf8');
    if (prevContent !== content) {
      saveFileBackup(relPath, prevContent, 'Sebelum diedit');
    }

    writeFileAtomic(target, content);

    let reloadedPlugins = false;
    if (relPath.startsWith('plugins/') && relPath.endsWith('.js')) {
      try {
        pluginManager.loadAll();
        reloadedPlugins = true;
      } catch (reloadErr: unknown) {
        // Auto-restore immediately if plugin fails to load at runtime
        writeFileAtomic(target, prevContent);
        pluginManager.loadAll();
        const detail = reloadErr instanceof Error ? reloadErr.message : String(reloadErr);
        res.status(400).json({
          error: `Plugin gagal dimuat (${detail}). File otomatis dikembalikan ke versi sebelumnya.`,
          autoRolledBack: true,
        });
        return;
      }
    }

    logger.info('FILES', `File disimpan: ${relPath}${reloadedPlugins ? ' (plugin dimuat ulang)' : ''}`);
    res.json({
      ok: true,
      path: relPath,
      size: Buffer.byteLength(content, 'utf8'),
      backups: readBackupIndex(relPath),
      reloadedPlugins,
      state: buildStatePayload(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menyimpan file.';
    res.status(400).json({ error: message });
  }
});

app.post('/api/files/rollback', (req: Request, res: Response) => {
  try {
    const relPath = String(req.body?.path || '').replace(/^\/+/, '').replace(/\\/g, '/');
    const backupId = typeof req.body?.backupId === 'string' ? req.body.backupId.trim() : '';
    if (!relPath) {
      res.status(400).json({ error: 'Parameter path wajib diisi.' });
      return;
    }
    if (!isEditableTextFile(relPath)) {
      res.status(403).json({ error: 'File ini tidak dapat dipulihkan.' });
      return;
    }
    const target = resolveConfinedBotFile(relPath);
    const backups = readBackupIndex(relPath);
    if (backups.length === 0) {
      res.status(404).json({ error: 'Belum ada versi backup sebelumnya untuk file ini.' });
      return;
    }
    const chosen = backupId ? backups.find((b) => b.id === backupId) : backups[0];
    if (!chosen || !/^[a-zA-Z0-9-]+$/.test(chosen.id)) {
      res.status(404).json({ error: 'Versi backup yang dipilih tidak ditemukan.' });
      return;
    }
    const backupFile = path.join(getFileBackupDir(relPath), `${chosen.id}.bak`);
    if (!fs.existsSync(backupFile)) {
      res.status(404).json({ error: 'File backup tidak ditemukan di disk.' });
      return;
    }

    const restoredContent = fs.readFileSync(backupFile, 'utf8');
    const currentContent = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
    if (currentContent && currentContent !== restoredContent) {
      saveFileBackup(relPath, currentContent, 'Sebelum rollback');
    }

    writeFileAtomic(target, restoredContent);

    let reloadedPlugins = false;
    if (relPath.startsWith('plugins/') && relPath.endsWith('.js')) {
      pluginManager.loadAll();
      reloadedPlugins = true;
    }

    logger.info('FILES', `Rollback file berhasil: ${relPath} -> ${chosen.id}`);
    res.json({
      ok: true,
      path: relPath,
      restoredFrom: chosen,
      content: restoredContent,
      backups: readBackupIndex(relPath),
      reloadedPlugins,
      state: buildStatePayload(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal mengembalikan file.';
    res.status(400).json({ error: message });
  }
});

// Download entire standalone whatsapp-bot/ project as .zip
app.get('/api/export', async (_req: Request, res: Response) => {
  try {
    const zip = new JSZip();
    const files = listFilesRecursive(BOT_ROOT);
    for (const file of files) {
      const fullPath = resolveConfinedBotFile(file.path);
      zip.file(`whatsapp-bot/${file.path}`, fs.readFileSync(fullPath));
    }
    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="neara-whatsapp-bot.zip"');
    res.send(buffer);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal membuat arsip ZIP.';
    res.status(500).json({ error: message });
  }
});

// Mount Vite middleware in dev, static dist in production
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    logger.info('SERVER', `Neara Bot Control Deck berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server:', err);
  process.exit(1);
});

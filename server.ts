import 'dotenv/config';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Zephyr', 'Charon', 'Fenrir']);
const ALLOWED_STATUSES = new Set(['new', 'preparing', 'served', 'settled']);
const BOOTSTRAPPED_ADMIN_EMAIL = 'prasoonpmohandas@gmail.com';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

// Load Firebase projectId for server-side ID token verification
function loadFirebaseProjectId(): string {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
  } catch {
    return '';
  }
}

const FIREBASE_PROJECT_ID = loadFirebaseProjectId();

// Cached Google public certificates for Firebase ID token verification (zero IAM needed)
let cachedCerts: Record<string, string> = {};
let certsExpiresAtMs = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (Object.keys(cachedCerts).length > 0 && now < certsExpiresAtMs) {
    return cachedCerts;
  }

  const response = await fetch(FIREBASE_CERTS_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Firebase public certs (${response.status})`);
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await response.json()) as Record<string, string>;

  cachedCerts = certs;
  certsExpiresAtMs = now + Math.max(300, maxAgeSec) * 1000;
  return certs;
}

interface VerifiedAdminToken {
  uid: string;
  email: string;
}

async function verifyAdminIdToken(authHeader?: string): Promise<VerifiedAdminToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !FIREBASE_PROJECT_ID) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, signatureB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getFirebasePublicCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const isSignatureValid = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${headerB64}.${payloadB64}`),
      certPem,
      Buffer.from(signatureB64, 'base64url'),
    );
    if (!isSignatureValid) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

    if (
      payload.email_verified !== true ||
      typeof payload.email !== 'string' ||
      payload.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL
    ) {
      return null;
    }

    return { uid: payload.sub, email: payload.email.toLowerCase() };
  } catch {
    return null;
  }
}

interface RelayAddOn {
  id: string;
  label: string;
  price: number;
}

interface RelayOrderItem {
  cartKey: string;
  itemId: string;
  categoryId: string;
  name: string;
  dietary: 'veg' | 'non-veg';
  portion?: 'half' | 'full';
  requiredChoiceLabel?: string;
  addOns: RelayAddOn[];
  unitPrice: number;
  quantity: number;
  isPahadiSpecial?: boolean;
}

interface RelayKitchenOrder {
  id: string;
  orderId: string;
  uid: string;
  billNumber: string;
  customerName: string;
  tableOrRoom: string;
  notes: string;
  items: RelayOrderItem[];
  totalAmount: number;
  itemCount: number;
  hasPahadiSpecial: boolean;
  deliveryMode: 'live' | 'preview';
  kitchenStatus: 'new' | 'preparing' | 'served' | 'settled';
  createdAtMs: number;
}

interface IncomingItem {
  name: string;
  quantity: number;
  portion?: string;
  requiredChoiceLabel?: string;
  addOns?: { label: string }[];
}

interface IncomingOrderPayload {
  billNumber: string;
  customerName: string;
  tableOrRoom?: string;
  notes?: string;
  totalAmount: number;
  hasPahadiSpecial?: boolean;
  kitchenStatus?: string;
  waitingMinutes?: number;
  items: IncomingItem[];
}

// Bounded live kitchen relay store (bridges guest walk-in browsers & admin counter instantaneously)
const MAX_RELAY_ORDERS = 200;
const relayOrders = new Map<string, RelayKitchenOrder>();
const sseAdminClients = new Set<Response>();

// Simple per-IP rate limiter for guest order submission
const orderRateLimit = new Map<string, { count: number; resetAt: number }>();

function checkOrderRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = orderRateLimit.get(ip);
  if (!entry || now > entry.resetAt) {
    orderRateLimit.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

function listRelayOrdersSorted(): RelayKitchenOrder[] {
  return Array.from(relayOrders.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function broadcastToAdmins(eventName: string, payload: unknown): void {
  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseAdminClients) {
    try {
      res.write(serialized);
    } catch {
      sseAdminClients.delete(res);
    }
  }
}

function sanitizeIncomingRelayOrder(body: unknown): RelayKitchenOrder | null {
  if (!body || typeof body !== 'object') return null;
  const raw = body as Record<string, unknown>;
  const rawItems = Array.isArray(raw.items) ? raw.items.slice(0, 30) : [];
  if (rawItems.length === 0) return null;

  const customerName =
    typeof raw.customerName === 'string' ? raw.customerName.trim().slice(0, 100) : '';
  if (!customerName) return null;

  const idPattern = /^[a-zA-Z0-9_-]{4,128}$/;
  const orderId =
    typeof raw.orderId === 'string' && idPattern.test(raw.orderId.trim())
      ? raw.orderId.trim()
      : `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const now = new Date();
  const fallbackBill = `PCS-${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;
  const billNumber =
    typeof raw.billNumber === 'string' && raw.billNumber.trim().length >= 4
      ? raw.billNumber.trim().slice(0, 32)
      : fallbackBill;

  const uid =
    typeof raw.uid === 'string' && idPattern.test(raw.uid.trim())
      ? raw.uid.trim()
      : 'guest_walkin';

  const items: RelayOrderItem[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const it = entry as Record<string, unknown>;
    const name = typeof it.name === 'string' ? it.name.trim().slice(0, 120) : '';
    if (!name) continue;
    const addOnsRaw = Array.isArray(it.addOns) ? it.addOns.slice(0, 6) : [];
    const addOns: RelayAddOn[] = addOnsRaw
      .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
      .map((a) => ({
        id: String(a.id ?? 'addon').slice(0, 64),
        label: String(a.label ?? '').slice(0, 80),
        price: Math.max(0, Math.min(10000, Number(a.price) || 0)),
      }))
      .filter((a) => a.label.length > 0);

    const item: RelayOrderItem = {
      cartKey: String(it.cartKey ?? `${name}::std`).slice(0, 200),
      itemId: String(it.itemId ?? 'item').slice(0, 128),
      categoryId: String(it.categoryId ?? 'cafe').slice(0, 128),
      name,
      dietary: it.dietary === 'non-veg' ? 'non-veg' : 'veg',
      addOns,
      unitPrice: Math.max(0, Math.min(50000, Math.round(Number(it.unitPrice) || 0))),
      quantity: Math.max(1, Math.min(99, Math.round(Number(it.quantity) || 1))),
      isPahadiSpecial: Boolean(it.isPahadiSpecial),
    };
    if (it.portion === 'half' || it.portion === 'full') {
      item.portion = it.portion;
    }
    if (typeof it.requiredChoiceLabel === 'string' && it.requiredChoiceLabel.trim()) {
      item.requiredChoiceLabel = it.requiredChoiceLabel.trim().slice(0, 80);
    }
    items.push(item);
  }

  if (items.length === 0) return null;

  const computedTotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const totalAmount = Math.max(
    0,
    Math.min(100000, Math.round(Number(raw.totalAmount) || computedTotal)),
  );
  const itemCount = Math.max(
    1,
    Math.min(200, items.reduce((sum, i) => sum + i.quantity, 0)),
  );

  return {
    id: orderId,
    orderId,
    uid,
    billNumber,
    customerName,
    tableOrRoom:
      typeof raw.tableOrRoom === 'string' ? raw.tableOrRoom.trim().slice(0, 80) : '',
    notes: typeof raw.notes === 'string' ? raw.notes.trim().slice(0, 300) : '',
    items,
    totalAmount,
    itemCount,
    hasPahadiSpecial: items.some((i) => Boolean(i.isPahadiSpecial)),
    deliveryMode: raw.deliveryMode === 'live' ? 'live' : 'preview',
    kitchenStatus: 'new',
    createdAtMs: Date.now(),
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatOrderFacts(order: IncomingOrderPayload): string {
  const itemsList = (order.items ?? [])
    .slice(0, 20)
    .map((item) => {
      const details: string[] = [];
      if (item.portion) details.push(item.portion);
      if (item.requiredChoiceLabel) details.push(item.requiredChoiceLabel);
      if (Array.isArray(item.addOns) && item.addOns.length > 0) {
        details.push(item.addOns.map((a) => `with ${a.label}`).join(', '));
      }
      const suffix = details.length > 0 ? ` (${details.join(', ')})` : '';
      return `${item.quantity} ${item.name}${suffix}`;
    })
    .join(', ');

  const location = order.tableOrRoom?.trim() || 'Cafe Counter';
  const parts = [
    `Bill ${order.billNumber}`,
    `Guest ${order.customerName}`,
    `Location: ${location}`,
    `Items: ${itemsList}`,
    `Total: ${order.totalAmount} rupees`,
  ];
  if (order.hasPahadiSpecial) {
    parts.push('Includes slow-cooked Pahadi specialty (needs 3 to 4 hours prep)');
  }
  if (order.notes?.trim()) {
    parts.push(`Kitchen note: ${order.notes.trim()}`);
  }
  if (typeof order.waitingMinutes === 'number' && order.waitingMinutes > 0) {
    parts.push(`Waiting for ${order.waitingMinutes} minutes`);
  }
  return parts.join('. ');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public guest/signed-in cafe order dispatch into the live Admin Kitchen queue
  app.post('/api/kitchen/orders', (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkOrderRateLimit(clientIp)) {
      res.status(429).json({ ok: false, error: 'Too many order submissions. Please wait a moment.' });
      return;
    }

    const sanitized = sanitizeIncomingRelayOrder(req.body);
    if (!sanitized) {
      res.status(400).json({ ok: false, error: 'Invalid order payload.' });
      return;
    }

    // Deduplicate if same orderId already exists
    if (!relayOrders.has(sanitized.orderId)) {
      relayOrders.set(sanitized.orderId, sanitized);
      if (relayOrders.size > MAX_RELAY_ORDERS) {
        const oldestKey = relayOrders.keys().next().value;
        if (oldestKey) relayOrders.delete(oldestKey);
      }
      broadcastToAdmins('order_created', sanitized);
    }

    res.status(201).json({
      ok: true,
      orderId: sanitized.orderId,
      billNumber: sanitized.billNumber,
    });
  });

  // Admin-only: fetch current live kitchen orders snapshot
  app.get('/api/kitchen/orders', async (req: Request, res: Response) => {
    const admin = await verifyAdminIdToken(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Admin authorization required.' });
      return;
    }
    res.json({ ok: true, orders: listRelayOrdersSorted() });
  });

  // Admin-only: real-time SSE stream for instant cross-browser order arrival & background alerts
  app.get('/api/kitchen/stream', async (req: Request, res: Response) => {
    const admin = await verifyAdminIdToken(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Admin authorization required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sseAdminClients.add(res);

    // Send initial snapshot immediately
    res.write(`event: snapshot\ndata: ${JSON.stringify(listRelayOrdersSorted())}\n\n`);

    // Keep-alive heartbeat every 20s so proxies & background tabs never drop the stream
    const heartbeat = setInterval(() => {
      try {
        res.write(`event: ping\ndata: ${Date.now()}\n\n`);
      } catch {
        clearInterval(heartbeat);
        sseAdminClients.delete(res);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseAdminClients.delete(res);
    });
  });

  // Admin-only: advance order status in live kitchen relay
  app.patch('/api/kitchen/orders/:orderId', async (req: Request, res: Response) => {
    const admin = await verifyAdminIdToken(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Admin authorization required.' });
      return;
    }

    const orderId = String(req.params.orderId || '').trim();
    const nextStatus =
      req.body && typeof (req.body as { kitchenStatus?: unknown }).kitchenStatus === 'string'
        ? String((req.body as { kitchenStatus: string }).kitchenStatus)
        : '';

    if (!ALLOWED_STATUSES.has(nextStatus)) {
      res.status(400).json({ ok: false, error: 'Invalid kitchenStatus.' });
      return;
    }

    const existing = relayOrders.get(orderId);
    if (!existing) {
      res.json({ ok: true, updated: false });
      return;
    }

    const updated: RelayKitchenOrder = {
      ...existing,
      kitchenStatus: nextStatus as RelayKitchenOrder['kitchenStatus'],
    };
    relayOrders.set(orderId, updated);
    broadcastToAdmins('order_updated', updated);
    res.json({ ok: true, updated: true, order: updated });
  });

  app.post('/api/ai/announce-order', async (req: Request, res: Response) => {
    const admin = await verifyAdminIdToken(req.headers.authorization);
    if (!admin) {
      res.status(403).json({ ok: false, error: 'Admin authorization required for AI voice alerts.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error:
          'Gemini API key is not configured on the server. Using Device Voice fallback.',
      });
      return;
    }

    const body = req.body as {
      mode?: string;
      voiceName?: string;
      orders?: IncomingOrderPayload[];
    };

    const mode =
      body?.mode === 'reminder' || body?.mode === 'briefing' ? body.mode : 'new_order';
    const voiceName =
      typeof body?.voiceName === 'string' && ALLOWED_VOICES.has(body.voiceName)
        ? body.voiceName
        : 'Kore';
    const rawOrders = Array.isArray(body?.orders) ? body.orders.slice(0, 8) : [];

    if (rawOrders.length === 0) {
      res.status(400).json({ ok: false, error: 'At least one order is required to announce.' });
      return;
    }

    const factsBlock = rawOrders.map((o, i) => `Order ${i + 1}: ${formatOrderFacts(o)}`).join('\n');

    const promptByMode =
      mode === 'new_order'
        ? `Write a single warm, crisp spoken kitchen callout announcing this new cafe order at Peaceful Cafe & Stay. Mention the table or room, guest first name, each dish with quantities and customizations, any kitchen note or Pahadi special notice, and the total in rupees. Keep it natural to read aloud, 1 to 2 short sentences, no markdown, no bullet points, no emojis.\n\n${factsBlock}`
        : mode === 'reminder'
          ? `Write a gentle, clear spoken reminder to the Peaceful Cafe kitchen about these open orders that are still waiting to be started. Mention how many orders are waiting, their tables/rooms, key dishes, and wait times. Keep it under 45 words, natural spoken English, no markdown or emojis.\n\n${factsBlock}`
          : `Write a concise spoken kitchen briefing summarizing all currently active orders at Peaceful Cafe & Stay. Highlight newly arrived orders first, then any dishes in preparation, and flag any slow-cooked Pahadi specials. Keep it under 65 words, warm and clear for cafe staff, no markdown or emojis.\n\n${factsBlock}`;

    try {
      // Step 1: Craft natural spoken kitchen callout via gemini-4-hydrogen
      const scriptResponse = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptByMode,
        config: {
          systemInstruction:
            'You are the calm, attentive kitchen voice announcer for Peaceful Cafe & Stay in Shilha Village, Himachal Pradesh. Speak clearly, concisely, and warmly in plain spoken English suitable for text-to-speech.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const spokenScript = (scriptResponse.text ?? '').replace(/\s+/g, ' ').trim();
      if (!spokenScript) {
        res.status(502).json({
          ok: false,
          error: 'AI returned an empty announcement script.',
        });
        return;
      }

      // Step 2: Synthesize crisp WAV speech via gemini-3.8-flash-lite-tts
      const ttsResponse = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: spokenScript,
                speechMetadata: {
                  style: 'Warm, clear, calm hospitality kitchen announcer',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;

      if (!base64Audio) {
        res.status(502).json({
          ok: false,
          script: spokenScript,
          error: 'Voice synthesis returned no audio clip.',
        });
        return;
      }

      res.json({
        ok: true,
        script: spokenScript,
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unexpected Gemini AI error.';
      console.error('Gemini announce-order error:', message);
      res.status(502).json({
        ok: false,
        error: `AI voice service error: ${message}`,
      });
    }
  });

  const httpServer = http.createServer(app);
  const distDir = path.resolve(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (Boolean(process.env.K_SERVICE) && fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: hmrDisabled ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Peaceful Cafe & Stay server running on http://0.0.0.0:${PORT}`);
  });
}

void createServer();

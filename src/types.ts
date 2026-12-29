export interface OwnerRecord {
  name: string;
  number: string;
  status: string;
  role: string;
  protected?: boolean;
  addedBy?: string;
  addedAt?: string;
}

export interface ProductRecord {
  id: string;
  name: string;
  category: string;
  price: number;
  discountPercent: number;
  stock: number;
  description: string;
  active: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderRecord {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  discountAmount: number;
  voucherCode: string | null;
  finalAmount: number;
  customerNumber: string;
  customerName: string;
  notes: string;
  status: string;
  paymentStatus: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  amount: number;
  method: string;
  gatewayRef: string | null;
  paymentStatus: string;
  verifiedBy: string | null;
  verificationSource: string;
  customerNumber: string;
  customerName: string;
  createdAt: string;
  verifiedAt: string | null;
}

export interface UserRecord {
  number: string;
  name: string;
  bio: string;
  balance: number;
  xp: number;
  level: number;
  commandCount: number;
  gameWins: number;
  promoOptIn: boolean;
  joinedAt: string;
  lastSeen: string;
}

export interface GroupRecord {
  id: string;
  name: string;
  welcome: boolean;
  antilink: boolean;
  antispam: boolean;
  muted: boolean;
  createdAt: string;
}

export interface PremiumRecord {
  number: string;
  name: string;
  plan: string;
  addedBy: string;
  addedAt: string;
  expiresAt: string;
}

export interface PromotionRecord {
  id: string;
  title: string;
  description: string;
  productId: string | null;
  discountPercent: number;
  active: boolean;
  createdAt: string;
}

export interface VoucherRecord {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minPurchase: number;
  maxDiscount: number | null;
  maxUsage: number;
  usedCount: number;
  active: boolean;
  expiresAt: string;
}

export interface PluginRecord {
  name: string;
  key: string;
  description: string;
  command: string[];
  alias: string[];
  category: string;
  permission: string;
  commandPermissions?: Record<string, string>;
  enabled: boolean;
  protected: boolean;
  relativePath: string;
  loadedAt: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  level: string;
  scope: string;
  message: string;
}

export interface QrisRecord {
  id: string;
  name: string;
  description: string;
  imageFile: string | null;
  imageUrl: string | null;
  previewUrl: string | null;
  mimeType: string;
  isPrimary: boolean;
  addedBy: string;
  createdAt: string;
}

export interface AiSettings {
  enabled: boolean;
  displayName: string;
  model: 'gemini-helium' | 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  personaPreset: 'friendly' | 'professional' | 'concise' | 'custom';
  systemInstruction: string;
  totalRequests: number;
  lastUsedAt: string | null;
  lastModel: string | null;
  lastLatencyMs: number | null;
  lastStatus: string | null;
  updatedAt: string | null;
}

export interface BotState {
  identity: {
    botName: string;
    tagline: string;
    version: string;
    owner: OwnerRecord;
    business: {
      storeName: string;
      currency: string;
      supportHours: string;
      paymentNote: string;
      officialGateways: string[];
    };
  };
  botSettings: {
    prefix: string;
    mode: 'public' | 'self';
    autoRead: boolean;
    autoReplyFaq: boolean;
    antiSpam: boolean;
    handleSelfMessages?: boolean;
    stickerPackname?: string;
    stickerAuthor?: string;
    welcomeMessage: string;
    ai?: AiSettings;
    disabledPlugins: string[];
    bannedNumbers: string[];
    stats?: {
      totalCommands: number;
      startedAt: string;
    };
  };
  summary: {
    totalProducts: number;
    totalOrders: number;
    pendingOrders: number;
    verifiedRevenue: number;
    totalTransactions: number;
    paidTransactions: number;
    totalUsers: number;
    totalGroups: number;
    totalOwners: number;
    totalPremium: number;
    activePlugins: number;
    totalPlugins: number;
    totalCommands: number;
    aiConfigured: boolean;
    paymentGatewayConfigured: boolean;
  };
  data: {
    products: ProductRecord[];
    orders: OrderRecord[];
    transactions: TransactionRecord[];
    users: UserRecord[];
    groups: GroupRecord[];
    owners: OwnerRecord[];
    premium: PremiumRecord[];
    reminders: Array<{
      id: string;
      userNumber: string;
      message: string;
      dueAt: string;
      status: string;
    }>;
    promotions: PromotionRecord[];
    vouchers: VoucherRecord[];
    faq: Array<{ id: string; question: string; answer: string; keywords: string[] }>;
    qris: QrisRecord[];
    plugins: PluginRecord[];
    logs: LogEntry[];
  };
}

export interface WhatsAppStatus {
  status: 'idle' | 'connecting' | 'qr' | 'pairing' | 'open' | 'closed' | 'logged_out' | 'error';
  qr: string | null;
  qrDataUrl: string | null;
  pairingCode: string | null;
  pairingNumber: string | null;
  method: 'qr' | 'pairing' | null;
  lastError: string | null;
  connectedUser: { id: string; phone: string; name: string } | null;
  connectedAt: string | null;
  hasSavedSession: boolean;
  reconnectAttempts: number;
  updatedAt: string;
  uptimeSec: number;
  memoryMb: number;
  nodeVersion: string;
}

export type NavSection =
  | 'overview'
  | 'whatsapp'
  | 'terminal'
  | 'business'
  | 'plugins'
  | 'access'
  | 'settings'
  | 'files';

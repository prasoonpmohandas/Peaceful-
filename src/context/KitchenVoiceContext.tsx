import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  announceOrdersAloud,
  isKitchenAudioUnlocked,
  showKitchenSystemNotification,
  startBackgroundAudioKeepAlive,
  stopActiveSpeech,
  stopBackgroundAudioKeepAlive,
  unlockKitchenAudio,
  type AnnouncementMode,
} from '../services/kitchenVoice';
import type { AdminVoiceName, KitchenOrder, VoiceEngine } from '../types/cafe';
import { useAuth } from './AuthContext';

export type ReminderIntervalMinutes = 0 | 2 | 5;
export type NotificationPermissionState = NotificationPermission | 'unsupported';

interface SpeechQueueJob {
  orders: KitchenOrder[];
  mode: AnnouncementMode;
}

interface KitchenVoiceContextValue {
  voiceEnabled: boolean;
  voiceEngine: VoiceEngine;
  voiceName: AdminVoiceName;
  reminderMinutes: ReminderIntervalMinutes;
  isSpeaking: boolean;
  currentTranscript: string;
  lastAnnouncedAtMs: number | null;
  voiceError: string | null;
  wakeLockActive: boolean;
  backgroundAudioActive: boolean;
  needsAudioTap: boolean;
  notificationPermission: NotificationPermissionState;
  toggleVoiceAlerts: () => Promise<void>;
  resumeAudioNow: () => Promise<void>;
  requestBackgroundNotifications: () => Promise<NotificationPermissionState>;
  setVoiceEngine: (engine: VoiceEngine) => void;
  setVoiceName: (name: AdminVoiceName) => void;
  setReminderMinutes: (minutes: ReminderIntervalMinutes) => void;
  speakSingleOrder: (order: KitchenOrder) => Promise<void>;
  briefPendingOrders: () => Promise<void>;
  testVoiceAlert: () => Promise<void>;
  stopSpeech: () => void;
  clearVoiceError: () => void;
}

const KitchenVoiceContext = createContext<KitchenVoiceContextValue | null>(null);

const VOICE_PREFS_KEY = 'peaceful_kitchen_voice_prefs_v2';
const DEFAULT_DOCUMENT_TITLE = 'Peaceful Cafe & Stay — Shilha Village, Himachal Pradesh';

interface PersistedVoicePrefs {
  voiceEnabled: boolean;
  voiceEngine: VoiceEngine;
  voiceName: AdminVoiceName;
  reminderMinutes: ReminderIntervalMinutes;
}

function loadVoicePrefs(): PersistedVoicePrefs {
  try {
    const raw = window.localStorage.getItem(VOICE_PREFS_KEY);
    if (!raw) {
      return {
        voiceEnabled: false,
        voiceEngine: 'gemini',
        voiceName: 'Kore',
        reminderMinutes: 2,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedVoicePrefs>;
    const engine: VoiceEngine = parsed.voiceEngine === 'device' ? 'device' : 'gemini';
    const voiceName: AdminVoiceName =
      parsed.voiceName === 'Puck' || parsed.voiceName === 'Zephyr' ? parsed.voiceName : 'Kore';
    const reminderMinutes: ReminderIntervalMinutes =
      parsed.reminderMinutes === 0 || parsed.reminderMinutes === 5 ? parsed.reminderMinutes : 2;
    return {
      voiceEnabled: Boolean(parsed.voiceEnabled),
      voiceEngine: engine,
      voiceName,
      reminderMinutes,
    };
  } catch {
    return {
      voiceEnabled: false,
      voiceEngine: 'gemini',
      voiceName: 'Kore',
      reminderMinutes: 2,
    };
  }
}

function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  released?: boolean;
}

/**
 * Creates a lightweight Web Worker ticker that resists background-tab timer throttling
 * so kitchen reminders keep firing reliably even when the Admin tab is hidden.
 */
function createBackgroundWorkerInterval(intervalMs: number, onTick: () => void): () => void {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    const fallback = window.setInterval(onTick, intervalMs);
    return () => window.clearInterval(fallback);
  }

  try {
    const workerCode = `
      let timerId = null;
      self.onmessage = function(e) {
        if (e.data && e.data.type === 'start') {
          if (timerId !== null) clearInterval(timerId);
          timerId = setInterval(function() { self.postMessage('tick'); }, e.data.intervalMs);
        } else if (e.data && e.data.type === 'stop') {
          if (timerId !== null) clearInterval(timerId);
          timerId = null;
        }
      };
    `;
    const blob = new Blob([workerCode], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    worker.onmessage = () => onTick();
    worker.postMessage({ type: 'start', intervalMs });

    return () => {
      worker.postMessage({ type: 'stop' });
      worker.terminate();
      URL.revokeObjectURL(url);
    };
  } catch {
    const fallback = window.setInterval(onTick, intervalMs);
    return () => window.clearInterval(fallback);
  }
}

export function KitchenVoiceProvider({ children }: { children: ReactNode }) {
  const { isAdmin, kitchenOrders, kitchenOrdersLoading, newKitchenOrderCount } = useAuth();
  const initialPrefs = useMemo(() => loadVoicePrefs(), []);

  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(initialPrefs.voiceEnabled);
  const [voiceEngine, setVoiceEngine] = useState<VoiceEngine>(initialPrefs.voiceEngine);
  const [voiceName, setVoiceName] = useState<AdminVoiceName>(initialPrefs.voiceName);
  const [reminderMinutes, setReminderMinutes] = useState<ReminderIntervalMinutes>(
    initialPrefs.reminderMinutes,
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentTranscript, setCurrentTranscript] = useState('');
  const [lastAnnouncedAtMs, setLastAnnouncedAtMs] = useState<number | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [backgroundAudioActive, setBackgroundAudioActive] = useState(false);
  const [needsAudioTap, setNeedsAudioTap] = useState(false);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(getNotificationPermission);

  const knownOrderIdsRef = useRef<Set<string>>(new Set());
  const seededRef = useRef(false);
  const queueRef = useRef<SpeechQueueJob[]>([]);
  const processingRef = useRef(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const kitchenOrdersRef = useRef<KitchenOrder[]>(kitchenOrders);

  const engineRef = useRef(voiceEngine);
  const voiceNameRef = useRef(voiceName);

  useEffect(() => {
    engineRef.current = voiceEngine;
  }, [voiceEngine]);

  useEffect(() => {
    voiceNameRef.current = voiceName;
  }, [voiceName]);

  useEffect(() => {
    kitchenOrdersRef.current = kitchenOrders;
  }, [kitchenOrders]);

  // Persist admin voice preferences
  useEffect(() => {
    try {
      const prefs: PersistedVoicePrefs = {
        voiceEnabled,
        voiceEngine,
        voiceName,
        reminderMinutes,
      };
      window.localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [reminderMinutes, voiceEnabled, voiceEngine, voiceName]);

  // Update browser tab title & PWA App Badge whenever new kitchen orders arrive
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isAdmin && newKitchenOrderCount > 0) {
      document.title = `(${newKitchenOrderCount} New) Kitchen · Peaceful Cafe`;
    } else {
      document.title = DEFAULT_DOCUMENT_TITLE;
    }

    const navWithBadge = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (isAdmin && newKitchenOrderCount > 0 && typeof navWithBadge.setAppBadge === 'function') {
      void navWithBadge.setAppBadge(newKitchenOrderCount).catch(() => undefined);
    } else if (typeof navWithBadge.clearAppBadge === 'function') {
      void navWithBadge.clearAppBadge().catch(() => undefined);
    }
  }, [isAdmin, newKitchenOrderCount]);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore release errors
      }
      wakeLockRef.current = null;
    }
    setWakeLockActive(false);
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined') return;
    const navWithWake = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!navWithWake.wakeLock) return;
    try {
      const sentinel = await navWithWake.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const requestBackgroundNotifications = useCallback(async (): Promise<NotificationPermissionState> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    if (Notification.permission === 'granted') {
      setNotificationPermission('granted');
      return 'granted';
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      return result;
    } catch {
      const current = Notification.permission;
      setNotificationPermission(current);
      return current;
    }
  }, []);

  const resumeAudioNow = useCallback(async () => {
    const unlocked = await unlockKitchenAudio(true);
    const keepAlive = await startBackgroundAudioKeepAlive();
    setBackgroundAudioActive(keepAlive || unlocked);
    setNeedsAudioTap(!(unlocked || keepAlive));
    if (unlocked || keepAlive) {
      await requestWakeLock();
    }
  }, [requestWakeLock]);

  // If Admin had Voice Alerts enabled before a page reload, automatically unlock audio on first user gesture
  useEffect(() => {
    if (!isAdmin || !voiceEnabled) {
      setNeedsAudioTap(false);
      setBackgroundAudioActive(false);
      stopBackgroundAudioKeepAlive();
      void releaseWakeLock();
      return;
    }

    if (isKitchenAudioUnlocked()) {
      setNeedsAudioTap(false);
      void startBackgroundAudioKeepAlive().then((ok) => setBackgroundAudioActive(ok));
      return;
    }

    // Attempt silent unlock immediately; if browser requires gesture, show 1-tap banner & unlock on first click
    void unlockKitchenAudio(true).then((unlocked) => {
      if (unlocked) {
        setNeedsAudioTap(false);
        setBackgroundAudioActive(true);
        void requestWakeLock();
      } else {
        setNeedsAudioTap(true);
      }
    });

    const handleFirstGesture = () => {
      void resumeAudioNow();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [isAdmin, releaseWakeLock, requestWakeLock, resumeAudioNow, voiceEnabled]);

  // Re-acquire wake lock & verify background keep-alive when returning to foreground
  useEffect(() => {
    if (!voiceEnabled || !isAdmin) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && voiceEnabled && isAdmin) {
        void requestWakeLock();
        void startBackgroundAudioKeepAlive().then((ok) => {
          if (ok) setBackgroundAudioActive(true);
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isAdmin, requestWakeLock, voiceEnabled]);

  // Reset runtime state when admin signs out
  useEffect(() => {
    if (!isAdmin) {
      setCurrentTranscript('');
      setVoiceError(null);
      setBackgroundAudioActive(false);
      setNeedsAudioTap(false);
      knownOrderIdsRef.current.clear();
      seededRef.current = false;
      queueRef.current = [];
      stopActiveSpeech();
      stopBackgroundAudioKeepAlive();
      void releaseWakeLock();
    }
  }, [isAdmin, releaseWakeLock]);

  const drainQueue = useCallback(async () => {
    if (processingRef.current) return;
    processingRef.current = true;

    try {
      while (queueRef.current.length > 0) {
        const job = queueRef.current.shift();
        if (!job || job.orders.length === 0) continue;

        setIsSpeaking(true);
        setVoiceError(null);

        const result = await announceOrdersAloud({
          orders: job.orders,
          mode: job.mode,
          engine: engineRef.current,
          voiceName: voiceNameRef.current,
          onScriptReady: (script) => setCurrentTranscript(script),
        });

        if (result.ok) {
          setLastAnnouncedAtMs(Date.now());
          if (result.fellBackToDevice && result.error) {
            setVoiceError(result.error);
          }
        } else if (result.error) {
          setVoiceError(result.error);
        }
      }
    } finally {
      setIsSpeaking(false);
      processingRef.current = false;
    }
  }, []);

  const enqueueSpeech = useCallback(
    (orders: KitchenOrder[], mode: AnnouncementMode) => {
      if (orders.length === 0) return;
      queueRef.current.push({ orders, mode });
      void drainQueue();
    },
    [drainQueue],
  );

  // Detect newly arriving orders from ANY browser in real time, announce aloud & send OS background notification
  useEffect(() => {
    if (!isAdmin || kitchenOrdersLoading) return;

    if (!seededRef.current) {
      kitchenOrders.forEach((o) => knownOrderIdsRef.current.add(o.orderId));
      seededRef.current = true;
      return;
    }

    const nowMs = Date.now();
    const brandNewOrders: KitchenOrder[] = [];
    for (const order of kitchenOrders) {
      if (!knownOrderIdsRef.current.has(order.orderId)) {
        knownOrderIdsRef.current.add(order.orderId);
        const isFreshArrival = nowMs - order.createdAtMs < 5 * 60 * 1000;
        if (order.kitchenStatus === 'new' && isFreshArrival) {
          brandNewOrders.push(order);
        }
      }
    }

    if (brandNewOrders.length > 0) {
      brandNewOrders.forEach((order) => {
        // Send OS notification whenever permission is granted (works in background / minimized window)
        void showKitchenSystemNotification(order, 'new_order');

        if (voiceEnabled) {
          enqueueSpeech([order], 'new_order');
        }
      });
    }
  }, [enqueueSpeech, isAdmin, kitchenOrders, kitchenOrdersLoading, voiceEnabled]);

  // Background-resilient Web Worker periodic reminder for unacknowledged 'new' orders
  useEffect(() => {
    if (!isAdmin || !voiceEnabled || reminderMinutes === 0) return;

    const intervalMs = reminderMinutes * 60 * 1000;
    const stopWorker = createBackgroundWorkerInterval(intervalMs, () => {
      const waitingNewOrders = kitchenOrdersRef.current.filter((o) => o.kitchenStatus === 'new');
      if (waitingNewOrders.length > 0 && !processingRef.current) {
        enqueueSpeech(waitingNewOrders, 'reminder');
        if (document.hidden && waitingNewOrders[0]) {
          void showKitchenSystemNotification(waitingNewOrders[0], 'reminder');
        }
      }
    });

    return () => stopWorker();
  }, [enqueueSpeech, isAdmin, reminderMinutes, voiceEnabled]);

  const toggleVoiceAlerts = useCallback(async () => {
    if (!voiceEnabled) {
      const unlocked = await unlockKitchenAudio(true);
      const keepAlive = await startBackgroundAudioKeepAlive();
      await requestWakeLock();
      setBackgroundAudioActive(keepAlive || unlocked);
      setNeedsAudioTap(false);
      setVoiceError(null);
      setVoiceEnabled(true);

      // Prompt for OS notifications on enable so background tabs also surface system alerts
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
        void requestBackgroundNotifications();
      }

      // Immediately announce any currently waiting 'new' orders when turned on
      const waitingNewOrders = kitchenOrdersRef.current.filter((o) => o.kitchenStatus === 'new');
      if (waitingNewOrders.length > 0) {
        enqueueSpeech(
          waitingNewOrders,
          waitingNewOrders.length === 1 ? 'new_order' : 'reminder',
        );
      }
    } else {
      queueRef.current = [];
      stopActiveSpeech();
      stopBackgroundAudioKeepAlive();
      setIsSpeaking(false);
      setBackgroundAudioActive(false);
      setNeedsAudioTap(false);
      setVoiceEnabled(false);
      await releaseWakeLock();
    }
  }, [
    enqueueSpeech,
    releaseWakeLock,
    requestBackgroundNotifications,
    requestWakeLock,
    voiceEnabled,
  ]);

  const speakSingleOrder = useCallback(
    async (order: KitchenOrder) => {
      await unlockKitchenAudio(voiceEnabled);
      setNeedsAudioTap(false);
      enqueueSpeech([order], 'new_order');
    },
    [enqueueSpeech, voiceEnabled],
  );

  const briefPendingOrders = useCallback(async () => {
    await unlockKitchenAudio(voiceEnabled);
    setNeedsAudioTap(false);
    const activeOrders = kitchenOrdersRef.current.filter((o) => o.kitchenStatus !== 'settled');
    if (activeOrders.length === 0) {
      setVoiceError('No open orders in the kitchen right now.');
      return;
    }
    enqueueSpeech(activeOrders, 'briefing');
  }, [enqueueSpeech, voiceEnabled]);

  const testVoiceAlert = useCallback(async () => {
    await unlockKitchenAudio(voiceEnabled);
    setNeedsAudioTap(false);
    const sampleOrder: KitchenOrder = {
      id: 'sample_preview',
      orderId: 'sample_preview',
      uid: 'sample',
      billNumber: 'PCS-TEST-01',
      customerName: 'Aarav',
      tableOrRoom: 'Veranda Table 3',
      notes: 'Serve chai hot first',
      items: [
        {
          cartKey: 'tea-masala::standard',
          itemId: 'tea-masala',
          categoryId: 'tea-coffee',
          name: 'Masala Chai',
          dietary: 'veg',
          addOns: [],
          unitPrice: 40,
          quantity: 2,
        },
        {
          cartKey: 'par-aloo::base::curd',
          itemId: 'par-aloo',
          categoryId: 'parantha',
          name: 'Aloo Parantha',
          dietary: 'veg',
          addOns: [{ id: 'curd', label: 'Curd', price: 20 }],
          unitPrice: 120,
          quantity: 1,
        },
      ],
      totalAmount: 200,
      itemCount: 3,
      hasPahadiSpecial: false,
      deliveryMode: 'preview',
      kitchenStatus: 'new',
      createdAtMs: Date.now(),
    };
    enqueueSpeech([sampleOrder], 'new_order');
  }, [enqueueSpeech, voiceEnabled]);

  const stopSpeech = useCallback(() => {
    queueRef.current = [];
    stopActiveSpeech();
    setIsSpeaking(false);
  }, []);

  const clearVoiceError = useCallback(() => setVoiceError(null), []);

  const value = useMemo<KitchenVoiceContextValue>(
    () => ({
      voiceEnabled,
      voiceEngine,
      voiceName,
      reminderMinutes,
      isSpeaking,
      currentTranscript,
      lastAnnouncedAtMs,
      voiceError,
      wakeLockActive,
      backgroundAudioActive,
      needsAudioTap,
      notificationPermission,
      toggleVoiceAlerts,
      resumeAudioNow,
      requestBackgroundNotifications,
      setVoiceEngine,
      setVoiceName,
      setReminderMinutes,
      speakSingleOrder,
      briefPendingOrders,
      testVoiceAlert,
      stopSpeech,
      clearVoiceError,
    }),
    [
      backgroundAudioActive,
      briefPendingOrders,
      clearVoiceError,
      currentTranscript,
      isSpeaking,
      lastAnnouncedAtMs,
      needsAudioTap,
      notificationPermission,
      reminderMinutes,
      requestBackgroundNotifications,
      resumeAudioNow,
      speakSingleOrder,
      stopSpeech,
      testVoiceAlert,
      toggleVoiceAlerts,
      voiceEnabled,
      voiceEngine,
      voiceError,
      voiceName,
      wakeLockActive,
    ],
  );

  return <KitchenVoiceContext.Provider value={value}>{children}</KitchenVoiceContext.Provider>;
}

export function useKitchenVoice(): KitchenVoiceContextValue {
  const ctx = useContext(KitchenVoiceContext);
  if (!ctx) {
    throw new Error('useKitchenVoice must be used inside KitchenVoiceProvider');
  }
  return ctx;
}

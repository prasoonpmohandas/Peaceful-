import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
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
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import type {
  CartItem,
  KitchenOrder,
  KitchenOrderStatus,
  OrderSuggestion,
  SavedCafeOrder,
  UserProfile,
} from '../types/cafe';

const BOOTSTRAPPED_ADMIN_EMAIL = 'prasoonpmohandas@gmail.com';
const KITCHEN_STATUSES: KitchenOrderStatus[] = ['new', 'preparing', 'served', 'settled'];
const STATUS_RANK: Record<KitchenOrderStatus, number> = {
  new: 0,
  preparing: 1,
  served: 2,
  settled: 3,
};

export interface SaveOrderInput {
  customerName: string;
  tableOrRoom: string;
  notes: string;
  items: CartItem[];
  totalAmount: number;
  deliveryMode: 'live' | 'preview';
  orderId?: string;
  billNumber?: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  orders: SavedCafeOrder[];
  ordersLoading: boolean;
  kitchenOrders: KitchenOrder[];
  kitchenOrdersLoading: boolean;
  newKitchenOrderCount: number;
  suggestions: OrderSuggestion[];
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  dispatchOrderToKitchen: (input: SaveOrderInput) => Promise<{ orderId: string; billNumber: string } | null>;
  saveOrderToHistory: (input: SaveOrderInput) => Promise<string | null>;
  markOrderSettled: (orderId: string) => Promise<void>;
  updateKitchenOrderStatus: (order: KitchenOrder, nextStatus: KitchenOrderStatus) => Promise<void>;
  createSampleKitchenOrder: () => Promise<string | null>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function generateBillNumber(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `PCS-${yy}${mm}${dd}-${rand}`;
}

export function generateOrderId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ord_${Date.now()}_${rand}`;
}

function sanitizeCartItemForFirestore(item: CartItem): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    cartKey: String(item.cartKey).slice(0, 200),
    itemId: String(item.itemId).slice(0, 128),
    categoryId: String(item.categoryId).slice(0, 128),
    name: String(item.name).slice(0, 120),
    dietary: item.dietary === 'non-veg' ? 'non-veg' : 'veg',
    addOns: (item.addOns ?? []).slice(0, 6).map((a) => ({
      id: String(a.id).slice(0, 64),
      label: String(a.label).slice(0, 80),
      price: Number(a.price) || 0,
    })),
    unitPrice: Math.max(0, Math.min(50000, Number(item.unitPrice) || 0)),
    quantity: Math.max(1, Math.min(99, Math.round(Number(item.quantity) || 1))),
    isPahadiSpecial: Boolean(item.isPahadiSpecial),
  };

  if (item.portion === 'half' || item.portion === 'full') {
    clean.portion = item.portion;
  }
  if (item.requiredChoiceLabel) {
    clean.requiredChoiceLabel = String(item.requiredChoiceLabel).slice(0, 80);
  }

  return clean;
}

function parseTimestampMs(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const fn = (value as { toMillis?: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return Date.now();
}

function normalizeRelayKitchenOrder(raw: unknown): KitchenOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  const id = typeof d.orderId === 'string' ? d.orderId : typeof d.id === 'string' ? d.id : '';
  if (!id) return null;
  const rawItems = Array.isArray(d.items) ? (d.items as CartItem[]) : [];
  const statusRaw = typeof d.kitchenStatus === 'string' ? d.kitchenStatus : 'new';
  const kitchenStatus: KitchenOrderStatus = KITCHEN_STATUSES.includes(
    statusRaw as KitchenOrderStatus,
  )
    ? (statusRaw as KitchenOrderStatus)
    : 'new';

  return {
    id,
    orderId: id,
    uid: typeof d.uid === 'string' ? d.uid : 'guest_walkin',
    billNumber: typeof d.billNumber === 'string' ? d.billNumber : id,
    customerName: typeof d.customerName === 'string' ? d.customerName : 'Guest',
    tableOrRoom: typeof d.tableOrRoom === 'string' ? d.tableOrRoom : '',
    notes: typeof d.notes === 'string' ? d.notes : '',
    items: rawItems.map((it) => ({
      ...it,
      addOns: Array.isArray(it.addOns) ? it.addOns : [],
    })),
    totalAmount: typeof d.totalAmount === 'number' ? d.totalAmount : 0,
    itemCount: typeof d.itemCount === 'number' ? d.itemCount : rawItems.length,
    hasPahadiSpecial: Boolean(d.hasPahadiSpecial),
    deliveryMode: d.deliveryMode === 'live' ? 'live' : 'preview',
    kitchenStatus,
    createdAtMs: parseTimestampMs(d.createdAtMs ?? d.createdAt),
  };
}

function isPermissionDeniedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return msg.toLowerCase().includes('permission') || msg.includes('PERMISSION_DENIED');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [orders, setOrders] = useState<SavedCafeOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const [firestoreKitchenOrders, setFirestoreKitchenOrders] = useState<KitchenOrder[]>([]);
  const [relayKitchenOrders, setRelayKitchenOrders] = useState<KitchenOrder[]>([]);
  const [firestoreKitchenReady, setFirestoreKitchenReady] = useState(false);
  const [relayKitchenReady, setRelayKitchenReady] = useState(false);

  const profileSyncQueueRef = useRef<Promise<unknown>>(Promise.resolve());

  const ensureUserProfile = useCallback(
    (firebaseUser: User, preferredTableOrRoom?: string): Promise<UserProfile> => {
      const runSync = async (): Promise<UserProfile> => {
        const userPath = `users/${firebaseUser.uid}`;
        const userRef = doc(db, 'users', firebaseUser.uid);
        const safeName = (firebaseUser.displayName?.trim() || 'Cafe Guest').slice(0, 100);
        const safePhoto = firebaseUser.photoURL?.trim().slice(0, 500) || '';
        const incomingTable = preferredTableOrRoom?.trim().slice(0, 80) || '';

        let resolvedProfile: UserProfile = {
          uid: firebaseUser.uid,
          displayName: safeName,
          photoURL: safePhoto || undefined,
          defaultTableOrRoom: incomingTable,
        };

        try {
          await runTransaction(db, async (tx) => {
            const snap = await tx.get(userRef);

            if (!snap.exists()) {
              const createPayload: Record<string, unknown> = {
                uid: firebaseUser.uid,
                displayName: safeName,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              };
              if (safePhoto) {
                createPayload.photoURL = safePhoto;
              }
              if (incomingTable) {
                createPayload.defaultTableOrRoom = incomingTable;
              }
              tx.set(userRef, createPayload);
              resolvedProfile = {
                uid: firebaseUser.uid,
                displayName: safeName,
                photoURL: safePhoto || undefined,
                defaultTableOrRoom: incomingTable,
              };
              return;
            }

            const existingData = snap.data();
            const existingTable =
              typeof existingData.defaultTableOrRoom === 'string'
                ? existingData.defaultTableOrRoom
                : '';
            const nextTable = incomingTable || existingTable;

            const needsUpdate =
              existingData.displayName !== safeName ||
              (Boolean(safePhoto) && existingData.photoURL !== safePhoto) ||
              (Boolean(incomingTable) && existingTable !== nextTable);

            if (needsUpdate) {
              const updatePayload: Record<string, unknown> = {
                displayName: safeName,
                updatedAt: serverTimestamp(),
              };
              if (safePhoto) {
                updatePayload.photoURL = safePhoto;
              }
              if (nextTable) {
                updatePayload.defaultTableOrRoom = nextTable;
              }
              tx.update(userRef, updatePayload);
            }

            resolvedProfile = {
              uid: firebaseUser.uid,
              displayName: safeName,
              photoURL:
                safePhoto ||
                (typeof existingData.photoURL === 'string' ? existingData.photoURL : undefined),
              defaultTableOrRoom: nextTable,
            };
          });
        } catch (error) {
          if (isPermissionDeniedError(error)) {
            handleFirestoreError(error, OperationType.WRITE, userPath);
          }
          console.warn('Profile sync deferred while Firestore reconnects:', error);
        }

        setProfile(resolvedProfile);
        return resolvedProfile;
      };

      const chained = profileSyncQueueRef.current.then(runSync, runSync);
      profileSyncQueueRef.current = chained.catch(() => undefined);
      return chained;
    },
    [],
  );

  // Listen to Firebase Auth state & resolve Admin role
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (firebaseUser) {
        const isOwnerEmail =
          firebaseUser.emailVerified &&
          firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

        if (isOwnerEmail) {
          setIsAdmin(true);
        } else if (firebaseUser.emailVerified) {
          void getDoc(doc(db, 'admins', firebaseUser.uid))
            .then((snap) => setIsAdmin(snap.exists()))
            .catch(() => setIsAdmin(false));
        } else {
          setIsAdmin(false);
        }

        void ensureUserProfile(firebaseUser).catch((err) => {
          console.error('Could not sync guest profile:', err);
        });
      } else {
        setProfile(null);
        setIsAdmin(false);
        setOrders([]);
        setOrdersLoading(false);
        setFirestoreKitchenOrders([]);
        setRelayKitchenOrders([]);
        setFirestoreKitchenReady(false);
        setRelayKitchenReady(false);
      }
    });

    return () => unsubscribe();
  }, [ensureUserProfile]);

  // Real-time listener on signed-in guest's own saved cafe orders & bills
  useEffect(() => {
    if (!authReady || !user) {
      return;
    }

    setOrdersLoading(true);
    const ordersPath = `users/${user.uid}/orders`;
    const ordersQuery = query(
      collection(db, 'users', user.uid, 'orders'),
      where('uid', '==', user.uid),
    );

    const unsubscribe = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const loaded: SavedCafeOrder[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const rawItems = Array.isArray(d.items) ? (d.items as CartItem[]) : [];
          return {
            id: docSnap.id,
            uid: typeof d.uid === 'string' ? d.uid : user.uid,
            billNumber: typeof d.billNumber === 'string' ? d.billNumber : docSnap.id,
            customerName: typeof d.customerName === 'string' ? d.customerName : 'Guest',
            tableOrRoom: typeof d.tableOrRoom === 'string' ? d.tableOrRoom : '',
            notes: typeof d.notes === 'string' ? d.notes : '',
            items: rawItems.map((it) => ({
              ...it,
              addOns: Array.isArray(it.addOns) ? it.addOns : [],
            })),
            totalAmount: typeof d.totalAmount === 'number' ? d.totalAmount : 0,
            itemCount: typeof d.itemCount === 'number' ? d.itemCount : rawItems.length,
            hasPahadiSpecial: Boolean(d.hasPahadiSpecial),
            deliveryMode: d.deliveryMode === 'live' ? 'live' : 'preview',
            status: d.status === 'settled' ? 'settled' : 'submitted',
            createdAtMs: parseTimestampMs(d.createdAt),
          };
        });

        loaded.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setOrders(loaded);
        setOrdersLoading(false);
      },
      (error) => {
        setOrdersLoading(false);
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.LIST, ordersPath);
        }
        console.warn('Orders listener reconnecting:', error);
      },
    );

    return () => unsubscribe();
  }, [authReady, user]);

  // 1) Real-time Firestore listener on /kitchenOrders (Admin only)
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setFirestoreKitchenOrders([]);
      setFirestoreKitchenReady(false);
      return;
    }

    const kitchenPath = 'kitchenOrders';
    const kitchenQuery = query(
      collection(db, kitchenPath),
      where('kitchenStatus', 'in', KITCHEN_STATUSES),
    );

    const unsubscribe = onSnapshot(
      kitchenQuery,
      (snapshot) => {
        const loaded: KitchenOrder[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          const rawItems = Array.isArray(d.items) ? (d.items as CartItem[]) : [];
          const statusRaw = typeof d.kitchenStatus === 'string' ? d.kitchenStatus : 'new';
          const kitchenStatus: KitchenOrderStatus = KITCHEN_STATUSES.includes(
            statusRaw as KitchenOrderStatus,
          )
            ? (statusRaw as KitchenOrderStatus)
            : 'new';

          return {
            id: docSnap.id,
            orderId: typeof d.orderId === 'string' ? d.orderId : docSnap.id,
            uid: typeof d.uid === 'string' ? d.uid : '',
            billNumber: typeof d.billNumber === 'string' ? d.billNumber : docSnap.id,
            customerName: typeof d.customerName === 'string' ? d.customerName : 'Guest',
            tableOrRoom: typeof d.tableOrRoom === 'string' ? d.tableOrRoom : '',
            notes: typeof d.notes === 'string' ? d.notes : '',
            items: rawItems.map((it) => ({
              ...it,
              addOns: Array.isArray(it.addOns) ? it.addOns : [],
            })),
            totalAmount: typeof d.totalAmount === 'number' ? d.totalAmount : 0,
            itemCount: typeof d.itemCount === 'number' ? d.itemCount : rawItems.length,
            hasPahadiSpecial: Boolean(d.hasPahadiSpecial),
            deliveryMode: d.deliveryMode === 'live' ? 'live' : 'preview',
            kitchenStatus,
            createdAtMs: parseTimestampMs(d.createdAt),
          };
        });

        loaded.sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFirestoreKitchenOrders(loaded);
        setFirestoreKitchenReady(true);
      },
      (error) => {
        setFirestoreKitchenReady(true);
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.LIST, kitchenPath);
        }
        console.warn('Firestore kitchen queue reconnecting (live server relay active):', error);
      },
    );

    return () => unsubscribe();
  }, [authReady, isAdmin, user]);

  // 2) Real-time authenticated Server SSE Stream + backup poll (receives ALL cross-browser guest & signed-in orders!)
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setRelayKitchenOrders([]);
      setRelayKitchenReady(false);
      return;
    }

    let cancelled = false;
    let activeAbort: AbortController | null = null;
    let reconnectTimer: number | null = null;

    const upsertRelayOrder = (incoming: KitchenOrder) => {
      setRelayKitchenOrders((prev) => {
        const idx = prev.findIndex((o) => o.orderId === incoming.orderId);
        if (idx === -1) {
          return [incoming, ...prev].sort((a, b) => b.createdAtMs - a.createdAtMs);
        }
        const next = [...prev];
        next[idx] = incoming;
        return next;
      });
    };

    const fetchRelaySnapshot = async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/kitchen/orders', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { ok?: boolean; orders?: unknown[] };
        if (data?.ok && Array.isArray(data.orders)) {
          const parsed = data.orders
            .map(normalizeRelayKitchenOrder)
            .filter((o): o is KitchenOrder => o !== null);
          setRelayKitchenOrders(parsed);
          setRelayKitchenReady(true);
        }
      } catch {
        setRelayKitchenReady(true);
      }
    };

    const connectSseStream = async () => {
      if (cancelled) return;
      activeAbort = new AbortController();

      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/kitchen/stream', {
          method: 'GET',
          signal: activeAbort.signal,
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'text/event-stream',
          },
        });

        if (!response.ok || !response.body) {
          throw new Error(`SSE HTTP ${response.status}`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const chunks = buffer.split('\n\n');
          buffer = chunks.pop() ?? '';

          for (const chunk of chunks) {
            const lines = chunk.split('\n');
            let eventName = currentEvent;
            const dataLines: string[] = [];

            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataLines.push(line.slice(5).trim());
              }
            }

            if (dataLines.length === 0) continue;
            const payloadStr = dataLines.join('\n');

            if (eventName === 'snapshot') {
              try {
                const arr = JSON.parse(payloadStr) as unknown[];
                if (Array.isArray(arr)) {
                  const parsed = arr
                    .map(normalizeRelayKitchenOrder)
                    .filter((o): o is KitchenOrder => o !== null);
                  setRelayKitchenOrders(parsed);
                  setRelayKitchenReady(true);
                }
              } catch {
                // Ignore malformed SSE frame
              }
            } else if (eventName === 'order_created' || eventName === 'order_updated') {
              try {
                const parsed = normalizeRelayKitchenOrder(JSON.parse(payloadStr));
                if (parsed) {
                  upsertRelayOrder(parsed);
                  setRelayKitchenReady(true);
                }
              } catch {
                // Ignore malformed SSE frame
              }
            }
            currentEvent = 'message';
          }
        }
      } catch {
        // Reconnect below
      } finally {
        if (!cancelled) {
          reconnectTimer = window.setTimeout(() => {
            void connectSseStream();
          }, 3000);
        }
      }
    };

    void fetchRelaySnapshot();
    void connectSseStream();

    // Backup poll every 12 seconds so background/proxy drops never miss an order
    const pollTimer = window.setInterval(() => {
      if (!cancelled) {
        void fetchRelaySnapshot();
      }
    }, 12_000);

    // Also refresh immediately when returning to foreground
    const handleVisibility = () => {
      if (!cancelled && document.visibilityState === 'visible') {
        void fetchRelaySnapshot();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      activeAbort?.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authReady, isAdmin, user]);

  // Merge Firestore + Live Relay kitchen orders deduplicated by orderId
  const kitchenOrders = useMemo<KitchenOrder[]>(() => {
    const merged = new Map<string, KitchenOrder>();
    for (const o of firestoreKitchenOrders) {
      merged.set(o.orderId, o);
    }
    for (const o of relayKitchenOrders) {
      const existing = merged.get(o.orderId);
      if (!existing) {
        merged.set(o.orderId, o);
      } else {
        // Keep whichever source has the more advanced kitchen status
        const nextStatus =
          STATUS_RANK[o.kitchenStatus] >= STATUS_RANK[existing.kitchenStatus]
            ? o.kitchenStatus
            : existing.kitchenStatus;
        merged.set(o.orderId, {
          ...existing,
          kitchenStatus: nextStatus,
        });
      }
    }
    return Array.from(merged.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [firestoreKitchenOrders, relayKitchenOrders]);

  const kitchenOrdersLoading = isAdmin && !relayKitchenReady && !firestoreKitchenReady;

  const newKitchenOrderCount = useMemo(
    () => kitchenOrders.filter((o) => o.kitchenStatus === 'new').length,
    [kitchenOrders],
  );

  // Compute smart personalized dish suggestions ("Your Usual") from past orders
  const suggestions = useMemo<OrderSuggestion[]>(() => {
    if (orders.length === 0) return [];

    const map = new Map<string, OrderSuggestion>();
    for (const order of orders) {
      for (const item of order.items) {
        const existing = map.get(item.cartKey);
        if (existing) {
          existing.orderCount += 1;
          existing.totalQuantity += item.quantity;
          if (order.createdAtMs > existing.lastOrderedMs) {
            existing.lastOrderedMs = order.createdAtMs;
            existing.item = { ...item, quantity: 1 };
          }
        } else {
          map.set(item.cartKey, {
            cartKey: item.cartKey,
            item: { ...item, quantity: 1 },
            orderCount: 1,
            totalQuantity: item.quantity,
            lastOrderedMs: order.createdAtMs,
          });
        }
      }
    }

    return Array.from(map.values())
      .sort((a, b) => {
        if (b.orderCount !== a.orderCount) return b.orderCount - a.orderCount;
        if (b.totalQuantity !== a.totalQuantity) return b.totalQuantity - a.totalQuantity;
        return b.lastOrderedMs - a.lastOrderedMs;
      })
      .slice(0, 8);
  }, [orders]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      await ensureUserProfile(credential.user);
      setAuthBusy(false);
      return true;
    } catch (error) {
      setAuthBusy(false);
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: string }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return false;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError('Pop-up was blocked by your browser. Please allow pop-ups to sign in.');
      } else {
        setAuthError('Could not complete Google sign-in right now. Please try again.');
      }
      return false;
    }
  }, [ensureUserProfile]);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signOut(auth);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  /**
   * Dispatches ANY guest or signed-in order to the live Admin Kitchen Relay (/api/kitchen/orders)
   * so orders placed from another browser (even without signing in) trigger Admin Dashboard + Voice immediately!
   */
  const dispatchOrderToKitchen = useCallback(
    async (input: SaveOrderInput): Promise<{ orderId: string; billNumber: string } | null> => {
      if (input.items.length === 0) return null;

      const orderId = input.orderId || generateOrderId();
      const billNumber = input.billNumber || generateBillNumber();
      const boundedItems = input.items.slice(0, 30).map(sanitizeCartItemForFirestore);

      try {
        const res = await fetch('/api/kitchen/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId,
            billNumber,
            uid: user?.uid || 'guest_walkin',
            customerName: (input.customerName.trim() || user?.displayName || 'Guest').slice(0, 100),
            tableOrRoom: input.tableOrRoom.trim().slice(0, 80),
            notes: input.notes.trim().slice(0, 300),
            items: boundedItems,
            totalAmount: Math.max(0, Math.min(100000, Math.round(input.totalAmount))),
            deliveryMode: input.deliveryMode,
          }),
        });
        if (!res.ok) {
          console.warn('Live kitchen relay returned status', res.status);
        }
      } catch (err) {
        console.warn('Could not reach live kitchen relay:', err);
      }

      return { orderId, billNumber };
    },
    [user?.displayName, user?.uid],
  );

  const saveOrderToHistory = useCallback(
    async (input: SaveOrderInput): Promise<string | null> => {
      if (!user || input.items.length === 0) return null;

      const orderId = input.orderId || generateOrderId();
      const billNumber = input.billNumber || generateBillNumber();

      // Always relay to live kitchen stream in parallel so Admin hears it instantaneously
      void dispatchOrderToKitchen({ ...input, orderId, billNumber });

      await ensureUserProfile(user, input.tableOrRoom);

      const userOrderPath = `users/${user.uid}/orders/${orderId}`;
      const kitchenOrderPath = `kitchenOrders/${orderId}`;
      const boundedItems = input.items.slice(0, 30).map(sanitizeCartItemForFirestore);
      const computedItemCount = Math.max(
        1,
        Math.min(
          200,
          input.items.slice(0, 30).reduce((sum, i) => sum + Math.max(1, i.quantity), 0),
        ),
      );
      const safeName = (input.customerName.trim() || user.displayName || 'Guest').slice(0, 100);
      const safeTable = input.tableOrRoom.trim().slice(0, 80);
      const safeNotes = input.notes.trim().slice(0, 300);
      const safeTotal = Math.max(0, Math.min(100000, Math.round(input.totalAmount)));
      const hasPahadi = input.items.some((i) => Boolean(i.isPahadiSpecial));

      const userOrderPayload = {
        uid: user.uid,
        billNumber,
        customerName: safeName,
        tableOrRoom: safeTable,
        notes: safeNotes,
        items: boundedItems,
        totalAmount: safeTotal,
        itemCount: computedItemCount,
        hasPahadiSpecial: hasPahadi,
        deliveryMode: input.deliveryMode,
        status: 'submitted' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const kitchenOrderPayload = {
        orderId,
        uid: user.uid,
        billNumber,
        customerName: safeName,
        tableOrRoom: safeTable,
        notes: safeNotes,
        items: boundedItems,
        totalAmount: safeTotal,
        itemCount: computedItemCount,
        hasPahadiSpecial: hasPahadi,
        deliveryMode: input.deliveryMode,
        kitchenStatus: 'new' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'users', user.uid, 'orders', orderId), userOrderPayload);
      } catch (error) {
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.CREATE, userOrderPath);
        }
        console.warn('Firestore bill save deferred:', error);
      }

      try {
        await setDoc(doc(db, 'kitchenOrders', orderId), kitchenOrderPayload);
      } catch (error) {
        if (isPermissionDeniedError(error)) {
          handleFirestoreError(error, OperationType.CREATE, kitchenOrderPath);
        }
        console.warn('Firestore kitchen sync deferred:', error);
      }

      return billNumber;
    },
    [dispatchOrderToKitchen, ensureUserProfile, user],
  );

  const markOrderSettled = useCallback(
    async (orderId: string) => {
      if (!user) return;
      const orderPath = `users/${user.uid}/orders/${orderId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'orders', orderId), {
          status: 'settled',
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, orderPath);
      }

      // Mirror settlement to live kitchen queue if present
      try {
        await updateDoc(doc(db, 'kitchenOrders', orderId), {
          kitchenStatus: 'settled',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Older bills created before kitchenOrders existed may not have a mirrored document
      }
    },
    [user],
  );

  const updateKitchenOrderStatus = useCallback(
    async (order: KitchenOrder, nextStatus: KitchenOrderStatus) => {
      if (!user || !isAdmin) return;

      // 1) Update live server relay immediately (covers walk-in guest orders & signed-in orders)
      try {
        const token = await user.getIdToken();
        await fetch(`/api/kitchen/orders/${encodeURIComponent(order.orderId)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ kitchenStatus: nextStatus }),
        });
        setRelayKitchenOrders((prev) =>
          prev.map((o) =>
            o.orderId === order.orderId ? { ...o, kitchenStatus: nextStatus } : o,
          ),
        );
      } catch {
        // Continue to Firestore update
      }

      // 2) Update Firestore /kitchenOrders if this order exists in Firestore (signed-in guest orders)
      if (order.uid && order.uid !== 'guest_walkin') {
        const kitchenPath = `kitchenOrders/${order.orderId}`;
        try {
          await updateDoc(doc(db, 'kitchenOrders', order.orderId), {
            kitchenStatus: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (isPermissionDeniedError(error)) {
            handleFirestoreError(error, OperationType.UPDATE, kitchenPath);
          }
        }

        if (nextStatus === 'settled') {
          try {
            await updateDoc(doc(db, 'users', order.uid, 'orders', order.orderId), {
              status: 'settled',
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Best-effort sync to guest's personal bill history
          }
        }
      }
    },
    [isAdmin, user],
  );

  const createSampleKitchenOrder = useCallback(async (): Promise<string | null> => {
    if (!user || !isAdmin) return null;
    const sampleItems: CartItem[] = [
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
        cartKey: 'par-aloo::base::parantha-addon',
        itemId: 'par-aloo',
        categoryId: 'parantha',
        name: 'Aloo Parantha',
        dietary: 'veg',
        addOns: [{ id: 'parantha-addon', label: 'Curd or Butter', price: 20 }],
        unitPrice: 120,
        quantity: 1,
      },
    ];

    return saveOrderToHistory({
      customerName: 'Veranda Guest',
      tableOrRoom: 'Veranda Table 2',
      notes: 'Less sugar in chai please',
      items: sampleItems,
      totalAmount: 200,
      deliveryMode: 'preview',
    });
  }, [isAdmin, saveOrderToHistory, user]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      isAdmin,
      authReady,
      authBusy,
      authError,
      orders,
      ordersLoading,
      kitchenOrders,
      kitchenOrdersLoading,
      newKitchenOrderCount,
      suggestions,
      signInWithGoogle,
      signOutUser,
      dispatchOrderToKitchen,
      saveOrderToHistory,
      markOrderSettled,
      updateKitchenOrderStatus,
      createSampleKitchenOrder,
      clearAuthError,
    }),
    [
      authBusy,
      authError,
      authReady,
      clearAuthError,
      createSampleKitchenOrder,
      dispatchOrderToKitchen,
      isAdmin,
      kitchenOrders,
      kitchenOrdersLoading,
      markOrderSettled,
      newKitchenOrderCount,
      orders,
      ordersLoading,
      profile,
      saveOrderToHistory,
      signInWithGoogle,
      signOutUser,
      suggestions,
      updateKitchenOrderStatus,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}

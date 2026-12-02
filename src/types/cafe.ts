export type DietaryType = 'veg' | 'non-veg';
export type DietaryFilter = 'all' | 'veg' | 'non-veg';
export type PortionSize = 'half' | 'full';
export type RoomPreference = 'Attached Room' | 'Non-Attached Room';

export interface AddOnOption {
  id: string;
  label: string;
  price: number;
}

export interface RequiredChoiceGroup {
  id: string;
  title: string;
  options: string[];
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description?: string;
  dietary: DietaryType;
  /** Standard single price in INR (omitted when half/full pricing is used) */
  price?: number;
  /** Half & Full pricing in INR for Indian Main Course dishes */
  halfPrice?: number;
  fullPrice?: number;
  /** Optional single add-on inherited or overridden on item */
  addOn?: AddOnOption;
  /** Required radio choice (e.g. Red Sauce / White Sauce for Pasta) */
  requiredChoice?: RequiredChoiceGroup;
}

export interface MenuCategory {
  id: string;
  name: string;
  shortName: string;
  note?: string;
  isPahadiSpecial?: boolean;
  defaultAddOn?: AddOnOption;
  items: MenuItem[];
}

export interface CartItem {
  /** Deterministic key combining itemId + portion + requiredChoice + selectedAddOnIds */
  cartKey: string;
  itemId: string;
  categoryId: string;
  name: string;
  dietary: DietaryType;
  portion?: PortionSize;
  requiredChoiceLabel?: string;
  addOns: AddOnOption[];
  unitPrice: number;
  quantity: number;
  isPahadiSpecial?: boolean;
}

export interface CafeOrderSubmission {
  customerName: string;
  tableOrRoom: string;
  notes: string;
  items: CartItem[];
  totalAmount: number;
}

export interface StayRoom {
  id: 'attached' | 'non-attached';
  name: RoomPreference;
  subtitle: string;
  description: string;
  amenities: string[];
  image: string;
  imageAlt: string;
}

export interface StayInquirySubmission {
  name: string;
  phone: string;
  roomPreference: RoomPreference;
  checkIn: string;
  checkOut: string;
  guests: number;
  message: string;
}

export interface TelegramSendResult {
  ok: boolean;
  mode: 'live' | 'preview';
  formattedMessage: string;
  sentCount: number;
  error?: string;
}

export type OrderBillStatus = 'submitted' | 'settled';

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  defaultTableOrRoom?: string;
}

export interface SavedCafeOrder {
  id: string;
  uid: string;
  billNumber: string;
  customerName: string;
  tableOrRoom: string;
  notes: string;
  items: CartItem[];
  totalAmount: number;
  itemCount: number;
  hasPahadiSpecial: boolean;
  deliveryMode: 'live' | 'preview';
  status: OrderBillStatus;
  createdAtMs: number;
}

export interface OrderSuggestion {
  cartKey: string;
  item: CartItem;
  orderCount: number;
  totalQuantity: number;
  lastOrderedMs: number;
}

export type KitchenOrderStatus = 'new' | 'preparing' | 'served' | 'settled';

export interface KitchenOrder {
  id: string;
  orderId: string;
  uid: string;
  billNumber: string;
  customerName: string;
  tableOrRoom: string;
  notes: string;
  items: CartItem[];
  totalAmount: number;
  itemCount: number;
  hasPahadiSpecial: boolean;
  deliveryMode: 'live' | 'preview';
  kitchenStatus: KitchenOrderStatus;
  createdAtMs: number;
}

export type VoiceEngine = 'gemini' | 'device';
export type AdminVoiceName = 'Kore' | 'Puck' | 'Zephyr';



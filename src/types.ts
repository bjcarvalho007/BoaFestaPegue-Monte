/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  originalPrice?: number;
  category: string;
  image: string;
  stock?: number;
  pickupOnly?: boolean;
  allowSameDayMultiple?: boolean;
  updatedAt?: string;
}

export interface CartItem extends Product {
  quantity: number;
  itemNotes?: string;
  wantsPhoto?: boolean;
}

export interface Review {
  id: string;
  author: string;
  text: string;
  rating: number;
  date: string;
  userId?: string;
}

export interface HowItWorksStep {
  step: string;
  title: string;
  desc: string;
}

export type NotificationSoundId = 'chime' | 'party' | 'crystal' | 'pop' | 'bell' | 'silent';

export type TextSizeOption = 'sm' | 'md' | 'lg' | 'xl';

export type LogoDisplayMode = 'both' | 'logo_only' | 'text_only';

export interface StoreSettings {
  storeName: string;
  storeSubtitle: string;
  logoUrl?: string;
  pwaIconUrl?: string;
  logoUpdatedAt?: string;
  logoDisplayMode?: LogoDisplayMode;
  logoHeight?: number;
  fontScale?: number;
  brandTitleSize?: TextSizeOption;
  heroTitleSize?: TextSizeOption;
  heroDescSize?: TextSizeOption;
  sectionTitleSize?: TextSizeOption;
  cardTitleSize?: TextSizeOption;
  cardDescSize?: TextSizeOption;
  heroBadge: string;
  heroTitleLine1: string;
  heroTitleLine2: string;
  heroTitleHighlight: string;
  heroDescription: string;
  heroImage: string;
  heroImages?: string[];
  heroDriveFolderUrl?: string;
  heroStatsNumber?: string;
  heroStatsTitle?: string;
  heroStatsSubtitle?: string;
  catalogTitle?: string;
  catalogSubtitle?: string;
  howItWorksTitle?: string;
  howItWorksSubtitle?: string;
  howItWorksSteps?: HowItWorksStep[];
  testimonialsTitle?: string;
  location: string;
  whatsappNumber: string;
  contactEmail: string;
  instagramUrl: string;
  footerDescription?: string;
  footerCopyright?: string;
  footerDevLabel?: string;
  footerDevName?: string;
  categories: string[];
  notificationSound?: NotificationSoundId;
  announcementTitle?: string;
  announcementMessage?: string;
  announcementSentAt?: string;
  catalogInitialized?: boolean;
  reviewsInitialized?: boolean;
}

export type OrderStatus =
  | 'saved'
  | 'sent_whatsapp'
  | 'confirmed'
  | 'completed'
  | 'rejected'
  | 'cancel_requested'
  | 'cancelled';

export type PaymentMethod = 'pix' | 'credit_card' | 'debit_card' | 'cash' | 'transfer';

export type FulfillmentType = 'pickup' | 'delivery';

export interface SavedOrder {
  id: string;
  orderNumber?: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  notifyOnAccept?: boolean;
  paymentMethod?: PaymentMethod;
  fulfillmentType?: FulfillmentType;
  deliveryAddress?: string;
  items: CartItem[];
  total: number;
  eventDate?: string;
  eventTime?: string;
  eventEndTime?: string;
  notes?: string;
  adminNotice?: string;
  adminNoticeAt?: string;
  cancellationReason?: string;
  cancellationRequestedAt?: string;
  status: OrderStatus;
  createdAt: string;
}

export interface AvailabilityItem {
  id: string;
  quantity: number;
}

export interface AvailabilitySlot {
  id: string;
  userId: string;
  eventDate: string;
  eventTime?: string;
  eventEndTime?: string;
  items: AvailabilityItem[];
  status: OrderStatus;
  createdAt: string;
}

export type UserRole = 'admin' | 'client';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  address?: string;
  photoURL?: string;
  role: UserRole;
  createdAt: string;
  updatedAt?: string;
}

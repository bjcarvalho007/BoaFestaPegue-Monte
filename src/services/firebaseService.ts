/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import {
  auth,
  db,
  storage,
  googleProvider,
  appleProvider,
  ADMIN_EMAILS,
  OperationType,
  buildFirestoreErrorInfo,
  isPermissionDeniedError,
} from '../firebase';
import {
  Product,
  Review,
  StoreSettings,
  SavedOrder,
  CartItem,
  UserProfile,
  UserRole,
  OrderStatus,
  AvailabilitySlot,
  PaymentMethod,
  FulfillmentType,
  NotificationSoundId,
  TextSizeOption,
  LogoDisplayMode,
} from '../types';
import { isValidNotificationSound } from '../utils/notificationSound';
import { applyFontScaleToDocument, writeCachedStoreSettings } from '../utils/storeCache';

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  credit_card: 'Cartão de Crédito',
  debit_card: 'Cartão de Débito',
  cash: 'Dinheiro na Retirada/Entrega',
  transfer: 'Transferência Bancária',
};

export const FULFILLMENT_TYPE_LABELS: Record<FulfillmentType, string> = {
  pickup: 'Retirada no Local',
  delivery: 'Entrega no Endereço',
};
import { CONTACT_EMAIL, WHATSAPP_NUMBER } from '../constants';
import { CATEGORIES } from '../data/mockData';
import { sanitizeExternalUrl, sanitizeMailtoEmail } from '../utils/security';
import { normalizeImageForStorage, isGoogleDriveFolderUrl } from '../utils/image';

const VALID_TEXT_SIZES: TextSizeOption[] = ['sm', 'md', 'lg', 'xl'];
const VALID_LOGO_MODES: LogoDisplayMode[] = ['both', 'logo_only', 'text_only'];

function sanitizeTextSize(value: unknown, fallback: TextSizeOption = 'md'): TextSizeOption {
  return typeof value === 'string' && VALID_TEXT_SIZES.includes(value as TextSizeOption)
    ? (value as TextSizeOption)
    : fallback;
}

export const DEFAULT_STORE_LOGO = '/assets/aistudio/baixados_fd905025.webp';
export const DEFAULT_PWA_ICON = '/pwa-512x512.png';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'BOA FESTA',
  storeSubtitle: '',
  logoUrl: DEFAULT_STORE_LOGO,
  pwaIconUrl: DEFAULT_PWA_ICON,
  logoUpdatedAt: 'boafesta-logo-v2',
  logoDisplayMode: 'both',
  logoHeight: 44,
  fontScale: 100,
  brandTitleSize: 'md',
  heroTitleSize: 'md',
  heroDescSize: 'md',
  sectionTitleSize: 'md',
  cardTitleSize: 'md',
  cardDescSize: 'md',
  heroBadge: 'Celebre com estilo',
  heroTitleLine1: 'A Festa',
  heroTitleLine2: 'Dos Seus',
  heroTitleHighlight: 'Sonhos',
  heroDescription:
    'Aqui, cada detalhe é pensado com carinho para transformar suas ideias em produtos únicos e especiais. com personalizados em geral, desenvolvidos de acordo com o seu gosto, estilo e necessidade.',
  heroImage:
    'https://images.unsplash.com/photo-1530103043960-ef38714abb15?auto=format&fit=crop&w=1200&q=80',
  heroStatsNumber: '10+',
  heroStatsTitle: 'Anos de Festa',
  heroStatsSubtitle: 'Tradição em realizar sonhos',
  catalogTitle: 'Escolha seu Tema',
  catalogSubtitle: 'Produtos personalizados prontos para a sua festa',
  howItWorksTitle: 'Como Funciona',
  howItWorksSubtitle: 'Pedido simples e sem complicação',
  howItWorksSteps: [
    { step: '01', title: 'Escolha', desc: 'Navegue pelos temas e selecione o produto perfeito para sua celebração.' },
    { step: '02', title: 'Reserve', desc: 'Faça seu pedido com antecedência para garantir a data da sua festa.' },
    { step: '03', title: 'Retire', desc: 'Retire seu pedido completo e caprichado em nosso ponto de entrega.' },
    { step: '04', title: 'Celebre', desc: 'Aproveite cada detalhe personalizado e celebre momentos inesquecíveis!' },
  ],
  testimonialsTitle: 'O que nossos clientes dizem',
  location: 'Araguaína - TO',
  whatsappNumber: WHATSAPP_NUMBER,
  contactEmail: CONTACT_EMAIL,
  instagramUrl: 'https://www.instagram.com/boa_festapegueemonte?igsh=aGE2bDZuMmNhbHJi',
  footerDescription: 'Soluções criativas e elegantes para tornar sua festa inesquecível. Praticidade que encanta.',
  footerCopyright: '© 2024 TODOS OS DIREITOS RESERVADOS',
  footerDevLabel: 'PROJETO BY',
  footerDevName: 'B.J.C',
  categories: CATEGORIES,
  notificationSound: 'chime',
  catalogInitialized: false,
  reviewsInitialized: false,
};

const LOCAL_ORDERS_KEY = 'boa_festa_saved_orders_v1';
const LOCAL_CART_KEY = 'boa_festa_saved_cart_v1';
const LOCAL_PROFILE_KEY = 'boa_festa_profile_v1';

function readLocalOrders(uid: string): SavedOrder[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_ORDERS_KEY}_${uid}`);
    return raw ? (JSON.parse(raw) as SavedOrder[]) : [];
  } catch {
    return [];
  }
}

function writeLocalOrders(uid: string, orders: SavedOrder[]) {
  try {
    localStorage.setItem(`${LOCAL_ORDERS_KEY}_${uid}`, JSON.stringify(orders));
  } catch {
    // Ignore storage quota issues
  }
}

function readLocalCart(uid: string): CartItem[] | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_CART_KEY}_${uid}`);
    return raw ? (JSON.parse(raw) as CartItem[]) : null;
  } catch {
    return null;
  }
}

function writeLocalCart(uid: string, items: CartItem[]) {
  try {
    localStorage.setItem(`${LOCAL_CART_KEY}_${uid}`, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues
  }
}

function readLocalProfile(uid: string): Partial<UserProfile> | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_PROFILE_KEY}_${uid}`);
    return raw ? (JSON.parse(raw) as Partial<UserProfile>) : null;
  } catch {
    return null;
  }
}

function writeLocalProfile(uid: string, profile: Partial<UserProfile>) {
  try {
    localStorage.setItem(`${LOCAL_PROFILE_KEY}_${uid}`, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues
  }
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export async function signInWithGoogle(): Promise<'popup' | 'redirect'> {
  try {
    await signInWithPopup(auth, googleProvider);
    return 'popup';
  } catch (err: unknown) {
    const code = (err && typeof err === 'object' ? (err as { code?: string }).code : undefined) || '';
    const isTopLevelWindow = typeof window !== 'undefined' && window.self === window.top;
    const shouldFallbackToRedirect =
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/internal-error' ||
      code === 'auth/web-storage-unsupported';

    if (isTopLevelWindow && shouldFallbackToRedirect) {
      await signInWithRedirect(auth, googleProvider);
      return 'redirect';
    }
    throw err;
  }
}

export async function completeRedirectSignIn(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch (err: unknown) {
    const code = (err && typeof err === 'object' ? (err as { code?: string }).code : undefined) || '';
    if (
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/no-auth-event'
    ) {
      return null;
    }
    throw err;
  }
}

export async function signInWithApple(): Promise<User> {
  const result = await signInWithPopup(auth, appleProvider);
  return result.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) {
    await updateProfile(result.user, { displayName: name.trim() });
  }
  await sendEmailVerification(result.user).catch(() => {
    // Ignore verification mail dispatch warnings on sign-up
  });
  return result.user;
}

export async function resetPasswordByEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function sendCurrentUserVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('Usuário não autenticado.');
  await sendEmailVerification(auth.currentUser);
}

export async function logoutUser(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (uid) {
    try {
      localStorage.removeItem(`${LOCAL_ORDERS_KEY}_${uid}`);
      localStorage.removeItem(`${LOCAL_CART_KEY}_${uid}`);
      localStorage.removeItem(`${LOCAL_PROFILE_KEY}_${uid}`);
    } catch {
      // Ignore storage cleanup errors
    }
  }
  await signOut(auth);
}

export async function reauthenticateCurrentUser(currentPassword?: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado.');

  const providerIds = user.providerData.map((p) => p.providerId);

  if (currentPassword && user.email && providerIds.includes('password')) {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    return;
  }

  if (providerIds.includes('google.com')) {
    await reauthenticateWithPopup(user, googleProvider);
    return;
  }

  if (providerIds.includes('apple.com')) {
    await reauthenticateWithPopup(user, appleProvider);
    return;
  }

  if (providerIds.includes('password')) {
    throw { code: 'auth/requires-password-reauth', message: 'Informe sua senha atual para confirmar.' };
  }
}

export async function updateCurrentUserProfileData(
  updates: {
    displayName: string;
    phone?: string;
    address?: string;
    photoURL?: string;
  },
  currentProfile: UserProfile
): Promise<UserProfile> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado.');

  const cleanName = updates.displayName.trim().slice(0, 120) || currentProfile.displayName;
  const cleanPhone = (updates.phone || '').trim().slice(0, 30);
  const cleanAddress = (updates.address || '').trim().slice(0, 200);
  const rawPhoto =
    updates.photoURL !== undefined ? updates.photoURL : currentProfile.photoURL || '';
  const cleanPhoto = normalizeImageForStorage(rawPhoto).slice(0, 400000);
  const now = new Date().toISOString();

  await updateProfile(user, {
    displayName: cleanName,
    ...(cleanPhoto && !cleanPhoto.startsWith('data:') && cleanPhoto.length <= 2000
      ? { photoURL: cleanPhoto }
      : {}),
  });

  const nextProfile: UserProfile = {
    ...currentProfile,
    displayName: cleanName,
    ...(cleanPhone ? { phone: cleanPhone } : {}),
    ...(cleanAddress ? { address: cleanAddress } : {}),
    ...(cleanPhoto ? { photoURL: cleanPhoto } : {}),
    updatedAt: now,
  };

  writeLocalProfile(user.uid, nextProfile);

  const authEmail = user.email || nextProfile.email;
  const safeFirestoreRole: UserRole =
    currentProfile.role === 'admin' && !user.emailVerified && isAdminEmail(authEmail)
      ? 'client'
      : currentProfile.role;

  try {
    await setDoc(doc(db, 'users', user.uid), {
      uid: user.uid,
      email: authEmail,
      displayName: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      ...(cleanPhoto ? { photoURL: cleanPhoto } : {}),
      role: safeFirestoreRole,
      createdAt: currentProfile.createdAt,
      updatedAt: now,
    }, { merge: true });
  } catch (error) {
    if (!isPermissionDeniedError(error)) {
      throw error;
    }
  }

  return nextProfile;
}

export async function changeCurrentUserPassword(
  newPassword: string,
  currentPassword?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado.');

  try {
    await updatePassword(user, newPassword);
  } catch (err: unknown) {
    const fbErr = err as { code?: string };
    if (fbErr.code === 'auth/requires-recent-login') {
      await reauthenticateCurrentUser(currentPassword);
      await updatePassword(user, newPassword);
      return;
    }
    throw err;
  }
}

export async function deleteCurrentUserAccount(currentPassword?: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Usuário não autenticado.');

  const uid = user.uid;

  const tryCleanup = async () => {
    try {
      await deleteDoc(doc(db, 'carts', uid));
    } catch {
      // Ignore cleanup errors
    }
    try {
      await deleteDoc(doc(db, 'users', uid));
    } catch {
      // Ignore cleanup errors
    }
    try {
      localStorage.removeItem(`${LOCAL_ORDERS_KEY}_${uid}`);
      localStorage.removeItem(`${LOCAL_CART_KEY}_${uid}`);
      localStorage.removeItem(`${LOCAL_PROFILE_KEY}_${uid}`);
    } catch {
      // Ignore localStorage cleanup issues
    }
  };

  try {
    await deleteUser(user);
    await tryCleanup();
  } catch (err: unknown) {
    const fbErr = err as { code?: string };
    if (fbErr.code === 'auth/requires-recent-login') {
      await reauthenticateCurrentUser(currentPassword);
      await deleteUser(user);
      await tryCleanup();
      return;
    }
    throw err;
  }
}

export async function ensureUserProfile(
  user: User,
  onPermissionDenied?: (detail?: string) => void
): Promise<UserProfile> {
  const email = (user.email || '').trim().toLowerCase();
  const isDefaultAdmin = isAdminEmail(email);
  const canClaimAdminInFirestore = isDefaultAdmin && user.emailVerified;
  const userRef = doc(db, 'users', user.uid);
  const now = new Date().toISOString();
  const localSaved = readLocalProfile(user.uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      const role: UserRole = canClaimAdminInFirestore ? 'admin' : 'client';
      const firestoreSafeRole: UserRole = canClaimAdminInFirestore
        ? 'admin'
        : data.role || 'client';
      const updated: UserProfile = {
        uid: user.uid,
        email: user.email || data.email,
        displayName: user.displayName || data.displayName || localSaved?.displayName || 'Cliente',
        ...(data.phone || localSaved?.phone ? { phone: data.phone || localSaved?.phone } : {}),
        ...(data.address || localSaved?.address ? { address: data.address || localSaved?.address } : {}),
        ...(user.photoURL ? { photoURL: user.photoURL } : data.photoURL ? { photoURL: data.photoURL } : localSaved?.photoURL ? { photoURL: localSaved.photoURL } : {}),
        role,
        createdAt: data.createdAt || now,
        updatedAt: now,
      };
      if (
        (canClaimAdminInFirestore && data.role !== 'admin') ||
        data.displayName !== updated.displayName
      ) {
        await setDoc(userRef, { ...updated, role: firestoreSafeRole }, { merge: true });
      }
      return updated;
    }

    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || localSaved?.displayName || (user.email ? user.email.split('@')[0] : 'Cliente'),
      ...(localSaved?.phone ? { phone: localSaved.phone } : {}),
      ...(localSaved?.address ? { address: localSaved.address } : {}),
      ...(user.photoURL ? { photoURL: user.photoURL } : localSaved?.photoURL ? { photoURL: localSaved.photoURL } : {}),
      role: canClaimAdminInFirestore ? 'admin' : 'client',
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(userRef, newProfile);
    return newProfile;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      onPermissionDenied?.(`users/${user.uid} (leitura/gravação de perfil)`);
    } else {
      console.warn('User profile sync warning:', buildFirestoreErrorInfo(error, OperationType.WRITE, `users/${user.uid}`));
    }
    return {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || localSaved?.displayName || (user.email ? user.email.split('@')[0] : 'Cliente'),
      ...(localSaved?.phone ? { phone: localSaved.phone } : {}),
      ...(localSaved?.address ? { address: localSaved.address } : {}),
      ...(user.photoURL ? { photoURL: user.photoURL } : localSaved?.photoURL ? { photoURL: localSaved.photoURL } : {}),
      role: canClaimAdminInFirestore ? 'admin' : 'client',
      createdAt: now,
    };
  }
}

export function subscribeToAllUsers(
  onData: (users: UserProfile[]) => void,
  onPermissionDenied?: (detail?: string) => void
): Unsubscribe {
  const q = query(collection(db, 'users'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: UserProfile[] = snapshot.docs
        .map((d) => ({
          ...(d.data() as UserProfile),
          uid: d.id,
        }))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(items);
    },
    (error) => {
      if (isPermissionDeniedError(error)) {
        onPermissionDenied?.('users (listar usuários)');
        return;
      }
      console.warn('Users listener warning:', buildFirestoreErrorInfo(error, OperationType.LIST, 'users'));
    }
  );
}

export async function updateUserProfileByAdmin(user: UserProfile): Promise<UserProfile> {
  const cleanName = user.displayName.trim().slice(0, 120) || 'Cliente';
  const cleanPhone = (user.phone || '').trim().slice(0, 30);
  const cleanAddress = (user.address || '').trim().slice(0, 200);
  const now = new Date().toISOString();
  const safeRole: UserRole = isAdminEmail(user.email) ? user.role : 'client';

  await setDoc(
    doc(db, 'users', user.uid),
    {
      uid: user.uid,
      email: user.email,
      displayName: cleanName,
      phone: cleanPhone,
      address: cleanAddress,
      ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 400000) } : {}),
      role: safeRole,
      createdAt: user.createdAt || now,
      updatedAt: now,
    },
    { merge: true }
  );

  return {
    ...user,
    displayName: cleanName,
    phone: cleanPhone,
    address: cleanAddress,
    role: safeRole,
    updatedAt: now,
  };
}

export async function deleteUserProfileDoc(uid: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid));
}

export function subscribeToProducts(
  onData: (products: Product[]) => void,
  onPermissionDenied?: (detail?: string) => void
): Unsubscribe {
  const q = query(collection(db, 'products'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Product[] = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<Product, 'id'>),
        id: d.id,
      }));
      onData(items);
    },
    (error) => {
      if (isPermissionDeniedError(error)) {
        onPermissionDenied?.('products (ler catálogo)');
        return;
      }
      console.warn('Products listener warning:', buildFirestoreErrorInfo(error, OperationType.LIST, 'products'));
    }
  );
}

export function normalizeProductStock(stock?: number): number {
  if (stock === undefined || stock === null || Number.isNaN(Number(stock))) {
    return 1;
  }
  return Math.min(1000, Math.max(0, Math.floor(Number(stock))));
}

export async function saveProduct(product: Product): Promise<void> {
  const safeImage = normalizeImageForStorage(product.image).slice(0, 400000);
  const cleanPrice = Math.max(0, Number(product.price) || 0);
  const rawOriginal =
    product.originalPrice !== undefined && product.originalPrice !== null
      ? Number(product.originalPrice)
      : NaN;
  const cleanOriginalPrice =
    !Number.isNaN(rawOriginal) && rawOriginal > cleanPrice ? rawOriginal : null;

  await setDoc(doc(db, 'products', product.id), {
    id: product.id.trim().slice(0, 128),
    name: product.name.trim().slice(0, 160),
    description: product.description.trim().slice(0, 1000),
    price: cleanPrice,
    ...(cleanOriginalPrice !== null ? { originalPrice: cleanOriginalPrice } : {}),
    stock: normalizeProductStock(product.stock),
    pickupOnly: Boolean(product.pickupOnly),
    allowSameDayMultiple: product.allowSameDayMultiple !== false,
    category: product.category.trim().slice(0, 80) || 'Festa',
    image: safeImage,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteProduct(productId: string): Promise<void> {
  await deleteDoc(doc(db, 'products', productId));
}

export async function seedInitialProducts(products: Product[]): Promise<void> {
  const batch = writeBatch(db);
  const now = new Date().toISOString();
  for (const product of products) {
    const cleanPrice = Math.max(0, Number(product.price) || 0);
    const rawOriginal =
      product.originalPrice !== undefined && product.originalPrice !== null
        ? Number(product.originalPrice)
        : NaN;
    const cleanOriginalPrice =
      !Number.isNaN(rawOriginal) && rawOriginal > cleanPrice ? rawOriginal : null;

    batch.set(doc(db, 'products', product.id), {
      id: product.id.trim().slice(0, 128),
      name: product.name.trim().slice(0, 160),
      description: product.description.trim().slice(0, 1000),
      price: cleanPrice,
      ...(cleanOriginalPrice !== null ? { originalPrice: cleanOriginalPrice } : {}),
      stock: normalizeProductStock(product.stock),
      pickupOnly: Boolean(product.pickupOnly),
      allowSameDayMultiple: product.allowSameDayMultiple !== false,
      category: product.category.trim().slice(0, 80) || 'Festa',
      image: normalizeImageForStorage(product.image).slice(0, 400000),
      updatedAt: now,
    });
  }
  await batch.commit();
}

export function subscribeToStoreSettings(
  onData: (settings: StoreSettings | null) => void,
  onPermissionDenied?: (detail?: string) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'settings', 'store'),
    (snapshot) => {
      if (snapshot.exists()) {
        const raw = snapshot.data() as Partial<StoreSettings>;
        const rawLogo = (raw.logoUrl || '').trim();
        const isTextOnly = raw.logoDisplayMode === 'text_only';
        const useDefaultOfficial = !rawLogo && !isTextOnly;
        onData({
          ...DEFAULT_STORE_SETTINGS,
          ...raw,
          logoUrl: useDefaultOfficial ? DEFAULT_STORE_SETTINGS.logoUrl : rawLogo,
          pwaIconUrl: useDefaultOfficial ? DEFAULT_STORE_SETTINGS.pwaIconUrl : raw.pwaIconUrl || '',
          logoUpdatedAt: useDefaultOfficial
            ? DEFAULT_STORE_SETTINGS.logoUpdatedAt
            : raw.logoUpdatedAt || '',
        });
      } else {
        onData(null);
      }
    },
    (error) => {
      if (isPermissionDeniedError(error)) {
        onPermissionDenied?.('settings/store (ler configurações)');
        return;
      }
      console.warn('Settings listener warning:', buildFirestoreErrorInfo(error, OperationType.GET, 'settings/store'));
    }
  );
}

export async function fetchDriveFolderPhotos(
  folderUrl: string
): Promise<{ ok: boolean; images: string[]; error?: string }> {
  const trimmed = folderUrl.trim();
  if (!trimmed) {
    return { ok: false, images: [], error: 'Informe o link da pasta do Google Drive.' };
  }

  try {
    const response = await fetch(`/api/drive-folder?folder=${encodeURIComponent(trimmed)}`);
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        images: [],
        error: 'Serviço de leitura de pasta indisponível no momento.',
      };
    }
    const data = (await response.json()) as {
      ok?: boolean;
      images?: Array<{ url?: string }>;
      error?: string;
    };
    if (!data.ok || !Array.isArray(data.images) || data.images.length === 0) {
      return {
        ok: false,
        images: [],
        error: data.error || 'Nenhuma foto encontrada nesta pasta do Google Drive.',
      };
    }
    const urls = data.images
      .map((item) => normalizeImageForStorage(item.url))
      .filter(Boolean)
      .slice(0, 30);
    return { ok: urls.length > 0, images: urls };
  } catch {
    return {
      ok: false,
      images: [],
      error: 'Não foi possível conectar ao serviço de leitura do Google Drive.',
    };
  }
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  const safeInstagram = sanitizeExternalUrl(settings.instagramUrl, DEFAULT_STORE_SETTINGS.instagramUrl);
  const safeEmail = sanitizeMailtoEmail(settings.contactEmail) || DEFAULT_STORE_SETTINGS.contactEmail;

  const rawHeroInput = (settings.heroImage || '').trim();
  const folderFromHeroInput = isGoogleDriveFolderUrl(rawHeroInput) ? rawHeroInput : '';
  const safeDriveFolderUrl = (settings.heroDriveFolderUrl || folderFromHeroInput || '')
    .trim()
    .slice(0, 500);

  const rawList = Array.isArray(settings.heroImages) ? settings.heroImages : [];
  const candidateImages = [
    ...rawList,
    ...(!folderFromHeroInput && rawHeroInput ? [rawHeroInput] : []),
  ];

  const dedupedHeroImages: string[] = [];
  const seenImages = new Set<string>();
  let totalPayloadBytes = 0;

  for (const item of candidateImages) {
    if (!item || isGoogleDriveFolderUrl(item)) continue;
    const normalized = normalizeImageForStorage(item).slice(0, 400000);
    if (!normalized || seenImages.has(normalized)) continue;
    // Keep total Firestore store doc comfortably below 1MB limit alongside logo & PWA icon
    if (totalPayloadBytes + normalized.length > 480000) continue;
    seenImages.add(normalized);
    dedupedHeroImages.push(normalized);
    totalPayloadBytes += normalized.length;
    if (dedupedHeroImages.length >= 30) break;
  }

  const safeHeroImage =
    (!folderFromHeroInput && rawHeroInput
      ? normalizeImageForStorage(rawHeroInput).slice(0, 400000)
      : '') ||
    dedupedHeroImages[0] ||
    DEFAULT_STORE_SETTINGS.heroImage;

  const finalHeroImages =
    dedupedHeroImages.length > 0 ? dedupedHeroImages : [safeHeroImage];

  const safeCategories = (Array.isArray(settings.categories) ? settings.categories : ['Todos'])
    .filter(Boolean)
    .slice(0, 20);
  const rawSteps = Array.isArray(settings.howItWorksSteps)
    ? settings.howItWorksSteps
    : DEFAULT_STORE_SETTINGS.howItWorksSteps || [];
  const safeSteps = rawSteps
    .slice(0, 8)
    .map((s) => ({
      step: String(s.step || '').slice(0, 12),
      title: String(s.title || '').slice(0, 60),
      desc: String(s.desc || '').slice(0, 300),
    }));

  const safeNotificationSound: NotificationSoundId = isValidNotificationSound(settings.notificationSound)
    ? settings.notificationSound
    : 'chime';
  const cleanAnnouncementTitle = (settings.announcementTitle || '').trim().slice(0, 100);
  const cleanAnnouncementMessage = (settings.announcementMessage || '').trim().slice(0, 500);
  const cleanAnnouncementSentAt = cleanAnnouncementMessage
    ? (settings.announcementSentAt || new Date().toISOString()).trim().slice(0, 64)
    : '';

  const safeLogoUrl = (settings.logoUrl || '').trim()
    ? normalizeImageForStorage(settings.logoUrl).slice(0, 400000)
    : '';
  const isOfficialDefaultLogo = safeLogoUrl === DEFAULT_STORE_LOGO;
  const safePwaIconUrl = isOfficialDefaultLogo
    ? DEFAULT_PWA_ICON
    : safeLogoUrl && (settings.pwaIconUrl || '').trim()
      ? normalizeImageForStorage(settings.pwaIconUrl).slice(0, 400000)
      : '';
  const safeLogoUpdatedAt = isOfficialDefaultLogo
    ? 'boafesta-logo-v2'
    : (settings.logoUpdatedAt || '').trim().slice(0, 64);
  const safeLogoMode: LogoDisplayMode =
    typeof settings.logoDisplayMode === 'string' &&
    VALID_LOGO_MODES.includes(settings.logoDisplayMode as LogoDisplayMode)
      ? (settings.logoDisplayMode as LogoDisplayMode)
      : 'both';
  const rawLogoHeight = Number(settings.logoHeight);
  const safeLogoHeight =
    !Number.isNaN(rawLogoHeight) && rawLogoHeight >= 24 && rawLogoHeight <= 120
      ? Math.round(rawLogoHeight)
      : 44;
  const rawFontScale = Number(settings.fontScale);
  const safeFontScale =
    !Number.isNaN(rawFontScale) && rawFontScale >= 75 && rawFontScale <= 140
      ? Math.round(rawFontScale)
      : 100;

  const payload: StoreSettings = {
    storeName: (settings.storeName || DEFAULT_STORE_SETTINGS.storeName).trim().slice(0, 100),
    storeSubtitle: (settings.storeSubtitle || '').trim().slice(0, 100),
    logoUrl: safeLogoUrl,
    pwaIconUrl: safePwaIconUrl,
    logoUpdatedAt: safeLogoUpdatedAt,
    logoDisplayMode: safeLogoMode,
    logoHeight: safeLogoHeight,
    fontScale: safeFontScale,
    brandTitleSize: sanitizeTextSize(settings.brandTitleSize, 'md'),
    heroTitleSize: sanitizeTextSize(settings.heroTitleSize, 'md'),
    heroDescSize: sanitizeTextSize(settings.heroDescSize, 'md'),
    sectionTitleSize: sanitizeTextSize(settings.sectionTitleSize, 'md'),
    cardTitleSize: sanitizeTextSize(settings.cardTitleSize, 'md'),
    cardDescSize: sanitizeTextSize(settings.cardDescSize, 'md'),
    heroBadge: (settings.heroBadge || '').trim().slice(0, 100),
    heroTitleLine1: (settings.heroTitleLine1 || '').trim().slice(0, 80),
    heroTitleLine2: (settings.heroTitleLine2 || '').trim().slice(0, 80),
    heroTitleHighlight: (settings.heroTitleHighlight || '').trim().slice(0, 80),
    heroDescription: (settings.heroDescription || '').trim().slice(0, 500),
    heroImage: safeHeroImage,
    heroImages: finalHeroImages,
    heroDriveFolderUrl: safeDriveFolderUrl,
    heroStatsNumber: (settings.heroStatsNumber || '').trim().slice(0, 20),
    heroStatsTitle: (settings.heroStatsTitle || '').trim().slice(0, 60),
    heroStatsSubtitle: (settings.heroStatsSubtitle || '').trim().slice(0, 120),
    catalogTitle: (settings.catalogTitle || '').trim().slice(0, 100),
    catalogSubtitle: (settings.catalogSubtitle || '').trim().slice(0, 160),
    howItWorksTitle: (settings.howItWorksTitle || '').trim().slice(0, 100),
    howItWorksSubtitle: (settings.howItWorksSubtitle || '').trim().slice(0, 160),
    howItWorksSteps: safeSteps,
    testimonialsTitle: (settings.testimonialsTitle || '').trim().slice(0, 120),
    location: (settings.location || DEFAULT_STORE_SETTINGS.location).trim().slice(0, 120),
    whatsappNumber: (settings.whatsappNumber || DEFAULT_STORE_SETTINGS.whatsappNumber).trim().slice(0, 30),
    contactEmail: safeEmail.slice(0, 200),
    instagramUrl: safeInstagram.slice(0, 300),
    footerDescription: (settings.footerDescription || '').trim().slice(0, 300),
    footerCopyright: (settings.footerCopyright || '').trim().slice(0, 120),
    footerDevLabel: (settings.footerDevLabel || '').trim().slice(0, 80),
    footerDevName: (settings.footerDevName || '').trim().slice(0, 80),
    categories: safeCategories.length > 0 ? safeCategories : ['Todos'],
    notificationSound: safeNotificationSound,
    announcementTitle: cleanAnnouncementTitle,
    announcementMessage: cleanAnnouncementMessage,
    announcementSentAt: cleanAnnouncementSentAt,
    catalogInitialized: Boolean(settings.catalogInitialized),
    reviewsInitialized: Boolean(settings.reviewsInitialized),
  };

  try {
    await setDoc(doc(db, 'settings', 'store'), payload);
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const { pwaIconUrl: _omitPwaIcon, logoUpdatedAt: _omitLogoStamp, ...compatPayload } = payload;
      await setDoc(doc(db, 'settings', 'store'), compatPayload);
    } else {
      throw err;
    }
  }
  writeCachedStoreSettings(payload);
  applyFontScaleToDocument(payload.fontScale);
}

export function subscribeToReviews(
  onData: (reviews: Review[]) => void,
  onPermissionDenied?: (detail?: string) => void
): Unsubscribe {
  const q = query(collection(db, 'reviews'), orderBy('date', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: Review[] = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<Review, 'id'>),
        id: d.id,
      }));
      onData(items);
    },
    (error) => {
      if (isPermissionDeniedError(error)) {
        onPermissionDenied?.('reviews (ler depoimentos)');
        return;
      }
      console.warn('Reviews listener warning:', buildFirestoreErrorInfo(error, OperationType.LIST, 'reviews'));
    }
  );
}

export async function addReviewToFirestore(
  review: Omit<Review, 'id' | 'date'>,
  userId?: string
): Promise<void> {
  const effectiveUserId = userId || auth.currentUser?.uid;
  await addDoc(collection(db, 'reviews'), {
    author: review.author.trim().slice(0, 100),
    text: review.text.trim().slice(0, 800),
    rating: Math.min(5, Math.max(1, Number(review.rating) || 5)),
    date: new Date().toISOString(),
    ...(effectiveUserId ? { userId: effectiveUserId } : {}),
  });
}

export async function updateReviewInFirestore(
  reviewId: string,
  updates: { author: string; text: string; rating: number; date: string; userId?: string }
): Promise<void> {
  const effectiveUserId = updates.userId || auth.currentUser?.uid;
  await setDoc(doc(db, 'reviews', reviewId), {
    author: updates.author.trim().slice(0, 100),
    text: updates.text.trim().slice(0, 800),
    rating: Math.min(5, Math.max(1, Number(updates.rating) || 5)),
    date: updates.date,
    ...(effectiveUserId ? { userId: effectiveUserId } : {}),
  });
}

export async function deleteReviewFromFirestore(reviewId: string): Promise<void> {
  await deleteDoc(doc(db, 'reviews', reviewId));
}

function parseTimeToMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function formatMinutesAsTime(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatEventTimeRange(start?: string, end?: string): string {
  const s = start?.trim();
  const e = end?.trim();
  if (s && e) return `${s} às ${e}`;
  return s || e || '';
}

export function getOccupiedRangesForProductOnDate(
  slots: AvailabilitySlot[],
  productId: string,
  eventDate?: string,
  excludeSlotId?: string
): Array<{ id: string; start: string; end: string; quantity: number; isFullDayFallback: boolean }> {
  const cleanDate = (eventDate || '').trim();
  if (!cleanDate) return [];

  const ranges: Array<{
    id: string;
    start: string;
    end: string;
    quantity: number;
    isFullDayFallback: boolean;
  }> = [];

  for (const slot of slots) {
    if (excludeSlotId && slot.id === excludeSlotId) continue;
    if (
      slot.status !== 'sent_whatsapp' &&
      slot.status !== 'confirmed' &&
      slot.status !== 'cancel_requested'
    ) {
      continue;
    }
    if ((slot.eventDate || '').trim() !== cleanDate) continue;

    let qty = 0;
    for (const item of slot.items || []) {
      if (item.id === productId) {
        qty += Math.max(0, Number(item.quantity) || 0);
      }
    }
    if (qty <= 0) continue;

    const startMins = parseTimeToMinutes(slot.eventTime);
    if (startMins === null) {
      ranges.push({
        id: slot.id,
        start: '00:00',
        end: '23:59',
        quantity: qty,
        isFullDayFallback: true,
      });
      continue;
    }

    const parsedEnd = parseTimeToMinutes(slot.eventEndTime);
    const endMins =
      parsedEnd !== null && parsedEnd > startMins
        ? parsedEnd
        : Math.min(24 * 60, startMins + 240);

    ranges.push({
      id: slot.id,
      start: formatMinutesAsTime(startMins),
      end: formatMinutesAsTime(endMins),
      quantity: qty,
      isFullDayFallback: false,
    });
  }

  return ranges.sort((a, b) => a.start.localeCompare(b.start));
}

export function getReservedQuantityForSlot(
  slots: AvailabilitySlot[],
  productId: string,
  eventDate?: string,
  eventTime?: string,
  eventEndTime?: string,
  allowSameDayMultiple: boolean = true,
  excludeSlotId?: string
): number {
  const cleanDate = (eventDate || '').trim();
  if (!cleanDate) return 0;

  const targetStart = parseTimeToMinutes(eventTime);
  const parsedTargetEnd = parseTimeToMinutes(eventEndTime);
  const targetEnd =
    targetStart !== null
      ? parsedTargetEnd !== null && parsedTargetEnd > targetStart
        ? parsedTargetEnd
        : Math.min(24 * 60, targetStart + 240)
      : null;

  let reserved = 0;

  for (const slot of slots) {
    if (excludeSlotId && slot.id === excludeSlotId) continue;
    if (
      slot.status !== 'sent_whatsapp' &&
      slot.status !== 'confirmed' &&
      slot.status !== 'cancel_requested'
    ) {
      continue;
    }
    if ((slot.eventDate || '').trim() !== cleanDate) continue;

    let slotQty = 0;
    for (const item of slot.items || []) {
      if (item.id === productId) {
        slotQty += Math.max(0, Number(item.quantity) || 0);
      }
    }
    if (slotQty <= 0) continue;

    if (!allowSameDayMultiple) {
      reserved += slotQty;
      continue;
    }

    const slotStart = parseTimeToMinutes(slot.eventTime);
    const parsedSlotEnd = parseTimeToMinutes(slot.eventEndTime);
    const slotEnd =
      slotStart !== null
        ? parsedSlotEnd !== null && parsedSlotEnd > slotStart
          ? parsedSlotEnd
          : Math.min(24 * 60, slotStart + 240)
        : null;

    if (targetStart === null || targetEnd === null) {
      reserved += slotQty;
      continue;
    }

    const timeOverlaps =
      slotStart === null ||
      slotEnd === null ||
      (targetStart < slotEnd && slotStart < targetEnd);

    if (timeOverlaps) {
      reserved += slotQty;
    }
  }

  return reserved;
}

export function subscribeToAvailability(
  onData: (slots: AvailabilitySlot[]) => void,
  onPermissionDenied?: (detail?: string) => void
): Unsubscribe {
  const q = query(
    collection(db, 'availability'),
    where('status', 'in', ['sent_whatsapp', 'confirmed', 'cancel_requested']),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const slots: AvailabilitySlot[] = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<AvailabilitySlot, 'id'>),
        id: d.id,
      }));
      onData(slots);
    },
    (error) => {
      if (isPermissionDeniedError(error)) {
        onPermissionDenied?.('availability (verificar datas disponíveis)');
        return;
      }
      console.warn(
        'Availability listener warning:',
        buildFirestoreErrorInfo(error, OperationType.LIST, 'availability')
      );
    }
  );
}

export function generateOrderNumber(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const randomCode = String(Math.floor(1000 + Math.random() * 9000));
  return `BF-${mm}${dd}-${randomCode}`;
}

export function getDisplayOrderNumber(order: Pick<SavedOrder, 'id' | 'orderNumber'>): string {
  const num = order.orderNumber?.trim();
  if (num) return num;
  return `#${order.id.slice(-6).toUpperCase()}`;
}

export async function saveOrder(
  order: Omit<SavedOrder, 'id' | 'createdAt'>,
  onPermissionDenied?: (detail?: string) => void
): Promise<string> {
  const createdAt = new Date().toISOString();
  const cleanOrderNumber = (order.orderNumber?.trim() || generateOrderNumber())
    .toUpperCase()
    .slice(0, 40);
  const cleanEventDate = order.eventDate?.trim().slice(0, 40) || '';
  const cleanEventTime = order.eventTime?.trim().slice(0, 20) || '';
  const cleanEventEndTime = order.eventEndTime?.trim().slice(0, 20) || '';
  const cleanPhone = order.customerPhone?.trim().slice(0, 30) || '';
  const cleanAddress = order.deliveryAddress?.trim().slice(0, 240) || '';
  const sanitizedItems = order.items.slice(0, 50).map((item) => ({
    ...item,
    ...(item.itemNotes?.trim() ? { itemNotes: item.itemNotes.trim().slice(0, 300) } : {}),
    ...(item.wantsPhoto ? { wantsPhoto: true } : {}),
  }));
  const payload = {
    orderNumber: cleanOrderNumber,
    userId: order.userId,
    customerName: order.customerName.slice(0, 120),
    customerEmail: order.customerEmail.slice(0, 200),
    ...(cleanPhone ? { customerPhone: cleanPhone } : {}),
    ...(typeof order.notifyOnAccept === 'boolean' ? { notifyOnAccept: order.notifyOnAccept } : {}),
    ...(order.paymentMethod ? { paymentMethod: order.paymentMethod } : {}),
    ...(order.fulfillmentType ? { fulfillmentType: order.fulfillmentType } : {}),
    ...(cleanAddress ? { deliveryAddress: cleanAddress } : {}),
    items: sanitizedItems,
    total: Number(order.total) || 0,
    ...(cleanEventDate ? { eventDate: cleanEventDate } : {}),
    ...(cleanEventTime ? { eventTime: cleanEventTime } : {}),
    ...(cleanEventEndTime ? { eventEndTime: cleanEventEndTime } : {}),
    ...(order.notes ? { notes: order.notes.slice(0, 500) } : {}),
    status: order.status,
    createdAt,
  };

  try {
    const docRef = await addDoc(collection(db, 'orders'), payload);

    if (cleanEventDate && order.status !== 'saved') {
      const slotPayload = {
        userId: order.userId,
        eventDate: cleanEventDate,
        ...(cleanEventTime ? { eventTime: cleanEventTime } : {}),
        ...(cleanEventEndTime ? { eventEndTime: cleanEventEndTime } : {}),
        items: order.items.slice(0, 50).map((item) => ({
          id: item.id,
          quantity: Math.max(1, Number(item.quantity) || 1),
        })),
        status: order.status,
        createdAt,
      };
      await setDoc(doc(db, 'availability', docRef.id), slotPayload).catch(() => {
        // Ignore if availability rules are still pending publication
      });
    }

    return docRef.id;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      onPermissionDenied?.('orders (salvar pedido)');
      const localId = `local-${Date.now()}`;
      const existing = readLocalOrders(order.userId);
      writeLocalOrders(order.userId, [{ id: localId, ...payload }, ...existing]);
      return localId;
    }
    throw error;
  }
}

export function subscribeToUserOrders(
  userId: string,
  onData: (orders: SavedOrder[]) => void,
  onPermissionDenied?: (detail?: string) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), where('userId', '==', userId), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const orders: SavedOrder[] = snapshot.docs
        .map((d) => ({
          ...(d.data() as Omit<SavedOrder, 'id'>),
          id: d.id,
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(orders);
    },
    (error) => {
      if (isPermissionDeniedError(error)) {
        onPermissionDenied?.('orders (pedidos do cliente)');
        onData(readLocalOrders(userId));
        return;
      }
      console.warn('User orders listener warning:', buildFirestoreErrorInfo(error, OperationType.LIST, 'orders'));
    }
  );
}

export function subscribeToAllOrders(
  onData: (orders: SavedOrder[]) => void,
  onPermissionDenied?: (detail?: string) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const orders: SavedOrder[] = snapshot.docs
        .map((d) => ({
          ...(d.data() as Omit<SavedOrder, 'id'>),
          id: d.id,
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(orders);
    },
    (error) => {
      if (isPermissionDeniedError(error)) {
        onPermissionDenied?.('orders (todos os pedidos)');
        return;
      }
      console.warn('All orders listener warning:', buildFirestoreErrorInfo(error, OperationType.LIST, 'orders'));
    }
  );
}

export async function testFirestoreAdminAccess(): Promise<{ ok: boolean; errors: string[] }> {
  const errors: string[] = [];
  if (auth.currentUser) {
    try {
      await auth.currentUser.getIdToken(true);
    } catch {
      // Ignore token refresh errors
    }
  }

  const checks: Array<{ label: string; run: () => Promise<unknown> }> = [
    { label: 'products', run: () => getDocs(query(collection(db, 'products'), limit(1))) },
    { label: 'settings/store', run: () => getDoc(doc(db, 'settings', 'store')) },
    { label: 'reviews', run: () => getDocs(query(collection(db, 'reviews'), limit(1))) },
    { label: 'users', run: () => getDocs(query(collection(db, 'users'), limit(1))) },
    { label: 'orders', run: () => getDocs(query(collection(db, 'orders'), limit(1))) },
    { label: 'availability', run: () => getDocs(query(collection(db, 'availability'), limit(1))) },
  ];

  for (const check of checks) {
    try {
      await check.run();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${check.label}: ${msg}`);
    }
  }

  return { ok: errors.length === 0, errors };
}

export async function requestOrderCancellation(
  order: SavedOrder,
  reason: string
): Promise<void> {
  const cleanReason = reason.trim().slice(0, 500);
  if (cleanReason.length < 3) {
    throw new Error('Informe o motivo do cancelamento.');
  }
  const cancellationRequestedAt = new Date().toISOString();

  if (order.id.startsWith('local-')) {
    const existing = readLocalOrders(order.userId).map((o) =>
      o.id === order.id
        ? {
            ...o,
            status: 'cancel_requested' as OrderStatus,
            cancellationReason: cleanReason,
            cancellationRequestedAt,
          }
        : o
    );
    writeLocalOrders(order.userId, existing);
    return;
  }

  await updateDoc(doc(db, 'orders', order.id), {
    status: 'cancel_requested',
    cancellationReason: cleanReason,
    cancellationRequestedAt,
  });

  if (order.eventDate) {
    await updateDoc(doc(db, 'availability', order.id), {
      status: 'cancel_requested',
    }).catch(() => {
      // Ignore if availability doc does not exist
    });
  }
}

export async function updateOrderStatus(order: SavedOrder, status: OrderStatus): Promise<void> {
  await updateDoc(doc(db, 'orders', order.id), { status });

  if (order.eventDate) {
    const slotRef = doc(db, 'availability', order.id);
    if (status === 'sent_whatsapp' || status === 'confirmed' || status === 'cancel_requested') {
      await setDoc(slotRef, {
        userId: order.userId,
        eventDate: order.eventDate,
        ...(order.eventTime ? { eventTime: order.eventTime } : {}),
        ...(order.eventEndTime ? { eventEndTime: order.eventEndTime } : {}),
        items: order.items.slice(0, 50).map((item) => ({
          id: item.id,
          quantity: Math.max(1, Number(item.quantity) || 1),
        })),
        status,
        createdAt: order.createdAt,
      }).catch(() => {
        // Ignore availability mirror errors
      });
    } else {
      await updateDoc(slotRef, { status }).catch(async () => {
        await deleteDoc(slotRef).catch(() => {
          // Ignore cleanup errors
        });
      });
    }
  }
}

export async function sendOrderAdminNotice(orderId: string, notice: string): Promise<void> {
  const cleanNotice = notice.trim().slice(0, 500);
  if (!cleanNotice) {
    throw new Error('Digite a mensagem do aviso antes de enviar.');
  }
  await updateDoc(doc(db, 'orders', orderId), {
    adminNotice: cleanNotice,
    adminNoticeAt: new Date().toISOString(),
  });
}

export async function updateOrderDetailsByAdmin(
  order: SavedOrder,
  updates: {
    customerName: string;
    customerPhone?: string;
    eventDate?: string;
    eventTime?: string;
    eventEndTime?: string;
    deliveryAddress?: string;
    total: number;
    notes?: string;
    status: OrderStatus;
  }
): Promise<void> {
  const cleanDate = (updates.eventDate || '').trim().slice(0, 40);
  const cleanStart = (updates.eventTime || '').trim().slice(0, 20);
  const cleanEnd = (updates.eventEndTime || '').trim().slice(0, 20);
  const cleanPhone = (updates.customerPhone || '').trim().slice(0, 30);
  const cleanAddr = (updates.deliveryAddress || '').trim().slice(0, 240);
  const cleanNotes = (updates.notes || '').trim().slice(0, 500);
  const cleanName = updates.customerName.trim().slice(0, 120) || order.customerName;
  const cleanTotal = Math.max(0, Number(updates.total) || 0);

  await updateDoc(doc(db, 'orders', order.id), {
    customerName: cleanName,
    customerPhone: cleanPhone,
    eventDate: cleanDate,
    eventTime: cleanStart,
    eventEndTime: cleanEnd,
    deliveryAddress: cleanAddr,
    total: cleanTotal,
    notes: cleanNotes,
    status: updates.status,
  });

  if (cleanDate) {
    const slotRef = doc(db, 'availability', order.id);
    if (
      updates.status === 'sent_whatsapp' ||
      updates.status === 'confirmed' ||
      updates.status === 'cancel_requested'
    ) {
      await setDoc(slotRef, {
        userId: order.userId,
        eventDate: cleanDate,
        ...(cleanStart ? { eventTime: cleanStart } : {}),
        ...(cleanEnd ? { eventEndTime: cleanEnd } : {}),
        items: order.items.slice(0, 50).map((item) => ({
          id: item.id,
          quantity: Math.max(1, Number(item.quantity) || 1),
        })),
        status: updates.status,
        createdAt: order.createdAt,
      }).catch(() => {
        // Ignore availability mirror errors
      });
    } else {
      await updateDoc(slotRef, { status: updates.status }).catch(async () => {
        await deleteDoc(slotRef).catch(() => {});
      });
    }
  }
}

export async function deleteOrder(orderId: string, userId?: string): Promise<void> {
  if (orderId.startsWith('local-') && userId) {
    const existing = readLocalOrders(userId).filter((o) => o.id !== orderId);
    writeLocalOrders(userId, existing);
    return;
  }
  await deleteDoc(doc(db, 'orders', orderId));
  await deleteDoc(doc(db, 'availability', orderId)).catch(() => {
    // Ignore if availability doc does not exist
  });
}

export async function saveUserCart(userId: string, items: CartItem[]): Promise<void> {
  writeLocalCart(userId, items);
  try {
    await setDoc(doc(db, 'carts', userId), {
      userId,
      items: items.slice(0, 50),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    if (!isPermissionDeniedError(error)) {
      console.warn('Save cart warning:', buildFirestoreErrorInfo(error, OperationType.WRITE, `carts/${userId}`));
    }
  }
}

export async function loadUserCart(userId: string): Promise<CartItem[] | null> {
  try {
    const snap = await getDoc(doc(db, 'carts', userId));
    if (snap.exists()) {
      const data = snap.data() as { items?: CartItem[] };
      return Array.isArray(data.items) ? data.items : [];
    }
    return readLocalCart(userId);
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      return readLocalCart(userId);
    }
    return readLocalCart(userId);
  }
}

interface CompressedImageResult {
  dataUrl: string;
  blob: Blob;
  extension: string;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/webp';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function loadImageElement(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(objectUrl) });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Arquivo selecionado não é uma imagem válida.'));
    };
    img.src = objectUrl;
  });
}

async function compressImageLightly(file: File): Promise<CompressedImageResult> {
  const { img, cleanup } = await loadImageElement(file);
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto gráfico indisponível.');
    }

    const attempts = [
      { maxDim: 800, quality: 0.78 },
      { maxDim: 700, quality: 0.7 },
      { maxDim: 560, quality: 0.62 },
      { maxDim: 440, quality: 0.54 },
    ];

    let bestDataUrl = '';
    for (const { maxDim, quality } of attempts) {
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const width = Math.max(1, Math.round((img.width || 1) * scale));
      const height = Math.max(1, Math.round((img.height || 1) * scale));

      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const webp = canvas.toDataURL('image/webp', quality);
      // Use WebP when browser supports encoding it; fallback to JPEG with white background
      let candidate = webp;
      if (!webp.startsWith('data:image/webp')) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        candidate = canvas.toDataURL('image/jpeg', quality);
      }

      bestDataUrl = candidate;
      if (candidate.length <= 180000) {
        break;
      }
    }

    const blob = dataUrlToBlob(bestDataUrl);
    const extension = bestDataUrl.startsWith('data:image/webp') ? 'webp' : 'jpg';
    return { dataUrl: bestDataUrl, blob, extension };
  } finally {
    cleanup();
  }
}

export async function uploadKitImage(file: File, prefix = 'kit'): Promise<string> {
  const { dataUrl, blob, extension } = await compressImageLightly(file);
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '_');
  const storageRef = ref(storage, `kits/${safePrefix}-${Date.now()}.${extension}`);
  try {
    const uploadPromise = uploadBytes(storageRef, blob, { contentType: blob.type }).then(() =>
      getDownloadURL(storageRef)
    );
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Storage upload timeout')), 3500)
    );
    return await Promise.race([uploadPromise, timeoutPromise]);
  } catch {
    return dataUrl;
  }
}

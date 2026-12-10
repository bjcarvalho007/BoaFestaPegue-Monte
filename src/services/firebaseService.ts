/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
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
  OrderStatus,
} from '../types';
import { CONTACT_EMAIL, WHATSAPP_NUMBER } from '../constants';
import { CATEGORIES } from '../data/mockData';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'BOA FESTA',
  storeSubtitle: 'Pegue & Monte',
  heroBadge: 'Celebre com estilo',
  heroTitleLine1: 'A Festa',
  heroTitleLine2: 'Dos Seus',
  heroTitleHighlight: 'Sonhos',
  heroDescription:
    'Kits decorativos Pegue & Monte. A solução prática, econômica e elegante para transformar qualquer ambiente.',
  heroImage:
    'https://images.unsplash.com/photo-1530103043960-ef38714abb15?auto=format&fit=crop&w=1200&q=80',
  location: 'Araguaína - TO',
  whatsappNumber: WHATSAPP_NUMBER,
  contactEmail: CONTACT_EMAIL,
  instagramUrl: 'https://www.instagram.com/boa_festapegueemonte?igsh=aGE2bDZuMmNhbHJi',
  categories: CATEGORIES,
};

const LOCAL_ORDERS_KEY = 'boa_festa_saved_orders_v1';
const LOCAL_CART_KEY = 'boa_festa_saved_cart_v1';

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

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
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
  return result.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(
  user: User,
  onPermissionDenied?: () => void
): Promise<UserProfile> {
  const email = (user.email || '').trim().toLowerCase();
  const isDefaultAdmin = isAdminEmail(email);
  const userRef = doc(db, 'users', user.uid);
  const now = new Date().toISOString();

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      const role = isDefaultAdmin ? 'admin' : data.role || 'client';
      const updated: UserProfile = {
        uid: user.uid,
        email: user.email || data.email,
        displayName: user.displayName || data.displayName || 'Cliente',
        ...(user.photoURL ? { photoURL: user.photoURL } : data.photoURL ? { photoURL: data.photoURL } : {}),
        role,
        createdAt: data.createdAt || now,
        updatedAt: now,
      };
      if (data.role !== role || data.displayName !== updated.displayName) {
        await setDoc(userRef, updated, { merge: true });
      }
      return updated;
    }

    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Cliente'),
      ...(user.photoURL ? { photoURL: user.photoURL } : {}),
      role: isDefaultAdmin ? 'admin' : 'client',
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(userRef, newProfile);
    return newProfile;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      onPermissionDenied?.();
    } else {
      console.warn('User profile sync warning:', buildFirestoreErrorInfo(error, OperationType.WRITE, `users/${user.uid}`));
    }
    return {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Cliente'),
      ...(user.photoURL ? { photoURL: user.photoURL } : {}),
      role: isDefaultAdmin ? 'admin' : 'client',
      createdAt: now,
    };
  }
}

export function subscribeToProducts(
  onData: (products: Product[]) => void,
  onPermissionDenied?: () => void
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
        onPermissionDenied?.();
        return;
      }
      console.warn('Products listener warning:', buildFirestoreErrorInfo(error, OperationType.LIST, 'products'));
    }
  );
}

export async function saveProduct(product: Product): Promise<void> {
  await setDoc(doc(db, 'products', product.id), {
    id: product.id,
    name: product.name.trim().slice(0, 160),
    description: product.description.trim().slice(0, 1000),
    price: Number(product.price) || 0,
    category: product.category.trim().slice(0, 80),
    image: product.image.trim(),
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
    batch.set(doc(db, 'products', product.id), {
      ...product,
      updatedAt: now,
    });
  }
  await batch.commit();
}

export function subscribeToStoreSettings(
  onData: (settings: StoreSettings | null) => void,
  onPermissionDenied?: () => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'settings', 'store'),
    (snapshot) => {
      if (snapshot.exists()) {
        onData({ ...DEFAULT_STORE_SETTINGS, ...(snapshot.data() as Partial<StoreSettings>) });
      } else {
        onData(null);
      }
    },
    (error) => {
      if (isPermissionDeniedError(error)) {
        onPermissionDenied?.();
        return;
      }
      console.warn('Settings listener warning:', buildFirestoreErrorInfo(error, OperationType.GET, 'settings/store'));
    }
  );
}

export async function saveStoreSettings(settings: StoreSettings): Promise<void> {
  await setDoc(doc(db, 'settings', 'store'), settings);
}

export function subscribeToReviews(
  onData: (reviews: Review[]) => void,
  onPermissionDenied?: () => void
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
        onPermissionDenied?.();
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
  await addDoc(collection(db, 'reviews'), {
    author: review.author.trim().slice(0, 100),
    text: review.text.trim().slice(0, 800),
    rating: Math.min(5, Math.max(1, Number(review.rating) || 5)),
    date: new Date().toISOString(),
    ...(userId ? { userId } : {}),
  });
}

export async function deleteReviewFromFirestore(reviewId: string): Promise<void> {
  await deleteDoc(doc(db, 'reviews', reviewId));
}

export async function saveOrder(
  order: Omit<SavedOrder, 'id' | 'createdAt'>,
  onPermissionDenied?: () => void
): Promise<string> {
  const createdAt = new Date().toISOString();
  const payload = {
    userId: order.userId,
    customerName: order.customerName.slice(0, 120),
    customerEmail: order.customerEmail.slice(0, 200),
    items: order.items.slice(0, 50),
    total: Number(order.total) || 0,
    ...(order.eventDate ? { eventDate: order.eventDate.slice(0, 40) } : {}),
    ...(order.notes ? { notes: order.notes.slice(0, 500) } : {}),
    status: order.status,
    createdAt,
  };

  try {
    const docRef = await addDoc(collection(db, 'orders'), payload);
    return docRef.id;
  } catch (error) {
    if (isPermissionDeniedError(error)) {
      onPermissionDenied?.();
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
  onPermissionDenied?: () => void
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
        onPermissionDenied?.();
        onData(readLocalOrders(userId));
        return;
      }
      console.warn('User orders listener warning:', buildFirestoreErrorInfo(error, OperationType.LIST, 'orders'));
    }
  );
}

export function subscribeToAllOrders(
  onData: (orders: SavedOrder[]) => void,
  onPermissionDenied?: () => void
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
        onPermissionDenied?.();
        return;
      }
      console.warn('All orders listener warning:', buildFirestoreErrorInfo(error, OperationType.LIST, 'orders'));
    }
  );
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  await updateDoc(doc(db, 'orders', orderId), { status });
}

export async function deleteOrder(orderId: string, userId?: string): Promise<void> {
  if (orderId.startsWith('local-') && userId) {
    const existing = readLocalOrders(userId).filter((o) => o.id !== orderId);
    writeLocalOrders(userId, existing);
    return;
  }
  await deleteDoc(doc(db, 'orders', orderId));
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

function compressImageToDataUrl(file: File, maxDim = 900, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo de imagem.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo selecionado não é uma imagem válida.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Contexto gráfico indisponível.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const webp = canvas.toDataURL('image/webp', quality);
        if (webp.length < 350000) {
          resolve(webp);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadKitImage(file: File, prefix = 'kit'): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `kits/${prefix}-${Date.now()}-${safeName}`);
  try {
    const uploadPromise = uploadBytes(storageRef, file).then(() => getDownloadURL(storageRef));
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Storage upload timeout')), 8000)
    );
    return await Promise.race([uploadPromise, timeoutPromise]);
  } catch {
    return await compressImageToDataUrl(file);
  }
}

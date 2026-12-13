/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { onAuthStateChanged } from 'firebase/auth';
import Navbar from './components/Navbar';
import ProductCard from './components/ProductCard';
import Cart from './components/Cart';
import Testimonials from './components/Testimonials';
import FloatingWhatsApp from './components/FloatingWhatsApp';
import FloatingCartButton from './components/FloatingCartButton';
import FloatingScrollTop from './components/FloatingScrollTop';
import ReviewForm from './components/ReviewForm';
import ImageModal from './components/ImageModal';
import AuthModal from './components/AuthModal';
import ClientOrdersModal from './components/ClientOrdersModal';
import ClientProfileModal from './components/ClientProfileModal';
import AdminDashboardModal, { AdminTab } from './components/AdminDashboardModal';
import PWAUpdateBanner from './components/PWAUpdateBanner';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  computeLogoSignature,
  syncDocumentPwaBranding,
  purgePwaAssetCachesAndUpdateSW,
  PWA_APPLIED_LOGO_KEY,
  PWA_UPDATED_NOTICE_KEY,
} from './utils/pwaBranding';
import { PRODUCTS, REVIEWS } from './data/mockData';
import {
  Product,
  CartItem,
  Review,
  StoreSettings,
  SavedOrder,
  UserProfile,
  AvailabilitySlot,
  OrderStatus,
  PaymentMethod,
  FulfillmentType,
  NotificationSoundId,
} from './types';
import { getImageUrl, getGoogleDriveFallbackUrl } from './utils/image';
import { sanitizeExternalUrl, sanitizeMailtoEmail } from './utils/security';
import {
  initNotificationAudioUnlock,
  playNotificationSound,
  resolveEffectiveNotificationSound,
  getDeviceNotificationPermission,
  requestDeviceNotificationPermission,
  showDeviceNotification,
  DeviceNotificationStatus,
} from './utils/notificationSound';
import {
  syncPushSubscription,
  unsubscribeFromPush,
  notifyAdminsViaPush,
} from './utils/pushClient';
import { auth } from './firebase';
import {
  DEFAULT_STORE_SETTINGS,
  ensureUserProfile,
  logoutUser,
  subscribeToProducts,
  subscribeToStoreSettings,
  subscribeToReviews,
  addReviewToFirestore,
  deleteReviewFromFirestore,
  deleteProduct,
  seedInitialProducts,
  saveStoreSettings,
  subscribeToUserOrders,
  subscribeToAllOrders,
  subscribeToAllUsers,
  subscribeToAvailability,
  normalizeProductStock,
  saveOrder,
  deleteOrder,
  requestOrderCancellation,
  loadUserCart,
  saveUserCart,
  isAdminEmail,
  completeRedirectSignIn,
} from './services/firebaseService';
import {
  applyFontScaleToDocument,
  readCachedProducts,
  readCachedReviews,
  readCachedStoreSettings,
  writeCachedProducts,
  writeCachedReviews,
  writeCachedStoreSettings,
} from './utils/storeCache';
import {
  ArrowRight,
  Sparkles,
  Instagram,
  Mail,
  MapPin,
  Check,
  Pencil,
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  Bell,
  Tag,
  ShoppingCart,
  Megaphone,
  BellRing,
  X,
  Search,
} from 'lucide-react';

const DISMISSED_ANNOUNCEMENT_KEY = 'boa_festa_dismissed_announcement_v1';
const DISMISSED_PUSH_PROMPT_KEY = 'boa_festa_dismissed_push_prompt_v1';

export default function App() {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');

  const [cachedBootSettings] = useState<StoreSettings | null>(() => readCachedStoreSettings());
  const [cachedBootProducts] = useState<Product[] | null>(() => readCachedProducts());
  const [cachedBootReviews] = useState<Review[] | null>(() => readCachedReviews());

  const [firestoreProducts, setFirestoreProducts] = useState<Product[] | null>(
    () => cachedBootProducts
  );
  const [storeSettings, setStoreSettings] = useState<StoreSettings>(
    () =>
      cachedBootSettings
        ? { ...DEFAULT_STORE_SETTINGS, ...cachedBootSettings }
        : DEFAULT_STORE_SETTINGS
  );
  const [firestoreReviews, setFirestoreReviews] = useState<Review[] | null>(
    () => cachedBootReviews
  );
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [reviewsLoaded, setReviewsLoaded] = useState(false);
  const [bootTimedOut, setBootTimedOut] = useState(false);
  const hasInitialCache = Boolean(cachedBootSettings && cachedBootProducts !== null);
  const isInitialLoading =
    !hasInitialCache && !(settingsLoaded && productsLoaded && reviewsLoaded) && !bootTimedOut;

  const [permissionErrors, setPermissionErrors] = useState<Record<string, string>>({});
  const firestorePermissionDenied = Object.keys(permissionErrors).length > 0;
  const permissionErrorDetails = Object.values<string>(permissionErrors);

  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userOrders, setUserOrders] = useState<SavedOrder[]>([]);
  const [allOrders, setAllOrders] = useState<SavedOrder[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [availabilitySlots, setAvailabilitySlots] = useState<AvailabilitySlot[]>([]);

  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalSubtitle, setAuthModalSubtitle] = useState<string | undefined>(undefined);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isOrdersModalOpen, setIsOrdersModalOpen] = useState(false);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('products');
  const [adminEditingProduct, setAdminEditingProduct] = useState<Product | null>(null);
  const [adminEditingReview, setAdminEditingReview] = useState<Review | null>(null);
  const [previewModal, setPreviewModal] = useState<{
    src: string;
    alt: string;
    product?: Product | null;
  } | null>(null);
  const [appToast, setAppToast] = useState<string | null>(null);
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);
  const [dismissedClientAlert, setDismissedClientAlert] = useState(false);
  const [dismissedAnnouncementKey, setDismissedAnnouncementKey] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DISMISSED_ANNOUNCEMENT_KEY);
    } catch {
      return null;
    }
  });
  const [devicePushStatus, setDevicePushStatus] = useState<DeviceNotificationStatus>(() =>
    getDeviceNotificationPermission()
  );
  const [dismissedPushPrompt, setDismissedPushPrompt] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISSED_PUSH_PROMPT_KEY) === '1';
    } catch {
      return false;
    }
  });
  const { isInstalled, isIOS, hasSwUpdate } = usePWAInstall();
  const [hasLogoUpdate, setHasLogoUpdate] = useState(false);
  const [isUpdatingLogo, setIsUpdatingLogo] = useState(false);
  const [dismissedLogoBanner, setDismissedLogoBanner] = useState(false);
  const [justUpdatedLogoNotice, setJustUpdatedLogoNotice] = useState<boolean>(() => {
    try {
      const flag = sessionStorage.getItem(PWA_UPDATED_NOTICE_KEY) === '1';
      if (flag) {
        sessionStorage.removeItem(PWA_UPDATED_NOTICE_KEY);
      }
      return flag;
    } catch {
      return false;
    }
  });

  const hasLoadedCartForUid = useRef<string | null>(null);
  const seenPendingOrderIdsRef = useRef<Set<string> | null>(null);
  const seenClientOrderStateRef = useRef<
    Map<string, { status: OrderStatus; adminNoticeAt?: string }> | null
  >(null);
  const storeNotificationSoundRef = useRef<NotificationSoundId | undefined>(
    storeSettings.notificationSound
  );
  const seenAnnouncementAtRef = useRef<string | null>(null);
  const isAdminRef = useRef<boolean>(false);

  useEffect(() => {
    storeNotificationSoundRef.current = storeSettings.notificationSound;
  }, [storeSettings.notificationSound]);

  useEffect(() => {
    isAdminRef.current = userProfile?.role === 'admin';
  }, [userProfile?.role]);

  useEffect(() => {
    if (authReady && userProfile && devicePushStatus === 'granted') {
      void syncPushSubscription(userProfile);
    }
  }, [authReady, userProfile, devicePushStatus]);

  const showToast = (msg: string) => {
    setAppToast(msg);
    setTimeout(() => setAppToast(null), 4000);
  };

  const reportPermissionDenied = (channel: string, detail?: string) => {
    setPermissionErrors((prev) => ({
      ...prev,
      [channel]: detail || channel,
    }));
  };

  const clearPermissionChannel = (channel: string) => {
    setPermissionErrors((prev) => {
      if (!(channel in prev)) return prev;
      const next = { ...prev };
      delete next[channel];
      return next;
    });
  };

  useEffect(() => {
    initNotificationAudioUnlock();
    void completeRedirectSignIn().catch(() => {
      showToast('Não foi possível concluir o login com Google. Tente novamente.');
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        clearPermissionChannel('profile');
        const profile = await ensureUserProfile(firebaseUser, (detail) =>
          reportPermissionDenied('profile', detail)
        );
        setUserProfile(profile);
      } else {
        setUserProfile(null);
        setUserOrders([]);
        setAllOrders([]);
        setAllUsers([]);
        setPermissionErrors((prev) => {
          const next = { ...prev };
          delete next.profile;
          delete next.userOrders;
          delete next.allOrders;
          delete next.allUsers;
          return next;
        });
        hasLoadedCartForUid.current = null;
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    applyFontScaleToDocument(storeSettings.fontScale);
    syncDocumentPwaBranding(storeSettings);
  }, [
    storeSettings.fontScale,
    storeSettings.storeName,
    storeSettings.storeSubtitle,
    storeSettings.logoUrl,
    storeSettings.pwaIconUrl,
    storeSettings.logoUpdatedAt,
  ]);

  const currentLogoSig = useMemo(
    () => computeLogoSignature(storeSettings),
    [storeSettings.logoUrl, storeSettings.pwaIconUrl, storeSettings.logoUpdatedAt]
  );

  useEffect(() => {
    if (!settingsLoaded) return;
    try {
      const applied = localStorage.getItem(PWA_APPLIED_LOGO_KEY);
      if (applied === null) {
        if (!isInstalled) {
          localStorage.setItem(PWA_APPLIED_LOGO_KEY, currentLogoSig);
          setHasLogoUpdate(false);
        } else {
          setHasLogoUpdate(true);
        }
        return;
      }
      setHasLogoUpdate(isInstalled && applied !== currentLogoSig);
    } catch {
      setHasLogoUpdate(false);
    }
  }, [settingsLoaded, isInstalled, currentLogoSig]);

  const handleTriggerLogoUpdate = async () => {
    setIsUpdatingLogo(true);
    try {
      await purgePwaAssetCachesAndUpdateSW();
      syncDocumentPwaBranding(storeSettings);
      try {
        localStorage.setItem(PWA_APPLIED_LOGO_KEY, currentLogoSig);
        sessionStorage.setItem(PWA_UPDATED_NOTICE_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      setHasLogoUpdate(false);
      window.location.reload();
    } catch {
      setIsUpdatingLogo(false);
      showToast('Não foi possível atualizar agora. Tente novamente.');
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => setBootTimedOut(true), 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const unsubProducts = subscribeToProducts(
      (items) => {
        clearPermissionChannel('products');
        setFirestoreProducts(items);
        writeCachedProducts(items);
        setProductsLoaded(true);
      },
      (detail) => {
        reportPermissionDenied('products', detail);
        setProductsLoaded(true);
      }
    );
    const unsubSettings = subscribeToStoreSettings(
      (settings) => {
        clearPermissionChannel('settings');
        setSettingsLoaded(true);
        if (settings) {
          const incomingSentAt = settings.announcementSentAt || '';
          const incomingMessage = settings.announcementMessage || '';
          if (
            seenAnnouncementAtRef.current !== null &&
            incomingMessage &&
            incomingSentAt &&
            incomingSentAt !== seenAnnouncementAtRef.current
          ) {
            setDismissedAnnouncementKey(null);
            try {
              localStorage.removeItem(DISMISSED_ANNOUNCEMENT_KEY);
            } catch {
              // Ignore storage errors
            }
            const soundToPlay = isAdminRef.current
              ? resolveEffectiveNotificationSound(settings.notificationSound)
              : settings.notificationSound || 'chime';
            playNotificationSound(soundToPlay);
            const announcementHeadline = settings.announcementTitle || 'Aviso Boa Festa';
            void showDeviceNotification(announcementHeadline, {
              body: incomingMessage,
              tag: `boa-festa-aviso-${incomingSentAt}`,
            });
            showToast(`${announcementHeadline}: ${incomingMessage}`);
          }
          seenAnnouncementAtRef.current = incomingSentAt;
          const merged = { ...DEFAULT_STORE_SETTINGS, ...settings };
          setStoreSettings(merged);
          writeCachedStoreSettings(merged);
        }
      },
      (detail) => {
        reportPermissionDenied('settings', detail);
        setSettingsLoaded(true);
      }
    );
    const unsubReviews = subscribeToReviews(
      (items) => {
        clearPermissionChannel('reviews');
        setFirestoreReviews(items);
        writeCachedReviews(items);
        setReviewsLoaded(true);
      },
      (detail) => {
        reportPermissionDenied('reviews', detail);
        setReviewsLoaded(true);
      }
    );
    const unsubAvailability = subscribeToAvailability(
      (slots) => {
        clearPermissionChannel('availability');
        setAvailabilitySlots(slots);
      },
      (detail) => reportPermissionDenied('availability', detail)
    );
    return () => {
      unsubProducts();
      unsubSettings();
      unsubReviews();
      unsubAvailability();
    };
  }, []);

  const uid = userProfile?.uid;
  const isAdmin = userProfile?.role === 'admin';

  useEffect(() => {
    if (!authReady || !uid) {
      seenClientOrderStateRef.current = null;
      return;
    }

    const unsubOrders = subscribeToUserOrders(
      uid,
      (orders) => {
        clearPermissionChannel('userOrders');
        const nextMap = new Map<string, { status: OrderStatus; adminNoticeAt?: string }>();
        let newlyAccepted = false;
        let newlyRejected = false;
        let newlyCancelled = false;
        let newlyCompleted = false;
        let newAdminNoticeText: string | null = null;

        for (const order of orders) {
          nextMap.set(order.id, {
            status: order.status,
            adminNoticeAt: order.adminNoticeAt,
          });
          const prev = seenClientOrderStateRef.current?.get(order.id);
          if (seenClientOrderStateRef.current !== null && prev) {
            if (prev.status !== order.status) {
              if (order.status === 'confirmed') newlyAccepted = true;
              if (order.status === 'rejected') newlyRejected = true;
              if (order.status === 'cancelled') newlyCancelled = true;
              if (order.status === 'completed') newlyCompleted = true;
            }
            if (
              order.adminNotice &&
              order.adminNoticeAt &&
              order.adminNoticeAt !== prev.adminNoticeAt
            ) {
              newAdminNoticeText = order.adminNotice;
            }
          }
        }

        const soundToPlay = isAdminRef.current
          ? resolveEffectiveNotificationSound(storeNotificationSoundRef.current)
          : storeNotificationSoundRef.current || 'chime';
        let playedSound = false;

        if (newlyAccepted) {
          setDismissedClientAlert(false);
          playNotificationSound(soundToPlay);
          playedSound = true;
          void showDeviceNotification('Pedido Aceito! · Boa Festa', {
            body: 'Boa notícia! Sua reserva foi aceita pelo administrador.',
            tag: 'boa-festa-order-confirmed',
          });
          showToast('Boa notícia! Seu pedido foi ACEITO!');
        }
        if (newlyCancelled) {
          if (!playedSound) {
            playNotificationSound(soundToPlay);
            playedSound = true;
          }
          void showDeviceNotification('Pedido Cancelado · Boa Festa', {
            body: 'Seu pedido de cancelamento foi aprovado pelo administrador.',
            tag: 'boa-festa-order-cancelled',
          });
          if (!newlyAccepted) {
            showToast('Cancelamento aprovado: pedido cancelado.');
          }
        }
        if (newlyRejected) {
          if (!playedSound) {
            playNotificationSound(soundToPlay);
            playedSound = true;
          }
          void showDeviceNotification('Horário Indisponível · Boa Festa', {
            body: 'Um dos seus pedidos ficou indisponível neste horário. Confira os detalhes.',
            tag: 'boa-festa-order-rejected',
          });
          if (!newlyAccepted && !newlyCancelled) {
            showToast('Atualização: um pedido ficou indisponível neste horário.');
          }
        }
        if (newlyCompleted) {
          if (!playedSound) {
            playNotificationSound(soundToPlay);
            playedSound = true;
          }
          void showDeviceNotification('Pedido Concluído · Boa Festa', {
            body: 'Seu pedido foi marcado como concluído. Obrigado por escolher a Boa Festa!',
            tag: 'boa-festa-order-completed',
          });
          if (!newlyAccepted && !newlyCancelled && !newlyRejected) {
            showToast('Seu pedido foi concluído! Obrigado por celebrar com a Boa Festa.');
          }
        }
        if (newAdminNoticeText) {
          if (!playedSound) {
            playNotificationSound(soundToPlay);
            playedSound = true;
          }
          void showDeviceNotification('Novo Aviso sobre seu Pedido · Boa Festa', {
            body: newAdminNoticeText,
            tag: 'boa-festa-order-notice',
          });
          showToast(`Aviso no seu pedido: ${newAdminNoticeText}`);
        }

        seenClientOrderStateRef.current = nextMap;
        setUserOrders(orders);
      },
      (detail) => reportPermissionDenied('userOrders', detail)
    );

    if (hasLoadedCartForUid.current !== uid) {
      hasLoadedCartForUid.current = uid;
      void loadUserCart(uid).then((saved) => {
        if (saved && saved.length > 0) {
          setCartItems((prev) => {
            if (prev.length === 0) return saved;
            const merged = [...prev];
            for (const sItem of saved) {
              if (!merged.some((m) => m.id === sItem.id)) {
                merged.push(sItem);
              }
            }
            return merged;
          });
        }
      });
    }

    return () => {
      unsubOrders();
    };
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !isAdmin) {
      seenPendingOrderIdsRef.current = null;
      return;
    }
    const unsubAllOrders = subscribeToAllOrders(
      (orders) => {
        clearPermissionChannel('allOrders');
        const pendingKeys = new Set(
          orders
            .filter((o) => o.status === 'sent_whatsapp' || o.status === 'cancel_requested')
            .map((o) => `${o.id}:${o.status}`)
        );
        if (seenPendingOrderIdsRef.current !== null) {
          let hasNewOrder = false;
          let hasNewCancelRequest = false;
          pendingKeys.forEach((key) => {
            if (!seenPendingOrderIdsRef.current?.has(key)) {
              if (key.endsWith(':cancel_requested')) {
                hasNewCancelRequest = true;
              } else {
                hasNewOrder = true;
              }
            }
          });
          const soundToPlay = resolveEffectiveNotificationSound(
            storeNotificationSoundRef.current
          );
          if (hasNewCancelRequest) {
            playNotificationSound(soundToPlay);
            void showDeviceNotification('Solicitação de Cancelamento · Boa Festa', {
              body: 'Um cliente solicitou o cancelamento de um pedido. Toque para revisar.',
              tag: 'boa-festa-admin-cancel',
            });
            showToast('Solicitação de cancelamento recebida! Verifique no Painel Admin.');
          } else if (hasNewOrder) {
            playNotificationSound(soundToPlay);
            void showDeviceNotification('Novo Pedido Recebido! · Boa Festa', {
              body: 'Um cliente enviou um novo pedido para verificação e aceite.',
              tag: 'boa-festa-admin-new-order',
            });
            showToast('Novo pedido recebido! Verifique e aceite no Painel Admin.');
          }
        }
        seenPendingOrderIdsRef.current = pendingKeys;
        setAllOrders(orders);
      },
      (detail) => reportPermissionDenied('allOrders', detail)
    );
    const unsubAllUsers = subscribeToAllUsers(
      (users) => {
        clearPermissionChannel('allUsers');
        setAllUsers(users);
      },
      (detail) => reportPermissionDenied('allUsers', detail)
    );
    return () => {
      unsubAllOrders();
      unsubAllUsers();
    };
  }, [authReady, isAdmin]);

  useEffect(() => {
    if (!uid || hasLoadedCartForUid.current !== uid) return;
    const timer = setTimeout(() => {
      void saveUserCart(uid, cartItems);
    }, 1000);
    return () => clearTimeout(timer);
  }, [uid, cartItems]);

  const isUsingFallbackProducts =
    (!firestoreProducts || firestoreProducts.length === 0) && !storeSettings.catalogInitialized;
  const products = useMemo(() => {
    if (firestoreProducts && firestoreProducts.length > 0) return firestoreProducts;
    if (storeSettings.catalogInitialized) return [];
    return PRODUCTS;
  }, [firestoreProducts, storeSettings.catalogInitialized]);

  const reviews = useMemo(() => {
    if (firestoreReviews && firestoreReviews.length > 0) return firestoreReviews;
    if (storeSettings.reviewsInitialized) return [];
    return REVIEWS;
  }, [firestoreReviews, storeSettings.reviewsInitialized]);

  const categories = storeSettings.categories.length > 0 ? storeSettings.categories : ['Todos'];
  const howItWorksSteps = Array.isArray(storeSettings.howItWorksSteps)
    ? storeSettings.howItWorksSteps
    : DEFAULT_STORE_SETTINGS.howItWorksSteps || [];

  const heroProducts = useMemo(() => {
    const withImage = products.filter((p) => Boolean(p.image && p.image.trim()));
    if (withImage.length > 0) return withImage;
    if (products.length > 0) return products;
    return storeSettings.catalogInitialized ? [] : PRODUCTS;
  }, [products, storeSettings.catalogInitialized]);

  useEffect(() => {
    setHeroSlideIndex((prev) => (prev >= heroProducts.length ? 0 : prev));
  }, [heroProducts.length]);

  useEffect(() => {
    if (heroProducts.length <= 1 || isHeroPaused) return;
    const timer = setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % heroProducts.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [heroProducts.length, isHeroPaused]);

  const safeHeroIndex = heroSlideIndex % Math.max(1, heroProducts.length);
  const activeHeroProduct = heroProducts[safeHeroIndex] || null;
  const activeHeroImage = activeHeroProduct?.image || storeSettings.heroImage || PRODUCTS[0].image;
  const activeHeroHasPromo = Boolean(
    activeHeroProduct &&
      typeof activeHeroProduct.originalPrice === 'number' &&
      activeHeroProduct.originalPrice > activeHeroProduct.price &&
      activeHeroProduct.price >= 0
  );
  const activeHeroDiscountPercent =
    activeHeroHasPromo && activeHeroProduct.originalPrice! > 0
      ? Math.round(
          ((activeHeroProduct.originalPrice! - activeHeroProduct.price) /
            activeHeroProduct.originalPrice!) *
            100
        )
      : 0;

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesSearch =
        product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = selectedCategory === 'Todos' || product.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [products, searchQuery, selectedCategory]);

  const pendingApprovalOrders = useMemo(
    () => allOrders.filter((o) => o.status === 'sent_whatsapp'),
    [allOrders]
  );

  const pendingCancelOrders = useMemo(
    () => allOrders.filter((o) => o.status === 'cancel_requested'),
    [allOrders]
  );

  const adminActionCount = pendingApprovalOrders.length + pendingCancelOrders.length;

  const clientConfirmedOrders = useMemo(
    () => userOrders.filter((o) => o.status === 'confirmed'),
    [userOrders]
  );

  const handleAddToCart = (product: Product, quantity: number = 1) => {
    const maxStock = normalizeProductStock(product.stock);
    if (maxStock === 0) {
      showToast('Este kit está temporariamente indisponível.');
      return;
    }
    setCartItems((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        const nextQty = Math.min(maxStock, existing.quantity + quantity);
        if (nextQty === existing.quantity) {
          showToast(`Limite de ${maxStock} unidade(s) disponível em estoque.`);
        }
        return prev.map((item) =>
          item.id === product.id ? { ...item, quantity: nextQty } : item
        );
      }
      return [...prev, { ...product, quantity: Math.min(maxStock, Math.max(1, quantity)) }];
    });
    setIsCartOpen(true);
  };

  const handleRemoveFromCart = (id: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateQuantity = (id: string, quantity: number) => {
    setCartItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, quantity } : item))
    );
  };

  const handleUpdateItemDetails = (
    id: string,
    details: { itemNotes?: string; wantsPhoto?: boolean }
  ) => {
    setCartItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...details } : item))
    );
  };

  const handleAddReview = async (newReview: Omit<Review, 'id' | 'date'>) => {
    try {
      await addReviewToFirestore(newReview, userProfile?.uid);
      if (!storeSettings.reviewsInitialized) {
        await saveStoreSettings({ ...storeSettings, reviewsInitialized: true }).catch(() => {});
      }
      showToast('Depoimento publicado!');
    } catch {
      const fallbackReview: Review = {
        ...newReview,
        id: Date.now().toString(),
        date: new Date().toISOString(),
      };
      setFirestoreReviews((prev) => [fallbackReview, ...(prev || REVIEWS)]);
    }
  };

  const handleDeleteProductFromCatalog = async (product: Product) => {
    if (!isAdmin) return;
    try {
      if (isUsingFallbackProducts) {
        const remaining = PRODUCTS.filter((p) => p.id !== product.id);
        if (remaining.length > 0) {
          await seedInitialProducts(remaining);
        }
      }
      await deleteProduct(product.id);
      if (!storeSettings.catalogInitialized) {
        await saveStoreSettings({ ...storeSettings, catalogInitialized: true });
      }
      showToast(`Kit "${product.name}" excluído.`);
    } catch {
      showToast('Não foi possível excluir o kit.');
    }
  };

  const handleDeleteReviewFromSection = async (reviewId: string) => {
    if (!isAdmin) return;
    try {
      await deleteReviewFromFirestore(reviewId);
      if (!storeSettings.reviewsInitialized) {
        await saveStoreSettings({ ...storeSettings, reviewsInitialized: true });
      }
      showToast('Depoimento excluído.');
    } catch {
      showToast('Não foi possível excluir o depoimento.');
    }
  };

  const handleSaveOrder = async ({
    orderNumber,
    eventDate,
    eventTime,
    eventEndTime,
    customerPhone,
    notifyOnAccept,
    paymentMethod,
    fulfillmentType,
    deliveryAddress,
    notes,
    status,
  }: {
    orderNumber?: string;
    eventDate?: string;
    eventTime?: string;
    eventEndTime?: string;
    customerPhone?: string;
    notifyOnAccept?: boolean;
    paymentMethod?: PaymentMethod;
    fulfillmentType?: FulfillmentType;
    deliveryAddress?: string;
    notes?: string;
    status: 'saved' | 'sent_whatsapp';
  }) => {
    if (!userProfile || cartItems.length === 0) return;
    const total = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
    const effectivePhone = customerPhone?.trim() || userProfile.phone;
    const resolvedOrderNumber = orderNumber?.trim().toUpperCase();
    try {
      const orderId = await saveOrder(
        {
          orderNumber: resolvedOrderNumber,
          userId: userProfile.uid,
          customerName: userProfile.displayName,
          customerEmail: userProfile.email,
          customerPhone: effectivePhone,
          notifyOnAccept,
          paymentMethod,
          fulfillmentType,
          deliveryAddress,
          items: cartItems,
          total,
          eventDate,
          eventTime,
          eventEndTime,
          notes,
          status,
        },
        (detail) => reportPermissionDenied('writeOrder', detail)
      );
      if (orderId.startsWith('local-')) {
        setUserOrders((prev) => [
          {
            id: orderId,
            orderNumber: resolvedOrderNumber,
            userId: userProfile.uid,
            customerName: userProfile.displayName,
            customerEmail: userProfile.email,
            customerPhone: effectivePhone,
            notifyOnAccept,
            paymentMethod,
            fulfillmentType,
            deliveryAddress,
            items: cartItems,
            total,
            eventDate,
            eventTime,
            eventEndTime,
            notes,
            status,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
      if (status === 'sent_whatsapp') {
        void notifyAdminsViaPush({
          title: `Novo Pedido ${resolvedOrderNumber || ''} · Boa Festa`.trim(),
          body: `${userProfile.displayName} enviou um pedido de R$ ${total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}${eventDate ? ` para ${eventDate}` : ''}.`,
          tag: 'boa-festa-admin-new-order',
        });
        setCartItems([]);
        setIsCartOpen(false);
      }
      showToast(
        status === 'saved'
          ? `Pedido ${resolvedOrderNumber || ''} salvo em "Meus Pedidos"!`
          : `Pedido ${resolvedOrderNumber || ''} registrado! Avisaremos assim que for aceito.`
      );
    } catch {
      showToast('Não foi possível salvar o pedido.');
    }
  };

  const handleReorder = (order: SavedOrder) => {
    setCartItems(order.items);
    setIsCartOpen(true);
    showToast('Itens carregados no seu carrinho!');
  };

  const handleDeleteUserOrder = async (orderId: string) => {
    await deleteOrder(orderId, userProfile?.uid);
    if (orderId.startsWith('local-')) {
      setUserOrders((prev) => prev.filter((o) => o.id !== orderId));
    }
  };

  const handleRequestCancellation = async (order: SavedOrder, reason: string) => {
    try {
      await requestOrderCancellation(order, reason);
      if (order.id.startsWith('local-')) {
        setUserOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? {
                  ...o,
                  status: 'cancel_requested',
                  cancellationReason: reason.trim(),
                  cancellationRequestedAt: new Date().toISOString(),
                }
              : o
          )
        );
      }
      void notifyAdminsViaPush({
        title: 'Solicitação de Cancelamento · Boa Festa',
        body: `${order.customerName} pediu cancelamento: ${reason.trim().slice(0, 140)}`,
        tag: 'boa-festa-admin-cancel',
      });
      showToast('Solicitação de cancelamento enviada ao administrador.');
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar a solicitação de cancelamento.'
      );
      throw err;
    }
  };

  const handleLogout = async () => {
    await unsubscribeFromPush();
    await logoutUser();
    showToast('Você saiu da sua conta.');
  };

  const openAdminTab = (tab: AdminTab) => {
    setAdminEditingProduct(null);
    setAdminEditingReview(null);
    setAdminInitialTab(tab);
    setIsAdminModalOpen(true);
  };

  const heroTitleClass =
    storeSettings.heroTitleSize === 'sm'
      ? 'text-2xl sm:text-4xl md:text-5xl'
      : storeSettings.heroTitleSize === 'lg'
        ? 'text-4xl sm:text-6xl md:text-8xl'
        : storeSettings.heroTitleSize === 'xl'
          ? 'text-5xl sm:text-7xl md:text-8xl'
          : 'text-3xl sm:text-5xl md:text-7xl';

  const heroDescClass =
    storeSettings.heroDescSize === 'sm'
      ? 'text-xs md:text-sm'
      : storeSettings.heroDescSize === 'lg'
        ? 'text-base md:text-xl'
        : storeSettings.heroDescSize === 'xl'
          ? 'text-lg md:text-2xl'
          : 'text-sm md:text-lg';

  const sectionTitleClass =
    storeSettings.sectionTitleSize === 'sm'
      ? 'text-2xl md:text-3xl'
      : storeSettings.sectionTitleSize === 'lg'
        ? 'text-4xl md:text-6xl'
        : storeSettings.sectionTitleSize === 'xl'
          ? 'text-5xl md:text-7xl'
          : 'text-3xl md:text-5xl';

  if (isInitialLoading) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center px-6 text-center">
        <div className="w-12 h-12 rounded-full border-4 border-pink-100 border-t-pink-500 animate-spin mb-5" />
        <p className="text-sm font-display font-black uppercase tracking-widest text-gray-900">
          {storeSettings.storeName}
        </p>
        <p className="text-xs text-gray-400 mt-1">Carregando informações atualizadas...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      <Navbar
        storeName={storeSettings.storeName}
        storeSubtitle={storeSettings.storeSubtitle}
        logoUrl={storeSettings.logoUrl}
        pwaIconUrl={storeSettings.pwaIconUrl}
        logoDisplayMode={storeSettings.logoDisplayMode}
        logoHeight={storeSettings.logoHeight}
        brandTitleSize={storeSettings.brandTitleSize}
        onEditBrand={isAdmin ? () => openAdminTab('store') : undefined}
        hasLogoUpdate={hasLogoUpdate || (isInstalled && hasSwUpdate)}
        isUpdatingLogo={isUpdatingLogo}
        onTriggerLogoUpdate={handleTriggerLogoUpdate}
        contactEmail={storeSettings.contactEmail}
        instagramUrl={storeSettings.instagramUrl}
        cartCount={cartItems.reduce((acc, item) => acc + item.quantity, 0)}
        onCartClick={() => setIsCartOpen(true)}
        userProfile={userProfile}
        onOpenAuth={() => {
          setAuthModalSubtitle(undefined);
          setIsAuthModalOpen(true);
        }}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onOpenOrders={() => setIsOrdersModalOpen(true)}
        onOpenAdmin={() => openAdminTab('overview')}
        onOpenAdminOrders={() => openAdminTab('orders')}
        pendingOrdersCount={isAdmin ? adminActionCount : 0}
        clientConfirmedOrdersCount={!isAdmin ? clientConfirmedOrders.length : 0}
        onLogout={() => void handleLogout()}
      />

      <AnimatePresence>
        {appToast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-24 left-1/2 -translate-x-1/2 z-[120] bg-black text-white px-5 py-3 rounded-full text-xs font-bold shadow-2xl flex items-center gap-2"
          >
            <Check size={14} className="text-pink-400" />
            <span>{appToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {storeSettings.announcementMessage &&
        dismissedAnnouncementKey !==
          (storeSettings.announcementSentAt || storeSettings.announcementMessage) && (
          <div className="bg-pink-600 text-white px-4 py-3 text-xs flex flex-wrap items-center justify-center gap-3 shadow-sm">
            <span className="inline-flex items-center gap-2 font-semibold text-center">
              <Megaphone size={15} className="shrink-0" />
              <strong className="uppercase tracking-wide">
                {storeSettings.announcementTitle || 'Aviso'}:
              </strong>
              <span>{storeSettings.announcementMessage}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                const key =
                  storeSettings.announcementSentAt || storeSettings.announcementMessage || '';
                setDismissedAnnouncementKey(key);
                try {
                  localStorage.setItem(DISMISSED_ANNOUNCEMENT_KEY, key);
                } catch {
                  // Ignore storage quota errors
                }
              }}
              className="inline-flex items-center gap-1 bg-white/15 hover:bg-white/25 px-2.5 py-1 rounded-lg font-bold transition-colors"
              aria-label="Fechar aviso"
            >
              <X size={13} />
              Fechar
            </button>
          </div>
        )}

      {userProfile && devicePushStatus === 'default' && !dismissedPushPrompt && (
        <div className="bg-slate-900 text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-center gap-3">
          <span className="inline-flex items-center gap-2 font-medium text-center">
            <BellRing size={14} className="text-pink-400 shrink-0" />
            Receba avisos direto nas notificações do seu celular sobre pedidos e alterações.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void requestDeviceNotificationPermission().then((next) => {
                  setDevicePushStatus(next);
                  if (next === 'granted') {
                    void syncPushSubscription(userProfile);
                    playNotificationSound(
                      isAdmin
                        ? resolveEffectiveNotificationSound(storeSettings.notificationSound)
                        : storeSettings.notificationSound || 'chime'
                    );
                    void showDeviceNotification('Notificações Ativadas · Boa Festa', {
                      body: 'Agora você verá aceites, cancelamentos e avisos mesmo com o aplicativo fechado!',
                      tag: 'boa-festa-welcome',
                    });
                    showToast('Notificações no celular ativadas!');
                  }
                });
              }}
              className="bg-pink-500 hover:bg-pink-600 text-white px-3.5 py-1.5 rounded-lg font-bold transition-colors"
            >
              Ativar Notificações
            </button>
            <button
              type="button"
              onClick={() => {
                setDismissedPushPrompt(true);
                try {
                  localStorage.setItem(DISMISSED_PUSH_PROMPT_KEY, '1');
                } catch {
                  // Ignore storage errors
                }
              }}
              className="text-slate-300 hover:text-white font-semibold underline"
            >
              Agora não
            </button>
          </div>
        </div>
      )}

      {isAdmin && adminActionCount > 0 && !isAdminModalOpen && (
        <div className="bg-pink-50 border-b border-pink-200 px-4 py-3 text-xs text-pink-950 flex flex-wrap items-center justify-center gap-3">
          <span className="inline-flex items-center gap-2 font-bold">
            <Bell size={15} className="text-pink-600 animate-bounce shrink-0" />
            {pendingApprovalOrders.length > 0 && (
              <>
                {pendingApprovalOrders.length} pedido
                {pendingApprovalOrders.length > 1 ? 's aguardando' : ' aguardando'} aceitação
              </>
            )}
            {pendingApprovalOrders.length > 0 && pendingCancelOrders.length > 0 && ' · '}
            {pendingCancelOrders.length > 0 && (
              <>
                {pendingCancelOrders.length} solicitação
                {pendingCancelOrders.length > 1 ? 'ões' : ''} de cancelamento
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => openAdminTab('orders')}
            className="bg-pink-500 hover:bg-pink-600 text-white px-3.5 py-1.5 rounded-lg font-bold transition-colors"
          >
            Verificar Agora
          </button>
        </div>
      )}

      {!isAdmin &&
        userProfile &&
        clientConfirmedOrders.length > 0 &&
        !dismissedClientAlert &&
        !isOrdersModalOpen && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-3 text-xs text-emerald-950 flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 font-bold">
              <Check size={15} className="text-emerald-600 shrink-0" />
              Boa notícia, {userProfile.displayName.split(' ')[0]}! Você tem{' '}
              {clientConfirmedOrders.length} pedido
              {clientConfirmedOrders.length > 1 ? 's aceitos' : ' aceito'}!
            </span>
            <button
              type="button"
              onClick={() => setIsOrdersModalOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-lg font-bold transition-colors"
            >
              Ver Detalhes
            </button>
            <button
              type="button"
              onClick={() => setDismissedClientAlert(true)}
              className="text-emerald-700 hover:text-emerald-900 font-semibold underline"
            >
              Ocultar
            </button>
          </div>
        )}

      {userProfile &&
        isAdminEmail(userProfile.email) &&
        auth.currentUser &&
        !auth.currentUser.emailVerified && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-center gap-3">
            <span className="inline-flex items-center gap-2 font-semibold">
              <ShieldAlert size={15} className="text-amber-600 shrink-0" />
              E-mail administrativo ainda não verificado. Entre com o Google ou confirme seu e-mail no perfil para liberar o Painel Admin.
            </span>
            <button
              type="button"
              onClick={() => setIsProfileModalOpen(true)}
              className="bg-amber-600 hover:bg-amber-700 text-white px-3 py-1 rounded-lg font-bold transition-colors"
            >
              Verificar E-mail
            </button>
          </div>
        )}

      <main className="flex-1">
        <section className="relative min-h-[600px] lg:min-h-[85vh] flex items-center overflow-hidden bg-white">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_50%,rgba(244,114,182,0.08),transparent_50%)]" />

          {isAdmin && (
            <button
              type="button"
              onClick={() => openAdminTab('store')}
              className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20 flex items-center gap-1.5 bg-black/85 hover:bg-pink-500 text-white px-3.5 py-2 rounded-full text-[10px] font-bold uppercase tracking-wider shadow-lg transition-colors"
            >
              <Pencil size={12} />
              Editar Capa &amp; Textos
            </button>
          )}

          <div className="max-w-7xl mx-auto w-full grid lg:grid-cols-2 gap-8 lg:gap-16 items-center px-4 sm:px-6 md:px-12 relative z-10 py-8 md:py-16 lg:py-24">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
              className="text-center lg:text-left pt-2 lg:pt-0"
            >
              {storeSettings.heroBadge && (
                <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-pink-50 rounded-full text-[9px] md:text-xs font-bold text-pink-600 mb-4 lg:mb-8 uppercase tracking-[0.2em]">
                  <Sparkles size={12} />
                  {storeSettings.heroBadge}
                </div>
              )}
              <h1 className={`${heroTitleClass} font-display font-extrabold tracking-tight leading-[1.1] mb-2 lg:mb-6 uppercase text-gray-900 px-4 sm:px-0`}>
                {storeSettings.heroTitleLine1} <br className="hidden sm:block" />
                {storeSettings.heroTitleLine2} <br className="hidden sm:block" />
                <span className="text-pink-500">{storeSettings.heroTitleHighlight}</span>
              </h1>
              {storeSettings.location && (
                <div className="flex items-center justify-center lg:justify-start gap-2 mb-6 lg:mb-10 text-gray-400">
                  <MapPin size={14} className="text-pink-400" />
                  <span className="text-[10px] md:text-xs font-bold uppercase tracking-[0.2em]">
                    {storeSettings.location}
                  </span>
                </div>
              )}
              {storeSettings.heroDescription && (
                <p className={`${heroDescClass} text-gray-500 mb-6 lg:mb-12 max-w-sm sm:max-w-md mx-auto lg:mx-0 leading-relaxed font-light px-8 sm:px-0`}>
                  {storeSettings.heroDescription}
                </p>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 md:gap-4 px-8 sm:px-0 mb-8">
                <motion.a
                  href="#catalogo"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-3 bg-black text-white px-8 md:px-10 py-4 md:py-5 rounded-2xl text-[10px] md:text-xs font-black uppercase tracking-widest hover:bg-gray-800 transition-all shadow-xl shadow-gray-200"
                >
                  Ver Catálogo
                  <ArrowRight size={16} />
                </motion.a>
                <motion.a
                  href="#como-funciona"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-3 bg-pink-500 text-white px-8 md:px-10 py-4 md:py-5 rounded-2xl text-[10px] md:text-xs font-black uppercase tracking-widest hover:bg-pink-600 transition-all shadow-xl shadow-pink-200"
                >
                  Como Funciona
                </motion.a>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1.2, ease: 'easeOut' }}
              onMouseEnter={() => setIsHeroPaused(true)}
              onMouseLeave={() => setIsHeroPaused(false)}
              className="relative aspect-[4/3] sm:aspect-square lg:aspect-auto h-full min-h-[280px] sm:min-h-[420px] md:min-h-[480px] px-6 sm:px-0 group/hero"
            >
              <div className="absolute inset-6 sm:inset-0 bg-pink-100/50 rounded-[2rem] md:rounded-[4rem] rotate-3 -z-10" />
              <div
                onClick={() =>
                  setPreviewModal({
                    src: activeHeroImage,
                    alt: activeHeroProduct?.name || storeSettings.storeName,
                    product: activeHeroProduct,
                  })
                }
                className="relative w-full h-full overflow-hidden rounded-[2rem] md:rounded-[4rem] shadow-3xl bg-gray-100 cursor-pointer flex flex-col"
              >
                {activeHeroHasPromo && activeHeroProduct && (
                  <div className="shrink-0 z-20 bg-gradient-to-r from-pink-600 to-rose-500 text-white px-5 sm:px-7 py-3 flex flex-wrap items-center justify-between gap-2 shadow-md">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center gap-1 bg-white text-pink-600 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider shrink-0">
                        <Tag size={11} />
                        Promoção{activeHeroDiscountPercent >= 1 ? ` -${activeHeroDiscountPercent}%` : ''}
                      </span>
                      <span className="font-bold text-xs sm:text-sm truncate">
                        {activeHeroProduct.name}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2 text-xs sm:text-sm tabular-nums shrink-0">
                      <span className="line-through text-pink-100 text-[11px]">
                        R${' '}
                        {activeHeroProduct.originalPrice!.toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                      <span className="font-black text-white">
                        R${' '}
                        {activeHeroProduct.price.toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  </div>
                )}

                <div className="relative flex-1 min-h-0 overflow-hidden bg-gray-100">
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={`${safeHeroIndex}-${activeHeroProduct?.id || 'default'}-${activeHeroImage}`}
                      src={getImageUrl(activeHeroImage)}
                      alt={activeHeroProduct?.name || storeSettings.storeName}
                      initial={{ opacity: 0.25, scale: 1.03 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0.25 }}
                      transition={{ duration: 0.65, ease: 'easeOut' }}
                      className="w-full h-full object-cover grayscale-[5%] group-hover/hero:grayscale-0 transition-all duration-700"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        const attempt = Number(target.dataset.driveAttempt || '0') + 1;
                        const alt = getGoogleDriveFallbackUrl(activeHeroImage, attempt);
                        if (alt) {
                          target.dataset.driveAttempt = String(attempt);
                          target.src = alt;
                        }
                      }}
                    />
                  </AnimatePresence>

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/65 via-black/25 to-transparent" />

                  {activeHeroProduct && (
                    <div className="absolute bottom-4 left-4 sm:bottom-6 sm:left-7 xl:bottom-8 z-10 max-w-[65%] sm:max-w-[70%] bg-black/55 backdrop-blur-md text-white px-3.5 py-2 rounded-2xl border border-white/15 flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-pink-500 text-white flex items-center justify-center shrink-0">
                        <ShoppingCart size={13} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] sm:text-xs font-bold truncate">
                          {activeHeroProduct.name}
                        </p>
                        <p className="text-[10px] text-pink-200 font-semibold tabular-nums">
                          R${' '}
                          {activeHeroProduct.price.toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                          })}{' '}
                          · Clique para adicionar
                        </p>
                      </div>
                    </div>
                  )}

                  {heroProducts.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHeroSlideIndex(
                            (prev) => (prev - 1 + heroProducts.length) % heroProducts.length
                          );
                        }}
                        aria-label="Kit anterior"
                        className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-gray-900 shadow-lg flex items-center justify-center opacity-0 group-hover/hero:opacity-100 transition-opacity"
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHeroSlideIndex((prev) => (prev + 1) % heroProducts.length);
                        }}
                        aria-label="Próximo kit"
                        className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-gray-900 shadow-lg flex items-center justify-center opacity-0 group-hover/hero:opacity-100 transition-opacity"
                      >
                        <ChevronRight size={18} />
                      </button>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-4 right-4 sm:bottom-6 sm:right-7 flex items-center gap-1.5 bg-black/45 backdrop-blur-md px-3 py-1.5 rounded-full text-[10px] font-bold text-white tabular-nums"
                      >
                        {safeHeroIndex + 1} / {heroProducts.length}
                      </div>
                    </>
                  )}
                </div>
              </div>
              <div className="absolute -bottom-16 left-6 z-20 bg-white px-5 py-4 rounded-3xl shadow-xl border border-gray-100 hidden xl:block">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-pink-500 rounded-full flex items-center justify-center text-white font-bold text-sm">
                    {storeSettings.heroStatsNumber || '10+'}
                  </div>
                  <div>
                    <p className="font-bold text-[10px] uppercase">
                      {storeSettings.heroStatsTitle || 'Anos de Festa'}
                    </p>
                    <p className="text-[9px] text-gray-400">
                      {storeSettings.heroStatsSubtitle || 'Tradição em realizar sonhos'}
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        <section
          id="catalogo"
          className="scroll-mt-24 bg-gradient-to-b from-pink-50/90 via-rose-50/40 to-white border-y border-pink-200/80 py-6 md:py-8 px-4 sm:px-6 md:px-12 shadow-sm"
        >
          <div className="max-w-7xl mx-auto space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-black uppercase tracking-[0.25em] text-pink-600 mb-1">
                  Encontre seu produto ideal
                </p>
                <p className="text-xs sm:text-sm text-gray-600">
                  Pesquise pelo nome ou escolha uma categoria abaixo
                </p>
              </div>

              <div className="relative w-full md:max-w-md">
                <Search
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-pink-500 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar tema ou produto..."
                  aria-label="Buscar tema ou produto"
                  className="w-full bg-white border-2 border-pink-200 focus:border-pink-500 focus:ring-4 focus:ring-pink-100 rounded-2xl pl-11 pr-10 py-3 text-sm font-medium text-gray-900 placeholder:text-gray-400 outline-none shadow-sm transition-all"
                />
                {searchQuery.trim() && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-pink-50 hover:bg-pink-100 text-pink-600 flex items-center justify-center transition-colors"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              {categories.map((cat) => {
                const isSelected = selectedCategory === cat;
                const categoryCount =
                  cat === 'Todos'
                    ? products.length
                    : products.filter((p) => p.category === cat).length;

                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl text-xs font-extrabold uppercase tracking-wider border transition-all active:scale-95 ${
                      isSelected
                        ? 'bg-pink-500 hover:bg-pink-600 text-white border-pink-600 shadow-lg shadow-pink-200 ring-2 ring-pink-300/70'
                        : 'bg-white hover:bg-pink-100 text-pink-700 border-pink-200 hover:border-pink-400 shadow-xs'
                    }`}
                  >
                    <span>{cat}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-lg text-[10px] font-black tabular-nums ${
                        isSelected
                          ? 'bg-white/25 text-white'
                          : 'bg-pink-100 text-pink-600'
                      }`}
                    >
                      {categoryCount}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="max-w-7xl mx-auto pt-12 md:pt-16 px-4 sm:px-6 md:px-12 pb-16 relative">
          {isAdmin && (
            <button
              type="button"
              onClick={() => openAdminTab('store')}
              className="absolute top-5 right-4 sm:right-6 md:right-12 flex items-center gap-1.5 bg-gray-100 hover:bg-pink-500 hover:text-white text-gray-700 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              <Pencil size={11} />
              Editar Catálogo &amp; Categorias
            </button>
          )}
          <div className="text-center mb-10 md:mb-14">
            <h2 className={`${sectionTitleClass} font-display font-bold tracking-tight uppercase mb-4`}>
              {storeSettings.catalogTitle ?? 'Escolha seu Tema'}
            </h2>
            <p className="text-gray-400 text-[10px] md:text-xs font-bold uppercase tracking-[0.2em]">
              {storeSettings.catalogSubtitle ?? 'Produtos personalizados prontos para a sua festa'}
            </p>
            <div className="w-12 md:w-16 h-1 bg-pink-500 mx-auto mt-6 rounded-full" />
            {(selectedCategory !== 'Todos' || searchQuery.trim()) && (
              <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2 bg-pink-50 border border-pink-200 px-4 py-2 rounded-2xl text-xs font-semibold text-pink-800">
                <span>
                  Mostrando <strong className="font-black tabular-nums">{filteredProducts.length}</strong>{' '}
                  {filteredProducts.length === 1 ? 'resultado' : 'resultados'}
                  {selectedCategory !== 'Todos' ? ` em "${selectedCategory}"` : ''}
                  {searchQuery.trim() ? ` para "${searchQuery.trim()}"` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('Todos');
                  }}
                  className="text-pink-600 hover:text-pink-800 font-black underline ml-1"
                >
                  Limpar filtros
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8 md:gap-12 lg:gap-16">
            <AnimatePresence mode="popLayout">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onAddToCart={handleAddToCart}
                  onImageClick={(src, alt) => setPreviewModal({ src, alt, product })}
                  isAdmin={isAdmin}
                  cardTitleSize={storeSettings.cardTitleSize}
                  cardDescSize={storeSettings.cardDescSize}
                  onEditClick={(prod) => {
                    setAdminInitialTab('products');
                    setAdminEditingProduct(prod);
                    setIsAdminModalOpen(true);
                  }}
                  onDeleteClick={(prod) => void handleDeleteProductFromCatalog(prod)}
                />
              ))}
            </AnimatePresence>
          </div>

          {filteredProducts.length === 0 && (
            <div className="py-20 text-center">
              <p className="text-gray-400 text-xl font-medium">
                {products.length === 0
                  ? 'Nenhum kit cadastrado no momento.'
                  : 'Nenhum tema encontrado para sua busca.'}
              </p>
              {products.length > 0 && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('Todos');
                  }}
                  className="mt-4 text-black font-bold underline"
                >
                  Limpar todos os filtros
                </button>
              )}
            </div>
          )}
        </section>

        {(howItWorksSteps.length > 0 || isAdmin) && (
          <section id="como-funciona" className="bg-white py-16 md:py-24 px-4 sm:px-12 relative">
            {isAdmin && (
              <button
                type="button"
                onClick={() => openAdminTab('store')}
                className="absolute top-6 right-6 flex items-center gap-1.5 bg-gray-100 hover:bg-pink-500 hover:text-white text-gray-700 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors"
              >
                <Pencil size={11} />
                Editar Passos
              </button>
            )}
            <div className="max-w-7xl mx-auto text-center mb-12 md:mb-16 px-4">
              <h2 className={`${sectionTitleClass} font-display font-bold tracking-tight uppercase mb-4 text-gray-900`}>
                {storeSettings.howItWorksTitle ?? 'Como Funciona'}
              </h2>
              <p className="text-gray-400 text-[10px] md:text-xs font-bold uppercase tracking-[0.3em]">
                {storeSettings.howItWorksSubtitle ?? 'Pedido simples e sem complicação'}
              </p>
            </div>

            {howItWorksSteps.length === 0 ? (
              <p className="text-center text-xs text-gray-400">
                Nenhum passo ativo. Adicione passos em &quot;Editar Passos&quot; no Painel Admin.
              </p>
            ) : (
              <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-12">
                {howItWorksSteps.map((item, idx) => (
                  <div
                    key={idx}
                    className="relative p-6 md:p-8 bg-gray-50 rounded-[2rem] md:rounded-[2.5rem] border border-gray-100 hover:border-pink-200 transition-colors group"
                  >
                    <span className="text-4xl md:text-5xl font-display font-black text-pink-500 absolute top-4 right-6 group-hover:text-pink-600 transition-colors">
                      {item.step}
                    </span>
                    <h3 className="text-lg md:text-xl font-bold uppercase tracking-tight mb-4 pr-12 relative z-10">
                      {item.title}
                    </h3>
                    <p className="text-gray-500 text-xs md:text-sm leading-relaxed relative z-10">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <div id="depoimentos">
          <Testimonials
            reviews={reviews}
            title={storeSettings.testimonialsTitle}
            sectionTitleSize={storeSettings.sectionTitleSize}
            isAdmin={isAdmin}
            onEditSection={() => openAdminTab('store')}
            onEditReview={(rev) => {
              setAdminInitialTab('reviews');
              setAdminEditingProduct(null);
              setAdminEditingReview(rev);
              setIsAdminModalOpen(true);
            }}
            onDeleteReview={(rev) => void handleDeleteReviewFromSection(rev)}
            onAddFeedback={() => {
              if (!userProfile) {
                setAuthModalSubtitle('Entre na sua conta para publicar um depoimento.');
                setIsAuthModalOpen(true);
                return;
              }
              setIsReviewModalOpen(true);
            }}
          />
        </div>
      </main>

      <footer id="contato" className="bg-white py-20 md:py-24 px-6 md:px-12 border-t border-gray-100 relative">
        {isAdmin && (
          <button
            type="button"
            onClick={() => openAdminTab('store')}
            className="absolute top-6 right-6 flex items-center gap-1.5 bg-gray-100 hover:bg-pink-500 hover:text-white text-gray-700 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors"
          >
            <Pencil size={11} />
            Editar Rodapé &amp; Contato
          </button>
        )}
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-12 md:gap-8 items-start">
          <div className="flex flex-col items-center md:items-start text-center md:text-left">
            {storeSettings.logoUrl && storeSettings.logoDisplayMode !== 'text_only' && (
              <img
                src={getImageUrl(storeSettings.logoUrl)}
                alt={storeSettings.storeName}
                style={{ height: `${Math.min(72, Math.max(28, storeSettings.logoHeight || 44))}px` }}
                className="w-auto max-w-[200px] object-contain mb-3"
                referrerPolicy="no-referrer"
              />
            )}
            {(!storeSettings.logoUrl || storeSettings.logoDisplayMode !== 'logo_only') && (
              <>
                <span className="text-3xl md:text-4xl font-display font-black text-gray-900 tracking-tighter uppercase leading-none">
                  {storeSettings.storeName}
                </span>
                <span className="text-[10px] md:text-xs font-bold tracking-[0.4em] text-pink-500 uppercase mt-2">
                  {storeSettings.storeSubtitle}
                </span>
              </>
            )}
            <div className="mt-6 flex items-center gap-2 text-gray-400">
              <MapPin size={14} className="text-pink-400" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
                {storeSettings.location}
              </span>
            </div>
            {(storeSettings.footerDescription ?? DEFAULT_STORE_SETTINGS.footerDescription) && (
              <p className="mt-4 text-sm md:text-base text-gray-400 max-w-xs leading-relaxed font-light">
                {storeSettings.footerDescription ?? DEFAULT_STORE_SETTINGS.footerDescription}
              </p>
            )}
          </div>

          <div className="flex flex-col items-center justify-center">
            <h4 className="text-[10px] font-black tracking-[0.3em] uppercase text-gray-300 mb-8">
              Nossas Redes
            </h4>
            <div className="flex gap-4 md:gap-6">
              {storeSettings.instagramUrl && (
                <a
                  href={sanitizeExternalUrl(storeSettings.instagramUrl, '#')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-14 h-14 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-400 hover:text-pink-500 hover:bg-pink-50 transition-all duration-300 border border-gray-100 shadow-sm hover:shadow-pink-100"
                >
                  <Instagram size={24} />
                </a>
              )}
              {sanitizeMailtoEmail(storeSettings.contactEmail) && (
                <a
                  href={`mailto:${sanitizeMailtoEmail(storeSettings.contactEmail)}`}
                  className="w-14 h-14 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 transition-all duration-300 border border-gray-100 shadow-sm"
                >
                  <Mail size={24} />
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center md:items-end md:text-right">
            {(storeSettings.footerDevLabel ?? 'PROJETO BY') ||
            (storeSettings.footerDevName ?? 'B.J.C') ? (
              <>
                <h4 className="text-[10px] font-black tracking-[0.3em] uppercase text-gray-300 mb-8">
                  Desenvolvimento
                </h4>
                {(storeSettings.footerDevLabel ?? 'PROJETO BY') && (
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-2">
                    {storeSettings.footerDevLabel ?? 'PROJETO BY'}
                  </p>
                )}
                {(storeSettings.footerDevName ?? 'B.J.C') && (
                  <p className="text-xl font-black tracking-tighter text-gray-900">
                    {storeSettings.footerDevName ?? 'B.J.C'}
                  </p>
                )}
              </>
            ) : null}
            {(storeSettings.footerCopyright ?? DEFAULT_STORE_SETTINGS.footerCopyright) && (
              <p className="mt-8 text-[10px] text-gray-300 font-medium uppercase tracking-[0.2em]">
                {storeSettings.footerCopyright ?? DEFAULT_STORE_SETTINGS.footerCopyright}
              </p>
            )}
          </div>
        </div>
      </footer>

      <Cart
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cartItems}
        products={products}
        availabilitySlots={availabilitySlots}
        storeLocation={storeSettings.location}
        onRemove={handleRemoveFromCart}
        onUpdateQuantity={handleUpdateQuantity}
        onUpdateItemDetails={handleUpdateItemDetails}
        whatsappNumber={storeSettings.whatsappNumber}
        userProfile={userProfile}
        onOpenAuth={(subtitle) => {
          setAuthModalSubtitle(subtitle);
          setIsAuthModalOpen(true);
        }}
        onSaveOrder={handleSaveOrder}
      />

      <FloatingWhatsApp whatsappNumber={storeSettings.whatsappNumber} />

      <FloatingScrollTop
        isHidden={
          isCartOpen ||
          isAdminModalOpen ||
          isOrdersModalOpen ||
          isProfileModalOpen ||
          isAuthModalOpen ||
          (isInstalled && (hasLogoUpdate || hasSwUpdate) && !dismissedLogoBanner)
        }
      />

      <FloatingCartButton
        cartCount={cartItems.reduce((acc, item) => acc + item.quantity, 0)}
        cartTotal={cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0)}
        isHidden={
          isCartOpen ||
          isAdminModalOpen ||
          isOrdersModalOpen ||
          isProfileModalOpen ||
          isAuthModalOpen
        }
        onClick={() => setIsCartOpen(true)}
      />

      <PWAUpdateBanner
        isVisible={
          isInstalled &&
          (hasLogoUpdate || hasSwUpdate) &&
          !dismissedLogoBanner &&
          !isCartOpen &&
          !isAdminModalOpen &&
          !isOrdersModalOpen &&
          !isProfileModalOpen &&
          !isAuthModalOpen
        }
        justUpdatedNotice={justUpdatedLogoNotice}
        storeName={storeSettings.storeName}
        logoUrl={storeSettings.logoUrl}
        pwaIconUrl={storeSettings.pwaIconUrl}
        isUpdating={isUpdatingLogo}
        isIOS={isIOS}
        onUpdateClick={handleTriggerLogoUpdate}
        onDismiss={() => setDismissedLogoBanner(true)}
        onDismissJustUpdated={() => setJustUpdatedLogoNotice(false)}
      />

      <ReviewForm
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        onSubmit={(rev) => void handleAddReview(rev)}
      />

      <ImageModal
        isOpen={!!previewModal}
        onClose={() => setPreviewModal(null)}
        imageSrc={getImageUrl(previewModal?.src)}
        imageAlt={previewModal?.alt || ''}
        product={previewModal?.product}
        onAddToCart={handleAddToCart}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setAuthModalSubtitle(undefined);
        }}
        subtitle={authModalSubtitle}
        onSuccess={() => showToast('Login realizado com sucesso!')}
      />

      <ClientProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        userProfile={userProfile}
        storeDefaultSound={storeSettings.notificationSound}
        onProfileUpdated={(updated) => {
          setUserProfile(updated);
          showToast('Perfil atualizado!');
        }}
        onAccountDeleted={() => {
          setUserProfile(null);
          setUserOrders([]);
          setCartItems([]);
          showToast('Sua conta foi excluída.');
        }}
        onOpenOrders={() => setIsOrdersModalOpen(true)}
      />

      <ClientOrdersModal
        isOpen={isOrdersModalOpen}
        onClose={() => setIsOrdersModalOpen(false)}
        orders={userOrders}
        storeLocation={storeSettings.location}
        whatsappNumber={storeSettings.whatsappNumber}
        onReorder={handleReorder}
        onDeleteOrder={(id) => void handleDeleteUserOrder(id)}
        onRequestCancellation={handleRequestCancellation}
      />

      {isAdmin && (
        <AdminDashboardModal
          isOpen={isAdminModalOpen}
          onClose={() => {
            setIsAdminModalOpen(false);
            setAdminEditingProduct(null);
            setAdminEditingReview(null);
          }}
          products={products}
          isUsingFallbackProducts={isUsingFallbackProducts}
          firestorePermissionDenied={firestorePermissionDenied}
          permissionErrorDetails={permissionErrorDetails}
          onClearPermissionErrors={() => setPermissionErrors({})}
          storeSettings={storeSettings}
          orders={allOrders}
          reviews={reviews}
          users={allUsers}
          currentAdmin={userProfile}
          initialEditingProduct={adminEditingProduct}
          initialEditingReview={adminEditingReview}
          initialTab={adminInitialTab}
        />
      )}
    </div>
  );
}

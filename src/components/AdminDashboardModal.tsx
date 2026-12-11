/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Plus,
  Pencil,
  Trash2,
  Upload,
  Save,
  Package,
  Sliders,
  ShoppingBag,
  MessageSquare,
  Users,
  Check,
  RefreshCw,
  AlertTriangle,
  Link as LinkIcon,
  Shield,
  Star,
  LayoutDashboard,
  Search,
  ArrowLeft,
  ExternalLink,
  Bell,
  CheckCircle2,
  XCircle,
  Calendar,
  Clock,
  CreditCard,
  MapPin,
  Phone,
  Store,
  Truck,
  Ban,
  Volume2,
  Send,
  Megaphone,
} from 'lucide-react';
import {
  Product,
  StoreSettings,
  SavedOrder,
  Review,
  OrderStatus,
  UserProfile,
  HowItWorksStep,
  NotificationSoundId,
} from '../types';
import {
  DEFAULT_STORE_SETTINGS,
  saveProduct,
  deleteProduct,
  seedInitialProducts,
  saveStoreSettings,
  updateOrderStatus,
  sendOrderAdminNotice,
  deleteOrder,
  addReviewToFirestore,
  updateReviewInFirestore,
  deleteReviewFromFirestore,
  deleteUserProfileDoc,
  uploadKitImage,
  isAdminEmail,
  testFirestoreAdminAccess,
  normalizeProductStock,
  getReservedQuantityForSlot,
  formatEventTimeRange,
  PAYMENT_METHOD_LABELS,
  FULFILLMENT_TYPE_LABELS,
} from '../services/firebaseService';
import { PRODUCTS } from '../data/mockData';
import {
  getImageUrl,
  getGoogleDriveFallbackUrl,
} from '../utils/image';
import { sanitizePhoneDigits } from '../utils/security';
import {
  getNotificationSoundLabel,
  getUserPreferredSound,
  setUserPreferredSound,
} from '../utils/notificationSound';
import { broadcastPushViaPush, notifyUserViaPush } from '../utils/pushClient';
import NotificationSoundPicker from './NotificationSoundPicker';
import DeviceNotificationToggle from './DeviceNotificationToggle';

export type AdminTab = 'overview' | 'products' | 'store' | 'orders' | 'notifications' | 'reviews' | 'users';

interface AdminDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  isUsingFallbackProducts: boolean;
  firestorePermissionDenied: boolean;
  permissionErrorDetails?: string[];
  onClearPermissionErrors?: () => void;
  storeSettings: StoreSettings;
  orders: SavedOrder[];
  reviews: Review[];
  users: UserProfile[];
  currentAdmin?: UserProfile | null;
  initialEditingProduct?: Product | null;
  initialTab?: AdminTab;
}

const EMPTY_PRODUCT: Product = {
  id: '',
  name: '',
  description: '',
  price: 40,
  stock: 1,
  pickupOnly: false,
  allowSameDayMultiple: true,
  category: 'Festa',
  image: '',
};

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  saved: 'Salvo pelo Cliente',
  sent_whatsapp: 'Aguardando Aprovação',
  confirmed: 'Aceito / Confirmado',
  completed: 'Concluído',
  rejected: 'Recusado / Indisponível',
  cancel_requested: 'Cancelamento Solicitado',
  cancelled: 'Pedido Cancelado',
};

const TAB_TITLES: Record<AdminTab, string> = {
  overview: 'Visão Geral',
  products: 'Kits & Fotos',
  store: 'Editor do Site',
  orders: 'Pedidos & Reservas',
  notifications: 'Som & Avisos',
  reviews: 'Depoimentos',
  users: 'Usuários & Permissões',
};

export default function AdminDashboardModal({
  isOpen,
  onClose,
  products,
  isUsingFallbackProducts,
  firestorePermissionDenied,
  permissionErrorDetails = [],
  onClearPermissionErrors,
  storeSettings,
  orders,
  reviews,
  users,
  currentAdmin,
  initialEditingProduct,
  initialTab,
}: AdminDashboardModalProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('Todos');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [userSearch, setUserSearch] = useState('');

  const [settingsForm, setSettingsForm] = useState<StoreSettings>({
    ...DEFAULT_STORE_SETTINGS,
    ...storeSettings,
  });
  const [categoriesText, setCategoriesText] = useState(storeSettings.categories.join(', '));

  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [isCreatingReview, setIsCreatingReview] = useState(false);

  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [liveCheckErrors, setLiveCheckErrors] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [storeSoundDraft, setStoreSoundDraft] = useState<NotificationSoundId>(
    storeSettings.notificationSound || 'chime'
  );
  const [personalAdminSound, setPersonalAdminSound] = useState<NotificationSoundId | 'auto'>(
    () => getUserPreferredSound() || 'auto'
  );
  const [announcementTitleDraft, setAnnouncementTitleDraft] = useState(
    storeSettings.announcementTitle || 'Aviso Importante'
  );
  const [announcementMessageDraft, setAnnouncementMessageDraft] = useState(
    storeSettings.announcementMessage || ''
  );
  const [noticeOrderId, setNoticeOrderId] = useState<string | null>(null);
  const [orderNoticeDraft, setOrderNoticeDraft] = useState('');

  useEffect(() => {
    setSettingsForm({
      ...DEFAULT_STORE_SETTINGS,
      ...storeSettings,
      howItWorksSteps:
        storeSettings.howItWorksSteps && storeSettings.howItWorksSteps.length > 0
          ? storeSettings.howItWorksSteps
          : DEFAULT_STORE_SETTINGS.howItWorksSteps,
    });
    setCategoriesText(storeSettings.categories.join(', '));
    setStoreSoundDraft(storeSettings.notificationSound || 'chime');
    if (storeSettings.announcementTitle) {
      setAnnouncementTitleDraft(storeSettings.announcementTitle);
    }
    setAnnouncementMessageDraft(storeSettings.announcementMessage || '');
  }, [storeSettings]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialEditingProduct) {
      setActiveTab('products');
      setEditingProduct({ ...initialEditingProduct });
      setIsCreatingNew(false);
    } else if (initialTab) {
      setActiveTab(initialTab);
      setEditingProduct(null);
      setIsCreatingNew(false);
    }
  }, [isOpen, initialEditingProduct, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 4500);
  };

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setLiveCheckErrors([]);
    try {
      const result = await testFirestoreAdminAccess();
      if (result.ok) {
        onClearPermissionErrors?.();
        showToast('success', 'Conexão com o Firestore validada! Todas as permissões estão funcionando.');
      } else {
        setLiveCheckErrors(result.errors);
        showToast('error', 'Ainda há bloqueio nas regras do Firestore. Veja o detalhe no aviso amarelo.');
      }
    } finally {
      setIsTestingConnection(false);
    }
  };

  const ensureCatalogSeededBeforeEdit = async (excludeId?: string) => {
    if (!isUsingFallbackProducts) return;
    const toSeed = excludeId ? PRODUCTS.filter((p) => p.id !== excludeId) : PRODUCTS;
    if (toSeed.length > 0) {
      await seedInitialProducts(toSeed);
    }
  };

  const handleSeedCatalog = async () => {
    setIsSaving(true);
    try {
      await seedInitialProducts(PRODUCTS);
      showToast('success', 'Catálogo inicial importado para o Firebase!');
    } catch {
      showToast('error', 'Erro ao salvar no Firestore. Publique as regras do arquivo firestore.rules no Firebase Console.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleProductImageUpload = async (file: File) => {
    if (!editingProduct) return;
    setIsUploadingImage(true);
    try {
      const url = await uploadKitImage(file, editingProduct.id || 'novo');
      setEditingProduct({ ...editingProduct, image: url });
      showToast('success', 'Foto carregada! Clique em Salvar Kit para publicar.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Erro ao processar a imagem.');
    } finally {
      setIsUploadingImage(false);
    }
  };



  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setIsSaving(true);
    try {
      await ensureCatalogSeededBeforeEdit(editingProduct.id);
      const id = editingProduct.id.trim() || `kit-${Date.now()}`;
      await saveProduct({
        ...editingProduct,
        id,
        image: editingProduct.image.trim() || 'regenerated_image_1777503586806.png',
      });
      setEditingProduct(null);
      setIsCreatingNew(false);
      showToast('success', 'Kit salvo com sucesso!');
    } catch {
      showToast('error', 'Permissão negada no Firestore. Publique as regras do arquivo firestore.rules no Firebase.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    setIsSaving(true);
    try {
      await ensureCatalogSeededBeforeEdit(productId);
      await deleteProduct(productId);
      setConfirmDeleteId(null);
      showToast('success', 'Kit removido do catálogo.');
    } catch {
      showToast('error', 'Erro ao excluir kit no Firestore.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStepChange = (index: number, field: keyof HowItWorksStep, value: string) => {
    setSettingsForm((prev) => {
      const steps = [...(prev.howItWorksSteps || DEFAULT_STORE_SETTINGS.howItWorksSteps || [])];
      steps[index] = { ...steps[index], [field]: value };
      return { ...prev, howItWorksSteps: steps };
    });
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const parsedCategories = categoriesText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
      const finalCategories = parsedCategories.includes('Todos')
        ? parsedCategories
        : ['Todos', ...parsedCategories];

      await saveStoreSettings({
        ...settingsForm,
        notificationSound: storeSoundDraft,
        categories: finalCategories,
      });
      showToast('success', 'Todas as alterações do site foram publicadas!');
    } catch {
      showToast('error', 'Erro ao salvar configurações. Publique as regras do Firestore no Firebase Console.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveStoreNotificationSound = async () => {
    setIsSaving(true);
    try {
      await saveStoreSettings({
        ...storeSettings,
        ...settingsForm,
        notificationSound: storeSoundDraft,
      });
      showToast(
        'success',
        `Som padrão atualizado para "${getNotificationSoundLabel(storeSoundDraft)}"!`
      );
    } catch {
      showToast('error', 'Erro ao salvar som padrão. Verifique se as regras do Firestore estão atualizadas.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublishAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    const cleanMsg = announcementMessageDraft.trim();
    if (cleanMsg.length < 3) {
      showToast('error', 'Digite uma mensagem para o aviso (mínimo 3 caracteres).');
      return;
    }
    const cleanAnnouncementTitle = announcementTitleDraft.trim() || 'Aviso da Boa Festa';
    const sentAt = new Date().toISOString();
    setIsSaving(true);
    try {
      await saveStoreSettings({
        ...storeSettings,
        ...settingsForm,
        notificationSound: storeSoundDraft,
        announcementTitle: cleanAnnouncementTitle,
        announcementMessage: cleanMsg,
        announcementSentAt: sentAt,
      });
      void broadcastPushViaPush({
        title: cleanAnnouncementTitle,
        body: cleanMsg,
        tag: `boa-festa-aviso-${sentAt}`,
      });
      showToast('success', 'Aviso enviado! Os usuários receberão a notificação no aparelho.');
    } catch {
      showToast('error', 'Erro ao enviar aviso. Verifique se as regras do Firestore foram publicadas.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearAnnouncement = async () => {
    setIsSaving(true);
    try {
      await saveStoreSettings({
        ...storeSettings,
        ...settingsForm,
        notificationSound: storeSoundDraft,
        announcementTitle: '',
        announcementMessage: '',
        announcementSentAt: '',
      });
      setAnnouncementMessageDraft('');
      showToast('success', 'Aviso removido da tela inicial.');
    } catch {
      showToast('error', 'Erro ao remover aviso.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendOrderNotice = async (order: SavedOrder) => {
    const cleanMsg = orderNoticeDraft.trim();
    if (!cleanMsg) {
      showToast('error', 'Digite a mensagem do aviso para o cliente.');
      return;
    }
    setIsSaving(true);
    try {
      await sendOrderAdminNotice(order.id, cleanMsg);
      void notifyUserViaPush({
        targetUserId: order.userId,
        title: 'Novo Aviso sobre seu Pedido · Boa Festa',
        body: cleanMsg,
        tag: `boa-festa-order-notice-${order.id}`,
      });
      setNoticeOrderId(null);
      setOrderNoticeDraft('');
      showToast('success', `Aviso enviado para ${order.customerName}!`);
    } catch {
      showToast('error', 'Erro ao enviar aviso para o pedido. Verifique as regras do Firestore.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateOrderStatus = async (order: SavedOrder, status: OrderStatus) => {
    try {
      await updateOrderStatus(order, status);
      if (status === 'confirmed') {
        void notifyUserViaPush({
          targetUserId: order.userId,
          title: 'Pedido Aceito! · Boa Festa',
          body: `Boa notícia, ${order.customerName.split(' ')[0]}! Sua reserva foi aceita pelo administrador.`,
          tag: 'boa-festa-order-confirmed',
        });
      } else if (status === 'cancelled') {
        void notifyUserViaPush({
          targetUserId: order.userId,
          title: 'Pedido Cancelado · Boa Festa',
          body: 'Seu pedido de cancelamento foi aprovado pelo administrador.',
          tag: 'boa-festa-order-cancelled',
        });
      } else if (status === 'rejected') {
        void notifyUserViaPush({
          targetUserId: order.userId,
          title: 'Horário Indisponível · Boa Festa',
          body: 'Um dos seus pedidos ficou indisponível neste horário. Confira os detalhes no app.',
          tag: 'boa-festa-order-rejected',
        });
      } else if (status === 'completed') {
        void notifyUserViaPush({
          targetUserId: order.userId,
          title: 'Pedido Concluído · Boa Festa',
          body: 'Seu pedido foi marcado como concluído. Obrigado por celebrar com a Boa Festa!',
          tag: 'boa-festa-order-completed',
        });
      }
      const feedback =
        status === 'confirmed'
          ? 'Pedido aceito e horário reservado!'
          : status === 'completed'
            ? 'Pedido concluído! O kit já foi liberado para novas reservas.'
            : status === 'cancelled'
              ? 'Cancelamento aprovado! Pedido cancelado e horário liberado.'
              : status === 'rejected'
                ? 'Pedido recusado e horário liberado.'
                : 'Status do pedido atualizado.';
      showToast('success', feedback);
    } catch {
      showToast('error', 'Erro ao atualizar pedido.');
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await deleteOrder(orderId);
      showToast('success', 'Pedido removido.');
    } catch {
      showToast('error', 'Erro ao remover pedido.');
    }
  };

  const handleSaveReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingReview) return;
    setIsSaving(true);
    try {
      if (isCreatingReview) {
        await addReviewToFirestore(
          {
            author: editingReview.author,
            text: editingReview.text,
            rating: editingReview.rating,
          },
          currentAdmin?.uid
        );
        showToast('success', 'Depoimento adicionado!');
      } else {
        await updateReviewInFirestore(editingReview.id, {
          author: editingReview.author,
          text: editingReview.text,
          rating: editingReview.rating,
          date: editingReview.date,
          userId: editingReview.userId,
        });
        showToast('success', 'Depoimento atualizado!');
      }
      setEditingReview(null);
      setIsCreatingReview(false);
    } catch {
      showToast('error', 'Erro ao salvar depoimento no Firestore.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    try {
      await deleteReviewFromFirestore(reviewId);
      showToast('success', 'Depoimento removido.');
    } catch {
      showToast('error', 'Erro ao remover depoimento.');
    }
  };

  const handleDeleteUserDoc = async (uid: string) => {
    try {
      await deleteUserProfileDoc(uid);
      showToast('success', 'Registro do usuário removido do banco.');
    } catch {
      showToast('error', 'Erro ao remover usuário.');
    }
  };

  const availableCategories = storeSettings.categories.filter((c) => c !== 'Todos');
  const howItWorksSteps = settingsForm.howItWorksSteps || DEFAULT_STORE_SETTINGS.howItWorksSteps || [];

  const filteredAdminProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCat = productCategoryFilter === 'Todos' || p.category === productCategoryFilter;
      const q = productSearch.trim().toLowerCase();
      const matchesQuery =
        !q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, productCategoryFilter, productSearch]);

  const filteredAdminOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchesStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
      const q = orderSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [orders, orderStatusFilter, orderSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter(
      (u) => !q || u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const totalOrdersRevenue = useMemo(
    () => orders.reduce((acc, o) => acc + (Number(o.total) || 0), 0),
    [orders]
  );

  const pendingApprovalCount = useMemo(
    () => orders.filter((o) => o.status === 'sent_whatsapp').length,
    [orders]
  );

  const pendingCancelCount = useMemo(
    () => orders.filter((o) => o.status === 'cancel_requested').length,
    [orders]
  );

  const openOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'saved' ||
          o.status === 'sent_whatsapp' ||
          o.status === 'cancel_requested'
      ).length,
    [orders]
  );

  const activeOrderSlots = useMemo(
    () =>
      orders
        .filter(
          (o) =>
            Boolean(o.eventDate) &&
            (o.status === 'confirmed' ||
              o.status === 'sent_whatsapp' ||
              o.status === 'cancel_requested')
        )
        .map((o) => ({
          id: o.id,
          userId: o.userId,
          eventDate: o.eventDate || '',
          eventTime: o.eventTime,
          eventEndTime: o.eventEndTime,
          items: o.items.map((it) => ({ id: it.id, quantity: it.quantity })),
          status: o.status,
          createdAt: o.createdAt,
        })),
    [orders]
  );

  const navItems: {
    id: AdminTab;
    label: string;
    count?: number;
    alertCount?: number;
    icon: typeof LayoutDashboard;
  }[] = [
    { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
    { id: 'products', label: 'Kits & Fotos', count: products.length, icon: Package },
    { id: 'store', label: 'Editor do Site', icon: Sliders },
    {
      id: 'orders',
      label: 'Pedidos & Reservas',
      count: orders.length,
      alertCount: pendingApprovalCount + pendingCancelCount,
      icon: ShoppingBag,
    },
    { id: 'notifications', label: 'Som & Avisos', icon: Volume2 },
    { id: 'reviews', label: 'Depoimentos', count: reviews.length, icon: MessageSquare },
    { id: 'users', label: 'Usuários', count: users.length, icon: Users },
  ];

  const startCreateProduct = () => {
    setActiveTab('products');
    setIsCreatingNew(true);
    setEditingProduct({
      ...EMPTY_PRODUCT,
      id: `kit-${Date.now()}`,
      category: availableCategories[0] || 'Festa',
    });
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] bg-slate-50 flex flex-col lg:flex-row overflow-hidden"
        >
          {/* Left Workspace Sidebar (Desktop) */}
          <aside className="hidden lg:flex w-72 bg-white border-r border-slate-200 flex-col shrink-0">
            <div className="h-16 px-6 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-sm font-display font-black uppercase tracking-tight text-slate-900">
                  {storeSettings.storeName}
                </p>
                <p className="text-[11px] font-medium text-pink-600">Estúdio Administrativo</p>
              </div>
            </div>

            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setEditingProduct(null);
                      setEditingReview(null);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon size={17} />
                      {item.label}
                    </span>
                    <span className="flex items-center gap-1.5">
                      {item.alertCount && item.alertCount > 0 ? (
                        <span className="bg-pink-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full tabular-nums">
                          {item.alertCount} novo{item.alertCount > 1 ? 's' : ''}
                        </span>
                      ) : typeof item.count === 'number' ? (
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            active ? 'text-pink-300' : 'text-slate-400'
                          }`}
                        >
                          {item.count}
                        </span>
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-slate-200 space-y-3">
              {currentAdmin && (
                <div className="flex items-center gap-3 px-2 py-1">
                  {currentAdmin.photoURL ? (
                    <img
                      src={getImageUrl(currentAdmin.photoURL)}
                      alt={currentAdmin.displayName}
                      className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-pink-100 text-pink-600 flex items-center justify-center font-bold text-sm shrink-0">
                      {currentAdmin.displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">{currentAdmin.displayName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{currentAdmin.email}</p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-900 py-2.5 px-4 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
              >
                <ArrowLeft size={15} />
                Voltar para a Loja
              </button>
            </div>
          </aside>

          {/* Main Full-Screen Canvas */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            {/* Top Bar */}
            <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="lg:hidden p-2 hover:bg-slate-100 rounded-xl text-slate-700"
                  aria-label="Voltar para a loja"
                >
                  <ArrowLeft size={20} />
                </button>
                <div className="flex items-center gap-2 text-sm min-w-0">
                  <span className="text-slate-400 hidden sm:inline">Painel Administrativo</span>
                  <span className="text-slate-300 hidden sm:inline">/</span>
                  <h2 className="font-display font-bold text-slate-900 truncate">
                    {TAB_TITLES[activeTab]}
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={startCreateProduct}
                  className="flex items-center gap-2 bg-pink-500 hover:bg-pink-600 text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <Plus size={15} />
                  <span>Novo Kit</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="hidden sm:flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <X size={15} />
                  <span>Fechar</span>
                </button>
              </div>
            </header>

            {/* Mobile/Tablet Navigation Strip */}
            <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2.5 flex gap-2 overflow-x-auto no-scrollbar shrink-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setEditingProduct(null);
                      setEditingReview(null);
                    }}
                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon size={14} />
                    <span>{item.label}</span>
                    {item.alertCount && item.alertCount > 0 ? (
                      <span className="bg-pink-500 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full tabular-nums">
                        {item.alertCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* Scrollable Workspace Content */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="max-w-[1440px] mx-auto space-y-6">
                {firestorePermissionDenied && (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <AlertTriangle size={18} className="shrink-0 text-amber-600 mt-0.5" />
                      <div className="space-y-1.5">
                        <p className="font-bold">
                          Bloqueio de permissão detectado no Firestore (projeto boa-festa)
                        </p>
                        <p className="text-amber-800 leading-relaxed">
                          Se você já publicou o <code>firestore.rules</code>, clique em{' '}
                          <strong>Testar Conexão Agora</strong>. Caso continue bloqueado, verifique no{' '}
                          <strong>Firebase Console → Firestore Database → Rules</strong> (banco{' '}
                          <code>(default)</code>) se o botão <strong>Publicar</strong> foi clicado após colar todo o arquivo.
                        </p>
                        {(liveCheckErrors.length > 0 || permissionErrorDetails.length > 0) && (
                          <div className="bg-white/75 border border-amber-200 rounded-xl p-2.5 font-mono text-[11px] text-amber-950 space-y-1">
                            {(liveCheckErrors.length > 0 ? liveCheckErrors : permissionErrorDetails).map((err, i) => (
                              <div key={i}>• {err}</div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isTestingConnection}
                      onClick={() => void handleTestConnection()}
                      className="shrink-0 flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-60"
                    >
                      <RefreshCw size={14} className={isTestingConnection ? 'animate-spin' : ''} />
                      {isTestingConnection ? 'Testando...' : 'Testar Conexão Agora'}
                    </button>
                  </div>
                )}

                {statusMessage && (
                  <div
                    className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2.5 ${
                      statusMessage.type === 'success'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-red-50 text-red-600 border border-red-200'
                    }`}
                  >
                    {statusMessage.type === 'success' ? <Check size={16} /> : <AlertTriangle size={16} />}
                    <span>{statusMessage.text}</span>
                  </div>
                )}

                {(pendingApprovalCount > 0 || pendingCancelCount > 0) && activeTab !== 'orders' && (
                  <div className="p-4 rounded-2xl bg-pink-50 border border-pink-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-pink-500 text-white flex items-center justify-center shrink-0">
                        <Bell size={18} className="animate-bounce" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-pink-950">
                          {pendingApprovalCount > 0 && (
                            <>
                              {pendingApprovalCount} pedido
                              {pendingApprovalCount > 1 ? 's aguardando' : ' aguardando'} aceitação
                            </>
                          )}
                          {pendingApprovalCount > 0 && pendingCancelCount > 0 && ' · '}
                          {pendingCancelCount > 0 && (
                            <>
                              {pendingCancelCount} solicitação
                              {pendingCancelCount > 1 ? 'ões' : ''} de cancelamento
                            </>
                          )}
                        </p>
                        <p className="text-[11px] text-pink-700">
                          Confira na aba de Pedidos &amp; Reservas para aprovar ou recusar.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('orders');
                        setOrderStatusFilter(
                          pendingCancelCount > 0 && pendingApprovalCount === 0
                            ? 'cancel_requested'
                            : 'sent_whatsapp'
                        );
                      }}
                      className="shrink-0 bg-pink-500 hover:bg-pink-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-colors"
                    >
                      Verificar Agora
                    </button>
                  </div>
                )}

                {/* OVERVIEW TAB */}
                {activeTab === 'overview' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                      <div className="bg-white border border-slate-200 rounded-2xl p-5">
                        <p className="text-xs font-medium text-slate-500">Kits no Catálogo</p>
                        <p className="text-3xl font-display font-bold text-slate-900 mt-1 tabular-nums">
                          {products.length}
                        </p>
                        <p className="text-xs text-slate-400 mt-2">
                          {availableCategories.length} categorias ativas
                        </p>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-5">
                        <p className="text-xs font-medium text-slate-500">Aguardando Aprovação</p>
                        <p className="text-3xl font-display font-bold text-pink-600 mt-1 tabular-nums">
                          {pendingApprovalCount}
                        </p>
                        <p className="text-xs text-slate-400 mt-2 tabular-nums">
                          {openOrdersCount} em aberto · {orders.length} no total
                        </p>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-5">
                        <p className="text-xs font-medium text-slate-500">Volume em Reservas</p>
                        <p className="text-3xl font-display font-bold text-slate-900 mt-1 tabular-nums">
                          R$ {totalOrdersRevenue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </p>
                        <p className="text-xs text-slate-400 mt-2">Soma total de pedidos</p>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-5">
                        <p className="text-xs font-medium text-slate-500">Usuários &amp; Avaliações</p>
                        <p className="text-3xl font-display font-bold text-slate-900 mt-1 tabular-nums">
                          {users.length}
                        </p>
                        <p className="text-xs text-slate-400 mt-2 tabular-nums">
                          {reviews.length} depoimentos publicados
                        </p>
                      </div>
                    </div>

                    <div className="grid lg:grid-cols-3 gap-6">
                      <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-slate-900">Últimos Pedidos Salvos</h3>
                          <button
                            type="button"
                            onClick={() => setActiveTab('orders')}
                            className="text-xs font-semibold text-pink-600 hover:underline"
                          >
                            Ver todos
                          </button>
                        </div>

                        {orders.length === 0 ? (
                          <div className="py-10 text-center text-slate-400 text-sm">
                            Nenhum pedido registrado ainda.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100">
                            {orders.slice(0, 5).map((order) => (
                              <div
                                key={order.id}
                                className="py-3 flex flex-wrap items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 truncate">
                                    {order.customerName}
                                  </p>
                                  <p className="text-xs text-slate-500 tabular-nums">
                                    {order.items.length} kit(s) ·{' '}
                                    {order.eventDate
                                      ? `Festa: ${order.eventDate}${
                                          formatEventTimeRange(order.eventTime, order.eventEndTime)
                                            ? ` (${formatEventTimeRange(order.eventTime, order.eventEndTime)})`
                                            : ''
                                        }`
                                      : new Date(order.createdAt).toLocaleDateString('pt-BR')}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2.5">
                                  {order.status === 'sent_whatsapp' ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleUpdateOrderStatus(order, 'confirmed')}
                                      className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
                                    >
                                      <CheckCircle2 size={13} />
                                      Aceitar
                                    </button>
                                  ) : order.status === 'confirmed' ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleUpdateOrderStatus(order, 'completed')}
                                      className="inline-flex items-center gap-1 bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
                                    >
                                      <Check size={13} />
                                      Concluir · Liberar Kit
                                    </button>
                                  ) : order.status === 'cancel_requested' ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleUpdateOrderStatus(order, 'cancelled')}
                                      className="inline-flex items-center gap-1 bg-orange-600 hover:bg-orange-700 text-white px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
                                    >
                                      <Ban size={13} />
                                      Aprovar Cancel.
                                    </button>
                                  ) : (
                                    <span className="text-xs font-medium text-slate-600">
                                      {ORDER_STATUS_LABELS[order.status]}
                                    </span>
                                  )}
                                  <span className="text-sm font-bold text-slate-900 tabular-nums">
                                    R$ {order.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
                        <h3 className="text-sm font-bold text-slate-900 mb-2">Atalhos Rápidos</h3>
                        <button
                          type="button"
                          onClick={startCreateProduct}
                          className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-pink-50 border border-slate-200/80 text-left transition-colors"
                        >
                          <span className="text-xs font-bold text-slate-900">Adicionar Novo Kit &amp; Foto</span>
                          <Plus size={15} className="text-pink-500" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('store')}
                          className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-pink-50 border border-slate-200/80 text-left transition-colors"
                        >
                          <span className="text-xs font-bold text-slate-900">Editar Textos, Capa &amp; Contato</span>
                          <Sliders size={15} className="text-pink-500" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('notifications')}
                          className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-pink-50 border border-slate-200/80 text-left transition-colors"
                        >
                          <span className="text-xs font-bold text-slate-900">Som das Notificações &amp; Avisos</span>
                          <Volume2 size={15} className="text-pink-500" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('reviews')}
                          className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-pink-50 border border-slate-200/80 text-left transition-colors"
                        >
                          <span className="text-xs font-bold text-slate-900">Gerenciar Depoimentos</span>
                          <MessageSquare size={15} className="text-pink-500" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('users')}
                          className="w-full flex items-center justify-between p-3.5 rounded-xl bg-slate-50 hover:bg-pink-50 border border-slate-200/80 text-left transition-colors"
                        >
                          <span className="text-xs font-bold text-slate-900">Gerenciar Usuários &amp; Admins</span>
                          <Users size={15} className="text-pink-500" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* PRODUCTS TAB */}
                {activeTab === 'products' && (
                  <div className="space-y-6">
                    {isUsingFallbackProducts && !editingProduct && !firestorePermissionDenied && (
                      <div className="p-4 rounded-2xl bg-pink-50 border border-pink-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <p className="text-xs font-bold text-pink-700">
                            Catálogo inicial ainda não sincronizado no Firestore
                          </p>
                          <p className="text-xs text-pink-600 mt-0.5">
                            Importe os 17 kits atuais para o banco ou edite qualquer item para publicar online.
                          </p>
                        </div>
                        <button
                          onClick={() => void handleSeedCatalog()}
                          disabled={isSaving}
                          className="shrink-0 flex items-center gap-2 bg-pink-500 hover:bg-pink-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold"
                        >
                          <RefreshCw size={14} className={isSaving ? 'animate-spin' : ''} />
                          Sincronizar Catálogo
                        </button>
                      </div>
                    )}

                    {editingProduct ? (
                      <form
                        onSubmit={(e) => void handleSaveProduct(e)}
                        className="bg-white p-6 md:p-8 rounded-2xl border border-slate-200 space-y-6 max-w-4xl"
                      >
                        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                          <h3 className="text-lg font-display font-bold text-slate-900">
                            {isCreatingNew ? 'Novo Kit de Decoração' : `Editando: ${editingProduct.name}`}
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(null);
                              setIsCreatingNew(false);
                            }}
                            className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                          >
                            Voltar para a lista
                          </button>
                        </div>

                        <div className="grid md:grid-cols-[220px_1fr] gap-6 items-start">
                          <div className="space-y-3">
                            <div className="aspect-square rounded-2xl overflow-hidden bg-slate-50 border border-slate-200 flex items-center justify-center">
                              {editingProduct.image ? (
                                <img
                                  key={editingProduct.image}
                                  src={getImageUrl(editingProduct.image)}
                                  alt="Prévia"
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    const target = e.target as HTMLImageElement;
                                    const attempt = Number(target.dataset.driveAttempt || '0') + 1;
                                    const alt = getGoogleDriveFallbackUrl(editingProduct.image, attempt);
                                    if (alt) {
                                      target.dataset.driveAttempt = String(attempt);
                                      target.src = alt;
                                    }
                                  }}
                                />
                              ) : (
                                <span className="text-xs text-slate-400 text-center px-3">Sem foto selecionada</span>
                              )}
                            </div>
                            <label className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white py-2.5 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors">
                              <Upload size={14} />
                              {isUploadingImage ? 'Enviando...' : 'Subir Foto do Dispositivo'}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={isUploadingImage}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) void handleProductImageUpload(file);
                                }}
                              />
                            </label>
                          </div>

                          <div className="space-y-4">
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Nome do Kit
                              </label>
                              <input
                                type="text"
                                required
                                value={editingProduct.name}
                                onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                                placeholder="Ex: Kit Stitch Luxo"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-pink-400"
                              />
                            </div>

                            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">
                                  Valor Antes / De (opcional)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  value={
                                    editingProduct.originalPrice !== undefined &&
                                    editingProduct.originalPrice !== null
                                      ? editingProduct.originalPrice
                                      : ''
                                  }
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    setEditingProduct({
                                      ...editingProduct,
                                      originalPrice: raw === '' ? undefined : Math.max(0, Number(raw)),
                                    });
                                  }}
                                  placeholder="Sem promoção"
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-pink-400 tabular-nums"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">
                                  Preço Atual / Agora (R$)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  required
                                  value={editingProduct.price}
                                  onChange={(e) =>
                                    setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-pink-400 tabular-nums"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">
                                  Qtd. Disponível (Estoque)
                                </label>
                                <input
                                  type="number"
                                  step="1"
                                  min="0"
                                  max="1000"
                                  required
                                  value={normalizeProductStock(editingProduct.stock)}
                                  onChange={(e) =>
                                    setEditingProduct({
                                      ...editingProduct,
                                      stock: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                                    })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-pink-400 tabular-nums"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-semibold text-slate-600 mb-1">
                                  Categoria
                                </label>
                                <select
                                  value={editingProduct.category}
                                  onChange={(e) =>
                                    setEditingProduct({ ...editingProduct, category: e.target.value })
                                  }
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-pink-400"
                                >
                                  {availableCategories.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {cat}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            {typeof editingProduct.originalPrice === 'number' &&
                            editingProduct.originalPrice > 0 ? (
                              editingProduct.originalPrice > editingProduct.price ? (
                                <p className="text-[11px] font-semibold text-pink-600 bg-pink-50 border border-pink-100 rounded-xl px-3 py-2 tabular-nums">
                                  Prévia da promoção: De{' '}
                                  <span className="line-through text-slate-400">
                                    R${' '}
                                    {editingProduct.originalPrice.toLocaleString('pt-BR', {
                                      minimumFractionDigits: 2,
                                    })}
                                  </span>{' '}
                                  por{' '}
                                  <strong>
                                    R${' '}
                                    {editingProduct.price.toLocaleString('pt-BR', {
                                      minimumFractionDigits: 2,
                                    })}
                                  </strong>
                                </p>
                              ) : (
                                <p className="text-[11px] font-medium text-amber-700">
                                  Para exibir o preço tachado de promoção, o &quot;Valor Antes&quot; precisa ser maior que o &quot;Preço Atual&quot;.
                                </p>
                              )
                            ) : null}
                            <p className="text-[11px] text-slate-500">
                              O estoque define quantos clientes podem reservar este mesmo kit na mesma
                              data e horário (ex: coloque 0 para pausar temporariamente).
                            </p>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                                Modalidade de Entrega deste Kit
                              </label>
                              <div className="grid sm:grid-cols-2 gap-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingProduct({ ...editingProduct, pickupOnly: false })
                                  }
                                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${
                                    !editingProduct.pickupOnly
                                      ? 'bg-slate-900 text-white border-slate-900'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  <Truck size={14} />
                                  Retirada ou Entrega
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingProduct({ ...editingProduct, pickupOnly: true })
                                  }
                                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${
                                    editingProduct.pickupOnly
                                      ? 'bg-pink-600 text-white border-pink-600'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  <Store size={14} />
                                  Somente Retirada no Local
                                </button>
                              </div>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                                Reservas no Mesmo Dia
                              </label>
                              <div className="grid sm:grid-cols-2 gap-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingProduct({
                                      ...editingProduct,
                                      allowSameDayMultiple: true,
                                    })
                                  }
                                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${
                                    editingProduct.allowSameDayMultiple !== false
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  <Clock size={14} />
                                  Permitir mais de 1 reserva/dia
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingProduct({
                                      ...editingProduct,
                                      allowSameDayMultiple: false,
                                    })
                                  }
                                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${
                                    editingProduct.allowSameDayMultiple === false
                                      ? 'bg-amber-600 text-white border-amber-600'
                                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  <Calendar size={14} />
                                  Apenas 1 reserva por dia
                                </button>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-1">
                                Quando liberado para mais de 1 reserva/dia, o kit volta a ficar disponível automaticamente após o horário de término da festa anterior.
                              </p>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Link da Foto (Google Drive, URL https:// ou envio direto)
                              </label>
                              <div className="relative">
                                <LinkIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                  type="text"
                                  value={editingProduct.image}
                                  onChange={(e) => setEditingProduct({ ...editingProduct, image: e.target.value })}
                                  placeholder="Cole o link do Google Drive ou URL da foto..."
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-4 py-2.5 text-xs outline-none focus:border-pink-400"
                                />
                              </div>
                              <p className="text-[11px] text-slate-400 mt-1.5">
                                Links do Google Drive funcionam automaticamente (deixe o arquivo como{' '}
                                <em>&quot;Qualquer pessoa com o link&quot;</em>). Fotos enviadas do aparelho são otimizadas e comprimidas automaticamente para ficarem bem leves.
                              </p>
                            </div>

                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Descrição Completa
                              </label>
                              <textarea
                                rows={3}
                                required
                                value={editingProduct.description}
                                onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-pink-400 resize-none"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(null);
                              setIsCreatingNew(false);
                            }}
                            className="px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={isSaving || isUploadingImage}
                            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-6 py-2.5 rounded-xl text-xs font-bold disabled:opacity-60"
                          >
                            <Save size={15} />
                            {isSaving ? 'Salvando...' : 'Salvar Kit'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="relative flex-1 max-w-md">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              value={productSearch}
                              onChange={(e) => setProductSearch(e.target.value)}
                              placeholder="Buscar kit por nome ou descrição..."
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:border-pink-400"
                            />
                          </div>

                          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                            {storeSettings.categories.map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setProductCategoryFilter(cat)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                                  productCategoryFilter === cat
                                    ? 'bg-slate-900 text-white'
                                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {cat}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                          {filteredAdminProducts.map((product) => (
                            <div
                              key={product.id}
                              className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col"
                            >
                              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                                <img
                                  key={product.image}
                                  src={getImageUrl(product.image)}
                                  alt={product.name}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    const target = e.target as HTMLImageElement;
                                    const attempt = Number(target.dataset.driveAttempt || '0') + 1;
                                    const alt = getGoogleDriveFallbackUrl(product.image, attempt);
                                    if (alt) {
                                      target.dataset.driveAttempt = String(attempt);
                                      target.src = alt;
                                    }
                                  }}
                                />
                              </div>
                              <div className="p-4 flex-1 flex flex-col">
                                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                                  <span>{product.category}</span>
                                  <div className="flex items-center gap-1.5 tabular-nums">
                                    {typeof product.originalPrice === 'number' &&
                                      product.originalPrice > product.price && (
                                        <span className="text-[11px] text-slate-400 line-through">
                                          R${' '}
                                          {product.originalPrice.toLocaleString('pt-BR', {
                                            minimumFractionDigits: 2,
                                          })}
                                        </span>
                                      )}
                                    <span
                                      className={`font-bold ${
                                        typeof product.originalPrice === 'number' &&
                                        product.originalPrice > product.price
                                          ? 'text-pink-600'
                                          : 'text-slate-900'
                                      }`}
                                    >
                                      R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between gap-2 mt-1">
                                  <h4 className="text-sm font-bold text-slate-900 line-clamp-1">
                                    {product.name}
                                  </h4>
                                  <span
                                    className={`text-[11px] font-bold shrink-0 tabular-nums ${
                                      normalizeProductStock(product.stock) === 0
                                        ? 'text-red-600'
                                        : 'text-emerald-600'
                                    }`}
                                  >
                                    {normalizeProductStock(product.stock) === 0
                                      ? 'Esgotado'
                                      : `${normalizeProductStock(product.stock)} disp.`}
                                  </span>
                                </div>
                                <p className="text-[11px] font-medium text-slate-500 mt-1">
                                  {product.pickupOnly ? 'Somente retirada' : 'Retirada ou entrega'}
                                  {' · '}
                                  {product.allowSameDayMultiple === false
                                    ? '1 reserva/dia'
                                    : 'Múltiplos horários/dia'}
                                </p>
                                <p className="text-xs text-slate-500 mt-1 line-clamp-2 flex-1">
                                  {product.description}
                                </p>

                                <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-100">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsCreatingNew(false);
                                      setEditingProduct({ ...product });
                                    }}
                                    className="flex-1 flex items-center justify-center gap-1.5 bg-slate-100 hover:bg-pink-50 text-slate-800 hover:text-pink-600 py-2 rounded-xl text-xs font-bold transition-colors"
                                  >
                                    <Pencil size={13} />
                                    Editar
                                  </button>
                                  {confirmDeleteId === product.id ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteProduct(product.id)}
                                      className="px-3 py-2 bg-red-600 text-white rounded-xl text-xs font-bold"
                                    >
                                      Confirmar
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(product.id)}
                                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                                      title="Excluir kit"
                                    >
                                      <Trash2 size={15} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* NOTIFICATIONS & ANNOUNCEMENTS TAB */}
                {activeTab === 'notifications' && (
                  <div className="grid lg:grid-cols-2 gap-6">
                    <div className="space-y-6">
                      <DeviceNotificationToggle
                        storeDefaultSound={storeSoundDraft}
                        userProfile={currentAdmin}
                      />

                      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                              <Volume2 size={16} className="text-pink-500" />
                              Som Padrão do Sistema (Loja &amp; Clientes)
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                              Define o som padrão tocado para todos os usuários quando recebem avisos, aceites ou cancelamentos (caso não tenham escolhido um som pessoal).
                            </p>
                          </div>
                        </div>

                        <NotificationSoundPicker
                          value={storeSoundDraft}
                          onChange={(next) => {
                            if (next !== 'auto') setStoreSoundDraft(next);
                          }}
                        />

                        <div className="pt-2 flex justify-end">
                          <button
                            type="button"
                            disabled={isSaving}
                            onClick={() => void handleSaveStoreNotificationSound()}
                            className="inline-flex items-center gap-2 bg-slate-900 hover:bg-pink-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-60"
                          >
                            <Save size={14} />
                            {isSaving ? 'Salvando...' : 'Salvar Som Padrão'}
                          </button>
                        </div>
                      </div>

                      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                        <div className="pb-3 border-b border-slate-100">
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Bell size={16} className="text-pink-500" />
                            Meu Som Neste Aparelho (Admin)
                          </h3>
                          <p className="text-xs text-slate-500 mt-1">
                            Personalize o toque que você escuta neste dispositivo ao receber novos pedidos ou pedidos de cancelamento.
                          </p>
                        </div>

                        <NotificationSoundPicker
                          compact
                          allowAutoOption
                          storeDefaultSound={storeSoundDraft}
                          value={personalAdminSound}
                          onChange={(next) => {
                            setPersonalAdminSound(next);
                            setUserPreferredSound(next === 'auto' ? null : next);
                            const label =
                              next === 'auto'
                                ? `Padrão da loja (${getNotificationSoundLabel(storeSoundDraft)})`
                                : getNotificationSoundLabel(next);
                            showToast('success', `Seu som neste aparelho: ${label}`);
                          }}
                        />
                      </div>
                    </div>

                    <div className="space-y-6">
                      <form
                        onSubmit={(e) => void handlePublishAnnouncement(e)}
                        className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4"
                      >
                        <div className="pb-3 border-b border-slate-100">
                          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <Megaphone size={16} className="text-pink-500" />
                            Enviar Aviso Geral aos Usuários
                          </h3>
                          <p className="text-xs text-slate-500 mt-1">
                            Publica um aviso em destaque para todos os clientes no site e dispara imediatamente o som de notificação para quem estiver conectado.
                          </p>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Título do Aviso
                          </label>
                          <input
                            type="text"
                            maxLength={100}
                            value={announcementTitleDraft}
                            onChange={(e) => setAnnouncementTitleDraft(e.target.value)}
                            placeholder="Ex: Promoção relâmpago ou horário especial"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none focus:border-pink-400"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Mensagem do Aviso
                          </label>
                          <textarea
                            rows={4}
                            maxLength={500}
                            value={announcementMessageDraft}
                            onChange={(e) => setAnnouncementMessageDraft(e.target.value)}
                            placeholder="Ex: Atenção clientes! Retiradas deste sábado até às 13h. Aproveite nossos kits disponíveis!"
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-pink-400 resize-none"
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          {storeSettings.announcementMessage ? (
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => void handleClearAnnouncement()}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold transition-colors"
                            >
                              <Trash2 size={14} />
                              Remover Aviso Ativo
                            </button>
                          ) : (
                            <span />
                          )}

                          <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex items-center gap-2 bg-pink-500 hover:bg-pink-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition-colors disabled:opacity-60"
                          >
                            <Send size={14} />
                            {isSaving ? 'Enviando...' : 'Enviar Aviso com Som'}
                          </button>
                        </div>
                      </form>

                      {storeSettings.announcementMessage && (
                        <div className="bg-pink-50 border border-pink-200 rounded-2xl p-5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black uppercase tracking-wider text-pink-600">
                              Aviso Ativo no Site
                            </span>
                            {storeSettings.announcementSentAt && (
                              <span className="text-[11px] text-pink-700">
                                Enviado em{' '}
                                {new Date(storeSettings.announcementSentAt).toLocaleString('pt-BR')}
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-bold text-slate-900">
                            {storeSettings.announcementTitle || 'Aviso da Boa Festa'}
                          </p>
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {storeSettings.announcementMessage}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STORE EDITOR TAB */}
                {activeTab === 'store' && (
                  <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-6">
                    <div className="grid lg:grid-cols-2 gap-6">
                      <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                        <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
                          Identidade &amp; Capa Principal
                        </h3>
                        <div className="grid sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Nome da Loja
                            </label>
                            <input
                              type="text"
                              required
                              value={settingsForm.storeName}
                              onChange={(e) => setSettingsForm({ ...settingsForm, storeName: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none focus:border-pink-400"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Subtítulo
                            </label>
                            <input
                              type="text"
                              value={settingsForm.storeSubtitle}
                              onChange={(e) => setSettingsForm({ ...settingsForm, storeSubtitle: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none focus:border-pink-400"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Selo Superior
                            </label>
                            <input
                              type="text"
                              value={settingsForm.heroBadge}
                              onChange={(e) => setSettingsForm({ ...settingsForm, heroBadge: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none focus:border-pink-400"
                            />
                          </div>
                        </div>

                        <div className="grid sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Título Linha 1
                            </label>
                            <input
                              type="text"
                              value={settingsForm.heroTitleLine1}
                              onChange={(e) => setSettingsForm({ ...settingsForm, heroTitleLine1: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none focus:border-pink-400"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Título Linha 2
                            </label>
                            <input
                              type="text"
                              value={settingsForm.heroTitleLine2}
                              onChange={(e) => setSettingsForm({ ...settingsForm, heroTitleLine2: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none focus:border-pink-400"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Destaque Rosa
                            </label>
                            <input
                              type="text"
                              value={settingsForm.heroTitleHighlight}
                              onChange={(e) =>
                                setSettingsForm({ ...settingsForm, heroTitleHighlight: e.target.value })
                              }
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none focus:border-pink-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Texto de Apresentação
                          </label>
                          <textarea
                            rows={2}
                            value={settingsForm.heroDescription}
                            onChange={(e) => setSettingsForm({ ...settingsForm, heroDescription: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none focus:border-pink-400 resize-none"
                          />
                        </div>

                        <div className="bg-pink-50/70 p-4 rounded-xl border border-pink-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-slate-900">
                              Carrossel Automático dos Kits ({products.length} foto{products.length === 1 ? '' : 's'} no catálogo)
                            </p>
                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              A foto principal agora exibe automaticamente todos os kits cadastrados em{' '}
                              <strong>Kits &amp; Fotos</strong>. Ao adicionar um novo kit ou colocar uma promoção, ela já aparece automaticamente no carrossel com clique direto para o carrinho.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveTab('products')}
                            className="shrink-0 bg-slate-900 hover:bg-pink-600 text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors"
                          >
                            Gerenciar Kits
                          </button>
                        </div>

                        <div className="grid sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Selo (Número)
                            </label>
                            <input
                              type="text"
                              value={settingsForm.heroStatsNumber || ''}
                              onChange={(e) => setSettingsForm({ ...settingsForm, heroStatsNumber: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Selo (Título)
                            </label>
                            <input
                              type="text"
                              value={settingsForm.heroStatsTitle || ''}
                              onChange={(e) => setSettingsForm({ ...settingsForm, heroStatsTitle: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Selo (Subtítulo)
                            </label>
                            <input
                              type="text"
                              value={settingsForm.heroStatsSubtitle || ''}
                              onChange={(e) => setSettingsForm({ ...settingsForm, heroStatsSubtitle: e.target.value })}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-6">
                        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                          <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
                            Catálogo, Categorias &amp; Como Funciona
                          </h3>
                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Título do Catálogo
                              </label>
                              <input
                                type="text"
                                value={settingsForm.catalogTitle || ''}
                                onChange={(e) => setSettingsForm({ ...settingsForm, catalogTitle: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Subtítulo do Catálogo
                              </label>
                              <input
                                type="text"
                                value={settingsForm.catalogSubtitle || ''}
                                onChange={(e) => setSettingsForm({ ...settingsForm, catalogSubtitle: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Categorias (separadas por vírgula)
                            </label>
                            <input
                              type="text"
                              value={categoriesText}
                              onChange={(e) => setCategoriesText(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                            />
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3 pt-2">
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Título Como Funciona
                              </label>
                              <input
                                type="text"
                                value={settingsForm.howItWorksTitle || ''}
                                onChange={(e) => setSettingsForm({ ...settingsForm, howItWorksTitle: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Subtítulo Como Funciona
                              </label>
                              <input
                                type="text"
                                value={settingsForm.howItWorksSubtitle || ''}
                                onChange={(e) => setSettingsForm({ ...settingsForm, howItWorksSubtitle: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                              />
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-2 gap-3">
                            {howItWorksSteps.map((step, idx) => (
                              <div key={idx} className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-2">
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    value={step.step}
                                    onChange={(e) => handleStepChange(idx, 'step', e.target.value)}
                                    className="w-12 bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-center tabular-nums"
                                  />
                                  <input
                                    type="text"
                                    value={step.title}
                                    onChange={(e) => handleStepChange(idx, 'title', e.target.value)}
                                    className="flex-1 bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold"
                                  />
                                </div>
                                <textarea
                                  rows={2}
                                  value={step.desc}
                                  onChange={(e) => handleStepChange(idx, 'desc', e.target.value)}
                                  className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs resize-none"
                                />
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
                          <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
                            Contato, Redes &amp; Rodapé
                          </h3>
                          <div className="grid sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Localização
                              </label>
                              <input
                                type="text"
                                required
                                value={settingsForm.location}
                                onChange={(e) => setSettingsForm({ ...settingsForm, location: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                WhatsApp (DDI+DDD+Número)
                              </label>
                              <input
                                type="text"
                                required
                                value={settingsForm.whatsappNumber}
                                onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none tabular-nums"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                E-mail de Contato
                              </label>
                              <input
                                type="email"
                                required
                                value={settingsForm.contactEmail}
                                onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Link do Instagram
                              </label>
                              <input
                                type="url"
                                value={settingsForm.instagramUrl}
                                onChange={(e) => setSettingsForm({ ...settingsForm, instagramUrl: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Descrição do Rodapé
                              </label>
                              <input
                                type="text"
                                value={settingsForm.footerDescription || ''}
                                onChange={(e) => setSettingsForm({ ...settingsForm, footerDescription: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-600 mb-1">
                                Copyright
                              </label>
                              <input
                                type="text"
                                value={settingsForm.footerCopyright || ''}
                                onChange={(e) => setSettingsForm({ ...settingsForm, footerCopyright: e.target.value })}
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm outline-none"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="sticky bottom-0 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm">
                      <p className="text-xs text-slate-500">
                        As alterações publicadas atualizam imediatamente para todos os visitantes.
                      </p>
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-6 py-3 rounded-xl text-xs font-bold whitespace-nowrap"
                      >
                        <Save size={15} />
                        {isSaving ? 'Salvando...' : 'Publicar Alterações'}
                      </button>
                    </div>
                  </form>
                )}

                {/* ORDERS TAB */}
                {activeTab === 'orders' && (
                  <div className="space-y-4">
                    <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="relative flex-1 max-w-md">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={orderSearch}
                          onChange={(e) => setOrderSearch(e.target.value)}
                          placeholder="Buscar pedido por cliente ou e-mail..."
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:border-pink-400"
                        />
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                        {[
                          { id: 'all', label: 'Todos' },
                          { id: 'sent_whatsapp', label: `Aguardando (${pendingApprovalCount})` },
                          { id: 'cancel_requested', label: `Cancelamentos (${pendingCancelCount})` },
                          { id: 'confirmed', label: 'Aceitos' },
                          { id: 'cancelled', label: 'Cancelados' },
                          { id: 'saved', label: 'Salvos' },
                          { id: 'completed', label: 'Concluídos' },
                          { id: 'rejected', label: 'Recusados' },
                        ].map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setOrderStatusFilter(st.id as 'all' | OrderStatus)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                              orderStatusFilter === st.id
                                ? 'bg-slate-900 text-white'
                                : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredAdminOrders.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-2xl py-16 text-center text-slate-400">
                        <ShoppingBag size={40} className="mx-auto mb-3 opacity-40" />
                        <p className="font-medium text-sm">Nenhum pedido encontrado para este filtro.</p>
                      </div>
                    ) : (
                      <div className="grid gap-4">
                        {filteredAdminOrders.map((order) => {
                          const phoneDigits = sanitizePhoneDigits(order.customerPhone);
                          const isPendingApproval = order.status === 'sent_whatsapp';
                          const isCancelRequested = order.status === 'cancel_requested';
                          const isCancelled = order.status === 'cancelled';
                          const paymentLabel = order.paymentMethod
                            ? PAYMENT_METHOD_LABELS[order.paymentMethod]
                            : null;
                          const fulfillmentLabel = order.fulfillmentType
                            ? FULFILLMENT_TYPE_LABELS[order.fulfillmentType]
                            : null;
                          const timeRangeText = formatEventTimeRange(
                            order.eventTime,
                            order.eventEndTime
                          );
                          const hasSlotConflict = Boolean(
                            order.eventDate &&
                              (order.status === 'sent_whatsapp' || order.status === 'saved') &&
                              order.items.some((item) => {
                                const prod = products.find((p) => p.id === item.id);
                                const stock = normalizeProductStock(prod?.stock ?? item.stock);
                                const allowSameDay =
                                  (prod?.allowSameDayMultiple ?? item.allowSameDayMultiple) !==
                                  false;
                                const reservedOthers = getReservedQuantityForSlot(
                                  activeOrderSlots,
                                  item.id,
                                  order.eventDate,
                                  order.eventTime,
                                  order.eventEndTime,
                                  allowSameDay,
                                  order.id
                                );
                                return reservedOthers + item.quantity > stock;
                              })
                          );
                          const locationSummary =
                            order.fulfillmentType === 'delivery'
                              ? `Entrega em: ${order.deliveryAddress || 'endereço a combinar'}`
                              : `Retirada no local (${storeSettings.location})`;
                          const whatsappReplyText = encodeURIComponent(
                            order.status === 'confirmed'
                              ? `Olá ${order.customerName}! Boa notícia: sua reserva na ${storeSettings.storeName}${order.eventDate ? ` para o dia ${order.eventDate}${timeRangeText ? ` (${timeRangeText})` : ''}` : ''} foi ACEITA! ${locationSummary}${paymentLabel ? ` · Pagamento: ${paymentLabel}` : ''}. Estamos te esperando!`
                              : order.status === 'cancelled'
                                ? `Olá ${order.customerName}! Confirmamos o cancelamento do seu pedido na ${storeSettings.storeName}${order.eventDate ? ` (dia ${order.eventDate})` : ''}. Quando precisar de uma nova decoração, estamos à disposição!`
                                : order.status === 'rejected'
                                  ? `Olá ${order.customerName}! Sobre seu pedido na ${storeSettings.storeName}${order.eventDate ? ` para ${order.eventDate}` : ''}, infelizmente esse horário ficou indisponível. Podemos escolher outra data ou tema?`
                                  : `Olá ${order.customerName}! Recebemos seu pedido na ${storeSettings.storeName}${order.eventDate ? ` para o dia ${order.eventDate}${timeRangeText ? ` (${timeRangeText})` : ''}` : ''}.`
                          );
                          return (
                            <div
                              key={order.id}
                              className={`p-5 bg-white rounded-2xl border space-y-3 ${
                                isCancelRequested
                                  ? 'border-orange-300 ring-2 ring-orange-100'
                                  : isPendingApproval
                                    ? 'border-pink-300 ring-2 ring-pink-100'
                                    : isCancelled
                                      ? 'border-rose-200 bg-rose-50/20'
                                      : 'border-slate-200'
                              }`}
                            >
                              <div className="flex flex-wrap justify-between items-start gap-3">
                                <div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-sm font-bold text-slate-900">{order.customerName}</p>
                                    {isPendingApproval && (
                                      <span className="text-[10px] font-black uppercase tracking-wider bg-pink-500 text-white px-2.5 py-0.5 rounded-full">
                                        Verificar &amp; Aceitar
                                      </span>
                                    )}
                                    {isCancelRequested && (
                                      <span className="text-[10px] font-black uppercase tracking-wider bg-orange-500 text-white px-2.5 py-0.5 rounded-full">
                                        Cancelamento Solicitado
                                      </span>
                                    )}
                                    {isCancelled && (
                                      <span className="text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-700 px-2.5 py-0.5 rounded-full">
                                        Pedido Cancelado
                                      </span>
                                    )}
                                    {order.notifyOnAccept && (
                                      <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                                        Cliente pediu aviso
                                      </span>
                                    )}
                                    {order.eventDate &&
                                      (isPendingApproval || order.status === 'saved') &&
                                      (hasSlotConflict ? (
                                        <span className="text-[10px] font-bold bg-red-50 text-red-700 border border-red-200 px-2 py-0.5 rounded-full">
                                          Conflito de horário/estoque
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                                          Horário livre no dia
                                        </span>
                                      ))}
                                  </div>
                                  <p className="text-xs text-slate-500 mt-0.5">
                                    {order.customerEmail}
                                    {order.customerPhone ? ` · Contato: ${order.customerPhone}` : ''}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1 tabular-nums">
                                    <span>Salvo em {new Date(order.createdAt).toLocaleString('pt-BR')}</span>
                                    {order.eventDate && (
                                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                        <Calendar size={12} className="text-pink-500" />
                                        Data: {order.eventDate}
                                      </span>
                                    )}
                                    {timeRangeText && (
                                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                        <Clock size={12} className="text-pink-500" />
                                        Horário: {timeRangeText}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  {(order.status === 'sent_whatsapp' || order.status === 'saved') && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleUpdateOrderStatus(order, 'confirmed')}
                                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors"
                                      >
                                        <CheckCircle2 size={14} />
                                        Aceitar Pedido
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleUpdateOrderStatus(order, 'rejected')}
                                        className="inline-flex items-center gap-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors"
                                      >
                                        <XCircle size={14} />
                                        Recusar
                                      </button>
                                    </>
                                  )}
                                  {isCancelRequested && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleUpdateOrderStatus(order, 'cancelled')}
                                        className="inline-flex items-center gap-1.5 bg-orange-600 hover:bg-orange-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors"
                                      >
                                        <Ban size={14} />
                                        Aprovar Cancelamento
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void handleUpdateOrderStatus(order, 'confirmed')}
                                        className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors"
                                      >
                                        <CheckCircle2 size={14} />
                                        Manter Pedido
                                      </button>
                                    </>
                                  )}
                                  {(order.status === 'confirmed' || order.status === 'sent_whatsapp') && (
                                    <button
                                      type="button"
                                      onClick={() => void handleUpdateOrderStatus(order, 'completed')}
                                      className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors shadow-sm"
                                    >
                                      <Check size={14} />
                                      Concluído · Liberar Kit
                                    </button>
                                  )}
                                  {phoneDigits && (
                                    <a
                                      href={`https://wa.me/${phoneDigits}?text=${whatsappReplyText}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 px-3 py-1.5 rounded-xl text-xs font-bold"
                                    >
                                      {order.status === 'confirmed'
                                        ? 'Avisar Aceite no WhatsApp'
                                        : 'WhatsApp'}
                                      <ExternalLink size={12} />
                                    </a>
                                  )}
                                  <select
                                    value={order.status}
                                    onChange={(e) =>
                                      void handleUpdateOrderStatus(order, e.target.value as OrderStatus)
                                    }
                                    className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none"
                                  >
                                    {Object.entries(ORDER_STATUS_LABELS).map(([val, label]) => (
                                      <option key={val} value={val}>
                                        {label}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    onClick={() => void handleDeleteOrder(order.id)}
                                    className="p-2 text-slate-400 hover:text-red-600 rounded-xl hover:bg-red-50 transition-colors"
                                    title="Excluir pedido"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {order.items.map((item) => (
                                  <span
                                    key={item.id}
                                    className="bg-slate-50 border border-slate-200/80 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-700 tabular-nums"
                                  >
                                    {item.quantity}x {item.name} — R${' '}
                                    {(item.price * item.quantity).toLocaleString('pt-BR', {
                                      minimumFractionDigits: 2,
                                    })}
                                  </span>
                                ))}
                              </div>

                              {(paymentLabel || fulfillmentLabel || order.deliveryAddress || order.customerPhone) && (
                                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                                  {paymentLabel && (
                                    <span className="inline-flex items-center gap-1.5">
                                      <CreditCard size={13} className="text-pink-500 shrink-0" />
                                      Pagamento: <strong className="text-slate-900">{paymentLabel}</strong>
                                    </span>
                                  )}
                                  {fulfillmentLabel && (
                                    <span className="inline-flex items-center gap-1.5">
                                      <MapPin size={13} className="text-pink-500 shrink-0" />
                                      Modalidade: <strong className="text-slate-900">{fulfillmentLabel}</strong>
                                    </span>
                                  )}
                                  {order.deliveryAddress && (
                                    <span className="inline-flex items-center gap-1.5 sm:col-span-2">
                                      <MapPin size={13} className="text-pink-500 shrink-0" />
                                      Local: <strong className="text-slate-900">{order.deliveryAddress}</strong>
                                    </span>
                                  )}
                                  {order.customerPhone && (
                                    <span className="inline-flex items-center gap-1.5">
                                      <Phone size={13} className="text-pink-500 shrink-0" />
                                      Contato: <strong className="text-slate-900">{order.customerPhone}</strong>
                                    </span>
                                  )}
                                </div>
                              )}

                              {order.cancellationReason && (isCancelRequested || isCancelled) && (
                                <div
                                  className={`p-3 rounded-xl border text-xs space-y-1 ${
                                    isCancelRequested
                                      ? 'bg-orange-50 border-orange-200 text-orange-900'
                                      : 'bg-rose-50 border-rose-200 text-rose-900'
                                  }`}
                                >
                                  <p className="font-bold">
                                    {isCancelRequested
                                      ? 'Motivo da desistência / solicitação de cancelamento:'
                                      : 'Pedido cancelado — motivo informado:'}
                                  </p>
                                  <p>{order.cancellationReason}</p>
                                </div>
                              )}

                              {order.notes && (
                                <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-200/70">
                                  Observações: {order.notes}
                                </p>
                              )}

                              {order.adminNotice && (
                                <div className="p-3 rounded-xl bg-pink-50 border border-pink-200 text-xs text-pink-950 space-y-0.5">
                                  <div className="flex items-center justify-between gap-2 font-bold text-pink-700">
                                    <span className="inline-flex items-center gap-1.5">
                                      <MessageSquare size={13} />
                                      Aviso enviado ao cliente:
                                    </span>
                                    {order.adminNoticeAt && (
                                      <span className="text-[10px] font-medium">
                                        {new Date(order.adminNoticeAt).toLocaleString('pt-BR')}
                                      </span>
                                    )}
                                  </div>
                                  <p>{order.adminNotice}</p>
                                </div>
                              )}

                              {noticeOrderId === order.id && (
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                                  <label className="block text-xs font-bold text-slate-800">
                                    Enviar aviso direto para {order.customerName} (dispara alerta sonoro):
                                  </label>
                                  <textarea
                                    rows={2}
                                    maxLength={500}
                                    value={orderNoticeDraft}
                                    onChange={(e) => setOrderNoticeDraft(e.target.value)}
                                    placeholder="Ex: Seu kit já está separado! Pode retirar a partir das 14h."
                                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none focus:border-pink-400 resize-none"
                                  />
                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setNoticeOrderId(null);
                                        setOrderNoticeDraft('');
                                      }}
                                      className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200"
                                    >
                                      Cancelar
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() => void handleSendOrderNotice(order)}
                                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-pink-500 hover:bg-pink-600 text-white text-xs font-bold disabled:opacity-60"
                                    >
                                      <Send size={12} />
                                      Enviar Aviso
                                    </button>
                                  </div>
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (noticeOrderId === order.id) {
                                      setNoticeOrderId(null);
                                      setOrderNoticeDraft('');
                                    } else {
                                      setNoticeOrderId(order.id);
                                      setOrderNoticeDraft(order.adminNotice || '');
                                    }
                                  }}
                                  className="inline-flex items-center gap-1.5 text-xs font-bold text-pink-600 hover:text-pink-700 hover:bg-pink-50 px-3 py-1.5 rounded-xl border border-pink-200 transition-colors"
                                >
                                  <Send size={13} />
                                  {order.adminNotice ? 'Atualizar Aviso ao Cliente' : 'Enviar Aviso ao Cliente'}
                                </button>
                                <div className="text-right font-bold text-sm text-slate-900 tabular-nums">
                                  Total: R$ {order.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* REVIEWS TAB */}
                {activeTab === 'reviews' && (
                  <div className="space-y-4">
                    {editingReview ? (
                      <form
                        onSubmit={(e) => void handleSaveReview(e)}
                        className="max-w-2xl space-y-4 bg-white p-6 rounded-2xl border border-slate-200"
                      >
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                          <h3 className="text-base font-display font-bold text-slate-900">
                            {isCreatingReview ? 'Novo Depoimento' : 'Editar Depoimento'}
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingReview(null);
                              setIsCreatingReview(false);
                            }}
                            className="text-xs font-semibold text-slate-500 hover:text-slate-900"
                          >
                            Cancelar
                          </button>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Nome do Cliente
                          </label>
                          <input
                            type="text"
                            required
                            value={editingReview.author}
                            onChange={(e) => setEditingReview({ ...editingReview, author: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Avaliação (1 a 5 estrelas)
                          </label>
                          <div className="flex gap-2">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setEditingReview({ ...editingReview, rating: star })}
                                className={`p-2 rounded-xl border ${
                                  editingReview.rating >= star
                                    ? 'bg-amber-50 border-amber-300 text-amber-500'
                                    : 'bg-white border-slate-200 text-slate-300'
                                }`}
                              >
                                <Star size={16} className="fill-current" />
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">
                            Mensagem
                          </label>
                          <textarea
                            rows={3}
                            required
                            value={editingReview.text}
                            onChange={(e) => setEditingReview({ ...editingReview, text: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm outline-none resize-none"
                          />
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={isSaving}
                            className="flex items-center gap-2 bg-slate-900 text-white px-6 py-2.5 rounded-xl text-xs font-bold"
                          >
                            <Save size={15} />
                            Salvar Depoimento
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex justify-between items-center gap-4">
                          <p className="text-xs text-slate-500">
                            Adicione, edite ou remova depoimentos exibidos na página inicial.
                          </p>
                          <button
                            onClick={() => {
                              setIsCreatingReview(true);
                              setEditingReview({
                                id: '',
                                author: '',
                                text: '',
                                rating: 5,
                                date: new Date().toISOString(),
                              });
                            }}
                            className="flex items-center gap-2 bg-slate-900 text-white px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap"
                          >
                            <Plus size={15} />
                            Novo Depoimento
                          </button>
                        </div>

                        <div className="grid md:grid-cols-2 gap-4">
                          {reviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="flex items-start justify-between gap-4 p-5 bg-white rounded-2xl border border-slate-200"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-bold text-slate-900">{rev.author}</span>
                                  <span className="text-xs text-amber-500 font-bold tabular-nums">
                                    ★ {rev.rating}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{rev.text}</p>
                                <span className="text-[11px] text-slate-400 mt-2 block tabular-nums">
                                  {new Date(rev.date).toLocaleDateString('pt-BR')}
                                </span>
                              </div>
                              <div className="flex gap-1.5 shrink-0">
                                <button
                                  onClick={() => {
                                    setIsCreatingReview(false);
                                    setEditingReview({ ...rev });
                                  }}
                                  className="p-2 text-slate-500 hover:text-pink-600 rounded-xl hover:bg-slate-50"
                                  title="Editar depoimento"
                                >
                                  <Pencil size={15} />
                                </button>
                                <button
                                  onClick={() => void handleDeleteReview(rev.id)}
                                  className="p-2 text-slate-400 hover:text-red-600 rounded-xl hover:bg-red-50"
                                  title="Excluir depoimento"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* USERS TAB */}
                {activeTab === 'users' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-slate-900 text-white text-xs flex items-start gap-3">
                      <Shield size={17} className="shrink-0 text-pink-400 mt-0.5" />
                      <div>
                        <p className="font-bold">Acesso Administrativo Exclusivo</p>
                        <p className="text-slate-300 mt-0.5">
                          Somente os e-mails autorizados{' '}
                          <span className="text-white font-semibold">bjcarvalho007@gmail.com</span> e{' '}
                          <span className="text-white font-semibold">miriankelly.8@gmail.com</span>{' '}
                          (com conta verificada) possuem permissão de administrador. Todos os demais cadastros atuam exclusivamente como clientes.
                        </p>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="relative flex-1 max-w-md">
                        <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Buscar usuário por nome ou e-mail..."
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:border-pink-400"
                        />
                      </div>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {filteredUsers.length} usuário(s)
                      </span>
                    </div>

                    {filteredUsers.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-2xl py-16 text-center text-slate-400">
                        <Users size={40} className="mx-auto mb-3 opacity-40" />
                        <p className="font-medium text-sm">Nenhum usuário encontrado.</p>
                      </div>
                    ) : (
                      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
                        {filteredUsers.map((u) => {
                          const isSelf = u.uid === currentAdmin?.uid;
                          const isExclusiveAdmin = isAdminEmail(u.email);
                          return (
                            <div
                              key={u.uid}
                              className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-6"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {u.photoURL ? (
                                  <img
                                    src={getImageUrl(u.photoURL)}
                                    alt={u.displayName}
                                    className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200"
                                    referrerPolicy="no-referrer"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-full bg-pink-100 text-pink-600 flex items-center justify-center font-bold text-sm shrink-0">
                                    {u.displayName.charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                                    <span className="truncate">{u.displayName}</span>
                                    <span className="text-xs font-medium text-slate-400">·</span>
                                    <span
                                      className={`text-xs font-semibold ${
                                        isExclusiveAdmin ? 'text-pink-600' : 'text-slate-500'
                                      }`}
                                    >
                                      {isExclusiveAdmin ? 'Administrador Exclusivo' : 'Cliente'}
                                    </span>
                                    {isSelf && <span className="text-xs font-normal text-slate-400">(Você)</span>}
                                  </div>
                                  <p className="text-xs text-slate-500 truncate">
                                    {u.email}
                                    {u.phone ? ` · ${u.phone}` : ''}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                {!isSelf && !isExclusiveAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteUserDoc(u.uid)}
                                    className="p-2 text-slate-400 hover:text-red-600 rounded-xl hover:bg-red-50"
                                    title="Remover usuário do banco"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

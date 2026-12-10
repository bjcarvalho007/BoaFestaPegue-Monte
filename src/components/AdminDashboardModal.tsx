/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, FormEvent } from 'react';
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
  Check,
  RefreshCw,
  AlertTriangle,
  Link as LinkIcon,
} from 'lucide-react';
import { Product, StoreSettings, SavedOrder, Review, OrderStatus } from '../types';
import {
  saveProduct,
  deleteProduct,
  seedInitialProducts,
  saveStoreSettings,
  updateOrderStatus,
  deleteOrder,
  deleteReviewFromFirestore,
  uploadKitImage,
} from '../services/firebaseService';
import { PRODUCTS } from '../data/mockData';
import { getImageUrl } from '../utils/image';

interface AdminDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  isUsingFallbackProducts: boolean;
  firestorePermissionDenied: boolean;
  storeSettings: StoreSettings;
  orders: SavedOrder[];
  reviews: Review[];
  initialEditingProduct?: Product | null;
}

type AdminTab = 'products' | 'store' | 'orders' | 'reviews';

const EMPTY_PRODUCT: Product = {
  id: '',
  name: '',
  description: '',
  price: 40,
  category: 'Festa',
  image: '',
};

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  saved: 'Salvo pelo Cliente',
  sent_whatsapp: 'Enviado WhatsApp',
  confirmed: 'Confirmado',
  completed: 'Concluído',
};

export default function AdminDashboardModal({
  isOpen,
  onClose,
  products,
  isUsingFallbackProducts,
  firestorePermissionDenied,
  storeSettings,
  orders,
  reviews,
  initialEditingProduct,
}: AdminDashboardModalProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [settingsForm, setSettingsForm] = useState<StoreSettings>(storeSettings);
  const [categoriesText, setCategoriesText] = useState(storeSettings.categories.join(', '));

  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setSettingsForm(storeSettings);
    setCategoriesText(storeSettings.categories.join(', '));
  }, [storeSettings]);

  useEffect(() => {
    if (isOpen && initialEditingProduct) {
      setActiveTab('products');
      setEditingProduct({ ...initialEditingProduct });
      setIsCreatingNew(false);
    }
  }, [isOpen, initialEditingProduct]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 4500);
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

  const handleHeroImageUpload = async (file: File) => {
    setIsUploadingImage(true);
    try {
      const url = await uploadKitImage(file, 'hero');
      setSettingsForm((prev) => ({ ...prev, heroImage: url }));
      showToast('success', 'Foto principal carregada! Clique em Salvar Configurações.');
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
        categories: finalCategories,
      });
      showToast('success', 'Configurações da loja atualizadas online!');
    } catch {
      showToast('error', 'Erro ao salvar configurações. Publique as regras do Firestore no Firebase Console.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    try {
      await updateOrderStatus(orderId, status);
      showToast('success', 'Status do pedido atualizado.');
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

  const handleDeleteReview = async (reviewId: string) => {
    try {
      await deleteReviewFromFirestore(reviewId);
      showToast('success', 'Depoimento removido.');
    } catch {
      showToast('error', 'Erro ao remover depoimento.');
    }
  };

  const availableCategories = storeSettings.categories.filter((c) => c !== 'Todos');

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 20 }}
            className="fixed inset-3 sm:inset-6 md:inset-10 max-w-6xl mx-auto bg-white rounded-[2rem] md:rounded-[2.5rem] shadow-2xl z-[101] flex flex-col overflow-hidden"
          >
            <div className="px-6 md:px-8 py-5 border-b border-gray-100 flex items-center justify-between bg-white">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.25em] text-pink-500">
                  Administração Total
                </span>
                <h2 className="text-xl md:text-2xl font-display font-bold uppercase tracking-tight text-gray-900">
                  Painel do Administrador
                </h2>
              </div>
              <button
                onClick={onClose}
                className="p-2.5 hover:bg-gray-100 rounded-full transition-colors"
                aria-label="Fechar painel"
              >
                <X size={22} />
              </button>
            </div>

            <div className="px-6 md:px-8 py-3 bg-gray-50 border-b border-gray-100 flex gap-2 overflow-x-auto no-scrollbar">
              {[
                { id: 'products', label: `Kits & Fotos (${products.length})`, icon: Package },
                { id: 'store', label: 'Editar Site & Contato', icon: Sliders },
                { id: 'orders', label: `Pedidos (${orders.length})`, icon: ShoppingBag },
                { id: 'reviews', label: `Depoimentos (${reviews.length})`, icon: MessageSquare },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as AdminTab)}
                    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                      isActive
                        ? 'bg-black text-white shadow-md'
                        : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200/70'
                    }`}
                  >
                    <Icon size={15} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {firestorePermissionDenied && (
              <div className="mx-6 md:mx-8 mt-4 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-3">
                <AlertTriangle size={18} className="shrink-0 text-amber-600 mt-0.5" />
                <div>
                  <p className="font-bold uppercase tracking-wider">
                    Regras do Firestore ainda não publicadas no projeto boa-festa
                  </p>
                  <p className="mt-1 text-amber-800">
                    Para salvar edições de kits, fotos e pedidos online no banco de dados, abra o{' '}
                    <strong>Firebase Console → Firestore Database → Rules</strong> e publique o conteúdo do arquivo{' '}
                    <code>firestore.rules</code>.
                  </p>
                </div>
              </div>
            )}

            {statusMessage && (
              <div
                className={`mx-6 md:mx-8 mt-4 p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2.5 ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-600 border border-red-200'
                }`}
              >
                {statusMessage.type === 'success' ? <Check size={16} /> : <AlertTriangle size={16} />}
                <span>{statusMessage.text}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 md:p-8">
              {activeTab === 'products' && (
                <div>
                  {isUsingFallbackProducts && !editingProduct && !firestorePermissionDenied && (
                    <div className="mb-6 p-4 rounded-2xl bg-pink-50 border border-pink-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-bold text-pink-700 uppercase tracking-wider">
                          Catálogo inicial ainda não salvo no Firebase
                        </p>
                        <p className="text-xs text-pink-600 mt-0.5">
                          Clique em sincronizar para salvar os 17 kits no Firestore (ou edite qualquer kit que salvamos automaticamente).
                        </p>
                      </div>
                      <button
                        onClick={() => void handleSeedCatalog()}
                        disabled={isSaving}
                        className="shrink-0 flex items-center gap-2 bg-pink-500 hover:bg-pink-600 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider"
                      >
                        <RefreshCw size={14} className={isSaving ? 'animate-spin' : ''} />
                        Sincronizar Catálogo
                      </button>
                    </div>
                  )}

                  {editingProduct ? (
                    <form
                      onSubmit={(e) => void handleSaveProduct(e)}
                      className="max-w-2xl mx-auto space-y-5 bg-gray-50 p-6 md:p-8 rounded-3xl border border-gray-100"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-lg font-display font-bold uppercase">
                          {isCreatingNew ? 'Novo Kit de Decoração' : `Editando: ${editingProduct.name}`}
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(null);
                            setIsCreatingNew(false);
                          }}
                          className="text-xs font-bold text-gray-500 hover:text-black"
                        >
                          Voltar à lista
                        </button>
                      </div>

                      <div className="grid sm:grid-cols-[160px_1fr] gap-5 items-start">
                        <div className="space-y-2">
                          <div className="aspect-square rounded-2xl overflow-hidden bg-white border border-gray-200 flex items-center justify-center">
                            {editingProduct.image ? (
                              <img
                                src={getImageUrl(editingProduct.image)}
                                alt="Prévia"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="text-[11px] text-gray-400 text-center px-2">Sem foto</span>
                            )}
                          </div>
                          <label className="w-full flex items-center justify-center gap-2 bg-white hover:bg-gray-100 border border-gray-200 text-gray-800 py-2.5 px-3 rounded-xl text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors">
                            <Upload size={14} />
                            {isUploadingImage ? 'Enviando...' : 'Subir Foto'}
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
                            <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                              Nome do Kit
                            </label>
                            <input
                              type="text"
                              required
                              value={editingProduct.name}
                              onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                              placeholder="Ex: Kit Stitch Luxo"
                              className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                                Preço (R$)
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
                                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                                Categoria
                              </label>
                              <select
                                value={editingProduct.category}
                                onChange={(e) =>
                                  setEditingProduct({ ...editingProduct, category: e.target.value })
                                }
                                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                              >
                                {availableCategories.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {cat}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                              Link da Foto ou Caminho
                            </label>
                            <div className="relative">
                              <LinkIcon size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                              <input
                                type="text"
                                value={editingProduct.image}
                                onChange={(e) => setEditingProduct({ ...editingProduct, image: e.target.value })}
                                placeholder="https://... ou nome-do-arquivo.png"
                                className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-4 py-2.5 text-xs outline-none focus:border-pink-400"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                          Descrição
                        </label>
                        <textarea
                          rows={3}
                          required
                          value={editingProduct.description}
                          onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                          className="w-full bg-white border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400 resize-none"
                        />
                      </div>

                      <div className="flex justify-end gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(null);
                            setIsCreatingNew(false);
                          }}
                          className="px-5 py-3 rounded-xl text-xs font-bold uppercase tracking-wider text-gray-600 hover:bg-gray-200/70"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={isSaving || isUploadingImage}
                          className="flex items-center gap-2 bg-black text-white px-6 py-3 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-gray-800 disabled:opacity-60"
                        >
                          <Save size={15} />
                          {isSaving ? 'Salvando...' : 'Salvar Kit'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="flex justify-between items-center mb-6">
                        <p className="text-xs text-gray-500">
                          Edite fotos, preços, nomes ou adicione novos temas ao catálogo.
                        </p>
                        <button
                          onClick={() => {
                            setIsCreatingNew(true);
                            setEditingProduct({
                              ...EMPTY_PRODUCT,
                              id: `kit-${Date.now()}`,
                              category: availableCategories[0] || 'Festa',
                            });
                          }}
                          className="flex items-center gap-2 bg-black text-white px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider hover:bg-gray-800 shadow-lg shadow-gray-200"
                        >
                          <Plus size={16} />
                          Novo Kit
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {products.map((product) => (
                          <div
                            key={product.id}
                            className="flex gap-3.5 p-3.5 bg-gray-50 rounded-2xl border border-gray-100 items-center"
                          >
                            <img
                              src={getImageUrl(product.image)}
                              alt={product.name}
                              className="w-16 h-16 rounded-xl object-cover bg-white shrink-0 border border-gray-200"
                            />
                            <div className="flex-1 min-w-0">
                              <span className="text-[9px] font-black uppercase tracking-widest text-pink-500">
                                {product.category}
                              </span>
                              <h4 className="text-sm font-bold text-gray-900 truncate">{product.name}</h4>
                              <p className="text-xs font-black text-gray-700">
                                R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                              </p>
                            </div>
                            <div className="flex flex-col gap-1.5">
                              <button
                                onClick={() => {
                                  setIsCreatingNew(false);
                                  setEditingProduct({ ...product });
                                }}
                                className="p-2 bg-white hover:bg-pink-50 text-gray-700 hover:text-pink-600 rounded-xl border border-gray-200 transition-colors"
                                title="Editar kit"
                              >
                                <Pencil size={14} />
                              </button>
                              {confirmDeleteId === product.id ? (
                                <button
                                  onClick={() => void handleDeleteProduct(product.id)}
                                  className="px-2 py-1 bg-red-500 text-white rounded-lg text-[10px] font-bold"
                                >
                                  Confirmar
                                </button>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteId(product.id)}
                                  className="p-2 bg-white hover:bg-red-50 text-gray-400 hover:text-red-500 rounded-xl border border-gray-200 transition-colors"
                                  title="Excluir kit"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {activeTab === 'store' && (
                <form onSubmit={(e) => void handleSaveSettings(e)} className="max-w-3xl mx-auto space-y-6">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        Nome da Loja
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsForm.storeName}
                        onChange={(e) => setSettingsForm({ ...settingsForm, storeName: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        Subtítulo
                      </label>
                      <input
                        type="text"
                        value={settingsForm.storeSubtitle}
                        onChange={(e) => setSettingsForm({ ...settingsForm, storeSubtitle: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        Título Linha 1
                      </label>
                      <input
                        type="text"
                        value={settingsForm.heroTitleLine1}
                        onChange={(e) => setSettingsForm({ ...settingsForm, heroTitleLine1: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        Título Linha 2
                      </label>
                      <input
                        type="text"
                        value={settingsForm.heroTitleLine2}
                        onChange={(e) => setSettingsForm({ ...settingsForm, heroTitleLine2: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        Destaque Rosa
                      </label>
                      <input
                        type="text"
                        value={settingsForm.heroTitleHighlight}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, heroTitleHighlight: e.target.value })
                        }
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                      Texto de Apresentação (Hero)
                    </label>
                    <textarea
                      rows={3}
                      value={settingsForm.heroDescription}
                      onChange={(e) => setSettingsForm({ ...settingsForm, heroDescription: e.target.value })}
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400 resize-none"
                    />
                  </div>

                  <div className="grid sm:grid-cols-[120px_1fr] gap-4 items-center bg-gray-50 p-4 rounded-2xl border border-gray-100">
                    <img
                      src={getImageUrl(settingsForm.heroImage)}
                      alt="Foto Principal"
                      className="w-28 h-28 rounded-2xl object-cover border border-gray-200"
                    />
                    <div className="space-y-2">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500">
                        Foto Principal da Capa
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={settingsForm.heroImage}
                          onChange={(e) => setSettingsForm({ ...settingsForm, heroImage: e.target.value })}
                          className="flex-1 min-w-[200px] bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none"
                        />
                        <label className="flex items-center gap-1.5 bg-white hover:bg-gray-100 border border-gray-200 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer">
                          <Upload size={14} />
                          Subir Foto
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleHeroImageUpload(file);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        Localização
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsForm.location}
                        onChange={(e) => setSettingsForm({ ...settingsForm, location: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        WhatsApp (com DDI/DDD, só números)
                      </label>
                      <input
                        type="text"
                        required
                        value={settingsForm.whatsappNumber}
                        onChange={(e) => setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        E-mail de Contato
                      </label>
                      <input
                        type="email"
                        required
                        value={settingsForm.contactEmail}
                        onChange={(e) => setSettingsForm({ ...settingsForm, contactEmail: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        Link do Instagram
                      </label>
                      <input
                        type="url"
                        value={settingsForm.instagramUrl}
                        onChange={(e) => setSettingsForm({ ...settingsForm, instagramUrl: e.target.value })}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                      Categorias (separadas por vírgula)
                    </label>
                    <input
                      type="text"
                      value={categoriesText}
                      onChange={(e) => setCategoriesText(e.target.value)}
                      placeholder="Todos, Promoção, Festa, Cilindros & Boleiras"
                      className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-pink-400"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="flex items-center gap-2 bg-black text-white px-7 py-4 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-gray-800 shadow-xl shadow-gray-200"
                    >
                      <Save size={16} />
                      {isSaving ? 'Salvando...' : 'Salvar Configurações'}
                    </button>
                  </div>
                </form>
              )}

              {activeTab === 'orders' && (
                <div className="space-y-4">
                  {orders.length === 0 ? (
                    <div className="py-16 text-center text-gray-400">
                      <ShoppingBag size={40} className="mx-auto mb-3 opacity-40" />
                      <p className="font-medium">Nenhum pedido salvo pelos clientes ainda.</p>
                    </div>
                  ) : (
                    orders.map((order) => (
                      <div
                        key={order.id}
                        className="p-5 bg-gray-50 rounded-2xl border border-gray-100 space-y-3"
                      >
                        <div className="flex flex-wrap justify-between items-start gap-3">
                          <div>
                            <p className="text-sm font-bold text-gray-900">{order.customerName}</p>
                            <p className="text-xs text-gray-500">{order.customerEmail}</p>
                            <p className="text-[11px] text-gray-400 mt-0.5">
                              Salvo em {new Date(order.createdAt).toLocaleString('pt-BR')}
                              {order.eventDate ? ` • Festa: ${order.eventDate}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={order.status}
                              onChange={(e) =>
                                void handleUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                              }
                              className="bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-bold text-gray-800 outline-none"
                            >
                              {Object.entries(ORDER_STATUS_LABELS).map(([val, label]) => (
                                <option key={val} value={val}>
                                  {label}
                                </option>
                              ))}
                            </select>
                            <button
                              onClick={() => void handleDeleteOrder(order.id)}
                              className="p-2 text-gray-400 hover:text-red-500 rounded-xl hover:bg-red-50 transition-colors"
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
                              className="bg-white border border-gray-200 px-3 py-1.5 rounded-xl text-xs font-medium text-gray-700"
                            >
                              {item.quantity}x {item.name} — R${' '}
                              {(item.price * item.quantity).toLocaleString('pt-BR', {
                                minimumFractionDigits: 2,
                              })}
                            </span>
                          ))}
                        </div>

                        {order.notes && (
                          <p className="text-xs text-gray-600 bg-white p-3 rounded-xl border border-gray-100">
                            Obs: {order.notes}
                          </p>
                        )}

                        <div className="text-right font-black text-sm text-gray-900">
                          Total: R$ {order.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'reviews' && (
                <div className="space-y-3">
                  {reviews.map((rev) => (
                    <div
                      key={rev.id}
                      className="flex items-start justify-between gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-gray-900">{rev.author}</span>
                          <span className="text-xs text-amber-500 font-bold">★ {rev.rating}</span>
                        </div>
                        <p className="text-xs text-gray-600 mt-1">{rev.text}</p>
                        <span className="text-[10px] text-gray-400 mt-1 block">
                          {new Date(rev.date).toLocaleDateString('pt-BR')}
                        </span>
                      </div>
                      <button
                        onClick={() => void handleDeleteReview(rev.id)}
                        className="p-2 text-gray-400 hover:text-red-500 rounded-xl hover:bg-red-50"
                        title="Excluir depoimento"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

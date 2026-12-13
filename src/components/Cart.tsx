/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo, useEffect } from 'react';
import {
  X,
  Trash2,
  ShoppingBag,
  Plus,
  Minus,
  Bookmark,
  Check,
  AlertTriangle,
  Calendar,
  MapPin,
  Phone,
  CreditCard,
  Truck,
  Store,
  Bell,
  Camera,
  Hash,
  MessageSquare,
  ExternalLink,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CartItem,
  Product,
  UserProfile,
  AvailabilitySlot,
  PaymentMethod,
  FulfillmentType,
} from '../types';
import { getImageUrl } from '../utils/image';
import {
  getDeviceNotificationPermission,
  requestDeviceNotificationPermission,
} from '../utils/notificationSound';
import { syncPushSubscription } from '../utils/pushClient';
import {
  generateOrderNumber,
  getReservedQuantityForSlot,
  normalizeProductStock,
  PAYMENT_METHOD_LABELS,
  FULFILLMENT_TYPE_LABELS,
} from '../services/firebaseService';

interface CartProps {
  isOpen: boolean;
  onClose: () => void;
  items: CartItem[];
  products: Product[];
  availabilitySlots: AvailabilitySlot[];
  storeLocation: string;
  onRemove: (id: string) => void;
  onUpdateQuantity: (id: string, quantity: number) => void;
  onUpdateItemDetails: (
    id: string,
    details: { itemNotes?: string; wantsPhoto?: boolean }
  ) => void;
  whatsappNumber: string;
  userProfile: UserProfile | null;
  onOpenAuth: (subtitle?: string) => void;
  onSaveOrder: (details: {
    orderNumber: string;
    eventDate?: string;
    customerPhone?: string;
    notifyOnAccept?: boolean;
    paymentMethod?: PaymentMethod;
    fulfillmentType?: FulfillmentType;
    deliveryAddress?: string;
    notes?: string;
    status: 'saved' | 'sent_whatsapp';
  }) => Promise<void>;
}

export default function Cart({
  isOpen,
  onClose,
  items,
  products,
  availabilitySlots,
  storeLocation,
  onRemove,
  onUpdateQuantity,
  onUpdateItemDetails,
  whatsappNumber,
  userProfile,
  onOpenAuth,
  onSaveOrder,
}: CartProps) {
  const [draftOrderNumber, setDraftOrderNumber] = useState<string>(() => generateOrderNumber());
  const [eventDate, setEventDate] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notifyOnAccept, setNotifyOnAccept] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('pickup');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (items.length === 0) {
      setDraftOrderNumber(generateOrderNumber());
    }
  }, [items.length]);

  useEffect(() => {
    if (userProfile?.phone && !customerPhone) {
      setCustomerPhone(userProfile.phone);
    }
    if (userProfile?.address && !deliveryAddress) {
      setDeliveryAddress(userProfile.address);
    }
  }, [userProfile, customerPhone, deliveryAddress]);

  const todayIso = new Date().toISOString().split('T')[0];
  const total = items.reduce((acc, item) => acc + item.price * item.quantity, 0);

  const pickupOnlyItems = useMemo(() => {
    return items.filter((item) => {
      const liveProduct = products.find((p) => p.id === item.id);
      return Boolean(liveProduct?.pickupOnly ?? item.pickupOnly);
    });
  }, [items, products]);

  const hasPickupOnlyItem = pickupOnlyItems.length > 0;
  const effectiveFulfillmentType: FulfillmentType = hasPickupOnlyItem ? 'pickup' : fulfillmentType;

  const itemAvailability = useMemo(() => {
    const map: Record<
      string,
      {
        totalStock: number;
        reserved: number;
        available: number;
        hasConflict: boolean;
        pickupOnly: boolean;
        allowSameDayMultiple: boolean;
        originalPrice?: number;
      }
    > = {};

    for (const item of items) {
      const liveProduct = products.find((p) => p.id === item.id);
      const totalStock = normalizeProductStock(liveProduct?.stock ?? item.stock);
      const pickupOnly = Boolean(liveProduct?.pickupOnly ?? item.pickupOnly);
      const allowSameDayMultiple =
        (liveProduct?.allowSameDayMultiple ?? item.allowSameDayMultiple) !== false;
      const originalPrice = liveProduct?.originalPrice ?? item.originalPrice;
      const reserved = eventDate
        ? getReservedQuantityForSlot(
            availabilitySlots,
            item.id,
            eventDate,
            undefined,
            undefined,
            allowSameDayMultiple
          )
        : 0;
      const available = Math.max(0, totalStock - reserved);
      map[item.id] = {
        totalStock,
        reserved,
        available,
        hasConflict: item.quantity > available,
        pickupOnly,
        allowSameDayMultiple,
        originalPrice,
      };
    }

    return map;
  }, [items, products, availabilitySlots, eventDate]);

  const hasAnyConflict = items.some((item) => itemAvailability[item.id]?.hasConflict);
  const needsDeliveryAddress =
    effectiveFulfillmentType === 'delivery' && !deliveryAddress.trim();
  const anyItemWantsPhoto = items.some((item) => Boolean(item.wantsPhoto));
  const cleanAdminPhone = whatsappNumber.replace(/\D/g, '');

  const buildPhotoWhatsAppUrl = (itemName?: string) => {
    const text = encodeURIComponent(
      `Olá! Gostaria de enviar a foto personalizada para o meu pedido *${draftOrderNumber}*${
        itemName ? ` (Produto: ${itemName})` : ''
      }${userProfile ? ` — Cliente: ${userProfile.displayName}` : ''}.`
    );
    return `https://wa.me/${cleanAdminPhone}?text=${text}`;
  };

  const buildWhatsAppUrl = () => {
    const itemsList = items
      .map((item) => {
        const lines = [
          `• ${item.name} (${item.quantity}x) - R$ ${(item.price * item.quantity).toFixed(2)}`,
        ];
        if (item.itemNotes?.trim()) {
          lines.push(`   Obs. do item: ${item.itemNotes.trim()}`);
        }
        if (item.wantsPhoto) {
          lines.push(`   📸 Foto personalizada: cliente enviará por este WhatsApp`);
        }
        return lines.join('\n');
      })
      .join('\n');

    const activePhone = customerPhone.trim() || userProfile?.phone || '';
    const locationLine =
      effectiveFulfillmentType === 'delivery'
        ? `Endereço de Entrega / Local: ${deliveryAddress.trim()}`
        : `Retirada no Local: ${storeLocation}${deliveryAddress.trim() ? ` (Local da festa: ${deliveryAddress.trim()})` : ''}`;

    const extraInfo = [
      `*PEDIDO Nº:* ${draftOrderNumber}`,
      userProfile ? `Cliente: ${userProfile.displayName} (${userProfile.email})` : '',
      activePhone ? `Contato para Aviso: ${activePhone}` : '',
      eventDate ? `Data Desejada: ${eventDate}` : '',
      `Pagamento: ${PAYMENT_METHOD_LABELS[paymentMethod]}`,
      `Modalidade: ${FULFILLMENT_TYPE_LABELS[effectiveFulfillmentType]}`,
      locationLine,
      notifyOnAccept ? 'Aviso de Confirmação: Sim (Site e Contato)' : '',
      anyItemWantsPhoto
        ? `Fotos para o produto: Vinculadas ao pedido ${draftOrderNumber} (enviarei nesta conversa)`
        : '',
      notes ? `Observações Gerais: ${notes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const message = encodeURIComponent(
      `*SOLICITAÇÃO DE PEDIDO - BOA FESTA*\n` +
        `*Nº DO PEDIDO: ${draftOrderNumber}*\n\n` +
        `Olá! Solicitei a reserva pelo site para os seguintes produtos:\n\n` +
        `${itemsList}\n\n` +
        (extraInfo ? `${extraInfo}\n\n` : '') +
        `*TOTAL ESTIMADO:* R$ ${total.toFixed(2)}\n\n` +
        `--------------------------------\n` +
        `Aguardando a verificação e confirmação pelo painel!`
    );

    return `https://wa.me/${cleanAdminPhone}?text=${message}`;
  };

  const handleSaveForLater = async () => {
    if (items.length === 0) return;
    setValidationError(null);
    if (!userProfile) {
      onOpenAuth('Entre na sua conta para salvar seus produtos escolhidos.');
      return;
    }
    setIsSaving(true);
    try {
      await onSaveOrder({
        orderNumber: draftOrderNumber,
        eventDate,
        customerPhone: customerPhone.trim(),
        notifyOnAccept,
        paymentMethod,
        fulfillmentType: effectiveFulfillmentType,
        deliveryAddress: deliveryAddress.trim(),
        notes,
        status: 'saved',
      });
      setSavedNotice(`Pedido ${draftOrderNumber} salvo em "Meus Pedidos"!`);
      setTimeout(() => setSavedNotice(null), 3500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleBlockedReserveClick = () => {
    if (!eventDate) {
      setValidationError('Informe a data em que deseja o produto.');
      return;
    }
    if (needsDeliveryAddress) {
      setValidationError('Informe o endereço completo para a entrega dos produtos.');
      return;
    }
    if (hasAnyConflict) {
      setValidationError(
        'Um ou mais produtos ultrapassam a quantidade disponível para esta data.'
      );
      return;
    }
    if (!userProfile) {
      onOpenAuth('Entre na sua conta para enviar o pedido e acompanhar a confirmação pelo site.');
    }
  };

  const handleWhatsAppClick = () => {
    if (
      items.length === 0 ||
      !userProfile ||
      !eventDate ||
      hasAnyConflict ||
      needsDeliveryAddress
    ) {
      return;
    }
    setValidationError(null);
    const currentOrderNumber = draftOrderNumber;
    void onSaveOrder({
      orderNumber: currentOrderNumber,
      eventDate,
      customerPhone: customerPhone.trim(),
      notifyOnAccept,
      paymentMethod,
      fulfillmentType: effectiveFulfillmentType,
      deliveryAddress: deliveryAddress.trim(),
      notes,
      status: 'sent_whatsapp',
    });
    setDraftOrderNumber(generateOrderNumber());
  };

  const canSendReservation = Boolean(
    userProfile &&
      eventDate &&
      !hasAnyConflict &&
      !needsDeliveryAddress &&
      items.length > 0
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60]"
          />
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed top-0 right-0 h-full w-full max-w-md bg-white shadow-2xl z-[70] flex flex-col"
          >
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold flex items-center gap-3 font-display uppercase tracking-tight">
                  <ShoppingBag size={24} className="text-pink-500" />
                  Sua Reserva
                </h2>
                {items.length > 0 && (
                  <p className="inline-flex items-center gap-1 text-[11px] font-bold text-pink-600 mt-1 tabular-nums">
                    <Hash size={11} />
                    Pedido Nº: {draftOrderNumber}
                  </p>
                )}
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                aria-label="Fechar carrinho"
              >
                <X size={24} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-4 text-center px-4">
                  <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center">
                    <ShoppingBag size={40} />
                  </div>
                  <p className="text-lg font-medium">
                    Você ainda não escolheu temas para sua celebração
                  </p>
                  <button
                    onClick={onClose}
                    className="text-black font-semibold underline underline-offset-4 hover:text-pink-500 transition-colors"
                  >
                    Ver Catálogo de Temas
                  </button>
                </div>
              ) : (
                <>
                  {items.map((item) => {
                    const info = itemAvailability[item.id] || {
                      totalStock: 1,
                      reserved: 0,
                      available: 1,
                      hasConflict: false,
                      pickupOnly: false,
                      allowSameDayMultiple: true,
                    };
                    return (
                      <div
                        key={item.id}
                        className="space-y-3 border-b border-gray-100 pb-5 last:border-0 last:pb-0"
                      >
                        <div className="flex min-h-[96px] gap-4 group">
                          <div className="w-20 h-20 sm:w-24 sm:h-24 bg-gray-50 rounded-2xl overflow-hidden flex-shrink-0 border border-gray-100">
                            <img
                              src={getImageUrl(item.image)}
                              alt={item.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          </div>
                          <div className="flex-1 flex flex-col justify-between py-1">
                            <div>
                              <div className="flex justify-between items-start">
                                <h4 className="font-semibold text-gray-900 leading-tight pr-4">
                                  {item.name}
                                </h4>
                                <button
                                  onClick={() => onRemove(item.id)}
                                  className="p-1 text-gray-300 hover:text-red-500 transition-colors"
                                  aria-label="Remover item"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                              <p
                                className={`text-[11px] font-semibold mt-1 tabular-nums ${
                                  info.hasConflict
                                    ? 'text-red-600'
                                    : info.available <= 1
                                      ? 'text-amber-600'
                                      : 'text-emerald-600'
                                }`}
                              >
                                {eventDate
                                  ? info.available === 0
                                    ? 'Indisponível nesta data'
                                    : `${info.available} unidade(s) livre(s) em ${eventDate}`
                                  : `${info.totalStock} unidade(s) em estoque`}
                              </p>
                              {info.pickupOnly && (
                                <p className="text-[10px] font-bold text-pink-600 mt-0.5">
                                  Somente retirada no local
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between mt-2">
                              <div className="flex items-center bg-gray-50 rounded-lg p-1">
                                <button
                                  onClick={() =>
                                    onUpdateQuantity(item.id, Math.max(1, item.quantity - 1))
                                  }
                                  className="w-6 h-6 flex items-center justify-center text-gray-500 hover:text-black transition-colors"
                                >
                                  <Minus size={12} />
                                </button>
                                <span className="text-xs font-bold w-6 text-center tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  disabled={item.quantity >= info.available}
                                  onClick={() =>
                                    onUpdateQuantity(
                                      item.id,
                                      Math.min(Math.max(1, info.available), item.quantity + 1)
                                    )
                                  }
                                  className="w-6 h-6 flex items-center justify-center text-gray-500 hover:text-black transition-colors disabled:opacity-35"
                                >
                                  <Plus size={12} />
                                </button>
                              </div>
                              <div className="text-right">
                                {typeof info.originalPrice === 'number' &&
                                  info.originalPrice > item.price && (
                                    <span className="block text-[10px] text-gray-400 line-through tabular-nums">
                                      R${' '}
                                      {(info.originalPrice * item.quantity).toLocaleString('pt-BR', {
                                        minimumFractionDigits: 2,
                                      })}
                                    </span>
                                  )}
                                <span className="font-bold text-gray-900 text-sm tabular-nums">
                                  R${' '}
                                  {(item.price * item.quantity).toLocaleString('pt-BR', {
                                    minimumFractionDigits: 2,
                                  })}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Observação individual do produto + opção de foto */}
                        <div className="bg-gray-50/90 border border-gray-100 rounded-2xl p-3 space-y-2">
                          <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                            <MessageSquare size={11} className="text-pink-500" />
                            Como deseja este produto? (opcional)
                          </label>
                          <input
                            type="text"
                            maxLength={300}
                            value={item.itemNotes || ''}
                            onChange={(e) =>
                              onUpdateItemDetails(item.id, { itemNotes: e.target.value })
                            }
                            placeholder="Ex: Nome, idade, cores ou detalhes que deseja..."
                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:border-pink-400"
                          />
                          <label className="flex items-start gap-2 text-[11px] text-gray-700 cursor-pointer pt-0.5">
                            <input
                              type="checkbox"
                              checked={Boolean(item.wantsPhoto)}
                              onChange={(e) =>
                                onUpdateItemDetails(item.id, { wantsPhoto: e.target.checked })
                              }
                              className="mt-0.5 accent-pink-500 rounded"
                            />
                            <span className="leading-snug flex items-center gap-1.5 font-medium">
                              <Camera size={12} className="text-pink-500 shrink-0" />
                              Quero colocar foto personalizada neste produto
                            </span>
                          </label>
                          {item.wantsPhoto && (
                            <div className="bg-pink-50 border border-pink-100 rounded-xl p-2.5 text-[11px] text-pink-900 space-y-1.5">
                              <p className="leading-snug">
                                Envie a foto para o WhatsApp do Administrador (Fale Conosco) vinculada ao pedido{' '}
                                <strong className="tabular-nums">{draftOrderNumber}</strong>.
                              </p>
                              <a
                                href={buildPhotoWhatsAppUrl(item.name)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold transition-colors"
                              >
                                <Camera size={11} />
                                Enviar Foto no WhatsApp do Admin
                                <ExternalLink size={10} />
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <div className="pt-4 border-t border-gray-100 space-y-4">
                    {/* Somente Data Desejada */}
                    <div>
                      <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        <Calendar size={11} className="text-pink-500" />
                        Data que Deseja o Produto *
                      </label>
                      <input
                        type="date"
                        min={todayIso}
                        value={eventDate}
                        onChange={(e) => {
                          setEventDate(e.target.value);
                          setValidationError(null);
                        }}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs outline-none focus:border-pink-400"
                      />
                    </div>

                    {hasAnyConflict && (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-start gap-2">
                        <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                        <span>
                          Quantidade indisponível para esta data. Ajuste a quantidade ou escolha outra data.
                        </span>
                      </div>
                    )}

                    {/* Retirada ou Entrega + Local */}
                    <div className="space-y-2.5">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500">
                        Retirada ou Entrega *
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setFulfillmentType('pickup');
                            setValidationError(null);
                          }}
                          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                            effectiveFulfillmentType === 'pickup'
                              ? 'bg-gray-900 text-white border-gray-900'
                              : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                          }`}
                        >
                          <Store size={14} />
                          Retirar no Local
                        </button>
                        <button
                          type="button"
                          disabled={hasPickupOnlyItem}
                          onClick={() => {
                            setFulfillmentType('delivery');
                            setValidationError(null);
                          }}
                          className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                            hasPickupOnlyItem
                              ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                              : effectiveFulfillmentType === 'delivery'
                                ? 'bg-gray-900 text-white border-gray-900'
                                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                          }`}
                        >
                          <Truck size={14} />
                          Receber Entrega
                        </button>
                      </div>

                      {hasPickupOnlyItem && (
                        <p className="text-[11px] font-semibold text-pink-700 bg-pink-50 border border-pink-100 rounded-xl px-3 py-2">
                          {pickupOnlyItems.map((p) => p.name).join(', ')} está disponível{' '}
                          <strong>somente para retirada no local</strong>.
                        </p>
                      )}

                      {effectiveFulfillmentType === 'pickup' ? (
                        <div className="space-y-2">
                          <div className="flex items-start gap-2 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-[11px] text-gray-600">
                            <MapPin size={14} className="text-pink-500 shrink-0 mt-0.5" />
                            <span>
                              Ponto de retirada: <strong className="text-gray-900">{storeLocation}</strong>
                            </span>
                          </div>
                          <input
                            type="text"
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                            placeholder="Local/Bairro onde será a festa (opcional)"
                            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-pink-400"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                            <MapPin size={11} className="text-pink-500" />
                            Endereço da Entrega / Local da Festa *
                          </label>
                          <input
                            type="text"
                            value={deliveryAddress}
                            onChange={(e) => {
                              setDeliveryAddress(e.target.value);
                              setValidationError(null);
                            }}
                            placeholder="Rua, número, bairro e ponto de referência"
                            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-pink-400"
                          />
                        </div>
                      )}
                    </div>

                    {/* Forma de Pagamento */}
                    <div>
                      <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1.5">
                        <CreditCard size={11} className="text-pink-500" />
                        Forma de Pagamento
                      </label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-gray-800 outline-none focus:border-pink-400"
                      >
                        {Object.entries(PAYMENT_METHOD_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Contato opcional para o site avisar */}
                    <div className="space-y-2 bg-gray-50 border border-gray-200/80 rounded-2xl p-3.5">
                      <label className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-gray-500">
                        <Phone size={11} className="text-pink-500" />
                        Seu WhatsApp / Telefone para aviso (opcional)
                      </label>
                      <input
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="(63) 99999-9999"
                        className="w-full bg-white border border-gray-200 rounded-xl px-3.5 py-2 text-xs outline-none focus:border-pink-400"
                      />
                      <label className="flex items-start gap-2 text-[11px] text-gray-600 cursor-pointer pt-0.5">
                        <input
                          type="checkbox"
                          checked={notifyOnAccept}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setNotifyOnAccept(checked);
                            if (checked && getDeviceNotificationPermission() === 'default') {
                              void requestDeviceNotificationPermission().then((res) => {
                                if (res === 'granted') {
                                  void syncPushSubscription(userProfile);
                                }
                              });
                            } else if (checked && getDeviceNotificationPermission() === 'granted') {
                              void syncPushSubscription(userProfile);
                            }
                          }}
                          className="mt-0.5 accent-pink-500 rounded"
                        />
                        <span className="leading-snug flex items-center gap-1">
                          <Bell size={11} className="text-pink-500 shrink-0" />
                          Avise-me nas notificações do celular e WhatsApp quando for aceito
                        </span>
                      </label>
                    </div>

                    {/* Observações Gerais */}
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">
                        Observações Gerais do Pedido (opcional)
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Ex: Horário aproximado ou troco para dinheiro"
                        className="w-full bg-gray-50 border border-gray-100 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-pink-300"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            {items.length > 0 && (
              <div className="p-6 border-t border-gray-100 bg-gray-50/50 space-y-3">
                <div className="flex justify-between items-center mb-1 px-2">
                  <div>
                    <span className="text-gray-400 font-bold uppercase text-[10px] tracking-widest leading-none block">
                      Total Pedido
                    </span>
                    <span className="text-[10px] font-bold text-pink-600 tabular-nums">
                      Nº {draftOrderNumber}
                    </span>
                  </div>
                  <span className="text-2xl font-black text-gray-900 tracking-tight tabular-nums">
                    R$ {total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>

                {validationError && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-start gap-2">
                    <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-600" />
                    <span>{validationError}</span>
                  </div>
                )}

                {savedNotice && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center justify-center gap-2">
                    <Check size={14} />
                    {savedNotice}
                  </div>
                )}

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleSaveForLater()}
                  className="w-full bg-white border border-gray-200 text-gray-900 py-3.5 rounded-2xl font-bold uppercase tracking-widest text-[11px] hover:bg-gray-100 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-60"
                >
                  <Bookmark size={15} className="text-pink-500" />
                  {userProfile ? 'Salvar Compra na Minha Conta' : 'Entrar para Salvar Compra'}
                </button>

                {canSendReservation ? (
                  <a
                    href={buildWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleWhatsAppClick}
                    className="w-full bg-black text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-gray-800 transition-all shadow-xl shadow-gray-200 flex items-center justify-center gap-3 group active:scale-95"
                  >
                    Enviar Pedido &amp; Abrir WhatsApp
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={handleBlockedReserveClick}
                    className="w-full bg-black text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-gray-800 transition-all shadow-xl shadow-gray-200 flex items-center justify-center gap-3 active:scale-95"
                  >
                    {!userProfile
                      ? 'Entrar para Reservar & WhatsApp'
                      : hasAnyConflict
                        ? 'Estoque Indisponível na Data'
                        : needsDeliveryAddress
                          ? 'Informe o Endereço de Entrega'
                          : 'Informe a Data Desejada'}
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

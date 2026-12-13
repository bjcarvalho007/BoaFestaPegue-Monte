/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ShoppingBag,
  RotateCcw,
  Calendar,
  Clock,
  Trash2,
  Sparkles,
  CreditCard,
  MapPin,
  Phone,
  CheckCircle2,
  AlertTriangle,
  Ban,
  MessageSquare,
  Camera,
  Hash,
  ExternalLink,
} from 'lucide-react';
import { SavedOrder, OrderStatus } from '../types';
import { getImageUrl } from '../utils/image';
import { sanitizePhoneDigits } from '../utils/security';
import {
  PAYMENT_METHOD_LABELS,
  FULFILLMENT_TYPE_LABELS,
  formatEventTimeRange,
  getDisplayOrderNumber,
} from '../services/firebaseService';

interface ClientOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: SavedOrder[];
  storeLocation?: string;
  whatsappNumber?: string;
  onReorder: (order: SavedOrder) => void;
  onDeleteOrder: (orderId: string) => void;
  onRequestCancellation: (order: SavedOrder, reason: string) => Promise<void>;
}

const STATUS_BADGES: Record<OrderStatus, { label: string; className: string }> = {
  saved: { label: 'Salvo para Depois', className: 'bg-gray-100 text-gray-700' },
  sent_whatsapp: { label: 'Aguardando Aprovação', className: 'bg-amber-50 text-amber-700' },
  confirmed: { label: 'Pedido Aceito!', className: 'bg-emerald-50 text-emerald-700' },
  completed: { label: 'Concluído', className: 'bg-blue-50 text-blue-700' },
  rejected: { label: 'Indisponível / Recusado', className: 'bg-red-50 text-red-600' },
  cancel_requested: { label: 'Cancelamento Solicitado', className: 'bg-orange-50 text-orange-700' },
  cancelled: { label: 'Pedido Cancelado', className: 'bg-rose-50 text-rose-700' },
};

export default function ClientOrdersModal({
  isOpen,
  onClose,
  orders,
  storeLocation = 'Araguaína - TO',
  whatsappNumber,
  onReorder,
  onDeleteOrder,
  onRequestCancellation,
}: ClientOrdersModalProps) {
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);

  const handleConfirmCancelRequest = async (order: SavedOrder) => {
    const trimmed = cancelReason.trim();
    if (trimmed.length < 3) {
      setCancelError('Informe o motivo do cancelamento (mínimo 3 caracteres).');
      return;
    }
    setCancelError(null);
    setIsSubmittingCancel(true);
    try {
      await onRequestCancellation(order, trimmed);
      setCancellingOrderId(null);
      setCancelReason('');
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : 'Não foi possível solicitar o cancelamento.'
      );
    } finally {
      setIsSubmittingCancel(false);
    }
  };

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
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[94%] sm:w-full max-w-2xl max-h-[88vh] bg-white rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl z-[101] flex flex-col overflow-hidden"
          >
            <div className="p-6 sm:p-8 border-b border-gray-100 flex items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.25em] text-pink-500">
                  <Sparkles size={12} />
                  Sua Conta
                </span>
                <h3 className="text-xl sm:text-2xl font-display font-bold uppercase tracking-tight text-gray-900">
                  Meus Pedidos &amp; Reservas
                </h3>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                aria-label="Fechar"
              >
                <X size={22} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
              {orders.length === 0 ? (
                <div className="py-16 text-center text-gray-400 flex flex-col items-center gap-4">
                  <div className="w-16 h-16 rounded-full bg-gray-50 flex items-center justify-center">
                    <ShoppingBag size={30} />
                  </div>
                  <p className="text-sm font-medium max-w-xs">
                    Você ainda não tem pedidos registrados. Adicione kits ao carrinho e clique em
                    <span className="font-bold text-gray-700"> Salvar Compra</span> ou finalize pelo WhatsApp!
                  </p>
                </div>
              ) : (
                orders.map((order) => {
                  const badge = STATUS_BADGES[order.status] || STATUS_BADGES.saved;
                  const paymentLabel = order.paymentMethod
                    ? PAYMENT_METHOD_LABELS[order.paymentMethod]
                    : null;
                  const fulfillmentLabel = order.fulfillmentType
                    ? FULFILLMENT_TYPE_LABELS[order.fulfillmentType]
                    : null;
                  const canRequestCancellation =
                    order.status === 'sent_whatsapp' || order.status === 'confirmed';
                  const isCancelFormOpen = cancellingOrderId === order.id;
                  const displayOrderNumber = getDisplayOrderNumber(order);
                  const photoItems = order.items.filter((i) => i.wantsPhoto);
                  const adminPhoneDigits = sanitizePhoneDigits(whatsappNumber);
                  const photoWhatsAppUrl =
                    adminPhoneDigits && photoItems.length > 0
                      ? `https://wa.me/${adminPhoneDigits}?text=${encodeURIComponent(
                          `Olá! Segue a foto personalizada para o meu pedido *${displayOrderNumber}* (${order.customerName}):\n${photoItems
                            .map((i) => `• ${i.quantity}x ${i.name}`)
                            .join('\n')}${order.eventDate ? `\nData desejada: ${order.eventDate}` : ''}`
                        )}`
                      : '';

                  return (
                    <div
                      key={order.id}
                      className={`p-5 rounded-3xl border space-y-4 ${
                        order.status === 'confirmed'
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : order.status === 'cancel_requested'
                            ? 'bg-orange-50/40 border-orange-200'
                            : order.status === 'cancelled'
                              ? 'bg-rose-50/40 border-rose-200'
                              : 'bg-gray-50 border-gray-100'
                      }`}
                    >
                      <div className="flex flex-wrap justify-between items-start gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-gray-900 text-white tabular-nums">
                              <Hash size={10} />
                              {displayOrderNumber}
                            </span>
                            <span
                              className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                            <span className="text-[11px] text-gray-400">
                              {new Date(order.createdAt).toLocaleDateString('pt-BR')}
                            </span>
                          </div>
                          {(order.eventDate || order.eventTime || order.eventEndTime) && (
                            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-gray-600">
                              {order.eventDate && (
                                <span className="flex items-center gap-1.5">
                                  <Calendar size={13} className="text-pink-500" />
                                  Data: <strong>{order.eventDate}</strong>
                                </span>
                              )}
                              {(order.eventTime || order.eventEndTime) && (
                                <span className="flex items-center gap-1.5">
                                  <Clock size={13} className="text-pink-500" />
                                  Horário:{' '}
                                  <strong>
                                    {formatEventTimeRange(order.eventTime, order.eventEndTime)}
                                  </strong>
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {order.status === 'saved' && (
                          <button
                            onClick={() => onDeleteOrder(order.id)}
                            className="p-2 text-gray-400 hover:text-red-500 rounded-xl hover:bg-white transition-colors"
                            title="Remover rascunho salvo"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>

                      {order.status === 'confirmed' && (
                        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-start gap-2">
                          <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                          <span>
                            Seu pedido foi <strong>ACEITO</strong>!{' '}
                            {order.fulfillmentType === 'delivery'
                              ? `Entrega combinada para: ${order.deliveryAddress || 'seu endereço'}.`
                              : `Retirada no local (${storeLocation}) na data ${order.eventDate || 'combinada'}${
                                  order.eventTime || order.eventEndTime
                                    ? ` (${formatEventTimeRange(order.eventTime, order.eventEndTime)})`
                                    : ''
                                }.`}
                          </span>
                        </div>
                      )}

                      {order.status === 'rejected' && (
                        <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-start gap-2">
                          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                          <span>
                            Infelizmente este horário ou kit ficou indisponível. Escolha outra data ou fale conosco no WhatsApp.
                          </span>
                        </div>
                      )}

                      {order.status === 'cancel_requested' && (
                        <div className="p-3.5 rounded-2xl bg-orange-50 border border-orange-200 text-orange-900 text-xs space-y-1">
                          <div className="font-bold flex items-center gap-1.5">
                            <Clock size={14} className="text-orange-600 shrink-0" />
                            <span>Aguardando aprovação do cancelamento pelo administrador</span>
                          </div>
                          {order.cancellationReason && (
                            <p className="text-orange-800">
                              Motivo informado: <strong>{order.cancellationReason}</strong>
                            </p>
                          )}
                        </div>
                      )}

                      {order.status === 'cancelled' && (
                        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-1">
                          <div className="font-bold flex items-center gap-1.5">
                            <Ban size={14} className="text-rose-600 shrink-0" />
                            <span>Pedido Cancelado — cancelamento aprovado pelo administrador.</span>
                          </div>
                          {order.cancellationReason && (
                            <p className="text-rose-800">
                              Motivo: <strong>{order.cancellationReason}</strong>
                            </p>
                          )}
                        </div>
                      )}

                      {order.adminNotice && (
                        <div className="p-3.5 rounded-2xl bg-pink-50 border border-pink-200 text-pink-950 text-xs space-y-1">
                          <div className="font-bold flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-pink-700">
                              <MessageSquare size={14} className="shrink-0" />
                              Aviso do Administrador
                            </span>
                            {order.adminNoticeAt && (
                              <span className="text-[10px] font-medium text-pink-600">
                                {new Date(order.adminNoticeAt).toLocaleString('pt-BR')}
                              </span>
                            )}
                          </div>
                          <p className="leading-relaxed font-medium">{order.adminNotice}</p>
                        </div>
                      )}

                      <div className="space-y-2.5">
                        {order.items.map((item) => (
                          <div
                            key={item.id}
                            className="bg-white p-2.5 rounded-2xl border border-gray-100 space-y-2"
                          >
                            <div className="flex items-center gap-3">
                              <img
                                src={getImageUrl(item.image)}
                                alt={item.name}
                                className="w-12 h-12 rounded-xl object-cover shrink-0 bg-gray-50"
                              />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-bold text-gray-900 truncate">{item.name}</p>
                                <p className="text-[11px] text-gray-500">
                                  {item.quantity}x R${' '}
                                  {item.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                </p>
                              </div>
                              <span className="text-xs font-black text-gray-900">
                                R${' '}
                                {(item.price * item.quantity).toLocaleString('pt-BR', {
                                  minimumFractionDigits: 2,
                                })}
                              </span>
                            </div>
                            {(item.itemNotes || item.wantsPhoto) && (
                              <div className="pt-1.5 border-t border-gray-100 flex flex-wrap items-center gap-2 text-[11px]">
                                {item.itemNotes && (
                                  <span className="text-gray-600 bg-gray-50 px-2.5 py-1 rounded-lg">
                                    <strong>Como deseja:</strong> {item.itemNotes}
                                  </span>
                                )}
                                {item.wantsPhoto && (
                                  <span className="inline-flex items-center gap-1 bg-pink-50 text-pink-700 border border-pink-200 px-2.5 py-1 rounded-lg font-bold">
                                    <Camera size={11} />
                                    Foto personalizada (WhatsApp)
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {photoItems.length > 0 && (
                        <div className="p-3.5 rounded-2xl bg-pink-50/80 border border-pink-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="text-[11px] text-pink-950 space-y-0.5">
                            <p className="font-bold flex items-center gap-1.5 text-pink-700">
                              <Camera size={13} />
                              Envio de foto personalizada · Pedido {displayOrderNumber}
                            </p>
                            <p className="leading-relaxed">
                              Caso ainda não tenha enviado, encaminhe a foto pelo WhatsApp do Fale Conosco informando o número{' '}
                              <strong>{displayOrderNumber}</strong>.
                            </p>
                          </div>
                          {photoWhatsAppUrl && (
                            <a
                              href={photoWhatsAppUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 inline-flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-[11px] font-bold transition-colors"
                            >
                              Enviar Foto no WhatsApp
                              <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      )}

                      {(paymentLabel || fulfillmentLabel || order.deliveryAddress || order.customerPhone) && (
                        <div className="grid sm:grid-cols-2 gap-2 text-[11px] text-gray-600 bg-white p-3 rounded-2xl border border-gray-100">
                          {paymentLabel && (
                            <span className="flex items-center gap-1.5">
                              <CreditCard size={12} className="text-pink-500 shrink-0" />
                              Pagamento: <strong className="text-gray-900">{paymentLabel}</strong>
                            </span>
                          )}
                          {fulfillmentLabel && (
                            <span className="flex items-center gap-1.5">
                              <MapPin size={12} className="text-pink-500 shrink-0" />
                              Modalidade: <strong className="text-gray-900">{fulfillmentLabel}</strong>
                            </span>
                          )}
                          {order.deliveryAddress && (
                            <span className="flex items-center gap-1.5 sm:col-span-2">
                              <MapPin size={12} className="text-pink-500 shrink-0" />
                              Local: <strong className="text-gray-900">{order.deliveryAddress}</strong>
                            </span>
                          )}
                          {order.customerPhone && (
                            <span className="flex items-center gap-1.5 sm:col-span-2">
                              <Phone size={12} className="text-pink-500 shrink-0" />
                              Contato para aviso: <strong className="text-gray-900">{order.customerPhone}</strong>
                            </span>
                          )}
                        </div>
                      )}

                      {order.notes && (
                        <p className="text-xs text-gray-500 bg-white px-3.5 py-2.5 rounded-xl border border-gray-100">
                          Obs: {order.notes}
                        </p>
                      )}

                      {isCancelFormOpen && (
                        <div className="p-4 rounded-2xl bg-white border border-orange-200 space-y-3">
                          <p className="text-xs font-bold text-gray-900">
                            Solicitar cancelamento deste pedido
                          </p>
                          <p className="text-[11px] text-gray-500 leading-relaxed">
                            Pedidos já enviados não podem ser apagados diretamente. Informe o motivo da desistência para notificar o administrador e aguardar a aprovação.
                          </p>
                          <textarea
                            rows={3}
                            maxLength={500}
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Ex: Mudança de data do evento, imprevisto familiar..."
                            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-orange-400 resize-none"
                          />
                          {cancelError && (
                            <p className="text-[11px] font-semibold text-red-600">{cancelError}</p>
                          )}
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              disabled={isSubmittingCancel}
                              onClick={() => {
                                setCancellingOrderId(null);
                                setCancelReason('');
                                setCancelError(null);
                              }}
                              className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100"
                            >
                              Voltar
                            </button>
                            <button
                              type="button"
                              disabled={isSubmittingCancel}
                              onClick={() => void handleConfirmCancelRequest(order)}
                              className="px-4 py-2 rounded-xl text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white disabled:opacity-60"
                            >
                              {isSubmittingCancel ? 'Enviando...' : 'Enviar Solicitação'}
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-200/70">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400 block">
                            Total
                          </span>
                          <span className="text-lg font-black text-gray-900">
                            R$ {order.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {canRequestCancellation && !isCancelFormOpen && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancellingOrderId(order.id);
                                setCancelReason('');
                                setCancelError(null);
                              }}
                              className="flex items-center gap-1.5 bg-white hover:bg-orange-50 text-orange-700 border border-orange-200 px-4 py-3 rounded-2xl text-xs font-bold transition-colors"
                            >
                              <Ban size={13} />
                              Solicitar Cancelamento
                            </button>
                          )}
                          <button
                            onClick={() => {
                              onReorder(order);
                              onClose();
                            }}
                            className="flex items-center gap-2 bg-black hover:bg-pink-500 text-white px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition-colors shadow-md"
                          >
                            <RotateCcw size={14} />
                            Comprar Novamente
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

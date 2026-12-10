/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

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
} from 'lucide-react';
import { SavedOrder, OrderStatus } from '../types';
import { getImageUrl } from '../utils/image';
import {
  PAYMENT_METHOD_LABELS,
  FULFILLMENT_TYPE_LABELS,
  formatEventTimeRange,
} from '../services/firebaseService';

interface ClientOrdersModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: SavedOrder[];
  storeLocation?: string;
  onReorder: (order: SavedOrder) => void;
  onDeleteOrder: (orderId: string) => void;
}

const STATUS_BADGES: Record<OrderStatus, { label: string; className: string }> = {
  saved: { label: 'Salvo para Depois', className: 'bg-gray-100 text-gray-700' },
  sent_whatsapp: { label: 'Aguardando Aprovação', className: 'bg-amber-50 text-amber-700' },
  confirmed: { label: 'Pedido Aceito!', className: 'bg-emerald-50 text-emerald-700' },
  completed: { label: 'Concluído', className: 'bg-blue-50 text-blue-700' },
  rejected: { label: 'Indisponível / Recusado', className: 'bg-red-50 text-red-600' },
};

export default function ClientOrdersModal({
  isOpen,
  onClose,
  orders,
  storeLocation = 'Araguaína - TO',
  onReorder,
  onDeleteOrder,
}: ClientOrdersModalProps) {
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
            <div className="p-6 sm:p-8 border-b border-gray-100 flex items-center justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.25em] text-pink-500">
                  <Sparkles size={12} />
                  Sua Conta
                </span>
                <h3 className="text-xl sm:text-2xl font-display font-bold uppercase tracking-tight text-gray-900">
                  Minhas Compras Salvas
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
                    Você ainda não tem compras salvas. Adicione kits ao carrinho e clique em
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
                  return (
                    <div
                      key={order.id}
                      className={`p-5 rounded-3xl border space-y-4 ${
                        order.status === 'confirmed'
                          ? 'bg-emerald-50/40 border-emerald-200'
                          : 'bg-gray-50 border-gray-100'
                      }`}
                    >
                      <div className="flex flex-wrap justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2">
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

                        <button
                          onClick={() => onDeleteOrder(order.id)}
                          className="p-2 text-gray-300 hover:text-red-500 rounded-xl hover:bg-white transition-colors"
                          title="Remover do histórico"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      {order.status === 'confirmed' && (
                        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-start gap-2">
                          <CheckCircle2 size={15} className="text-emerald-600 shrink-0 mt-0.5" />
                          <span>
                            Seu pedido foi <strong>ACEITO</strong>!{' '}
                            {order.fulfillmentType === 'delivery'
                              ? `Entrega combinada para: ${order.deliveryAddress || 'seu endereço'}.`
                              : `Retirada no local (${storeLocation}) na data e horário marcados.`}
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

                      <div className="space-y-2.5">
                        {order.items.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center gap-3 bg-white p-2.5 rounded-2xl border border-gray-100"
                          >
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
                        ))}
                      </div>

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

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-200/70">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400 block">
                            Total
                          </span>
                          <span className="text-lg font-black text-gray-900">
                            R$ {order.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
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

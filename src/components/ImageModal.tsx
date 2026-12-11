/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { X, ShoppingCart, Plus, Minus, Sparkles, Tag } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Product } from '../types';
import { getGoogleDriveFallbackUrl, getImageUrl } from '../utils/image';
import { normalizeProductStock } from '../services/firebaseService';

interface ImageModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageSrc: string;
  imageAlt: string;
  product?: Product | null;
  onAddToCart?: (product: Product, quantity: number) => void;
}

export default function ImageModal({
  isOpen,
  onClose,
  imageSrc,
  imageAlt,
  product,
  onAddToCart,
}: ImageModalProps) {
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    if (isOpen) {
      setQuantity(1);
    }
  }, [isOpen, product?.id]);

  const activeSrc = product ? getImageUrl(product.image) : imageSrc;
  const activeAlt = product ? product.name : imageAlt;
  const maxStock = product ? normalizeProductStock(product.stock) : 0;
  const effectiveQty = maxStock === 0 ? 0 : Math.min(quantity, maxStock);
  const hasPromo = Boolean(
    product &&
      typeof product.originalPrice === 'number' &&
      product.originalPrice > product.price &&
      product.price >= 0
  );
  const discountPercent =
    hasPromo && product?.originalPrice && product.originalPrice > 0
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-md p-3 sm:p-6 md:p-10"
        >
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${
              product ? 'max-w-4xl' : 'max-w-3xl'
            } max-h-[92vh] overflow-y-auto rounded-[2rem] md:rounded-[3rem] bg-white shadow-2xl border border-white/60`}
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20 w-10 h-10 sm:w-12 sm:h-12 bg-pink-500 hover:bg-pink-600 text-white rounded-full flex items-center justify-center transition-all hover:scale-110 active:scale-95 shadow-lg shadow-pink-200"
              aria-label="Fechar"
            >
              <X size={20} strokeWidth={3} />
            </button>

            {product ? (
              <div className="grid md:grid-cols-2">
                <div className="relative bg-gray-50 flex items-center justify-center min-h-[260px] sm:min-h-[360px] md:min-h-[440px]">
                  {hasPromo && (
                    <div className="absolute top-4 left-4 z-10 inline-flex items-center gap-1.5 bg-pink-600 text-white px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest shadow-lg">
                      <Tag size={12} />
                      Promoção {discountPercent >= 1 ? `-${discountPercent}%` : ''}
                    </div>
                  )}
                  <img
                    key={activeSrc}
                    src={activeSrc}
                    alt={activeAlt}
                    referrerPolicy="no-referrer"
                    className="w-full h-full max-h-[55vh] md:max-h-[75vh] object-contain block select-none"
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

                <div className="p-6 sm:p-8 md:p-10 flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 pr-10">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-pink-50 text-pink-600 text-[10px] font-black uppercase tracking-widest">
                        <Sparkles size={11} />
                        {product.category}
                      </span>
                      <span
                        className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider border ${
                          product.pickupOnly
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-pink-50 text-pink-700 border-pink-200'
                        }`}
                      >
                        {product.pickupOnly ? 'Somente retirada' : 'Retirada ou entrega'}
                      </span>
                    </div>

                    <h3 className="text-gray-900 font-display font-extrabold text-xl sm:text-2xl tracking-tight">
                      {product.name}
                    </h3>

                    <div className="flex flex-wrap items-baseline gap-2.5 tabular-nums">
                      {hasPromo && (
                        <span className="text-sm sm:text-base text-gray-400 line-through font-semibold">
                          R${' '}
                          {product.originalPrice!.toLocaleString('pt-BR', {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      )}
                      <span
                        className={`text-2xl sm:text-3xl font-black ${
                          hasPromo ? 'text-pink-600' : 'text-gray-900'
                        }`}
                      >
                        R${' '}
                        {product.price.toLocaleString('pt-BR', {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>

                    <p className="text-sm text-gray-600 leading-relaxed">
                      {product.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          maxStock === 0
                            ? 'text-red-500'
                            : maxStock === 1
                              ? 'text-pink-600'
                              : 'text-emerald-600'
                        }`}
                      >
                        {maxStock === 0
                          ? 'Indisponível no momento'
                          : maxStock === 1
                            ? '1 unidade disponível'
                            : `${maxStock} unidades disponíveis`}
                      </span>
                      <span className="text-gray-300">·</span>
                      <span className="text-xs font-medium text-gray-500">
                        {product.allowSameDayMultiple === false
                          ? '1 reserva por dia'
                          : 'Vários horários no dia'}
                      </span>
                    </div>
                  </div>

                  {onAddToCart && (
                    <div className="space-y-3 pt-4 border-t border-gray-100">
                      <div className="flex items-center justify-between bg-gray-50 rounded-xl p-2">
                        <span className="text-xs font-bold text-gray-500 uppercase ml-2">
                          Quantidade
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setQuantity((prev) => Math.max(1, Math.min(maxStock, prev - 1)))
                            }
                            disabled={maxStock === 0 || effectiveQty <= 1}
                            className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100 disabled:opacity-40"
                            aria-label="Diminuir quantidade"
                          >
                            <Minus size={12} />
                          </button>
                          <span className="text-sm font-bold w-6 text-center tabular-nums">
                            {effectiveQty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setQuantity((prev) => Math.min(maxStock, prev + 1))
                            }
                            disabled={maxStock === 0 || effectiveQty >= maxStock}
                            className="w-8 h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-700 hover:bg-gray-100 disabled:opacity-40"
                            aria-label="Aumentar quantidade"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={maxStock === 0}
                        onClick={() => {
                          if (maxStock <= 0) return;
                          onAddToCart(product, effectiveQty);
                          onClose();
                        }}
                        className={`w-full py-3.5 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2.5 transition-colors shadow-lg ${
                          maxStock === 0
                            ? 'bg-gray-200 text-gray-500 cursor-not-allowed shadow-none'
                            : 'bg-black hover:bg-pink-500 text-white'
                        }`}
                      >
                        <ShoppingCart size={16} />
                        {maxStock === 0 ? 'Indisponível' : 'Adicionar ao Carrinho'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="relative overflow-hidden bg-gray-50 flex items-center justify-center min-w-[280px] min-h-[300px]">
                  <img
                    key={activeSrc}
                    src={activeSrc}
                    alt={activeAlt}
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-[75vh] object-contain block select-none px-4 md:px-0"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      const attempt = Number(target.dataset.driveAttempt || '0') + 1;
                      const alt = getGoogleDriveFallbackUrl(activeSrc, attempt);
                      if (alt) {
                        target.dataset.driveAttempt = String(attempt);
                        target.src = alt;
                      }
                    }}
                  />
                </div>

                <div className="p-6 md:p-8 bg-white border-t border-gray-50 text-center">
                  <span className="inline-block px-4 py-1.5 rounded-full bg-pink-50 text-pink-500 text-[10px] md:text-xs font-black uppercase tracking-[0.3em] mb-2">
                    Visualização Detalhada
                  </span>
                  <h3 className="text-gray-900 font-bold text-lg md:text-2xl tracking-tight">
                    {activeAlt}
                  </h3>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

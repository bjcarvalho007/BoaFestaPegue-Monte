/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Plus, Minus, ShoppingCart, Pencil, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Product, TextSizeOption } from '../types';
import { getImageUrl, getGoogleDriveFallbackUrl } from '../utils/image';
import { normalizeProductStock } from '../services/firebaseService';

interface ProductCardProps {
  product: Product;
  onAddToCart: (product: Product, quantity: number) => void;
  onImageClick?: (image: string, name: string) => void;
  isAdmin?: boolean;
  onEditClick?: (product: Product) => void;
  onDeleteClick?: (product: Product) => void;
  cardTitleSize?: TextSizeOption;
  cardDescSize?: TextSizeOption;
  key?: string | number;
}

export default function ProductCard({
  product,
  onAddToCart,
  onImageClick,
  isAdmin,
  onEditClick,
  onDeleteClick,
  cardTitleSize = 'md',
  cardDescSize = 'md',
}: ProductCardProps) {
  const maxStock = normalizeProductStock(product.stock);
  const [quantity, setQuantity] = useState(1);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const effectiveQuantity = maxStock === 0 ? 0 : Math.min(quantity, maxStock);
  const hasPromo =
    typeof product.originalPrice === 'number' &&
    product.originalPrice > product.price &&
    product.price >= 0;
  const discountPercent =
    hasPromo && product.originalPrice! > 0
      ? Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
      : 0;

  const adjustQuantity = (amount: number) => {
    if (maxStock <= 0) return;
    setQuantity((prev) => Math.min(maxStock, Math.max(1, prev + amount)));
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="group bg-white rounded-[2rem] md:rounded-[2.5rem] overflow-hidden border border-gray-100 hover:border-pink-200 transition-all duration-500 hover:shadow-2xl hover:shadow-pink-50/50 flex flex-col h-full"
      id={`product-${product.id}`}
    >
      <div
        className="relative aspect-square overflow-hidden bg-gray-50 flex items-center justify-center cursor-pointer group/img"
        onClick={() => onImageClick?.(product.image, product.name)}
      >
        <img
          key={product.image}
          src={getImageUrl(product.image)}
          alt={product.name}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover transition-transform duration-700 ease-out group-hover/img:scale-110 ${
            maxStock === 0 ? 'opacity-60 grayscale-[40%]' : ''
          }`}
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            const driveAttempt = Number(target.dataset.driveAttempt || '0') + 1;
            const driveAlt = getGoogleDriveFallbackUrl(product.image, driveAttempt);
            if (driveAlt) {
              target.dataset.driveAttempt = String(driveAttempt);
              target.src = driveAlt;
              return;
            }
            if (!target.dataset.retried && !product.image.startsWith('http') && !product.image.startsWith('data:')) {
              target.dataset.retried = '1';
              const cleanName = product.image.replace(/^\/+/, '');
              target.src = `${window.location.origin}/${cleanName}`;
            } else if (!target.dataset.fallback) {
              target.dataset.fallback = '1';
              target.src = 'https://images.unsplash.com/photo-1530103862676-fa8c9d34bb34?auto=format&fit=crop&w=800&q=80';
            }
          }}
        />
        <div className="absolute inset-0 bg-black/0 group-hover/img:bg-black/10 transition-colors flex items-center justify-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            whileHover={{ opacity: 1, scale: 1 }}
            className="bg-white/80 backdrop-blur-md p-3 rounded-full text-pink-500 shadow-xl opacity-0 group-hover/img:opacity-100 transition-all"
          >
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest px-2">Ver Foto</span>
            </div>
          </motion.div>
        </div>
        <div className="absolute top-3 left-3 md:top-4 md:left-4 z-10">
          <span className="bg-white/90 backdrop-blur-md text-pink-500 border border-pink-100 px-3 py-1 rounded-full text-[9px] md:text-[10px] font-black uppercase tracking-widest shadow-sm">
            {product.category}
          </span>
        </div>
        {isAdmin && (onEditClick || onDeleteClick) && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-3 right-3 md:top-4 md:right-4 z-20 flex items-center gap-1.5"
          >
            {onEditClick && (
              <button
                type="button"
                onClick={() => onEditClick(product)}
                className="flex items-center gap-1.5 bg-black/85 hover:bg-pink-500 text-white px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider shadow-lg transition-colors"
              >
                <Pencil size={12} />
                Editar
              </button>
            )}
            {onDeleteClick && (
              confirmingDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingDelete(false);
                    onDeleteClick(product);
                  }}
                  onMouseLeave={() => setConfirmingDelete(false)}
                  className="flex items-center gap-1 bg-red-600 hover:bg-red-700 text-white px-2.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider shadow-lg transition-colors"
                >
                  Confirmar?
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  aria-label="Excluir kit"
                  title="Excluir kit"
                  className="p-1.5 bg-black/85 hover:bg-red-600 text-white rounded-full shadow-lg transition-colors"
                >
                  <Trash2 size={12} />
                </button>
              )
            )}
          </div>
        )}
      </div>

      <div className="p-5 md:p-8 flex flex-col flex-1">
        <div className="flex justify-between items-start mb-2 gap-2 md:gap-4">
          <h3
            className={`${
              cardTitleSize === 'sm'
                ? 'text-xs md:text-base'
                : cardTitleSize === 'lg'
                  ? 'text-base md:text-xl'
                  : cardTitleSize === 'xl'
                    ? 'text-lg md:text-2xl'
                    : 'text-sm md:text-lg'
            } font-bold text-gray-900 leading-tight`}
          >
            {product.name}
          </h3>
          <div className="text-right shrink-0">
            {hasPromo && (
              <div className="flex items-center justify-end gap-1.5 mb-0.5">
                <span className="text-[10px] md:text-xs text-gray-400 line-through font-semibold tabular-nums">
                  R$ {product.originalPrice!.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
                {discountPercent >= 1 && (
                  <span className="text-[9px] md:text-[10px] font-black uppercase bg-pink-100 text-pink-700 px-1.5 py-0.5 rounded-md tabular-nums">
                    -{discountPercent}%
                  </span>
                )}
              </div>
            )}
            <span
              className={`text-sm md:text-lg font-black whitespace-nowrap tabular-nums ${
                hasPromo ? 'text-pink-600' : 'text-gray-900'
              }`}
            >
              R$ {product.price.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>
        <p
          className={`${
            cardDescSize === 'sm'
              ? 'text-[10px] md:text-xs'
              : cardDescSize === 'lg'
                ? 'text-xs md:text-base'
                : cardDescSize === 'xl'
                  ? 'text-sm md:text-lg'
                  : 'text-[11px] md:text-sm'
          } text-gray-500 mb-3 line-clamp-2`}
        >
          {product.description}
        </p>
        <p
          className={`text-[11px] md:text-xs font-bold mb-5 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1.5 ${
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
          {maxStock > 0 && (
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-[10px] md:text-xs font-extrabold uppercase tracking-wider border ${
                product.pickupOnly
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-pink-50 text-pink-700 border-pink-200'
              }`}
            >
              {product.pickupOnly ? 'Somente retirada' : 'Retirada ou entrega'}
            </span>
          )}
        </p>

        <div className="mt-auto space-y-3 md:space-y-4">
          <div className="flex items-center justify-between bg-gray-50 rounded-xl p-1.5 md:p-2">
            <span className="text-[8px] md:text-xs font-bold text-gray-400 uppercase ml-2">Quantidade</span>
            <div className="flex items-center gap-2 md:gap-3">
              <button
                onClick={() => adjustQuantity(-1)}
                disabled={maxStock === 0 || effectiveQuantity <= 1}
                className="w-6 h-6 md:w-8 md:h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-colors disabled:opacity-40"
                aria-label="Diminuir quantidade"
              >
                <Minus size={10} />
              </button>
              <span className="text-[10px] md:text-sm font-bold w-4 text-center tabular-nums">
                {effectiveQuantity}
              </span>
              <button
                onClick={() => adjustQuantity(1)}
                disabled={maxStock === 0 || effectiveQuantity >= maxStock}
                className="w-6 h-6 md:w-8 md:h-8 rounded-lg bg-white border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-gray-100 transition-colors disabled:opacity-40"
                aria-label="Aumentar quantidade"
              >
                <Plus size={10} />
              </button>
            </div>
          </div>

          <motion.button
            whileHover={maxStock > 0 ? { scale: 1.02 } : undefined}
            whileTap={maxStock > 0 ? { scale: 0.98 } : undefined}
            disabled={maxStock === 0}
            onClick={() => maxStock > 0 && onAddToCart(product, effectiveQuantity)}
            className={`w-full py-3 md:py-3 rounded-xl md:rounded-2xl font-black uppercase tracking-widest text-[8px] md:text-[10px] flex items-center justify-center gap-2 md:gap-3 transition-colors shadow-lg ${
              maxStock === 0
                ? 'bg-gray-200 text-gray-500 cursor-not-allowed shadow-none'
                : 'bg-black text-white hover:bg-gray-800 shadow-gray-200'
            }`}
          >
            <ShoppingCart size={14} />
            {maxStock === 0 ? 'INDISPONÍVEL' : 'ADICIONAR AO CARRINHO'}
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
}

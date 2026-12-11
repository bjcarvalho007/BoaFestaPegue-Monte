/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ShoppingCart } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface FloatingCartButtonProps {
  cartCount: number;
  cartTotal: number;
  isHidden?: boolean;
  onClick: () => void;
}

export default function FloatingCartButton({
  cartCount,
  cartTotal,
  isHidden = false,
  onClick,
}: FloatingCartButtonProps) {
  const shouldShow = cartCount > 0 && !isHidden;

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.button
          type="button"
          key="floating-cart-btn"
          initial={{ scale: 0.7, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.7, opacity: 0, y: 20 }}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.94 }}
          onClick={onClick}
          id="floating-cart-button"
          aria-label={`Abrir carrinho com ${cartCount} ${cartCount === 1 ? 'item' : 'itens'}`}
          className="fixed bottom-6 left-4 sm:left-6 md:bottom-8 md:left-8 z-[90] flex items-center gap-3 bg-gray-900 hover:bg-pink-600 text-white pl-3.5 pr-4 py-3 rounded-2xl shadow-2xl border border-white/10 transition-colors"
        >
          <div className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-white/10 shrink-0">
            <ShoppingCart size={18} />
            <span className="absolute -top-1.5 -right-1.5 bg-pink-500 text-white text-[10px] font-black min-w-[20px] h-5 px-1 rounded-full flex items-center justify-center border-2 border-gray-900 tabular-nums">
              {cartCount}
            </span>
          </div>
          <div className="text-left leading-tight">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-pink-300">
              {cartCount === 1 ? '1 kit no carrinho' : `${cartCount} kits no carrinho`}
            </span>
            <span className="block text-xs sm:text-sm font-black tabular-nums">
              R$ {cartTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

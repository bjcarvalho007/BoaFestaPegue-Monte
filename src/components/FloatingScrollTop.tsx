/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface FloatingScrollTopProps {
  isHidden?: boolean;
  threshold?: number;
}

export default function FloatingScrollTop({
  isHidden = false,
  threshold = 280,
}: FloatingScrollTopProps) {
  const [isScrolledDown, setIsScrolledDown] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolledDown(window.scrollY > threshold);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [threshold]);

  const shouldShow = isScrolledDown && !isHidden;

  return (
    <AnimatePresence>
      {shouldShow && (
        <motion.button
          type="button"
          key="floating-scroll-top"
          initial={{ scale: 0.7, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.7, opacity: 0, y: 16 }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          id="floating-scroll-top"
          aria-label="Voltar para o início do site"
          title="Voltar ao início"
          className="fixed bottom-24 right-6 md:bottom-28 md:right-8 z-[85] w-12 h-12 md:w-13 md:h-13 rounded-full bg-white hover:bg-pink-500 text-pink-600 hover:text-white border-2 border-pink-300 hover:border-pink-500 shadow-xl shadow-pink-200/60 flex items-center justify-center transition-colors group"
        >
          <ArrowUp size={22} strokeWidth={2.5} className="group-hover:-translate-y-0.5 transition-transform" />
          <span className="hidden md:block absolute right-full mr-3 bg-gray-900 text-white px-3 py-1.5 rounded-xl text-xs font-bold shadow-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            Ir para o início
          </span>
        </motion.button>
      )}
    </AnimatePresence>
  );
}

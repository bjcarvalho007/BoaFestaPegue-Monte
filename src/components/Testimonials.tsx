/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Star, Quote, Pencil, Trash2 } from 'lucide-react';
import { Review, TextSizeOption } from '../types';

interface TestimonialsProps {
  reviews: Review[];
  title?: string;
  sectionTitleSize?: TextSizeOption;
  isAdmin?: boolean;
  onAddFeedback: () => void;
  onEditReview?: (review: Review) => void;
  onDeleteReview?: (reviewId: string) => void;
  onEditSection?: () => void;
}

export default function Testimonials({
  reviews,
  title = 'O que nossos clientes dizem',
  sectionTitleSize = 'md',
  isAdmin = false,
  onAddFeedback,
  onEditReview,
  onDeleteReview,
  onEditSection,
}: TestimonialsProps) {
  const [index, setIndex] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (reviews.length === 0) {
      setIndex(0);
      return;
    }
    setIndex((prev) => (prev >= reviews.length ? 0 : prev));
    if (reviews.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % reviews.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [reviews.length]);

  const safeIndex = reviews.length > 0 ? index % reviews.length : 0;
  const review = reviews[safeIndex];

  const headingSizeClass =
    sectionTitleSize === 'sm'
      ? 'text-2xl md:text-3xl'
      : sectionTitleSize === 'lg'
        ? 'text-3xl md:text-5xl'
        : sectionTitleSize === 'xl'
          ? 'text-4xl md:text-6xl'
          : 'text-3xl md:text-4xl';

  return (
    <section className="bg-gray-50 py-16 md:py-24 px-6 md:px-12 overflow-hidden border-y border-gray-100 relative">
      {isAdmin && onEditSection && (
        <button
          type="button"
          onClick={onEditSection}
          className="absolute top-6 right-6 flex items-center gap-1.5 bg-white hover:bg-pink-500 hover:text-white text-gray-700 border border-gray-200 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider shadow-sm transition-colors"
        >
          <Pencil size={11} />
          Gerenciar Depoimentos
        </button>
      )}

      <div className="max-w-4xl mx-auto text-center flex flex-col items-center">
        <div className="inline-flex items-center justify-center w-12 h-12 bg-black text-white rounded-2xl mb-6">
          <Quote size={24} fill="currentColor" />
        </div>

        <h2 className={`${headingSizeClass} font-display font-bold mb-12 tracking-tight uppercase`}>
          {title}
        </h2>

        {reviews.length === 0 ? (
          <div className="py-10 text-gray-400 text-sm mb-8">
            Nenhum depoimento publicado ainda. Seja o primeiro a contar sua experiência!
          </div>
        ) : (
          <>
            <div className="relative min-h-[260px] sm:min-h-[240px] md:min-h-[210px] flex items-center justify-center w-full">
              <AnimatePresence mode="wait">
                {review && (
                  <motion.div
                    key={review.id}
                    initial={{ opacity: 0, scale: 0.9, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -10 }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                    className="w-full px-4"
                  >
                    <div className="flex justify-center gap-1 mb-6">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          size={20}
                          className={
                            i < review.rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-200'
                          }
                        />
                      ))}
                    </div>

                    <blockquote className="text-xl md:text-2xl font-medium text-gray-800 mb-8 italic leading-relaxed">
                      &ldquo;{review.text}&rdquo;
                    </blockquote>

                    <cite className="not-italic flex flex-col items-center">
                      <span className="font-bold text-gray-900 border-b-2 border-black/5 pb-1">
                        {review.author}
                      </span>
                      <span className="text-sm text-gray-400 mt-1">
                        {new Date(review.date).toLocaleDateString('pt-BR')}
                      </span>
                    </cite>

                    {isAdmin && (onEditReview || onDeleteReview) && (
                      <div className="flex items-center justify-center gap-2 mt-4">
                        {onEditReview && (
                          <button
                            type="button"
                            onClick={() => onEditReview(review)}
                            className="inline-flex items-center gap-1 bg-white border border-gray-200 hover:border-pink-300 hover:text-pink-600 text-gray-700 px-3 py-1 rounded-full text-[11px] font-bold transition-colors"
                          >
                            <Pencil size={11} />
                            Editar
                          </button>
                        )}
                        {onDeleteReview && (
                          confirmDeleteId === review.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                onDeleteReview(review.id);
                              }}
                              onMouseLeave={() => setConfirmDeleteId(null)}
                              className="inline-flex items-center gap-1 bg-red-600 text-white px-3 py-1 rounded-full text-[11px] font-bold"
                            >
                              Confirmar exclusão?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(review.id)}
                              className="inline-flex items-center gap-1 bg-white border border-gray-200 hover:bg-red-50 hover:border-red-200 hover:text-red-600 text-gray-600 px-3 py-1 rounded-full text-[11px] font-bold transition-colors"
                            >
                              <Trash2 size={11} />
                              Excluir
                            </button>
                          )
                        )}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {reviews.length > 1 && (
              <div className="flex justify-center gap-2 mt-8 mb-12">
                {reviews.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setIndex(i)}
                    className={`w-2 h-2 rounded-full transition-all duration-500 ${
                      i === safeIndex ? 'w-8 bg-black' : 'bg-gray-300'
                    }`}
                  />
                ))}
              </div>
            )}
          </>
        )}

        <button
          onClick={onAddFeedback}
          className="bg-white border-2 border-black text-black px-8 py-3 rounded-2xl font-bold hover:bg-black hover:text-white transition-all active:scale-95 shadow-sm"
        >
          Deixar Depoimento
        </button>
      </div>
    </section>
  );
}

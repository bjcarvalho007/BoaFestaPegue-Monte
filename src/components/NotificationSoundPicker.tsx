/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Volume2, VolumeX, Play, Check } from 'lucide-react';
import { NotificationSoundId } from '../types';
import {
  NOTIFICATION_SOUND_OPTIONS,
  getNotificationSoundLabel,
  playNotificationSound,
} from '../utils/notificationSound';

interface NotificationSoundPickerProps {
  /** 'auto' means follow the store's default sound */
  value: NotificationSoundId | 'auto';
  onChange: (next: NotificationSoundId | 'auto') => void;
  allowAutoOption?: boolean;
  storeDefaultSound?: NotificationSoundId;
  compact?: boolean;
}

export default function NotificationSoundPicker({
  value,
  onChange,
  allowAutoOption = false,
  storeDefaultSound = 'chime',
  compact = false,
}: NotificationSoundPickerProps) {
  const effectivePreviewSound = value === 'auto' ? storeDefaultSound : value;

  return (
    <div className="space-y-3">
      {allowAutoOption && (
        <button
          type="button"
          onClick={() => {
            onChange('auto');
            playNotificationSound(storeDefaultSound);
          }}
          className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-all ${
            value === 'auto'
              ? 'bg-pink-50 border-pink-400 text-pink-950 shadow-sm'
              : 'bg-white border-gray-200 text-gray-700 hover:border-pink-200'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                value === 'auto' ? 'bg-pink-500 text-white' : 'bg-gray-100 text-gray-500'
              }`}
            >
              <Volume2 size={15} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">
                Usar padrão da loja ({getNotificationSoundLabel(storeDefaultSound)})
              </p>
              <p className="text-[11px] text-gray-500 truncate">
                Acompanha automaticamente o som definido pelo administrador
              </p>
            </div>
          </div>
          {value === 'auto' && (
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-pink-600 shrink-0">
              <Check size={13} />
              Ativo
            </span>
          )}
        </button>
      )}

      <div className={`grid ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2'} gap-2.5`}>
        {NOTIFICATION_SOUND_OPTIONS.map((opt) => {
          const isSelected = value === opt.id;
          const isSilent = opt.id === 'silent';

          return (
            <div
              key={opt.id}
              onClick={() => {
                onChange(opt.id);
                if (!isSilent) {
                  playNotificationSound(opt.id);
                }
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onChange(opt.id);
                  if (!isSilent) playNotificationSound(opt.id);
                }
              }}
              className={`flex items-center justify-between gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                isSelected
                  ? 'bg-pink-50 border-pink-400 text-pink-950 shadow-sm'
                  : 'bg-white border-gray-200 text-gray-700 hover:border-pink-200'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isSelected
                      ? isSilent
                        ? 'bg-slate-800 text-white'
                        : 'bg-pink-500 text-white'
                      : 'bg-gray-100 text-gray-500'
                  }`}
                >
                  {isSilent ? <VolumeX size={15} /> : <Volume2 size={15} />}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{opt.label}</p>
                  {!compact && (
                    <p className="text-[11px] text-gray-500 line-clamp-1">{opt.description}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {!isSilent && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      playNotificationSound(opt.id);
                    }}
                    className="p-1.5 rounded-lg bg-white border border-gray-200 hover:border-pink-300 text-gray-600 hover:text-pink-600 transition-colors"
                    title={`Testar som ${opt.label}`}
                    aria-label={`Testar som ${opt.label}`}
                  >
                    <Play size={12} />
                  </button>
                )}
                {isSelected && <Check size={14} className="text-pink-600 shrink-0" />}
              </div>
            </div>
          );
        })}
      </div>

      {effectivePreviewSound !== 'silent' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => playNotificationSound(effectivePreviewSound)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-pink-600 text-white text-xs font-bold transition-colors"
          >
            <Volume2 size={14} />
            Testar Som Selecionado ({getNotificationSoundLabel(effectivePreviewSound)})
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { NotificationSoundId } from '../types';

export interface NotificationSoundOption {
  id: NotificationSoundId;
  label: string;
  description: string;
}

export const NOTIFICATION_SOUND_OPTIONS: NotificationSoundOption[] = [
  {
    id: 'chime',
    label: 'Sinos Suaves',
    description: 'Toque leve e acolhedor em duas notas (padrão)',
  },
  {
    id: 'party',
    label: 'Fanfarra Festa',
    description: 'Acorde alegre em 3 notas para avisos e aprovações',
  },
  {
    id: 'crystal',
    label: 'Cristal Brilhante',
    description: 'Som nítido e moderno estilo aplicativo',
  },
  {
    id: 'pop',
    label: 'Alerta Pop',
    description: 'Toque rápido em dois pulsos suaves',
  },
  {
    id: 'bell',
    label: 'Campainha Clássica',
    description: 'Chamada dupla firme para não perder nenhum aviso',
  },
  {
    id: 'silent',
    label: 'Silencioso',
    description: 'Sem som de notificação neste dispositivo',
  },
];

export const VALID_NOTIFICATION_SOUNDS: NotificationSoundId[] = [
  'chime',
  'party',
  'crystal',
  'pop',
  'bell',
  'silent',
];

const USER_SOUND_STORAGE_KEY = 'boa_festa_user_notification_sound_v1';

let sharedAudioCtx: AudioContext | null = null;
let unlockRegistered = false;

function getOrCreateAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function initNotificationAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockRegistered) return;
  unlockRegistered = true;

  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore browser autoplay policies before full gesture
      });
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

export function isValidNotificationSound(value: unknown): value is NotificationSoundId {
  return typeof value === 'string' && VALID_NOTIFICATION_SOUNDS.includes(value as NotificationSoundId);
}

export function getNotificationSoundLabel(soundId?: NotificationSoundId): string {
  const found = NOTIFICATION_SOUND_OPTIONS.find((opt) => opt.id === soundId);
  return found ? found.label : 'Sinos Suaves';
}

export function getUserPreferredSound(): NotificationSoundId | null {
  try {
    const stored = localStorage.getItem(USER_SOUND_STORAGE_KEY);
    if (!stored || stored === 'auto') return null;
    return isValidNotificationSound(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function setUserPreferredSound(soundId: NotificationSoundId | null): void {
  try {
    if (!soundId) {
      localStorage.removeItem(USER_SOUND_STORAGE_KEY);
    } else {
      localStorage.setItem(USER_SOUND_STORAGE_KEY, soundId);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function resolveEffectiveNotificationSound(
  storeDefault?: NotificationSoundId
): NotificationSoundId {
  const userPref = getUserPreferredSound();
  if (userPref) return userPref;
  if (isValidNotificationSound(storeDefault)) return storeDefault;
  return 'chime';
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  peakGain: number,
  slideToFreq?: number
): void {
  const startTime = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);
  if (slideToFreq && slideToFreq > 0) {
    osc.frequency.exponentialRampToValueAtTime(slideToFreq, startTime + duration * 0.85);
  }

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

export function playNotificationSound(
  soundId: NotificationSoundId = 'chime',
  options?: { vibrate?: boolean }
): void {
  if (soundId === 'silent') return;

  if (options?.vibrate !== false && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate([90, 50, 110]);
    } catch {
      // Ignore vibration blocks
    }
  }

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;

    const triggerNotes = () => {
      switch (soundId) {
        case 'party':
          // Celebratory C5 - E5 - G5 - C6 arpeggio
          scheduleTone(ctx, 523.25, 0, 0.2, 'triangle', 0.11);
          scheduleTone(ctx, 659.25, 0.11, 0.2, 'triangle', 0.11);
          scheduleTone(ctx, 783.99, 0.22, 0.22, 'triangle', 0.11);
          scheduleTone(ctx, 1046.5, 0.33, 0.42, 'sine', 0.13);
          break;
        case 'crystal':
          // Crisp high bell shimmer
          scheduleTone(ctx, 1174.66, 0, 0.28, 'sine', 0.1);
          scheduleTone(ctx, 1567.98, 0.1, 0.42, 'sine', 0.09);
          break;
        case 'pop':
          // Upward bubbly pop-pop
          scheduleTone(ctx, 480, 0, 0.14, 'sine', 0.12, 760);
          scheduleTone(ctx, 640, 0.15, 0.2, 'sine', 0.12, 980);
          break;
        case 'bell':
          // Double chime doorbell
          scheduleTone(ctx, 783.99, 0, 0.35, 'triangle', 0.13);
          scheduleTone(ctx, 659.25, 0.22, 0.45, 'triangle', 0.12);
          break;
        case 'chime':
        default:
          // Warm two-note soft chime
          scheduleTone(ctx, 659.25, 0, 0.28, 'sine', 0.1);
          scheduleTone(ctx, 880, 0.14, 0.36, 'sine', 0.1);
          break;
      }
    };

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(triggerNotes)
        .catch(() => {
          // Ignore Web Audio blocks when page is not yet interacted with
        });
    } else {
      triggerNotes();
    }
  } catch {
    // Ignore Web Audio errors gracefully
  }
}

export type DeviceNotificationStatus = 'granted' | 'default' | 'denied' | 'unsupported';

export function getDeviceNotificationPermission(): DeviceNotificationStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestDeviceNotificationPermission(): Promise<DeviceNotificationStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return getDeviceNotificationPermission();
  }
}

export async function showDeviceNotification(
  title: string,
  options: {
    body: string;
    tag?: string;
    vibrate?: number[];
  }
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const notifOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: options.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: options.tag || `boa-festa-${Date.now()}`,
    renotify: true,
    vibrate: options.vibrate || [120, 60, 150],
  };

  try {
    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === 'function') {
        await registration.showNotification(title, notifOptions);
        return true;
      }
    }
  } catch {
    // Fall back to window Notification constructor when Service Worker is unavailable
  }

  try {
    const notif = new Notification(title, notifOptions);
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors
      }
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}


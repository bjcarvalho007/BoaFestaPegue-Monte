/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { BellRing, CheckCircle2, AlertCircle, Send } from 'lucide-react';
import { NotificationSoundId, UserProfile } from '../types';
import {
  DeviceNotificationStatus,
  getDeviceNotificationPermission,
  playNotificationSound,
  requestDeviceNotificationPermission,
  resolveEffectiveNotificationSound,
  showDeviceNotification,
} from '../utils/notificationSound';
import { syncPushSubscription } from '../utils/pushClient';

interface DeviceNotificationToggleProps {
  storeDefaultSound?: NotificationSoundId;
  userProfile?: UserProfile | null;
  compact?: boolean;
  onStatusChange?: (status: DeviceNotificationStatus) => void;
}

export default function DeviceNotificationToggle({
  storeDefaultSound = 'chime',
  userProfile,
  compact = false,
  onStatusChange,
}: DeviceNotificationToggleProps) {
  const [status, setStatus] = useState<DeviceNotificationStatus>(() =>
    getDeviceNotificationPermission()
  );
  const [isRequesting, setIsRequesting] = useState(false);
  const [testSent, setTestSent] = useState(false);

  useEffect(() => {
    const current = getDeviceNotificationPermission();
    setStatus(current);
    if (current === 'granted') {
      void syncPushSubscription(userProfile);
    }
  }, [userProfile]);

  const handleEnable = async () => {
    setIsRequesting(true);
    try {
      const next = await requestDeviceNotificationPermission();
      setStatus(next);
      onStatusChange?.(next);
      if (next === 'granted') {
        void syncPushSubscription(userProfile);
        playNotificationSound(resolveEffectiveNotificationSound(storeDefaultSound));
        await showDeviceNotification('Notificações Ativadas · Boa Festa', {
          body: 'Tudo certo! Agora você receberá avisos mesmo com o aplicativo fechado.',
          tag: 'boa-festa-welcome',
        });
      }
    } finally {
      setIsRequesting(false);
    }
  };

  const handleTest = async () => {
    void syncPushSubscription(userProfile);
    playNotificationSound(resolveEffectiveNotificationSound(storeDefaultSound));
    const shown = await showDeviceNotification('Teste de Notificação · Boa Festa', {
      body: 'É assim que você será alertado no seu celular, mesmo fora do aplicativo!',
      tag: `boa-festa-test-${Date.now()}`,
    });
    if (shown) {
      setTestSent(true);
      setTimeout(() => setTestSent(false), 3000);
    }
  };

  if (status === 'unsupported') {
    return (
      <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 text-xs text-gray-600 flex items-start gap-2.5">
        <AlertCircle size={16} className="text-gray-400 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold text-gray-800">Notificações do aparelho indisponíveis aqui</p>
          <p className="text-[11px] text-gray-500 mt-0.5">
            No iPhone/iPad, instale o app na Tela de Início pelo Safari para liberar notificações mesmo com o app fechado.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-2xl border ${
        status === 'granted'
          ? 'bg-emerald-50/70 border-emerald-200'
          : status === 'denied'
            ? 'bg-amber-50/70 border-amber-200'
            : 'bg-pink-50/70 border-pink-200'
      } ${compact ? 'p-3.5' : 'p-4'} space-y-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              status === 'granted'
                ? 'bg-emerald-600 text-white'
                : status === 'denied'
                  ? 'bg-amber-500 text-white'
                  : 'bg-pink-500 text-white'
            }`}
          >
            {status === 'granted' ? <CheckCircle2 size={16} /> : <BellRing size={16} />}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-gray-900">
              {status === 'granted'
                ? 'Notificações no celular ativadas'
                : status === 'denied'
                  ? 'Notificações bloqueadas no navegador'
                  : 'Mostrar avisos nas notificações do celular'}
            </p>
            <p className="text-[11px] text-gray-600 leading-relaxed mt-0.5">
              {status === 'granted'
                ? 'Qualquer aceite, cancelamento ou aviso aparecerá na barra de notificações deste aparelho, mesmo com o aplicativo fechado.'
                : status === 'denied'
                  ? 'Para receber na barra do celular, toque no cadeado ao lado do endereço do site e permita Notificações.'
                  : 'Receba alertas na hora no seu celular ou computador, mesmo se o aplicativo não estiver aberto.'}
            </p>
          </div>
        </div>

        {status === 'default' && (
          <button
            type="button"
            disabled={isRequesting}
            onClick={() => void handleEnable()}
            className="shrink-0 inline-flex items-center gap-1.5 bg-pink-500 hover:bg-pink-600 text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-60"
          >
            <BellRing size={14} />
            {isRequesting ? 'Ativando...' : 'Ativar no Celular'}
          </button>
        )}

        {status === 'granted' && (
          <button
            type="button"
            onClick={() => void handleTest()}
            className="shrink-0 inline-flex items-center gap-1.5 bg-white hover:bg-emerald-600 hover:text-white text-emerald-700 border border-emerald-300 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors"
          >
            <Send size={13} />
            {testSent ? 'Notificação Enviada!' : 'Testar no Celular'}
          </button>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  Download,
  Share,
  X,
  MoreVertical,
  Smartphone,
  CheckCircle2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getImageUrl } from '../utils/image';

interface PWAInstallButtonProps {
  compact?: boolean;
  variant?: 'navbar' | 'drawer' | 'auth';
  storeName?: string;
  logoUrl?: string;
  pwaIconUrl?: string;
  hasLogoUpdate?: boolean;
  isUpdatingLogo?: boolean;
  onTriggerLogoUpdate?: () => void | Promise<void>;
}

export default function PWAInstallButton({
  compact = false,
  variant,
  storeName = 'Boa Festa',
  logoUrl,
  pwaIconUrl,
  hasLogoUpdate = false,
  isUpdatingLogo = false,
  onTriggerLogoUpdate,
}: PWAInstallButtonProps) {
  const resolvedVariant = variant ?? (compact ? 'navbar' : 'drawer');
  const { isInstallable, isInstalled, isIOS, isMobileOrTablet, hasSwUpdate, install } =
    usePWAInstall();
  const [showModal, setShowModal] = useState(false);

  const hasPendingUpdate = isInstalled && (hasLogoUpdate || hasSwUpdate);
  const previewIconSrc =
    (pwaIconUrl ? getImageUrl(pwaIconUrl) : '') ||
    (logoUrl ? getImageUrl(logoUrl) : '') ||
    '/pwa-192x192.png?v=boafesta-logo-v2';

  // In drawer, keep installed / update controls visible on any installed device too
  if (!isMobileOrTablet && !(resolvedVariant === 'drawer' && isInstalled)) {
    return null;
  }

  const handleClick = () => {
    if (isInstalled) {
      if (hasPendingUpdate && onTriggerLogoUpdate) {
        void onTriggerLogoUpdate();
        return;
      }
      setShowModal(true);
      return;
    }
    if (isInstallable) {
      void install();
      return;
    }
    setShowModal(true);
  };

  const renderTrigger = () => {
    if (resolvedVariant === 'navbar') {
      if (isInstalled) {
        return null;
      }

      return (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 px-2.5 sm:px-3 py-2 rounded-full text-[10px] font-black uppercase tracking-wider transition-colors shrink-0"
          title={`Instalar ${storeName} como aplicativo`}
        >
          <Download size={14} />
          <span className="sm:hidden">App</span>
          <span className="hidden sm:inline">Instalar App</span>
        </button>
      );
    }

    if (resolvedVariant === 'auth') {
      if (isInstalled) {
        return null;
      }

      return (
        <div className="mt-5 pt-4 border-t border-gray-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-pink-50 text-pink-500">
              <Smartphone size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-gray-800 truncate">
                Acesso rápido no celular
              </p>
              <p className="text-[10px] text-gray-400 truncate">
                Adicione à tela inicial
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClick}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-colors bg-pink-50 hover:bg-pink-100 text-pink-700 border-pink-200"
          >
            <Download size={13} />
            <span>Instalar App</span>
          </button>
        </div>
      );
    }

    // drawer variant
    if (isInstalled && hasPendingUpdate) {
      return (
        <button
          type="button"
          disabled={isUpdatingLogo}
          onClick={handleClick}
          className="w-full flex items-center justify-center gap-2.5 bg-pink-500 hover:bg-pink-600 text-white py-3 px-4 rounded-2xl text-xs font-black uppercase tracking-wider transition-all shadow-lg shadow-pink-200 disabled:opacity-60"
        >
          <img
            src={previewIconSrc}
            alt={storeName}
            className="w-5 h-5 rounded-md object-contain bg-white p-0.5 shrink-0"
            referrerPolicy="no-referrer"
          />
          <RefreshCw size={14} className={isUpdatingLogo ? 'animate-spin shrink-0' : 'shrink-0'} />
          <span>{isUpdatingLogo ? 'Atualizando Logo...' : 'Atualizar Logo do App'}</span>
        </button>
      );
    }

    if (isInstalled) {
      return (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 py-3 rounded-2xl text-xs font-bold uppercase tracking-wider transition-colors"
        >
          <CheckCircle2 size={15} />
          <span>App Instalado</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={handleClick}
        className="w-full flex items-center justify-center gap-2 bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 py-3 rounded-2xl text-xs font-bold uppercase tracking-wider transition-colors"
      >
        <Download size={14} />
        <span>Instalar App</span>
      </button>
    );
  };

  return (
    <>
      {renderTrigger()}

      {showModal && (
        <div
          onClick={() => setShowModal(false)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-gray-100 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={previewIconSrc}
                  alt={storeName}
                  className="w-9 h-9 rounded-xl object-contain bg-gray-50 border border-gray-200 p-1 shrink-0"
                  referrerPolicy="no-referrer"
                />
                <h3 className="text-base font-display font-bold uppercase text-gray-900 truncate">
                  {isInstalled
                    ? `App ${storeName}`
                    : isIOS
                      ? 'Instalar no iPhone / iPad'
                      : 'Instalar no Celular / Tablet'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500 shrink-0"
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>
            {isInstalled ? (
              <div className="space-y-3">
                <p className="text-xs text-gray-600 leading-relaxed">
                  O aplicativo <strong>{storeName}</strong> já está instalado neste aparelho! Caso a loja mude a logo ou você queira sincronizar a versão mais recente agora, clique abaixo:
                </p>
                {onTriggerLogoUpdate && (
                  <button
                    type="button"
                    disabled={isUpdatingLogo}
                    onClick={() => {
                      setShowModal(false);
                      void onTriggerLogoUpdate();
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl bg-pink-500 hover:bg-pink-600 py-2.5 text-xs font-black uppercase tracking-wider text-white transition-colors disabled:opacity-60"
                  >
                    <RefreshCw size={14} className={isUpdatingLogo ? 'animate-spin' : ''} />
                    {isUpdatingLogo ? 'Atualizando...' : 'Atualizar Logo e App Agora'}
                  </button>
                )}
                <p className="text-[11px] text-gray-400 leading-relaxed flex items-start gap-1.5">
                  <Sparkles size={13} className="text-pink-400 shrink-0 mt-0.5" />
                  <span>
                    No Android o ícone da tela inicial atualiza automaticamente em segundo plano; no iPhone, para trocar o atalho visual na tela inicial, basta adicionar novamente pelo menu Compartilhar.
                  </span>
                </p>
              </div>
            ) : isIOS ? (
              <p className="text-xs text-gray-600 leading-relaxed">
                1. Toque no ícone de{' '}
                <strong className="inline-flex items-center gap-1">
                  <Share size={12} /> Compartilhar
                </strong>{' '}
                na barra do Safari.
                <br />
                2. Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
              </p>
            ) : (
              <p className="text-xs text-gray-600 leading-relaxed">
                1. Toque no menu{' '}
                <strong className="inline-flex items-center gap-0.5">
                  <MoreVertical size={12} /> (três pontinhos)
                </strong>{' '}
                no navegador.
                <br />
                2. Escolha <strong>Instalar aplicativo</strong> ou{' '}
                <strong>Adicionar à tela inicial</strong>.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowModal(false)}
              className="w-full rounded-2xl bg-gray-900 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-gray-800 transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}

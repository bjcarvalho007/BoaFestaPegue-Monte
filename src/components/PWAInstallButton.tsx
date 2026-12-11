import { useState } from 'react';
import { Download, Share, X, MoreVertical, Smartphone, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  variant?: 'navbar' | 'drawer' | 'auth';
}

export default function PWAInstallButton({
  compact = false,
  variant,
}: PWAInstallButtonProps) {
  const resolvedVariant = variant ?? (compact ? 'navbar' : 'drawer');
  const { isInstallable, isInstalled, isIOS, isMobileOrTablet, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);

  if (!isMobileOrTablet) {
    return null;
  }

  const handleClick = () => {
    if (isInstalled) {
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
        return (
          <button
            type="button"
            onClick={handleClick}
            className="relative p-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-full transition-colors shrink-0"
            title="Aplicativo Boa Festa instalado"
            aria-label="Aplicativo Boa Festa instalado"
          >
            <Smartphone size={17} />
            <span
              className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-600 text-white flex items-center justify-center border border-white"
              aria-hidden="true"
            >
              <CheckCircle2 size={9} strokeWidth={3} />
            </span>
          </button>
        );
      }

      return (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center gap-1.5 bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 px-2.5 sm:px-3 py-2 rounded-full text-[10px] font-black uppercase tracking-wider transition-colors shrink-0"
          title="Instalar Boa Festa como aplicativo"
        >
          <Download size={14} />
          <span className="sm:hidden">App</span>
          <span className="hidden sm:inline">Instalar App</span>
        </button>
      );
    }

    if (resolvedVariant === 'auth') {
      return (
        <div className="mt-5 pt-4 border-t border-gray-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                isInstalled ? 'bg-emerald-50 text-emerald-600' : 'bg-pink-50 text-pink-500'
              }`}
            >
              {isInstalled ? <CheckCircle2 size={16} /> : <Smartphone size={16} />}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-gray-800 truncate">
                {isInstalled ? 'App Boa Festa instalado' : 'Acesso rápido no celular'}
              </p>
              <p className="text-[10px] text-gray-400 truncate">
                {isInstalled ? 'Ícone salvo na tela inicial' : 'Adicione à tela inicial'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClick}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-colors ${
              isInstalled
                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                : 'bg-pink-50 hover:bg-pink-100 text-pink-700 border-pink-200'
            }`}
          >
            {isInstalled ? <CheckCircle2 size={13} /> : <Download size={13} />}
            <span>{isInstalled ? 'Instalado' : 'Instalar App'}</span>
          </button>
        </div>
      );
    }

    // drawer variant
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
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold uppercase text-gray-900">
                {isInstalled
                  ? 'App Boa Festa Instalado'
                  : isIOS
                    ? 'Instalar no iPhone / iPad'
                    : 'Instalar no Celular / Tablet'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500"
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>
            {isInstalled ? (
              <p className="text-xs text-gray-600 leading-relaxed">
                O aplicativo <strong>Boa Festa</strong> já está instalado neste aparelho! Você pode abri-lo diretamente pelo ícone na tela inicial sempre que quiser.
              </p>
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

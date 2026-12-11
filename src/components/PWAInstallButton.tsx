import { useState } from 'react';
import { Download, Share, X, MoreVertical } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export default function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isMobileOrTablet, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || !isMobileOrTablet) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 px-2.5 sm:px-3 py-2 rounded-full text-[10px] font-black uppercase tracking-wider transition-colors shrink-0'
            : 'w-full flex items-center justify-center gap-2 bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 py-3 rounded-2xl text-xs font-bold uppercase tracking-wider transition-colors'
        }
        title="Instalar Boa Festa como aplicativo"
      >
        <Download size={14} />
        {compact ? (
          <>
            <span className="sm:hidden">App</span>
            <span className="hidden sm:inline">Instalar App</span>
          </>
        ) : (
          <span>Instalar App</span>
        )}
      </button>

      {showGuide && (
        <div
          onClick={() => setShowGuide(false)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-gray-100 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-bold uppercase text-gray-900">
                {isIOS ? 'Instalar no iPhone / iPad' : 'Instalar no Celular / Tablet'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500"
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>
            {isIOS ? (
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
              onClick={() => setShowGuide(false)}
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

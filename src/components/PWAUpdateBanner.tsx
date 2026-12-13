import { motion, AnimatePresence } from 'motion/react';
import { RefreshCw, X, CheckCircle2 } from 'lucide-react';
import { getImageUrl } from '../utils/image';

interface PWAUpdateBannerProps {
  isVisible: boolean;
  justUpdatedNotice: boolean;
  storeName: string;
  logoUrl?: string;
  pwaIconUrl?: string;
  isUpdating: boolean;
  isIOS: boolean;
  onUpdateClick: () => void | Promise<void>;
  onDismiss: () => void;
  onDismissJustUpdated: () => void;
}

export default function PWAUpdateBanner({
  isVisible,
  justUpdatedNotice,
  storeName,
  logoUrl,
  pwaIconUrl,
  isUpdating,
  isIOS,
  onUpdateClick,
  onDismiss,
  onDismissJustUpdated,
}: PWAUpdateBannerProps) {
  const iconSrc =
    (pwaIconUrl ? getImageUrl(pwaIconUrl) : '') ||
    (logoUrl ? getImageUrl(logoUrl) : '') ||
    '/pwa-192x192.png?v=boafesta-logo-v2';

  return (
    <AnimatePresence>
      {justUpdatedNotice && (
        <motion.div
          key="pwa-just-updated"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          className="fixed bottom-24 sm:bottom-28 left-4 right-4 sm:left-auto sm:right-8 sm:max-w-sm z-[115] bg-white border border-emerald-200 rounded-3xl p-4 shadow-2xl flex items-start gap-3"
        >
          <img
            src={iconSrc}
            alt={storeName}
            className="w-12 h-12 rounded-2xl object-contain bg-gray-50 border border-emerald-100 p-1 shrink-0"
            referrerPolicy="no-referrer"
          />
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 size={14} className="shrink-0" />
                Logo e App Atualizados!
              </p>
              <button
                type="button"
                onClick={onDismissJustUpdated}
                className="p-1 text-gray-400 hover:text-gray-700 rounded-full"
                aria-label="Fechar aviso"
              >
                <X size={14} />
              </button>
            </div>
            <p className="text-[11px] text-gray-600 leading-relaxed">
              {isIOS
                ? 'O aplicativo já está com a nova logo! No iPhone, se quiser trocar o ícone antigo da tela inicial, toque em Compartilhar → Adicionar à Tela de Início.'
                : 'O aplicativo e o manifesto já estão atualizados com a nova logo. No Android, o ícone da tela inicial sincroniza automaticamente pelo navegador (ou reinstale para trocar na hora).'}
            </p>
          </div>
        </motion.div>
      )}

      {!justUpdatedNotice && isVisible && (
        <motion.div
          key="pwa-update-available"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          className="fixed bottom-24 sm:bottom-28 left-4 right-4 sm:left-auto sm:right-8 sm:max-w-sm z-[115] bg-gray-900 text-white border border-gray-800 rounded-3xl p-4 shadow-2xl space-y-3"
        >
          <div className="flex items-start gap-3">
            <img
              src={iconSrc}
              alt={storeName}
              className="w-12 h-12 rounded-2xl object-contain bg-white p-1 shrink-0 border border-white/20"
              referrerPolicy="no-referrer"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-black uppercase tracking-wider text-pink-400">
                  Nova Logo Disponível
                </p>
                <button
                  type="button"
                  onClick={onDismiss}
                  className="p-1 text-gray-400 hover:text-white rounded-full -mt-1 -mr-1"
                  aria-label="Atualizar depois"
                >
                  <X size={14} />
                </button>
              </div>
              <p className="text-xs font-bold text-white mt-0.5">
                Atualizar aplicativo {storeName}
              </p>
              <p className="text-[11px] text-gray-300 leading-relaxed mt-0.5">
                O administrador alterou a logo da loja. Toque abaixo para atualizar seu app instalado.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isUpdating}
              onClick={() => void onUpdateClick()}
              className="flex-1 inline-flex items-center justify-center gap-2 bg-pink-500 hover:bg-pink-600 text-white py-2.5 px-4 rounded-2xl text-xs font-black uppercase tracking-wider transition-colors disabled:opacity-60"
            >
              <RefreshCw size={14} className={isUpdating ? 'animate-spin' : ''} />
              <span>{isUpdating ? 'Atualizando...' : 'Atualizar Logo Agora'}</span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="px-3.5 py-2.5 rounded-2xl text-xs font-bold text-gray-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              Depois
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

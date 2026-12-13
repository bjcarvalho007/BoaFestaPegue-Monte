/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import {
  ShoppingCart,
  Search,
  Menu,
  Instagram,
  X,
  Mail,
  User as UserIcon,
  LogOut,
  History,
  Settings,
  LogIn,
  Bell,
  Pencil,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { LogoDisplayMode, TextSizeOption, UserProfile } from '../types';
import { getImageUrl } from '../utils/image';
import { sanitizeExternalUrl, sanitizeMailtoEmail } from '../utils/security';
import PWAInstallButton from './PWAInstallButton';

interface NavbarProps {
  storeName: string;
  storeSubtitle: string;
  logoUrl?: string;
  pwaIconUrl?: string;
  logoDisplayMode?: LogoDisplayMode;
  logoHeight?: number;
  brandTitleSize?: TextSizeOption;
  onEditBrand?: () => void;
  hasLogoUpdate?: boolean;
  isUpdatingLogo?: boolean;
  onTriggerLogoUpdate?: () => void | Promise<void>;
  contactEmail: string;
  instagramUrl: string;
  cartCount: number;
  onCartClick: () => void;
  onSearch: (query: string) => void;
  userProfile: UserProfile | null;
  onOpenAuth: () => void;
  onOpenProfile: () => void;
  onOpenOrders: () => void;
  onOpenAdmin: () => void;
  onOpenAdminOrders?: () => void;
  pendingOrdersCount?: number;
  clientConfirmedOrdersCount?: number;
  onLogout: () => void;
}

export default function Navbar({
  storeName,
  storeSubtitle,
  logoUrl,
  pwaIconUrl,
  logoDisplayMode = 'both',
  logoHeight = 44,
  brandTitleSize = 'md',
  onEditBrand,
  hasLogoUpdate = false,
  isUpdatingLogo = false,
  onTriggerLogoUpdate,
  contactEmail,
  instagramUrl,
  cartCount,
  onCartClick,
  onSearch,
  userProfile,
  onOpenAuth,
  onOpenProfile,
  onOpenOrders,
  onOpenAdmin,
  onOpenAdminOrders,
  pendingOrdersCount = 0,
  clientConfirmedOrdersCount = 0,
  onLogout,
}: NavbarProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);

  const isAdmin = userProfile?.role === 'admin';
  const safeInstagramUrl = sanitizeExternalUrl(instagramUrl, '#');
  const safeEmail = sanitizeMailtoEmail(contactEmail);
  const hasLogo = Boolean(logoUrl && logoUrl.trim());
  const showLogo = hasLogo && logoDisplayMode !== 'text_only';
  const showBrandText = !hasLogo || logoDisplayMode !== 'logo_only';
  const brandSizeClass =
    brandTitleSize === 'sm'
      ? 'text-sm sm:text-lg md:text-2xl'
      : brandTitleSize === 'lg'
        ? 'text-lg sm:text-3xl md:text-4xl'
        : brandTitleSize === 'xl'
          ? 'text-xl sm:text-4xl md:text-5xl'
          : 'text-base sm:text-2xl md:text-3xl';

  return (
    <header className="sticky top-0 z-50 w-full font-sans">
      <nav className="bg-white/95 backdrop-blur-xl border-b border-gray-100 py-4 md:py-5 px-4 sm:px-6 md:px-12 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3 flex-1">
          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="relative lg:hidden p-2 hover:bg-gray-100 rounded-full transition-colors active:scale-95"
            aria-label="Abrir menu"
          >
            <Menu size={22} />
            {hasLogoUpdate && (
              <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-pink-500 ring-2 ring-white animate-pulse" />
            )}
          </button>

          <div className="hidden lg:flex items-center gap-7">
            <a href="#catalogo" className="text-xs font-bold uppercase tracking-widest hover:text-pink-500 transition-colors">
              Temas
            </a>
            <a href="#como-funciona" className="text-xs font-bold uppercase tracking-widest hover:text-pink-500 transition-colors">
              Como Funciona
            </a>
            <a href="#contato" className="text-xs font-bold uppercase tracking-widest hover:text-pink-500 transition-colors">
              Contato
            </a>
          </div>
        </div>

        <div className="relative flex flex-col items-center justify-center flex-1 group/brand">
          <div
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center justify-center gap-2.5 cursor-pointer"
          >
            {showLogo && (
              <img
                src={getImageUrl(logoUrl)}
                alt={storeName}
                style={{ height: `${Math.min(72, Math.max(24, logoHeight))}px` }}
                className="w-auto max-w-[160px] object-contain shrink-0"
                referrerPolicy="no-referrer"
              />
            )}
            {showBrandText && (
              <div className="flex flex-col items-center">
                <span
                  className={`${brandSizeClass} font-display font-black tracking-tighter text-gray-900 uppercase leading-none text-center`}
                >
                  {storeName}
                </span>
                {storeSubtitle && (
                  <span className="text-[6px] md:text-[10px] font-black tracking-[0.4em] text-pink-500 uppercase mt-0.5 md:mt-1.5 text-center">
                    {storeSubtitle}
                  </span>
                )}
              </div>
            )}
          </div>
          {isAdmin && onEditBrand && (
            <button
              type="button"
              onClick={onEditBrand}
              title="Alterar logo, nome ou fontes"
              className="hidden sm:inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-gray-100 hover:bg-pink-500 text-gray-500 hover:text-white text-[9px] font-bold uppercase tracking-wider opacity-0 group-hover/brand:opacity-100 transition-all"
            >
              <Pencil size={10} />
              Logo / Fonte
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-4 flex-1 justify-end">
          <div className="hidden xl:flex items-center bg-gray-50 rounded-full px-4 py-2.5 border border-gray-100 focus-within:border-pink-200 transition-all">
            <Search className="text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Buscar tema..."
              className="bg-transparent border-none text-xs ml-2.5 outline-none w-32 2xl:w-44"
              onChange={(e) => onSearch(e.target.value)}
            />
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3">
            <PWAInstallButton variant="navbar" storeName={storeName} />

            <button
              className="xl:hidden p-1.5 sm:p-2 text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
              onClick={() => setIsMobileSearchOpen((prev) => !prev)}
              aria-label="Buscar"
            >
              <Search size={18} />
            </button>

            {isAdmin && pendingOrdersCount > 0 && (
              <button
                type="button"
                onClick={onOpenAdminOrders || onOpenAdmin}
                className="relative p-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 rounded-full transition-colors"
                aria-label={`${pendingOrdersCount} pedido(s) aguardando aprovação`}
                title="Pedidos aguardando aceitação"
              >
                <Bell size={18} className="animate-bounce" />
                <span className="absolute -top-1 -right-1 bg-pink-600 text-white text-[9px] font-black min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center border-2 border-white tabular-nums">
                  {pendingOrdersCount}
                </span>
              </button>
            )}

            {!isAdmin && userProfile && clientConfirmedOrdersCount > 0 && (
              <button
                type="button"
                onClick={onOpenOrders}
                className="relative p-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-full transition-colors"
                aria-label={`${clientConfirmedOrdersCount} pedido(s) aceito(s)`}
                title="Seu pedido foi aceito!"
              >
                <Bell size={18} className="animate-bounce" />
                <span className="absolute -top-1 -right-1 bg-emerald-600 text-white text-[9px] font-black min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center border-2 border-white tabular-nums">
                  {clientConfirmedOrdersCount}
                </span>
              </button>
            )}

            {isAdmin && (
              <button
                onClick={pendingOrdersCount > 0 && onOpenAdminOrders ? onOpenAdminOrders : onOpenAdmin}
                className="hidden sm:flex items-center gap-1.5 bg-pink-500 text-white px-4 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest hover:bg-pink-600 transition-all shadow-lg shadow-pink-200"
              >
                <Settings size={14} />
                Painel Admin
                {pendingOrdersCount > 0 && (
                  <span className="ml-0.5 bg-white text-pink-600 px-1.5 py-0.5 rounded-full text-[9px] font-black tabular-nums">
                    {pendingOrdersCount}
                  </span>
                )}
              </button>
            )}

            {!userProfile ? (
              <button
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-900 px-3.5 sm:px-4 py-2.5 rounded-full text-[10px] md:text-xs font-bold uppercase tracking-wider transition-all"
              >
                <LogIn size={14} />
                <span className="hidden sm:inline">Entrar</span>
              </button>
            ) : (
              <div className="relative shrink-0">
                <button
                  onClick={() => setIsAccountMenuOpen((prev) => !prev)}
                  className="flex items-center gap-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 p-0.5 sm:pl-1 sm:pr-3 sm:py-1 rounded-full transition-all shadow-sm"
                  aria-label="Menu da conta"
                >
                  {userProfile.photoURL ? (
                    <img
                      src={getImageUrl(userProfile.photoURL)}
                      alt={userProfile.displayName}
                      className="w-9 h-9 rounded-full object-cover ring-2 ring-pink-200 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-pink-100 text-pink-600 flex items-center justify-center text-sm font-bold ring-2 ring-pink-200 shrink-0">
                      {userProfile.displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <span className="hidden md:inline text-xs font-bold text-gray-800 max-w-[110px] truncate">
                    {userProfile.displayName.split(' ')[0]}
                  </span>
                  {isAdmin && (
                    <span className="hidden sm:inline bg-pink-500 text-white text-[8px] font-black uppercase px-1.5 py-0.5 rounded-full">
                      ADM
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {isAccountMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setIsAccountMenuOpen(false)}
                      />
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                        className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-2xl border border-gray-100 p-2 z-50"
                      >
                        <div className="px-3 py-2.5 border-b border-gray-100 mb-1">
                          <p className="text-xs font-bold text-gray-900 truncate">{userProfile.displayName}</p>
                          <p className="text-[11px] text-gray-400 truncate">{userProfile.email}</p>
                        </div>

                        {isAdmin && (
                          <button
                            onClick={() => {
                              setIsAccountMenuOpen(false);
                              onOpenAdmin();
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-bold text-pink-600 hover:bg-pink-50 rounded-xl transition-colors"
                          >
                            <Settings size={15} />
                            Painel Administrador
                          </button>
                        )}

                        <button
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            onOpenProfile();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 rounded-xl transition-colors"
                        >
                          <UserIcon size={15} />
                          Meu Perfil &amp; Senha
                        </button>

                        <button
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            onOpenOrders();
                          }}
                          className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 rounded-xl transition-colors"
                        >
                          <span className="flex items-center gap-2.5">
                            <History size={15} />
                            Minhas Compras Salvas
                          </span>
                          {clientConfirmedOrdersCount > 0 && (
                            <span className="bg-emerald-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full tabular-nums">
                              {clientConfirmedOrdersCount}
                            </span>
                          )}
                        </button>

                        <button
                          onClick={() => {
                            setIsAccountMenuOpen(false);
                            onLogout();
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                        >
                          <LogOut size={15} />
                          Sair da Conta
                        </button>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>
            )}

            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={onCartClick}
              className="relative p-2 bg-gray-900 text-white rounded-full hover:bg-black transition-all shadow-md shrink-0"
              id="cart-button"
              aria-label="Abrir carrinho"
            >
              <ShoppingCart size={15} />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-pink-500 text-white text-[8px] font-bold min-w-[16px] h-4 px-0.5 rounded-full flex items-center justify-center border border-white tabular-nums">
                  {cartCount}
                </span>
              )}
            </motion.button>
          </div>
        </div>
      </nav>

      <AnimatePresence>
        {isMobileSearchOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="xl:hidden bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-2"
          >
            <Search size={16} className="text-gray-400 shrink-0" />
            <input
              type="text"
              autoFocus
              placeholder="Buscar tema..."
              onChange={(e) => onSearch(e.target.value)}
              className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-xs outline-none focus:border-pink-300"
            />
            <button
              type="button"
              onClick={() => setIsMobileSearchOpen(false)}
              className="p-1.5 text-gray-400 hover:text-gray-700"
              aria-label="Fechar busca"
            >
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMenuOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[55] lg:hidden"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 left-0 h-full w-4/5 max-w-sm bg-white z-[60] p-8 lg:hidden shadow-2xl flex flex-col"
            >
              <div className="flex justify-between items-center mb-10">
                <span className="text-2xl font-display font-black uppercase">MENU</span>
                <button onClick={() => setIsMenuOpen(false)} className="p-2 hover:bg-gray-100 rounded-full">
                  <X size={24} />
                </button>
              </div>

              <div className="flex flex-col gap-6 flex-1">
                <a href="#catalogo" onClick={() => setIsMenuOpen(false)} className="text-lg font-bold uppercase tracking-tight hover:text-pink-500">
                  Nossos Temas
                </a>
                <a href="#como-funciona" onClick={() => setIsMenuOpen(false)} className="text-lg font-bold uppercase tracking-tight hover:text-pink-500">
                  Como Funciona
                </a>
                <a href="#depoimentos" onClick={() => setIsMenuOpen(false)} className="text-lg font-bold uppercase tracking-tight hover:text-pink-500">
                  Quem já Alugou
                </a>

                <div className="border-t border-gray-100 pt-6 flex flex-col gap-3">
                  {!userProfile ? (
                    <button
                      onClick={() => {
                        setIsMenuOpen(false);
                        onOpenAuth();
                      }}
                      className="w-full flex items-center justify-center gap-2 bg-black text-white py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest"
                    >
                      <UserIcon size={16} />
                      Entrar / Cadastrar
                    </button>
                  ) : (
                    <>
                      {isAdmin && (
                        <button
                          onClick={() => {
                            setIsMenuOpen(false);
                            if (pendingOrdersCount > 0 && onOpenAdminOrders) {
                              onOpenAdminOrders();
                            } else {
                              onOpenAdmin();
                            }
                          }}
                          className="w-full flex items-center justify-center gap-2 bg-pink-500 text-white py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest"
                        >
                          <Settings size={16} />
                          Painel Admin
                          {pendingOrdersCount > 0 && (
                            <span className="bg-white text-pink-600 px-2 py-0.5 rounded-full text-[10px] font-black tabular-nums">
                              {pendingOrdersCount}
                            </span>
                          )}
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenProfile();
                        }}
                        className="w-full flex items-center justify-center gap-2 bg-gray-100 text-gray-900 py-3.5 rounded-2xl text-xs font-bold uppercase tracking-wider"
                      >
                        <UserIcon size={16} />
                        Meu Perfil &amp; Senha
                      </button>
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          onOpenOrders();
                        }}
                        className="w-full flex items-center justify-center gap-2 bg-gray-100 text-gray-900 py-3.5 rounded-2xl text-xs font-bold uppercase tracking-wider"
                      >
                        <History size={16} />
                        Minhas Compras Salvas
                      </button>
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center justify-center gap-2 text-red-500 py-2.5 text-xs font-bold uppercase tracking-wider"
                      >
                        <LogOut size={16} />
                        Sair
                      </button>
                    </>
                  )}
                  <PWAInstallButton
                    variant="drawer"
                    storeName={storeName}
                    logoUrl={logoUrl}
                    pwaIconUrl={pwaIconUrl}
                    hasLogoUpdate={hasLogoUpdate}
                    isUpdatingLogo={isUpdatingLogo}
                    onTriggerLogoUpdate={onTriggerLogoUpdate}
                  />
                </div>
              </div>

              <div className="mt-auto pt-8 border-t border-gray-100 italic">
                <div className="flex justify-center gap-6 mb-6">
                  <a href={safeInstagramUrl} target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:text-pink-500 transition-colors">
                    <Instagram size={20} />
                  </a>
                  {safeEmail && (
                    <a href={`mailto:${safeEmail}`} className="text-gray-400 hover:text-black transition-colors">
                      <Mail size={20} />
                    </a>
                  )}
                </div>
                <p className="text-[9px] text-gray-400 uppercase tracking-widest font-bold text-center">
                  {storeName} - {storeSubtitle}
                </p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </header>
  );
}

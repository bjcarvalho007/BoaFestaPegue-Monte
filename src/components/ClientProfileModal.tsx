/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  User as UserIcon,
  Phone,
  MapPin,
  Lock,
  Mail,
  Trash2,
  Save,
  Check,
  AlertTriangle,
  KeyRound,
  Upload,
  ShieldCheck,
  History,
  Volume2,
  ArrowLeft,
} from 'lucide-react';
import { auth } from '../firebase';
import { NotificationSoundId, UserProfile } from '../types';
import { getImageUrl } from '../utils/image';
import {
  getUserPreferredSound,
  setUserPreferredSound,
  getNotificationSoundLabel,
} from '../utils/notificationSound';
import NotificationSoundPicker from './NotificationSoundPicker';
import DeviceNotificationToggle from './DeviceNotificationToggle';
import {
  updateCurrentUserProfileData,
  changeCurrentUserPassword,
  resetPasswordByEmail,
  sendCurrentUserVerificationEmail,
  deleteCurrentUserAccount,
  uploadKitImage,
} from '../services/firebaseService';

interface ClientProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile: UserProfile | null;
  storeDefaultSound?: NotificationSoundId;
  onProfileUpdated: (profile: UserProfile) => void;
  onAccountDeleted: () => void;
  onOpenOrders: () => void;
}

type ProfileTab = 'profile' | 'notifications' | 'security' | 'danger';

const TAB_TITLES: Record<ProfileTab, string> = {
  profile: 'Meus Dados',
  notifications: 'Som & Avisos',
  security: 'Senha & Login',
  danger: 'Excluir Conta',
};

export default function ClientProfileModal({
  isOpen,
  onClose,
  userProfile,
  storeDefaultSound = 'chime',
  onProfileUpdated,
  onAccountDeleted,
  onOpenOrders,
}: ClientProfileModalProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('profile');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [soundPref, setSoundPref] = useState<NotificationSoundId | 'auto'>(
    () => getUserPreferredSound() || 'auto'
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const firebaseUser = auth.currentUser;
  const providerIds = firebaseUser?.providerData.map((p) => p.providerId) || [];
  const hasPasswordProvider = providerIds.includes('password');
  const isEmailVerified = firebaseUser?.emailVerified ?? false;

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName || '');
      setPhone(userProfile.phone || '');
      setAddress(userProfile.address || '');
      setPhotoURL(userProfile.photoURL || '');
      if (userProfile.role !== 'admin' && activeTab === 'notifications') {
        setActiveTab('profile');
      }
    }
    if (isOpen) {
      setSoundPref(getUserPreferredSound() || 'auto');
    }
  }, [userProfile, isOpen, activeTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  if (!userProfile) return null;

  const navTabs: { id: ProfileTab; label: string; icon: typeof UserIcon }[] = [
    { id: 'profile', label: 'Meus Dados', icon: UserIcon },
    ...(userProfile.role === 'admin'
      ? [{ id: 'notifications' as ProfileTab, label: 'Som & Avisos', icon: Volume2 }]
      : []),
    { id: 'security', label: 'Senha & Login', icon: KeyRound },
    { id: 'danger', label: 'Excluir Conta', icon: Trash2 },
  ];

  const handlePhotoUpload = async (file: File) => {
    setIsUploadingPhoto(true);
    try {
      const url = await uploadKitImage(file, `avatar-${userProfile.uid}`);
      setPhotoURL(url);
      showFeedback('success', 'Foto carregada! Clique em Salvar Perfil.');
    } catch {
      showFeedback('error', 'Não foi possível carregar esta imagem.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setFeedback(null);
    try {
      const updated = await updateCurrentUserProfileData(
        { displayName, phone, address, photoURL },
        userProfile
      );
      onProfileUpdated(updated);
      showFeedback('success', 'Perfil atualizado com sucesso!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao atualizar perfil.';
      showFeedback('error', msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendVerification = async () => {
    setIsLoading(true);
    setFeedback(null);
    try {
      await sendCurrentUserVerificationEmail();
      showFeedback('success', 'E-mail de verificação enviado! Verifique sua caixa de entrada.');
    } catch {
      showFeedback('error', 'Não foi possível enviar o e-mail de verificação agora.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendPasswordResetEmail = async () => {
    if (!userProfile.email) return;
    setIsLoading(true);
    setFeedback(null);
    try {
      await resetPasswordByEmail(userProfile.email);
      showFeedback('success', `Link de redefinição de senha enviado para ${userProfile.email}.`);
    } catch {
      showFeedback('error', 'Não foi possível enviar o e-mail de redefinição.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 6) {
      showFeedback('error', 'A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showFeedback('error', 'As senhas digitadas não conferem.');
      return;
    }
    setIsLoading(true);
    try {
      await changeCurrentUserPassword(newPassword, currentPassword || undefined);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showFeedback('success', 'Senha alterada com sucesso!');
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      if (fbErr.code === 'auth/wrong-password' || fbErr.code === 'auth/invalid-credential') {
        showFeedback('error', 'Senha atual incorreta.');
      } else if (fbErr.code === 'auth/requires-password-reauth' || fbErr.code === 'auth/requires-recent-login') {
        showFeedback('error', 'Por segurança, informe sua senha atual ou confirme no pop-up do provedor.');
      } else {
        showFeedback('error', fbErr.message || 'Não foi possível alterar a senha.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (deleteConfirmText.trim().toUpperCase() !== 'EXCLUIR') {
      showFeedback('error', 'Digite EXCLUIR para confirmar a exclusão da sua conta.');
      return;
    }
    setIsLoading(true);
    try {
      await deleteCurrentUserAccount(deletePassword || undefined);
      onAccountDeleted();
      onClose();
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      if (fbErr.code === 'auth/wrong-password' || fbErr.code === 'auth/invalid-credential') {
        showFeedback('error', 'Senha incorreta para confirmar a exclusão.');
      } else if (fbErr.code === 'auth/requires-password-reauth' || fbErr.code === 'auth/requires-recent-login') {
        showFeedback('error', 'Confirme sua senha atual (ou entre novamente) para excluir a conta.');
      } else {
        showFeedback('error', fbErr.message || 'Não foi possível excluir a conta.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] bg-slate-50 flex flex-col lg:flex-row overflow-hidden"
        >
          {/* Left Workspace Sidebar (Desktop) */}
          <aside className="hidden lg:flex w-72 bg-white border-r border-slate-200 flex-col shrink-0">
            <div className="h-16 px-6 border-b border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-sm font-display font-black uppercase tracking-tight text-slate-900">
                  Meu Perfil
                </p>
                <p className="text-[11px] font-medium text-pink-600 inline-flex items-center gap-1">
                  <ShieldCheck size={12} />
                  {userProfile.role === 'admin' ? 'Conta Administrador' : 'Conta do Cliente'}
                </p>
              </div>
            </div>

            <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setFeedback(null);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                      active
                        ? tab.id === 'danger'
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon size={17} />
                    {tab.label}
                  </button>
                );
              })}

              <div className="pt-3 mt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOrders();
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-pink-600 hover:bg-pink-50 transition-colors whitespace-nowrap"
                >
                  <History size={17} />
                  Minhas Compras &amp; Reservas
                </button>
              </div>
            </nav>

            <div className="p-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center gap-3 px-2 py-1">
                {photoURL ? (
                  <img
                    src={getImageUrl(photoURL)}
                    alt={displayName || userProfile.displayName}
                    className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-pink-100 text-pink-600 flex items-center justify-center font-bold text-sm shrink-0">
                    {(displayName || userProfile.displayName || 'C').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {userProfile.displayName}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{userProfile.email}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-900 py-2.5 px-4 rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
              >
                <ArrowLeft size={15} />
                Voltar para a Loja
              </button>
            </div>
          </aside>

          {/* Main Full-Screen Canvas */}
          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            {/* Top Bar */}
            <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="lg:hidden p-2 hover:bg-slate-100 rounded-xl text-slate-700"
                  aria-label="Voltar para a loja"
                >
                  <ArrowLeft size={20} />
                </button>
                <div className="flex items-center gap-2 text-sm min-w-0">
                  <span className="text-slate-400 hidden sm:inline">Meu Perfil &amp; Segurança</span>
                  <span className="text-slate-300 hidden sm:inline">/</span>
                  <h2 className="font-display font-bold text-slate-900 truncate">
                    {TAB_TITLES[activeTab]}
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOrders();
                  }}
                  className="inline-flex items-center gap-1.5 bg-pink-50 hover:bg-pink-100 text-pink-700 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors"
                >
                  <History size={14} />
                  <span className="hidden sm:inline">Minhas Compras</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 hover:bg-slate-100 rounded-xl text-slate-500 transition-colors"
                  aria-label="Fechar"
                >
                  <X size={20} />
                </button>
              </div>
            </header>

            {/* Mobile Tabs Bar */}
            <div className="lg:hidden px-4 py-3 bg-white border-b border-slate-200 flex gap-2 overflow-x-auto no-scrollbar shrink-0">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setFeedback(null);
                    }}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                      active
                        ? tab.id === 'danger'
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Icon size={14} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {feedback && (
              <div className="px-4 sm:px-6 lg:px-8 pt-4 shrink-0">
                <div
                  className={`max-w-4xl mx-auto p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2.5 ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-red-50 text-red-600 border border-red-200'
                  }`}
                >
                  {feedback.type === 'success' ? <Check size={16} /> : <AlertTriangle size={16} />}
                  <span>{feedback.text}</span>
                </div>
              </div>
            )}

            {/* Main Scrollable Content */}
            <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="max-w-4xl mx-auto space-y-6">
                {activeTab === 'profile' && (
                  <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-6">
                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center gap-5">
                      {photoURL ? (
                        <img
                          src={getImageUrl(photoURL)}
                          alt={displayName}
                          className="w-20 h-20 rounded-full object-cover border-4 border-pink-50 shadow-md shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-20 h-20 rounded-full bg-pink-100 text-pink-600 flex items-center justify-center text-2xl font-black shrink-0">
                          {(displayName || 'C').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-pink-500 mb-1">
                          <ShieldCheck size={12} />
                          {userProfile.role === 'admin' ? 'Administrador' : 'Cliente Cadastrado'}
                        </span>
                        <p className="text-lg font-bold text-slate-900 truncate">{userProfile.displayName}</p>
                        <p className="text-xs text-slate-500 truncate">{userProfile.email}</p>
                        <div className="flex flex-wrap items-center gap-2 mt-3">
                          <label className="inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors">
                            <Upload size={13} />
                            {isUploadingPhoto ? 'Enviando...' : 'Alterar Foto'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={isUploadingPhoto}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) void handlePhotoUpload(file);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenOrders();
                            }}
                            className="inline-flex items-center gap-1.5 bg-pink-50 text-pink-600 hover:bg-pink-100 px-4 py-2 rounded-xl text-xs font-bold transition-colors"
                          >
                            <History size={13} />
                            Ver Minhas Compras
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-5">
                      <h3 className="text-sm font-bold text-slate-900 pb-3 border-b border-slate-100">
                        Informações Pessoais e Contato
                      </h3>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
                          Nome Completo
                        </label>
                        <div className="relative">
                          <UserIcon size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={displayName}
                            onChange={(e) => setDisplayName(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-11 pr-4 text-sm outline-none focus:border-pink-400"
                          />
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
                            WhatsApp / Telefone
                          </label>
                          <div className="relative">
                            <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="tel"
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="(63) 99999-9999"
                              className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-11 pr-4 text-sm outline-none focus:border-pink-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5">
                            Bairro / Cidade (para retirada ou entrega)
                          </label>
                          <div className="relative">
                            <MapPin size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="text"
                              value={address}
                              onChange={(e) => setAddress(e.target.value)}
                              placeholder="Ex: Centro, Araguaína - TO"
                              className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-11 pr-4 text-sm outline-none focus:border-pink-400"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-slate-600">
                          <Mail size={15} className="text-pink-500" />
                          <span>
                            E-mail:{' '}
                            <strong className={isEmailVerified ? 'text-emerald-600' : 'text-amber-600'}>
                              {isEmailVerified ? 'Verificado' : 'Pendente de verificação'}
                            </strong>
                          </span>
                        </div>
                        {!isEmailVerified && (
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => void handleSendVerification()}
                            className="text-pink-600 font-bold hover:underline"
                          >
                            Enviar e-mail de verificação
                          </button>
                        )}
                      </div>

                      <div className="pt-2 flex flex-col sm:flex-row gap-3">
                        <button
                          type="submit"
                          disabled={isLoading || isUploadingPhoto}
                          className="flex-1 bg-slate-900 hover:bg-slate-800 text-white py-3.5 px-6 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                        >
                          <Save size={15} />
                          {isLoading ? 'Salvando...' : 'Salvar Perfil'}
                        </button>
                        <button
                          type="button"
                          onClick={onClose}
                          className="sm:w-auto px-6 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs uppercase tracking-wider transition-colors"
                        >
                          Voltar para a Loja
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {activeTab === 'notifications' && userProfile.role === 'admin' && (
                  <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-5">
                    <DeviceNotificationToggle storeDefaultSound={storeDefaultSound} userProfile={userProfile} />

                    <div className="p-4 rounded-2xl bg-pink-50/70 border border-pink-100 space-y-1">
                      <p className="text-xs font-bold text-gray-900 flex items-center gap-2">
                        <Volume2 size={15} className="text-pink-500" />
                        Som das Notificações
                      </p>
                      <p className="text-[11px] text-gray-600 leading-relaxed">
                        Escolha qual toque você quer ouvir sempre que chegar um aviso do administrador, confirmação de pedido, atualização ou cancelamento.
                      </p>
                    </div>

                    <NotificationSoundPicker
                      value={soundPref}
                      allowAutoOption
                      storeDefaultSound={storeDefaultSound}
                      onChange={(next) => {
                        setSoundPref(next);
                        setUserPreferredSound(next === 'auto' ? null : next);
                        const label =
                          next === 'auto'
                            ? `Padrão da loja (${getNotificationSoundLabel(storeDefaultSound)})`
                            : getNotificationSoundLabel(next);
                        showFeedback('success', `Som de notificação atualizado: ${label}`);
                      }}
                    />
                  </div>
                )}

                {activeTab === 'security' && (
                  <div className="space-y-6">
                    <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        Métodos conectados nesta conta
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {providerIds.length > 0 ? (
                          providerIds.map((pid) => (
                            <span
                              key={pid}
                              className="px-3.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
                            >
                              {pid === 'google.com'
                                ? 'Google'
                                : pid === 'apple.com'
                                  ? 'Apple'
                                  : pid === 'password'
                                    ? 'E-mail e Senha'
                                    : pid}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-500">E-mail autenticado</span>
                        )}
                      </div>

                      <div className="p-4 rounded-2xl bg-pink-50/70 border border-pink-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-gray-900">Redefinir senha por e-mail</p>
                          <p className="text-[11px] text-gray-600">
                            Receba um link oficial de redefinição em {userProfile.email}.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={isLoading}
                          onClick={() => void handleSendPasswordResetEmail()}
                          className="shrink-0 bg-white hover:bg-pink-500 hover:text-white border border-pink-200 text-pink-600 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors"
                        >
                          Enviar Link
                        </button>
                      </div>
                    </div>

                    <form
                      onSubmit={(e) => void handleChangePassword(e)}
                      className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xs space-y-4"
                    >
                      <h4 className="text-xs font-black uppercase tracking-widest text-slate-500">
                        Alterar Senha Agora
                      </h4>

                      {hasPasswordProvider && (
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">
                            Senha Atual
                          </label>
                          <div className="relative">
                            <Lock size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                              type="password"
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              placeholder="Necessária se seu login for antigo"
                              className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 pl-11 pr-4 text-sm outline-none focus:border-pink-400"
                            />
                          </div>
                        </div>
                      )}

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">
                            Nova Senha
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="Mínimo 6 caracteres"
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm outline-none focus:border-pink-400"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1">
                            Confirmar Nova Senha
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Repita a nova senha"
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm outline-none focus:border-pink-400"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={isLoading}
                        className="w-full bg-slate-900 text-white py-3.5 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-slate-800 transition-all disabled:opacity-60"
                      >
                        {isLoading ? 'Atualizando...' : 'Atualizar Senha'}
                      </button>
                    </form>
                  </div>
                )}

                {activeTab === 'danger' && (
                  <form
                    onSubmit={(e) => void handleDeleteAccount(e)}
                    className="bg-white p-6 sm:p-8 rounded-3xl border border-red-200 shadow-xs space-y-5"
                  >
                    <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs space-y-1.5">
                      <p className="font-bold uppercase tracking-wider flex items-center gap-2">
                        <AlertTriangle size={15} />
                        Atenção: ação permanente
                      </p>
                      <p>
                        Ao excluir sua conta, seus dados de perfil, carrinho salvo e acesso de login serão removidos permanentemente.
                      </p>
                    </div>

                    {hasPasswordProvider && (
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">
                          Confirme sua Senha Atual
                        </label>
                        <input
                          type="password"
                          value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)}
                          placeholder="Digite sua senha"
                          className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm outline-none focus:border-red-400"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">
                        Digite <strong>EXCLUIR</strong> para confirmar
                      </label>
                      <input
                        type="text"
                        required
                        value={deleteConfirmText}
                        onChange={(e) => setDeleteConfirmText(e.target.value)}
                        placeholder="EXCLUIR"
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl py-3 px-4 text-sm outline-none focus:border-red-400"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full bg-red-600 hover:bg-red-700 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                    >
                      <Trash2 size={15} />
                      {isLoading ? 'Excluindo...' : 'Excluir Minha Conta Permanentemente'}
                    </button>
                  </form>
                )}
              </div>
            </main>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

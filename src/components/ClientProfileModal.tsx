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

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  if (!userProfile) return null;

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
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[94%] sm:w-full max-w-xl max-h-[90vh] bg-white rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl z-[101] flex flex-col overflow-hidden"
          >
            <div className="p-6 sm:p-7 border-b border-gray-100 flex items-center justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.25em] text-pink-500">
                  <ShieldCheck size={12} />
                  {userProfile.role === 'admin' ? 'Conta Administrador' : 'Conta do Cliente'}
                </span>
                <h3 className="text-xl sm:text-2xl font-display font-bold uppercase tracking-tight text-gray-900">
                  Meu Perfil & Segurança
                </h3>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                aria-label="Fechar"
              >
                <X size={22} />
              </button>
            </div>

            <div className="px-6 py-3 bg-gray-50 border-b border-gray-100 flex gap-2 overflow-x-auto no-scrollbar">
              {[
                { id: 'profile', label: 'Meus Dados', icon: UserIcon },
                ...(userProfile.role === 'admin'
                  ? [{ id: 'notifications', label: 'Som & Avisos', icon: Volume2 }]
                  : []),
                { id: 'security', label: 'Senha & Login', icon: KeyRound },
                { id: 'danger', label: 'Excluir Conta', icon: Trash2 },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id as ProfileTab);
                      setFeedback(null);
                    }}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                      active
                        ? tab.id === 'danger'
                          ? 'bg-red-600 text-white'
                          : 'bg-black text-white'
                        : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200/70'
                    }`}
                  >
                    <Icon size={14} />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {feedback && (
              <div
                className={`mx-6 mt-4 p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2.5 ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-600 border border-red-200'
                }`}
              >
                {feedback.type === 'success' ? <Check size={16} /> : <AlertTriangle size={16} />}
                <span>{feedback.text}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 sm:p-7">
              {activeTab === 'profile' && (
                <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-5">
                  <div className="flex items-center gap-4 bg-gray-50 p-4 rounded-2xl border border-gray-100">
                    {photoURL ? (
                      <img
                        src={getImageUrl(photoURL)}
                        alt={displayName}
                        className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-md shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-full bg-pink-100 text-pink-600 flex items-center justify-center text-xl font-black shrink-0">
                        {(displayName || 'C').charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-900 truncate">{userProfile.displayName}</p>
                      <p className="text-xs text-gray-500 truncate">{userProfile.email}</p>
                      <div className="flex flex-wrap items-center gap-2 mt-2">
                        <label className="inline-flex items-center gap-1.5 bg-white hover:bg-gray-100 border border-gray-200 px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer">
                          <Upload size={12} />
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
                          className="inline-flex items-center gap-1.5 bg-pink-50 text-pink-600 hover:bg-pink-100 px-3 py-1.5 rounded-xl text-[11px] font-bold"
                        >
                          <History size={12} />
                          Minhas Compras
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5">
                      Nome Completo
                    </label>
                    <div className="relative">
                      <UserIcon size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 pl-11 pr-4 text-sm outline-none focus:border-pink-300"
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5">
                        WhatsApp / Telefone
                      </label>
                      <div className="relative">
                        <Phone size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="(63) 99999-9999"
                          className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 pl-11 pr-4 text-sm outline-none focus:border-pink-300"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5">
                        Bairro / Cidade (para retirada)
                      </label>
                      <div className="relative">
                        <MapPin size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                          type="text"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Ex: Centro, Araguaína - TO"
                          className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 pl-11 pr-4 text-sm outline-none focus:border-pink-300"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-gray-600">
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

                  <button
                    type="submit"
                    disabled={isLoading || isUploadingPhoto}
                    className="w-full bg-black text-white py-3.5 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 hover:bg-gray-800 transition-all disabled:opacity-60"
                  >
                    <Save size={15} />
                    {isLoading ? 'Salvando...' : 'Salvar Perfil'}
                  </button>
                </form>
              )}

              {activeTab === 'notifications' && userProfile.role === 'admin' && (
                <div className="space-y-4">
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
                  <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                      Métodos conectados nesta conta
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {providerIds.length > 0 ? (
                        providerIds.map((pid) => (
                          <span
                            key={pid}
                            className="px-3 py-1 rounded-xl bg-white border border-gray-200 text-xs font-semibold text-gray-700"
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
                        <span className="text-xs text-gray-500">E-mail autenticado</span>
                      )}
                    </div>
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

                  <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4">
                    <h4 className="text-xs font-black uppercase tracking-widest text-gray-500">
                      Alterar Senha Agora
                    </h4>

                    {hasPasswordProvider && (
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">
                          Senha Atual
                        </label>
                        <div className="relative">
                          <Lock size={15} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                          <input
                            type="password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            placeholder="Necessária se seu login for antigo"
                            className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 pl-11 pr-4 text-sm outline-none focus:border-pink-300"
                          />
                        </div>
                      </div>
                    )}

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">
                          Nova Senha
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Mínimo 6 caracteres"
                          className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 px-4 text-sm outline-none focus:border-pink-300"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">
                          Confirmar Nova Senha
                        </label>
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repita a nova senha"
                          className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3 px-4 text-sm outline-none focus:border-pink-300"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full bg-black text-white py-3.5 rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-gray-800 transition-all disabled:opacity-60"
                    >
                      {isLoading ? 'Atualizando...' : 'Atualizar Senha'}
                    </button>
                  </form>
                </div>
              )}

              {activeTab === 'danger' && (
                <form onSubmit={(e) => void handleDeleteAccount(e)} className="space-y-4">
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
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                        Confirme sua Senha Atual
                      </label>
                      <input
                        type="password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Digite sua senha"
                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-3 px-4 text-sm outline-none focus:border-red-400"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-1">
                      Digite <strong>EXCLUIR</strong> para confirmar
                    </label>
                    <input
                      type="text"
                      required
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="EXCLUIR"
                      className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-3 px-4 text-sm outline-none focus:border-red-400"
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
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Mail,
  Lock,
  User as UserIcon,
  LogIn,
  UserPlus,
  AlertCircle,
  ShieldCheck,
  KeyRound,
  Copy,
  Check,
  ArrowLeft,
  ExternalLink,
} from 'lucide-react';
import {
  signInWithGoogle,
  signInWithApple,
  signInWithEmail,
  registerWithEmail,
  resetPasswordByEmail,
} from '../services/firebaseService';
import PWAInstallButton from './PWAInstallButton';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  subtitle?: string;
}

type AuthProviderContext = 'google' | 'apple' | 'email';

interface ParsedAuthError {
  message: string;
  code?: string;
  isUnauthorizedDomain?: boolean;
  suggestNewTab?: boolean;
}

function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function parseAuthError(err: unknown, provider: AuthProviderContext): ParsedAuthError {
  const fbErr = (err && typeof err === 'object' ? err : {}) as { code?: string; message?: string };
  const code = fbErr.code;
  const inIframe = isEmbeddedIframe();

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        suggestNewTab: inIframe && provider === 'google',
        message: inIframe && provider === 'google'
          ? 'A janela de login do Google foi fechada ou bloqueada na pré-visualização. Tente novamente ou abra o site em uma nova aba.'
          : 'A janela de login foi fechada antes de concluir.',
      };
    case 'auth/popup-blocked':
      return {
        code,
        suggestNewTab: inIframe,
        message: inIframe
          ? 'O navegador bloqueou o pop-up do Google dentro desta pré-visualização. Abra em uma nova aba ou permita pop-ups.'
          : 'O navegador bloqueou o pop-up de login. Permita pop-ups para este site e tente novamente.',
      };
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return {
        code,
        suggestNewTab: inIframe,
        message:
          'Este ambiente restringiu cookies/armazenamento do pop-up. Abra o site em uma nova aba para entrar com o Google.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        isUnauthorizedDomain: true,
        message:
          'Este domínio ainda não está liberado no Firebase Console (Authentication → Settings → Authorized domains).',
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          provider === 'google'
            ? 'O login com Google ainda não está ativado no Firebase Console (Authentication → Sign-in method → Google).'
            : 'Este provedor de login ainda não está ativado ou configurado corretamente no Firebase Console (Authentication → Sign-in method).',
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code,
        message:
          'Já existe uma conta com este e-mail usando outro método (Google, Apple ou E-mail/Senha). Entre usando o método original.',
      };
    case 'auth/missing-or-invalid-nonce':
    case 'auth/invalid-oauth-provider':
    case 'auth/internal-error':
      if (provider === 'apple') {
        return {
          code,
          message:
            'Falha de configuração do provedor Apple no Firebase (é necessário configurar Service ID / Team ID / Key no Apple Developer + Firebase Console).',
        };
      }
      return {
        code,
        suggestNewTab: inIframe,
        message: inIframe
          ? 'O login com Google foi bloqueado dentro desta pré-visualização (cookies ou pop-up restritos). Abra o site em uma nova aba para entrar normalmente.'
          : 'Erro temporário ao abrir o login do Google. Verifique se cookies/pop-ups estão liberados ou entre usando seu e-mail e senha.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: 'Falha de conexão com a internet ao tentar autenticar. Verifique sua rede e tente novamente.',
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { code, message: 'E-mail ou senha incorretos.' };
    case 'auth/email-already-in-use':
      return { code, message: 'Já existe uma conta cadastrada com este e-mail.' };
    case 'auth/weak-password':
      return { code, message: 'A senha deve ter pelo menos 6 caracteres.' };
    case 'auth/invalid-email':
      return { code, message: 'Informe um endereço de e-mail válido.' };
    case 'auth/too-many-requests':
      return { code, message: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.' };
    default:
      return {
        code,
        suggestNewTab: inIframe && provider === 'google',
        message: fbErr.message || 'Não foi possível concluir o acesso. Tente novamente.',
      };
  }
}

export default function AuthModal({ isOpen, onClose, onSuccess, subtitle }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorInfo, setErrorInfo] = useState<ParsedAuthError | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const currentHostname = typeof window !== 'undefined' ? window.location.hostname : '';

  const handleCopyDomain = () => {
    if (!currentHostname || !navigator.clipboard) return;
    void navigator.clipboard.writeText(currentHostname).then(() => {
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2500);
    });
  };

  const handleGoogleLogin = async () => {
    setErrorInfo(null);
    setIsLoading(true);
    try {
      const flow = await signInWithGoogle();
      if (flow === 'popup') {
        onSuccess?.();
        onClose();
      }
    } catch (err: unknown) {
      setErrorInfo(parseAuthError(err, 'google'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAppleLogin = async () => {
    setErrorInfo(null);
    setIsLoading(true);
    try {
      await signInWithApple();
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      setErrorInfo(parseAuthError(err, 'apple'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorInfo(null);
    setResetSent(false);
    setIsLoading(true);
    try {
      if (mode === 'reset') {
        await resetPasswordByEmail(email);
        setResetSent(true);
        return;
      }
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(name, email, password);
      }
      setName('');
      setEmail('');
      setPassword('');
      onSuccess?.();
      onClose();
    } catch (err: unknown) {
      setErrorInfo(parseAuthError(err, 'email'));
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
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[92%] sm:w-full max-w-md bg-white rounded-[2rem] sm:rounded-[2.5rem] shadow-2xl z-[101] overflow-hidden max-h-[92vh] overflow-y-auto"
          >
            <div className="p-7 sm:p-8">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.25em] text-pink-500 mb-1">
                    <ShieldCheck size={13} />
                    MEU AMBIENTE
                  </span>
                  <h3 className="text-2xl font-display font-bold uppercase tracking-tight text-gray-900">
                    {mode === 'login'
                      ? 'Entrar na Conta'
                      : mode === 'register'
                        ? 'Criar Conta'
                        : 'Recuperar Senha'}
                  </h3>
                  <p className="text-xs text-gray-500 mt-1">
                    {mode === 'reset'
                      ? 'Enviaremos um link para você redefinir sua senha.'
                      : subtitle || 'Salve suas reservas para comprar novamente quando quiser.'}
                  </p>
                </div>
                <button
                  onClick={onClose}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                  aria-label="Fechar"
                >
                  <X size={20} />
                </button>
              </div>

              {errorInfo && (
                <div className="mb-5 p-3.5 rounded-2xl bg-red-50 border border-red-100 text-red-700 text-xs space-y-2">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-500" />
                    <div className="space-y-1">
                      <p className="font-medium leading-relaxed">{errorInfo.message}</p>
                      {errorInfo.code && (
                        <p className="text-[10px] font-mono text-red-500/80">
                          Código: {errorInfo.code}
                        </p>
                      )}
                    </div>
                  </div>
                  {errorInfo.isUnauthorizedDomain && currentHostname && (
                    <div className="bg-white/80 border border-red-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-gray-800 truncate">
                        {currentHostname}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyDomain}
                        className="shrink-0 inline-flex items-center gap-1 bg-red-600 text-white px-2.5 py-1 rounded-lg text-[10px] font-bold"
                      >
                        {copiedDomain ? <Check size={11} /> : <Copy size={11} />}
                        {copiedDomain ? 'Copiado' : 'Copiar domínio'}
                      </button>
                    </div>
                  )}
                  {errorInfo.suggestNewTab && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-xl text-[11px] font-bold transition-colors"
                    >
                      <ExternalLink size={13} />
                      Abrir em Nova Aba para Entrar com Google
                    </a>
                  )}
                </div>
              )}

              {resetSent && (
                <div className="mb-5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                  E-mail de redefinição enviado! Verifique sua caixa de entrada e a pasta de spam.
                </div>
              )}

              {mode !== 'reset' && (
                <>
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => void handleGoogleLogin()}
                      className="w-full flex items-center justify-center gap-3 bg-white border border-gray-200 hover:border-gray-300 hover:bg-gray-50 text-gray-800 font-semibold text-sm py-3.5 px-4 rounded-2xl transition-all shadow-sm active:scale-[0.99] disabled:opacity-60"
                    >
                      <svg className="w-5 h-5" viewBox="0 0 48 48" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                        />
                        <path
                          fill="#4285F4"
                          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                        />
                        <path
                          fill="#34A853"
                          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                        />
                      </svg>
                      Continuar com Google
                    </button>

                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => void handleAppleLogin()}
                      className="w-full flex items-center justify-center gap-3 bg-gray-950 hover:bg-gray-800 text-white font-semibold text-sm py-3.5 px-4 rounded-2xl transition-all shadow-sm active:scale-[0.99] disabled:opacity-60"
                    >
                      <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                      </svg>
                      Continuar com Apple
                    </button>
                  </div>

                  <div className="relative my-6 flex items-center justify-center">
                    <div className="border-t border-gray-100 w-full" />
                    <span className="bg-white px-3 text-[10px] font-bold uppercase tracking-widest text-gray-400 shrink-0">
                      ou com seu e-mail
                    </span>
                    <div className="border-t border-gray-100 w-full" />
                  </div>

                  <div className="grid grid-cols-2 bg-gray-100 p-1 rounded-2xl mb-5">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorInfo(null);
                      }}
                      className={`py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                        mode === 'login' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                      }`}
                    >
                      Entrar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('register');
                        setErrorInfo(null);
                      }}
                      className={`py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                        mode === 'register' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'
                      }`}
                    >
                      Criar Conta
                    </button>
                  </div>
                </>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5">
                      Seu Nome
                    </label>
                    <div className="relative">
                      <UserIcon size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Ex: Maria Clara"
                        className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3.5 pl-11 pr-4 text-sm focus:ring-2 focus:ring-pink-500/20 outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1.5">
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seu@email.com"
                      className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3.5 pl-11 pr-4 text-sm focus:ring-2 focus:ring-pink-500/20 outline-none"
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400">
                        Senha
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setErrorInfo(null);
                            setResetSent(false);
                          }}
                          className="text-[11px] font-semibold text-pink-500 hover:text-pink-600"
                        >
                          Esqueci minha senha
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-3.5 pl-11 pr-4 text-sm focus:ring-2 focus:ring-pink-500/20 outline-none"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full bg-black text-white py-4 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2.5 hover:bg-gray-800 transition-all active:scale-95 shadow-xl shadow-gray-200 disabled:opacity-60"
                >
                  {mode === 'login' ? (
                    <LogIn size={16} />
                  ) : mode === 'register' ? (
                    <UserPlus size={16} />
                  ) : (
                    <KeyRound size={16} />
                  )}
                  {isLoading
                    ? 'Aguarde...'
                    : mode === 'login'
                      ? 'Entrar'
                      : mode === 'register'
                        ? 'Criar Minha Conta'
                        : 'Enviar Link de Redefinição'}
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorInfo(null);
                      setResetSent(false);
                    }}
                    className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-gray-500 hover:text-black pt-1"
                  >
                    <ArrowLeft size={14} />
                    Voltar para o login
                  </button>
                )}
              </form>

              <PWAInstallButton variant="auth" />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

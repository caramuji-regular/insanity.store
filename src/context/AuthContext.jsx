import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { account } from '../services/account';

// Login real com o Supabase Auth (clientes e administradores).
//
// O que aparece aqui serve só para a tela: quem decide o acesso é o banco.
// Pedidos, clientes e o catálogo só aceitam escrita de admin quando a sessão
// tem papel admin E verificação em duas etapas (aal2), conferido pelo RLS.

const AuthCtx = createContext(null);

// role: a conta tem acesso ao painel (dono ou funcionário). staff: papel já verificado
// pelo banco nesta sessão ('admin' = dono, 'catalogo' = funcionário do catálogo).
const ADMIN_NONE = { checked: false, role: false, verified: false, staff: null, aal: null };

/** Mensagens simples para os erros mais comuns do Auth. */
export function authMessage(error) {
  if (!error) return '';
  const code = error.code || '';
  const map = {
    invalid_credentials: 'E-mail ou senha incorretos.',
    email_not_confirmed: 'Confirme seu e-mail antes de entrar: abra o link que enviamos.',
    weak_password: 'Senha fraca. Use pelo menos 8 caracteres, com letras e números.',
    same_password: 'A nova senha precisa ser diferente da atual.',
    over_email_send_rate_limit: 'Muitos e-mails enviados. Aguarde alguns minutos e tente de novo.',
    over_request_rate_limit: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
    mfa_verification_failed: 'Código incorreto ou expirado. Confira o app e tente de novo.',
    mfa_verification_rejected: 'Código incorreto ou expirado. Confira o app e tente de novo.',
    mfa_challenge_expired: 'O código expirou. Tente de novo.',
    mfa_ip_address_mismatch: 'Sua conexão mudou durante a verificação (comum no 4G). Tente de novo.',
    mfa_totp_enroll_not_enabled: 'A verificação em duas etapas está desativada no Supabase (Authentication → MFA).',
    mfa_totp_verify_not_enabled: 'A verificação em duas etapas está desativada no Supabase (Authentication → MFA).',
    too_many_enrolled_mfa_factors: 'Muitos apps cadastrados nesta conta. Peça para remover os antigos no Supabase.',
    insufficient_aal: 'Confirme o código do app autenticador para continuar.',
    email_address_not_authorized: 'O envio de e-mails da loja ainda não está configurado. Tente mais tarde.',
    user_banned: 'Esta conta está bloqueada.',
    reauthentication_needed: 'Por segurança, saia e entre de novo antes de trocar a senha.',
    session_not_found: 'Sua sessão expirou. Entre de novo.',
    signup_disabled: 'Novos cadastros estão desativados no momento.',
    email_address_invalid: 'E-mail inválido.',
  };
  if (map[code]) return map[code];
  if (error.name === 'AuthRetryableFetchError' || /fetch/i.test(error.message || '')) {
    return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
  }
  console.error('[auth]', error);
  return 'Não foi possível concluir. Tente de novo em instantes.';
}

const fail = (error) => { throw Object.assign(new Error(authMessage(error)), { cause: error }); };

/** Senha: mínimo 8 caracteres, com letras e números (mesma regra a configurar no Supabase). */
export const passwordProblem = (p) =>
  p.length < 8 ? 'Use pelo menos 8 caracteres.' : !/[A-Za-z]/.test(p) || !/\d/.test(p) ? 'Use letras e números.' : '';

const site = () => window.location.origin;

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = ainda carregando
  const [profile, setProfile] = useState(null);
  const [admin, setAdmin] = useState(ADMIN_NONE);
  const [recovery, setRecovery] = useState(false);

  // Sessão: lida do navegador e acompanhada (login, logout, renovação, MFA).
  useEffect(() => {
    if (!supabase) { setSession(null); return undefined; }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      // Nada de chamadas ao Supabase aqui dentro (recomendação da biblioteca): só estado.
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') setRecovery(false);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const user = session?.user || null;
  const uid = user?.id;

  const refreshProfile = useCallback(async () => {
    if (!uid) { setProfile(null); return null; }
    const p = await account.getProfile(uid);
    setProfile(p);
    return p;
  }, [uid]);

  useEffect(() => {
    setProfile(null);
    if (uid) refreshProfile().catch(() => { /* a tela de conta mostra o erro ao recarregar */ });
  }, [uid, refreshProfile]);

  // Papel admin e nível da sessão. O "verificado" vem do próprio banco (is_admin()).
  const token = session?.access_token;
  const checkAdmin = useCallback(async () => {
    if (!uid) { setAdmin({ ...ADMIN_NONE, checked: true }); return; }
    const [{ data: roles, error }, { data: level }] = await Promise.all([
      supabase.from('user_roles').select('role').eq('user_id', uid),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    if (error) console.error('[auth] papéis:', error);
    const role = (roles || []).some((r) => r.role === 'admin' || r.role === 'catalogo');
    let staff = null;
    if (role && level?.currentLevel === 'aal2') {
      const { data } = await supabase.rpc('staff_role');
      staff = data === 'admin' || data === 'catalogo' ? data : null;
    }
    setAdmin({ checked: true, role, verified: !!staff, staff, aal: level?.currentLevel || null });
  }, [uid]);

  useEffect(() => {
    if (session === undefined) return;
    setAdmin((a) => ({ ...a, checked: false }));
    checkAdmin().catch((e) => { console.error('[auth] admin:', e); setAdmin({ ...ADMIN_NONE, checked: true }); });
  }, [session, token, checkAdmin]);

  const value = useMemo(() => {
    const mfaFactors = async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) fail(error);
      return { verified: data.totp || [], all: data.all || [] };
    };
    const name = profile?.name || user?.user_metadata?.full_name || '';
    return {
      ready: session !== undefined,
      user,
      email: user?.email || '',
      profile,
      setProfile,
      refreshProfile,
      firstName: name.trim().split(/\s+/)[0] || '',
      // Dados para preencher o checkout.
      customer: user ? {
        name, email: user.email, phone: profile?.phone || '', birthDate: profile?.birthDate || '',
      } : null,
      recovery,

      async signUp({ name, email, password, privacy, marketing }) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            // O banco grava o perfil e os consentimentos (com a data do servidor).
            data: { full_name: name.trim(), privacy_accepted: !!privacy, marketing_opt_in: !!marketing },
            emailRedirectTo: `${site()}/conta`,
          },
        });
        if (error) fail(error);
        return { needsConfirmation: !data.session };
      },

      async signIn(email, password) {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) fail(error);
      },

      async signOut() {
        const { error } = await supabase.auth.signOut();
        if (error) console.error('[auth] sair:', error);
        setSession(null);
      },

      async requestPasswordReset(email) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${site()}/redefinir-senha` });
        // E-mail inexistente não gera erro (não revela quem tem conta); só falhas reais aparecem.
        if (error) fail(error);
      },

      async updatePassword(password) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) fail(error);
        setRecovery(false);
      },

      // ── Administrador ──
      admin,
      // Dono (tudo) e equipe (dono ou funcionário do catálogo), conferidos no banco.
      isAdmin: admin.staff === 'admin',
      isStaff: !!admin.staff,
      staffRole: admin.staff,
      recheckAdmin: checkAdmin,

      mfaFactors,

      /** Novo app autenticador: devolve o QR code e a chave para digitar à mão. */
      async mfaEnroll() {
        const { all } = await mfaFactors();
        // Tentativas anteriores não concluídas atrapalham um novo cadastro.
        for (const f of all.filter((f) => f.factor_type === 'totp' && f.status !== 'verified')) {
          await supabase.auth.mfa.unenroll({ factorId: f.id });
        }
        const { data, error } = await supabase.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: `Painel Insanity ${new Date().toISOString().slice(0, 16)}`,
          issuer: 'Insanity Store',
        });
        if (error) fail(error);
        return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
      },

      async mfaVerify(factorId, code) {
        const verify = () => supabase.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\D/g, '') });
        let { error } = await verify();
        // Celular no 4G pode trocar de IP entre o pedido do desafio e a confirmação: tenta de novo uma vez.
        if (error?.code === 'mfa_ip_address_mismatch') ({ error } = await verify());
        if (error) fail(error);
      },
    };
  }, [session, user, profile, refreshProfile, recovery, admin, checkAdmin]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);

/** Destino depois do login: só caminhos internos (evita redirecionar para outro site). */
export const safeNext = (v, fallback = '/conta') =>
  typeof v === 'string' && v.startsWith('/') && !v.startsWith('//') && !v.startsWith('/\\') ? v : fallback;

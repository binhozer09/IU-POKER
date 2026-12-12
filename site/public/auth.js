(() => {
  'use strict';
  const SUPABASE_URL = 'https://mgpiqfdqnwbyhtrifuqz.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_kIKgnU2sbrowHop7LTGQeQ_OXQ5y55Q';
  const SESSION_KEY = 'iuPokerAuthSession';
  const $ = (id) => document.getElementById(id);
  let session = null;
  let busy = false;

  function saveSession(value) {
    session = value;
    try {
      if (value) sessionStorage.setItem(SESSION_KEY, JSON.stringify(value));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (_) {}
  }
  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      session = raw ? JSON.parse(raw) : null;
    } catch (_) { session = null; }
  }
  async function api(path, options = {}, token) {
    const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (token) headers.Authorization = 'Bearer ' + token;
    const response = await fetch(SUPABASE_URL + path, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.msg || data.message || data.error_description || data.error || 'Não foi possível concluir a solicitação.');
    return data;
  }
  async function currentUser() {
    if (!session || !session.access_token) return null;
    if (session.expires_at && Date.now() > session.expires_at - 60000 && session.refresh_token) {
      const refreshed = await api('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      saveSession({ ...refreshed, expires_at: Date.now() + (refreshed.expires_in || 3600) * 1000 });
    }
    return api('/auth/v1/user', { method: 'GET' }, session.access_token);
  }
  function message(text, error = false) {
    const el = $('iu-auth-message');
    if (!el) return;
    el.textContent = text;
    el.style.color = error ? '#ff9b9b' : '#b8f3d2';
  }
  function setBusy(value) {
    busy = value;
    document.querySelectorAll('[data-iu-auth-submit]').forEach(b => {
      b.disabled = value;
      b.style.opacity = value ? '.6' : '1';
    });
  }
  function showSignedOut() {
    const signed = $('iu-auth-signed');
    const form = $('iu-auth-form');
    if (signed) signed.hidden = true;
    if (form) form.hidden = false;
    const id = $('profile-user-id');
    if (id) id.textContent = 'Entre ou crie sua conta';
    const wallet = document.querySelector('.profile-wallet');
    if (wallet) wallet.textContent = 'Carteira: aguardando autenticação';
  }
  function showSignedIn(user) {
    const signed = $('iu-auth-signed');
    const form = $('iu-auth-form');
    if (form) form.hidden = true;
    if (signed) signed.hidden = false;
    const label = $('iu-auth-user');
    if (label) label.textContent = user.user_metadata?.full_name || user.email || 'Conta IU POKER';
    const id = $('profile-user-id');
    if (id) id.textContent = user.id;
    const wallet = document.querySelector('.profile-wallet');
    if (wallet) wallet.textContent = 'Carteira: conta autenticada';
  }
  async function refreshUI() {
    try {
      const user = await currentUser();
      if (user) showSignedIn(user);
      else { saveSession(null); showSignedOut(); }
    } catch (e) {
      saveSession(null);
      showSignedOut();
      message('Sua sessão expirou. Entre novamente.', true);
    }
  }
  async function signUp() {
    if (busy) return;
    const full_name = ($('iu-auth-name')?.value || '').trim();
    const phone = ($('iu-auth-phone')?.value || '').trim();
    const email = ($('iu-auth-email')?.value || '').trim().toLowerCase();
    const password = $('iu-auth-password')?.value || '';
    if (full_name.length < 2) return message('Informe seu nome completo.', true);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return message('Informe um e-mail válido.', true);
    if (password.length < 8) return message('A senha precisa ter pelo menos 8 caracteres.', true);
    setBusy(true);
    try {
      const result = await api('/auth/v1/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password, data: { full_name, phone } })
      });
      if (result.access_token) {
        saveSession({ ...result, expires_at: Date.now() + (result.expires_in || 3600) * 1000 });
        showSignedIn(result.user);
        message('Conta criada e conectada ao IU POKER.');
      } else {
        message('Cadastro recebido. Confirme seu e-mail para depois entrar.');
      }
    } catch (e) { message(e.message, true); }
    finally { setBusy(false); }
  }
  async function signIn() {
    if (busy) return;
    const email = ($('iu-auth-email')?.value || '').trim().toLowerCase();
    const password = $('iu-auth-password')?.value || '';
    if (!email || !password) return message('Informe e-mail e senha.', true);
    setBusy(true);
    try {
      const result = await api('/auth/v1/token?grant_type=password', {
        method: 'POST', body: JSON.stringify({ email, password })
      });
      saveSession({ ...result, expires_at: Date.now() + (result.expires_in || 3600) * 1000 });
      showSignedIn(result.user);
      message('Login realizado.');
    } catch (e) { message(e.message, true); }
    finally { setBusy(false); }
  }
  async function signOut() {
    if (!session?.access_token) return;
    setBusy(true);
    try { await api('/auth/v1/logout', { method: 'POST' }, session.access_token); }
    catch (_) {}
    saveSession(null);
    showSignedOut();
    message('Você saiu da sua conta.');
    setBusy(false);
  }
  document.addEventListener('DOMContentLoaded', () => {
    $('iu-auth-signup')?.addEventListener('click', signUp);
    $('iu-auth-login')?.addEventListener('click', signIn);
    $('iu-auth-logout')?.addEventListener('click', signOut);
    loadSession();
    refreshUI();
  });
  window.IUPokerAuth = {
    getAccessToken: () => session?.access_token || null,
    getUser: async () => currentUser(),
    refresh: refreshUI
  };
})();
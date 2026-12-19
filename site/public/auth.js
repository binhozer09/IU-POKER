(() => {
  'use strict';
  const SUPABASE_URL = 'https://qbwsaahlkovrejwliefv.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_IUeH0RsYhkHpsBflAPo1WQ_1VVPbsAK';
  const SESSION_KEY = 'iuPokerAuthSession';
  const $ = (id) => document.getElementById(id);
  let session = null;
  let busy = false;
  let depositMonitorTimer = null;
  let depositMonitorChannel = null;
  let depositMonitorClient = null;
  let activeDeposit = null;
  let depositPaymentTab = null;

  let cpfSaved = false;
  let profileCpfValue = '';
  let profileCpfVisible = false;
  function renderProfileCpf() {
    const value = $('profile-user-cpf');
    const button = $('profile-cpf-toggle');
    if (value) value.textContent = profileCpfVisible && profileCpfValue ? profileCpfValue : '•••.•••.•••-••';
    if (button) {
      button.setAttribute('aria-label', profileCpfVisible ? 'Ocultar CPF' : 'Mostrar CPF');
      button.setAttribute('aria-pressed', String(profileCpfVisible));
      button.title = profileCpfVisible ? 'Ocultar CPF' : 'Mostrar CPF';
    }
  }
  window.toggleProfileCpfVisibility = function() {
    profileCpfVisible = !profileCpfVisible;
    renderProfileCpf();
  };

  function saveSession(value, remember = false) {
    session = value;
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(SESSION_KEY);
      if (value) (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(value));
      window.iuPokerRememberSession = !!(value && remember);
    } catch (_) {}
  }
  function loadSession() {
    try {
      const persistent = localStorage.getItem(SESSION_KEY);
      const temporary = sessionStorage.getItem(SESSION_KEY);
      const raw = persistent || temporary;
      session = raw ? JSON.parse(raw) : null;
      window.iuPokerRememberSession = !!persistent;
    } catch (_) { session = null; window.iuPokerRememberSession = false; }
  }
  function showAuthPanel(panel) {
    ['iu-auth-choice', 'iu-auth-register', 'iu-auth-login-panel'].forEach(id => {
      const el = $(id);
      if (el) el.hidden = id !== panel;
    });
    message('');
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
      saveSession({ ...refreshed, expires_at: Date.now() + (refreshed.expires_in || 3600) * 1000 }, !!window.iuPokerRememberSession);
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
  function validCPF(value) {
    const cpf = String(value || '').replace(/\D/g, '');
    if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
    for (let digit = 9; digit <= 10; digit++) {
      let sum = 0;
      for (let i = 0; i < digit; i++) sum += Number(cpf[i]) * (digit + 1 - i);
      const check = (sum * 10) % 11;
      if ((check === 10 ? 0 : check) !== Number(cpf[digit])) return false;
    }
    return true;
  }
  function formatCPF(cpf) {
    const digits = String(cpf || '').replace(/\D/g, '');
    return digits.length === 11 ? digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : '';
  }
  async function refreshIdentity() {
    if (!session?.access_token) return false;
    try {
      const response = await fetch(SUPABASE_URL + '/functions/v1/iu-user-cpf', {
        method: 'GET',
        headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token }
      });
      const data = await response.json().catch(() => ({}));
      cpfSaved = !!(response.ok && data.hasCpf);
      const status = $('iu-identity-status');
      const withdrawCpf = $('iu-withdraw-cpf');
      const formattedCpf = formatCPF(data.cpf || '');
      profileCpfValue = cpfSaved ? formattedCpf : '';
      profileCpfVisible = false;
      renderProfileCpf();
      if (withdrawCpf) withdrawCpf.textContent = cpfSaved && formattedCpf
        ? formattedCpf
        : 'CPF cadastrado não disponível para exibição.';
      if (status) status.textContent = cpfSaved
        ? 'CPF cadastrado · será usado automaticamente em depósitos e saques Pix.'
        : 'CPF não localizado no cadastro. Procure o suporte para regularizar sua conta.';
      const panel = $('iu-identity-panel');
      if (panel) panel.hidden = true;
      return cpfSaved;
    } catch (_) {
      cpfSaved = false;
      profileCpfValue = '';
      profileCpfVisible = false;
      renderProfileCpf();
      const panel = $('iu-identity-panel');
      if (panel) panel.hidden = true;
      const withdrawCpf = $('iu-withdraw-cpf');
      if (withdrawCpf) withdrawCpf.textContent = 'Não foi possível consultar o CPF cadastrado.';
      const status = $('iu-identity-status');
      if (status) status.textContent = 'Não foi possível verificar o CPF agora. Tente novamente.';
      return false;
    }
  }

  let withdrawalHistoryClient = null;
  let withdrawalHistoryChannel = null;
  let withdrawalHistoryPoll = null;
  let withdrawalHistoryBusy = false;
  function withdrawalHistoryClientForSession() {
    if (!window.supabase?.createClient || !session?.access_token) return null;
    if (!withdrawalHistoryClient) {
      withdrawalHistoryClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
    }
    withdrawalHistoryClient.realtime.setAuth(session.access_token);
    return withdrawalHistoryClient;
  }
  function renderWithdrawalHistory(rows) {
    const list = $('iu-withdraw-history-list');
    if (!list) return;
    if (!Array.isArray(rows) || !rows.length) {
      list.innerHTML = '<p class="iu-withdraw-history-empty">Nenhum saque registrado até agora.</p>';
      return;
    }
    list.replaceChildren();
    rows.forEach(row => {
      const status = String(row.status || '').toUpperCase();
      const done = status === 'DONE';
      const failed = status === 'FAILED' || status === 'CANCELLED';
      const item = document.createElement('div');
      item.className = 'iu-withdraw-history-item ' + (done ? 'done' : failed ? 'failed' : 'pending');
      const mark = document.createElement('span');
      mark.className = 'iu-withdraw-history-mark';
      mark.textContent = done ? '✓' : failed ? '×' : '…';
      const copy = document.createElement('span');
      copy.className = 'iu-withdraw-history-copy';
      const title = document.createElement('strong');
      const amount = Number(row.amount || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      title.textContent = done ? 'Saque de ' + amount + ' realizado com sucesso' : failed ? 'Saque de ' + amount + ' não realizado' : 'Saque de ' + amount + ' em processamento';
      const date = document.createElement('small');
      const stamp = row.completed_at || row.updated_at || row.created_at;
      date.textContent = stamp ? new Date(stamp).toLocaleString('pt-BR') : '';
      copy.append(title, date);
      item.append(mark, copy);
      list.append(item);
    });
  }
  async function refreshWithdrawalHistory() {
    if (!session?.access_token || withdrawalHistoryBusy) return;
    withdrawalHistoryBusy = true;
    try {
      const user = await currentUser();
      if (!user || !session?.access_token) return;
      const rows = await api('/rest/v1/iu_wallet_withdrawals?select=id,amount,status,created_at,updated_at,completed_at&user_id=eq.' + encodeURIComponent(user.id) + '&order=created_at.desc&limit=50', {
        method: 'GET', headers: { 'Cache-Control': 'no-cache' }
      }, session.access_token);
      renderWithdrawalHistory(rows);
    } catch (error) {
      const list = $('iu-withdraw-history-list');
      if (list) list.textContent = 'Não foi possível carregar o registro agora. Tente novamente.';
      console.warn('[IU POKER] Histórico de saques:', error.message || error);
    } finally {
      withdrawalHistoryBusy = false;
    }
  }
  function startWithdrawalHistoryUpdates(userId) {
    stopWithdrawalHistoryUpdates();
    const client = withdrawalHistoryClientForSession();
    if (client) {
      withdrawalHistoryChannel = client.channel('iu-withdraw-history-' + userId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'iu_wallet_withdrawals', filter: 'user_id=eq.' + userId }, () => refreshWithdrawalHistory())
        .subscribe();
    }
    // Fallback and reconciliation in case Realtime is temporarily disconnected.
    withdrawalHistoryPoll = setInterval(() => {
      if (!document.hidden && $('iu-withdraw-history-modal') && !$('iu-withdraw-history-modal').hidden) refreshWithdrawalHistory();
    }, 5000);
  }
  function stopWithdrawalHistoryUpdates() {
    if (withdrawalHistoryPoll) clearInterval(withdrawalHistoryPoll);
    withdrawalHistoryPoll = null;
    if (withdrawalHistoryChannel && withdrawalHistoryClient) withdrawalHistoryClient.removeChannel(withdrawalHistoryChannel);
    withdrawalHistoryChannel = null;
  }
  async function openWithdrawalHistory() {
    if (!session?.access_token) return message('Entre na sua conta para consultar seus saques.', true);
    const modal = $('iu-withdraw-history-modal');
    if (!modal) return;
    modal.hidden = false;
    await refreshWithdrawalHistory();
    const user = await currentUser();
    if (user) startWithdrawalHistoryUpdates(user.id);
  }
  function closeWithdrawalHistory() {
    const modal = $('iu-withdraw-history-modal');
    if (modal) modal.hidden = true;
    stopWithdrawalHistoryUpdates();
  }

  async function requestWithdrawal() {
    if (busy) return;
    const status = $('iu-withdraw-status');
    try {
      const user = await currentUser();
      if (!user || !session?.access_token) return message('Entre na sua conta antes de solicitar um saque.', true);
      if (!await refreshIdentity()) return message('CPF não localizado no cadastro. Procure o suporte para regularizar sua conta.', true);
      const amount = Number($('iu-withdraw-amount')?.value);
      if (!Number.isFinite(amount) || amount <= 0) return message('Informe um valor válido para saque.', true);
      setBusy(true);
      if (status) status.textContent = 'Validando saldo e enviando solicitação segura...';
      const response = await fetch(SUPABASE_URL + '/functions/v1/asaas-withdraw-pix', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || (!data.success && data.status !== 'PROCESSING')) throw new Error(data.error || data.message || 'Não foi possível solicitar o saque.');
      if (status) status.textContent = '';
      message('Solicitação de saque recebida. O registro será atualizado quando houver confirmação.');
      await refreshWithdrawalHistory();
      await refreshWallet(user);
      await refreshWithdrawalStatus(user);
      if ($('iu-withdraw-amount')) $('iu-withdraw-amount').value = '';
    } catch (e) {
      let msg = e.message || 'Falha ao solicitar saque.';
      if (msg === 'Saque não autorizado.') {
        const rollover = await refreshRolloverStatus({ show: true });
        if (rollover && !rollover.complete) msg = 'Rollover 1x incompleto. Falta ' + Number(rollover.remaining).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) + ' em entradas no modo REAL para liberar o saque.';
      }
      if (status) status.textContent = msg;
      message(msg, true);
    } finally { setBusy(false); }
  }
  async function refreshWithdrawalStatus(userArg, options = {}) {
    const status = $('iu-withdraw-status');
    if (!session?.access_token) return;
    if (status && !options.silent) status.textContent = '';
    try {
      const user = userArg || await currentUser();
      if (!user || !session?.access_token) return;
      const response = await fetch(SUPABASE_URL + '/functions/v1/asaas-withdraw-status', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.error || 'Não foi possível consultar o saque.');
      if (data.status === 'DONE') {
        if (status && !options.silent) status.textContent = '';

      } else if (data.status === 'FAILED' || data.status === 'CANCELLED') {
        if (status && !options.silent) status.textContent = '';
      } else if (data.status === 'PROCESSING') {
        if (status && !options.silent) status.textContent = '';
      } else if (status && !options.silent) {
        status.textContent = data.message || 'Nenhum saque recente encontrado.';
      }
      if (data.status === 'DONE' || data.status === 'FAILED' || data.status === 'CANCELLED') await refreshWallet(user);
      return data;
    } catch (e) {
      if (status && !options.silent) status.textContent = e.message || 'Não foi possível atualizar o status do saque.';
      return null;
    }
  }

  let withdrawalToastTimer = null;
  function showWithdrawalSuccess(data) {
    if (!data || !data.withdrawalId) return;
    const toast = $('iu-withdraw-success-toast');
    const value = $('iu-withdraw-success-value');
    if (!toast || !value) return;
    value.textContent = Number(data.amount || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    toast.hidden = false;
    toast.classList.remove('show');
    void toast.offsetWidth;
    toast.classList.add('show');
    if (withdrawalToastTimer) clearTimeout(withdrawalToastTimer);
    withdrawalToastTimer = setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => { toast.hidden = true; }, 350);
    }, 6500);
  }
  let withdrawalNotificationBusy = false;
  function isPokerTableVisible() {
    return ['game', 'gameOld'].some(id => {
      const el = $(id);
      return !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    });
  }
  async function checkWithdrawalCompletion() {
    if (!session?.access_token || withdrawalNotificationBusy || document.visibilityState === 'hidden' || isPokerTableVisible()) return;
    withdrawalNotificationBusy = true;
    try {
      const user = await currentUser();
      if (!user || !session?.access_token) return;
      const response = await fetch(SUPABASE_URL + '/functions/v1/iu-withdrawal-notification', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.error || 'Não foi possível consultar a notificação.');
      if (data.notification) showWithdrawalSuccess(data.notification);
    } catch (e) {
      console.warn('[IU POKER] Notificação de saque:', e.message || e);
    } finally {
      withdrawalNotificationBusy = false;
    }
  }

  async function refreshRolloverStatus(options = {}) {
    const el = $('iu-rollover-status');
    if (!el || !session?.access_token) return null;
    // O progresso fica oculto normalmente. Só é exibido após uma tentativa
    // de saque bloqueada especificamente pelo rollover incompleto.
    if (!options.show) el.hidden = true;
    try {
      const data = await api('/rest/v1/rpc/iu_wallet_rollover_status', {
        method: 'POST',
        body: '{}'
      }, session.access_token);
      const required = Math.max(0, Number(data.required_amount || 0));
      const wagered = Math.max(0, Number(data.wagered_amount || 0));
      const remaining = Math.max(0, Number(data.remaining_amount || required - wagered));
      const complete = !!data.complete || remaining <= 0;
      const money = value => Number(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      if (options.show && required > 0 && !complete) {
        el.textContent = 'Você já apostou ' + money(wagered) + '. Aposte mais ' + money(remaining) + ' para completar o rollover e liberar o saque.';
        el.hidden = false;
      } else {
        el.textContent = '';
        el.hidden = true;
      }
      return { required, wagered, remaining, complete };
    } catch (error) {
      el.textContent = '';
      el.hidden = true;
      console.warn('[IU POKER] Falha ao consultar rollover:', error.message || error);
      return null;
    }
  }

  function openWithdrawForm() {
    if (!session?.access_token) {
      message('Entre na sua conta antes de solicitar um saque.', true);
      $('iu-auth-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const modal = $('profile-modal');
    modal?.classList.remove('show-deposit'); modal?.classList.add('show-withdraw'); modal?.classList.add('active');
    const depositPanel = $('iu-deposit-panel');
    if (depositPanel) depositPanel.hidden = true;
    const panel = $('iu-withdraw-panel');
    if (panel) panel.hidden = false;
    refreshIdentity();
    refreshWithdrawalStatus();
    refreshRolloverStatus();
    $('iu-withdraw-amount')?.focus();
  }
  async function createPixDeposit() {
    if (busy) return;
    let paymentTab = null;
    try {
      const user = await currentUser();
      if (!user || !session?.access_token) return message('Entre na sua conta antes de depositar.', true);
      const amount = Number($('iu-deposit-amount')?.value);
      if (!Number.isFinite(amount) || amount < 5 || amount > 5000) return message('O depósito deve ser entre R$ 5,00 e R$ 5.000,00.', true);
      if (!await refreshIdentity()) return message('CPF não localizado no cadastro. Procure o suporte para regularizar sua conta.', true);
      // Abre a guia durante o clique para evitar bloqueio de pop-up no navegador.
      paymentTab = window.open('about:blank', '_blank');
      setBusy(true);
      message('Conectando ao Asaas e preparando o pagamento...');
      const response = await fetch(SUPABASE_URL + '/functions/v1/asaas-create-pix', {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: 'Bearer ' + session.access_token,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ amount })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.error || 'Não foi possível preparar o pagamento.');
      depositPaymentTab = paymentTab && !paymentTab.closed ? paymentTab : null;
      startDepositMonitor({ depositId: data.depositId, amount }, user.id);
      const result = $('iu-pix-result');
      const qrImage = $('iu-pix-qr');
      const payload = $('iu-pix-payload');
      if (data.encodedImage && qrImage) {
        qrImage.src = 'data:image/png;base64,' + data.encodedImage;
        qrImage.hidden = false;
      }
      if (data.payload && payload) payload.value = data.payload;
      if (result && (data.encodedImage || data.payload)) result.hidden = false;
      const expiry = $('iu-pix-expiry');
      if (expiry) expiry.textContent = data.expiresAt ? 'Pix válido até ' + new Date(data.expiresAt).toLocaleString('pt-BR') : 'Após pagar, aguarde a confirmação automática para liberar o saldo.';
      if (data.paymentUrl) {
        if (paymentTab && !paymentTab.closed) paymentTab.location.href = data.paymentUrl;
        else if (!data.payload && !data.encodedImage) window.location.href = data.paymentUrl;
      } else if (!data.payload && !data.encodedImage) throw new Error('O Asaas não retornou QR Code, código Pix ou link de pagamento.');
      message('Pix gerado. O saldo será liberado somente após a confirmação do pagamento.');
    } catch (e) {
      const errorText = e.message || 'Falha ao preparar o pagamento.';
      // Mantém a guia aberta e mostra o erro em vez de fechá-la.
      if (paymentTab && !paymentTab.closed) {
        try {
          paymentTab.document.open();
          paymentTab.document.write('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>IU POKER - Pagamento</title><body style="margin:0;background:#071b17;color:#fff;font:16px Arial,sans-serif;display:grid;min-height:100vh;place-items:center"><main style="max-width:420px;padding:28px"><h2>Não foi possível abrir o pagamento</h2><p id="payment-error" style="color:#ffc1c1;line-height:1.5"></p><p>Volte ao IU POKER, confira os dados e tente novamente.</p></main></body></html>');
          paymentTab.document.close();
          paymentTab.document.getElementById('payment-error').textContent = errorText;
        } catch (_) {}
      }
      message(errorText, true);
    } finally {
      setBusy(false);
    }
  }

  function showDepositConfirmedToast(amount, depositId) {
    const key = 'iuPokerDepositNotice:' + String(depositId || '');
    try {
      if (!depositId || localStorage.getItem(key) === 'shown') return;
      localStorage.setItem(key, 'shown');
    } catch (_) {
      if (window.__iuPokerDepositNotices?.has(depositId)) return;
      window.__iuPokerDepositNotices = window.__iuPokerDepositNotices || new Set();
      window.__iuPokerDepositNotices.add(depositId);
    }
    let toast = document.getElementById('iu-deposit-confirmed-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'iu-deposit-confirmed-toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      Object.assign(toast.style, {
        position: 'fixed', left: '50%', bottom: '28px', transform: 'translate(-50%, 16px)',
        zIndex: '999999', padding: '14px 20px', borderRadius: '14px',
        background: 'linear-gradient(135deg,#123d2c,#176b48)', color: '#fff',
        border: '1px solid rgba(115,235,170,.55)', boxShadow: '0 12px 36px rgba(0,0,0,.38)',
        font: '600 14px/1.35 system-ui,sans-serif', textAlign: 'center',
        opacity: '0', transition: 'opacity .22s ease, transform .22s ease',
        maxWidth: 'calc(100vw - 32px)', pointerEvents: 'none'
      });
      document.body.appendChild(toast);
    }
    toast.textContent = '✓ Depósito de ' + Number(amount).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) + ' confirmado!';
    toast.style.opacity = '1';
    toast.style.transform = 'translate(-50%, 0)';
    if (toast.__hideTimer) clearTimeout(toast.__hideTimer);
    toast.__hideTimer = setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translate(-50%, 16px)';
    }, 4200);
  }
  function stopDepositMonitor() {
    if (depositMonitorTimer) clearInterval(depositMonitorTimer);
    depositMonitorTimer = null;
    if (depositMonitorChannel && depositMonitorClient) depositMonitorClient.removeChannel(depositMonitorChannel);
    depositMonitorChannel = null;
  }
  async function checkDepositConfirmation() {
    const target = activeDeposit;
    const token = session?.access_token;
    if (!target?.id || !target?.userId || !token) return;
    try {
      const rows = await api('/rest/v1/iu_wallet_deposits?select=id,user_id,amount,status,paid_at&id=eq.' +
        encodeURIComponent(target.id) + '&user_id=eq.' + encodeURIComponent(target.userId) + '&limit=1',
        { method: 'GET', headers: { 'Cache-Control': 'no-cache' } }, token);
      if (session?.access_token !== token || activeDeposit?.id !== target.id) return;
      const deposit = Array.isArray(rows) ? rows[0] : null;
      if (!deposit || String(deposit.status).toUpperCase() !== 'CONFIRMED') return;
      stopDepositMonitor();
      activeDeposit = null;
      if (depositPaymentTab && !depositPaymentTab.closed) {
        try { depositPaymentTab.close(); } catch (_) {}
      }
      depositPaymentTab = null;
      const modal = $('profile-modal');
      if (modal) {
        modal.classList.remove('show-deposit', 'active');
      }
      const panel = $('iu-deposit-panel');
      if (panel) panel.hidden = true;
      const result = $('iu-pix-result');
      if (result) result.hidden = true;
      if ($('iu-pix-payload')) $('iu-pix-payload').value = '';
      if ($('iu-deposit-amount')) $('iu-deposit-amount').value = '';
      const user = await currentUser();
      if (user?.id === target.userId) await refreshWallet(user, false);
      showDepositConfirmedToast(Number(deposit.amount || target.amount), deposit.id);
    } catch (error) {
      console.warn('[IU POKER] Aguardando confirmação do depósito:', error?.message || error);
    }
  }
  function startDepositMonitor(deposit, userId) {
    stopDepositMonitor();
    activeDeposit = { id: String(deposit.depositId), userId: String(userId), amount: Number(deposit.amount) };
    const client = withdrawalHistoryClientForSession();
    if (client) {
      depositMonitorClient = client;
      depositMonitorChannel = client.channel('iu-deposit-confirm-' + activeDeposit.id)
        .on('postgres_changes', {
          event: 'UPDATE', schema: 'public', table: 'iu_wallet_deposits',
          filter: 'id=eq.' + activeDeposit.id
        }, () => checkDepositConfirmation())
        .subscribe();
    }
    checkDepositConfirmation();
    depositMonitorTimer = setInterval(() => {
      if (!document.hidden) checkDepositConfirmation();
    }, 3000);
  }
  function openDepositForm() {
    if (!session?.access_token) {
      message('Crie sua conta ou entre antes de fazer um depósito.', true);
      $('iu-auth-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const modal = $('profile-modal');
    modal?.classList.remove('show-withdraw'); modal?.classList.add('show-deposit'); modal?.classList.add('active');
    const withdrawPanel = $('iu-withdraw-panel');
    if (withdrawPanel) withdrawPanel.hidden = true;
    const panel = $('iu-deposit-panel');
    if (panel) panel.hidden = false;
    refreshIdentity();
    $('iu-deposit-amount')?.focus();
  }
  async function refreshWallet(user, notify = true) {
    const requestedUserId = String(user?.id || '');
    const accessToken = session?.access_token;
    try {
      if (!requestedUserId || !accessToken) throw new Error('Entre novamente para consultar sua carteira.');
      const rows = await api('/rest/v1/iu_wallet_accounts?select=user_id,balance&user_id=eq.' + encodeURIComponent(requestedUserId), { method: 'GET', headers: { 'Cache-Control': 'no-cache' } }, accessToken);
      if (session?.access_token !== accessToken || (session?.user?.id && session.user.id !== requestedUserId)) return;
      const ownWallet = Array.isArray(rows) ? rows.find(row => String(row.user_id) === requestedUserId) : null;
      const balance = ownWallet ? Number(ownWallet.balance) : 0;
      if (!Number.isFinite(balance) || balance < 0) throw new Error('O saldo retornado pela carteira é inválido.');
      window.iuPokerWalletUserId = requestedUserId;
      window.iuPokerWalletBalance = balance;
      const wallet = document.querySelector('.profile-wallet');
      if (wallet) wallet.textContent = 'Saldo: ' + balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      const headerBalance = document.getElementById('iu-real-balance');
      if (headerBalance) headerBalance.textContent = balance.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      if (notify) document.dispatchEvent(new Event('iuPokerAccountAuthenticated'));
      if (typeof window.updateAccountHeader === 'function') window.updateAccountHeader();
    } catch (error) {
      const detail = error && error.message ? error.message : 'Falha ao consultar a carteira.';
      console.error('[IU POKER] Falha ao carregar saldo REAL:', error);
      const wallet = document.querySelector('.profile-wallet');
      if (wallet) wallet.textContent = 'Saldo indisponível: ' + detail;
      if (session?.access_token !== accessToken) return;
      window.iuPokerWalletUserId = requestedUserId;
      window.iuPokerWalletBalance = null;
      const headerBalance = document.getElementById('iu-real-balance');
      if (headerBalance) {
        headerBalance.textContent = 'ERRO';
        headerBalance.title = 'Não foi possível consultar o saldo. Abra Perfil para ver o motivo.';
      }
      document.dispatchEvent(new CustomEvent('iuPokerWalletLoadError', { detail }));
    }
  }
  function showSignedOut() {
    const modal = $('profile-modal');
    if (modal) { modal.classList.add('auth-gate'); modal.classList.add('active'); }
    const signed = $('iu-auth-signed');
    const form = $('iu-auth-form');
    if (signed) { signed.hidden = true; signed.style.display = 'none'; }
    const logout = $('iu-auth-logout'); if (logout) { logout.hidden = true; logout.style.display = 'none'; }
    if (modal) modal.classList.remove('is-authenticated');
    if (form) { form.hidden = false; form.style.display = 'block'; }
    showAuthPanel('iu-auth-register');
    const email = $('profile-user-email');
    if (email) email.textContent = 'E-mail: entre na sua conta';
    profileCpfValue = '';
    profileCpfVisible = false;
    renderProfileCpf();
    window.iuPokerAuthUserId = null;
    window.iuPokerPlayerName = '';
    window.iuPokerWalletUserId = null;
    window.iuPokerWalletBalance = null;
    const headerBalance = document.getElementById('iu-real-balance');
    if (headerBalance) headerBalance.textContent = '...';
    const wallet = document.querySelector('.profile-wallet');
    if (wallet) wallet.textContent = 'Carteira: aguardando autenticação';
    if ($('iu-deposit-panel')) $('iu-deposit-panel').hidden = true;
    if ($('iu-withdraw-panel')) $('iu-withdraw-panel').hidden = true;
    if ($('iu-identity-panel')) $('iu-identity-panel').hidden = true;
    cpfSaved = false;
    document.dispatchEvent(new Event('iuPokerAccountSignedOut'));
  }
  function showSignedIn(user) {
    window.iuPokerAuthUserId = String(user.id);
    const playerName = user.user_metadata?.username || user.user_metadata?.preferred_username || user.user_metadata?.display_name || user.user_metadata?.full_name || (user.email ? user.email.split('@')[0] : 'Jogador');
    window.iuPokerPlayerName = String(playerName).trim().slice(0, 24) || 'Jogador';
    window.iuPokerWalletUserId = null;
    window.iuPokerWalletBalance = null;
    const headerBalance = document.getElementById('iu-real-balance');
    if (headerBalance) headerBalance.textContent = '...';
    document.dispatchEvent(new Event('iuPokerAccountAuthenticated'));
    const modal = $('profile-modal');
    if (modal) { modal.classList.remove('auth-gate'); modal.classList.remove('active'); }
    const signed = $('iu-auth-signed');
    const form = $('iu-auth-form');
    if (form) { form.hidden = true; form.style.display = 'none'; }
    if (signed) { signed.hidden = false; signed.style.display = 'none'; }
    const logout = $('iu-auth-logout'); if (logout) { logout.hidden = false; logout.style.display = 'block'; }
    if (modal) modal.classList.add('is-authenticated');
    const label = $('iu-auth-user');
    if (label) label.textContent = user.user_metadata?.full_name || user.email || 'Conta IU POKER';
    const email = $('profile-user-email');
    if (email) email.textContent = user.email || 'E-mail não disponível';
    profileCpfValue = '';
    profileCpfVisible = false;
    renderProfileCpf();
    const wallet = document.querySelector('.profile-wallet');
    if (wallet) wallet.textContent = 'Carteira: carregando...';
    refreshWallet(user);
    refreshIdentity();
    checkWithdrawalCompletion();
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
    const cpf = ($('iu-auth-cpf')?.value || '').replace(/\D/g, '');
    if (!validCPF(cpf)) return message('Informe um CPF válido com 11 números.', true);
    if (full_name.length < 2) return message('Informe seu nome completo.', true);
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return message('Informe um e-mail válido.', true);
    if (password.length < 8) return message('A senha precisa ter pelo menos 8 caracteres.', true);
    setBusy(true);
    try {
      const result = await api('/auth/v1/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password, data: { full_name, phone, cpf } })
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
    const email = ($('iu-auth-email-login')?.value || '').trim().toLowerCase();
    const password = $('iu-auth-password-login')?.value || '';
    if (!email || !password) return message('Informe e-mail e senha.', true);
    setBusy(true);
    message('Conectando à sua conta...');
    try {
      const result = await api('/auth/v1/token?grant_type=password', {
        method: 'POST', body: JSON.stringify({ email, password })
      });
      if (!result || !result.access_token) throw new Error('O servidor não retornou uma sessão válida.');
      const nextSession = { ...result, expires_at: Date.now() + (result.expires_in || 3600) * 1000 };
      const remember = !!$('iu-auth-remember')?.checked;
      saveSession(nextSession, remember);
      let user = result.user;
      if (!user || !user.id) user = await api('/auth/v1/user', { method: 'GET' }, nextSession.access_token);
      if (!user || !user.id) throw new Error('A senha foi aceita, mas não foi possível carregar seu perfil.');
      showSignedIn(user);
      message('Login realizado com sucesso. Conta conectada.');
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
    showAuthPanel('iu-auth-choice');
    message('Você saiu da sua conta.');
    setBusy(false);
  }
  function initializeAuth() {
    ['iu-auth-cpf'].forEach(id => $(id)?.addEventListener('input', e => { const v=e.target.value.replace(/\D/g,'').slice(0,11); e.target.value=v.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2'); }));
    $('iu-auth-logout')?.addEventListener('click', signOut);
    $('iu-auth-go-signup')?.addEventListener('click', () => showAuthPanel('iu-auth-register'));
    $('iu-auth-go-login')?.addEventListener('click', () => {
      if ($('iu-auth-remember')) $('iu-auth-remember').checked = !!window.iuPokerRememberSession;
      showAuthPanel('iu-auth-login-panel');
    });
    $('iu-auth-back-register')?.addEventListener('click', () => showAuthPanel('iu-auth-login-panel'));
    $('iu-auth-back-login')?.addEventListener('click', () => showAuthPanel('iu-auth-choice'));
    $('iu-create-pix')?.addEventListener('click', createPixDeposit);
    $('iu-request-withdrawal')?.addEventListener('click', requestWithdrawal);
    $('iu-copy-pix')?.addEventListener('click', async () => {
      const value = $('iu-pix-payload')?.value || '';
      if (!value) return message('Código Pix ainda não disponível.', true);
      try { await navigator.clipboard.writeText(value); message('Código Pix copiado.'); }
      catch (_) { $('iu-pix-payload')?.select(); message('Selecione e copie o código Pix.'); }
    });
    loadSession();
    refreshUI();
    setInterval(checkWithdrawalCompletion, 10000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && $('iu-withdraw-history-modal') && !$('iu-withdraw-history-modal').hidden) refreshWithdrawalHistory(); });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkWithdrawalCompletion();
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeAuth, { once: true });
  } else {
    initializeAuth();
  }
  window.openDepositForm = openDepositForm;
  window.openWithdrawForm = openWithdrawForm;
  window.openWithdrawalHistory = openWithdrawalHistory;
  window.closeWithdrawalHistory = closeWithdrawalHistory;
  window.openWithdrawForm = openWithdrawForm;
  function demoPublicName(user) {
    const meta = user?.user_metadata || {};
    const raw = meta.username || meta.preferred_username || meta.display_name || meta.full_name || meta.name || '';
    const clean = String(raw).replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
    return clean || ('Jogador ' + String(user?.id || '').slice(0, 4).toUpperCase());
  }
  async function getDemoBalance() {
    const user = await currentUser();
    if (!user?.id) throw new Error('Entre na sua conta para carregar suas fichas do APRENDER.');
    const token = session?.access_token;
    const path = '/rest/v1/iu_poker_demo_wallets?select=balance&user_id=eq.' + encodeURIComponent(user.id) + '&limit=1';
    let rows = await api(path, { method: 'GET' }, token);
    if (!Array.isArray(rows) || !rows.length) {
      await api('/rest/v1/iu_poker_demo_wallets?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
        body: JSON.stringify({ user_id: user.id, balance: 1000, player_name: demoPublicName(user) })
      }, token);
      rows = await api(path, { method: 'GET' }, token);
    }
    const balance = Number(rows?.[0]?.balance);
    if (!Number.isFinite(balance) || !Number.isInteger(balance) || balance < 0) throw new Error('Não foi possível confirmar o saldo de fichas do APRENDER.');
    return balance;
  }
  async function saveDemoBalance(balance, expectedUserId) {
    const amount = Number(balance);
    if (!Number.isFinite(amount) || !Number.isInteger(amount) || amount < 0) throw new Error('Saldo de fichas inválido.');
    const user = await currentUser();
    if (!user?.id || String(user.id) !== String(expectedUserId || '')) throw new Error('A conta mudou; saldo de demonstração não foi salvo.');
    const persistedName = demoPublicName(user);
    const path = '/rest/v1/iu_poker_demo_wallets?user_id=eq.' + encodeURIComponent(user.id);
    let rows = await api(path, {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ balance: amount, player_name: persistedName, updated_at: new Date().toISOString() })
    }, session?.access_token);
    if (!Array.isArray(rows) || !rows.length) {
      await getDemoBalance();
      rows = await api(path, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ balance: amount, player_name: persistedName, updated_at: new Date().toISOString() })
      }, session?.access_token);
    }
    if (!Array.isArray(rows) || !rows.length || Number(rows[0].balance) !== amount) {
      throw new Error('O banco não confirmou a gravação do saldo de fichas.');
    }
    return amount;
  }
  async function getDemoLeaderboard() {
    const user = await currentUser();
    if (!user?.id) throw new Error('Entre na sua conta para consultar o ranking do APRENDER.');
    return api('/rest/v1/iu_poker_demo_leaderboard?select=player_name,balance&order=balance.desc&limit=10', { method: 'GET' }, session?.access_token);
  }
  window.IUPokerAuth = {
    getAccessToken: async () => {
      // Atualiza a sessão antes de entregar o token para APIs protegidas.
      // O token síncrono antigo podia estar expirado durante uma partida longa.
      const user = await currentUser();
      return user?.id && session?.access_token ? session.access_token : null;
    },
    getUser: async () => currentUser(),
    openDepositForm,
    login: signIn,
    signup: signUp,
    refresh: refreshUI,
    getDemoBalance,
    saveDemoBalance,
    getDemoLeaderboard,
    refreshBalance: async () => {
      const user = await currentUser();
      if (!user?.id) throw new Error('Entre novamente para atualizar sua carteira.');
      await refreshWallet(user, false);
      const balance = window.iuPokerWalletBalance;
      if (window.iuPokerWalletUserId !== String(user.id) || typeof balance !== 'number' || !Number.isFinite(balance) || balance < 0) {
        throw new Error('Não foi possível confirmar o saldo atualizado da carteira real.');
      }
      return balance;
    }
  };
  document.addEventListener('click', (event) => {
    const button = event.target && event.target.closest ? event.target.closest('#iu-auth-login, #iu-auth-signup') : null;
    if (!button) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (button.id === 'iu-auth-login') signIn();
    else if (button.id === 'iu-auth-signup') signUp();
  }, true);
})();
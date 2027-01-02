(function () {
  var CFG = window.APP_CONFIG || {};
  var URL = String(CFG.supabaseUrl || "").replace(/\/$/, "");
  var KEY = CFG.supabaseAnonKey || "";
  var SESSION_KEY = "nutri_em_maos_session_v1";

  function hasConfig() { return !!(URL && KEY); }
  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }
  function setSession(s) {
    if (!s) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  }
  function user() { var s = getSession(); return s && s.user ? s.user : null; }
  function token() {
    var s = getSession();
    if (!s) return null;
    if (s.expires_at && Date.now() / 1000 > s.expires_at - 60) return null;
    return s.access_token || null;
  }
  function errFrom(body, status, fallback) {
    var msg = (body && (body.error_description || body.msg || body.message || body.error)) || fallback || ("Erro " + status);
    var err = new Error(msg);
    err.status = status;
    err.body = body;
    err.code = body && body.code;
    return err;
  }
  async function readBody(res) {
    var text = await res.text().catch(function () { return ""; });
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { return text; }
  }
  async function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({ "apikey": KEY, "Content-Type": "application/json" }, opts.headers || {});
    var t = token();
    if (t) headers["Authorization"] = "Bearer " + t;
    var res = await fetch(URL + path, Object.assign({}, opts, { headers: headers }));
    var body = await readBody(res);
    if (!res.ok) throw errFrom(body, res.status);
    return body;
  }
  var refreshPromise = null;
  // v102: single-flight. Pull+push simultaneos com token vencido usavam o
  // mesmo refresh_token duas vezes; a rotacao do Supabase derrubava a sessao
  // em silencio e o aparelho parava de sincronizar sem avisar.
  function refreshSession() {
    if (refreshPromise) return refreshPromise;
    refreshPromise = refreshSessionInner().finally(function () { refreshPromise = null; });
    return refreshPromise;
  }
  async function refreshSessionInner() {
    var s = getSession();
    if (!s || !s.refresh_token) return null;
    var res, body;
    try {
      res = await fetch(URL + "/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: { "apikey": KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: s.refresh_token })
      });
      body = await readBody(res);
    } catch (e) {
      // Rede caiu: mantem a sessao para tentar de novo, nao desloga.
      throw new Error("Sem conexao para renovar a sessao. Tentando de novo automaticamente.");
    }
    if (!res.ok || !body || !body.access_token) {
      // So apaga a sessao se o servidor recusou o refresh de verdade;
      // erro 5xx/transitorio mantem a sessao e vira erro visivel+retry.
      if (res.status === 400 || res.status === 401 || res.status === 403) { setSession(null); return null; }
      throw errFrom(body, res.status, "Falha ao renovar a sessao.");
    }
    var next = {
      access_token: body.access_token,
      refresh_token: body.refresh_token || s.refresh_token,
      expires_at: body.expires_at || (Math.floor(Date.now() / 1000) + (body.expires_in || 3600)),
      user: body.user || s.user
    };
    setSession(next);
    return next;
  }
  async function ensureSession(force) {
    if (!force && token()) return getSession();
    return await refreshSession();
  }
  function saveAuthBody(body) {
    if (!body || !body.access_token) return;
    setSession({
      access_token: body.access_token,
      refresh_token: body.refresh_token,
      expires_at: body.expires_at || (Math.floor(Date.now() / 1000) + (body.expires_in || 3600)),
      user: body.user
    });
  }
  async function signUp(email, password) {
    var body = await api("/auth/v1/signup", {
      method: "POST",
      body: JSON.stringify({ email: email, password: password })
    });
    saveAuthBody(body);
    return body;
  }
  async function signIn(email, password) {
    var res = await fetch(URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { "apikey": KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, password: password })
    });
    var body = await readBody(res);
    if (!res.ok) throw errFrom(body, res.status, "Não foi possível entrar.");
    saveAuthBody(body);
    return getSession();
  }
  async function signOut() {
    try {
      var s = await ensureSession();
      if (s && s.access_token) {
        await fetch(URL + "/auth/v1/logout", {
          method: "POST",
          headers: { "apikey": KEY, "Authorization": "Bearer " + s.access_token, "Content-Type": "application/json" }
        });
      }
    } catch (e) { /* ignore */ }
    setSession(null);
  }
  function authHeaders(s, prefer) {
    var h = {
      "apikey": KEY,
      "Authorization": "Bearer " + s.access_token,
      "Content-Type": "application/json"
    };
    if (prefer) h["Prefer"] = prefer;
    return h;
  }
  async function pullStateOnce() {
    var s = await ensureSession();
    if (!s || !s.user) return null;
    var res = await fetch(
      URL + "/rest/v1/nutri_states?select=state,updated_at&user_id=eq." +
        encodeURIComponent(s.user.id) + "&order=updated_at.desc&limit=1",
      { headers: authHeaders(s) }
    );
    var body = await readBody(res);
    if (!res.ok) throw errFrom(body, res.status, "Erro ao baixar da nuvem.");
    return (Array.isArray(body) && body[0]) ? body[0] : null;
  }

  // v41 — upsert de verdade.
  // Bug anterior: PATCH com Prefer: return=minimal. Quando ainda não existe
  // linha em nutri_states, o PostgREST responde 204 (sucesso) afetando
  // 0 linhas, então o POST de criação nunca rodava e nada era salvo na
  // nuvem — o app mostrava "Sincronizado" sem ter sincronizado.
  async function pushStateOnce(state) {
    var s = await ensureSession();
    if (!s || !s.user) return false;
    var uid = s.user.id;
    var payload = {
      user_id: uid,
      state: state,
      updated_at: new Date().toISOString()
    };

    // 1) Upsert atômico por user_id (cria ou atualiza numa chamada só).
    var payloadText = JSON.stringify(payload);
    var res = await fetch(URL + "/rest/v1/nutri_states?on_conflict=user_id", {
      method: "POST",
      headers: authHeaders(s, "resolution=merge-duplicates,return=representation"),
      body: payloadText,
      // keepalive: fechar o app logo apos salvar nao mata o envio
      // (limite do navegador ~64KB; acima disso, envio normal).
      keepalive: payloadText.length < 60000
    });
    var body = await readBody(res);
    if (res.ok) {
      if (Array.isArray(body) && body.length) return true;
      throw new Error("Não foi possível salvar na nuvem: o servidor não confirmou a gravação.");
    }

    // 2) Fallback se user_id não tiver constraint única (42P10):
    //    PATCH conferindo as linhas afetadas; se 0, INSERT; se o INSERT
    //    bater em conflito (corrida entre aparelhos), PATCH de novo.
    var noUnique = res.status === 400 && body && body.code === "42P10";
    if (!noUnique) {
      throw errFrom(body, res.status, "Não foi possível salvar na nuvem.");
    }
    return await pushStateFallback(s, uid, payload, state);
  }

  async function patchState(s, uid, state, updatedAt) {
    var res = await fetch(URL + "/rest/v1/nutri_states?user_id=eq." + encodeURIComponent(uid), {
      method: "PATCH",
      headers: authHeaders(s, "return=representation"),
      body: JSON.stringify({ state: state, updated_at: updatedAt })
    });
    var body = await readBody(res);
    if (!res.ok) throw errFrom(body, res.status, "Não foi possível salvar na nuvem (atualizar).");
    return Array.isArray(body) ? body.length : 0;
  }

  async function pushStateFallback(s, uid, payload, state) {
    var updated = await patchState(s, uid, state, payload.updated_at);
    if (updated > 0) return true;
    var res = await fetch(URL + "/rest/v1/nutri_states", {
      method: "POST",
      headers: authHeaders(s, "return=representation"),
      body: JSON.stringify(payload)
    });
    var body = await readBody(res);
    if (res.ok) {
      if (Array.isArray(body) && body.length) return true;
      throw new Error("Não foi possível salvar na nuvem: o servidor não confirmou a gravação.");
    }
    if (res.status === 409) {
      // Outro aparelho criou a linha no meio do caminho: atualiza ela.
      var again = await patchState(s, uid, state, new Date().toISOString());
      if (again > 0) return true;
    }
    throw errFrom(body, res.status, "Não foi possível salvar na nuvem (criar).");
  }

  // v102: token recusado (401/403) renova a sessao e tenta 1 vez mais,
  // em vez de ficar em erro para sempre com sessao aparentemente ativa.
  async function withAuthRetry(fn) {
    try { return await fn(); }
    catch (e) {
      if (e && (e.status === 401 || e.status === 403)) {
        var s = await ensureSession(true);
        if (s && s.user) return await fn();
      }
      throw e;
    }
  }
  function pullState() { return withAuthRetry(pullStateOnce); }
  function pushState(state) { return withAuthRetry(function () { return pushStateOnce(state); }); }

  async function testConnection() {
    var results = [];
    results.push({ item: "URL configurada", ok: !!URL, info: URL || "não configurada" });
    results.push({ item: "Chave anônima configurada", ok: !!KEY, info: KEY ? KEY.substring(0, 20) + "…" : "não configurada" });
    try {
      var res = await fetch(URL + "/rest/v1/nutri_states?select=count&limit=1", {
        headers: { "apikey": KEY }
      });
      results.push({ item: "Tabela nutri_states acessível", ok: res.ok, info: res.ok ? "OK" : "Erro " + res.status });
      if (!res.ok) {
        var b = await readBody(res);
        results.push({ item: "Detalhe da tabela", ok: false, info: (b && b.message) || "sem detalhe" });
      }
    } catch (e) {
      results.push({ item: "Tabela nutri_states acessível", ok: false, info: e.message });
    }
    try {
      var s = getSession();
      results.push({ item: "Sessão ativa", ok: !!(s && s.user), info: s && s.user ? s.user.email : "não logado" });
    } catch (e) {
      results.push({ item: "Sessão ativa", ok: false, info: e.message });
    }
    return results;
  }

  window.NutriCloud = {
    hasConfig: hasConfig,
    getSession: getSession,
    user: user,
    isLoggedIn: function () { var s = getSession(); return !!(s && s.user); },
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    ensureSession: ensureSession,
    pullState: pullState,
    pushState: pushState,
    testConnection: testConnection
  };
})();

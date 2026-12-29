(function () {
  const CFG = window.APP_CONFIG || {};
  const URL = (CFG.supabaseUrl || "").replace(/\/$/, "");
  const KEY = CFG.supabaseAnonKey || "";
  const SESSION_KEY = "nutri_em_maos_session_v1";

  function hasConfig() { return !!(URL && KEY); }

  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }
  function setSession(s) {
    if (!s) localStorage.removeItem(SESSION_KEY);
    else localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  }
  function user() { const s = getSession(); return s && s.user ? s.user : null; }
  function token() {
    const s = getSession();
    if (!s) return null;
    if (s.expires_at && Date.now() / 1000 > s.expires_at - 60) return null;
    return s.access_token || null;
  }

  async function api(path, opts) {
    opts = opts || {};
    const headers = Object.assign({ "apikey": KEY, "Content-Type": "application/json" }, opts.headers || {});
    const t = token();
    if (t) headers["Authorization"] = "Bearer " + t;
    const res = await fetch(URL + path, Object.assign({}, opts, { headers: headers }));
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
    if (!res.ok) {
      const msg = (body && (body.error_description || body.msg || body.message || body.error)) || ("Erro " + res.status);
      const err = new Error(msg);
      err.status = res.status; err.body = body; throw err;
    }
    return body;
  }

  async function refreshSession() {
    const s = getSession();
    if (!s || !s.refresh_token) return null;
    const res = await fetch(URL + "/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      headers: { "apikey": KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    });
    const body = await res.json().catch(function () { return null; });
    if (!res.ok || !body || !body.access_token) { setSession(null); return null; }
    const next = {
      access_token: body.access_token,
      refresh_token: body.refresh_token || s.refresh_token,
      expires_at: body.expires_at || (Math.floor(Date.now() / 1000) + (body.expires_in || 3600)),
      user: body.user || s.user
    };
    setSession(next);
    return next;
  }

  async function ensureSession() {
    if (token()) return getSession();
    return await refreshSession();
  }

  async function signUp(email, password) {
    const body = await api("/auth/v1/signup", {
      method: "POST",
      body: JSON.stringify({ email: email, password: password })
    });
    if (body && body.access_token) {
      setSession({
        access_token: body.access_token,
        refresh_token: body.refresh_token,
        expires_at: body.expires_at || (Math.floor(Date.now() / 1000) + (body.expires_in || 3600)),
        user: body.user
      });
    }
    return body;
  }

  async function signIn(email, password) {
    const res = await fetch(URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { "apikey": KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, password: password })
    });
    const body = await res.json().catch(function () { return null; });
    if (!res.ok) {
      const msg = (body && (body.error_description || body.msg || body.message)) || "Não foi possível entrar.";
      throw new Error(msg);
    }
    const session = {
      access_token: body.access_token,
      refresh_token: body.refresh_token,
      expires_at: body.expires_at || (Math.floor(Date.now() / 1000) + (body.expires_in || 3600)),
      user: body.user
    };
    setSession(session);
    return session;
  }

  async function signOut() {
    try {
      const s = await ensureSession();
      if (s && s.access_token) {
        await fetch(URL + "/auth/v1/logout", {
          method: "POST",
          headers: { "apikey": KEY, "Authorization": "Bearer " + s.access_token, "Content-Type": "application/json" }
        });
      }
    } catch (e) { /* ignore */ }
    setSession(null);
  }

  async function pullState() {
    const s = await ensureSession();
    if (!s || !s.user) return null;
    const res = await fetch(URL + "/rest/v1/nutri_states?select=state,updated_at&user_id=eq." + encodeURIComponent(s.user.id) + "&limit=1", {
      headers: { "apikey": KEY, "Authorization": "Bearer " + s.access_token }
    });
    const body = await res.json().catch(function () { return null; });
    if (!res.ok) {
      const msg = (body && (body.message || body.error)) || "Erro ao baixar da nuvem.";
      throw new Error(msg);
    }
    return (Array.isArray(body) && body[0]) ? body[0] : null;
  }

  async function pushState(state) {
    const s = await ensureSession();
    if (!s || !s.user) return false;
    const uid = s.user.id;
    const payload = {
      user_id: uid,
      state: state,
      updated_at: new Date().toISOString()
    };

    // Tenta atualizar registro existente (PATCH)
    let res = await fetch(URL + "/rest/v1/nutri_states?user_id=eq." + encodeURIComponent(uid), {
      method: "PATCH",
      headers: {
        "apikey": KEY,
        "Authorization": "Bearer " + s.access_token,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify({ state: state, updated_at: payload.updated_at })
    });

    // Se não encontrou registro para atualizar (0 rows affected ou 404), cria novo (POST)
    if (!res.ok) {
      const body = await res.json().catch(function () { return null; });
      const msg = (body && (body.message || body.error)) || ("Erro " + res.status);
      // Se o erro é que não existe registro, tenta criar
      if (res.status === 404 || (body && body.code === "42P01")) {
        const res2 = await fetch(URL + "/rest/v1/nutri_states", {
          method: "POST",
          headers: {
            "apikey": KEY,
            "Authorization": "Bearer " + s.access_token,
            "Content-Type": "application/json",
            "Prefer": "return=minimal"
          },
          body: JSON.stringify(payload)
        });
        if (!res2.ok) {
          const b2 = await res2.json().catch(function () { return null; });
          const msg2 = (b2 && (b2.message || b2.error)) || ("Erro " + res2.status);
          throw new Error("Não foi salvar na nuvem (criar): " + msg2);
        }
        return true;
      }
      throw new Error("Não foi salvar na nuvem (atualizar): " + msg);
    }
    return true;
  }

  async function testConnection() {
    const results = [];
    results.push({ item: "URL configurada", ok: !!URL, info: URL || "não configurada" });
    results.push({ item: "Chave anônima configurada", ok: !!KEY, info: KEY ? KEY.substring(0, 20) + "…" : "não configurada" });
    try {
      const res = await fetch(URL + "/rest/v1/nutri_states?select=count&limit=1", {
        headers: { "apikey": KEY }
      });
      results.push({ item: "Tabela nutri_states acessível", ok: res.ok, info: res.ok ? "OK" : "Erro " + res.status });
      if (!res.ok) {
        const b = await res.json().catch(function () { return null; });
        results.push({ item: "Detalhe da tabela", ok: false, info: (b && b.message) || "sem detalhe" });
      }
    } catch (e) {
      results.push({ item: "Tabela nutri_states acessível", ok: false, info: e.message });
    }
    try {
      const s = getSession();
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
    isLoggedIn: function () { return !!(getSession() && getSession().user); },
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    ensureSession: ensureSession,
    pullState: pullState,
    pushState: pushState,
    testConnection: testConnection
  };
})();

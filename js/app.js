(function () {
  "use strict";

  const CFG = window.APP_CONFIG;
  const D = window.APP_DATA;
  const STORAGE_KEY = "nutri_em_maos_state_v1";

  let FOOD_MAP = {};
  function rebuildFoodMap() {
    FOOD_TERMS_CACHE = null;
    FOOD_MAP = {};
    (D.FOODS || []).forEach(function (f) { FOOD_MAP[f.id] = f; });
    ((state && state.customFoods) || []).forEach(function (f) { FOOD_MAP[f.id] = f; });
  }

  const STATUS = { confirmada: "Confirmada", aguardando: "Aguardando", concluida: "Concluída", faltou: "Faltou" };
  const STATUS_ORDER = ["confirmada", "aguardando", "concluida", "faltou"];
  const APPT_TYPES = { primeira: "Primeira consulta", retorno: "Retorno", online: "Online" };

  let state = null;
  let workoutModule = null;
  let ui = {
    tab: "hoje", sub: null, patientId: null, selectedPlanPatient: null, planId: null,
    patientSearch: "", foodSearch: "", dashQuick: "", foodTab: "buscar", phraseText: "", parsedItems: [],
    evoMetric: "peso", notesPatientId: null, shoppingPlanId: null, foodSource: "local", usdaApiKey: "",
    foodRemoteResults: [], foodRemoteLoading: false, foodRemoteError: "", foodRemoteQuery: "", foodRequestToken: 0,
    modalStack: [], recognition: null, shoppingDays: 1, checkinPatientId: null, habitSyncing: false, habitLastSync: 0, portalData: null, portalLoading: false, portalSessionId: null,
    diaryShowAll: false, diaryFilter: "", dashPatientId: null
  };

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function norm(v) {
    return String(v == null ? "" : v).toLowerCase().normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s.,/-]/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function n(v, digits) {
    const x = Number(v);
    if (!isFinite(x)) return "0";
    const d = digits == null ? 1 : digits;
    return x.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function initials(name) {
    const parts = String(name || "?").trim().split(/\s+/);
    return ((parts[0] || "")[0] || "?") + ((parts.length > 1 ? parts[parts.length - 1][0] : "") || "");
  }
  function uid(prefix) { return D.uid(prefix); }
  // v43: helpers restaurados — a v42 apagou este bloco junto com cobrança/pacotes
  // e o app quebrava ao carregar (numOr/todayISO/dateBR não existiam).
  function numOr(v, fallback) { const x = Number(v); return isFinite(x) ? x : (fallback || 0); }
  function weightText(v) { return Number(v) > 0 ? n(v, 1) + " kg" : "—"; }
  function snapshotState(reason) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) localStorage.setItem(STORAGE_KEY + "_snapshot", JSON.stringify({ at: new Date().toISOString(), reason: reason || "", raw: raw }));
    } catch (e) {}
  }
  function todayISO() { return bahiaParts().iso; }
  function parseISO(iso) {
    const p = String(iso || "").split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
  }
  function dateBR(iso) {
    if (!iso) return "—";
    const d = parseISO(iso);
    if (isNaN(d.getTime())) return iso;
    return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
  }
  function dateShort(iso) {
    if (!iso) return "—";
    const d = parseISO(iso);
    if (isNaN(d.getTime())) return iso;
    return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0");
  }
  function dateLong(iso) {
    const d = parseISO(iso);
    if (isNaN(d.getTime())) return dateBR(iso);
    return d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  }
  function daysBetween(isoA, isoB) {
    return Math.round((parseISO(isoA) - parseISO(isoB)) / 86400000);
  }
  function dateOffset(days) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return D.isoDate(d);
  }
  const DIARY_CATEGORIES = ["Observação", "Consulta", "Alimentação", "Treino", "Humor e energia", "Sintoma", "Outro"];
  function diaryEntries(p) {
    if (!p) return [];
    if (!Array.isArray(p.diary)) p.diary = [];
    return p.diary.slice().sort(function (a, b) {
      if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
      return String(b.date || "").localeCompare(String(a.date || "")) || String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
  }
  function cfg() {
    return Object.assign({
      professionalName: CFG.professionalName || "Nutricionista",
      professionalRole: CFG.professionalRole || "Nutricionista",
      giftSignature: CFG.giftSignature || "",
      professionalPhone: CFG.professionalPhone || "",
      professionalRegistration: CFG.professionalRegistration || "",
      defaultTheme: CFG.defaultTheme || "salvia",
      translucent: CFG.translucent !== false,
      appName: CFG.appName || "nutriOS"
    }, state.config || {});
  }

  function icon(name) {
    const paths = {
      home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/>',
      users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6"/><path d="M17.5 14.2A6 6 0 0 1 21.5 20"/>',
      plan: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h7"/>',
      chart: '<path d="M3 20h18"/><path d="m4 15 5-5 4 3 7-8"/>',
      more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
      back: '<path d="m15 18-6-6 6-6"/>',
      chevron: '<path d="m9 18 6-6-6-6"/>',
      calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
      check: '<path d="m5 13 4 4L19 7"/>',
      close: '<path d="M18 6 6 18M6 6l12 12"/>',
      edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>',
      trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
      copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
      doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
      note: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 11h8M8 15h6"/>',
      shield: '<path d="M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
      swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
      sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
      mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
      alert: '<path d="M12 3 2 20h20z"/><path d="M12 9v5M12 17h.01"/>',
      info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
      heart: '<path d="M12 20s-7-4.5-7-9.5a4 4 0 0 1 7-2.6 4 4 0 0 1 7 2.6C19 15.5 12 20 12 20z"/>',
      box: '<path d="M3 8 12 3l9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
      download: '<path d="M12 3v12m-4-4 4 4 4-4M4 19h16"/>',
      upload: '<path d="M12 17V5m-4 4 4-4 4 4M4 19h16"/>',
      tune: '<path d="M4 6h16M7 12h10M10 18h4"/>',
      spark: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
      eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
      eyeOff: '<path d="M3 3l18 18M10.6 6.2A10.8 10.8 0 0 1 12 6c6.5 0 10 6 10 6a18 18 0 0 1-3.2 3.7M6.5 8.3A18 18 0 0 0 2 12s3.5 6 10 6c1.2 0 2.3-.2 3.3-.5"/>',
      cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.4 11.5h11L21 7H6"/>',
      clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
      dumbbell: '<path d="M6.5 6.5h1v11h-1a1.5 1.5 0 0 1 0-3H5v-5h1.5a1.5 1.5 0 0 1 0-3zm11 0h-1v11h1a1.5 1.5 0 0 0 0-3H19v-5h-1.5a1.5 1.5 0 0 0 0-3zM8 10h8v4H8z"/>'
    };
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.info) + '</svg>';
  }

  function toast(msg, isErr) {
    const root = document.getElementById("toast-root");
    if (!root) return;
    const el = document.createElement("div");
    el.className = "toast" + (isErr ? " err" : "");
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(function () { el.remove(); }, 3200);
  }
  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); toast("Copiado para a área de transferência."); }
    catch (e) { toast("Não foi possível copiar automaticamente. Selecione o texto e copie.", true); }
    ta.remove();
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast("Copiado para a área de transferência."); }, function () { fallbackCopy(text); });
    } else fallbackCopy(text);
  }
  function downloadFile(name, content, mime) {
    const blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }


  // Reparo da importação TACO anterior: a coluna "Número do Alimento" era
  // lida como nome. Nomes oficiais NEPA/Unicamp 2011, na ordem 1..597.
  const TACO_NAMES = "Arroz, integral, cozido|Arroz, integral, cru|Arroz, tipo 1, cozido|Arroz, tipo 1, cru|Arroz, tipo 2, cozido|Arroz, tipo 2, cru|Aveia, flocos, crua|Biscoito, doce, maisena|Biscoito, doce, recheado com chocolate|Biscoito, doce, recheado com morango|Biscoito, doce, wafer, recheado de chocolate|Biscoito, doce, wafer, recheado de morango|Biscoito, salgado, cream cracker|Bolo, mistura para|Bolo, pronto, aipim|Bolo, pronto, chocolate|Bolo, pronto, coco|Bolo, pronto, milho|Canjica, branca, crua|Canjica, com leite integral|Cereais, milho, flocos, com sal|Cereais, milho, flocos, sem sal|Cereais, mingau, milho, infantil|Cereais, mistura para vitamina, trigo, cevada e aveia|Cereal matinal, milho|Cereal matinal, milho, açúcar|Creme de arroz, pó|Creme de milho, pó|Curau, milho verde|Curau, milho verde, mistura para|Farinha, de arroz, enriquecida|Farinha, de centeio, integral|Farinha, de milho, amarela|Farinha, de rosca|Farinha, de trigo|Farinha, láctea, de cereais|Lasanha, massa fresca, cozida|Lasanha, massa fresca, crua|Macarrão, instantâneo|Macarrão, trigo, cru|Macarrão, trigo, cru, com ovos|Milho, amido, cru|Milho, fubá, cru|Milho, verde, cru|Milho, verde, enlatado, drenado|Mingau tradicional, pó|Pamonha, barra para cozimento, pré-cozida|Pão, aveia, forma|Pão, de soja|Pão, glúten, forma|Pão, milho, forma|Pão, trigo, forma, integral|Pão, trigo, francês|Pão, trigo, sovado|Pastel, de carne, cru|Pastel, de carne, frito|Pastel, de queijo, cru|Pastel, de queijo, frito|Pastel, massa, crua|Pastel, massa, frita|Pipoca, com óleo de soja, sem sal|Polenta, pré-cozida|Torrada, pão francês|Abóbora, cabotian, cozida|Abóbora, cabotian, crua|Abóbora, menina brasileira, crua|Abóbora, moranga, crua|Abóbora, moranga, refogada|Abóbora, pescoço, crua|Abobrinha, italiana, cozida|Abobrinha, italiana, crua|Abobrinha, italiana, refogada|Abobrinha, paulista, crua|Acelga, crua|Agrião, cru|Aipo, cru|Alface, americana, crua|Alface, crespa, crua|Alface, lisa, crua|Alface, roxa, crua|Alfavaca, crua|Alho, cru|Alho-poró, cru|Almeirão, cru|Almeirão, refogado|Batata, baroa, cozida|Batata, baroa, crua|Batata, doce, cozida|Batata, doce, crua|Batata, frita, tipo chips, industrializada|Batata, inglesa, cozida|Batata, inglesa, crua|Batata, inglesa, frita|Batata, inglesa, sauté|Berinjela, cozida|Berinjela, crua|Beterraba, cozida|Beterraba, crua|Biscoito, polvilho doce|Brócolis, cozido|Brócolis, cru|Cará, cozido|Cará, cru|Caruru, cru|Catalonha, crua|Catalonha, refogada|Cebola, crua|Cebolinha, crua|Cenoura, cozida|Cenoura, crua|Chicória, crua|Chuchu, cozido|Chuchu, cru|Coentro, folhas desidratadas|Couve, manteiga, crua|Couve, manteiga, refogada |Couve-flor, crua|Couve-flor, cozida|Espinafre, Nova Zelândia, cru|Espinafre, Nova Zelândia, refogado|Farinha, de mandioca, crua|Farinha, de mandioca, torrada|Farinha, de puba|Fécula, de mandioca|Feijão, broto, cru|Inhame, cru|Jiló, cru|Jurubeba, crua|Mandioca, cozida|Mandioca, crua|Mandioca, farofa, temperada|Mandioca, frita|Manjericão, cru|Maxixe, cru|Mostarda, folha, crua|Nhoque, batata, cozido|Nabo, cru|Palmito, juçara, em conserva|Palmito, pupunha, em conserva|Pão, de queijo, assado|Pão, de queijo, cru|Pepino, cru|Pimentão, amarelo, cru|Pimentão, verde, cru|Pimentão, vermelho, cru|Polvilho, doce|Quiabo, cru|Rabanete, cru|Repolho, branco, cru|Repolho, roxo, cru|Repolho, roxo, refogado|Rúcula, crua|Salsa, crua|Seleta de legumes, enlatada|Serralha, crua|Taioba, crua|Tomate, com semente, cru|Tomate, extrato|Tomate, molho industrializado|Tomate, purê|Tomate, salada|Vagem, crua|Abacate, cru|Abacaxi, cru|Abacaxi, polpa, congelada|Abiu, cru|Açaí, polpa, com xarope de guaraná e glucose|Açaí, polpa, congelada|Acerola, crua|Acerola, polpa, congelada|Ameixa, calda, enlatada |Ameixa, crua|Ameixa, em calda, enlatada, drenada |Atemóia, crua|Banana, da terra, crua|Banana, doce em barra|Banana, figo, crua|Banana, maçã, crua|Banana, nanica, crua|Banana, ouro, crua|Banana, pacova, crua|Banana, prata, crua|Cacau, cru|Cajá-Manga, cru|Cajá, polpa, congelada|Caju, cru|Caju, polpa, congelada|Caju, suco concentrado, envasado|Caqui, chocolate, cru|Carambola, crua|Ciriguela, crua|Cupuaçu, cru|Cupuaçu, polpa, congelada|Figo, cru|Figo, enlatado, em calda|Fruta-pão, crua|Goiaba, branca, com casca, crua|Goiaba, doce em pasta|Goiaba, doce, cascão|Goiaba, vermelha, com casca, crua|Graviola, crua|Graviola, polpa, congelada|Jabuticaba, crua|Jaca, crua|Jambo, cru|Jamelão, cru|Kiwi, cru|Laranja, baía, crua|Laranja, baía, suco|Laranja, da terra, crua|Laranja, da terra, suco|Laranja, lima, crua|Laranja, lima, suco|Laranja, pêra, crua|Laranja, pêra, suco|Laranja, valência, crua|Laranja, valência, suco|Limão, cravo, suco|Limão, galego, suco|Limão, tahiti, cru|Maçã, Argentina, com casca, crua|Maçã, Fuji, com casca, crua|Macaúba, crua| Mamão, doce em calda, drenado|Mamão, Formosa, cru|Mamão, Papaia, cru| Mamão verde, doce em calda, drenado|Manga, Haden, crua|Manga, Palmer, crua|Manga, polpa, congelada|Manga, Tommy Atkins, crua|Maracujá, cru|Maracujá, polpa, congelada|Maracujá, suco concentrado, envasado|Melancia, crua|Melão, cru|Mexerica, Murcote, crua|Mexerica, Rio, crua|Morango, cru|Nêspera, crua|Pequi, cru|Pêra, Park, crua|Pêra, Williams, crua|Pêssego, Aurora, cru|Pêssego, enlatado, em calda|Pinha, crua|Pitanga, crua|Pitanga, polpa, congelada|Romã, crua|Tamarindo, cru|Tangerina, Poncã, crua|Tangerina, Poncã, suco|Tucumã, cru|Umbu, cru|Umbu, polpa, congelada|Uva, Itália, crua|Uva, Rubi, crua|Uva, suco concentrado, envasado|Azeite, de dendê|Azeite, de oliva, extra virgem|Manteiga, com sal|Manteiga, sem sal|Margarina, com óleo hidrogenado, com sal (65% de lipídeos)|Margarina, com óleo hidrogenado, sem sal (80% de lipídeos)|Margarina, com óleo interesterificado, com sal (65%de lipídeos)|Margarina, com óleo interesterificado, sem sal (65% de lipídeos)|Óleo, de babaçu|Óleo, de canola|Óleo, de girassol|Óleo, de milho|Óleo, de pequi|Óleo, de soja|Abadejo, filé, congelado, assado|Abadejo, filé, congelado,cozido|Abadejo, filé, congelado, cru|Abadejo, filé, congelado, grelhado|Atum, conserva em óleo|Atum, fresco, cru|Bacalhau, salgado, cru|Bacalhau, salgado, refogado|Cação, posta, com farinha de trigo, frita|Cação, posta, cozida|Cação, posta, crua|Camarão, Rio Grande, grande, cozido|Camarão, Rio Grande, grande, cru|Camarão, Sete Barbas, sem cabeça, com casca, frito|Caranguejo, cozido|Corimba, cru|Corimbatá, assado|Corimbatá, cozido|Corvina de água doce, crua|Corvina do mar, crua|Corvina grande, assada|Corvina grande, cozida|Dourada de água doce, fresca|Lambari, congelado, cru|Lambari, congelado, frito|Lambari, fresco, cru|Manjuba, com farinha de trigo, frita|Manjuba, frita|Merluza, filé, assado|Merluza, filé, cru|Merluza, filé, frito|Pescada, branca, crua|Pescada, branca, frita|Pescada, filé, com farinha de trigo, frito|Pescada, filé, cru|Pescada, filé, frito|Pescada, filé, molho escabeche|Pescadinha, crua|Pintado, assado|Pintado, cru|Pintado, grelhado|Porquinho, cru|Salmão, filé, com pele, fresco,  grelhado|Salmão, sem pele, fresco, cru|Salmão, sem pele, fresco, grelhado|Sardinha, assada|Sardinha, conserva em óleo|Sardinha, frita|Sardinha, inteira, crua|Tucunaré, filé, congelado, cru|Apresuntado|Caldo de carne, tablete|Caldo de galinha, tablete|Carne, bovina, acém, moído, cozido|Carne, bovina, acém, moído, cru|Carne, bovina, acém, sem gordura, cozido|Carne, bovina, acém, sem gordura, cru|Carne, bovina, almôndegas, cruas|Carne, bovina, almôndegas, fritas|Carne, bovina, bucho, cozido|Carne, bovina, bucho, cru|Carne, bovina, capa de contra-filé, com gordura, crua|Carne, bovina, capa de contra-filé, com gordura, grelhada|Carne, bovina, capa de contra-filé, sem gordura, crua|Carne, bovina, capa de contra-filé, sem gordura, grelhada|Carne, bovina, charque, cozido|Carne, bovina, charque, cru|Carne, bovina, contra-filé, à milanesa|Carne, bovina, contra-filé de costela, cru|Carne, bovina, contra-filé de costela, grelhado|Carne, bovina, contra-filé, com gordura, cru|Carne, bovina, contra-filé, com gordura, grelhado|Carne, bovina, contra-filé, sem gordura, cru|Carne, bovina, contra-filé, sem gordura, grelhado|Carne, bovina, costela, assada|Carne, bovina, costela, crua|Carne, bovina, coxão duro, sem gordura, cozido|Carne, bovina, coxão duro, sem gordura, cru|Carne, bovina, coxão mole, sem gordura, cozido|Carne, bovina, coxão mole, sem gordura, cru|Carne, bovina, cupim, assado|Carne, bovina, cupim, cru|Carne, bovina, fígado, cru|Carne, bovina, fígado, grelhado|Carne, bovina, filé mingnon, sem gordura, cru|Carne, bovina, filé mingnon, sem gordura, grelhado|Carne, bovina, flanco, sem gordura, cozido|Carne, bovina, flanco, sem gordura, cru|Carne, bovina, fraldinha, com gordura, cozida|Carne, bovina, fraldinha, com gordura, crua|Carne, bovina, lagarto, cozido|Carne, bovina, lagarto, cru|Carne, bovina, língua, cozida|Carne, bovina, língua, crua|Carne, bovina, maminha, crua|Carne, bovina, maminha, grelhada|Carne, bovina, miolo de alcatra, sem gordura, cru|Carne, bovina, miolo de alcatra, sem gordura, grelhado|Carne, bovina, músculo, sem gordura, cozido|Carne, bovina, músculo, sem gordura, cru|Carne, bovina, paleta, com gordura, crua|Carne, bovina, paleta, sem gordura, cozida|Carne, bovina, paleta, sem gordura, crua|Carne, bovina, patinho, sem gordura, cru|Carne, bovina, patinho, sem gordura, grelhado|Carne, bovina, peito, sem gordura, cozido|Carne, bovina, peito, sem gordura, cru|Carne, bovina, picanha, com gordura, crua|Carne, bovina, picanha, com gordura, grelhada|Carne, bovina, picanha, sem gordura, crua|Carne, bovina, picanha, sem gordura, grelhada|Carne, bovina, seca, cozida|Carne, bovina, seca, crua|Coxinha de frango, frita|Croquete, de carne, cru|Croquete, de carne, frito|Empada de frango, pré-cozida, assada|Empada, de frango, pré-cozida|Frango, asa, com pele, crua|Frango, caipira, inteiro, com pele, cozido|Frango, caipira, inteiro, sem pele, cozido|Frango, coração, cru|Frango, coração, grelhado|Frango, coxa, com pele, assada|Frango, coxa, com pele, crua|Frango, coxa, sem pele, cozida|Frango, coxa, sem pele, crua|Frango, fígado, cru|Frango, filé, à milanesa|Frango, inteiro, com pele, cru|Frango, inteiro, sem pele, assado|Frango, inteiro, sem pele, cozido|Frango, inteiro, sem pele, cru|Frango, peito, com pele, assado|Frango, peito, com pele, cru|Frango, peito, sem pele, cozido|Frango, peito, sem pele, cru|Frango, peito, sem pele, grelhado|Frango, sobrecoxa, com pele, assada|Frango, sobrecoxa, com pele, crua|Frango, sobrecoxa, sem pele, assada|Frango, sobrecoxa, sem pele, crua|Hambúrguer, bovino, cru|Hambúrguer, bovino, frito|Hambúrguer, bovino, grelhado|Lingüiça, frango, crua|Lingüiça, frango, frita|Lingüiça, frango, grelhada|Lingüiça, porco, crua|Lingüiça, porco, frita|Lingüiça, porco, grelhada|Mortadela|Peru, congelado, assado|Peru, congelado, cru|Porco, bisteca, crua|Porco, bisteca, frita|Porco, bisteca, grelhada|Porco, costela, assada|Porco, costela, crua|Porco, lombo, assado|Porco, lombo, cru|Porco, orelha, salgada, crua|Porco, pernil, assado|Porco, pernil, cru|Porco, rabo, salgado, cru|Presunto, com capa de gordura|Presunto, sem capa de gordura|Quibe, assado|Quibe, cru|Quibe, frito|Salame|Toucinho, cru|Toucinho, frito|Bebida láctea, pêssego|Creme de Leite|Iogurte, natural|Iogurte, natural, desnatado|Iogurte, sabor abacaxi|Iogurte, sabor morango|Iogurte, sabor pêssego|Leite, condensado|Leite, de cabra|Leite, de vaca, achocolatado|Leite, de vaca, desnatado, pó|Leite, de vaca, desnatado, UHT|Leite, de vaca, integral|Leite, de vaca, integral, pó|Leite, fermentado|Queijo, minas, frescal|Queijo, minas, meia cura|Queijo, mozarela|Queijo, parmesão|Queijo, pasteurizado|Queijo, petit suisse, morango|Queijo, prato|Queijo, requeijão, cremoso|Queijo, ricota|Bebida isotônica, sabores variados|Café, infusão 10%|Cana, aguardente 1|Cana, caldo de|Cerveja, pilsen 2|Chá, erva-doce, infusão 5%|Chá, mate, infusão 5%|Chá, preto, infusão 5%|Coco, água de|Refrigerante, tipo água tônica|Refrigerante, tipo cola|Refrigerante, tipo guaraná|Refrigerante, tipo laranja|Refrigerante, tipo limão|Omelete, de queijo|Ovo, de codorna, inteiro, cru|Ovo, de galinha, clara, cozida/10minutos|Ovo, de galinha, gema, cozida/10minutos|Ovo, de galinha, inteiro, cozido/10minutos|Ovo, de galinha, inteiro, cru|Ovo, de galinha, inteiro, frito|Achocolatado, pó|Açúcar, cristal|Açúcar, mascavo|Açúcar, refinado|Chocolate, ao leite|Chocolate, ao leite, com castanha do Pará|Chocolate, ao leite, dietético|Chocolate, meio amargo|Cocada branca|Doce, de abóbora, cremoso|Doce, de leite, cremoso|Geléia, mocotó, natural|Glicose de milho|Maria mole|Maria mole, coco queimado|Marmelada|Mel, de abelha|Melado|Quindim|Rapadura|Café, pó, torrado|Capuccino, pó|Fermento em pó, químico|Fermento, biológico, levedura, tablete|Gelatina, sabores variados, pó|Sal, dietético|Sal, grosso|Shoyu|Tempero a base de sal|Azeitona, preta, conserva|Azeitona, verde, conserva|Chantilly, spray, com gordura vegetal|Leite, de coco|Maionese, tradicional com ovos|Acarajé|Arroz carreteiro|Baião de dois, arroz e feijão-de-corda|Barreado|Bife à cavalo, com contra filé|Bolinho de arroz|Camarão à baiana|Charuto, de repolho|Cuscuz, de milho, cozido com sal|Cuscuz, paulista|Cuxá, molho|Dobradinha|Estrogonofe de carne|Estrogonofe de frango|Feijão tropeiro mineiro|L|Frango, com açafrão|Macarrão, molho bolognesa|Maniçoba|Quibebe|Salada, de legumes, com maionese|Salada, de legumes, cozida no vapor|Salpicão, de frango|Sarapatel|Tabule|Tacacá|Tapioca, com manteiga|Tucupi, com pimenta-de-cheiro|Vaca atolada|Vatapá|Virado à paulista|Yakisoba|Amendoim, grão, cru|Amendoim, torrado, salgado|Ervilha, em vagem|Ervilha, enlatada, drenada|Feijão, carioca, cozido|Feijão, carioca, cru|Feijão, fradinho, cozido|Feijão, fradinho, cru|Feijão, jalo, cozido|Feijão, jalo, cru|Feijão, preto, cozido|Feijão, preto, cru|Feijão, rajado, cozido|Feijão, rajado, cru|Feijão, rosinha, cozido|Feijão, rosinha, cru|Feijão, roxo, cozido|Feijão, roxo, cru|Grão-de-bico, cru|Guandu, cru|Lentilha, cozida|Lentilha, crua|Paçoca, amendoim|Pé-de-moleque, amendoim|Soja, farinha|Soja, extrato solúvel, natural, fluido|Soja, extrato solúvel, pó|Soja, queijo (tofu)|Tremoço, cru|Tremoço, em conserva|Amêndoa, torrada, salgada|Castanha-de-caju, torrada, salgada|Castanha-do-Brasil, crua|Coco, cru|Coco,  verde, cru|Farinha, de mesocarpo de babaçu, crua|Gergelim, semente|Linhaça, semente|Pinhão, cozido|Pupunha, cozida|Noz, crua".split("|");
  const TACO_GROUPS = [[63, "Cereais e derivados"], [162, "Verduras, hortaliças e derivados"], [258, "Frutas e derivados"], [272, "Gorduras e óleos"], [322, "Pescados e frutos do mar"], [445, "Carnes e derivados"], [469, "Leite e derivados"], [483, "Bebidas (alcoólicas e não alcoólicas)"], [490, "Ovos e derivados"], [510, "Produtos açucarados"], [519, "Miscelâneas"], [524, "Outros alimentos industrializados"], [556, "Alimentos preparados"], [586, "Leguminosas e derivados"], [597, "Nozes e sementes"]];
  function tacoGroup(number) {
    for (let i = 0; i < TACO_GROUPS.length; i++) if (number <= TACO_GROUPS[i][0]) return TACO_GROUPS[i][1];
    return "TACO · NEPA/Unicamp";
  }
  function repairTacoFoods(list) {
    let changed = 0;
    (list || []).forEach(function (food) {
      if (!food || food.dataSource !== "TACO · NEPA/Unicamp") return;
      const number = /^\d+$/.test(String(food.name || "").trim()) ? Number(food.name) : null;
      if (number && TACO_NAMES[number - 1]) {
        food.name = TACO_NAMES[number - 1];
        food.category = tacoGroup(number);
        food.sourceId = String(number);
        changed++;
      }
    });
    return changed;
  }

  function normalizeState(parsed) {
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.patients)) return null;
    parsed.patients = parsed.patients.filter(function (p) { return p && typeof p === "object" && p.id && p.name; });
    ["appointments", "plans", "notes", "evolutions", "checkins", "packages", "payments", "recipes", "planTemplates", "workoutLogs"].forEach(function (k) {
      if (!Array.isArray(parsed[k])) parsed[k] = [];
    });
    if (!parsed.config || typeof parsed.config !== "object") parsed.config = {};
    if (!parsed.shoppingChecked || typeof parsed.shoppingChecked !== "object") parsed.shoppingChecked = {};
    if (!parsed.tombstones || typeof parsed.tombstones !== "object" || Array.isArray(parsed.tombstones)) parsed.tombstones = {};
    if (typeof parsed.configUpdatedAt !== "string") parsed.configUpdatedAt = "";
    if (!parsed.customFoods || !Array.isArray(parsed.customFoods)) parsed.customFoods = [];
    repairTacoFoods(parsed.customFoods);
    if (!Array.isArray(parsed.workouts)) parsed.workouts = [];
    if (!Array.isArray(parsed.customExercises)) parsed.customExercises = [];
    ["appointments","notes","evolutions","checkins","packages","payments","recipes","planTemplates","customFoods","customExercises","workoutLogs"].forEach(function (k) {
      parsed[k] = parsed[k].filter(function (x) { return x && typeof x === "object"; });
    });
    parsed.plans = parsed.plans.filter(function (pl) { return pl && typeof pl === "object"; });
    parsed.plans.forEach(function (pl) {
      if (!Array.isArray(pl.meals)) pl.meals = [];
      pl.meals = pl.meals.filter(function (m) { return m && typeof m === "object"; });
      if (!pl.days || typeof pl.days !== "object" || Array.isArray(pl.days)) pl.days = {};
      Object.keys(pl.days).forEach(function (d) {
        if (!Array.isArray(pl.days[d])) { delete pl.days[d]; return; }
        pl.days[d] = pl.days[d].filter(function (m) { return m && typeof m === "object"; });
        pl.days[d].forEach(function (m) { if (!Array.isArray(m.items)) m.items = []; m.items = m.items.filter(function (it) { return it && it.foodId; }); });
      });
      pl.meals.forEach(function (m) {
        if (!Array.isArray(m.items)) m.items = [];
        m.items = m.items.filter(function (it) { return it && typeof it === "object" && it.foodId; });
        m.items.forEach(function (it) { it.grams = Math.min(5000, Math.max(0, numOr(it.grams, 0))); });
      });
    });
    parsed.packages.forEach(function (pk) {
      pk.total = Math.max(0, Math.round(numOr(pk.total, 0)));
      pk.used = Math.min(pk.total, Math.max(0, Math.round(numOr(pk.used, 0))));
      if (!Array.isArray(pk.sessionLog)) pk.sessionLog = [];
    });
    parsed.payments.forEach(function (py) { py.amount = numOr(py.amount, 0); });
    parsed.checkins.forEach(function (ck) {
      if (ck.adherence != null) ck.adherence = Math.min(5, Math.max(1, numOr(ck.adherence, 3)));
      if (ck.hunger != null) ck.hunger = Math.min(5, Math.max(1, numOr(ck.hunger, 3)));
      if (ck.water != null) ck.water = Math.min(10, Math.max(0, numOr(ck.water, 0)));
      if (ck.sleep != null) ck.sleep = Math.min(24, Math.max(0, numOr(ck.sleep, 0)));
    });
    parsed.workouts = parsed.workouts.filter(function (w) { return w && typeof w === "object"; });
    parsed.workouts.forEach(function (w) {
      if (!Array.isArray(w.sessions)) w.sessions = [];
      w.sessions = w.sessions.filter(function (x) { return x && typeof x === "object"; });
      w.sessions.forEach(function (sess) { if (!Array.isArray(sess.exercises)) sess.exercises = []; });
    });
    // v39: campo opcional em branco virava 0 e distorcia variação/gráfico.
    parsed.evolutions.forEach(function (r) {
      ["weight", "waist", "leanMass", "bodyFat"].forEach(function (k) {
        if (!(Number(r[k]) > 0)) r[k] = null;
      });
      if (r.measurements) Object.keys(r.measurements).forEach(function (k) {
        if (!(Number(r.measurements[k]) > 0)) delete r.measurements[k];
      });
    });
    parsed.patients.forEach(function (p) {
      if (p.target) p.target = normalizedTarget(p.target);
      const records = parsed.evolutions.filter(function (e) { return e.patientId === p.id; })
        .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      if (!(Number(p.weight) > 0)) {
        const lw = lastValidRecord(records, "weight");
        if (lw) p.weight = lw.weight;
      }
      // Ficha dizia "sem medidas" com cintura na evolução: completa o que falta.
      p.measurements = p.measurements || {};
      ["neck", "waist", "hip", "arm", "thigh", "calf"].forEach(function (k) {
        if (Number(p.measurements[k]) > 0) return;
        for (let i = records.length - 1; i >= 0; i--) {
          const v = k === "waist" ? records[i].waist : (records[i].measurements && records[i].measurements[k]);
          if (Number(v) > 0) {
            p.measurements[k] = v;
            if (!p.measurements.date) p.measurements.date = records[i].date;
            break;
          }
        }
      });
    });
    parsed.plans.forEach(function (pl) { if (pl.target) pl.target = normalizedTarget(pl.target); });
    return parsed;
  }
  // v43: se o estado salvo não puder ser lido, tenta recuperar da cópia de
  // segurança (snapshot/quarentena) antes de cair no exemplo, e nunca deixa
  // o exemplo sobrescrever o dado original sem cópia guardada.
  let loadFellBack = false;
  let loadFailedRaw = null;
  function tryParseState(raw) {
    if (!raw) return null;
    try { return normalizeState(JSON.parse(raw)); } catch (e) { return null; }
  }
  function quarantineRaw(raw) {
    try { localStorage.setItem(STORAGE_KEY + "_corrompido_" + todayISO(), raw); return true; }
    catch (e) {
      try { localStorage.setItem(STORAGE_KEY + "_corrompido", raw); return true; }
      catch (e2) { return false; }
    }
  }
  function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (raw) {
      const parsed = tryParseState(raw);
      if (parsed) return parsed;
      console.warn("Estado local ilegível; tentando recuperar da cópia de segurança.");
      if (!quarantineRaw(raw)) loadFailedRaw = raw;
      const candidates = [];
      try {
        const snap = JSON.parse(localStorage.getItem(STORAGE_KEY + "_snapshot") || "null");
        if (snap && snap.raw) candidates.push(snap.raw);
      } catch (e) {}
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.indexOf(STORAGE_KEY + "_corrompido") === 0) {
            const v = localStorage.getItem(k);
            if (v && v !== raw) candidates.push(v);
          }
        }
      } catch (e) {}
      for (let i = 0; i < candidates.length; i++) {
        const recovered = tryParseState(candidates[i]);
        if (recovered) {
          setTimeout(function () { toast("Dados recuperados da cópia de segurança deste aparelho."); }, 600);
          return recovered;
        }
      }
      loadFellBack = true;
      setTimeout(function () { toast("Dados locais ilegíveis foram guardados em quarentena. Restaure um backup em Configurações.", true); }, 600);
    }
    return normalizeState(D.sampleState()) || D.sampleState();
  }
  function saveState() {
    if (loadFailedRaw) {
      if (quarantineRaw(loadFailedRaw)) loadFailedRaw = null;
      else { toast("Não foi possível guardar cópia dos dados anteriores; nada foi sobrescrito.", true); return; }
    }
    state.updatedAt = new Date().toISOString();
    try { stampEntitiesAndTombstones(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); } catch (e) {}
    rebuildFoodMap();
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { toast("Não foi possível salvar neste navegador: " + e.message, true); }
    // v102: pendencia persistida. Fechar o app antes do push nao perde o
    // envio: na proxima abertura/volta de foco ela e empurrada.
    try { localStorage.setItem(STORAGE_KEY + "_cloud_dirty", new Date().toISOString()); } catch (e) {}
    scheduleCloudPush();
  }

  // v73: sem isto, editar paciente/plano nao mudava updatedAt (merge escolhia
  // pelo tamanho do JSON) e excluir ressuscitava no sync (uniao sem lapide).
  const ENTITY_KEYS = ["patients","appointments","plans","notes","evolutions","checkins","packages","payments","recipes","planTemplates","workouts","customFoods","customExercises","workoutLogs"];
  function stampEntitiesAndTombstones(prev) {
    if (!prev || typeof prev !== "object") return;
    const now = new Date().toISOString();
    state.tombstones = Object.assign({}, prev.tombstones || {}, state.tombstones || {});
    ENTITY_KEYS.forEach(function (k) {
      const oldMap = new Map((Array.isArray(prev[k]) ? prev[k] : []).filter(function (x) { return x && x.id; }).map(function (x) { return [x.id, x]; }));
      const newIds = new Set();
      (Array.isArray(state[k]) ? state[k] : []).forEach(function (x) {
        if (!x || !x.id) return;
        newIds.add(x.id);
        const o = oldMap.get(x.id);
        if (o) {
          const a = Object.assign({}, o); delete a.updatedAt;
          const b = Object.assign({}, x); delete b.updatedAt;
          if (JSON.stringify(a) !== JSON.stringify(b)) x.updatedAt = now;
        } else if (!x.updatedAt) x.updatedAt = now;
        const t = state.tombstones[x.id];
        if (t && Date.parse(t) <= Date.parse(x.updatedAt || now)) delete state.tombstones[x.id];
      });
      oldMap.forEach(function (o, id) { if (!newIds.has(id)) state.tombstones[id] = now; });
    });
    if (JSON.stringify(prev.config || {}) !== JSON.stringify(state.config || {})) state.configUpdatedAt = now;
    const cut = Date.now() - 180 * 864e5;
    Object.keys(state.tombstones).forEach(function (id) { if (!(Date.parse(state.tombstones[id]) >= cut)) delete state.tombstones[id]; });
  }
  let cloudTimer = null;
  let cloudRetryTimer = null;
  let cloudRetryCount = 0;
  let cloudChain = Promise.resolve();
  let syncPromise = null;
  function cloudDirtyAt() { try { return localStorage.getItem(STORAGE_KEY + "_cloud_dirty") || ""; } catch (e) { return ""; } }
  function clearCloudDirtyIfUnchanged(stamp) {
    try { if (cloudDirtyAt() === stamp) localStorage.removeItem(STORAGE_KEY + "_cloud_dirty"); } catch (e) {}
  }
  // v102: fila unica. Push e pull nunca rodam ao mesmo tempo (antes os dois
  // baixavam-mesclavam-empurravam em paralelo e um sobrescrevia o outro).
  function enqueueCloud(fn) {
    const run = cloudChain.then(fn, fn);
    cloudChain = run.catch(function () {});
    return run;
  }
  function scheduleCloudRetry() {
    clearTimeout(cloudRetryTimer);
    const waits = [5000, 15000, 30000, 60000];
    const wait = waits[Math.min(cloudRetryCount, waits.length - 1)];
    cloudRetryCount++;
    cloudRetryTimer = setTimeout(function () { syncFromCloud({ silent: true }); }, wait);
  }
  function isSampleOnlyState(st) {
    const ps = (st && st.patients) || [];
    return ps.length > 0 && ps.every(function (x) { return /@exemplo\.invalid$/.test(String(x.email || "")); });
  }
  function cloudStatus() { return window.__cloudStatus || { mode: "local" }; }
  function setCloudStatus(patch) {
    window.__cloudStatus = Object.assign({ mode: "local", lastSync: "", error: "" }, window.__cloudStatus || {}, patch || {});
    const el = document.getElementById("cloud-status");
    if (el) el.innerHTML = cloudStatusHTML();
    updateCloudPill();
  }
  // v102: aviso visivel fora dos Ajustes. Conta desconectada ou erro de sync
  // nao pode ficar escondido: era assim que paciente "sumia" entre aparelhos.
  function updateCloudPill() {
    if (!document.body) return;
    const st = window.__cloudStatus || { mode: "local" };
    let pill = document.getElementById("cloud-pill");
    const show = st.mode === "error" || st.mode === "signedout";
    if (!show) { if (pill) pill.remove(); return; }
    if (!pill) {
      pill = document.createElement("button");
      pill.id = "cloud-pill";
      pill.type = "button";
      pill.setAttribute("style", "position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:50%;transform:translateX(-50%);z-index:2147483001;max-width:92vw;padding:8px 14px;border-radius:999px;border:1px solid rgba(0,0,0,.25);background:#b3202f;color:#fff;font:600 13px/1.3 system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.3);cursor:pointer");
      pill.addEventListener("click", function () { ui.tab = "mais"; ui.sub = "settings"; render(); });
      document.body.appendChild(pill);
    }
    pill.textContent = st.mode === "signedout"
      ? "Conta desconectada — dados só neste aparelho. Toque para entrar."
      : "Sem sincronizar — toque para ver o erro e tentar de novo.";
  }
  function cloudStatusHTML() {
    const st = window.__cloudStatus || { mode: "local" };
    if (st.mode === "syncing") return '<span class="badge badge-warn">Sincronizando…</span>';
    if (st.mode === "online") return '<span class="badge badge-ok">Sincronizado</span>' + (st.lastSync ? '<span class="small muted"> · ' + esc(st.lastSync) + '</span>' : '');
    if (st.mode === "error") return '<span class="badge badge-danger">Sem sincronizar</span>' + (st.error ? '<div class="small muted" style="margin-top:4px">' + esc(st.error) + '</div>' : '');
    if (st.mode === "signedout") return '<span class="badge">Conta desconectada</span>';
    return '<span class="badge">Somente neste aparelho</span>';
  }

  // v102: sync em segundo plano nao pode apagar o que ele esta digitando.
  let cloudRenderPending = false;
  function renderFromCloud() {
    const a = document.activeElement;
    const typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || "");
    if (typing || ui.modalStack.length) { cloudRenderPending = true; return; }
    render();
  }
  document.addEventListener("focusout", function () {
    if (cloudRenderPending && !ui.modalStack.length) {
      setTimeout(function () {
        const a = document.activeElement;
        if (cloudRenderPending && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName || ""))) {
          cloudRenderPending = false; render();
        }
      }, 50);
    }
  });
  // v69: merge por entidade. Estado inteiro LWW fazia treino sumir quando
  // outro aparelho (mais novo no relogio, mais velho no dado) empurrava por cima.
  function entityTime(x){return Date.parse((x&&(x.updatedAt||x.updated_at||x.createdAt||x.created_at||x.date))||"")||0}
  function entityScore(x){try{let n=JSON.stringify(x).length;if(x&&Array.isArray(x.sessions))n+=x.sessions.reduce((a,se)=>a+((se.exercises||[]).length*1000),0);return n}catch(e){return 0}}
  function mergeArray(a,b,tomb){const m=new Map();[...(a||[]),...(b||[])].forEach(x=>{if(!x||typeof x!=="object")return;const id=x.id||JSON.stringify(x);const cur=m.get(id);if(!cur){m.set(id,x);return}const tx=entityTime(x),tc=entityTime(cur);if(tx>tc||(tx===tc&&entityScore(x)>entityScore(cur)))m.set(id,x)});return[...m.values()].filter(x=>{const t=tomb&&x.id?tomb[x.id]:null;return !t||entityTime(x)>Date.parse(t)})}
  function mergeStates(local,remote){
    if(!remote)return local; if(!local)return remote;
    const lt=Date.parse(local.updatedAt||"")||0, rt=Date.parse(remote.updatedAt||"")||0;
    const out=Object.assign({},rt>=lt?remote:local);
    const tomb=Object.assign({},remote.tombstones||{});
    Object.keys(local.tombstones||{}).forEach(id=>{if(!tomb[id]||Date.parse(local.tombstones[id])>Date.parse(tomb[id]))tomb[id]=local.tombstones[id]});
    out.tombstones=tomb;
    ENTITY_KEYS.forEach(k=>{out[k]=mergeArray(local[k],remote[k],tomb)});
    const lct=Date.parse(local.configUpdatedAt||"")||lt, rct=Date.parse(remote.configUpdatedAt||"")||rt;
    out.config=Object.assign({},(lct>=rct?remote:local).config||{},(lct>=rct?local:remote).config||{});
    out.configUpdatedAt=new Date(Math.max(lct,rct)).toISOString();
    out.shoppingChecked=Object.assign({},(lt>=rt?remote:local).shoppingChecked||{},(lt>=rt?local:remote).shoppingChecked||{});
    out.updatedAt=new Date(Math.max(lt,rt)).toISOString();
    return normalizeState(out)||out;
  }
  function scheduleCloudPush() {
    const cloud = window.NutriCloud;
    if (!cloud || !cloud.hasConfig()) return;
    if (!cloud.isLoggedIn()) { setCloudStatus({ mode: "signedout", error: "" }); return; }
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(function () { pushToCloud(); }, 400);
  }
  function pushToCloud() { return enqueueCloud(pushToCloudInner); }
  async function pushToCloudInner() {
    const cloud = window.NutriCloud;
    if (!cloud || !cloud.hasConfig()) return;
    if (!cloud.isLoggedIn()) { setCloudStatus({ mode: "signedout", error: "" }); return; }
    const dirtyStamp = cloudDirtyAt();
    setCloudStatus({ mode: "syncing", error: "" });
    try {
      const remote=await cloud.pullState(); // v73: erro aqui aborta; antes empurrava local por cima
      if(remote&&remote.state){const merged=mergeStates(state,normalizeState(remote.state));if(JSON.stringify(merged)!==JSON.stringify(state)){state=merged;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state))}catch(e){} if(!ui.modalStack.length)renderFromCloud();}}
      const ok=await cloud.pushState(state);
      if(!ok)throw new Error("Sessao expirada ou conta desconectada neste aparelho. Entre de novo em Ajustes.");
      clearCloudDirtyIfUnchanged(dirtyStamp);
      cloudRetryCount = 0;
      const t = new Date();
      setCloudStatus({ mode: "online", lastSync: String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0"), error: "" });
      if (cloudDirtyAt()) scheduleCloudPush();
    } catch (e) {
      setCloudStatus({ mode: "error", error: e.message || "Falha ao sincronizar." });
      scheduleCloudRetry();
    }
  }
  function syncFromCloud(opts) {
    if (syncPromise) return syncPromise;
    syncPromise = enqueueCloud(function () { return syncFromCloudInner(opts); })
      .finally(function () { syncPromise = null; });
    return syncPromise;
  }
  async function syncFromCloudInner(opts) {
    const cloud = window.NutriCloud;
    opts = opts || {};
    if (!cloud || !cloud.hasConfig() || !cloud.isLoggedIn()) {
      setCloudStatus({ mode: "signedout", error: "" });
      if (opts.toast) toast("Conta desconectada neste aparelho. Entre em Ajustes → Conta e sincronização para sincronizar.", true);
      return;
    }
    if (!opts.silent) setCloudStatus({ mode: "syncing", error: "" });
    const dirtyStamp = cloudDirtyAt();
    try {
      const remote = await cloud.pullState();
      const uidNow = cloud.user() && cloud.user().id;
      let ownerBefore = "";
      try { ownerBefore = localStorage.getItem(STORAGE_KEY + "_cloud_owner") || ""; } catch (e) {}
      const accountSwitched = !!(ownerBefore && uidNow && ownerBefore !== uidNow);
      const beforeJSON = JSON.stringify(state);
      if (remote && remote.state) {
        const remoteState = normalizeState(remote.state);
        if (remoteState) {
          snapshotState("antes-de-sincronizar");
          const localHasData=((state.patients||[]).length||(state.workouts||[]).length) && !isSampleOnlyState(state);
          // Troca de conta no mesmo aparelho: dado da conta anterior nao
          // mescla na nova. Exemplo ficticio tambem nao polui a conta real.
          state=(loadFellBack||!localHasData||accountSwitched)?remoteState:mergeStates(state,remoteState);
          loadFellBack=false; loadFailedRaw=null;
          try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state))}catch(e){}
          if (JSON.stringify(state) !== beforeJSON) {
            if(!ui.modalStack.length)renderFromCloud();
            else if (!opts.silent) toast("Dados atualizados da nuvem. Feche esta janela para ver.");
          }
          // So empurra se algo mudou ou ha pendencia local: empurrar a cada
          // busca periodica criava corrida com o outro aparelho e gasto a toa.
          if (JSON.stringify(state) !== JSON.stringify(remoteState) || dirtyStamp) {
            const ok=await cloud.pushState(state); if(!ok)throw new Error("Sessao expirada ou conta desconectada neste aparelho. Entre de novo em Ajustes.");
          }
        }
      } else if (!loadFellBack) {
        if (accountSwitched) {
          snapshotState("antes-de-trocar-de-conta");
          state = normalizeState({ patients: [] }) || state;
          try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state))}catch(e){}
          if(!ui.modalStack.length)render();
        }
        const ok=await cloud.pushState(state); if(!ok)throw new Error("Sessao expirada ou conta desconectada neste aparelho. Entre de novo em Ajustes.");
      }
      if (uidNow) { try { localStorage.setItem(STORAGE_KEY + "_cloud_owner", uidNow); } catch (e) {} }
      clearCloudDirtyIfUnchanged(dirtyStamp);
      cloudRetryCount = 0;
      const t = new Date();
      setCloudStatus({ mode: "online", lastSync: String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0"), error: "" });
      if (opts.toast) toast("Conta conectada. Seus dados vão sincronizar.");
      if (cloudDirtyAt()) scheduleCloudPush();
    } catch (e) {
      setCloudStatus({ mode: "error", error: e.message || "Falha ao sincronizar." });
      if (opts.toast) toast("Entrou, mas não deu para sincronizar: " + (e.message || "erro"), true);
      scheduleCloudRetry();
    }
  }
  function applyTheme() {
    const theme = cfg().defaultTheme;
    const valid = CFG.themes.some(function (t) { return t.id === theme; });
    document.documentElement.setAttribute("data-theme", valid ? theme : "salvia");
    document.documentElement.setAttribute("data-glass", cfg().translucent ? "on" : "off");
    document.title = cfg().appName;
  }

  function getPatient(id) { return state.patients.find(function (p) { return p.id === id; }) || null; }
  function getPlan(id) { return state.plans.find(function (p) { return p.id === id; }) || null; }
  function patientName(id) { const p = getPatient(id); return p ? p.name : "Paciente removido"; }
  function patientAllergenKeys(p) {
    if (!p) return [];
    const txt = norm((p.allergies || []).concat(p.intolerances || []).join(" "));
    return Object.keys(D.ALLERGEN_LABELS).filter(function (k) {
      const nk = norm(k);
      const singular = nk.endsWith("s") ? nk.slice(0, -1) : nk;
      return txt.includes(nk) || txt.includes(singular);
    });
  }
  function allergenConflict(food, patient) {
    if (!food || !patient) return [];
    const pk = patientAllergenKeys(patient);
    return (food.allergens || []).filter(function (a) { return pk.includes(a); });
  }
  function allergenLabelList(keys) {
    return keys.map(function (k) { return D.ALLERGEN_LABELS[k] || k; }).join(", ");
  }
  // v39: meta padrão coerente — 125*4 + 222*4 + 68*9 = 2000 kcal exatas.
  function defaultTarget() { return { kcal: 2000, p: 125, c: 222, f: 68 }; }
  function normalizedTarget(t) {
    if (!t || !(Number(t.kcal) > 0)) return defaultTarget();
    // Migra só o padrão antigo exato (2000 kcal com macros somando ~1740).
    if (Number(t.kcal) === 2000 && Number(t.p) === 100 && Number(t.c) === 200 && Number(t.f) === 60) return defaultTarget();
    return { kcal: Number(t.kcal) || 2000, p: Number(t.p) || 0, c: Number(t.c) || 0, f: Number(t.f) || 0 };
  }
  function targetMacroKcal(t) { t = normalizedTarget(t); return Math.round(t.p * 4 + t.c * 4 + t.f * 9); }
  function targetMismatch(t) {
    t = normalizedTarget(t);
    const diff = targetMacroKcal(t) - t.kcal;
    return Math.abs(diff) > Math.max(100, t.kcal * 0.10) ? diff : 0;
  }
  function confirmTargetMismatch(form, t, proceed) {
    const diff = targetMismatch(t);
    if (!diff || form._targetOk) return false;
    confirmAction("Meta e macros não batem",
      "Os macros somam ~" + targetMacroKcal(t) + " kcal, " + Math.abs(diff) + " kcal " + (diff > 0 ? "acima" : "abaixo") + " da meta de " + n(t.kcal, 0) + " kcal.",
      function () { form._targetOk = true; proceed(); },
      { okLabel: "Salvar mesmo assim", extra: "Se foi intencional (ex.: proteína alta com déficit), pode salvar. Senão, volte e ajuste os macros." });
    return true;
  }
  function planAllergenConflicts(plan) {
    const patient = plan ? getPatient(plan.patientId) : null;
    const out = [];
    if (!plan || !patient) return out;
    (plan.meals || []).forEach(function (meal) {
      (meal.items || []).forEach(function (it) {
        const food = FOOD_MAP[it.foodId];
        const keys = food ? allergenConflict(food, patient) : [];
        if (food && keys.length) out.push({ food: food, meal: meal, keys: keys });
      });
    });
    return out;
  }
  function guardPlanSafety(plan, verb, proceed, opts) {
    if (!plan) return;
    const conflicts = planAllergenConflicts(plan);
    const t = planTotals(plan), target = normalizedTarget(plan.target);
    const over = !(opts && opts.allergenOnly) && target.kcal > 0 && t.kcal > target.kcal * 1.05;
    if (!conflicts.length && !over) { proceed(); return; }
    const parts = [];
    if (conflicts.length) parts.push(conflicts.map(function (c) {
      return c.food.name + " (" + allergenLabelList(c.keys) + ", " + c.meal.name + ")";
    }).join("; "));
    if (over) parts.push("total de " + n(t.kcal, 0) + " kcal, " + n(t.kcal - target.kcal, 0) + " kcal acima da meta de " + n(target.kcal, 0) + " kcal");
    confirmAction(conflicts.length ? "Alerta de alergia no plano" : "Plano acima da meta",
      "Antes de " + verb + ": " + parts.join(" · ") + ".",
      proceed,
      { danger: !!conflicts.length, okLabel: verb.charAt(0).toUpperCase() + verb.slice(1) + " mesmo assim",
        extra: conflicts.length ? "Confira a ficha de " + patientName(plan.patientId) + ". O ideal é trocar os itens marcados como alérgeno antes de entregar o plano." : "Use “Ajustar para a meta” ou revise as porções se o excesso não foi intencional." });
    if (opts && opts.onCancel) {
      const wrap = ui.modalStack[ui.modalStack.length - 1];
      const cancelBtn = wrap && wrap.querySelector("[data-act='close-modal']");
      if (cancelBtn) cancelBtn.addEventListener("click", function () { setTimeout(opts.onCancel, 0); });
    }
  }
  function apptDateTime(a) {
    const d = parseISO(a && a.date);
    const parts = String((a && a.time) || "00:00").split(":");
    d.setHours(Number(parts[0]) || 0, Number(parts[1]) || 0, 0, 0);
    return d;
  }
  function isApptLate(a) {
    return !!a && (a.status === "aguardando" || a.status === "confirmada") && apptDateTime(a) < new Date();
  }
  function endOfWeekISO() {
    const d = new Date(); d.setHours(12, 0, 0, 0);
    const add = (7 - d.getDay()) % 7; // domingo desta semana
    d.setDate(d.getDate() + add);
    return D.isoDate(d);
  }
  function validMetric(v) { const x = Number(v); return isFinite(x) && x > 0 ? x : null; }
  function firstValidRecord(records, field) {
    return (records || []).find(function (r) { return validMetric(r[field]) != null; }) || null;
  }
  function lastValidRecord(records, field) {
    const list = (records || []).filter(function (r) { return validMetric(r[field]) != null; });
    return list.length ? list[list.length - 1] : null;
  }
  function metricText(records, field, unit) {
    const r = lastValidRecord(records, field);
    return r ? n(r[field], 1) + unit : "—";
  }
  function mlDensity(food) { return (food && Number(food.mlDensity) > 0) ? Number(food.mlDensity) : 1; }
  function scoopGrams(food) { return (food && Number(food.scoopGrams) > 0) ? Number(food.scoopGrams) : 30; }
  function qtyLabel(food, grams) {
    const u = food && food.unit;
    if (u === "ml") return n(grams / mlDensity(food), 0) + " ml";
    if (u === "scoop") { const c = grams / scoopGrams(food); return n(c, c % 1 === 0 ? 0 : 1) + " scoop" + (c > 1.05 ? "s" : ""); }
    return n(grams, 0) + " g";
  }
  function foodUnits(food) {
    if (!food) return [];
    if (food.unit === "ml") return [{ label: "100 ml", grams: Math.round(100 * mlDensity(food) * 10) / 10 }].concat(food.portions || []);
    if (food.unit === "scoop") return [{ label: "1 scoop", grams: scoopGrams(food) }].concat(food.portions || []);
    return [{ label: "100 g", grams: 100 }].concat(food.portions || []);
  }
  function pluralizeUnit(label) {
    if (label.indexOf("colher") === 0) return label.replace("colher", "colheres");
    if (label === "xícara") return "xícaras";
    if (label === "fatia") return "fatias";
    if (label === "porção") return "porções";
    return label + "s";
  }
  function bestMeasure(food, grams) {
    if (food && food.unit === "ml") return n(grams / mlDensity(food), 0) + " ml";
    if (food && food.unit === "scoop") { const c = grams / scoopGrams(food); return n(c, c % 1 === 0 ? 0 : 2) + " scoop" + (c > 1.05 ? "s" : ""); }
    const units = (food.portions || []).slice().sort(function (a, b) { return Math.abs(a.grams - grams) - Math.abs(b.grams - grams); });
    if (!units.length) return n(grams, 0) + " g";
    const u = units[0];
    const count = grams / u.grams;
    const rounded = Math.round(count * 4) / 4;
    const formatted = n(rounded, rounded % 1 === 0 ? 0 : 2);
    return formatted + " " + (count > 1.05 ? pluralizeUnit(u.label) : u.label) + " (" + n(grams, 0) + " g)";
  }
  function microsText(food, grams) {
    if (!food || !food.micros) return "";
    const r = (grams || 0) / 100;
    const m = food.micros;
    const parts = [];
    if (Number(m.fiber) > 0) parts.push("fibra " + n(m.fiber * r, 1) + "g");
    if (Number(m.sodium) > 0) parts.push("sódio " + n(m.sodium * r, 0) + "mg");
    if (Number(m.calcium) > 0) parts.push("cálcio " + n(m.calcium * r, 0) + "mg");
    if (Number(m.iron) > 0) parts.push("ferro " + n(m.iron * r, 1) + "mg");
    if (Number(m.potassium) > 0) parts.push("potássio " + n(m.potassium * r, 0) + "mg");
    if (Number(m.vitC) > 0) parts.push("vit. C " + n(m.vitC * r, 1) + "mg");
    return parts.length ? parts.join(" · ") : "";
  }
  function itemMacros(item) {
    const f = FOOD_MAP[item.foodId];
    if (!f) return { kcal: 0, p: 0, c: 0, fat: 0 };
    const r = Number(item.grams || 0) / 100;
    return { kcal: f.kcal * r, p: f.p * r, c: f.c * r, fat: f.fat * r };
  }
  function sumMacros(items) {
    const t = { kcal: 0, p: 0, c: 0, fat: 0 };
    (items || []).forEach(function (it) {
      const m = itemMacros(it);
      t.kcal += m.kcal; t.p += m.p; t.c += m.c; t.fat += m.fat;
    });
    return t;
  }
  function mealTotals(meal) { return sumMacros(meal.items); }
  function planTotals(plan) {
    const t = { kcal: 0, p: 0, c: 0, fat: 0 };
    (plan.meals || []).forEach(function (m) {
      const mt = mealTotals(m);
      t.kcal += mt.kcal; t.p += mt.p; t.c += mt.c; t.fat += mt.fat;
    });
    return t;
  }
  const PLAN_DAYS = [["todos","Todos os dias"],["seg","Segunda"],["ter","Terça"],["qua","Quarta"],["qui","Quinta"],["sex","Sexta"],["sab","Sábado"],["dom","Domingo"]];
  function planMeals(plan, day) {
    day = day || ui.planDay || "todos";
    if (day === "todos") return plan.meals || [];
    return (plan.days && plan.days[day]) || [];
  }
  function allPlanMeals(plan) {
    let out = (plan.meals || []).slice();
    Object.keys(plan.days || {}).forEach(function (d) { out = out.concat(plan.days[d] || []); });
    return out;
  }
  function cloneMeals(meals) {
    return (meals || []).map(function (m) { return { id: uid("meal"), name: m.name, time: m.time || "", goalKcal: m.goalKcal || null, done: false,
      items: (m.items || []).map(function (it) { return { id: uid("ali"), foodId: it.foodId, grams: it.grams, flagged: !!it.flagged }; }) }; });
  }
  function mealsTotals(meals) { const t={kcal:0,p:0,c:0,fat:0}; (meals||[]).forEach(function(m){const mt=mealTotals(m);t.kcal+=mt.kcal;t.p+=mt.p;t.c+=mt.c;t.fat+=mt.fat;}); return t; }
  function mealGoal(meal, plan, meals) {
    if (Number(meal.goalKcal) > 0) return Number(meal.goalKcal);
    const target = normalizedTarget(plan.target);
    return meals && meals.length ? Math.round(target.kcal / meals.length) : target.kcal;
  }
  function activePlan() {
    if (ui.planId) { const p = getPlan(ui.planId); if (p) return p; }
    const pid = ui.selectedPlanPatient || ui.patientId;
    if (pid) return state.plans.find(function (p) { return p.patientId === pid; }) || null;
    return state.plans[0] || null;
  }
  function plansForPatient(pid) { return state.plans.filter(function (p) { return p.patientId === pid; }); }
  function evolutionsForPatient(pid) {
    return state.evolutions.filter(function (e) { return e.patientId === pid; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  function appointmentsSorted() {
    return state.appointments.slice().sort(function (a, b) {
      return (a.date + " " + a.time).localeCompare(b.date + " " + b.time);
    });
  }
  // ---------- Seletor bonito (todas as escolhas múltiplas) ----------
  // Todo <select> do app vira botão + folha de opções; o select nativo fica
  // oculto guardando o valor, então formulário/handler existente não muda.
  function pickerLabelFor(sel) {
    if (sel.getAttribute("aria-label")) return sel.getAttribute("aria-label");
    if (sel.id) {
      const lab = document.querySelector('label[for="' + sel.id + '"]');
      if (lab) return lab.textContent.replace(/\s*\*\s*$/, "").trim();
    }
    const field = sel.closest(".field");
    const fl = field && field.querySelector("label, .field-label");
    if (fl) return fl.textContent.replace(/\s*\*\s*$/, "").trim();
    const prev = sel.parentElement && sel.parentElement.querySelector(".field-label");
    if (prev) return prev.textContent.trim();
    return "Escolher";
  }
  function pickerPatientOf(value) {
    return state && Array.isArray(state.patients) ? getPatient(value) : null;
  }
  function pickerBtnHTML(sel) {
    const opt = sel.options[sel.selectedIndex];
    const label = opt ? opt.textContent : "Escolher";
    const pat = opt ? pickerPatientOf(opt.value) : null;
    const lead = pat
      ? '<span class="picker-avatar" aria-hidden="true">' + esc(initials(pat.name)) + '</span>'
      : '<span class="picker-dot" aria-hidden="true"></span>';
    return lead + '<span class="picker-btn-txt">' + esc(label) + '</span>' +
      '<span class="picker-chev" aria-hidden="true">' + icon("chevron") + '</span>';
  }
  function openPickerSheet(sel, btn) {
    const title = pickerLabelFor(sel);
    const opts = Array.prototype.slice.call(sel.options);
    const searchable = opts.length > 8;
    const body =
      (searchable ? '<div class="search-wrap picker-search">' + icon("search") +
        '<input type="search" id="picker-search" placeholder="Buscar…" aria-label="Buscar opção"></div>' : '') +
      '<div class="picker-list" role="listbox" aria-label="' + esc(title) + '">' +
      opts.map(function (o, i) {
        const pat = pickerPatientOf(o.value);
        const selOn = o.value === sel.value;
        return '<button type="button" class="picker-option' + (selOn ? " is-on" : "") + '" role="option" aria-selected="' + selOn + '" data-picker-idx="' + i + '">' +
          (pat ? '<span class="picker-avatar" aria-hidden="true">' + esc(initials(pat.name)) + '</span>'
               : '<span class="picker-dot" aria-hidden="true"></span>') +
          '<span class="picker-option-txt">' + esc(o.textContent) + '</span>' +
          (selOn ? '<span class="picker-check" aria-hidden="true">' + icon("check") + '</span>' : '') +
        '</button>';
      }).join("") +
      '<div class="picker-empty small muted" hidden>Nada encontrado.</div></div>';
    const wrap = openModal(title, body, '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>');
    wrap.classList.add("picker-sheet");
    const search = wrap.querySelector("#picker-search");
    if (search) search.addEventListener("input", function () {
      const q = norm(search.value);
      let visible = 0;
      wrap.querySelectorAll(".picker-option").forEach(function (b) {
        const show = !q || norm(b.textContent).includes(q);
        b.hidden = !show; if (show) visible++;
      });
      wrap.querySelector(".picker-empty").hidden = visible > 0;
    });
    wrap.querySelectorAll(".picker-option").forEach(function (b) {
      b.addEventListener("click", function () {
        const o = opts[Number(b.dataset.pickerIdx)];
        closeModal(wrap);
        if (!o || sel.value === o.value) { btn.focus(); return; }
        sel.value = o.value;
        btn.innerHTML = pickerBtnHTML(sel);
        sel.dispatchEvent(new Event("input", { bubbles: true }));
        sel.dispatchEvent(new Event("change", { bubbles: true }));
        if (document.contains(btn)) btn.focus();
      });
    });
    const on = wrap.querySelector(".picker-option.is-on");
    if (on && !searchable) setTimeout(function () { on.focus(); }, 60);
  }
  function enhancePickers(rootEl) {
    const scope = rootEl || document;
    scope.querySelectorAll("select:not([data-picker-done])").forEach(function (sel) {
      sel.dataset.pickerDone = "1";
      const wrap = document.createElement("span");
      wrap.className = "picker-wrap";
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);
      sel.classList.add("picker-native");
      sel.setAttribute("tabindex", "-1");
      sel.setAttribute("aria-hidden", "true");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "picker-btn";
      btn.setAttribute("aria-haspopup", "listbox");
      btn.setAttribute("aria-label", pickerLabelFor(sel));
      btn.innerHTML = pickerBtnHTML(sel);
      wrap.appendChild(btn);
      btn.addEventListener("click", function () { openPickerSheet(sel, btn); });
      if (sel.id) {
        const lab = document.querySelector('label[for="' + sel.id + '"]');
        if (lab) { lab.removeAttribute("for"); lab.addEventListener("click", function () { btn.click(); }); }
      }
      sel.addEventListener("change", function () { btn.innerHTML = pickerBtnHTML(sel); });
    });
  }

  function openModal(title, bodyHTML, footHTML, opts) {
    opts = opts || {};
    const root = document.getElementById("modal-root");
    const wrap = document.createElement("div");
    wrap.className = "modal-backdrop";
    wrap.setAttribute("data-backdrop", "1");
    wrap.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
        '<div class="modal-head"><h2>' + esc(title) + '</h2>' +
          '<button type="button" class="icon-btn" data-act="close-modal" aria-label="Fechar">' + icon("close") + '</button>' +
        '</div>' +
        '<div class="modal-body">' + bodyHTML + '</div>' +
        (footHTML ? '<div class="modal-foot">' + footHTML + '</div>' : '') +
      '</div>';
    wrap._returnFocus = document.activeElement;
    root.appendChild(wrap);
    ui.modalStack.push(wrap);
    enhancePickers(wrap);
    const focusEl = wrap.querySelector("input:not([type=hidden]), textarea, .picker-btn, button:not([data-act='close-modal'])");
    if (focusEl && !opts.noFocus) setTimeout(function () { focusEl.focus(); }, 40);
    return wrap;
  }
  function closeModal(modalEl) {
    const root = document.getElementById("modal-root");
    if (modalEl) {
      const idx = ui.modalStack.indexOf(modalEl);
      if (idx >= 0) ui.modalStack.splice(idx, 1);
      modalEl.remove();
    } else if (ui.modalStack.length) {
      ui.modalStack.pop().remove();
    }
    const lastClosed = modalEl || null;
    if (lastClosed && lastClosed._returnFocus && document.contains(lastClosed._returnFocus)) {
      try { lastClosed._returnFocus.focus(); } catch (e) {}
    }
    if (!root.querySelector(".modal-backdrop") && ui.recognition) {
      try { ui.recognition.stop(); } catch (e) {}
      ui.recognition = null;
    }
  }
  function confirmAction(title, message, onConfirm, opts) {
    opts = opts || {};
    const requireType = opts.requireType || null;
    const body =
      '<div class="' + (opts.danger ? "alert-box" : "info-box") + '">' + icon(opts.danger ? "alert" : "info") +
        '<div><strong>' + esc(message) + '</strong>' + (opts.extra ? '<div style="margin-top:8px">' + esc(opts.extra) + '</div>' : '') + '</div></div>' +
      (requireType ? '<div class="field" style="margin-top:14px"><label for="confirm-type">Digite <strong>' + esc(requireType) + '</strong> para confirmar</label><input type="text" id="confirm-type" autocomplete="off"></div>' : '');
    const foot =
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="button" class="btn ' + (opts.danger ? "btn-danger" : "") + '" data-act="confirm-yes">' + esc(opts.okLabel || "Confirmar") + '</button>';
    const wrap = openModal(title, body, foot, { noFocus: !requireType });
    wrap.querySelector("[data-act='confirm-yes']").addEventListener("click", function () {
      if (requireType && wrap.querySelector("#confirm-type").value.trim() !== requireType) {
        toast("Texto de confirmação incorreto.", true);
        return;
      }
      closeModal(wrap);
      onConfirm();
    });
  }
  function fieldHTML(name, label, value, opts) {
    opts = opts || {};
    const type = opts.type || "text";
    let input;
    if (type === "textarea") {
      input = '<textarea id="f-' + name + '" name="' + name + '" placeholder="' + esc(opts.placeholder || "") + '">' + esc(value || "") + '</textarea>';
    } else if (type === "select") {
      input = '<select id="f-' + name + '" name="' + name + '">' + (opts.options || []).map(function (o) {
        const v = typeof o === "string" ? o : o.value;
        const l = typeof o === "string" ? o : o.label;
        return '<option value="' + esc(v) + '"' + (String(value) === String(v) ? " selected" : "") + '>' + esc(l) + '</option>';
      }).join("") + '</select>';
    } else {
      input = '<input id="f-' + name + '" name="' + name + '" type="' + type + '" value="' + esc(value == null ? "" : value) + '"' +
        (opts.step ? ' step="' + opts.step + '"' : '') +
        (opts.min != null ? ' min="' + opts.min + '"' : '') +
        (opts.max != null ? ' max="' + opts.max + '"' : '') +
        (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') +
        (opts.inputmode ? ' inputmode="' + esc(opts.inputmode) + '"' : '') +
        (opts.pattern ? ' pattern="' + esc(opts.pattern) + '"' : '') +
        (opts.autocomplete ? ' autocomplete="' + esc(opts.autocomplete) + '"' : '') +
        (opts.maxlength ? ' maxlength="' + opts.maxlength + '"' : '') + (opts.required ? ' required' : '') + '>';
    }
    return '<div class="field" data-field="' + name + '"><label for="f-' + name + '">' + esc(label) + '</label>' + input +
      (opts.hint ? '<div class="field-hint">' + esc(opts.hint) + '</div>' : '') +
      '<div class="field-error">' + esc(opts.error || "Preencha este campo corretamente.") + '</div></div>';
  }
  function markInvalid(form, name) {
    const f = form.querySelector('[data-field="' + name + '"]');
    if (f) { f.classList.add("invalid"); if (f.scrollIntoView) f.scrollIntoView({ block: "center", behavior: "smooth" }); const inp = f.querySelector(".picker-btn") || f.querySelector("input,select,textarea"); if (inp) setTimeout(function () { inp.focus({ preventScroll: true }); }, 60); }
  }
  function clearInvalid(form) { form.querySelectorAll(".field.invalid").forEach(function (f) { f.classList.remove("invalid"); }); }
  function formNum(form, name, fallback) {
    const v = form.elements[name] ? Number(String(form.elements[name].value).replace(",", ".")) : NaN;
    return isFinite(v) ? v : (fallback || 0);
  }
  function splitCSV(v) {
    return String(v || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function between(v, min, max) { return isFinite(v) && v >= min && v <= max; }
  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function calcTMB(sex, weightKg, heightCm, age) {
    // Mifflin-St Jeor (1990): referência geral; validada para adultos. Não substitui avaliação profissional.
    const w = Number(weightKg), h = Number(heightCm), a = Number(age);
    if (!(w > 0 && h > 0 && a > 0)) return null;
    const base = (10 * w) + (6.25 * h) - (5 * a);
    const isMale = /masc|homem|m\b/i.test(String(sex || ""));
    const isFemale = /fem|mulher|f\b/i.test(String(sex || ""));
    if (!isMale && !isFemale) return null;
    return Math.round(base + (isMale ? 5 : -161));
  }
  const ACTIVITY_FACTORS = [
    { id: "sedentario", label: "Sedentário (pouco/nenhum exercício)", factor: 1.2 },
    { id: "leve", label: "Leve (1-3x/semana)", factor: 1.375 },
    { id: "moderado", label: "Moderado (3-5x/semana)", factor: 1.55 },
    { id: "alto", label: "Alto (6-7x/semana)", factor: 1.725 },
    { id: "muito_alto", label: "Muito alto (treino pesado/2x dia)", factor: 1.9 }
  ];
  function calcGET(tmb, activityId) {
    if (!(tmb > 0)) return null;
    const f = ACTIVITY_FACTORS.find(function (x) { return x.id === activityId; }) || ACTIVITY_FACTORS[1];
    return { factor: f.factor, label: f.label, kcal: Math.round(tmb * f.factor), id: f.id };
  }

  // Circunferências — base científica (não é chute):
  // % gordura: Hodgdon & Beckett (1984, Naval Health Research Center, relatórios 84-11/84-29),
  // equações de densidade por circunferências (cm) validadas contra pesagem hidrostática,
  // convertidas pela equação de Siri (495/D - 450). Erro padrão ~3,5 pontos percentuais.
  // Cintura e RCQ: cortes OMS (consulta de especialistas 2008, relatório 2011).
  // RCE: ponto de corte 0,5 (Ashwell et al.; faixas NICE NG246). IMC: classes OMS adulto.
  function sexKind(sex) {
    if (/masc|homem/i.test(String(sex || ""))) return "M";
    if (/fem|mulher/i.test(String(sex || ""))) return "F";
    return "";
  }
  function calcBodyFatNavy(sex, heightCm, neckCm, waistCm, hipCm) {
    const kind = sexKind(sex), h = Number(heightCm), neck = Number(neckCm), waist = Number(waistCm), hip = Number(hipCm);
    if (!kind || !(h > 0) || !(neck > 0) || !(waist > 0)) return null;
    let density;
    if (kind === "M") {
      if (!(waist - neck > 0)) return null;
      density = 1.0324 - 0.19077 * Math.log10(waist - neck) + 0.15456 * Math.log10(h);
    } else {
      if (!(hip > 0) || !(waist + hip - neck > 0)) return null;
      density = 1.29579 - 0.35004 * Math.log10(waist + hip - neck) + 0.22100 * Math.log10(h);
    }
    if (!(density > 0)) return null;
    const bf = 495 / density - 450;
    if (!(bf >= 1 && bf <= 75)) return null;
    return Math.round(bf * 10) / 10;
  }
  function measuresResultsHTML(sex, age, heightCm, weightKg, m) {
    const kind = sexKind(sex);
    const h = Number(heightCm), w = Number(weightKg), a = Number(age);
    const rows = [];
    const bf = calcBodyFatNavy(sex, h, m.neck, m.waist, m.hip);
    if (bf != null) {
      let extra = "";
      if (w > 0) {
        const fat = w * bf / 100;
        extra = " · massa gorda ~" + n(fat, 1) + " kg · massa magra ~" + n(w - fat, 1) + " kg";
      }
      rows.push(["Gordura corporal (Navy)", n(bf, 1) + "%" + extra, "±3,5 p.p."]);
    }
    if (w > 0 && h > 0) {
      const imc = w / Math.pow(h / 100, 2);
      let cls = "";
      if (a >= 18) cls = imc < 18.5 ? "abaixo do peso" : imc < 25 ? "eutrofia" : imc < 30 ? "sobrepeso" : imc < 35 ? "obesidade I" : imc < 40 ? "obesidade II" : "obesidade III";
      rows.push(["IMC", n(imc, 1) + " kg/m²" + (cls ? " · " + cls : ""), a >= 18 ? "OMS adulto" : "menor de 18: usar curva por idade"]);
    }
    if (m.waist > 0 && kind) {
      const lim1 = kind === "M" ? 94 : 80, lim2 = kind === "M" ? 102 : 88;
      const risk = m.waist > lim2 ? "risco muito aumentado" : m.waist > lim1 ? "risco aumentado" : "sem aumento de risco";
      rows.push(["Cintura", n(m.waist, 1) + " cm · " + risk, "OMS >" + lim1 + "/>" + lim2 + " cm"]);
    }
    if (m.waist > 0 && m.hip > 0) {
      const rcq = m.waist / m.hip;
      let note = "";
      if (kind) {
        const cut = kind === "M" ? 0.90 : 0.85;
        note = rcq >= cut ? "risco muito aumentado (≥" + n(cut, 2) + ")" : "abaixo do corte " + n(cut, 2);
      }
      rows.push(["RCQ cintura/quadril", n(rcq, 2) + (note ? " · " + note : ""), "OMS"]);
    }
    if (m.waist > 0 && h > 0) {
      const rce = m.waist / h;
      const band = rce < 0.4 ? "abaixo da faixa saudável" : rce < 0.5 ? "faixa saudável" : rce < 0.6 ? "risco aumentado" : "risco alto";
      rows.push(["RCE cintura/altura", n(rce, 2) + " · " + band, "corte 0,5"]);
    }
    if (!rows.length) {
      return '<div class="small muted">Preencha sexo, altura e circunferências para calcular: % de gordura (método Navy), IMC, cintura, RCQ e RCE — tudo com referência, nada no chute.</div>';
    }
    return rows.map(function (r) {
      return '<div class="row-between" style="padding:6px 0;border-bottom:1px solid var(--line)"><div><div class="eyebrow">' + esc(r[0]) + '</div><div class="strong num">' + esc(r[1]) + '</div></div><span class="badge">' + esc(r[2]) + '</span></div>';
    }).join("") +
      '<div class="small muted" style="margin-top:8px">Protocolo: cintura no ponto médio entre a última costela e a crista ilíaca, no fim de uma expiração normal, fita justa sem apertar; pescoço logo abaixo da laringe; quadril na maior circunferência dos glúteos. Braço, coxa e panturrilha ficam registrados para acompanhar evolução (sem classificação inventada). Estimativas de triagem — não substituem avaliação profissional nem DEXA/bioimpedância.</div>';
  }
  function measuresFromForm(form) {
    return {
      neck: formNum(form, "neck"), waist: formNum(form, "waist"), hip: formNum(form, "hip"),
      arm: formNum(form, "arm"), thigh: formNum(form, "thigh"), calf: formNum(form, "calf")
    };
  }

  function navItems() {
    return [
      { id: "hoje", label: "Hoje", icon: "home" },
      { id: "pacientes", label: "Pacientes", icon: "users" },
      { id: "plano", label: "Nutrição", icon: "plan" },
      { id: "treino", label: "Treino", icon: "dumbbell" },
      { id: "mais", label: "Mais", icon: "more" }
    ];
  }
  /* Navegação persistente: a pílula ativa desliza entre os itens
     (lateral no notebook/tablet, inferior no celular) em vez de teleportar.
     Os botões são construídos uma vez; trocar de aba só move o indicador. */
  let navIndicatorReady = false;
  let navResizeBound = false;
  function positionNavIndicator(animate) {
    const nav = document.getElementById("bottomnav");
    if (!nav) return;
    const indicator = nav.querySelector(".nav-indicator");
    const active = nav.querySelector('.nav-item[aria-current="page"]');
    if (!indicator || !active) return;
    const x = active.offsetLeft, y = active.offsetTop;
    const w = active.offsetWidth, h = active.offsetHeight;
    if (!w || !h) return;
    const prevX = parseFloat(indicator.dataset.x || x);
    const prevY = parseFloat(indicator.dataset.y || y);
    const distance = Math.hypot(x - prevX, y - prevY);
    indicator.dataset.x = x; indicator.dataset.y = y;
    indicator.style.setProperty("--nav-duration",
      Math.round(Math.min(560, Math.max(320, 300 + distance * 0.55))) + "ms");
    const apply = function () {
      indicator.style.width = w + "px";
      indicator.style.height = h + "px";
      indicator.style.transform = "translate3d(" + x + "px," + y + "px,0)";
      indicator.classList.add("is-ready");
    };
    if (!animate || !navIndicatorReady) {
      indicator.classList.add("is-instant");
      apply();
      void indicator.offsetWidth; /* fixa a posição antes de religar a transição */
      indicator.classList.remove("is-instant");
      navIndicatorReady = true;
    } else {
      nav.classList.add("is-moving");
      requestAnimationFrame(apply);
      window.clearTimeout(positionNavIndicator._timer);
      positionNavIndicator._timer = window.setTimeout(function () {
        nav.classList.remove("is-moving");
      }, 600);
    }
  }
  function renderNav() {
    const nav = document.getElementById("bottomnav");
    if (!nav) return;
    const items = navItems();
    const signature = items.map(function (it) { return it.id; }).join(",");
    if (nav.dataset.built !== signature) {
      nav.innerHTML = '<span class="nav-indicator" aria-hidden="true"></span>' +
        items.map(function (it) {
          return '<button type="button" class="nav-item" data-act="tab" data-tab="' + it.id + '">' +
            icon(it.icon) + '<span>' + it.label + '</span></button>';
        }).join("");
      nav.dataset.built = signature;
      navIndicatorReady = false;
    }
    items.forEach(function (it) {
      const btn = nav.querySelector('[data-tab="' + it.id + '"]');
      if (!btn) return;
      if (ui.tab === it.id) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    if (!navResizeBound) {
      navResizeBound = true;
      let resizeTimer = null;
      window.addEventListener("resize", function () {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(function () { positionNavIndicator(false); }, 60);
      });
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { positionNavIndicator(false); });
      }
    }
    positionNavIndicator(navIndicatorReady);
  }
  function headerInfo() {
    const c = cfg();
    if (ui.tab === "hoje") return { eyebrow: "", title: "" };
    const map = { pacientes: "Pacientes", plano: "Plano alimentar", treino: "Treino / Educação Física", evolucao: "Evolução", mais: "Mais" };
    let title = map[ui.tab] || "";
    if (ui.sub) {
      const subs = {
        "paciente-ficha": patientName(ui.patientId),
        "notes": "Notas de consulta", "retornos": "Retornos",
        "shopping": "Lista de compras", "settings": "Configurações",
        "privacy": "Privacidade", "evolucao": "Evolução", "checkins": "Adesão e hábitos",
        "foodbank": "Alimentos e receitas", "templates": "Modelos de plano"
      };
      title = subs[ui.sub] || title;
    }
    return { eyebrow: c.professionalName + " · " + c.professionalRole, title: title, back: !!ui.sub };
  }
  function renderShell() {
    const h = headerInfo();
    const topbar = document.getElementById("topbar");
    topbar.classList.toggle("is-home", ui.tab === "hoje" && !ui.sub);
    topbar.innerHTML =
      '<div class="topbar-row">' +
        (h.back ? '<button type="button" class="icon-btn" data-act="back" aria-label="Voltar">' + icon("back") + '</button>' : '') +
        '<div class="topbar-title">' + (h.eyebrow ? '<span class="eyebrow">' + esc(h.eyebrow) + '</span>' : '') +
          (h.title ? '<strong>' + esc(h.title) + '</strong>' : '') + '</div>' +
        (h.back ? '' : '<span class="badge badge-brand">' + icon("shield") + ' Local</span>') +
      '</div>';
    renderNav();
  }
  function footerNote() {
    const sig = cfg().giftSignature;
    return '<div class="footer-note">' + (sig ? '<span class="heart">' + icon("heart") + '</span> ' + esc(sig) : '') + '</div>';
  }
  function emptyState(title, text, actionLabel, act, extraAttrs) {
    return '<div class="ghost-empty"><div class="empty-icon">' + icon("spark") + '</div>' +
      '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' +
      (actionLabel ? '<button type="button" class="btn" data-act="' + act + '"' + (extraAttrs || "") + '>' + esc(actionLabel) + '</button>' : '') +
      '</div>';
  }
  // v73: render() recria o form de Ajustes; sem isto, nome/WhatsApp/CRN
  // digitados e nao salvos sumiam ao tocar num tema/template.
  function renderKeepingSettings() {
    const f = document.querySelector('[data-form="settings"]');
    const vals = {};
    if (f) f.querySelectorAll("input[name], textarea[name], select[name]").forEach(function (i) { vals[i.name] = i.value; });
    render();
    const f2 = document.querySelector('[data-form="settings"]');
    if (f2) Object.keys(vals).forEach(function (k) { const i = f2.querySelector('[name="' + k + '"]'); if (i) i.value = vals[k]; });
  }
  function render() {
    applyTheme();
    renderShell();
    const view = document.getElementById("view");
    let html = "";
    try {
      if (ui.tab === "hoje") html = viewHoje();
      else if (ui.tab === "pacientes") html = ui.sub === "paciente-ficha" && getPatient(ui.patientId) ? viewPatientFicha() : viewPacientes();
      else if (ui.tab === "plano") html = viewPlano();
      else if (ui.tab === "treino") {
        if (!workoutModule || typeof workoutModule.viewTreino !== "function") throw new Error("Módulo de treino não carregado");
        html = workoutModule.viewTreino();
      }
      else if (ui.tab === "evolucao") html = viewEvolucao();
      else if (ui.tab === "mais") html = viewMais();
    } catch (err) {
      // Nunca deixar o conteúdo da aba anterior sob o título/nav novos.
      console.error("Erro ao abrir a aba " + ui.tab + ":", err);
      html = '<div class="section stack"><div class="alert-box">' + icon("alert") +
        '<div><strong>Não foi possível abrir esta aba</strong>' +
        '<div class="small" style="margin-top:4px">Recarregue o nutriOS para buscar a versão mais nova. Seus dados locais não são apagados.</div></div></div>' +
        '<button type="button" class="btn" data-act="reload-app">Recarregar agora</button></div>';
    }
    view.innerHTML = html + footerNote();
    enhancePickers(view);
    view.removeAttribute("aria-busy");
    const routeKey = ui.tab + "|" + (ui.sub || "") + "|" + (ui.sub === "paciente-ficha" ? ui.patientId || "" : "");
    if (ui._routeKey && ui._routeKey !== routeKey) window.scrollTo(0, 0);
    ui._routeKey = routeKey;
  }

  function statusBtn(appt) {
    const late = isApptLate(appt);
    const cls = late ? "status-atrasada" :
      appt.status === "confirmada" ? "status-confirmada" :
      appt.status === "concluida" ? "status-concluida" :
      appt.status === "faltou" ? "status-faltou" : "status-aguardando";
    const label = late ? "Atrasada" : (STATUS[appt.status] || appt.status);
    return '<button type="button" class="status-btn ' + cls + '" data-act="cycle-appt" data-id="' + esc(appt.id) + '" title="' +
      (late ? "Horário já passou e ainda não foi concluída. Toque para mudar o status" : "Toque para mudar o status") + '">' +
      esc(label) + '</button>';
  }
  function dashQuickHTML(q) {
    const t = norm(q);
    if (!t) return "";
    const foods = D.FOODS.filter(function (f) {
      return norm(f.name).includes(t) || norm(f.category).includes(t) ||
        (f.aliases || []).some(function (a) { return norm(a).includes(t); });
    }).slice(0, 6);
    const patients = state.patients.filter(function (p) {
      return norm(p.name).includes(t) || norm(p.goal).includes(t);
    }).slice(0, 3);
    if (!foods.length && !patients.length) {
      return '<div class="quick-row"><span class="quick-name muted">Nenhum alimento ou paciente encontrado</span></div>';
    }
    let s = "";
    if (foods.length) {
      s += '<h3>Alimentos · por 100 g</h3>' + foods.map(function (f) {
        return '<div class="quick-row"><span class="quick-name">' + esc(f.name) + '</span>' +
          '<span class="quick-meta">P ' + n(f.p, 1) + 'g · C ' + n(f.c, 1) + 'g · G ' + n(f.fat, 1) + 'g</span>' +
          '<span class="quick-kcal">' + n(f.kcal, 0) + ' kcal</span></div>';
      }).join("");
    }
    if (patients.length) {
      s += '<h3>Pacientes</h3>' + patients.map(function (p) {
        return '<div class="quick-row"><span class="quick-name">' + esc(p.name) + '</span>' +
          '<button type="button" class="btn btn-sm btn-soft" data-act="open-patient" data-id="' + esc(p.id) + '">Abrir ficha</button></div>';
      }).join("");
    }
    return s;
  }

  // ---------- v26: dashboard iDraft + progresso do paciente ----------
  function segBar(pct, tone, label, totalTicks) {
    const total = totalTicks || 18;
    const filled = Math.max(0, Math.min(total, Math.round((Number(pct) || 0) / 100 * total)));
    let ticks = "";
    for (let i = 0; i < total; i++) ticks += '<span class="seg-tick' + (i < filled ? " on" : "") + '"></span>';
    return '<div class="seg-bar seg-' + (tone || "dark") + '" role="progressbar" aria-label="' + esc(label || "Progresso") +
      '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(Math.max(0, Math.min(100, Number(pct) || 0))) + '">' + ticks + '</div>';
  }
  function ringSVG(pct, label) {
    const r = 34, c = 2 * Math.PI * r;
    const off = c * (1 - Math.max(0, Math.min(100, Number(pct) || 0)) / 100);
    return '<div class="ring-wrap"><svg class="ring" viewBox="0 0 84 84" role="img" aria-label="' + esc(label) + ' ' + Math.round(pct || 0) + '%">' +
      '<circle class="ring-bg" cx="42" cy="42" r="' + r + '"></circle>' +
      '<circle class="ring-fg" cx="42" cy="42" r="' + r + '" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '"></circle></svg>' +
      '<span class="ring-val num">' + Math.round(pct || 0) + '%</span></div>';
  }
  function patientProgressHTML(focus) {
    if (!focus) return '<section class="idraft-row"><div class="card idraft-card idraft-empty">' +
      '<h2>Progresso do paciente</h2><p class="small muted">Cadastre um paciente para ver adesão, hábitos e evolução aqui.</p>' +
      '<button type="button" class="btn btn-sm" data-act="new-patient">' + icon("plus") + ' Novo paciente</button></div></section>';
    const today = todayISO();
    const checks = checkinsForPatient(focus.id);
    function inDays(c, days) { const d = daysBetween(today, c.date); return d >= 0 && d < days; }
    const last7 = checks.filter(function (c) { return inDays(c, 7); });
    const last30 = checks.filter(function (c) { return inDays(c, 30); });
    function avg(list, key) {
      const vals = list.map(function (c) { return Number(c[key]); }).filter(function (v) { return isFinite(v) && v > 0; });
      return vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) / vals.length : 0;
    }
    const adh7 = avg(last7, "adherence"), adh30 = avg(last30, "adherence");
    const water7 = avg(last7, "water"), sleep7 = avg(last7, "sleep");
    const trained7 = last7.filter(function (c) { return c.trained; }).length;
    // série dos últimos 7 dias (adesão 0-5), dia sem check-in = 0
    const byDate = {};
    checks.forEach(function (c) { byDate[c.date] = c; });
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today + "T12:00:00"); d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const c = byDate[iso];
      days.push({ iso: iso, label: "DSTQQSS"[d.getDay()], adh: c ? Number(c.adherence || 0) : 0, trained: !!(c && c.trained) });
    }
    const W = 260, H = 96, pad = 8;
    const pts = days.map(function (d, i) {
      const x = pad + i * (W - pad * 2) / 6;
      const y = H - 14 - (d.adh / 5) * (H - 30);
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    const dots = days.map(function (d, i) {
      const x = pad + i * (W - pad * 2) / 6;
      const y = H - 14 - (d.adh / 5) * (H - 30);
      return '<circle class="wk-dot' + (d.trained ? " trained" : "") + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.5"></circle>' +
        '<text class="wk-day" x="' + x.toFixed(1) + '" y="' + (H - 1) + '" text-anchor="middle">' + d.label + '</text>';
    }).join("");
    const evos = evolutionsForPatient(focus.id);
    const firstW = firstValidRecord(evos, "weight"), lastW = lastValidRecord(evos, "weight");
    const weightTxt = firstW && lastW && firstW !== lastW && !focus.hideWeight
      ? variationText(firstW.weight, lastW.weight, " kg") + " desde o início"
      : (evos.length ? "1 medição registrada" : "sem medições ainda");
    const monthPct = adh30 ? adh30 / 5 * 100 : 0;
    const picker = state.patients.length > 1
      ? '<div class="dash-patient-picker" role="group" aria-label="Paciente acompanhado nos hábitos">' +
          '<span class="dash-picker-label">Acompanhando</span>' +
          '<div class="dash-picker-track">' +
          state.patients.slice().sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR"); }).map(function (x) {
            const on = x.id === focus.id;
            const ck = checkinsForPatient(x.id)[0];
            return '<button type="button" class="dash-picker-chip' + (on ? " is-on" : "") + '" data-act="dash-patient" data-id="' + esc(x.id) + '" aria-pressed="' + on + '">' +
              '<span class="picker-avatar" aria-hidden="true">' + esc(initials(x.name)) + '</span>' +
              '<span class="dash-picker-txt"><strong>' + esc(x.name.split(" ")[0]) + '</strong>' +
              '<small>' + (ck ? "adesão " + esc(ck.adherence || "—") + "/5 · " + esc(dateShort(ck.date)) : "sem check-in") + '</small></span>' +
              (on ? '<span class="picker-check" aria-hidden="true">' + icon("check") + '</span>' : '') +
            '</button>';
          }).join("") + '</div></div>'
      : "";
    return picker + '<section class="idraft-row" aria-label="Progresso do paciente">' +
      '<div class="card idraft-card idraft-week">' +
        '<div class="head"><h2>Progresso da semana</h2><span class="meta">' + esc(focus.name) + '</span></div>' +
        '<div class="wk-legend"><span><i class="dot dot-dark"></i>Adesão</span><span><i class="dot dot-amber"></i>Treinou</span></div>' +
        (last7.length
          ? '<svg class="wk-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Adesão dos últimos 7 dias"><polyline class="wk-line" points="' + pts + '"></polyline>' + dots + '</svg>'
          : '<p class="small muted wk-none">Nenhum check-in nos últimos 7 dias. Envie o link de hábitos para ' + esc(focus.name) + ' preencher.</p>') +
        '<div class="wk-foot"><span>Adesão média <strong class="num">' + (adh7 ? n(adh7, 1) + "/5" : "—") + '</strong></span>' +
        '<span>Treinos <strong class="num">' + trained7 + '</strong></span><span>' + esc(weightTxt) + '</span></div>' +
        segBar(adh7 / 5 * 100, "amber", "Adesão da semana") +
      '</div>' +
      '<div class="card idraft-card idraft-month">' +
        '<div class="head"><h2>Progresso do mês</h2><span class="meta">30 dias</span></div>' +
        '<div class="month-body"><ul class="month-list">' +
          '<li><i class="dot dot-dark"></i>Adesão <strong class="num">' + (adh30 ? n(adh30, 1) + "/5" : "—") + '</strong></li>' +
          '<li><i class="dot dot-amber"></i>Água <strong class="num">' + (water7 ? n(water7, 1) + " L/dia" : "—") + '</strong></li>' +
          '<li><i class="dot dot-grey"></i>Sono <strong class="num">' + (sleep7 ? n(sleep7, 1) + " h" : "—") + '</strong></li>' +
        '</ul>' + ringSVG(monthPct, "Adesão do mês") + '</div>' +
        '<div class="row">' +
          '<button type="button" class="btn btn-sm btn-soft" data-act="go-sub" data-tab="mais" data-sub="checkins">Hábitos</button>' +
          '<button type="button" class="btn btn-sm" data-act="go-tab" data-tab="evolucao">Evolução</button>' +
        '</div>' +
      '</div>' +
    '</section>';
  }
  function viewHoje() {
    const c = cfg(), today = todayISO();
    const todays = appointmentsSorted().filter(function (a) { return a.date === today; });
    const next7 = appointmentsSorted().filter(function (a) {
      return a.type === "retorno" && a.date >= today && daysBetween(a.date, today) <= 7 && a.status !== "concluida";
    });
    const checkins7 = (state.checkins || []).filter(function (c) { return daysBetween(today, c.date) >= 0 && daysBetween(today, c.date) < 7; });
    const activePlans = (state.plans || []).filter(function (pl) { return pl.active !== false; });
    const plan = activePlan();
    const t = plan ? planTotals(plan) : null;
    const target = plan ? normalizedTarget(plan.target) : null;
    const planPatient = plan ? getPatient(plan.patientId) : null;
    const hour = new Date().getHours();
    const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

    let html =
      '<div class="dash">' +
      '<section class="hero-greeting">' +
        '<div class="hero-date">' + esc(dateLong(today)) + '</div>' +
        '<h1>' + esc(greeting) + ', nutricionista</h1>' +
        '<div class="dash-ask">' + icon("search") +
          '<input type="search" id="dash-quick" data-live="dash-quick" value="' + esc(ui.dashQuick || "") + '" placeholder="Buscar alimento e ver macros ou abrir paciente…" aria-label="Busca rápida">' +
          '<button type="button" class="btn" data-act="start-plan">' + icon("plus") + ' Montar dieta</button>' +
        '</div>' +
        '<div id="dash-quick-results" class="dash-results">' + dashQuickHTML(ui.dashQuick || "") + '</div>' +
        '<div class="dash-shortcuts">' +
          '<button type="button" class="shortcut" data-act="new-appt">' + icon("calendar") + ' Nova consulta</button>' +
          '<button type="button" class="shortcut" data-act="new-patient">' + icon("users") + ' Novo paciente</button>' +
          '<button type="button" class="shortcut" data-act="go-tab" data-tab="plano">' + icon("plan") + ' Plano alimentar</button>' +
          '<button type="button" class="shortcut" data-act="go-sub" data-tab="mais" data-sub="shopping">' + icon("box") + ' Compras</button>' +
        '</div>' +
      '</section>' +
      '<section class="stat-grid dash-shelf">' +
        '<button type="button" class="stat" data-act="scroll-consultas">' +
          '<div class="stat-head"><span>Consultas hoje</span>' + icon("calendar") + '</div>' +
          '<div class="stat-value num">' + todays.length + '</div><div class="stat-foot">Toque para ver a lista</div></button>' +
        '<button type="button" class="stat" data-act="go-sub" data-tab="mais" data-sub="retornos">' +
          '<div class="stat-head"><span>Retornos próximos</span>' + icon("users") + '</div>' +
          '<div class="stat-value num">' + next7.length + '</div><div class="stat-foot">Próximos 7 dias</div></button>' +
        '<button type="button" class="stat" data-act="go-tab" data-tab="pacientes">' +
          '<div class="stat-head"><span>Pacientes</span>' + icon("users") + '</div>' +
          '<div class="stat-value num">' + state.patients.length + '</div><div class="stat-foot">Em acompanhamento</div></button>' +
        '<button type="button" class="stat" data-act="go-sub" data-tab="mais" data-sub="checkins">' +
          '<div class="stat-head"><span>Check-ins</span>' + icon("heart") + '</div>' +
          '<div class="stat-value num">' + checkins7.length + '</div><div class="stat-foot">Últimos 7 dias · ' + activePlans.length + ' plano(s) ativo(s)</div></button>' +
      '</section>' +
      patientProgressHTML(getPatient(ui.dashPatientId) || getPatient(ui.checkinPatientId) || planPatient || state.patients[0] || null) +
      '<section class="dash-grid">' +
        '<div class="dash-col">' +
          '<div class="card dash-panel" id="consultas">' +
            '<div class="head"><h2>Consultas de hoje</h2><span class="meta">' + esc(dateBR(today)) + '</span></div>' +
            (todays.length ? todays.map(function (a) {
              const p = getPatient(a.patientId);
              return '<div class="list-item">' +
                '<div class="avatar">' + esc(initials(p ? p.name : "?")) + '</div>' +
                '<div class="item-main"><div class="item-title">' + esc(p ? p.name : "Paciente removido") + '</div>' +
                '<div class="item-sub">' + esc(APPT_TYPES[a.type] || a.type) + ' · ' + esc(a.time) + '</div></div>' +
                '<div class="item-side row"><button type="button" class="icon-btn" data-act="edit-appt" data-id="' + esc(a.id) + '" aria-label="Editar consulta">' + icon("edit") + '</button>' + statusBtn(a) + '</div></div>';
            }).join("") : '<div class="small muted" style="padding:8px 0">Nenhuma consulta hoje. Aproveite para organizar os planos.</div>') +
            '<button type="button" class="btn btn-sm btn-soft" data-act="new-appt">' + icon("plus") + ' Adicionar consulta</button>' +
          '</div>' +
          (function () {
            const upComing = appointmentsSorted().filter(function (a) { return a.date > today && a.status !== "concluida"; }).slice(0, 5);
            if (!upComing.length) return "";
            return '<div class="card dash-panel">' +
              '<div class="head"><h2>Próximas consultas</h2><span class="meta">' + upComing.length + ' agendadas</span></div>' +
              upComing.map(function (a) {
                return '<div class="list-item"><div class="avatar avatar-warn">' + esc(dateShort(a.date)) + '</div>' +
                  '<div class="item-main"><div class="item-title">' + esc(patientName(a.patientId)) + '</div>' +
                  '<div class="item-sub">' + esc(dateBR(a.date)) + ' · ' + esc(a.time) + ' · ' + esc(APPT_TYPES[a.type] || a.type) + '</div></div>' +
                  '<div class="item-side row"><button type="button" class="icon-btn" data-act="edit-appt" data-id="' + esc(a.id) + '" aria-label="Editar consulta">' + icon("edit") + '</button>' + statusBtn(a) + '</div></div>';
              }).join("") + '</div>';
          })() +
        '</div>' +
        '<div class="dash-col">' +
          (plan && t && target ? '<div class="card dash-panel">' +
            '<div class="head"><h2>Plano ativo</h2><span class="meta">' + esc(planPatient ? planPatient.name : "") + '</span></div>' +
            '<div class="dash-kcal num">' + n(t.kcal, 0) + ' <span>/ ' + n(target.kcal, 0) + ' kcal</span></div>' +
            segBar(t.kcal / Math.max(1, target.kcal) * 100, t.kcal > target.kcal ? "red" : "amber", "Calorias do plano") +
            '<div class="macro-strip">' +
              '<div class="macro-box"><div class="macro-label">Proteínas</div><div class="macro-val num">' + n(t.p, 0) + ' / ' + n(target.p, 0) + ' g</div>' + segBar(t.p / Math.max(1, target.p) * 100, t.p > target.p ? "red" : "dark", "Proteínas") + '</div>' +
              '<div class="macro-box"><div class="macro-label">Carboidratos</div><div class="macro-val num">' + n(t.c, 0) + ' / ' + n(target.c, 0) + ' g</div>' + segBar(t.c / Math.max(1, target.c) * 100, t.c > target.c ? "red" : "dark", "Carboidratos") + '</div>' +
              '<div class="macro-box"><div class="macro-label">Gorduras</div><div class="macro-val num">' + n(t.fat, 0) + ' / ' + n(target.f, 0) + ' g</div>' + segBar(t.fat / Math.max(1, target.f) * 100, t.fat > target.f ? "red" : "dark", "Gorduras") + '</div>' +
            '</div>' +
            '<div class="row" style="margin-top:4px">' +
              '<button type="button" class="btn btn-sm btn-soft" data-act="open-plan" data-id="' + esc(plan.id) + '">' + icon("plan") + ' Abrir plano</button>' +
              '<button type="button" class="btn btn-sm" data-act="export-plan" data-id="' + esc(plan.id) + '">' + icon("doc") + ' Exportar</button>' +
            '</div></div>' : emptyState("Nenhum plano alimentar", "Monte um plano com refeições, alimentos e metas calculadas automaticamente.", "Criar plano alimentar", "start-plan")) +
          '<div class="card dash-panel">' +
            '<div class="head"><h2>Retornos</h2><span class="meta">' + next7.length + ' próximos</span></div>' +
            (next7.length ? next7.slice(0, 3).map(function (a) {
              return '<div class="list-item"><div class="avatar">' + icon("calendar") + '</div>' +
                '<div class="item-main"><div class="item-title">' + esc(patientName(a.patientId)) + '</div>' +
                '<div class="item-sub">' + esc(dateBR(a.date)) + ' · ' + esc(a.time || "") + '</div></div></div>';
            }).join("") : '<div class="small muted" style="padding:8px 0">Nenhum retorno nos próximos 7 dias.</div>') +
            '<div class="row" style="margin-top:4px">' +
              '<button type="button" class="btn btn-sm" data-act="go-sub" data-tab="mais" data-sub="retornos">Ver retornos</button>' +
              '<button type="button" class="btn btn-sm btn-soft" data-act="new-appt" data-type="retorno">Agendar retorno</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '</div>';
    return html;
  }

  function viewPacientes() {
    const q = norm(ui.patientSearch);
    const list = state.patients.filter(function (p) { return !q || norm(p.name).includes(q) || norm(p.goal).includes(q); })
      .sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR"); });
    let html = '<div class="section"><div class="section-head"><div><h2>' + state.patients.length + ' pacientes</h2>' +
      '<div class="section-sub">Fichas com alergias, planos, notas e evolução</div></div>' +
      '<button type="button" class="btn btn-sm" data-act="new-patient">' + icon("plus") + ' Novo paciente</button></div>';
    html += '<div class="search-wrap">' + icon("search") +
      '<input type="search" id="patient-search" data-live="patient-search" value="' + esc(ui.patientSearch) + '" placeholder="Buscar por nome ou objetivo" aria-label="Buscar pacientes"></div>';
    html += '<div id="patients-list">' + patientListHTML(list) + '</div></div>';
    return html;
  }
  function patientListHTML(list) {
    if (!list.length) return emptyState("Nenhum paciente encontrado", "Cadastre um paciente ou ajuste a busca.", "Novo paciente", "new-patient");
    return '<div class="card">' + list.map(function (p) {
      const alg = patientAllergenKeys(p);
      return '<div class="list-item">' +
        '<button type="button" class="avatar" data-act="open-patient" data-id="' + esc(p.id) + '" aria-label="Abrir ficha de ' + esc(p.name) + '">' + esc(initials(p.name)) + '</button>' +
        '<button type="button" class="item-main" style="border:0;background:none;text-align:left;padding:0" data-act="open-patient" data-id="' + esc(p.id) + '">' +
          '<div class="item-title">' + esc(p.name) + '</div>' +
          '<div class="item-sub">' + esc(p.goal || "Sem objetivo informado") + ' · ' + n(p.weight, 1) + ' kg</div></button>' +
        '<div class="item-side">' + (alg.length ? '<span class="badge badge-danger">' + icon("alert") + ' ' + alg.length + '</span>' : icon("chevron")) + '</div></div>';
    }).join("") + '</div>';
  }
  function variationText(a, b, unit) {
    if (validMetric(a) == null || validMetric(b) == null) return "—";
    const d = Number(b) - Number(a);
    const arrow = d > 0 ? "↑" : d < 0 ? "↓" : "→";
    return arrow + " " + (d > 0 ? "+" : "") + n(d, 1) + unit;
  }
  function viewPatientFicha() {
    const p = getPatient(ui.patientId);
    if (!p) return viewPacientes();
    const alg = patientAllergenKeys(p);
    const plans = plansForPatient(p.id);
    const notes = state.notes.filter(function (x) { return x.patientId === p.id; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
    const evos = evolutionsForPatient(p.id);

    let html = '<div class="section"><div class="card card-tint"><div class="row-between">' +
      '<div class="row"><div class="avatar">' + esc(initials(p.name)) + '</div><div><h2>' + esc(p.name) + '</h2>' +
      '<div class="small muted">' + esc(p.age || "—") + ' anos · ' + esc(p.sex || "—") + ' · ' + esc(p.goal || "Sem objetivo") + '</div></div></div>' +
      '<div class="row"><button type="button" class="icon-btn" data-act="edit-patient" data-id="' + esc(p.id) + '" aria-label="Editar paciente">' + icon("edit") + '</button>' +
      '<button type="button" class="icon-btn" data-act="delete-patient" data-id="' + esc(p.id) + '" aria-label="Excluir paciente">' + icon("trash") + '</button></div>' +
      '</div><div class="divider"></div><div class="grid-3">' +
        '<div><div class="eyebrow">Altura</div><div class="strong num">' + esc(p.height || "—") + ' cm</div></div>' +
        '<div><div class="eyebrow">Peso atual</div><div class="strong num">' + (p.hideWeight ? "Oculto" : weightText(p.weight)) + '</div></div>' +
        '<div><div class="eyebrow">Meta diária</div><div class="strong num">' + n((p.target && p.target.kcal) || 0, 0) + ' kcal</div></div>' +
      '</div></div>';
    if (alg.length) {
      html += '<div class="card card-danger"><div class="row" style="align-items:flex-start">' + icon("alert") +
        '<div><strong>Alergias e intolerâncias em destaque</strong>' +
        '<div class="small" style="margin-top:4px">' + esc(allergenLabelList(alg)) + '</div>' +
        '<div class="tiny" style="margin-top:4px">O app avisará antes de adicionar alimentos com esses alérgenos.</div></div></div></div>';
    }
    html += '</div>';

    (function () {
      const today = todayISO();
      const nextAppt = appointmentsSorted().find(function (a) { return a.patientId === p.id && a.date >= today && a.status !== "concluida" && a.status !== "faltou"; });
      const myCheckins = state.checkins.filter(function (c) { return c.patientId === p.id; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      const lastCk = myCheckins[0] || null;
      const daysNoCk = lastCk ? daysBetween(today, lastCk.date) : null;
      const myWorkout = (state.workouts || []).find(function (w) { return w.patientId === p.id; });
      const last7 = myCheckins.filter(function (c) { return daysBetween(today, c.date) >= 0 && daysBetween(today, c.date) < 7; });
      html += '<div class="section"><div class="card"><div class="head"><h2>Resumo para atender</h2></div>' +
        '<div class="grid-3">' +
        '<div><div class="eyebrow">Próxima consulta</div><div class="strong">' + (nextAppt ? esc(dateBR(nextAppt.date)) + " · " + esc(nextAppt.time) : "Nenhuma agendada") + '</div></div>' +
        '<div><div class="eyebrow">Hábitos</div><div class="strong">' + (lastCk ? "Adesão " + esc(lastCk.adherence || "—") + "/5 · " + esc(dateBR(lastCk.date)) : "Sem check-in") + '</div>' +
          '<div class="tiny muted">' + last7.length + '/7 dias na semana' + (daysNoCk != null && daysNoCk >= 3 ? ' · <strong>sem enviar há ' + daysNoCk + ' dias</strong>' : "") + '</div></div>' +
        '<div><div class="eyebrow">Treino atual</div><div class="strong">' + (myWorkout ? esc(myWorkout.name) : "Nenhum treino") + '</div></div>' +
        '</div>' +
        (p.conditions ? '<div class="alert-box" style="margin-top:12px">' + icon("alert") + '<div><strong>Condições / medicamentos:</strong> ' + esc(p.conditions) + '</div></div>' : "") +
        '<div class="row" style="margin-top:12px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-sm" data-act="go-tab" data-tab="plano">Dieta</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-act="go-tab" data-tab="treino">Treino</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-act="go-sub" data-tab="mais" data-sub="checkins">Hábitos</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-act="open-evo-for" data-id="' + esc(p.id) + '">Evolução</button>' +
          (p.phone ? '<button type="button" class="btn btn-sm btn-soft" data-act="whatsapp-patient" data-id="' + esc(p.id) + '">WhatsApp</button>' : "") +
        '</div></div></div>';
    })();

    // v95: dieta + treino + acompanhamento na mesma página da paciente.
    (function () {
      const workouts = getWorkouts(p.id);
      const plan = plans[0] || null;
      const workout = workouts[0] || null;
      const planCard = !plan
        ? '<div class="card"><div class="eyebrow">Dieta</div><h3 style="margin:4px 0 6px">Nenhum plano alimentar</h3>' +
          '<div class="small muted">Crie a dieta para ela entrar no pacote da paciente.</div>' +
          '<button type="button" class="btn btn-sm" style="margin-top:12px" data-act="new-plan-for" data-id="' + esc(p.id) + '">' + icon("plus") + ' Criar dieta</button></div>'
        : '<div class="card"><div class="row-between"><div><div class="eyebrow">Dieta atual</div><h3 style="margin:4px 0 2px">' + esc(plan.name) + '</h3>' +
          '<div class="small muted num">' + n(planTotals(plan).kcal, 0) + ' kcal · P ' + n(planTotals(plan).p, 0) + ' g · ' + (plan.meals || []).length + ' refeições</div></div>' +
          '<span class="badge">PDF pronto</span></div>' +
          '<div class="stack" style="gap:7px;margin-top:12px">' + (plan.meals || []).map(function (meal) {
            return '<div class="row-between small"><span><strong>' + esc(meal.name) + '</strong> <span class="muted">· ' + (meal.items || []).length + ' itens</span></span><span class="num muted">' + n(mealTotals(meal).kcal, 0) + ' kcal</span></div>';
          }).join("") + '</div>' +
          (plans.length > 1 ? '<div class="divider"></div><div class="small muted">Outros planos: ' + plans.slice(1).map(function (pl) { return esc(pl.name); }).join(" · ") + '</div>' : "") +
          '<div class="row" style="margin-top:14px;flex-wrap:wrap"><button type="button" class="btn btn-sm" data-act="open-plan" data-id="' + esc(plan.id) + '">Abrir dieta</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-act="print-pdf" data-id="' + esc(plan.id) + '">Ver PDF</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-act="new-plan-for" data-id="' + esc(p.id) + '">Novo plano</button></div></div>';
      const workoutCard = !workout
        ? '<div class="card"><div class="eyebrow">Treino</div><h3 style="margin:4px 0 6px">Nenhum treino prescrito</h3>' +
          '<div class="small muted">Crie o treino para ele sair junto com a dieta e o link de hábitos.</div>' +
          '<button type="button" class="btn btn-sm" style="margin-top:12px" data-act="new-workout" data-id="' + esc(p.id) + '">' + icon("plus") + ' Criar treino</button></div>'
        : '<div class="card"><div class="row-between"><div><div class="eyebrow">Treino atual</div><h3 style="margin:4px 0 2px">' + esc(workout.name) + '</h3>' +
          '<div class="small muted">' + esc(workout.goal || "Sem objetivo") + ' · ' + (workout.sessions || []).length + ' sessão(ões)</div></div>' +
          '<span class="badge">PDF + desenhos</span></div>' +
          '<div class="stack" style="gap:9px;margin-top:12px">' + (workout.sessions || []).map(function (sess, si) {
            const names = (sess.exercises || []).map(function (ex) { return ex.name; }).filter(Boolean);
            return '<div class="small"><strong>Sessão ' + (si + 1) + ': ' + esc(sess.name || "Sessão") + '</strong>' +
              '<div class="muted" style="margin-top:2px">' + (names.length ? esc(names.join(" · ")) : "Sem exercícios") + '</div></div>';
          }).join("") + '</div>' +
          (workouts.length > 1 ? '<div class="divider"></div><div class="small muted">Outros treinos: ' + workouts.slice(1).map(function (w) { return esc(w.name); }).join(" · ") + '</div>' : "") +
          '<div class="row" style="margin-top:14px;flex-wrap:wrap"><button type="button" class="btn btn-sm" data-act="open-patient-workout" data-id="' + esc(p.id) + '">Abrir treino</button>' +
          '<button type="button" class="btn btn-sm btn-secondary" data-act="print-treino-pdf" data-id="' + esc(workout.id) + '">Ver PDF</button>' +
          '<button type="button" class="btn btn-sm btn-ghost" data-act="new-workout" data-id="' + esc(p.id) + '">Novo treino</button></div></div>';
      const ready = !!(plan && workout);
      html += '<div class="section"><div class="section-head"><div><h2>Dieta e treino da paciente</h2>' +
        '<div class="section-sub">Tudo junto nesta página: dieta, treino e acompanhamento de hábitos.</div></div></div>' +
        '<div class="grid-2">' + planCard + workoutCard + '</div>' +
        '<div class="card card-tint" style="margin-top:10px"><div class="row-between" style="gap:12px;flex-wrap:wrap"><div>' +
        '<div class="eyebrow">Pacote completo</div><h3 style="margin:4px 0 6px">Enviar dieta + treino + hábitos</h3>' +
        '<div class="small muted">' + (plan ? '✓ Dieta em PDF' : '○ Falta a dieta') + ' &nbsp;·&nbsp; ' +
        (workout ? '✓ Treino em PDF com desenhos' : '○ Falta o treino') + ' &nbsp;·&nbsp; ✓ Link de acompanhamento gerado no envio</div></div>' +
        '<div class="row" style="flex-wrap:wrap"><button type="button" class="btn btn-secondary" data-act="share-habit-link" data-id="' + esc(p.id) + '">Só o link</button>' +
        '<button type="button" class="btn" data-act="send-patient-package" data-id="' + esc(p.id) + '"' + (ready ? '' : ' disabled') + '>Enviar pacote completo</button></div></div>' +
        (ready ? '<div class="tiny muted" style="margin-top:8px">Na folha de compartilhamento, escolha o WhatsApp e a paciente: vão os dois PDFs anexados e a mensagem com o link.</div>'
               : '<div class="tiny muted" style="margin-top:8px">Complete dieta e treino para liberar o envio junto.</div>') +
        '</div></div>';
    })();
    const pm = p.measurements || {};
    const hasMeasures = ["neck","waist","hip","arm","thigh","calf"].some(function (k) { return Number(pm[k]) > 0; });
    html += '<div class="section"><div class="section-head"><h2>Medidas e circunferências</h2>' +
      '<button type="button" class="btn btn-sm btn-soft" data-act="patient-measures" data-id="' + esc(p.id) + '">' + icon("plus") + ' ' + (hasMeasures ? "Atualizar medidas" : "Adicionar medidas") + '</button></div>';
    if (!hasMeasures) html += '<div class="card small muted">Nenhuma circunferência registrada ainda. Toque em "Adicionar medidas" para lançar pescoço, cintura, quadril, braço, coxa e panturrilha — o cálculo (% de gordura Navy, IMC, RCQ, RCE) sai na hora, com referência científica.</div>';
    else {
      const labels = [["neck","Pescoço"],["waist","Cintura"],["hip","Quadril"],["arm","Braço"],["thigh","Coxa"],["calf","Panturrilha"]];
      html += '<div class="card">' + (pm.date ? '<div class="small muted" style="margin-bottom:8px">Última medição: ' + esc(dateBR(pm.date)) + '</div>' : '') +
        '<div class="grid-3">' + labels.filter(function (l) { return Number(pm[l[0]]) > 0; }).map(function (l) {
          return '<div><div class="eyebrow">' + l[1] + '</div><div class="strong num">' + n(pm[l[0]], 1) + ' cm</div></div>';
        }).join("") + '</div><div class="divider"></div>' +
        measuresResultsHTML(p.sex, p.age, p.height, p.weight, pm) + '</div>';
    }
    html += '</div>';

    const diaryAll = diaryEntries(p);
    const diaryFiltered = ui.diaryFilter ? diaryAll.filter(function (e) { return e.category === ui.diaryFilter; }) : diaryAll;
    const diaryShown = ui.diaryShowAll ? diaryFiltered : diaryFiltered.slice(0, 8);
    html += '<div class="section"><div class="section-head"><div><h2>Diário do paciente (' + diaryAll.length + ')</h2>' +
      '<div class="section-sub">Observações do dia a dia, em linha do tempo — só para você, não vai para o paciente</div></div>' +
      '<button type="button" class="btn btn-sm" data-act="new-diary-for" data-id="' + esc(p.id) + '">' + icon("plus") + ' Nova entrada</button></div>';
    if (diaryAll.length) {
      html += '<div class="diary-filters" role="group" aria-label="Filtrar diário por categoria">' +
        '<button type="button" class="chip' + (!ui.diaryFilter ? " chip-on" : "") + '" data-act="diary-filter" data-cat="">Todas</button>' +
        DIARY_CATEGORIES.filter(function (c) { return diaryAll.some(function (e) { return e.category === c; }); }).map(function (c) {
          return '<button type="button" class="chip' + (ui.diaryFilter === c ? " chip-on" : "") + '" data-act="diary-filter" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
        }).join("") + '</div>';
    }
    if (!diaryAll.length) html += '<div class="card small muted">Nenhuma entrada ainda. Registre aqui o que observar entre consultas: adesão, fome, sono, treino, sintomas, humor, dificuldades e combinados.</div>';
    else if (!diaryFiltered.length) html += '<div class="card small muted">Nenhuma entrada nesta categoria.</div>';
    else html += '<div class="card diary-timeline">' + diaryShown.map(function (e) {
      return '<div class="diary-entry' + (e.pinned ? " diary-pinned" : "") + '">' +
        '<div class="diary-dot" aria-hidden="true"></div>' +
        '<div class="item-main"><div class="row" style="flex-wrap:wrap;gap:6px;align-items:center">' +
          '<span class="strong">' + esc(dateBR(e.date)) + '</span>' +
          '<span class="badge">' + esc(e.category || "Observação") + '</span>' +
          (e.pinned ? '<span class="badge badge-warn">Fixada</span>' : '') + '</div>' +
          (e.title ? '<div class="item-title" style="margin-top:4px">' + esc(e.title) + '</div>' : '') +
          '<div class="diary-text">' + esc(e.text || "") + '</div></div>' +
        '<div class="diary-actions">' +
          '<button type="button" class="icon-btn" data-act="pin-diary" data-id="' + esc(e.id) + '" aria-label="' + (e.pinned ? "Desafixar" : "Fixar") + ' entrada" title="' + (e.pinned ? "Desafixar" : "Fixar no topo") + '">' + icon("check") + '</button>' +
          '<button type="button" class="icon-btn" data-act="edit-diary" data-id="' + esc(e.id) + '" aria-label="Editar entrada">' + icon("edit") + '</button>' +
          '<button type="button" class="icon-btn" data-act="delete-diary" data-id="' + esc(e.id) + '" aria-label="Excluir entrada">' + icon("trash") + '</button>' +
        '</div></div>';
    }).join("") +
    (diaryFiltered.length > 8 ? '<button type="button" class="btn btn-sm btn-ghost" style="margin-top:8px" data-act="diary-toggle-all">' + (ui.diaryShowAll ? "Mostrar menos" : "Ver todas as " + diaryFiltered.length + " entradas") + '</button>' : '') +
    '</div>';
    html += '</div>';

    html += '<div class="section"><div class="section-head"><h2>Notas de consulta (' + notes.length + ')</h2>' +
      '<button type="button" class="btn btn-sm btn-soft" data-act="new-note-for" data-id="' + esc(p.id) + '">' + icon("plus") + ' Nova nota</button></div>';
    if (!notes.length) html += '<div class="card small muted">Nenhuma nota registrada.</div>';
    else html += '<div class="card">' + notes.map(function (nt) {
      return '<div class="list-item"><div class="item-main"><div class="item-title">' + esc(dateBR(nt.date)) + '</div>' +
        '<div class="item-sub">' + esc(String(nt.text || "").slice(0, 100)) + (String(nt.text || "").length > 100 ? "…" : "") + '</div></div>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-act="edit-note" data-id="' + esc(nt.id) + '">Abrir</button></div>';
    }).join("") + '</div>';
    html += '</div>';

    html += '<div class="section"><div class="section-head"><h2>Evolução</h2>' +
      '<button type="button" class="btn btn-sm btn-soft" data-act="open-evo-for" data-id="' + esc(p.id) + '">Ver gráfico</button></div>';
    if (!evos.length) html += '<div class="card small muted">Nenhuma medição registrada.</div>';
    else {
      const first = evos[0], last = evos[evos.length - 1];
      const fw = firstValidRecord(evos, "weight"), lw = lastValidRecord(evos, "weight");
      const fc = firstValidRecord(evos, "waist"), lc = lastValidRecord(evos, "waist");
      const fm = firstValidRecord(evos, "leanMass"), lm = lastValidRecord(evos, "leanMass");
      html += '<div class="card"><div class="small muted">De ' + esc(dateBR(first.date)) + ' a ' + esc(dateBR(last.date)) + '</div>' +
        '<div class="grid-3" style="margin-top:10px">' +
        '<div><div class="eyebrow">Peso</div><div class="strong num">' + (p.hideWeight ? "Oculto" : metricText(evos, "weight", " kg")) + '</div><div class="tiny muted">' + (p.hideWeight ? "Modo tendência" : variationText(fw && fw.weight, lw && lw.weight, " kg")) + '</div></div>' +
        '<div><div class="eyebrow">Cintura</div><div class="strong num">' + metricText(evos, "waist", " cm") + '</div><div class="tiny muted">' + variationText(fc && fc.waist, lc && lc.waist, " cm") + '</div></div>' +
        '<div><div class="eyebrow">Massa magra</div><div class="strong num">' + metricText(evos, "leanMass", " kg") + '</div><div class="tiny muted">' + variationText(fm && fm.leanMass, lm && lm.leanMass, " kg") + '</div></div>' +
        '</div></div>';
    }
    html += '</div>';

    return html;
  }

  function targetRow(label, actual, target) {
    const pct = target > 0 ? Math.min(100, Math.round(actual / target * 100)) : 0;
    const diff = actual - target;
    return '<div style="margin-top:12px"><div class="row-between small"><span>' + label + '</span>' +
      '<span class="strong num' + (diff > 0 ? ' target-over' : '') + '">' + n(actual, 0) + ' / ' + n(target, 0) + ' · ' + (diff > 0 ? "+" : "") + n(diff, 0) + (diff > 0 ? ' acima da meta' : '') + '</span></div>' +
      '<div style="margin-top:8px">' + segBar(pct, diff > 0 ? "red" : "dark", label, 36) + '</div></div>';
  }
  function viewPlano() {
    if (!state.patients.length) return emptyState("Cadastre um paciente primeiro", "Os planos alimentares são criados para um paciente.", "Novo paciente", "new-patient");
    if (!state.plans.length) return '<div class="section-head"><h2>Planos alimentares</h2></div>' +
      emptyState("Nenhum plano criado", "Monte um plano com refeições, alimentos e metas calculadas automaticamente.", "Criar plano alimentar", "new-plan");

    const plan = activePlan();
    if (!plan) return "";
    const patient = getPatient(plan.patientId);
    const day = ui.planDay || "todos";
    const meals = planMeals(plan, day);
    const t = mealsTotals(meals);
    const target = normalizedTarget(plan.target);
    const alg = patientAllergenKeys(patient);
    const pidForSelect = ui.selectedPlanPatient || (patient ? patient.id : state.patients[0].id);

    let html = '<div class="section">' +
      '<div class="row-between" style="margin-bottom:10px"><div class="eyebrow">Paciente e plano</div>' +
      '<button type="button" class="btn btn-sm btn-secondary" data-act="manage-plan" data-id="' + esc(plan.id) + '">' + icon("sliders") + ' Gerenciar</button></div>' +
      '<div class="grid-2">' +
        '<div><label class="field-label" for="plan-patient-sel">Paciente</label><select id="plan-patient-sel" data-act="switch-plan-patient">' +
          state.patients.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === pidForSelect ? " selected" : "") + '>' + esc(p.name) + '</option>'; }).join("") +
        '</select></div>' +
        '<div><label class="field-label" for="plan-sel">Plano</label><select id="plan-sel" data-act="switch-plan">' +
          plansForPatient(pidForSelect).map(function (pl) {
            return '<option value="' + esc(pl.id) + '"' + (pl.id === plan.id ? " selected" : "") + '>' + esc(pl.name) + '</option>';
          }).join("") + '</select></div>' +
      '</div></div>';

    const conflicts = planAllergenConflicts(plan);
    const overKcal = t.kcal - target.kcal;
    if (patient && alg.length) {
      html += '<div class="alert-box" style="margin-bottom:14px">' + icon("alert") +
        '<div><strong>' + (conflicts.length ? "Alérgeno dentro do plano de " : "Atenção às alergias de ") + esc(patient.name) + '</strong><div>' +
        (conflicts.length
          ? conflicts.map(function (c) { return esc(c.food.name) + " (" + esc(allergenLabelList(c.keys)) + ", " + esc(c.meal.name) + ")"; }).join("; ") +
            ' — troque esses itens antes de entregar. Exportar pede confirmação.'
          : esc(allergenLabelList(alg)) + ' — o app avisa antes de adicionar alimentos com esses alérgenos.') +
        '</div></div></div>';
    }
    if (overKcal > target.kcal * 0.05) {
      html += '<div class="alert-box" style="margin-bottom:14px">' + icon("alert") +
        '<div><strong>Plano ' + n(overKcal, 0) + ' kcal acima da meta</strong><div>Total de ' + n(t.kcal, 0) +
        ' kcal para meta de ' + n(target.kcal, 0) + ' kcal. Use “Ajustar para a meta” ou revise as porções.</div></div></div>';
    }

    html += '<div class="plan-days" role="tablist" aria-label="Dia da semana">' + PLAN_DAYS.map(function (d) {
      const has = d[0] === "todos" || (plan.days && plan.days[d[0]] && plan.days[d[0]].length);
      return '<button type="button" role="tab" aria-selected="' + (day === d[0]) + '" class="plan-day' + (day === d[0] ? " active" : "") + '" data-act="plan-day" data-day="' + d[0] + '">' + d[1] + (has && d[0] !== "todos" ? " •" : "") + '</button>';
    }).join("") + '</div>';
    if (day !== "todos" && !meals.length) {
      html += '<div class="card" style="margin-bottom:14px"><strong>Este dia ainda segue “Todos os dias”.</strong><div class="small muted" style="margin:6px 0 10px">Copie a base para variar só este dia, ou escreva direto no editor abaixo.</div><button type="button" class="btn btn-sm" data-act="copy-day" data-id="' + esc(plan.id) + '">Copiar de Todos os dias</button></div>';
    }
    const docText = meals.map(function (m) {
      return "# " + m.name + "\n" + (m.items || []).map(function (it) { const f = FOOD_MAP[it.foodId]; return f ? it.grams + "g " + f.name : ""; }).filter(Boolean).join("\n");
    }).join("\n\n");
    html += '<div class="card doc-editor-card" style="margin-bottom:14px"><div class="row-between"><div><div class="eyebrow">Editor-documento</div><strong>Escreva a dieta inteira</strong><div class="small muted">Uma linha por alimento. Título com #. Ex.: 2 ovos · 100g arroz · 1 colher de sopa de azeite</div></div></div>' +
      '<textarea id="doc-editor" data-live="doc-editor" rows="10" spellcheck="false" placeholder="# Café da manhã\n2 ovos\n40g aveia\n\n# Almoço\n150g arroz cozido">' + esc(docText) + '</textarea>' +
      '<div id="doc-editor-preview" class="small muted" style="margin-top:8px">Macros calculam enquanto você digita.</div>' +
      '<div class="row" style="margin-top:10px"><button type="button" class="btn btn-sm" data-act="apply-doc" data-id="' + esc(plan.id) + '">Aplicar ao dia</button></div></div>';
    if (meals.length) {
      html += '<div class="card" style="margin-bottom:14px"><div class="eyebrow">Meta por refeição</div>' + meals.map(function (m) {
        const mt = mealTotals(m), goal = mealGoal(m, plan, meals), pct = goal ? Math.min(100, Math.round(mt.kcal / goal * 100)) : 0;
        return '<div class="meal-goal-row"><span>' + esc(m.name) + (m.done ? " ✓" : "") + '</span><strong class="num">' + n(mt.kcal,0) + " / " + n(goal,0) + ' kcal</strong><div class="meal-goal-bar"><i style="width:' + pct + '%"></i></div></div>';
      }).join("") + '</div>';
    }
    html += '<div class="card card-tint' + ((conflicts.length || overKcal > target.kcal * 0.05) ? ' card-danger' : '') + '" style="margin-bottom:14px"><div class="row-between">' +
      '<div><div class="eyebrow">Totais do dia</div><h2 class="num">' + n(t.kcal, 0) + ' kcal</h2>' +
      '<div class="small muted">Meta: ' + n(target.kcal, 0) + ' kcal · ' +
      (t.kcal - target.kcal > 0 ? "+" : "") + n(t.kcal - target.kcal, 0) + ' kcal em relação à meta</div></div>' +
      '<button type="button" class="btn btn-sm btn-soft" data-act="edit-target" data-id="' + esc(plan.id) + '">' + icon("tune") + ' Meta</button></div>' +
      targetRow("Proteínas (g)", t.p, target.p) +
      targetRow("Carboidratos (g)", t.c, target.c) +
      targetRow("Gorduras (g)", t.fat, target.f) +
      '<div class="row" style="margin-top:16px">' +
        '<button type="button" class="btn btn-sm" data-act="adjust-target" data-id="' + esc(plan.id) + '">' + icon("sliders") + ' Ajustar para a meta</button>' +
        '<button type="button" class="btn btn-sm btn-secondary" data-act="export-plan" data-id="' + esc(plan.id) + '">' + icon("doc") + ' Exportar / Compartilhar</button>' +
        '<button type="button" class="btn btn-sm btn-secondary" data-act="open-shopping-for" data-id="' + esc(plan.id) + '">' + icon("cart") + ' Compras</button>' +
      '</div></div>';

    meals.forEach(function (meal) {
      const mt = mealTotals(meal);
      const goal = mealGoal(meal, plan, meals);
      const pct = goal ? Math.min(100, Math.round(mt.kcal / goal * 100)) : 0;
      html += '<div class="card meal-card"><div class="meal-head"><div><div class="meal-title">' + esc(meal.name) + '</div>' +
        '<div class="small muted num">' + n(mt.kcal, 0) + ' kcal · P ' + n(mt.p, 0) + 'g · C ' + n(mt.c, 0) + 'g · G ' + n(mt.fat, 0) + 'g</div></div>' +
        '<div class="row">' +
          '<button type="button" class="icon-btn" data-act="rename-meal" data-plan="' + esc(plan.id) + '" data-meal="' + esc(meal.id) + '" aria-label="Renomear refeição">' + icon("edit") + '</button>' +
          '<button type="button" class="icon-btn" data-act="delete-meal" data-plan="' + esc(plan.id) + '" data-meal="' + esc(meal.id) + '" aria-label="Excluir refeição">' + icon("trash") + '</button>' +
          '<button type="button" class="btn btn-sm btn-soft" data-act="add-food" data-plan="' + esc(plan.id) + '" data-meal="' + esc(meal.id) + '">' + icon("plus") + ' Alimento</button>' +
        '</div></div>' +
        '<div class="meal-goal-edit"><label>Meta <input type="number" min="0" step="10" value="' + goal + '" data-meal-goal="' + esc(meal.id) + '" data-plan="' + esc(plan.id) + '" aria-label="Meta de kcal de ' + esc(meal.name) + '"> kcal</label>' +
        '<span class="num small muted">' + n(mt.kcal,0) + " / " + n(goal,0) + " kcal · " + pct + '%</span>' +
        '<button type="button" class="btn btn-sm ' + (meal.done ? "btn-soft" : "btn-secondary") + '" data-act="toggle-meal-done" data-plan="' + esc(plan.id) + '" data-meal="' + esc(meal.id) + '">' + (meal.done ? "Concluída ✓" : "Concluir refeição") + '</button></div>' +
        '<div class="meal-goal-bar" style="margin:8px 0"><i style="width:' + pct + '%"></i></div>';
      if (!meal.items.length) {
        html += '<div class="small muted" style="padding:8px 0">Nenhum alimento nesta refeição. Toque em "Alimento" para adicionar.</div>';
      } else {
        meal.items.forEach(function (it) {
          const f = FOOD_MAP[it.foodId];
          if (!f) return;
          const m = itemMacros(it);
          const conflict = allergenConflict(f, patient);
          const rowCls = it.flagged || conflict.length ? "flagged" : "";
          html += '<div class="' + rowCls + '"><div class="food-row">' +
            '<div class="food-main"><div class="food-name">' + esc(f.name) +
              ((it.flagged || conflict.length) ? ' <span class="badge badge-danger">' + icon("alert") + ' Alérgeno</span>' : '') + '</div>' +
            '<div class="food-meta">' + esc(qtyLabel(f, it.grams)) + ' · ' + esc(bestMeasure(f, it.grams)) +
              ' · P ' + n(m.p, 1) + 'g C ' + n(m.c, 1) + 'g G ' + n(m.fat, 1) + 'g</div></div>' +
            '<div class="food-kcal num">' + n(m.kcal, 0) + ' kcal</div>' +
            '<div class="food-actions">' +
              '<button type="button" class="icon-btn" data-act="edit-item" data-plan="' + esc(plan.id) + '" data-meal="' + esc(meal.id) + '" data-item="' + esc(it.id) + '" aria-label="Editar quantidade de ' + esc(f.name) + '">' + icon("edit") + '</button>' +
              '<button type="button" class="icon-btn" data-act="swap-item" data-plan="' + esc(plan.id) + '" data-meal="' + esc(meal.id) + '" data-item="' + esc(it.id) + '" aria-label="Trocar ' + esc(f.name) + ' por equivalente">' + icon("swap") + '</button>' +
              '<button type="button" class="icon-btn" data-act="delete-item" data-plan="' + esc(plan.id) + '" data-meal="' + esc(meal.id) + '" data-item="' + esc(it.id) + '" aria-label="Remover ' + esc(f.name) + '">' + icon("trash") + '</button>' +
            '</div></div></div>';
        });
      }
      html += '</div>';
    });
    html += '<button type="button" class="btn btn-secondary btn-block" data-act="add-meal" data-id="' + esc(plan.id) + '">' + icon("plus") + ' Adicionar refeição</button>';
    return html;
  }

  function buildChart(records, metric, hideWeight) {
    const W = 620, H = 250, padL = hideWeight ? 16 : 48, padR = 18, padT = 18, padB = 32;
    const innerW = W - padL - padR, innerH = H - padT - padB;
    const colors = { peso: "#0f7a4d", cintura: "#b35c00", massa: "#1565a8", gordura: "#b3261e", tendencia: "#0f7a4d" };
    const color = colors[metric] || colors.peso;
    const unit = metric === "cintura" ? "cm" : (metric === "gordura" ? "%" : "kg");
    const isTrend = metric === "tendencia";
    const field = metric === "massa" ? "leanMass" : metric === "gordura" ? "bodyFat" : metric === "cintura" ? "waist" : "weight";

    let vals = records.map(function (r) { return Number(r[field]); }).filter(function (v) { return isFinite(v) && v > 0; });
    if (!vals.length) return "";
    const base = vals[0];
    if (isTrend && vals.length > 1) vals = vals.map(function (v) { return v / base * 100; });
    const minV = Math.min.apply(null, vals), maxV = Math.max.apply(null, vals);
    const spread = Math.max(maxV - minV, isTrend ? 1 : 2);
    const lo = minV - spread * 0.18, hi = maxV + spread * 0.18;
    const x = function (i) { return padL + (records.length === 1 ? innerW / 2 : (i / (records.length - 1)) * innerW); };
    const y = function (v) { return padT + innerH - ((v - lo) / (hi - lo)) * innerH; };

    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Gráfico de evolução">';
    for (let i = 0; i <= 4; i++) {
      const gy = padT + (innerH / 4) * i;
      s += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy + '" stroke="rgba(255,255,255,.14)" stroke-width="1"/>';
      if (!(hideWeight && isTrend)) {
        const gv = hi - ((hi - lo) / 4) * i;
        s += '<text x="' + (padL - 6) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="11" fill="rgba(255,255,255,.64)">' + n(gv, 1) + '</text>';
      }
    }
    const validRecords = records.filter(function (r) { return validMetric(r[field]) != null; });
    const pts = validRecords.map(function (r, i) {
      let v = Number(r[field]);
      if (isTrend && base) v = v / base * 100;
      const px = padL + (validRecords.length === 1 ? innerW / 2 : (i / (validRecords.length - 1)) * innerW);
      return { x: px, y: y(v), v: v, r: r };
    });
    if (pts.length > 1) {
      s += '<polyline fill="none" stroke="' + color + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" points="' +
        pts.map(function (p) { return p.x.toFixed(1) + "," + p.y.toFixed(1); }).join(" ") + '"/>';
    }
    pts.forEach(function (p) {
      const label = (hideWeight && isTrend) ? "Tendência em " + dateBR(p.r.date) : dateBR(p.r.date) + ": " + n(p.v, 1) + unit;
      s += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="5" fill="#fff" stroke="' + color + '" stroke-width="2.5"><title>' + esc(label) + '</title></circle>';
    });
    [0, Math.floor((pts.length - 1) / 2), pts.length - 1].forEach(function (idx) {
      if (!pts[idx]) return;
      s += '<text x="' + pts[idx].x.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11" fill="currentColor" opacity=".65">' + esc(dateShort(pts[idx].r.date)) + '</text>';
    });
    s += '</svg>';
    return s;
  }
  function getWorkouts(pid){ return (Array.isArray(state.workouts)?state.workouts:[]).filter(function(w){return w && typeof w === "object" && w.patientId===pid;}); }
  function openWorkoutForm(workout, presetPatientId){
    const isNew=!workout;
    workout = workout || {id:null,patientId:presetPatientId||(state.patients[0]&&state.patients[0].id)||"",name:"Treino A",goal:"Hipertrofia",notes:"",sessions:[{id:uid("ws"),name:"Sessão 1",exercises:[{id:uid("we"),name:"Agachamento",sets:"3",reps:"10-12",load:"",rest:"60-90s",notes:""}]}]};
    if(!state.patients.length){ toast("Cadastre um paciente primeiro.", true); return; }
    const body = '<form id="form-workout" data-form="workout" data-id="'+esc(isNew?"":workout.id)+'">'+
      fieldHTML("patientId","Paciente *",workout.patientId,{type:"select",options:state.patients.map(function(p){return {value:p.id,label:p.name};})})+
      '<div class="grid-2">'+fieldHTML("name","Nome do treino *",workout.name,{error:"Informe o nome."})+fieldHTML("goal","Objetivo",workout.goal,{placeholder:"Ex.: hipertrofia, emagrecimento"})+'</div>'+
      fieldHTML("notes","Observações gerais",workout.notes,{type:"textarea",placeholder:"Aquecimento, cardio, cuidados, progressão..."})+
      '<div class="info-box" style="margin-top:8px">'+icon("info")+'<div class="small">Monte as sessões/exercícios depois de salvar (botão “Editar exercícios”).</div></div>'+
      '</form>';
    openModal(isNew?"Novo treino":"Editar treino", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>'+
      '<button type="submit" form="form-workout" class="btn">'+(isNew?"Criar treino":"Salvar")+'</button>');
  }
  function workoutTotals(w){ let ex=0; const sessions=w && Array.isArray(w.sessions)?w.sessions.filter(function(s){return s && typeof s === "object";}):[]; sessions.forEach(function(s){ ex += Array.isArray(s.exercises)?s.exercises.filter(Boolean).length:0; }); return {sessions:sessions.length, exercises:ex}; }
  function viewEvolucao() {
    if (!state.patients.length) return emptyState("Cadastre um paciente", "As medições de evolução ficam vinculadas a um paciente.", "Novo paciente", "new-patient");
    const pid = ui.patientId || state.patients[0].id;
    const p = getPatient(pid) || state.patients[0];
    ui.patientId = p.id;
    const records = evolutionsForPatient(p.id);
    const hideWeight = !!p.hideWeight;
    if (hideWeight && ui.evoMetric !== "tendencia") ui.evoMetric = "tendencia";
    if (!hideWeight && ui.evoMetric === "tendencia") ui.evoMetric = "peso";

    let html = '<div class="section"><div class="row-between" style="margin-bottom:12px"><div class="eyebrow">Paciente</div>' +
      '<div class="row"><button type="button" class="btn btn-sm btn-secondary" data-act="patient-measures" data-id="' + esc(p.id) + '">Medidas</button>' +
      '<button type="button" class="btn btn-sm" data-act="new-evo" data-id="' + esc(p.id) + '">' + icon("plus") + ' Nova medição</button></div></div>' +
      '<select aria-label="Paciente" id="evo-patient-sel" data-act="switch-evo-patient">' +
        state.patients.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === p.id ? " selected" : "") + '>' + esc(x.name) + '</option>'; }).join("") +
      '</select></div>';

    if (!records.length) return html + emptyState("Nenhuma medição registrada", "Registre peso, cintura e massa magra para acompanhar a evolução.", "Registrar medição", "new-evo", ' data-id="' + esc(p.id) + '"');

    const first = records[0], last = records[records.length - 1];
    const fw = firstValidRecord(records, "weight"), lw = lastValidRecord(records, "weight");
    const fc = firstValidRecord(records, "waist"), lc = lastValidRecord(records, "waist");
    const fm = firstValidRecord(records, "leanMass"), lm = lastValidRecord(records, "leanMass");
    const prevW = records.filter(function (r) { return validMetric(r.weight) != null && r !== lw; }).pop() || null;
    const prevC = records.filter(function (r) { return validMetric(r.waist) != null && r !== lc; }).pop() || null;
    html += '<div class="card" style="margin-bottom:14px"><div class="row-between">' +
      '<div><div class="eyebrow">Variação desde o início</div><div class="small muted">' + esc(dateBR(first.date)) + ' → ' + esc(dateBR(last.date)) + '</div></div>' +
      '<button type="button" class="btn btn-sm btn-secondary" data-act="toggle-hide-weight" data-id="' + esc(p.id) + '" aria-pressed="' + hideWeight + '">' +
        icon(hideWeight ? "eyeOff" : "eye") + ' ' + (hideWeight ? "Mostrar peso" : "Esconder peso") + '</button></div>' +
      '<div class="grid-3" style="margin-top:12px">' +
        '<div><div class="eyebrow">Peso</div><div class="strong num">' + (hideWeight ? "Oculto" : metricText(records, "weight", " kg")) + '</div><div class="small">' + variationText(fw && fw.weight, lw && lw.weight, " kg") + '</div></div>' +
        '<div><div class="eyebrow">Cintura</div><div class="strong num">' + metricText(records, "waist", " cm") + '</div><div class="small">' + variationText(fc && fc.waist, lc && lc.waist, " cm") + '</div></div>' +
        '<div><div class="eyebrow">Massa magra</div><div class="strong num">' + metricText(records, "leanMass", " kg") + '</div><div class="small">' + variationText(fm && fm.leanMass, lm && lm.leanMass, " kg") + '</div></div>' +
      '</div>' +
      ((prevW || prevC) ? '<div class="divider"></div><div class="small muted">Desde a medição anterior: ' +
        (prevW && lw ? '<strong>' + variationText(prevW.weight, lw.weight, " kg") + '</strong> no peso' : '') +
        (prevW && lw && prevC && lc ? ' · ' : '') +
        (prevC && lc ? '<strong>' + variationText(prevC.waist, lc.waist, " cm") + '</strong> na cintura' : '') + '</div>' : '') +
      '</div>';

    html += '<div class="card"><div class="row-between" style="margin-bottom:10px"><h3>Gráfico</h3>' +
      '<span class="badge badge-brand">' + (hideWeight ? "Só tendência" : "Valores visíveis") + '</span></div>' +
      '<div class="segmented" role="tablist" aria-label="Métrica do gráfico">' +
        (hideWeight ? [{ id: "tendencia", label: "Tendência" }] : [
          { id: "peso", label: "Peso" }, { id: "cintura", label: "Cintura" }, { id: "massa", label: "Massa magra" }, { id: "gordura", label: "Gordura" }
        ]).map(function (m) {
          return '<button type="button" role="tab" aria-selected="' + (ui.evoMetric === m.id) + '" data-act="evo-metric" data-metric="' + m.id + '">' + m.label + '</button>';
        }).join("") +
      '</div>' +
      '<div class="chart-wrap" style="margin-top:12px">' + buildChart(records, ui.evoMetric, hideWeight) + '</div>' +
      '<div class="small muted" style="margin-top:6px">' +
        (hideWeight ? 'Modo "esconder peso" ativo: o valor absoluto do peso não aparece, apenas a tendência e a variação.' : 'Toque ou passe o cursor nos pontos para ver os valores de cada data.') +
      '</div></div>';

    html += '<div class="section"><div class="section-head"><h2>Histórico (' + records.length + ')</h2></div><div class="card">' +
      records.slice().reverse().map(function (r) {
        return '<div class="list-item"><div class="item-main"><div class="item-title">' + esc(dateBR(r.date)) + '</div>' +
          '<div class="item-sub">' + [(hideWeight ? "Peso oculto" : (validMetric(r.weight) != null ? n(r.weight, 1) + " kg" : "")), (validMetric(r.waist) != null ? 'Cintura ' + n(r.waist, 1) + ' cm' : ''), (validMetric(r.leanMass) != null ? 'Massa magra ' + n(r.leanMass, 1) + ' kg' : ''), (validMetric(r.bodyFat) != null ? 'Gordura ' + n(r.bodyFat, 1) + '%' : '')].filter(Boolean).join(' · ') +
          (r.measurements ? ' · ' + [["neck","Pescoço"],["hip","Quadril"],["arm","Braço"],["thigh","Coxa"],["calf","Panturrilha"]].filter(function (l) { return Number(r.measurements[l[0]]) > 0; }).map(function (l) { return l[1] + ' ' + n(r.measurements[l[0]], 1) + ' cm'; }).join(' · ') : '') +
          '</div></div>' +
          '<button type="button" class="icon-btn" data-act="delete-evo" data-id="' + esc(r.id) + '" aria-label="Excluir medição de ' + esc(dateBR(r.date)) + '">' + icon("trash") + '</button></div>';
      }).join("") + '</div></div>';
    return html;
  }

  function viewFoodBank() {
    state.customFoods = state.customFoods || [];
    state.recipes = state.recipes || [];
    const foods = state.customFoods;
    const recipes = state.recipes;
    let html = '<div class="section stack">' +
      '<div class="row-between"><div><div class="eyebrow">Banco personalizado</div><h2>Alimentos e receitas</h2>' +
      '<div class="section-sub">Seus cadastros entram na busca, na frase livre e nos planos.</div></div></div>' +
      '<div class="card stack"><div class="row-between"><strong>Meus alimentos (' + foods.length + ')</strong>' +
      '<button type="button" class="btn btn-sm" data-act="new-custom-food">' + icon("plus") + ' Novo alimento</button></div>' +
      (foods.length ? '<div class="list">' + foods.map(function (f) {
        return '<div class="list-item"><div class="item-main"><div class="item-title">' + esc(f.name) + '</div>' +
          '<div class="item-sub">' + esc(f.dataSource || f.category) + ' · ' + esc(f.category) + ' · ' + n(f.kcal, 0) + ' kcal/100g · P ' + n(f.p, 1) + 'g · C ' + n(f.c, 1) + 'g · G ' + n(f.fat, 1) + 'g' + foodSourceLinkHTML(f) + '</div></div>' +
          '<div class="row"><button type="button" class="icon-btn" data-act="edit-custom-food" data-id="' + esc(f.id) + '" aria-label="Editar alimento">' + icon("edit") + '</button>' +
          '<button type="button" class="icon-btn" data-act="delete-custom-food" data-id="' + esc(f.id) + '" aria-label="Excluir alimento">' + icon("trash") + '</button></div></div>';
      }).join('') + '</div>' : '<div class="small muted">Nenhum alimento próprio ainda. Cadastre suplementos, produtos de marca ou itens da sua região.</div>') +
      '</div>' +
      '<div class="card stack"><div class="row-between"><strong>Minhas receitas (' + recipes.length + ')</strong>' +
      '<button type="button" class="btn btn-sm" data-act="new-recipe">' + icon("plus") + ' Nova receita</button></div>' +
      (recipes.length ? '<div class="list">' + recipes.map(function (r) {
        const servings = Math.max(1, Number(r.servings) || 1);
        const t = { kcal: 0, p: 0, c: 0, fat: 0 };
        (r.items || []).forEach(function (it) { const f = FOOD_MAP[it.foodId]; if (!f) return; const m = { kcal: f.kcal * it.grams / 100, p: f.p * it.grams / 100, c: f.c * it.grams / 100, fat: f.fat * it.grams / 100 }; t.kcal += m.kcal; t.p += m.p; t.c += m.c; t.fat += m.fat; });
        return '<div class="list-item"><div class="item-main"><div class="item-title">' + esc(r.name) + '</div>' +
          '<div class="item-sub">' + servings + ' porção(ões) · por porção: ' + n(t.kcal / servings, 0) + ' kcal · P ' + n(t.p / servings, 1) + 'g · C ' + n(t.c / servings, 1) + 'g · G ' + n(t.fat / servings, 1) + 'g</div></div>' +
          '<div class="row"><button type="button" class="btn btn-sm btn-soft" data-act="open-recipe-add" data-id="' + esc(r.id) + '">Usar em refeição</button>' +
          '<button type="button" class="icon-btn" data-act="edit-recipe" data-id="' + esc(r.id) + '" aria-label="Editar receita">' + icon("edit") + '</button>' +
          '<button type="button" class="icon-btn" data-act="delete-recipe" data-id="' + esc(r.id) + '" aria-label="Excluir receita">' + icon("trash") + '</button></div></div>';
      }).join('') + '</div>' : '<div class="small muted">Crie receitas próprias (ex.: bolo fit, panqueca, marmita) com os macros calculados automaticamente.</div>') +
      '</div></div>';
    return html;
  }
  function openCustomFoodForm(food) {
    const isNew = !food;
    food = food || { name: "", category: "Alimento próprio", unit: "g", kcal: "", p: "", c: "", fat: "", mlDensity: 1, scoopGrams: 30, portions: [], allergens: [], micros: {} };
    const m = food.micros || {};
    const unitOptions = [{ value: "g", label: "Sólido / gramas (g)" }, { value: "ml", label: "Líquido / mililitros (ml)" }, { value: "scoop", label: "Suplemento / medidor (scoop)" }];
    const body = '<form id="form-custom-food" data-form="custom-food" data-id="' + esc(isNew ? "" : food.id) + '">' +
      '<div class="grid-2">' +
        fieldHTML("name", "Nome *", food.name, { placeholder: "Ex.: Whey isolado sabor baunilha" }) +
        fieldHTML("category", "Categoria", food.category, { placeholder: "Ex.: Suplementos" }) +
      '</div>' +
      fieldHTML("unit", "Unidade principal", food.unit, { type: "select", options: unitOptions }) +
      '<div class="info-box" style="margin-top:8px;margin-bottom:8px">' + icon("info") + '<div class="small">Macros informados <strong>por 100 g</strong> do alimento (em ml, assuma 100 g ≈ 100 ml ajustando a densidade abaixo se preciso). Os cálculos internos continuam em gramas.</div></div>' +
      '<div class="grid-2">' +
        fieldHTML("kcal", "Calorias (kcal/100g) *", food.kcal, { type: "number", min: 0, max: 1000, step: "0.1" }) +
        fieldHTML("p", "Proteína (g/100g) *", food.p, { type: "number", min: 0, max: 100, step: "0.1" }) +
      '</div><div class="grid-2">' +
        fieldHTML("c", "Carboidrato (g/100g) *", food.c, { type: "number", min: 0, max: 100, step: "0.1" }) +
        fieldHTML("fat", "Gordura (g/100g) *", food.fat, { type: "number", min: 0, max: 100, step: "0.1" }) +
      '</div>' +
      '<details style="margin-top:10px"><summary class="strong" style="cursor:pointer;padding:8px 0">Unidades (ml / scoop) e porções extras</summary>' +
        '<div class="grid-2" style="margin-top:8px">' +
          fieldHTML("mlDensity", "Peso de 1 ml (em g)", food.mlDensity, { type: "number", min: 0.5, max: 2, step: "0.01" }) +
          fieldHTML("scoopGrams", "Peso de 1 scoop (em g)", food.scoopGrams, { type: "number", min: 5, max: 300, step: "1" }) +
        '</div>' +
        fieldHTML("extraPortions", "Porções extras (formato: nome=gramas; separadas por ;)", (food.portions || []).map(function (p) { return p.label + "=" + p.grams; }).join("; "), { placeholder: "ex.: 1 colher de sopa=15; 1 unidade=50" }) +
      '</details>' +
      '<details style="margin-top:10px"><summary class="strong" style="cursor:pointer;padding:8px 0">Micronutrientes (opcional — só preencha se souber)</summary>' +
        '<div class="small muted" style="margin:6px 0">Valores por 100 g. Deixe em branco os que não tiver.</div>' +
        '<div class="grid-2">' +
          fieldHTML("m_fiber", "Fibra (g)", m.fiber || "", { type: "number", min: 0, step: "0.1" }) +
          fieldHTML("m_sodium", "Sódio (mg)", m.sodium || "", { type: "number", min: 0, step: "1" }) +
          fieldHTML("m_calcium", "Cálcio (mg)", m.calcium || "", { type: "number", min: 0, step: "1" }) +
          fieldHTML("m_iron", "Ferro (mg)", m.iron || "", { type: "number", min: 0, step: "0.1" }) +
          fieldHTML("m_potassium", "Potássio (mg)", m.potassium || "", { type: "number", min: 0, step: "1" }) +
          fieldHTML("m_vitC", "Vitamina C (mg)", m.vitC || "", { type: "number", min: 0, step: "0.1" }) +
        '</div>' +
      '</details>' +
      '<div class="field" style="margin-top:10px"><span class="field-label">Alérgenos</span><div class="pill-row">' +
        Object.keys(D.ALLERGEN_LABELS).map(function (k) {
          const on = (food.allergens || []).includes(k);
          return '<button type="button" class="check-chip" data-act="toggle-allergen" data-allergen="' + esc(k) + '" aria-pressed="' + on + '">' + esc(D.ALLERGEN_LABELS[k]) + '</button>';
        }).join("") + '</div></div>' +
      '</form>';
    openModal(isNew ? "Novo alimento" : "Editar alimento", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-custom-food" class="btn">' + (isNew ? "Cadastrar" : "Salvar") + '</button>');
  }
  function parseExtraPortions(str) {
    return String(str || "").split(";").map(function (s) { return s.trim(); }).filter(Boolean).map(function (part) {
      const idx = part.lastIndexOf("=");
      if (idx <= 0) return null;
      const label = part.slice(0, idx).trim();
      const grams = Number(String(part.slice(idx + 1)).replace(",", ".").trim());
      if (!label || !(grams > 0) || grams > 5000) return null;
      return { label: label, grams: grams };
    }).filter(Boolean);
  }
  function openRecipeForm(recipe) {
    const isNew = !recipe;
    recipe = JSON.parse(JSON.stringify(recipe || { name: "", servings: 1, notes: "", items: [] }));
    const foodOptions = allFoods().map(function (f) { return { value: f.id, label: f.name + " (" + f.category + ")" }; });
    let itemsHtml = (recipe.items || []).map(function (it, idx) {
      const f = FOOD_MAP[it.foodId];
      return '<div class="list-item" style="padding:6px 0"><div class="item-main"><div class="item-title small">' + esc(f ? f.name : "Alimento removido") + '</div></div>' +
        '<div class="row"><input type="number" class="input" style="width:92px" min="1" max="5000" value="' + esc(it.grams) + '" data-recipe-idx="' + idx + '" aria-label="Quantidade em gramas"> <span class="small muted">g</span>' +
        '<button type="button" class="icon-btn" data-act="recipe-remove-ing" data-idx="' + idx + '" aria-label="Remover ingrediente">' + icon("close") + '</button></div></div>';
    }).join("");
    const body = '<form id="form-recipe" data-form="recipe" data-id="' + esc(isNew ? "" : recipe.id) + '">' +
      '<input type="hidden" name="draftItems" value="' + esc(JSON.stringify(recipe.items || [])) + '"> ' +
      fieldHTML("name", "Nome da receita *", recipe.name, { placeholder: "Ex.: Panqueca de banana e aveia" }) +
      '<div class="grid-2">' + fieldHTML("servings", "Rende quantas porções? *", recipe.servings, { type: "number", min: 1, max: 50 }) +
        fieldHTML("newFoodId", "Adicionar ingrediente", "", { type: "select", options: [{ value: "", label: "Escolha um alimento..." }].concat(foodOptions) }) + '</div>' +
      '<div class="row" style="margin-bottom:10px"><button type="button" class="btn btn-sm btn-secondary" data-act="recipe-add-ing">+ Adicionar alimento selecionado</button></div>' +
      '<div class="card card-flat" style="padding:8px 12px">' + (itemsHtml || '<div class="small muted">Nenhum ingrediente adicionado ainda.</div>') + '</div>' +
      '<div class="field" style="margin-top:10px"><label for="recipe-notes">Modo de preparo / notas</label><textarea id="recipe-notes" name="notes" rows="3">' + esc(recipe.notes || "") + '</textarea></div>' +
      '</form>';
    openModal(isNew ? "Nova receita" : "Editar receita", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="button" class="btn" data-act="save-recipe-draft">' + (isNew ? "Criar receita" : "Salvar receita") + '</button>');
  }
  function recipeDraftItems() {
    const el = document.querySelector('#form-recipe input[name="draftItems"]');
    if (!el) return [];
    try { return JSON.parse(el.value || "[]"); } catch (e) { return []; }
  }
  function setRecipeDraftItems(items) {
    const el = document.querySelector('#form-recipe input[name="draftItems"]');
    if (!el) return;
    el.value = JSON.stringify(items);
    const box = el.parentElement.querySelector(".card-flat");
    if (!box) return;
    box.innerHTML = items.length ? items.map(function (it, idx) {
      const f = FOOD_MAP[it.foodId];
      return '<div class="list-item" style="padding:6px 0"><div class="item-main"><div class="item-title small">' + esc(f ? f.name : "Alimento") + '</div></div>' +
        '<div class="row"><input type="number" class="input" style="width:92px" min="1" max="5000" value="' + esc(it.grams) + '" data-recipe-idx="' + idx + '" aria-label="Quantidade em gramas"> <span class="small muted">g</span>' +
        '<button type="button" class="icon-btn" data-act="recipe-remove-ing" data-idx="' + idx + '" aria-label="Remover ingrediente">' + icon("close") + '</button></div></div>';
    }).join("") : '<div class="small muted">Nenhum ingrediente adicionado ainda.</div>';
  }
  function commitRecipeIngredientsBeforeSubmit() {
    const list = recipeDraftItems();
    document.querySelectorAll("#form-recipe [data-recipe-idx]").forEach(function (inp) {
      const i = Number(inp.dataset.recipeIdx);
      const g = Number(inp.value);
      if (list[i] && g > 0) list[i].grams = g;
    });
    return list.filter(function (it) { return it.grams > 0; });
  }
  function openAddRecipeToMealModal(recipe) {
    if (!recipe.items || !recipe.items.length) { toast("Esta receita ainda não tem ingredientes.", true); return; }
    const meals = [];
    (state.plans || []).forEach(function (pl) {
      (pl.meals || []).forEach(function (m) { meals.push({ value: pl.id + "|" + m.id, label: pl.name + " — " + m.name }); });
    });
    if (!meals.length) { toast("Crie um plano alimentar primeiro.", true); return; }
    const body = '<form id="form-add-recipe-meal" data-form="add-recipe-meal" data-id="' + esc(recipe.id) + '">' +
      fieldHTML("targetMeal", "Onde adicionar?", meals[0].value, { type: "select", options: meals }) +
      fieldHTML("portions", "Quantas porções da receita?", 1, { type: "number", min: 0.25, max: 20, step: "0.25" }) +
      '<div class="small muted">Os ingredientes serão adicionados separadamente à refeição, com alerta se houver alérgeno.</div></form>';
    openModal("Usar receita em refeição", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-add-recipe-meal" class="btn">Adicionar</button>');
  }

  function viewMais() {
    if (ui.sub === "evolucao") { ui.tab = "evolucao"; ui.sub = null; return viewEvolucao(); }
    if (ui.sub === "foodbank") return viewFoodBank();
    if (ui.sub === "notes") return viewNotes();
    if (ui.sub === "retornos") return viewRetornos();
    if (ui.sub === "packages" || ui.sub === "payments") { ui.sub = "retornos"; return viewRetornos(); }
    if (ui.sub === "shopping") return viewShopping();
    if (ui.sub === "settings") return viewSettings();
    if (ui.sub === "privacy") return viewPrivacy();
    if (ui.sub === "templates") return viewTemplates();
    if (ui.sub === "checkins") return viewCheckins();

    const c = cfg();
    const groups = [
      { title: "Acompanhar", items: [
        { sub: "evolucao", title: "Evolução", ico: "chart" },
        { sub: "checkins", title: "Adesão e hábitos", ico: "heart" },
        { sub: "retornos", title: "Retornos", ico: "calendar" }
      ]},
      { title: "Trabalho", items: [
        { sub: "notes", title: "Notas de consulta", ico: "note" }
      ]},
      { title: "Ferramentas", items: [
        { sub: "shopping", title: "Lista de compras", ico: "cart" },
        { sub: "foodbank", title: "Alimentos e receitas", ico: "box" },
        { sub: "templates", title: "Modelos de plano", ico: "copy" }
      ]},
      { title: "Sistema", items: [
        { sub: "settings", title: "Configurações e dados", ico: "sliders" },
        { sub: "privacy", title: "Privacidade", ico: "shield" }
      ]}
    ];
    return '<div class="section mais-simple"><div class="mais-head"><div><h2>Mais</h2><div class="section-sub">Atalhos do consultório</div></div>' +
      '<button type="button" class="glass-toggle" data-act="toggle-glass" role="switch" aria-checked="' + !!c.translucent + '"><span class="glass-toggle-txt"><strong>Translúcido</strong><small>' + (c.translucent ? "Ligado" : "Desligado") + '</small></span><span class="switch" aria-hidden="true"><span></span></span></button></div>' +
      '<div class="mais-groups">' + groups.map(function (g) {
        return '<section class="mais-group"><h3>' + esc(g.title) + '</h3><div class="mais-list">' + g.items.map(function (it) {
          return '<button type="button" class="mais-row" data-act="go-sub" data-tab="mais" data-sub="' + it.sub + '"><span class="menu-icon">' + icon(it.ico) + '</span><strong>' + esc(it.title) + '</strong>' + icon("chevron") + '</button>';
        }).join("") + '</div></section>';
      }).join("") + '</div></div>';
  }

  function planTemplateTotals(tpl) {
    const t = { kcal: 0, p: 0, c: 0, fat: 0 };
    (tpl.meals || []).forEach(function (m) { const mt = mealTotals(m); t.kcal += mt.kcal; t.p += mt.p; t.c += mt.c; t.fat += mt.fat; });
    return t;
  }
  function viewTemplates() {
    const list = (state.planTemplates || []).slice().sort(function (a, b) { return String(b.createdAt || "").localeCompare(String(a.createdAt || "")); });
    let html = '<div class="section"><div class="section-head"><div><h2>Modelos de plano</h2>' +
      '<div class="section-sub">Salve um plano pronto como modelo (em Plano → Gerenciar) e aplique a qualquer paciente sem refazer do zero.</div></div></div>';
    if (!list.length) return html + emptyState("Nenhum modelo salvo", "Abra um plano alimentar, toque em Gerenciar e depois em Salvar como modelo.", "Ir para Plano", "go-tab", ' data-tab="plano"') + '</div>';
    html += list.map(function (tpl) {
      const t = planTemplateTotals(tpl);
      const meals = (tpl.meals || []).length;
      const items = (tpl.meals || []).reduce(function (acc, m) { return acc + (m.items || []).length; }, 0);
      return '<div class="card" style="margin-bottom:10px"><div class="row-between"><div><div class="item-title">' + esc(tpl.name) + '</div>' +
        '<div class="small muted">' + meals + ' refeições · ' + items + ' alimentos · ' + n(t.kcal, 0) + ' kcal · P ' + n(t.p, 0) + 'g C ' + n(t.c, 0) + 'g G ' + n(t.fat, 0) + 'g</div></div>' +
        '<div class="row"><button type="button" class="btn btn-sm" data-act="apply-template" data-id="' + esc(tpl.id) + '">Aplicar a paciente</button>' +
        '<button type="button" class="icon-btn" data-act="delete-template" data-id="' + esc(tpl.id) + '" aria-label="Excluir modelo">' + icon("trash") + '</button></div></div></div>';
    }).join("") + '</div>';
    return html;
  }
  function checkinsForPatient(pid) {
    return (state.checkins || []).filter(function (c) { return c.patientId === pid; })
      .sort(function (a, b) { return b.date.localeCompare(a.date); });
  }
  function viewCheckins() {
    if (!state.patients.length) return emptyState("Cadastre um paciente", "O check-in de adesão é vinculado a um paciente.", "Novo paciente", "new-patient");
    const pid = ui.checkinPatientId || state.patients[0].id;
    const p = getPatient(pid) || state.patients[0];
    ui.checkinPatientId = p.id;
    const list = checkinsForPatient(p.id);
    const last7 = list.filter(function (c) { return daysBetween(todayISO(), c.date) < 7 && daysBetween(todayISO(), c.date) >= 0; });
    function avg(key) {
      const vals = last7.map(function (c) { return Number(c[key]); }).filter(function (v) { return isFinite(v) && v > 0; });
      return vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) / vals.length : 0;
    }
    const adh = avg("adherence"), water = avg("water"), sleep = avg("sleep");
    const trained = last7.filter(function (c) { return c.trained; }).length;
    let html = '<div class="section"><div class="row-between" style="margin-bottom:12px"><div><div class="eyebrow">Adesão e hábitos</div>' +
      '<div class="small muted">Resumo dos últimos 7 dias de ' + esc(p.name) + '</div></div>' +
      '<button type="button" class="btn btn-sm" data-act="new-checkin" data-id="' + esc(p.id) + '">' + icon("plus") + ' Check-in de hoje</button></div>' +
      '<div class="card card-tint" style="margin-bottom:14px"><div class="row-between"><div><strong>Paciente preenche e envia</strong>' +
      '<div class="small muted" style="margin-top:4px">Mande o link: ele cria a conta dele, vê hábitos + treino prescrito, registra kg/reps por série com check e tudo cai aqui.</div></div>' +
      '<div class="row"><button type="button" class="btn btn-sm btn-secondary" data-act="import-habit-submissions" data-id="' + esc(p.id) + '">Importar respostas</button>' +
      '<button type="button" class="btn btn-sm" data-act="share-habit-link" data-id="' + esc(p.id) + '">Enviar link</button></div></div></div>' +
      '<select aria-label="Paciente" id="checkin-patient-sel" data-act="switch-checkin-patient">' +
        state.patients.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === p.id ? " selected" : "") + '>' + esc(x.name) + '</option>'; }).join("") + '</select>' +
      '<div class="grid-2" style="margin:14px 0">' +
      '<div class="stat"><div class="stat-head"><span>Adesão média</span>' + icon("heart") + '</div><div class="stat-value num">' + (adh ? n(adh, 1) + ' / 5' : '—') + '</div></div>' +
      '<div class="stat"><div class="stat-head"><span>Treinos (7 dias)</span>' + icon("dumbbell") + '</div><div class="stat-value num">' + trained + '</div></div>' +
      '<div class="stat"><div class="stat-head"><span>Água média</span>' + icon("info") + '</div><div class="stat-value num">' + (water ? n(water, 1) + ' L' : '—') + '</div></div>' +
      '<div class="stat"><div class="stat-head"><span>Sono médio</span>' + icon("eye") + '</div><div class="stat-value num">' + (sleep ? n(sleep, 1) + ' h' : '—') + '</div></div></div>';
    if (window.NutriCloud && window.NutriCloud.isLoggedIn() && Date.now() - ui.habitLastSync > 60000) {
      setTimeout(function () { importHabitSubmissions(p.id, true); }, 0);
    }
    if (!list.length) html += emptyState("Nenhum check-in ainda", "Registre adesão, água, sono, fome e treino em menos de um minuto por dia.", "Fazer check-in", "new-checkin", ' data-id="' + esc(p.id) + '"');
    else html += '<div class="card">' + list.slice(0, 30).map(function (c) {
      return '<div class="list-item"><div class="avatar">' + esc(dateShort(c.date)) + '</div>' +
        '<div class="item-main"><div class="item-title">Adesão ' + esc(c.adherence || "—") + '/5' + (c.trained ? ' · treinou' : '') + (c.source === "paciente" ? ' · enviado pelo paciente' : '') + '</div>' +
        '<div class="item-sub">' + [c.water ? n(c.water, 1) + ' L de água' : '', c.sleep ? n(c.sleep, 1) + ' h de sono' : '', c.hunger ? 'fome ' + c.hunger + '/5' : '', c.note || ''].filter(Boolean).map(esc).join(' · ') + '</div></div>' +
        '<button type="button" class="icon-btn" data-act="delete-checkin" data-id="' + esc(c.id) + '" aria-label="Excluir check-in">' + icon("trash") + '</button></div>';
    }).join("") + '</div>';
    const wlogs = (state.workoutLogs || []).filter(function (x) { return x.patientId === p.id; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 20);
    if (wlogs.length) html += '<div class="card" style="margin-top:14px"><strong>Cargas registradas pelo aluno</strong>' + wlogs.map(function (x) {
      const sets = (Array.isArray(x.sets) ? x.sets : []).map(function (st) { return (st.done ? '✓ ' : '') + (st.kg == null ? '—' : st.kg) + 'kg×' + (st.reps == null ? '—' : st.reps); }).join(' · ');
      return '<div class="list-item"><div class="avatar">' + esc(dateShort(x.date)) + '</div><div class="item-main"><div class="item-title">' + esc(x.exerciseName || 'Exercício') + (x.completed ? ' · fechado' : '') + '</div><div class="item-sub">' + esc(sets) + '</div></div></div>';
    }).join('') + '</div>';
    const feedbacks = (state.dayEvents || []).filter(function (x) { return x.patientId === p.id && x.kind === "workout_feedback"; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).slice(0, 10);
    if (feedbacks.length) html += '<div class="card" style="margin-top:14px"><strong>Feedback do treino</strong>' + feedbacks.map(function (x) {
      return '<div class="list-item"><div class="avatar">' + esc(dateShort(x.date)) + '</div><div class="item-main"><div class="item-title">' +
        esc(x.effort || "sem esforço informado") + (x.pain ? ' · <span class="portal-pain-flag">relatou dor</span>' : '') + '</div>' +
        (x.note ? '<div class="item-sub">' + esc(x.note) + '</div>' : '') + '</div></div>';
    }).join('') + '</div>';
    html += '<div class="card card-tint" style="margin-top:14px"><strong>Kudos pra ' + esc(p.name.split(" ")[0]) + '</strong>' +
      '<div class="small muted" style="margin:4px 0 10px">Frase curta e específica. Aparece no topo da página do aluno — é o retorno que faz ele registrar amanhã.</div>' +
      '<div class="row" style="flex-wrap:wrap;margin-bottom:10px">' +
      '<button type="button" class="btn btn-sm btn-secondary" data-act="kudos-quick" data-msg="Vi seu treino. Mandou bem.">Vi seu treino</button>' +
      '<button type="button" class="btn btn-sm btn-secondary" data-act="kudos-quick" data-msg="Boa semana. Consistência é isso.">Boa semana</button>' +
      '<button type="button" class="btn btn-sm btn-secondary" data-act="kudos-quick" data-msg="Descanso registrado também é progresso.">Descanso conta</button></div>' +
      '<div class="row"><input id="kudos-msg" maxlength="200" placeholder="Ex.: subiu 5 kg no agachamento, é isso" style="flex:1;min-width:200px;min-height:48px">' +
      '<button type="button" class="btn" data-act="send-kudos" data-id="' + esc(p.id) + '">Enviar kudos</button></div></div>';
    return html + '</div>';
  }
  function openCheckinForm(patientId) {
    const p = getPatient(patientId) || state.patients[0];
    if (!p) { toast("Cadastre um paciente primeiro.", true); return; }
    const existing = (state.checkins || []).find(function (c) { return c.patientId === p.id && c.date === todayISO(); });
    const c = existing || { adherence: 4, water: "", sleep: "", hunger: 3, trained: false, note: "" };
    const body = '<form id="form-checkin" data-form="checkin" data-id="' + esc(p.id) + '">' +
      '<div class="grid-2">' +
      fieldHTML("adherence", "Adesão ao plano (1–5)", c.adherence, { type: "number", min: 1, max: 5, step: 1 }) +
      fieldHTML("hunger", "Fome (1–5)", c.hunger, { type: "number", min: 1, max: 5, step: 1 }) +
      fieldHTML("water", "Água (litros)", c.water, { type: "number", min: 0, max: 10, step: "0.1" }) +
      fieldHTML("sleep", "Sono (horas)", c.sleep, { type: "number", min: 0, max: 24, step: "0.5" }) +
      '</div>' +
      '<label class="shopping-item"><input type="checkbox" name="trained"' + (c.trained ? " checked" : "") + '><span class="shopping-name">Treinou hoje</span></label>' +
      fieldHTML("note", "Observação curta", c.note, { type: "textarea", placeholder: "Ex.: trocou o jantar, viajou, sentiu fome à noite..." }) +
      '</form>';
    openModal("Check-in de hoje · " + p.name, body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-checkin" class="btn">Salvar check-in</button>');
  }

  // ---------- Hábitos preenchidos pelo paciente (Supabase) ----------
  // Mesmo processo de conta do profissional (e-mail + senha no Supabase),
  // mas cada paciente tem a própria conta. O link-convite liga aquela conta
  // a um único paciente; ele nunca acessa o estado/pacientes do profissional.
  function habitInviteFromHash() {
    const hash = String(location.hash || "");
    if (!hash.startsWith("#habitos")) return null;
    const q = hash.indexOf("?");
    const params = new URLSearchParams(q >= 0 ? hash.slice(q + 1) : "");
    const token = params.get("t") || params.get("token") || "";
    if (!token) return null;
    return {
      token: token,
      code: params.get("c") || "",
      patientName: params.get("paciente") || "Paciente",
      professionalName: params.get("profissional") || cfg().professionalName || "seu nutricionista",
      professionalPhone: String(params.get("zap") || "").replace(/\D/g, ""),
      workouts: decodeSnapshotParam(params.get("treino") || "")
    };
  }
  function encodeSnapshotParam(snapshot) {
    try { const bytes = new TextEncoder().encode(JSON.stringify(snapshot || [])); let bin = "";
      bytes.forEach(function (b) { bin += String.fromCharCode(b); });
      return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); } catch (e) { return ""; }
  }
  function decodeSnapshotParam(value) {
    try { if (!value) return []; const bin = atob(String(value).replace(/-/g, "+").replace(/_/g, "/"));
      const bytes = Uint8Array.from(bin, function (c) { return c.charCodeAt(0); });
      const parsed = JSON.parse(new TextDecoder().decode(bytes)); return Array.isArray(parsed) ? parsed : []; } catch (e) { return []; }
  }
  function supabaseBase() { return String(CFG.supabaseUrl || "").replace(/\/$/, ""); }
  async function supabaseRest(path, opts) {
    opts = opts || {};
    const cloud = window.NutriCloud;
    if (!cloud || !cloud.hasConfig()) throw new Error("Supabase não configurado neste app.");
    const session = await cloud.ensureSession();
    if (!session || !session.access_token || !session.user) throw new Error("Entre na sua conta Supabase primeiro (Configurações → Conta e sincronização).");
    const headers = Object.assign({
      "apikey": CFG.supabaseAnonKey || "",
      "Authorization": "Bearer " + session.access_token,
      "Content-Type": "application/json"
    }, opts.headers || {});
    const res = await fetch(supabaseBase() + path, Object.assign({}, opts, { headers: headers }));
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
    if (!res.ok) {
      const raw = (body && (body.message || body.error_description || body.msg || body.error)) || ("Erro " + res.status);
      if (/workout_snapshot/i.test(String(raw))) { const err = new Error(raw); err.code = "missing-workout-snapshot"; throw err; }
      if (/patient_workout_logs/i.test(String(raw))) { const err = new Error(raw); err.code = "missing-workout-logs"; throw err; }
      throw new Error(raw);
    }
    return { body: body, session: session };
  }
  function randomToken(size) {
    const bytes = new Uint8Array(size || 24);
    crypto.getRandomValues(bytes);
    let bin = "";
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  async function sha256Hex(text) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }
  function workoutSnapshotForPatient(patientId) {
    return (state.workouts || []).filter(function (w) { return w && w.patientId === patientId; }).slice(0, 8).map(function (w) {
      return { id: String(w.id || ""), name: String(w.name || "Treino").slice(0, 80), goal: String(w.goal || "").slice(0, 80), notes: String(w.notes || "").slice(0, 500),
        sessions: (Array.isArray(w.sessions) ? w.sessions : []).slice(0, 12).map(function (sess) {
          return { id: String(sess.id || ""), name: String(sess.name || "Sessão").slice(0, 80),
            exercises: (Array.isArray(sess.exercises) ? sess.exercises : []).slice(0, 40).map(function (e) {
              return { id: String(e.id || ""), name: String(e.name || "Exercício").slice(0, 100), sets: Math.min(12, Math.max(1, parseInt(e.sets, 10) || 3)),
                reps: String(e.reps || "").slice(0, 30), load: String(e.load || "").slice(0, 30), rest: String(e.rest || e.descanso || "").slice(0, 30), notes: String(e.notes || "").slice(0, 300) };
            }) };
        }) };
    });
  }
  async function createHabitInvite(patient) {
    const token = randomToken(24); // 32 caracteres: mínimo aceito pelas funções
    const tokenHash = await sha256Hex(token);
    const expires = new Date(Date.now() + 90 * 86400000).toISOString();
    const snapshot = workoutSnapshotForPatient(patient.id);
    const payload = { patient_id: patient.id, patient_name: patient.name, token_hash: tokenHash, expires_at: expires, active: true, workout_snapshot: snapshot };
    let created;
    try {
      created = await supabaseRest("/rest/v1/habit_invites", { method: "POST", headers: { "Prefer": "return=minimal" }, body: JSON.stringify(payload) });
    } catch (e) {
      if (!e || e.code !== "missing-workout-snapshot") throw e;
      delete payload.workout_snapshot;
      created = await supabaseRest("/rest/v1/habit_invites", { method: "POST", headers: { "Prefer": "return=minimal" }, body: JSON.stringify(payload) });
    }
    // Snapshot fica no servidor, atrás de código curto — nunca na URL.
    // nutri_aluno_portal(codigo) devolve o evento com o treino; o link
    // carrega só token (hábitos) + código (treino/nomes).
    const code = randomToken(12);
    const ownerId = created && created.session && created.session.user && created.session.user.id;
    const aluno = await supabaseRest("/rest/v1/nutri_alunos", { method: "POST", headers: { "Prefer": "return=representation" },
      body: JSON.stringify({ nutri_id: ownerId, nome: String(patient.name || "Paciente").slice(0, 80), codigo: code, ativo: true }) });
    const alunoId = aluno.body && aluno.body[0] && aluno.body[0].id;
    if (!alunoId) throw new Error("Não consegui guardar o treino no servidor. Tente gerar o link de novo.");
    const zap = String(cfg().professionalPhone || "").replace(/\D/g, "");
    await supabaseRest("/rest/v1/nutri_aluno_eventos", { method: "POST", headers: { "Prefer": "return=minimal" },
      body: JSON.stringify({ aluno_id: alunoId, nutri_id: ownerId, tipo: "workout_snapshot", titulo: "Treino do portal", pontos: 0,
        dedupe_key: "portal-" + code,
        meta: { patientId: patient.id, workouts: snapshot,
          patientName: String(patient.name || "Paciente").split(" ")[0],
          professionalName: cfg().professionalName || "Nutricionista",
          professionalPhone: zap ? (zap.length <= 11 ? "55" + zap : zap) : "" } }) });
    return location.origin + location.pathname + "#habitos?t=" + token + "&c=" + code;
  }
  async function loadSnapshotByCode(invite) {
    if (!invite.code) return;
    const res = await fetch(supabaseBase() + "/rest/v1/rpc/nutri_aluno_portal", { method: "POST",
      headers: { "apikey": CFG.supabaseAnonKey || "", "Authorization": "Bearer " + (CFG.supabaseAnonKey || ""), "Content-Type": "application/json" },
      body: JSON.stringify({ p_codigo: invite.code }) });
    if (!res.ok) return;
    const body = await res.json().catch(function () { return null; });
    const ev = body && Array.isArray(body.eventos) && body.eventos.find(function (e) { return e && e.tipo === "workout_snapshot" && e.meta; });
    if (!ev) return;
    if (Array.isArray(ev.meta.workouts)) invite.workouts = ev.meta.workouts;
    if (ev.meta.patientName) invite.patientName = ev.meta.patientName;
    if (ev.meta.professionalName) invite.professionalName = ev.meta.professionalName;
    if (ev.meta.professionalPhone) invite.professionalPhone = String(ev.meta.professionalPhone).replace(/\D/g, "");
  }
  function openHabitShare(patientId) {
    const p = getPatient(patientId) || state.patients[0];
    if (!p) { toast("Cadastre um paciente primeiro.", true); return; }
    const logged = !!(window.NutriCloud && window.NutriCloud.isLoggedIn());
    const body = '<div class="stack" style="gap:12px">' +
      '<p class="small muted" style="margin:0">O paciente abre o link, cria a própria conta pelo mesmo processo do Supabase (e-mail e senha), preenche os hábitos, vê o treino prescrito, registra kg/reps por série com check e envia. Hábitos e cargas caem aqui no acompanhamento. Ele não vê seus outros pacientes nem seus dados.</p>' +
      (logged ? '' : '<div class="info-box">' + icon("info") + '<div>Antes, entre na sua conta em <strong>Configurações → Conta e sincronização</strong>. Se ainda não tem conta, toque em “Criar conta” lá.</div></div>') +
      '<div id="habit-link-box"></div>' +
      '<div class="small muted">Link válido por 90 dias. Gerar outro link não apaga o anterior; use “Revogar links” se precisar cortar o acesso.</div></div>';
    openModal("Portal do aluno · " + p.name, body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Fechar</button>' +
      '<button type="button" class="btn btn-ghost" data-act="revoke-habit-links" data-id="' + esc(p.id) + '">Revogar links</button>' +
      '<button type="button" class="btn" data-act="create-habit-link" data-id="' + esc(p.id) + '"' + (logged ? '' : ' disabled') + '>Gerar link</button>');
  }
  async function importHabitSubmissions(patientId, silent) {
    if (ui.habitSyncing) return 0;
    if (!window.NutriCloud || !window.NutriCloud.isLoggedIn()) {
      if (!silent) toast("Entre na sua conta Supabase para importar as respostas.", true);
      return 0;
    }
    ui.habitSyncing = true;
    try {
      const q = "/rest/v1/habit_submissions?select=patient_id,checkin_date,adherence,hunger,water,sleep,trained,note,created_at" +
        (patientId ? "&patient_id=eq." + encodeURIComponent(patientId) : "") +
        "&order=checkin_date.desc&limit=500";
      const result = await supabaseRest(q, { method: "GET" });
      const rows = Array.isArray(result.body) ? result.body : [];
      let changed = 0;
      state.checkins = state.checkins || [];
      rows.forEach(function (r) {
        if (!getPatient(r.patient_id) || !r.checkin_date) return;
        const clampN = function (v, lo, hi) { const x = Number(v); return v == null || !isFinite(x) ? "" : Math.min(hi, Math.max(lo, x)); };
        const data = {
          patientId: r.patient_id, date: r.checkin_date,
          adherence: clampN(r.adherence, 1, 5),
          hunger: clampN(r.hunger, 1, 5),
          water: clampN(r.water, 0, 10),
          sleep: clampN(r.sleep, 0, 24),
          trained: !!r.trained, note: String(r.note || "").slice(0, 500), source: "paciente"
        };
        const existing = state.checkins.find(function (x) { return x.patientId === data.patientId && x.date === data.date; });
        if (existing) {
          if (existing.source && existing.source !== "paciente") return;
          const before = JSON.stringify(existing);
          Object.keys(data).forEach(function (k) {
            if (data[k] !== "" && data[k] != null) existing[k] = data[k];
          });
          if (JSON.stringify(existing) !== before) changed++;
        } else {
          state.checkins.push(Object.assign({ id: uid("chk") }, data));
          changed++;
        }
      });
      try {
        const wq = "/rest/v1/patient_workout_logs?select=patient_id,workout_id,session_id,exercise_id,exercise_name,log_date,sets,completed,created_at,updated_at" +
          (patientId ? "&patient_id=eq." + encodeURIComponent(patientId) : "") + "&order=log_date.desc&limit=1000";
        const wr = await supabaseRest(wq, { method: "GET" });
        const wrows = Array.isArray(wr.body) ? wr.body : [];
        state.workoutLogs = state.workoutLogs || [];
        wrows.forEach(function (r) {
          if (!getPatient(r.patient_id) || !r.log_date || !r.exercise_id) return;
          const data = { patientId: r.patient_id, workoutId: r.workout_id || "", sessionId: r.session_id || "", exerciseId: r.exercise_id,
            exerciseName: String(r.exercise_name || "Exercício").slice(0, 100), date: r.log_date,
            sets: Array.isArray(r.sets) ? r.sets.slice(0, 12) : [], completed: !!r.completed, source: "paciente" };
          const ex = state.workoutLogs.find(function (x) { return x.patientId === data.patientId && x.date === data.date && x.exerciseId === data.exerciseId; });
          if (ex) { const b = JSON.stringify(ex); Object.assign(ex, data); if (JSON.stringify(ex) !== b) changed++; }
          else { state.workoutLogs.push(Object.assign({ id: uid("wlog") }, data)); changed++; }
        });
      } catch (e2) { /* SQL v53 ainda não rodado: hábitos seguem importando */ }
      try {
        const eq = "/rest/v1/patient_day_events?select=patient_id,event_date,kind,effort,pain,note" +
          (patientId ? "&patient_id=eq." + encodeURIComponent(patientId) : "") + "&order=event_date.desc&limit=500";
        const er = await supabaseRest(eq, { method: "GET" });
        const erows = Array.isArray(er.body) ? er.body : [];
        state.dayEvents = state.dayEvents || [];
        erows.forEach(function (r) {
          if (!getPatient(r.patient_id) || !r.event_date) return;
          const data = { patientId: r.patient_id, date: r.event_date, kind: r.kind || "", effort: r.effort || "",
            pain: !!r.pain, note: String(r.note || "").slice(0, 200), source: "paciente" };
          const ex = state.dayEvents.find(function (x) { return x.patientId === data.patientId && x.date === data.date && x.kind === data.kind; });
          if (ex) { const b = JSON.stringify(ex); Object.assign(ex, data); if (JSON.stringify(ex) !== b) changed++; }
          else { state.dayEvents.push(Object.assign({ id: uid("evt") }, data)); changed++; }
        });
      } catch (e3) { /* SQL v54 ainda não rodado */ }
      ui.habitLastSync = Date.now();
      if (changed) { saveState(); render(); }
      if (!silent) toast(changed ? changed + " resposta(s) do paciente importada(s)." : "Nenhuma resposta nova do paciente.");
      return changed;
    } catch (e) {
      if (!silent) toast(e.message || "Não foi possível importar as respostas.", true);
      return 0;
    } finally {
      ui.habitSyncing = false;
    }
  }
  function habitScaleHTML(name, label, hint, labels, selected) {
    let opts = "";
    for (let v = 1; v <= 5; v++) {
      opts += '<label class="habit-scale-opt"><input type="radio" name="' + name + '" value="' + v + '"' +
        (v === selected ? " checked" : "") + '><span class="habit-scale-num num">' + v + '</span>' +
        '<span class="habit-scale-lab">' + esc(labels[v - 1]) + '</span></label>';
    }
    return '<div class="field habit-field" data-field="' + name + '">' +
      '<div class="habit-q"><span class="habit-q-label">' + esc(label) + '</span>' +
      '<span class="habit-q-hint">' + esc(hint) + '</span></div>' +
      '<div class="habit-scale" role="radiogroup" aria-label="' + esc(label) + '">' + opts + '</div>' +
      '<div class="field-error">Escolha de 1 a 5.</div></div>';
  }
  // ---------- Portal do aluno v54: Hoje → check-in → progresso ----------
  // Ordem da tarefa primeiro, jogo justo, fechamento único, kudos do
  // profissional. Sem prescrição: acompanhamento/estudo. Dor orienta
  // procurar profissional habilitado, nunca ajuste automático.
  function bahiaParts() {
    try {
      const p = {};
      new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bahia", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
        .formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
      return { iso: p.year + "-" + p.month + "-" + p.day, hour: Number(p.hour) % 24, minute: Number(p.minute) };
    } catch (e) { const d = new Date(); return { iso: D.isoDate(d), hour: d.getHours(), minute: d.getMinutes() }; }
  }
  function isoAddDays(iso, days) {
    const d = parseISO(iso); d.setDate(d.getDate() + days);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function portalDraftKey(invite) { return "nutrios-portal-draft-" + String(invite.patientName || "aluno") + "-" + todayISO(); }
  function portalHabitDraftKey(invite) { return "nutrios-portal-habits-" + String(invite.patientName || "aluno"); }
  async function loadPatientPortal(invite) {
    if (ui.portalLoading || ui.portalData) return;
    ui.portalLoading = true;
    try {
      try { await loadSnapshotByCode(invite); } catch (e) {}
      const r = await supabaseRest("/rest/v1/rpc/get_patient_portal", { method: "POST", body: JSON.stringify({ p_token: invite.token }) });
      ui.portalData = (r.body && typeof r.body === "object") ? r.body : { workouts: invite.workouts || [], habits: [], logs: [], kudos: [], events: [] };
      if (!Array.isArray(ui.portalData.workouts) || !ui.portalData.workouts.length) ui.portalData.workouts = invite.workouts || [];
    } catch (e) {
      ui.portalData = { workouts: invite.workouts || [], habits: [], logs: [], kudos: [], events: [] };
    } finally {
      ui.portalLoading = false;
      // Não apaga o que o aluno já digitou enquanto carregava.
      portalSaveHabitDraft(invite);
      renderPatientHabits(invite);
    }
  }
  function portalArrays() {
    const d = ui.portalData || {};
    return { workouts: Array.isArray(d.workouts) ? d.workouts : [], habits: Array.isArray(d.habits) ? d.habits : [],
      logs: Array.isArray(d.logs) ? d.logs : [], kudos: Array.isArray(d.kudos) ? d.kudos : [],
      events: Array.isArray(d.events) ? d.events : [], error: d.error || "" };
  }
  function portalPresence() {
    const a = portalArrays(), days = {};
    a.habits.forEach(function (h) { if (h && h.checkin_date) days[h.checkin_date] = true; });
    a.logs.forEach(function (l) { if (l && l.log_date && (l.sets || []).some(function (s) { return s && s.done; })) days[l.log_date] = true; });
    a.events.forEach(function (e) { if (e && e.event_date) days[e.event_date] = true; });
    return days;
  }
  // Sequência de presença com 2 escudos: dia falhado consome escudo em vez
  // de zerar. Descanso registrado conta como presença.
  function portalStreakInfo() {
    const days = portalPresence(), today = todayISO();
    let cursor = days[today] ? today : isoAddDays(today, -1);
    let streak = 0, shieldsUsed = 0, guard = 0;
    while (guard++ < 400) {
      if (days[cursor]) { streak++; cursor = isoAddDays(cursor, -1); }
      else if (streak > 0 && shieldsUsed < 2 && days[isoAddDays(cursor, -1)]) { shieldsUsed++; cursor = isoAddDays(cursor, -1); }
      else break;
    }
    const all = Object.keys(days).sort();
    let best = 0, run = 0, prev = null;
    all.forEach(function (iso) { run = (prev && isoAddDays(prev, 1) === iso) ? run + 1 : 1; best = Math.max(best, run); prev = iso; });
    return { streak: streak, shieldsLeft: 2 - shieldsUsed, best: Math.max(best, streak), activeDays: all.length };
  }
  function portalXP() {
    const a = portalArrays();
    const checkinDays = {}; a.habits.forEach(function (h) { if (h.checkin_date) checkinDays[h.checkin_date] = true; });
    let doneSets = 0, doneEx = 0;
    a.logs.forEach(function (l) { (l.sets || []).forEach(function (s) { if (s && s.done) doneSets++; }); if (l.completed) doneEx++; });
    const restDays = {}; a.events.forEach(function (e) { if (e.kind === "rest") restDays[e.event_date] = true; });
    return { xp: Object.keys(checkinDays).length * 20 + doneSets * 5 + doneEx * 15 + Object.keys(restDays).length * 10,
      checkins: Object.keys(checkinDays).length, doneSets: doneSets, doneEx: doneEx, restDays: Object.keys(restDays).length };
  }
  function portalDayState() {
    const a = portalArrays(), today = todayISO();
    const checkin = a.habits.some(function (h) { return h.checkin_date === today; });
    const workout = a.logs.some(function (l) { return l.log_date === today && (l.sets || []).some(function (s) { return s && s.done; }); });
    const rest = a.events.some(function (e) { return e.event_date === today && e.kind === "rest"; });
    return { checkin: checkin, workout: workout, rest: rest, closed: checkin && (workout || rest),
      pct: (checkin ? 50 : 0) + ((workout || rest) ? 50 : 0) };
  }
  function portalKudosHTML(invite) {
    const k = portalArrays().kudos[0];
    if (!k || !k.message) return "";
    return '<section class="portal-kudos" aria-label="Recado do seu profissional"><span class="eyebrow">Do ' + esc(invite.professionalName) + ' pra você</span>' +
      '<p>“' + esc(k.message) + '”</p><small>' + esc(dateBR(String(k.created_at || "").slice(0, 10))) + '</small></section>';
  }
  function portalRepairHTML() {
    const days = portalPresence(), today = todayISO(), yesterday = isoAddDays(today, -1);
    if (days[today] || days[yesterday] || bahiaParts().hour >= 12) return "";
    if (!Object.keys(days).length) return "";
    return '<section class="portal-repair"><strong>Bom retorno.</strong><span>Ontem ficou sem registro — dá pra reparar até o meio-dia, sem punição. Ou só faz o mínimo bem feito hoje.</span>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-act="portal-repair">Registrar ontem</button></section>';
  }
  function portalProgressHTML(invite) {
    const x = portalXP(), s = portalStreakInfo(), day = portalDayState(), a = portalArrays();
    const level = Math.floor(x.xp / 200) + 1, levelPct = Math.round(((x.xp % 200) / 200) * 100);
    const days = portalPresence(), today = todayISO();
    let heat = "", weekDone = 0;
    for (let i = 27; i >= 0; i--) { const iso = isoAddDays(today, -i); const on = !!days[iso];
      if (i < 7 && on) weekDone++;
      heat += '<span class="portal-heat' + (on ? ' on' : '') + (iso === today ? ' today' : '') + '" title="' + esc(dateBR(iso)) + '"></span>'; }
    const reminder = (function () { try { return localStorage.getItem("nutrios-portal-reminder") || "19:00"; } catch (e) { return "19:00"; } })();
    const anchor = (function () { try { return localStorage.getItem("nutrios-portal-anchor") || ""; } catch (e) { return ""; } })();
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent || "");
    const install = isIOS
      ? "No iPhone: toque em Compartilhar no Safari e depois em “Adicionar à Tela de Início”."
      : "No Android: toque no menu do navegador e depois em “Adicionar à tela inicial” / “Instalar app”.";
    return '<section class="portal-game" aria-label="Seu progresso">' +
      '<div class="portal-level"><div><span class="eyebrow">Meta de hoje</span><strong>' + (day.closed ? "Dia fechado ✓" : day.pct + "% do dia") + '</strong>' +
      '<small>' + (day.checkin ? "Check-in feito" : "Falta o check-in") + ' · ' + (day.workout ? "Treino registrado" : day.rest ? "Descanso registrado" : "Falta treino ou descanso") + '</small></div>' +
      '<div class="portal-ring" style="--pct:' + day.pct + '"><span>' + day.pct + '%</span></div></div>' +
      '<div class="portal-levelbar"><span style="width:' + levelPct + '%"></span></div>' +
      '<small class="portal-dim">Nível ' + level + ' · ' + x.xp + ' XP · faltam ' + (200 - (x.xp % 200)) + ' XP pro próximo nível</small>' +
      '<div class="portal-stats"><div><strong>' + s.streak + '</strong><small>dias de presença</small></div>' +
      '<div><strong>' + weekDone + '/7</strong><small>adesão da semana</small></div>' +
      '<div><strong>' + s.shieldsLeft + '</strong><small>escudo(s) sobrando</small></div></div>' +
      '<small class="portal-dim">Maior sequência: ' + s.best + ' dia(s) · ' + s.activeDays + ' dia(s) ativo(s) no total. Descanso conta, falta não zera.</small>' +
      '<div class="portal-week"><span>Últimos 28 dias</span><div class="portal-heatmap">' + heat + '</div></div>' +
      '<div class="portal-reminder"><strong>Lembrete que funciona</strong>' +
      '<small>' + install + ' Depois disso, o calendário lembra mesmo com o app fechado — sem promessa de push.</small>' +
      '<label>Horário <input type="time" id="portal-reminder-time" value="' + esc(reminder) + '"></label>' +
      '<label>Depois de qual momento? <input type="text" id="portal-anchor" maxlength="60" placeholder="Ex.: depois do jantar" value="' + esc(anchor) + '"></label>' +
      '<div class="row"><button type="button" class="btn btn-secondary btn-sm" data-act="portal-ics">Adicionar ao calendário</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-act="portal-reminder">Notificar com o app aberto</button></div></div></section>';
  }
  function previousLogFor(exerciseId) {
    return portalArrays().logs.filter(function (l) { return l.exercise_id === exerciseId && String(l.log_date) < todayISO(); })
      .sort(function (a, b) { return String(b.log_date).localeCompare(String(a.log_date)); })[0] || null;
  }
  function portalBestFor(exerciseId) {
    let kg = 0, reps = 0;
    portalArrays().logs.forEach(function (l) { if (l.exercise_id !== exerciseId) return;
      (l.sets || []).forEach(function (s) { if (s && s.done) { kg = Math.max(kg, Number(s.kg) || 0); reps = Math.max(reps, Number(s.reps) || 0); } }); });
    return { kg: kg, reps: reps };
  }
  function numFromText(v) { const m = String(v || "").replace(",", ".").match(/\d+(\.\d+)?/); return m ? m[0] : ""; }
  function portalFeedbackHTML() {
    const draft = ui.portalFeedback || {};
    const opt = function (name, val, label) {
      return '<label class="portal-choice"><input type="radio" name="' + name + '" value="' + val + '"' + (draft[name] === val ? " checked" : "") + '><span>' + label + '</span></label>';
    };
    return '<fieldset class="portal-feedback"><legend>Como foi o treino?</legend>' +
      '<div class="portal-choices">' + opt("effort", "facil", "Fácil") + opt("effort", "moderado", "Moderado") + opt("effort", "pesado", "Pesado") + '</div>' +
      '<div class="portal-choices"><span class="portal-choice-label">Sentiu dor?</span>' + opt("pain", "nao", "Não") + opt("pain", "sim", "Sim") + '</div>' +
      '<div id="portal-pain-note" class="portal-pain" hidden>Se a dor continuar ou piorar, procure um profissional habilitado (médico/fisioterapeuta) e avise ' + 'seu profissional. Aqui a gente registra, não diagnostica nem ajusta treino automaticamente.</div>' +
      '<input type="text" id="portal-feedback-note" maxlength="200" placeholder="Comentário do treino (opcional)" value="' + esc(draft.note || "") + '"></fieldset>';
  }
  function portalExerciseImageHTML(e) {
    let sources = null;
    try { sources = (workoutModule && workoutModule.executionIllustrationSources) ? workoutModule.executionIllustrationSources(e) : null; } catch (err) { sources = null; }
    if (!sources) return '<span class="portal-ex-thumb empty" aria-hidden="true">' + icon("dumbbell") + '</span>';
    if (sources.images && sources.images.length) {
      const im = sources.images[0];
      return '<span class="portal-ex-thumb' + (sources.dark ? ' dark' : '') + '"><img src="' + esc(im.src) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add(\'img-failed\')">' +
        (sources.fallbackSvg ? '<span class="portal-ex-fallback">' + sources.fallbackSvg + '</span>' : '') + '</span>';
    }
    return sources.svg ? '<span class="portal-ex-thumb svg">' + sources.svg + '</span>' : '<span class="portal-ex-thumb empty" aria-hidden="true">' + icon("dumbbell") + '</span>';
  }
  function portalRestSeconds(rest) {
    const t = String(rest || "").toLowerCase();
    const min = t.match(/(\d+)\s*min/); if (min) return parseInt(min[1], 10) * 60 + (parseInt((t.match(/min\s*(\d+)/) || [])[1], 10) || 0);
    const nums = t.match(/\d+/g); if (!nums) return 0;
    return parseInt(nums[nums.length - 1], 10) || 0;
  }
  let portalRestTimer = null;
  function portalStartRest(el) {
    const card = el.closest("[data-portal-exercise]"); if (!card) return;
    const label = card.querySelector("[data-portal-rest-label]"); if (!label) return;
    const total = portalRestSeconds(card.dataset.rest); if (!total) return;
    if (portalRestTimer) clearInterval(portalRestTimer);
    document.querySelectorAll("[data-portal-rest-label]").forEach(function (x) { x.textContent = x.dataset.portalRestLabel; x.classList.remove("running"); });
    let left = total;
    const tick = function () {
      const m = Math.floor(left / 60), sec = left % 60;
      label.textContent = "Descanso: " + m + ":" + String(sec).padStart(2, "0");
      label.classList.add("running");
      if (left <= 0) { clearInterval(portalRestTimer); portalRestTimer = null; label.textContent = "Descanso feito — próxima série"; label.classList.remove("running"); if (navigator.vibrate) navigator.vibrate([80, 40, 80]); return; }
      left--;
    };
    tick(); portalRestTimer = setInterval(tick, 1000);
  }
  function portalWorkoutHTML(invite) {
    const a = portalArrays(), day = portalDayState();
    if (ui.portalLoading || !ui.portalData) return '<section class="portal-workout"><span class="eyebrow">Hoje</span><h3>Seu treino</h3><p class="small muted">Carregando exercícios...</p></section>';
    if (a.error) return '<section class="portal-workout"><span class="eyebrow">Hoje</span><h3>Seu treino</h3><p class="small muted">' + esc(a.error) + ' Peça um link novo ao seu profissional se o treino não aparecer.</p></section>';
    const restBtn = day.rest
      ? '<div class="habit-result-ok"><strong>Descanso de hoje registrado.</strong> Presença mantida.</div>'
      : '<button type="button" class="btn btn-secondary btn-block" data-act="portal-rest">Hoje é descanso</button>';
    if (!a.workouts.length) return '<section class="portal-workout"><span class="eyebrow">Hoje</span><h3>Seu dia</h3><p class="small muted">Nenhum treino neste link ainda. Quando ' + esc(invite.professionalName) + ' gerar um link novo com seu treino, ele aparece aqui. O check-in abaixo já vale.</p>' + restBtn + '</section>';
    const w = a.workouts[0], sessions = Array.isArray(w.sessions) ? w.sessions : [];
    if (!ui.portalSessionId || !sessions.some(function (x) { return x.id === ui.portalSessionId; })) ui.portalSessionId = sessions.length ? sessions[0].id : null;
    const sess = sessions.find(function (x) { return x.id === ui.portalSessionId; }) || sessions[0] || { exercises: [] };
    let draft = {};
    try { draft = JSON.parse(localStorage.getItem(portalDraftKey(invite)) || "{}") || {}; } catch (e) { draft = {}; }
    const chips = sessions.map(function (x) {
      return '<button type="button" class="portal-chip' + (x.id === sess.id ? ' on' : '') + '" data-act="portal-session" data-id="' + esc(x.id) + '">' + esc(x.name) + '</button>';
    }).join("");
    const cards = (sess.exercises || []).map(function (e) {
      const prev = previousLogFor(e.id), prevSets = prev && Array.isArray(prev.sets) ? prev.sets : [];
      const prevTxt = prev ? prevSets.filter(function (st) { return st && st.done; }).map(function (st) { return (st.kg || "—") + "kg×" + (st.reps || "—"); }).join(" · ") : "";
      const total = Math.min(12, Math.max(1, parseInt(e.sets, 10) || 3));
      let rows = "";
      for (let i = 0; i < total; i++) {
        const p = prevSets[i] || {}, d = (draft[e.id] && draft[e.id][i]) || {};
        const kg = d.kg != null ? d.kg : (p.kg != null ? p.kg : numFromText(e.load));
        const reps = d.reps != null ? d.reps : (p.reps != null ? p.reps : numFromText(e.reps));
        rows += '<div class="portal-set" data-exercise="' + esc(e.id) + '" data-index="' + i + '">' +
          '<span class="portal-set-n" aria-label="Série ' + (i + 1) + '">' + (i + 1) + '</span>' +
          '<input inputmode="decimal" type="number" min="0" max="1000" step="0.5" value="' + esc(kg) + '" data-portal-kg aria-label="KG série ' + (i + 1) + '">' +
          '<input inputmode="numeric" type="number" min="0" max="200" step="1" value="' + esc(reps) + '" data-portal-reps aria-label="Repetições série ' + (i + 1) + '">' +
          '<button type="button" class="portal-check' + (d.done ? ' on' : '') + '" data-act="portal-check" aria-pressed="' + !!d.done + '" aria-label="Marcar série ' + (i + 1) + ' feita">' + icon("check") + '</button></div>';
      }
      const restLabel = 'Timer de descanso: ' + (e.rest || '—');
      return '<article class="portal-ex" data-portal-exercise="' + esc(e.id) + '" data-workout="' + esc(w.id) + '" data-session="' + esc(sess.id) + '" data-name="' + esc(e.name) + '" data-rest="' + esc(e.rest || '') + '">' +
        '<header>' + portalExerciseImageHTML(e) + '<div class="portal-ex-title"><strong>' + esc(e.name) + '</strong>' +
        '<small class="portal-rest-line">' + icon("clock") + '<span data-portal-rest-label="' + esc(restLabel) + '">' + esc(restLabel) + '</span>' +
        (e.load ? '<span class="portal-combinado"> · combinado ' + esc(e.load) + '</span>' : '') + '</small>' +
        (prevTxt ? '<small class="portal-prev-line">Anterior: ' + esc(prevTxt) + '</small>' : '') +
        '<span class="portal-pr" data-portal-pr hidden></span></div><span class="portal-ex-done">' + icon("check") + '</span></header>' +
        '<div class="portal-set-head" aria-hidden="true"><span>Série</span><span>KG</span><span>Reps</span><span></span></div>' + rows +
        (e.notes ? '<details class="portal-how"><summary>Como fazer</summary><small>' + esc(e.notes) + '</small></details>' : '') + '</article>';
    }).join("");
    return '<section class="portal-workout"><div class="portal-workout-head"><div><span class="eyebrow">Hoje · treino</span><h3>' + esc(w.name) + '</h3></div>' +
      '<strong id="portal-progress">0%</strong></div><div class="portal-chips">' + chips + '</div>' +
      '<div class="portal-bar"><span id="portal-bar-fill"></span></div>' + cards + '<small class="portal-dim">Imagens: RepDB (repdb.co) · Workout Guide/Bryl Lim · wger</small>' + portalFeedbackHTML() + restBtn +
      '<div id="portal-workout-result" class="small muted habit-result">Marque o check só das séries feitas. No fim, feche o dia no botão abaixo — um envio só.</div></section>';
  }
  function portalCollectDraft(invite) {
    let draft = {};
    try { draft = JSON.parse(localStorage.getItem(portalDraftKey(invite)) || "{}") || {}; } catch (e) { draft = {}; }
    document.querySelectorAll("[data-portal-exercise]").forEach(function (card) {
      const id = card.dataset.portalExercise; draft[id] = [];
      card.querySelectorAll(".portal-set").forEach(function (row) {
        draft[id].push({ kg: row.querySelector("[data-portal-kg]").value, reps: row.querySelector("[data-portal-reps]").value,
          done: row.querySelector(".portal-check").classList.contains("on") });
      });
    });
    try { localStorage.setItem(portalDraftKey(invite), JSON.stringify(draft)); } catch (e) {}
    return draft;
  }
  function portalSaveHabitDraft(invite) {
    const form = document.querySelector('[data-form="patient-habit-checkin"]');
    if (!form) return;
    const val = function (name) { const el = form.querySelector('[name="' + name + '"]:checked') || form.elements[name]; return el ? el.value : ""; };
    const draft = { date: val("date"), adherence: val("adherence"), hunger: val("hunger"), water: val("water"), sleep: val("sleep"), note: val("note") };
    const fb = document.querySelector('input[name="effort"]:checked'), pain = document.querySelector('input[name="pain"]:checked');
    const noteEl = document.getElementById("portal-feedback-note");
    ui.portalFeedback = { effort: fb ? fb.value : "", pain: pain ? pain.value : "", note: noteEl ? noteEl.value : "" };
    try { localStorage.setItem(portalHabitDraftKey(invite), JSON.stringify(draft)); } catch (e) {}
  }
  function portalHabitDraft(invite) {
    try { return JSON.parse(localStorage.getItem(portalHabitDraftKey(invite)) || "{}") || {}; } catch (e) { return {}; }
  }
  function portalRefreshProgress() {
    let total = 0, done = 0, doneEx = 0;
    document.querySelectorAll("[data-portal-exercise]").forEach(function (card) {
      const checks = card.querySelectorAll(".portal-check");
      const on = card.querySelectorAll(".portal-check.on").length;
      total += checks.length; done += on;
      const closed = checks.length > 0 && on === checks.length;
      if (closed) doneEx++;
      card.classList.toggle("done", closed);
      // PR ao vivo contra o histórico já carregado.
      const best = portalBestFor(card.dataset.portalExercise), badge = card.querySelector("[data-portal-pr]");
      let pr = "";
      card.querySelectorAll(".portal-set").forEach(function (row) {
        if (!row.querySelector(".portal-check").classList.contains("on")) return;
        const kg = Number(row.querySelector("[data-portal-kg]").value) || 0;
        const reps = Number(row.querySelector("[data-portal-reps]").value) || 0;
        if (best.kg > 0 && kg > best.kg) pr = "Novo PR de carga: " + n(kg, 1) + " kg";
        else if (!pr && best.reps > 0 && reps > best.reps && kg >= best.kg) pr = "Novo PR de reps: " + reps;
      });
      if (badge) { badge.hidden = !pr; badge.textContent = pr; }
    });
    const pct = total ? Math.round((done / total) * 100) : 0;
    const label = document.getElementById("portal-progress"); if (label) label.textContent = pct + "%";
    const fill = document.getElementById("portal-bar-fill"); if (fill) fill.style.width = pct + "%";
    const pain = document.querySelector('input[name="pain"]:checked');
    const painNote = document.getElementById("portal-pain-note");
    if (painNote) painNote.hidden = !(pain && pain.value === "sim");
    return { total: total, done: done, doneEx: doneEx, pct: pct };
  }
  function patientHabitHTML(invite) {
    const logged = !!(window.NutriCloud && window.NutriCloud.isLoggedIn());
    const first = String(invite.patientName || "Paciente").split(" ")[0];
    const initial = esc((first || "P").slice(0, 1).toUpperCase());
    const head = '<div class="habit-head"><div class="habit-avatar" aria-hidden="true">' + initial + '</div>' +
      '<div class="habit-head-txt"><div class="eyebrow">nutriOS · aluno v54</div>' +
      '<div class="habit-head-sub">Acompanhamento com ' + esc(invite.professionalName) + '</div></div>' +
      '<span class="habit-time">' + icon("calendar") + '1 min</span></div>';
    const privacy = '<div class="habit-privacy">' + icon("shield") +
      '<span>Suas respostas vão só para ' + esc(invite.professionalName) + '. Ninguém mais vê. Acompanhamento e estudo, sem prescrição pelo app.</span></div>';
    if (!logged) {
      return '<div class="section patient-habits"><div class="card stack habit-card">' + head +
        '<div><h2 style="margin:6px 0">Olá, ' + esc(first) + '</h2>' +
        '<p class="small muted" style="margin:0">Crie sua conta ou entre para ver seu dia: treino, check-in e progresso. E-mail e senha, uma vez só.</p></div>' +
        '<ul class="habit-perks"><li>' + icon("check") + 'Treino de hoje logo na abertura</li>' +
        '<li>' + icon("chart") + esc(invite.professionalName) + ' vê e responde seu registro</li>' +
        '<li>' + icon("heart") + 'Sem julgamento: descanso e dia difícil também contam</li></ul>' +
        '<form data-form="patient-habit-auth" class="stack" style="gap:10px">' +
        fieldHTML("email", "Seu e-mail", "", { type: "email", error: "Informe seu e-mail.", placeholder: "voce@exemplo.com", autocomplete: "email" }) +
        fieldHTML("password", "Senha", "", { type: "password", error: "Informe sua senha (mín. 6 caracteres).", placeholder: "Mínimo 6 caracteres", autocomplete: "current-password" }) +
        '<button type="submit" class="btn btn-block" data-patient-auth-mode="signup">Criar conta e começar</button>' +
        '<button type="submit" class="btn btn-secondary btn-block" data-patient-auth-mode="login">Já tenho conta</button>' +
        '<div class="small muted">Se pedirmos confirmação por e-mail, confirme e volte a este mesmo link para entrar.</div></form>' +
        privacy + '</div></div>';
    }
    const draft = portalHabitDraft(invite);
    const dateVal = draft.date && draft.date <= todayISO() ? draft.date : todayISO();
    const day = portalDayState();
    return '<div class="section patient-habits"><div class="card stack habit-card">' + head +
      '<div><h2 style="margin:6px 0">' + (day.closed ? "Dia fechado, " + esc(first) + " ✓" : "Seu dia, " + esc(first)) + '</h2>' +
      '<p class="small muted" style="margin:0">Primeiro o treino ou o descanso, depois o check-in rápido. Um fechamento só, no fim.</p></div>' +
      portalKudosHTML(invite) + portalRepairHTML() +
      '<div id="portal-workout-wrap">' + portalWorkoutHTML(invite) + '</div>' +
      '<form data-form="patient-habit-checkin" class="stack habit-form" style="gap:10px">' +
      '<span class="eyebrow">Check-in rápido</span>' +
      '<details class="portal-date"><summary>Hoje, ' + esc(dateBR(todayISO())) + ' — foi outro dia?</summary>' +
      fieldHTML("date", "Dia do registro", dateVal, { type: "date" }) + '</details>' +
      habitScaleHTML("adherence", "Seguiu o combinado?", "1 = nada · 5 = tudo", ["Nada", "Pouco", "Metade", "Quase", "Tudo"], Number(draft.adherence) || 0) +
      habitScaleHTML("hunger", "Como estava a fome?", "1 = sem fome · 5 = muita", ["Sem", "Pouca", "Normal", "Bastante", "Muita"], Number(draft.hunger) || 0) +
      '<div class="grid-2">' +
      fieldHTML("water", "Água (litros)", draft.water || "", { type: "number", min: 0, max: 10, step: "0.1", placeholder: "Ex.: 2,0", inputmode: "decimal" }) +
      fieldHTML("sleep", "Sono (horas)", draft.sleep || "", { type: "number", min: 0, max: 24, step: "0.5", placeholder: "Ex.: 7,5", inputmode: "decimal" }) +
      '</div>' +
      '<div class="row portal-quick"><button type="button" class="btn btn-secondary btn-sm" data-act="portal-water" data-amount="0.25">+250 ml</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-act="portal-water" data-amount="0.5">+500 ml</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-act="portal-sleep" data-amount="-0.5">Sono −30 min</button>' +
      '<button type="button" class="btn btn-secondary btn-sm" data-act="portal-sleep" data-amount="0.5">Sono +30 min</button></div>' +
      fieldHTML("note", "Quer contar alguma coisa? (opcional)", draft.note || "", { type: "textarea", placeholder: "Ex.: troquei o jantar, viajei, senti fome à noite..." }) +
      '</form>' + portalProgressHTML(invite) +
      '<div class="habit-submit"><button type="button" class="btn btn-block" data-act="portal-close-day">' + (day.closed ? "Atualizar o dia" : "Fechar o dia") + '</button>' +
      '<div id="patient-habit-result" class="small muted habit-result">Envia check-in' + (day.workout || day.rest ? "" : " e as séries marcadas") + ' de uma vez para ' + esc(invite.professionalName) + '.</div></div>' +
      privacy + '</div></div>';
  }
  function renderPatientHabits(invite) {
    document.getElementById("topbar").innerHTML = '<div class="topbar-row"><div class="topbar-title"><span class="eyebrow">nutriOS</span><strong>Página do aluno</strong></div></div>';
    document.getElementById("bottomnav").innerHTML = "";
    document.getElementById("view").innerHTML = patientHabitHTML(invite);
    portalRefreshProgress();
    if (!ui.portalData && !ui.portalLoading && (invite.code || (window.NutriCloud && window.NutriCloud.isLoggedIn()))) loadPatientPortal(invite);
  }
  async function portalSubmitEvent(invite, kind, date, effort, pain, note) {
    await supabaseRest("/rest/v1/rpc/submit_day_event", { method: "POST", body: JSON.stringify({
      p_token: invite.token, p_date: date, p_kind: kind, p_effort: effort || null,
      p_pain: pain == null ? null : !!pain, p_note: String(note || "").slice(0, 200) }) });
  }
  async function portalCloseDay(el) {
    const invite = habitInviteFromHash(); if (!invite) return;
    const form = document.querySelector('[data-form="patient-habit-checkin"]');
    if (!form) return;
    portalCollectDraft(invite); portalSaveHabitDraft(invite);
    const date = form.elements.date.value || todayISO();
    const adherence = Math.round(formNum(form, "adherence", 0));
    const hunger = Math.round(formNum(form, "hunger", 0));
    const water = formNum(form, "water", 0), sleep = formNum(form, "sleep", 0);
    if (!between(adherence, 1, 5)) { markInvalid(form, "adherence"); toast("Escolha como foi o combinado, de 1 a 5.", true); form.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    if (form.elements.hunger.value && !between(hunger, 1, 5)) { markInvalid(form, "hunger"); toast("Fome deve ser de 1 a 5.", true); return; }
    if (form.elements.water.value && !between(water, 0, 10)) { markInvalid(form, "water"); toast("Água deve ser de 0 a 10 litros.", true); return; }
    if (form.elements.sleep.value && !between(sleep, 0, 24)) { markInvalid(form, "sleep"); toast("Sono deve ser de 0 a 24 horas.", true); return; }
    // Só série com check entra. Campo pré-preenchido sem check não é treino feito.
    const payloads = Array.from(document.querySelectorAll("[data-portal-exercise]")).map(function (card) {
      const sets = Array.from(card.querySelectorAll(".portal-set")).map(function (row) {
        return { kg: row.querySelector("[data-portal-kg]").value === "" ? null : Number(row.querySelector("[data-portal-kg]").value),
          reps: row.querySelector("[data-portal-reps]").value === "" ? null : Number(row.querySelector("[data-portal-reps]").value),
          done: row.querySelector(".portal-check").classList.contains("on") };
      });
      const doneCount = sets.filter(function (s) { return s.done; }).length;
      return { card: card, sets: sets, doneCount: doneCount, completed: sets.length > 0 && doneCount === sets.length };
    }).filter(function (x) { return x.doneCount > 0; });
    const prog = portalRefreshProgress();
    const trained = payloads.length > 0 || portalDayState().workout;
    const fb = ui.portalFeedback || {};
    el.disabled = true; const oldLabel = el.textContent; el.textContent = "Fechando o dia...";
    const done = [], failed = [];
    try {
      await supabaseRest("/rest/v1/rpc/submit_habit_checkin", { method: "POST", body: JSON.stringify({
        p_token: invite.token, p_date: date, p_adherence: adherence,
        p_hunger: form.elements.hunger.value ? hunger : null,
        p_water: form.elements.water.value ? water : null,
        p_sleep: form.elements.sleep.value ? sleep : null,
        p_trained: trained, p_note: String(form.elements.note.value || "").trim() }) });
      done.push("check-in");
    } catch (e) { failed.push("check-in (" + (e.message || "erro") + ")"); }
    for (const x of payloads) {
      try {
        await supabaseRest("/rest/v1/rpc/submit_workout_log", { method: "POST", body: JSON.stringify({
          p_token: invite.token, p_date: date, p_workout_id: x.card.dataset.workout || "",
          p_session_id: x.card.dataset.session || "", p_exercise_id: x.card.dataset.portalExercise,
          p_exercise_name: x.card.dataset.name || "Exercício", p_sets: x.sets }) });
      } catch (e) {
        if (e && e.code === "missing-workout-logs") {
          try { const key = "nutrios-portal-logs-" + invite.patientName; const arr = JSON.parse(localStorage.getItem(key) || "[]");
            arr.push({ date: date, exercise: x.card.dataset.name || "Exercício", sets: x.sets }); localStorage.setItem(key, JSON.stringify(arr.slice(-200))); } catch (err) {}
        } else failed.push(x.card.dataset.name || "exercício");
      }
    }
    if (payloads.length && !failed.length) done.push("treino");
    if (payloads.length && (fb.effort || fb.pain || fb.note)) {
      try { await portalSubmitEvent(invite, "workout_feedback", date, fb.effort, fb.pain === "sim" ? true : fb.pain === "nao" ? false : null, fb.note); done.push("feedback"); }
      catch (e) { failed.push("feedback do treino"); }
    }
    const xpGain = (done.indexOf("check-in") >= 0 ? 20 : 0) + prog.done * 5 + prog.doneEx * 15;
    const result = document.getElementById("patient-habit-result");
    if (!failed.length) {
      try { localStorage.removeItem(portalHabitDraftKey(invite)); } catch (e) {}
      if (result) { result.classList.add("habit-result-ok");
        result.innerHTML = "<strong>Dia fechado ✓ +" + xpGain + " XP</strong> (check-in 20 + séries " + (prog.done * 5) + " + exercícios fechados " + (prog.doneEx * 15) + "). " +
          esc(invite.professionalName) + " já pode ver e responder." +
          (fb.pain === "sim" ? " Dor registrada: se continuar, procure um profissional habilitado." : ""); }
      toast("Dia fechado.");
      ui.portalData = null; loadPatientPortal(invite);
    } else {
      if (result) result.innerHTML = "<strong>Quase:</strong> salvou " + esc(done.join(", ") || "nada") + "; faltou " + esc(failed.join(", ")) + ". Toque em Fechar o dia de novo — reenviar não duplica.";
      toast("Parte do dia não salvou. Tente de novo.", true);
    }
    el.disabled = false; el.textContent = oldLabel;
  }

  function waPhone(patient) {
    let d = String((patient && patient.phone) || "").replace(/\D/g, "");
    if (!d) return "";
    if (d.length <= 11) d = "55" + d;
    return d;
  }
  function openWhatsAppTo(patient, text) {
    const phone = waPhone(patient);
    const url = phone ? "https://wa.me/" + phone + "?text=" + encodeURIComponent(text)
                      : "https://wa.me/?text=" + encodeURIComponent(text);
    var opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) window.location.href = url;
    if (!phone) toast("Paciente sem telefone na ficha: escolha o contato no WhatsApp.", true);
  }
  function viewPrivacy() {
    return '<div class="section"><div class="card stack">' +
      '<h3>Seus dados ficam com você</h3>' +
      '<p class="small">Todas as informações (pacientes, planos, notas, medições e configurações) são salvas apenas no <strong>localStorage</strong> deste navegador, neste aparelho.</p>' +
      '<p class="small">Sem conta conectada, nada sai do aparelho. Se você entrar em <strong>Configurações → Conta e sincronização</strong>, os dados sincronizam na sua conta privada para usar em outro aparelho. O link de hábitos envia só as respostas daquele paciente para a sua conta. Buscas externas de alimentos (Open Food Facts/USDA) enviam só o termo ou código pesquisado.</p>' +
      '<p class="small">O PIN é uma trava de tela deste aparelho — ele não criptografa os dados. Para guardar cópia fora do aparelho, exporte o backup com senha.</p>' +
      '<div class="info-box">' + icon("info") + '<div><strong>Ferramenta de apoio</strong><div>Este aplicativo organiza informações e faz cálculos de apoio, mas não substitui o julgamento, a avaliação clínica nem a responsabilidade profissional da nutricionista.</div></div></div>' +
      '<p class="small muted">Dica: faça exports periódicos do backup em JSON nas Configurações, especialmente se usar o app no celular.</p>' +
      '</div></div>';
  }
  function viewNotes() {
    if (!state.patients.length) return emptyState("Cadastre um paciente", "As notas são vinculadas a um paciente.", "Novo paciente", "new-patient");
    const pid = ui.notesPatientId || state.patients[0].id;
    const p = getPatient(pid) || state.patients[0];
    ui.notesPatientId = p.id;
    const notes = state.notes.filter(function (x) { return x.patientId === p.id; }).sort(function (a, b) { return b.date.localeCompare(a.date); });
    return '<div class="section"><div class="row-between" style="margin-bottom:12px"><div class="eyebrow">Filtrar por paciente</div>' +
      '<button type="button" class="btn btn-sm" data-act="new-note-for" data-id="' + esc(p.id) + '">' + icon("plus") + ' Nova nota</button></div>' +
      '<select aria-label="Paciente" id="notes-patient-sel" data-act="switch-notes-patient">' +
        state.patients.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === p.id ? " selected" : "") + '>' + esc(x.name) + '</option>'; }).join("") + '</select></div>' +
      '<div class="section">' + (notes.length ? notes.map(function (nt) {
        return '<div class="card" style="margin-bottom:10px"><div class="row-between"><div><strong>' + esc(dateBR(nt.date)) + '</strong>' +
          '<span class="small muted"> · ' + esc(p.name) + '</span></div><div class="row">' +
          '<button type="button" class="btn btn-sm btn-secondary" data-act="anonymize-note" data-id="' + esc(nt.id) + '">' + icon("shield") + ' Anonimizar para IA</button>' +
          '<button type="button" class="icon-btn" data-act="edit-note" data-id="' + esc(nt.id) + '" aria-label="Editar nota">' + icon("edit") + '</button>' +
          '<button type="button" class="icon-btn" data-act="delete-note" data-id="' + esc(nt.id) + '" aria-label="Excluir nota">' + icon("trash") + '</button></div></div>' +
          '<p class="small" style="margin-top:10px;white-space:pre-wrap">' + esc(nt.text) + '</p></div>';
      }).join("") : emptyState("Nenhuma nota para " + p.name, "Registre observações das consultas e anonimize antes de compartilhar com uma IA.", "Nova nota", "new-note-for", ' data-id="' + esc(p.id) + '"')) + '</div>';
  }
  function viewRetornos() {
    const today = todayISO(), weekEnd = endOfWeekISO();
    const list = appointmentsSorted().filter(function (a) { return a.type === "retorno" && a.status !== "concluida"; });
    const overdue = list.filter(function (a) { return isApptLate(a) && a.status !== "faltou"; });
    const thisWeek = list.filter(function (a) { return !isApptLate(a) && a.date >= today && a.date <= weekEnd && a.status !== "faltou"; });
    const later = list.filter(function (a) { return !isApptLate(a) && a.date > weekEnd && a.status !== "faltou"; });
    const missed = list.filter(function (a) { return a.status === "faltou"; });
    function group(title, arr, cls) {
      if (!arr.length) return "";
      return '<div class="section"><div class="section-head"><h2>' + title + ' (' + arr.length + ')</h2></div><div class="card">' +
        arr.map(function (a) {
          return '<div class="list-item"><div class="avatar ' + cls + '">' + esc(dateShort(a.date)) + '</div>' +
            '<div class="item-main"><div class="item-title">' + esc(patientName(a.patientId)) + '</div>' +
            '<div class="item-sub">' + esc(dateBR(a.date)) + ' · ' + esc(a.time) + ' · ' + esc(STATUS[a.status] || a.status) + '</div></div>' +
            '<div class="item-side row"><button type="button" class="icon-btn" data-act="edit-appt" data-id="' + esc(a.id) + '" aria-label="Editar retorno">' + icon("edit") + '</button><button type="button" class="btn btn-sm btn-soft" data-act="remind-appt" data-id="' + esc(a.id) + '">WhatsApp</button>' +
            '<button type="button" class="btn btn-sm btn-secondary" data-act="complete-appt" data-id="' + esc(a.id) + '">Concluir</button>' +
            statusBtn(a) + '</div></div>';
        }).join("") + '</div></div>';
    }
    let html = '<div class="row-between" style="margin-bottom:14px"><div class="small muted">Atrasados em vermelho · esta semana em destaque</div>' +
      '<button type="button" class="btn btn-sm" data-act="new-appt" data-type="retorno">' + icon("plus") + ' Agendar retorno</button></div>';
    html += group("Atrasados", overdue, "avatar-danger") + group("Esta semana", thisWeek, "avatar-warn") + group("Mais adiante", later, "") + group("Faltaram — reagendar?", missed, "");
    if (!list.length) html += emptyState("Nenhum retorno pendente", "Agende um retorno quando quiser acompanhar um paciente.", "Agendar retorno", "new-appt", ' data-type="retorno"');
    return html;
  }
  function shoppingData(plan) {
    const sums = {};
    (plan.meals || []).forEach(function (m) {
      (m.items || []).forEach(function (it) {
        if (!sums[it.foodId]) sums[it.foodId] = 0;
        sums[it.foodId] += Number(it.grams || 0);
      });
    });
    const groups = {};
    Object.keys(sums).forEach(function (fid) {
      const f = FOOD_MAP[fid];
      if (!f) return;
      if (!groups[f.category]) groups[f.category] = [];
      groups[f.category].push({ food: f, grams: Math.round(sums[fid]) });
    });
    Object.keys(groups).forEach(function (cat) {
      groups[cat].sort(function (a, b) { return a.food.name.localeCompare(b.food.name, "pt-BR"); });
    });
    return groups;
  }
  function shoppingCats(groups) {
    const known = D.SHOPPING_CATEGORIES.filter(function (c) { return groups[c] && groups[c].length; });
    const rest = Object.keys(groups).filter(function (c) { return known.indexOf(c) < 0 && groups[c].length; }).sort();
    return known.concat(rest);
  }
  function shoppingText(plan, groups) {
    const days = Math.max(1, Math.min(30, Number(ui.shoppingDays) || 1));
    const lines = ["Lista de compras — " + plan.name + (days > 1 ? " (" + days + " dias)" : ""), "Paciente: " + patientName(plan.patientId), ""];
    shoppingCats(groups).forEach(function (cat) {
      if (!groups[cat] || !groups[cat].length) return;
      lines.push(cat.toUpperCase());
      groups[cat].forEach(function (e) {
        lines.push("- " + e.food.name + ": " + n(e.grams * days, 0) + " g (" + bestMeasure(e.food, e.grams * days) + ")");
      });
      lines.push("");
    });
    return lines.join("\n").trim();
  }
  function viewShopping() {
    if (!state.plans.length) return emptyState("Nenhum plano para gerar a lista", "Crie um plano alimentar primeiro.", "Ir para Plano", "go-tab", ' data-tab="plano"');
    const plan = getPlan(ui.shoppingPlanId) || activePlan();
    ui.shoppingPlanId = plan.id;
    const groups = shoppingData(plan);
    let html = '<div class="section"><div class="row-between" style="margin-bottom:12px"><div class="eyebrow">Plano de origem</div>' +
      '<button type="button" class="btn btn-sm btn-soft" data-act="copy-shopping" data-id="' + esc(plan.id) + '">' + icon("copy") + ' Copiar lista</button></div>' +
      '<select aria-label="Plano de origem" id="shopping-plan-sel" data-act="switch-shopping-plan">' +
        state.plans.map(function (pl) { return '<option value="' + esc(pl.id) + '"' + (pl.id === plan.id ? " selected" : "") + '>' + esc(patientName(pl.patientId)) + ' · ' + esc(pl.name) + '</option>'; }).join("") +
      '</select></div>';
    const days = Math.max(1, Math.min(30, Number(ui.shoppingDays) || 1));
    html += '<div class="row" style="margin:12px 0;flex-wrap:wrap" role="group" aria-label="Dias da lista">' +
      [1, 3, 7, 14].map(function (d) {
        return '<button type="button" class="btn btn-sm ' + (days === d ? "" : "btn-secondary") + '" data-act="shopping-days" data-days="' + d + '" aria-pressed="' + (days === d) + '">' + (d === 1 ? "1 dia" : d + " dias") + '</button>';
      }).join("") + '<span class="small muted">Quantidades multiplicadas pelos dias.</span></div>';
    let totalItems = 0;
    shoppingCats(groups).forEach(function (cat) { totalItems += groups[cat].length; });
    if (!totalItems) return html + emptyState("Plano sem alimentos", "Adicione alimentos ao plano para gerar a lista de compras.", "Abrir plano", "open-plan", ' data-id="' + esc(plan.id) + '"');
    shoppingCats(groups).forEach(function (cat) {
      html += '<div class="card shopping-group"><h3>' + esc(cat) + '</h3>' + groups[cat].map(function (e) {
        const key = plan.id + "::" + e.food.id;
        const done = !!state.shoppingChecked[key];
        return '<label class="shopping-item' + (done ? " done" : "") + '"><input type="checkbox" data-act="shopping-check" data-key="' + esc(key) + '"' + (done ? " checked" : "") + '>' +
          '<span class="shopping-name">' + esc(e.food.name) + '</span>' +
          '<span class="shopping-qty num">' + n(e.grams * days, 0) + ' g</span></label>';
      }).join("") + '</div>';
    });
    return html;
  }
  function viewSettings() {
    const c = cfg();
    const cloud = window.NutriCloud;
    const logged = cloud && cloud.isLoggedIn();
    const user = logged ? cloud.user() : null;
    const accountBlock = (cloud && cloud.hasConfig()) ? (
      '<div class="card stack">' +
        '<div class="info-box">' + icon("shield") + '<div><strong>Conta e sincronização</strong><div class="small muted">Entre com a mesma conta no tablet e no celular para ver os mesmos pacientes. Cada conta só acessa os próprios dados.</div></div></div>' +
        (logged
          ? '<div><div class="small muted">Conectado como</div><div class="strong" style="margin-top:2px">' + esc(user && user.email ? user.email : "sua conta") + '</div></div>' +
            '<div id="cloud-status">' + cloudStatusHTML() + '</div>' +
            '<div class="row"><button type="button" class="btn btn-secondary" data-act="sync-now">' + icon("swap") + ' Sincronizar agora</button>' +
            '<button type="button" class="btn btn-ghost" data-act="cloud-logout">Sair da conta</button></div>'
          : '<div id="cloud-status">' + cloudStatusHTML() + '</div>' +
            '<form data-form="cloud-auth" class="stack" style="gap:10px">' +
              fieldHTML("email", "E-mail", "", { type: "email", error: "Informe seu e-mail.", placeholder: "voce@exemplo.com" }) +
              fieldHTML("password", "Senha", "", { type: "password", error: "Informe sua senha (mín. 6 caracteres).", placeholder: "Mínimo 6 caracteres" }) +
              '<div class="row"><button type="submit" class="btn" data-cloud-mode="login">Entrar</button>' +
              '<button type="submit" class="btn btn-secondary" data-cloud-mode="signup">Criar conta</button></div>' +
              '<div class="small muted">Primeiro acesso? Toque em “Criar conta”. Depois use o mesmo e-mail e senha no outro aparelho.</div>' +
            '</form>') +
      '</div>'
    ) : '<div class="card"><div class="info-box">' + icon("info") + '<div>Sincronização em nuvem não configurada neste app.</div></div></div>';

    return '<div class="section stack">' +
      '<form data-form="settings">' +
        '<div class="card"><h3 style="margin-bottom:14px">Identidade do app</h3>' +
          fieldHTML("professionalName", "Nome da profissional", c.professionalName, { error: "Informe seu nome." }) +
          fieldHTML("professionalRole", "Título / especialidade", c.professionalRole) +
          fieldHTML("giftSignature", "Assinatura do presente", c.giftSignature, { hint: "Aparece no rodapé do app." }) +
          fieldHTML("professionalPhone", "Seu WhatsApp (para o paciente avisar)", c.professionalPhone, { type: "tel", hint: "Opcional. Entra no link de hábitos para o paciente te avisar após enviar." }) +
          fieldHTML("professionalRegistration", "Registro profissional (CRN/CREF)", c.professionalRegistration || "", { hint: "Opcional. Sai na capa/rodapé dos PDFs quando preenchido." }) +
          '<div class="field"><span class="field-label">Tema</span><div class="theme-grid">' +
            CFG.themes.map(function (t) {
              return '<button type="button" class="theme-option' + (t.kind === "dash" ? ' theme-option-dash' : '') + '" data-act="choose-theme" data-theme="' + esc(t.id) + '" aria-pressed="' + (c.defaultTheme === t.id) + '">' +
                '<span class="swatch" style="background:' + esc(t.primary) + '"></span><span>' + esc(t.label) + '</span>' +
                (t.kind === "dash" ? '<span class="theme-dash-badge">Novo</span>' : '') + '</button>';
            }).join("") + '</div><div class="small muted" style="margin-top:8px">Tema inicial preservado. Os novos temas seguem as referências de dashboard que você mandou. A escolha vale na hora e fica salva neste aparelho.</div></div>' +
          '<div class="field"><span class="field-label">Template de PDF (dieta e treino)</span><div class="theme-grid">' +
            PDF_TEMPLATES.map(function (t) {
              return '<button type="button" class="theme-option" data-act="choose-pdf-template" data-template="' + esc(t.id) + '" aria-pressed="' + (pdfTemplate() === t.id) + '">' +
                '<span>' + esc(t.label) + '</span><span class="small muted" style="margin-left:auto;text-align:right">' + esc(t.desc) + '</span></button>';
            }).join("") + '</div><div class="small muted" style="margin-top:8px">O template muda o layout do PDF; a cor segue o tema escolhido acima. Vale para plano alimentar e treino.</div></div>' +
          '<button type="button" class="glass-toggle glass-toggle-wide" data-act="toggle-glass" role="switch" aria-checked="' + !!c.translucent + '"><span class="glass-toggle-txt"><strong>Tema translúcido</strong><small>Vidro fosco em todos os temas · ' + (c.translucent ? "ligado" : "desligado") + '</small></span><span class="switch" aria-hidden="true"><span></span></span></button>' +
          '<button type="submit" class="btn btn-block">' + icon("check") + ' Salvar configurações</button>' +
        '</div></form>' +
      '<div class="card"><h3 style="margin-bottom:6px">Conta e sincronização</h3>' +
        '<p class="small muted" style="margin-bottom:14px">Mesma conta no tablet e no celular = mesmos pacientes. Privado por conta.</p>' +
        accountBlock + '</div>' +
      '<div class="card"><h3 style="margin-bottom:6px">Segurança local (PIN)</h3>' +
        '<p class="small muted" style="margin-bottom:14px">' + (getPinRecord() ? 'PIN ativo neste navegador — será pedido ao abrir o app.' : 'Nenhum PIN configurado: quem abrir este navegador acessa os dados direto. Recomendado ativar um PIN.') + '</p>' +
        '<div class="row"><button type="button" class="btn btn-secondary" data-act="pin-settings">' + icon("shield") + ' ' + (getPinRecord() ? 'Alterar / remover PIN' : 'Criar PIN de acesso') + '</button>' +
        (getPinRecord() ? '<button type="button" class="btn btn-ghost" data-act="lock-now">Bloquear agora</button>' : '') + '</div></div>' +
      '<div class="card"><h3 style="margin-bottom:6px">Backup e restauração</h3>' +
        '<p class="small muted" style="margin-bottom:14px">Exporte em JSON com criptografia por senha (recomendado) ou sem senha. Importar substitui os dados atuais.' +
        (function () {
          let last = "";
          try { last = localStorage.getItem("nutrios_last_backup") || ""; } catch (e) {}
          if (!last) return ' <strong>Você ainda não exportou backup neste aparelho.</strong>';
          const days = daysBetween(todayISO(), last);
          return days > 30 ? ' <strong>Último backup há ' + days + ' dias — exporte um novo.</strong>' : ' Último backup: ' + esc(dateBR(last)) + '.';
        })() + '</p>' +
        '<div class="row"><button type="button" class="btn btn-secondary" data-act="export-backup">' + icon("download") + ' Exportar backup</button>' +
        '<button type="button" class="btn btn-secondary" data-act="import-backup">' + icon("upload") + ' Importar backup</button>' +
        '<input type="file" id="backup-file" accept="application/json,.json" style="display:none"></div></div>' +
      '<div class="card"><h3 style="margin-bottom:6px">Dados de exemplo e limpeza</h3>' +
        '<p class="small muted" style="margin-bottom:14px">Você pode voltar aos dados fictícios de demonstração ou apagar tudo para começar do zero.</p>' +
        '<div class="row"><button type="button" class="btn btn-soft" data-act="restore-sample">' + icon("spark") + ' Restaurar dados de exemplo</button>' +
        '<button type="button" class="btn btn-danger" data-act="wipe-all">' + icon("trash") + ' Apagar todos os dados</button></div></div>' +
      '<div class="card card-tint"><div class="row" style="align-items:flex-start">' + icon("shield") +
        '<div><strong>Privacidade</strong><div class="small muted" style="margin-top:4px">Os dados ficam salvos neste aparelho e, se você entrar na conta, sincronizam na sua conta privada. O app é uma ferramenta de apoio e não substitui o julgamento profissional.</div>' +
        '<button type="button" class="btn btn-sm btn-ghost" style="margin-top:8px;padding-left:0" data-act="go-sub" data-tab="mais" data-sub="privacy">Ler aviso completo</button></div></div></div>' +
      '</div>';
  }

  function openCloseAppointment(apptId) {
    const a = state.appointments.find(function (x) { return x.id === apptId; });
    if (!a) return;
    const pat = getPatient(a.patientId);
    const body = '<form id="form-close-appt" data-form="close-appt" data-id="' + esc(a.id) + '">' +
      '<div class="info-box">' + icon("check") + '<div><strong>Fechar consulta de ' + esc(pat ? pat.name : "") + '</strong><div class="small muted">Marque o que já quer deixar pronto. Nada é criado sem você marcar.</div></div></div>' +
      '<label class="check-chip" style="width:100%;justify-content:flex-start;margin-top:12px"><input type="checkbox" name="makeNote" checked style="width:20px;height:20px"> Criar nota da consulta</label>' +
      '<div class="grid-2" style="margin-top:10px">' +
        fieldHTML("returnDays", "Agendar retorno em", "30", { type: "select", options: [
          { value: "0", label: "Não agendar" }, { value: "15", label: "15 dias" },
          { value: "30", label: "30 dias" }, { value: "45", label: "45 dias" }, { value: "60", label: "60 dias" }] }) +
        fieldHTML("returnTime", "Horário do retorno", a.time || "09:00", { type: "time" }) +
      '</div>' +
      '</form>';
    openModal("Concluir consulta", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-close-appt" class="btn">Concluir e fechar</button>');
  }
  function openAppointmentForm(appt, presetType) {
    const isNew = !appt;
    appt = appt || { date: todayISO(), time: "09:00", duration: 60, type: presetType || "primeira", status: "confirmada", patientId: ui.patientId || (state.patients[0] && state.patients[0].id) || "" };
    if (!state.patients.length) { toast("Cadastre um paciente antes de agendar consultas.", true); return; }
    const body = '<form id="form-appt" data-form="appointment" data-id="' + esc(isNew ? "" : appt.id) + '">' +
      fieldHTML("patientId", "Paciente *", appt.patientId, { type: "select", options: [{ value: "", label: "Selecione..." }].concat(state.patients.map(function (p) { return { value: p.id, label: p.name }; })) }) +
      '<div class="grid-2">' +
        fieldHTML("date", "Data *", appt.date, { type: "date", required: true, hint: "Digite a data ou toque no calendário." }) +
        fieldHTML("time", "Horário *", appt.time, { type: "time", required: true }) +
      '</div><div class="grid-2">' +
        fieldHTML("type", "Tipo", appt.type, { type: "select", options: Object.keys(APPT_TYPES).map(function (k) { return { value: k, label: APPT_TYPES[k] }; }) }) +
        fieldHTML("status", "Status", appt.status, { type: "select", options: Object.keys(STATUS).map(function (k) { return { value: k, label: STATUS[k] }; }) }) +
      '</div>' +
      fieldHTML("duration", "Duração", String(appt.duration || 60), { type: "select", options: [
        { value: "30", label: "30 minutos" }, { value: "45", label: "45 minutos" },
        { value: "60", label: "1 hora" }, { value: "90", label: "1h30" }] }) +
      '</form>';
    const foot = '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-appt" class="btn">' + (isNew ? "Adicionar consulta" : "Salvar consulta") + '</button>';
    openModal(isNew ? "Nova consulta" : "Editar consulta", body, foot);
  }

  function energyEstimateHTML(sex, weight, height, age, activityId) {
    const tmb = calcTMB(sex, weight, height, age);
    const act = activityId || "leve";
    if (!tmb) return '<div class="info-box" id="energy-estimate" style="margin-top:8px">' + icon("info") + '<div><strong>Gasto calórico estimado</strong><div class="small muted">Preencha sexo, idade, altura e peso para ver TMB e GET (estimativa).</div></div></div>';
    const get = calcGET(tmb, act);
    return '<div class="card card-flat" id="energy-estimate" style="margin-top:8px">' +
      '<div class="row-between"><strong>Gasto calórico estimado</strong><span class="badge badge-brand">estimativa</span></div>' +
      '<div class="grid-2" style="margin-top:10px">' +
        '<div><div class="eyebrow">TMB (Mifflin-St Jeor)</div><div class="strong num">' + n(tmb, 0) + ' kcal/dia</div></div>' +
        '<div><div class="eyebrow">GET (' + esc(get.label) + ')</div><div class="strong num">' + n(get.kcal, 0) + ' kcal/dia</div></div>' +
      '</div>' +
      '<div class="field" style="margin-top:10px"><label for="f-activityLevel">Nível de atividade (para GET)</label>' +
      '<select id="f-activityLevel" name="activityLevel">' + ACTIVITY_FACTORS.map(function (a) {
        return '<option value="' + esc(a.id) + '"' + (a.id === act ? ' selected' : '') + '>' + esc(a.label) + ' (' + a.factor + ')</option>';
      }).join('') + '</select></div>' +
      '<div class="small muted" style="margin-top:8px">TMB = taxa metabólica basal (repouso). GET = gasto energético total estimado (TMB × fator). Fórmula Mifflin-St Jeor (referência geral). Não substitui avaliação profissional.</div>' +
      '<button type="button" class="btn btn-sm btn-soft" style="margin-top:10px" data-act="apply-tmb-target">Usar GET como meta de calorias</button>' +
      '</div>';
  }
  function openPatientForm(patient) {
    const isNew = !patient;
    patient = patient || { name: "", age: "", sex: "Feminino", height: "", weight: "", goal: "", allergies: [], intolerances: [], restrictions: "", preferences: "", observations: "", phone: "", email: "", cpf: "", hideWeight: false, activityLevel: "leve", target: defaultTarget() };
    const tag = patient.allergies || [];
    const extraAllergies = tag.filter(function (t) { return !D.ALLERGEN_LABELS[norm(t)] && !Object.keys(D.ALLERGEN_LABELS).some(function (k) { return norm(t) === norm(k); }); });
    const body = '<form id="form-patient" data-form="patient" novalidate data-id="' + esc(isNew ? "" : patient.id) + '">' +
      fieldHTML("name", "Nome *", patient.name, { error: "Informe o nome do paciente." }) +
      '<div class="grid-2">' +
        fieldHTML("age", "Idade *", patient.age, { type: "number", min: 1, max: 120, error: "Idade inválida (1-120)." }) +
        fieldHTML("sex", "Sexo", patient.sex, { type: "select", options: ["Feminino", "Masculino", "Outro", "Prefiro não informar"] }) +
      '</div><div class="grid-2">' +
        fieldHTML("height", "Altura (cm)", patient.height, { type: "number", min: 50, max: 260, step: "0.1", error: "Altura inválida (50-260 cm)." }) +
        fieldHTML("weight", "Peso atual (kg)", patient.weight, { type: "number", min: 10, max: 400, step: "0.1", error: "Peso inválido (10-400 kg)." }) +
      '</div>' +
      '<div id="energy-estimate-wrap">' + energyEstimateHTML(patient.sex, patient.weight, patient.height, patient.age, patient.activityLevel || "leve") + '</div>' +
      '<div class="divider"></div><h4>Medidas e circunferências (opcional, cm)</h4><div style="height:10px"></div>' +
      '<div class="grid-2">' +
        fieldHTML("neck", "Pescoço (cm)", (patient.measurements && patient.measurements.neck) || "", { type: "number", step: "0.1", min: 20, max: 80, inputmode: "decimal" }) +
        fieldHTML("waist", "Cintura (cm)", (patient.measurements && patient.measurements.waist) || "", { type: "number", step: "0.1", min: 30, max: 250, inputmode: "decimal" }) +
        fieldHTML("hip", "Quadril (cm)", (patient.measurements && patient.measurements.hip) || "", { type: "number", step: "0.1", min: 40, max: 250, inputmode: "decimal" }) +
        fieldHTML("arm", "Braço (cm)", (patient.measurements && patient.measurements.arm) || "", { type: "number", step: "0.1", min: 10, max: 80, inputmode: "decimal" }) +
        fieldHTML("thigh", "Coxa (cm)", (patient.measurements && patient.measurements.thigh) || "", { type: "number", step: "0.1", min: 20, max: 120, inputmode: "decimal" }) +
        fieldHTML("calf", "Panturrilha (cm)", (patient.measurements && patient.measurements.calf) || "", { type: "number", step: "0.1", min: 15, max: 80, inputmode: "decimal" }) +
      '</div>' +
      '<div class="card card-flat" style="margin-top:8px"><div class="row-between"><strong>Calculadora de medidas</strong><span class="badge badge-brand">com referência</span></div>' +
      '<div id="measures-results" style="margin-top:6px">' + measuresResultsHTML(patient.sex, patient.age, patient.height, patient.weight, patient.measurements || {}) + '</div></div>' +
      fieldHTML("goal", "Objetivo", patient.goal, { placeholder: "Ex.: emagrecimento, ganho de massa" }) +
      '<div class="field"><span class="field-label">Alergias comuns (toque para selecionar)</span>' +
        '<div class="check-grid">' + Object.keys(D.ALLERGEN_LABELS).map(function (k) {
          const on = tag.some(function (t) { return norm(t) === norm(k) || norm(t) === norm(k).replace(/s$/, ""); });
          return '<button type="button" class="check-chip" data-act="toggle-allergen" aria-pressed="' + on + '" data-allergen="' + esc(k) + '">' + esc(D.ALLERGEN_LABELS[k]) + '</button>';
        }).join("") + '</div></div>' +
      '<div class="grid-2">' +
        fieldHTML("allergiesText", "Outras alergias", extraAllergies.join(", "), { hint: "Separadas por vírgula" }) +
        fieldHTML("intolerances", "Intolerâncias", (patient.intolerances || []).join(", "), { hint: "Separadas por vírgula" }) +
      '</div>' +
      fieldHTML("conditions", "Condições de saúde / medicamentos", patient.conditions || "", { type: "textarea", hint: "Aparece em destaque na ficha. Ex.: hipotireoidismo, metformina." }) +
      fieldHTML("birthDate", "Data de nascimento (opcional)", patient.birthDate || "", { type: "date", hint: "Se preencher, a idade é calculada daqui e não envelhece errada." }) +
      fieldHTML("restrictions", "Restrições", patient.restrictions, { type: "textarea" }) +
      fieldHTML("preferences", "Preferências alimentares", patient.preferences, { type: "textarea" }) +
      fieldHTML("observations", "Observações", patient.observations, { type: "textarea" }) +
      '<div class="divider"></div><h4>Dados de contato (opcionais)</h4><div style="height:10px"></div>' +
      '<div class="grid-2">' + fieldHTML("phone", "Telefone", patient.phone, { type: "tel" }) + fieldHTML("email", "E-mail", patient.email, { type: "email" }) + '</div>' +
      fieldHTML("cpf", "CPF", patient.cpf) +
      '<div class="divider"></div><h4>Meta diária</h4><div style="height:10px"></div>' +
      '<div class="grid-2">' +
        fieldHTML("targetKcal", "Calorias (kcal)", (patient.target && patient.target.kcal) || 2000, { type: "number", min: 500, max: 12000, error: "Meta calórica inválida (500-12000)." }) +
        fieldHTML("targetP", "Proteínas (g)", (patient.target && patient.target.p) || 125, { type: "number", min: 0, max: 600 }) +
        fieldHTML("targetC", "Carboidratos (g)", (patient.target && patient.target.c) || 222, { type: "number", min: 0, max: 1500 }) +
        fieldHTML("targetF", "Gorduras (g)", (patient.target && patient.target.f) || 68, { type: "number", min: 0, max: 500 }) +
      '</div>' +
      '<label class="check-chip" style="width:100%;justify-content:flex-start"><input type="checkbox" name="hideWeight"' + (patient.hideWeight ? " checked" : "") + ' style="width:20px;height:20px;accent-color:var(--brand)"> Esconder peso do paciente (mostrar só tendência)</label>' +
      '</form>';
    const foot = '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-patient" class="btn">' + (isNew ? "Cadastrar paciente" : "Salvar alterações") + '</button>';
    openModal(isNew ? "Novo paciente" : "Editar paciente", body, foot);
  }

  function openPlanForm(patientId) {
    if (!state.patients.length) { toast("Cadastre um paciente primeiro.", true); return; }
    const pid = patientId || (getPatient(ui.patientId) ? ui.patientId : state.patients[0].id);
    const p = getPatient(pid);
    const t = normalizedTarget(p && p.target);
    const body = '<form id="form-plan" data-form="plan">' +
      fieldHTML("patientId", "Paciente *", pid, { type: "select", options: state.patients.map(function (x) { return { value: x.id, label: x.name }; }) }) +
      fieldHTML("name", "Nome do plano *", "", { placeholder: "Ex.: Plano de emagrecimento — Fase 1", error: "Dê um nome ao plano." }) +
      '<div class="grid-2">' +
        fieldHTML("kcal", "Meta de calorias (kcal)", t.kcal, { type: "number", min: 0 }) +
        fieldHTML("p", "Meta de proteínas (g)", t.p, { type: "number", min: 0 }) +
        fieldHTML("c", "Meta de carboidratos (g)", t.c, { type: "number", min: 0 }) +
        fieldHTML("f", "Meta de gorduras (g)", t.f, { type: "number", min: 0 }) +
      '</div></form>';
    openModal("Novo plano alimentar", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-plan" class="btn">Criar plano</button>');
  }

  function openManagePlanModal(planId) {
    const plan = getPlan(planId);
    if (!plan) return;
    const body = '<div class="stack">' +
      '<div class="card card-flat"><div class="eyebrow">Renomear plano</div>' +
      '<form data-form="rename-plan" data-id="' + esc(plan.id) + '" style="margin-top:8px"><div class="row">' +
      '<input type="text" name="name" value="' + esc(plan.name) + '" aria-label="Nome do plano">' +
      '<button type="submit" class="btn btn-sm">Salvar</button></div></form></div>' +
      '<div class="card card-flat"><div class="eyebrow">Orientações para o paciente (saem no PDF)</div>' +
      '<form data-form="plan-guidance" data-id="' + esc(plan.id) + '" style="margin-top:8px">' +
      fieldHTML("guidance", "Orientações gerais", plan.guidance || "", { type: "textarea", placeholder: "Ex.: mastigar devagar, pesar 1x/semana..." }) +
      fieldHTML("waterGoal", "Meta de água", plan.waterGoal || "", { placeholder: "Ex.: 2,5 L/dia" }) +
      '<button type="submit" class="btn btn-sm">Salvar orientações</button></form></div>' +
      '<div class="card card-flat"><strong>Ações</strong><div class="row" style="margin-top:10px">' +
      '<button type="button" class="btn btn-soft" data-act="save-template" data-id="' + esc(plan.id) + '">' + icon("copy") + ' Salvar como modelo</button>' +
      '<button type="button" class="btn btn-soft" data-act="duplicate-plan" data-id="' + esc(plan.id) + '">' + icon("copy") + ' Duplicar plano</button>' +
      '<button type="button" class="btn btn-danger" data-act="delete-plan" data-id="' + esc(plan.id) + '">' + icon("trash") + ' Excluir plano</button>' +
      '</div></div></div>';
    openModal("Gerenciar plano", body, '<button type="button" class="btn btn-secondary" data-act="close-modal">Fechar</button>');
  }

  function openTargetModal(planId) {
    const plan = getPlan(planId);
    if (!plan) return;
    const t = normalizedTarget(plan.target);
    const body = '<form id="form-target" data-form="target" data-id="' + esc(plan.id) + '">' +
      '<div class="grid-2">' +
        fieldHTML("kcal", "Calorias (kcal)", t.kcal, { type: "number", min: 0 }) +
        fieldHTML("p", "Proteínas (g)", t.p, { type: "number", min: 0 }) +
        fieldHTML("c", "Carboidratos (g)", t.c, { type: "number", min: 0 }) +
        fieldHTML("f", "Gorduras (g)", t.f, { type: "number", min: 0 }) +
      '</div></form>';
    openModal("Meta do plano", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-target" class="btn">Salvar meta</button>');
  }

  function findMealItem(planId, mealId, itemId) {
    const plan = getPlan(planId);
    if (!plan) return null;
    const meal = allPlanMeals(plan).find(function (m) { return m.id === mealId; });
    if (!meal) return null;
    const item = (meal.items || []).find(function (i) { return i.id === itemId; });
    return item ? { plan: plan, meal: meal, item: item } : null;
  }
  function addItemWithAllergyCheck(plan, meal, food, grams) {
    function doAdd(flagged) {
      meal.items.push({ id: uid("ali"), foodId: food.id, grams: grams, flagged: !!flagged });
      saveState(); render(); toast(food.name + " adicionado(a) à refeição.");
    }
    const conflict = allergenConflict(food, getPatient(plan.patientId));
    if (conflict.length) {
      confirmAction("Alerta de alergia",
        food.name + " contém " + allergenLabelList(conflict) + ", que consta na ficha de " + patientName(plan.patientId) + ".",
        function () { doAdd(true); },
        { danger: true, okLabel: "Adicionar mesmo assim", extra: "O item será marcado com o aviso de alérgeno no plano." });
    } else doAdd(false);
  }
  function openFoodItemModal(planId, mealId, foodId) {
    const plan = getPlan(planId), food = FOOD_MAP[foodId];
    if (!plan || !food) return;
    const patient = getPatient(plan.patientId);
    const units = foodUnits(food);
    const conflict = allergenConflict(food, patient);
    const body =
      (conflict.length ? '<div class="alert-box" style="margin-bottom:14px">' + icon("alert") +
        '<div><strong>Alerta de alergia</strong><div>' + esc(food.name) + ' contém ' + esc(allergenLabelList(conflict)) +
        ' (ficha de ' + esc(patient ? patient.name : "") + '). Se confirmar, o item será marcado.</div></div></div>' : '') +
      '<form id="form-food-item" data-form="food-item" data-plan="' + esc(planId) + '" data-meal="' + esc(mealId) + '" data-food="' + esc(foodId) + '">' +
        '<div class="card card-flat"><strong>' + esc(food.name) + '</strong><div class="small muted">' +
          esc(food.category) + ' · ' + n(food.kcal, 0) + ' kcal / 100 g · P ' + n(food.p, 1) + 'g · C ' + n(food.c, 1) + 'g · G ' + n(food.fat, 1) + 'g</div>' +
          (microsText(food, 100) ? '<div class="small muted" style="margin-top:4px">Por 100 g: ' + esc(microsText(food, 100)) + '</div>' : '') + '</div>' +
        '<div class="grid-2" style="margin-top:14px">' +
          '<div class="field"><label for="fi-qty">Quantidade</label><input id="fi-qty" name="qty" type="number" min="0.25" step="0.25" value="1"></div>' +
          '<div class="field"><label for="fi-unit">Medida</label><select id="fi-unit" name="unit">' +
            units.map(function (u, i) { return '<option value="' + esc(u.label) + '" data-grams="' + u.grams + '"' + (i === 1 ? " selected" : "") + '>' + esc(u.label) + (u.label.indexOf("ml") >= 0 || u.label.indexOf("scoop") >= 0 ? '' : ' (' + u.grams + ' g)') + '</option>'; }).join("") +
          '</select></div>' +
        '</div>' +
        '<div class="field"><label for="fi-grams">' + (food.unit === "ml" ? "Total em ml (editável)" : (food.unit === "scoop" ? "Scoops (editável)" : "Total em gramas (editável)")) + '</label><input id="fi-grams" name="grams" type="number" min="' + (food.unit === "g" || !food.unit ? "1" : "0.25") + '" step="' + (food.unit === "g" || !food.unit ? "1" : "0.25") + '" value="' + (units[1] ? (food.unit === "ml" ? Math.round(units[1].grams / mlDensity(food)) : food.unit === "scoop" ? units[1].grams / scoopGrams(food) : units[1].grams) : 100) + '"></div>' +
        '<input type="hidden" id="fi-unit-kind" value="' + esc(food.unit || "g") + '">' +
        '<div id="fi-preview" class="small muted"></div>' +
      '</form>';
    const wrap = openModal("Adicionar alimento", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-food-item" class="btn">' + (conflict.length ? "Adicionar com alerta" : "Adicionar à refeição") + '</button>');
    const unitKind = food.unit || "g";
    function valToGrams(val) {
      const v = Number(val) || 0;
      if (unitKind === "ml") return v * mlDensity(food);
      if (unitKind === "scoop") return v * scoopGrams(food);
      return v;
    }
    function gramsToVal(g) {
      if (unitKind === "ml") return Math.round(g / mlDensity(food) * 10) / 10;
      if (unitKind === "scoop") return Math.round(g / scoopGrams(food) * 100) / 100;
      return Math.round(g);
    }
    function sync() {
      const qty = Number(wrap.querySelector("#fi-qty").value) || 0;
      const sel = wrap.querySelector("#fi-unit");
      const g = Number(sel.options[sel.selectedIndex].getAttribute("data-grams")) || 100;
      wrap.querySelector("#fi-grams").value = gramsToVal(qty * g);
      updatePreview();
    }
    function updatePreview() {
      const gm = valToGrams(wrap.querySelector("#fi-grams").value);
      wrap.querySelector("#fi-preview").textContent = qtyLabel(food, gm) + ' (' + n(gm, 0) + ' g) ≈ ' + bestMeasure(food, gm) + ' · ' + n(food.kcal * gm / 100, 0) + ' kcal';
      wrap._computedGrams = gm;
    }
    wrap.querySelector("#fi-qty").addEventListener("input", sync);
    wrap.querySelector("#fi-unit").addEventListener("change", sync);
    wrap.querySelector("#fi-grams").addEventListener("input", updatePreview);
    updatePreview();
  }

  function openAddFoodModal(planId, mealId) {
    ui.foodTab = "buscar";
    ui.foodSearch = "";
    ui.phraseText = "";
    ui.parsedItems = [];
    const plan = getPlan(planId);
    const meal = plan && allPlanMeals(plan).find(function (m) { return m.id === mealId; });
    if (!plan || !meal) return;
    ui.addFoodContext = { planId: planId, mealId: mealId };
    openModal("Adicionar alimento · " + meal.name,
      '<div id="add-food-body">' + addFoodBodyHTML(plan, meal) + '</div>',
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Fechar</button>');
    const inp = document.getElementById("food-search-input");
    if (inp) inp.focus();
  }
  function addFoodBodyHTML(plan, meal) {
    let s = '<div class="segmented" role="tablist" aria-label="Forma de adicionar">' +
      '<button type="button" role="tab" aria-selected="' + (ui.foodTab === "buscar") + '" data-act="food-tab" data-tab="buscar">Buscar no banco</button>' +
      '<button type="button" role="tab" aria-selected="' + (ui.foodTab === "frase") + '" data-act="food-tab" data-tab="frase">Frase livre / voz</button>' +
      '</div><div style="height:14px"></div>';
    if (ui.foodTab === "buscar") {
      s += '<div class="search-wrap">' + icon("search") + '<input type="search" id="food-search-input" data-live="food-search" value="' + esc(ui.foodSearch) + '" placeholder="Ex.: arroz, ovo, leite, banana" aria-label="Buscar alimento"></div>' +
        '<div class="food-source-tabs" role="group" aria-label="Fonte dos alimentos">' +
          [{ id: "local", label: "Meu banco" }, { id: "off", label: "Open Food Facts" }, { id: "usda", label: "USDA" }, { id: "tbca", label: "TBCA" }, { id: "taco", label: "TACO" }].map(function (source) {
            return '<button type="button" class="btn btn-sm ' + (ui.foodSource === source.id ? "btn-soft" : "btn-ghost") + '" data-act="food-source" data-source="' + source.id + '" aria-pressed="' + (ui.foodSource === source.id) + '">' + source.label + '</button>';
          }).join("") +
        '</div>' +
        (ui.foodSource === "usda" ? '<div class="field food-api-key"><label for="usda-api-key">Chave USDA (opcional)</label><input id="usda-api-key" type="password" autocomplete="off" data-live="usda-api-key" value="' + esc(ui.usdaApiKey || "") + '" placeholder="DEMO_KEY se deixar vazio"><div class="field-hint">A chave fica só nesta tela e não é salva no app.</div></div>' : '') +
        '<div class="row" style="margin:10px 0 4px;gap:8px"><button type="button" class="btn btn-sm btn-ghost" data-act="new-custom-food-from-plan">+ Alimento próprio</button>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-act="open-my-recipes">Minhas receitas</button>' +
        '<button type="button" class="btn btn-sm btn-ghost" data-act="barcode-food">Código de barras</button></div>' +
        '<div id="food-results">' + (ui.foodSource === "local" ? foodResultsHTML(ui.foodSearch) : foodSourceResultsHTML(ui.foodSearch)) + '</div>';
    } else {
      s += '<div class="field"><label for="phrase-input">Escreva ou dite uma frase</label>' +
        '<textarea id="phrase-input" placeholder="Ex.: 2 ovos, 1 fatia de pão integral e café com leite">' + esc(ui.phraseText || "") + '</textarea>' +
        '<div class="field-hint">Entende números e palavras como "uma", "duas" e "meia". Você confirma tudo antes de adicionar.</div></div>' +
        '<div class="row"><button type="button" class="btn btn-soft voice-btn' + (ui.recognition ? " recording" : "") + '" id="dictation-btn" data-act="dictate">' + icon("mic") + ' ' + (ui.recognition ? "Parar ditado" : "Ditar por voz") + '</button>' +
        '<button type="button" class="btn" data-act="interpret-phrase">' + icon("spark") + ' Interpretar frase</button></div>' +
        '<div id="phrase-preview" style="margin-top:14px">' + phrasePreviewHTML(plan) + '</div>';
    }
    return s;
  }
  function allFoods() { return (D.FOODS || []).concat((state && state.customFoods) || []); }
  function foodSourceLinkHTML(food) {
    let url = "";
    if (food.dataSource === "Open Food Facts" && food.sourceId) url = "https://world.openfoodfacts.org/product/" + encodeURIComponent(food.sourceId);
    else if (food.dataSource === "USDA FoodData Central" && /^\d+$/.test(String(food.sourceId || ""))) url = "https://fdc.nal.usda.gov/food-details/" + encodeURIComponent(food.sourceId) + "/nutrients";
    else if (food.dataSource === "TACO · NEPA/Unicamp") url = "https://nepa.unicamp.br/wp-content/uploads/sites/27/2023/10/taco_4_edicao_ampliada_e_revisada.pdf";
    return url ? ' · <a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Fonte</a>' : "";
  }
  function foodSourceResultsHTML(query) {
    const q = String(query || "").trim();
    if (ui.foodSource === "tbca" || ui.foodSource === "taco") {
      const source = ui.foodSource === "tbca"
        ? { name: "TBCA · USP/FoRC", url: "https://www.tbca.net.br/index.html", note: "A TBCA será aberta no site oficial. A composição não é copiada para o app sem permissão de redistribuição." }
        : { name: "TACO · NEPA/Unicamp", url: "https://nepa.unicamp.br/wp-content/uploads/sites/27/2023/10/taco_4_edicao_ampliada_e_revisada.pdf", note: "Consulte a tabela oficial; confira o estado de preparo e a porção comestível." };
      return '<div class="info-box"><div><strong>' + esc(source.name) + '</strong><div class="small" style="margin-top:5px">' + esc(source.note) + '</div>' +
        '<a class="btn btn-sm btn-soft" style="margin-top:10px" href="' + esc(source.url) + '" target="_blank" rel="noopener noreferrer">Abrir fonte oficial</a>' +
        (q ? '<div class="field-hint">Termo para buscar na fonte: “' + esc(q) + '”</div>' : '') +
        (ui.foodSource === "taco" ? '<div style="margin-top:12px"><label for="taco-csv-file" class="btn btn-sm btn-secondary" style="cursor:pointer">Importar TACO em CSV</label><input id="taco-csv-file" type="file" accept=".csv,text/csv" hidden><div class="field-hint">Exporte a planilha oficial como CSV UTF-8. Os alimentos importados ficam neste navegador.</div></div>' : '') +
        '</div></div>';
    }
    if (!q) return '<div class="small muted">Digite um alimento para buscar nesta fonte. O termo da busca será enviado ao serviço selecionado.</div>';
    if (ui.foodRemoteLoading && ui.foodRemoteQuery === q) return '<div class="small muted">Buscando na fonte selecionada…</div>';
    if (ui.foodRemoteError && ui.foodRemoteQuery === q) return '<div class="alert-box"><div>' + esc(ui.foodRemoteError) +
      ' <button type="button" class="btn btn-sm btn-soft" data-act="retry-food-source">Tentar de novo</button></div></div>' +
      '<div class="small muted" style="margin:10px 0 6px">Enquanto isso, resultados do teu banco local:</div>' + foodResultsHTML(q);
    if (ui.foodRemoteQuery !== q) return '<div class="small muted">Preparando busca…</div>';
    if (!ui.foodRemoteResults.length) return '<div class="small muted">Nenhum alimento com composição suficiente foi encontrado.</div>';
    return '<div class="list food-remote-results">' + ui.foodRemoteResults.map(function (f, index) {
      return '<div class="list-item"><div class="item-main"><div class="item-title">' + esc(f.name) + '</div>' +
        '<div class="item-sub">' + esc(f.category || f.dataSource) + ' · ' + n(f.kcal, 0) + ' kcal/100g · P ' + n(f.p, 1) + 'g · C ' + n(f.c, 1) + 'g · G ' + n(f.fat, 1) + 'g' +
        (f.brand ? ' · ' + esc(f.brand) : '') + '</div></div>' +
        '<button type="button" class="btn btn-sm btn-soft" data-act="choose-remote-food" data-index="' + index + '">Usar</button></div>';
    }).join("") + '</div><div class="small muted" style="margin-top:8px">' +
      (ui.foodSource === "off" ? 'Open Food Facts é colaborativo: confira rótulo, país e data antes de usar.' : 'Valores USDA são por 100 g; confira a descrição e o tipo de alimento.') +
      '</div>';
  }
  function normalizeRemoteFood(food) {
    return Object.assign({
      unit: "g", portions: [{ label: "100 g", grams: 100 }], allergens: [], aliases: [],
      mlDensity: 1, scoopGrams: 30, custom: true
    }, food);
  }
  function nutrientNumber(value) {
    return value == null || String(value).trim() === "" ? NaN : Number(value);
  }
  function mapOffProduct(product) {
    if (!product) return null;
    const nutrients = product.nutriments || {};
    const kcal = nutrientNumber(nutrients["energy-kcal_100g"]);
    const energyKj = nutrientNumber(nutrients.energy_100g);
    const fallbackKcal = energyKj / 4.184;
    const p = nutrientNumber(nutrients.proteins_100g), c = nutrientNumber(nutrients.carbohydrates_100g), fat = nutrientNumber(nutrients.fat_100g);
    const productName = product.product_name_pt || product.product_name || product.product_name_en;
    if (!product.code || !productName || !isFinite(p) || !isFinite(c) || !isFinite(fat) || (!isFinite(kcal) && !isFinite(fallbackKcal))) return null;
    const allergenText = norm((product.allergens_tags || []).join(" "));
    const allergenMap = [
      ["leite", ["milk", "leite", "lactose"]], ["ovo", ["egg", "ovo"]],
      ["glúten", ["gluten", "gluten cereals", "trigo", "wheat"]],
      ["amendoim", ["peanut", "amendoim"]], ["castanhas", ["nuts", "tree nuts", "castanha"]],
      ["soja", ["soy", "soja"]], ["peixe", ["fish", "peixe"]],
      ["frutos do mar", ["crustaceans", "molluscs", "shellfish", "crustaceo", "molusco"]]
    ];
    const allergens = allergenMap.filter(function (entry) {
      return entry[1].some(function (term) { return allergenText.includes(norm(term)); });
    }).map(function (entry) { return entry[0]; });
    return normalizeRemoteFood({
      id: "food_off_" + String(product.code || "").replace(/[^a-zA-Z0-9_-]/g, ""),
      name: productName,
      brand: Array.isArray(product.brands) ? product.brands.join(", ") : (product.brands || ""),
      category: "Open Food Facts",
      dataSource: "Open Food Facts",
      sourceId: String(product.code || ""),
      sourceUrl: "https://world.openfoodfacts.org/product/" + encodeURIComponent(product.code),
      kcal: isFinite(kcal) ? kcal : fallbackKcal,
      p: p, c: c, fat: fat, allergens: allergens
    });
  }
  // Open Food Facts: o endpoint antigo cgi/search.pl devolve 503 com frequência.
  // Busca textual vai para o Search-a-licious; 429/5xx e falha de rede têm
  // retry com backoff, e o legado entra só como último recurso (1 tentativa).
  function offFetchJSON(url, attempts) {
    attempts = attempts || 3;
    function attempt(left) {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(function () { controller.abort(); }, 9000) : null;
      return fetch(url, { headers: { Accept: "application/json" }, signal: controller ? controller.signal : undefined })
        .then(function (response) {
          if (timer) clearTimeout(timer);
          if (response.ok) return response.json();
          const retryable = [429, 502, 503, 504].indexOf(response.status) >= 0;
          if (retryable && left > 1) {
            const retryAfter = Number(response.headers && response.headers.get && response.headers.get("Retry-After"));
            const wait = isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 4000) : (attempts - left + 1) * 700;
            return new Promise(function (resolve) { setTimeout(resolve, wait); }).then(function () { return attempt(left - 1); });
          }
          const err = new Error("Open Food Facts indisponível agora (" + response.status + ").");
          err.status = response.status;
          throw err;
        })
        .catch(function (error) {
          if (timer) clearTimeout(timer);
          if (error && error.status) throw error;
          if (left > 1) {
            return new Promise(function (resolve) { setTimeout(resolve, (attempts - left + 1) * 700); })
              .then(function () { return attempt(left - 1); });
          }
          throw new Error("Sem conexão com o Open Food Facts. Confira a internet e tente de novo.");
        });
    }
    return attempt(attempts);
  }
  function searchOpenFoodFacts(query) {
    const fields = "code,product_name,product_name_pt,product_name_en,brands,categories,quantity,nutriments,allergens_tags";
    const params = new URLSearchParams({ q: query, langs: "pt,en", page_size: "20", fields: fields });
    return offFetchJSON("https://search.openfoodfacts.org/search?" + params.toString())
      .then(function (data) {
        return ((data && (data.hits || data.products)) || []).map(mapOffProduct).filter(Boolean);
      })
      .catch(function (primaryError) {
        const legacy = new URLSearchParams({
          search_terms: query, search_simple: "1", action: "process",
          fields: fields, page_size: "20", json: "1"
        });
        return offFetchJSON("https://world.openfoodfacts.org/cgi/search.pl?" + legacy.toString(), 1)
          .then(function (data) {
            return ((data && data.products) || []).map(mapOffProduct).filter(Boolean);
          })
          .catch(function () { throw primaryError; });
      });
  }
  function lookupBarcode(code) {
    const clean = String(code || "").replace(/\D/g, "");
    if (clean.length < 8 || clean.length > 14) { toast("Código inválido: digite o EAN com 8 a 14 números.", true); return; }
    toast("Buscando código " + clean + " no Open Food Facts…");
    const fields = "code,product_name,product_name_pt,product_name_en,brands,categories,quantity,nutriments,allergens_tags";
    offFetchJSON("https://world.openfoodfacts.org/api/v2/product/" + encodeURIComponent(clean) + ".json?fields=" + fields)
      .then(function (data) {
        const food = data && data.product ? mapOffProduct(Object.assign({ code: clean }, data.product)) : null;
        if (!food) { toast("Produto não encontrado ou sem macros no Open Food Facts. Cadastre como alimento próprio conferindo o rótulo.", true); return; }
        ui.foodRemoteResults = [food];
        persistRemoteFood(0);
      })
      .catch(function (e) {
        toast(e && e.status === 404
          ? "Produto não encontrado no Open Food Facts. Cadastre como alimento próprio conferindo o rótulo."
          : (e.message || "Não foi possível consultar o código de barras."), true);
      });
  }
  function openBarcodeModal() {
    const body = '<form id="form-barcode" data-form="barcode">' +
      fieldHTML("code", "Código de barras (EAN)", "", { type: "tel", placeholder: "Ex.: 7891000100103", hint: "Digite os números abaixo das barras. A busca usa o Open Food Facts: confira o rótulo antes de usar." }) +
      '<div id="barcode-cam"></div></form>';
    const wrap = openModal("Código de barras", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="button" class="btn btn-soft" data-act="barcode-camera">Usar câmera</button>' +
      '<button type="submit" form="form-barcode" class="btn">Buscar produto</button>');
    wrap._barcodeWrap = wrap;
  }
  function startBarcodeCamera() {
    const host = document.getElementById("barcode-cam");
    if (!host) return;
    if (!("BarcodeDetector" in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      host.innerHTML = '<div class="info-box" style="margin-top:10px"><div>Este navegador não lê código de barras pela câmera. Digite o EAN acima.</div></div>';
      return;
    }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then(function (stream) {
      host.innerHTML = '<video id="barcode-video" autoplay playsinline style="width:100%;border-radius:14px;margin-top:10px"></video><div class="field-hint">Aponte para o código de barras do produto.</div>';
      const video = document.getElementById("barcode-video");
      video.srcObject = stream;
      const detector = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
      let stopped = false;
      function stop() { stopped = true; stream.getTracks().forEach(function (t) { t.stop(); }); }
      host._stopBarcode = stop;
      (function scan() {
        if (stopped || !document.getElementById("barcode-video")) { stop(); return; }
        detector.detect(video).then(function (codes) {
          if (codes && codes.length && codes[0].rawValue) {
            const code = codes[0].rawValue;
            stop(); closeModal(); lookupBarcode(code); return;
          }
          setTimeout(scan, 350);
        }).catch(function () { setTimeout(scan, 600); });
      })();
    }).catch(function () {
      host.innerHTML = '<div class="alert-box" style="margin-top:10px"><div>Sem acesso à câmera. Digite o EAN acima.</div></div>';
    });
  }
  function searchUSDA(query) {
    const params = new URLSearchParams({
      query: query, pageSize: "20", dataType: "Foundation,SR Legacy,Survey (FNDDS)",
      api_key: ui.usdaApiKey.trim() || "DEMO_KEY"
    });
    return fetch("https://api.nal.usda.gov/fdc/v1/foods/search?" + params.toString(), { headers: { Accept: "application/json" } })
      .then(function (response) {
        if (!response.ok) throw new Error("USDA respondeu com erro (" + response.status + "). Verifique a chave e tente novamente.");
        return response.json();
      }).then(function (data) {
        const nutrientIds = { energy: 1008, protein: 1003, carbs: 1005, fat: 1004 };
        return (data.foods || []).map(function (item) {
          const values = {};
          (item.foodNutrients || []).forEach(function (nutrient) {
            const id = Number(nutrient.nutrientId || (nutrient.nutrient && nutrient.nutrient.id));
            const value = nutrientNumber(nutrient.value);
            Object.keys(nutrientIds).forEach(function (key) { if (id === nutrientIds[key] && isFinite(value)) values[key] = value; });
          });
          if (!item.description || !isFinite(values.energy) || !isFinite(values.protein) || !isFinite(values.carbs) || !isFinite(values.fat)) return null;
          return normalizeRemoteFood({
            id: "food_usda_" + String(item.fdcId),
            name: item.description,
            category: item.foodCategory || item.dataType || "USDA FoodData Central",
            dataSource: "USDA FoodData Central",
            sourceId: String(item.fdcId),
            sourceUrl: "https://fdc.nal.usda.gov/food-details/" + encodeURIComponent(item.fdcId) + "/nutrients",
            kcal: values.energy, p: values.protein, c: values.carbs, fat: values.fat
          });
        }).filter(Boolean);
      });
  }
  function searchFoodSource(query) {
    const q = String(query || "").trim();
    const token = ++ui.foodRequestToken;
    ui.foodRemoteQuery = q;
    ui.foodRemoteLoading = true;
    ui.foodRemoteError = "";
    ui.foodRemoteResults = [];
    const box = document.getElementById("food-results");
    if (box) box.innerHTML = foodSourceResultsHTML(q);
    const lookup = ui.foodSource === "off" ? searchOpenFoodFacts(q) : searchUSDA(q);
    lookup.then(function (results) {
      if (token !== ui.foodRequestToken || ui.foodSource === "tbca" || ui.foodSource === "taco") return;
      ui.foodRemoteResults = results;
      ui.foodRemoteLoading = false;
      const resultsBox = document.getElementById("food-results");
      if (resultsBox) resultsBox.innerHTML = foodSourceResultsHTML(q);
    }).catch(function (error) {
      if (token !== ui.foodRequestToken) return;
      ui.foodRemoteLoading = false;
      ui.foodRemoteError = error && error.message ? error.message : "Não foi possível consultar a fonte online.";
      const resultsBox = document.getElementById("food-results");
      if (resultsBox) resultsBox.innerHTML = foodSourceResultsHTML(q);
    });
  }
  function persistRemoteFood(index) {
    const food = ui.foodRemoteResults[Number(index)];
    if (!food || !food.id || !food.name) { toast("Resultado da busca não está disponível. Busque novamente.", true); return; }
    state.customFoods = state.customFoods || [];
    let saved = state.customFoods.find(function (item) { return item.id === food.id; });
    if (!saved) {
      saved = Object.assign({}, food);
      delete saved.custom;
      state.customFoods.push(saved);
    }
    rebuildFoodMap();
    saveState();
    const ctx = ui.addFoodContext;
    if (ctx) openFoodItemModal(ctx.planId, ctx.mealId, saved.id);
  }
  function parseFoodCSV(text) {
    const firstLine = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/)[0] || "";
    const delimiters = [";", "\t", ","];
    const delimiter = delimiters.sort(function (a, b) {
      return firstLine.split(b).length - firstLine.split(a).length;
    })[0];
    const rows = [];
    let row = [], cell = "", quoted = false;
    const input = String(text || "").replace(/^\uFEFF/, "");
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      if (ch === '"' && quoted && input[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = !quoted;
      else if (ch === delimiter && !quoted) { row.push(cell); cell = ""; }
      else if ((ch === "\n" || ch === "\r") && !quoted) {
        if (ch === "\r" && input[i + 1] === "\n") i++;
        row.push(cell); cell = "";
        if (row.some(function (value) { return String(value).trim(); })) rows.push(row);
        row = [];
      } else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function importTacoCSV(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      const rows = parseFoodCSV(String(reader.result || ""));
      function headerKey(value) { return norm(value).replace(/[^a-z0-9]/g, ""); }
      function findHeaderIndex(headers, test) { return headers.findIndex(function (header) { return test(headerKey(header)); }); }
      const headerRowIndex = rows.findIndex(function (row) {
        const headers = row.map(headerKey);
        return findHeaderIndex(headers, function (h) { return h.includes("descricao") || h === "nome" || (h.includes("alimento") && !h.includes("numero") && !h.includes("codigo")); }) >= 0 &&
          findHeaderIndex(headers, function (h) { return h.includes("energia") && h.includes("kcal"); }) >= 0 &&
          findHeaderIndex(headers, function (h) { return h.includes("proteina"); }) >= 0 &&
          findHeaderIndex(headers, function (h) { return h.includes("carboidrato"); }) >= 0 &&
          findHeaderIndex(headers, function (h) { return h.includes("lipideo") || h.includes("gordura"); }) >= 0;
      });
      if (headerRowIndex < 0) { toast("Não encontrei as colunas de descrição, energia (kcal), proteína, carboidrato e lipídeos no CSV.", true); return; }
      const headers = rows[headerRowIndex].map(headerKey);
      const columns = {
        // "Descrição dos alimentos" antes de qualquer "alimento":
        // "Número do Alimento" NÃO é nome (foi o bug dos nomes numéricos).
        name: (function () {
          let idx = findHeaderIndex(headers, function (h) { return h.includes("descricao"); });
          if (idx < 0) idx = findHeaderIndex(headers, function (h) { return h === "nome" || h.includes("nomedoalimento"); });
          if (idx < 0) idx = findHeaderIndex(headers, function (h) { return h.includes("alimento") && !h.includes("numero") && !h.includes("codigo"); });
          return idx;
        })(),
        number: findHeaderIndex(headers, function (h) { return h.includes("numero") || h.includes("codigo"); }),
        group: findHeaderIndex(headers, function (h) { return h === "grupo" || h.includes("grupoalimentar"); }),
        kcal: findHeaderIndex(headers, function (h) { return h.includes("energia") && h.includes("kcal"); }),
        p: findHeaderIndex(headers, function (h) { return h.includes("proteina"); }),
        c: findHeaderIndex(headers, function (h) { return h.includes("carboidrato"); }),
        fat: findHeaderIndex(headers, function (h) { return h.includes("lipideo") || h.includes("gordura"); })
      };
      function numeric(value) {
        const cleaned = String(value || "").trim().replace(/\s/g, "");
        if (/^(tr|traco)$/i.test(norm(cleaned))) return 0;
        if (!cleaned || /^(na|nd|[-—])$/i.test(norm(cleaned))) return null;
        const normalized = cleaned.includes(",") && cleaned.includes(".")
          ? cleaned.replace(/\./g, "").replace(",", ".")
          : cleaned.replace(",", ".");
        const result = Number(normalized);
        return isFinite(result) ? result : null;
      }
      const foods = rows.slice(headerRowIndex + 1).map(function (row, index) {
        const name = String(row[columns.name] || "").trim();
        const kcal = numeric(row[columns.kcal]), p = numeric(row[columns.p]), c = numeric(row[columns.c]), fat = numeric(row[columns.fat]);
        if (!name || /^\d+$/.test(name) || kcal == null || p == null || c == null || fat == null) return null;
        const tacoNumber = columns.number >= 0 ? String(row[columns.number] || "").trim() : "";
        const group = columns.group >= 0 ? String(row[columns.group] || "").trim() : "";
        const idSuffix = /^\d+$/.test(tacoNumber) ? tacoNumber : (headerRowIndex + index + 1) + "_" + name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40);
        return normalizeRemoteFood({
          id: "food_taco_" + idSuffix,
          name: name,
          category: group || "TACO · NEPA/Unicamp",
          dataSource: "TACO · NEPA/Unicamp",
          sourceId: idSuffix,
          sourceUrl: "https://nepa.unicamp.br/wp-content/uploads/sites/27/2023/10/taco_4_edicao_ampliada_e_revisada.pdf",
          kcal: kcal, p: p, c: c, fat: fat
        });
      }).filter(Boolean);
      if (!foods.length) { toast("O CSV foi lido, mas não encontrei linhas completas com macros numéricos.", true); return; }
      state.customFoods = state.customFoods || [];
      // Reimportar substitui a leva TACO anterior (inclusive a quebrada,
      // com nomes numéricos), reaproveitando o id antigo de cada número
      // para não quebrar planos que já apontam para ele.
      const oldIdByNumber = {};
      state.customFoods.forEach(function (food) {
        if (food.dataSource !== "TACO · NEPA/Unicamp") return;
        const num = /^\d+$/.test(String(food.name || "").trim()) ? String(food.name).trim()
          : (/^\d+$/.test(String(food.sourceId || "")) ? String(food.sourceId) : "");
        if (num && !oldIdByNumber[num]) oldIdByNumber[num] = food.id;
      });
      foods.forEach(function (food) {
        if (/^\d+$/.test(String(food.sourceId || "")) && oldIdByNumber[food.sourceId]) food.id = oldIdByNumber[food.sourceId];
      });
      const fresh = foods;
      state.customFoods = state.customFoods.filter(function (food) { return food.dataSource !== "TACO · NEPA/Unicamp"; }).concat(fresh);
      rebuildFoodMap(); saveState();
      ui.foodSource = "local";
      ui.foodRemoteResults = []; ui.foodRemoteQuery = ""; ui.foodRemoteError = "";
      refreshAddFoodBody();
      toast(fresh.length + " alimento(s) TACO importado(s) para este navegador.");
    };
    reader.onerror = function () { toast("Não foi possível ler esse arquivo CSV.", true); };
    reader.readAsText(file, "UTF-8");
  }
  function foodResultsHTML(query) {
    const q = norm(query);
    const matches = allFoods().filter(function (f) {
      if (!q) return true;
      return norm(f.name).includes(q) || (f.aliases || []).some(function (a) { return norm(a).includes(q); }) || norm(f.category).includes(q);
    }).sort(function (a, b) { return (b.custom ? 1 : 0) - (a.custom ? 1 : 0); }).slice(0, 30);
    if (!matches.length) return emptyState("Nenhum alimento encontrado", "Tente outro termo, cadastre em Mais → Alimentos e receitas, ou use \"Frase livre\".", "", "");
    return '<div class="list" style="max-height:44vh;overflow-y:auto">' + matches.map(function (f) {
      const conflict = allergenConflict(f, getPatient(ui.addFoodContext ? getPlan(ui.addFoodContext.planId).patientId : null));
      const unitLabel = f.unit === "ml" ? "100 ml" : (f.unit === "scoop" ? "1 scoop (" + scoopGrams(f) + "g)" : "100g");
      return '<div class="list-item"><div class="item-main"><div class="item-title">' + esc(f.name) +
        (f.custom ? ' <span class="badge badge-brand">meu</span>' : '') +
        (f.dataSource ? ' <span class="badge badge-brand">' + esc(f.dataSource) + '</span>' : '') +
        (conflict.length ? ' <span class="badge badge-danger">' + icon("alert") + ' ' + esc(allergenLabelList(conflict)) + '</span>' : '') + '</div>' +
        '<div class="item-sub">' + esc(f.category) + ' · ' + n(f.kcal, 0) + ' kcal/' + unitLabel + ' · ' + esc((f.portions || []).map(function (u) { return u.label; }).slice(0, 2).join(", ")) + foodSourceLinkHTML(f) + '</div></div>' +
        '<button type="button" class="btn btn-sm btn-soft" data-act="pick-food" data-food="' + esc(f.id) + '">Escolher</button></div>';
    }).join("") + '</div>';
  }

  const NUMBER_WORDS = {
    "um": 1, "uma": 1, "uns": 1, "umas": 1, "dois": 2, "duas": 2, "tres": 3, "quatro": 4,
    "cinco": 5, "seis": 6, "sete": 7, "oito": 8, "nove": 9, "dez": 10,
    "meio": 0.5, "meia": 0.5, "um quarto": 0.25, "tres quartos": 0.75
  };
  let FOOD_TERMS_CACHE = null;
  function getFoodTerms() {
    if (FOOD_TERMS_CACHE) return FOOD_TERMS_CACHE;
    const terms = [];
    allFoods().forEach(function (f) {
      [f.name].concat(f.aliases || []).forEach(function (t) {
        const nt = norm(t);
        if (nt) terms.push({ term: nt, food: f });
      });
    });
    FOOD_TERMS_CACHE = terms.sort(function (a, b) { return b.term.length - a.term.length; });
    return FOOD_TERMS_CACHE;
  }
  function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  function parseQuantity(str) {
    const s = norm(str);
    if (s.includes("meia") || s.includes("meio")) return 0.5;
    if (s.includes("um quarto") || s.includes("1/4")) return 0.25;
    if (s.includes("tres quartos") || s.includes("3/4")) return 0.75;
    const frac = s.match(/(\d+)\s*\/\s*(\d+)/);
    if (frac) return Number(frac[1]) / Number(frac[2]);
    const dig = s.match(/\d+(?:[.,]\d+)?/);
    if (dig) return Number(dig[0].replace(",", "."));
    const words = Object.keys(NUMBER_WORDS).sort(function (a, b) { return b.length - a.length; });
    for (let i = 0; i < words.length; i++) {
      if (new RegExp("(^|\\s)" + escapeRegExp(words[i]) + "(\\s|$)").test(s)) return NUMBER_WORDS[words[i]];
    }
    return 1;
  }
  function parsePhrase(phrase) {
    const clean = String(phrase || "").replace(/\s*[,;+]\s*|\s+e\s+|\s+com\s+/gi, "|").replace(/\s*\n\s*/g, "|");
    const segments = clean.split("|").map(function (s) { return s.trim(); }).filter(Boolean);
    const out = [];
    segments.forEach(function (seg) {
      const ns = norm(seg);
      let found = null;
      const termsList = getFoodTerms();
      for (let i = 0; i < termsList.length; i++) {
        const t = termsList[i].term;
        const rx = new RegExp("(^|\\s)" + escapeRegExp(t) + "s?(\\s|$)");
        const m = ns.match(rx);
        if (m) { found = { food: termsList[i].food, start: m.index + m[1].length, end: m.index + m[1].length + t.length + (ns[m.index + m[1].length + t.length] === "s" ? 1 : 0) }; break; }
      }
      if (!found) return;
      const prefix = ns.slice(0, found.start) + " " + ns.slice(found.end);
      const qty = parseQuantity(prefix);
      let grams = 0;
      if (/\b(\d+(?:[.,]\d+)?\s*(g|gramas?))\b/.test(prefix)) grams = qty;
      else if (/\b(\d+(?:[.,]\d+)?\s*(ml|mililitros?))\b/.test(prefix)) grams = qty * mlDensity(found.food);
      else {
        let portion = (found.food.portions && found.food.portions[0]) || { grams: 100, label: "porção" };
        const units = (found.food.portions || []).slice().sort(function (a, b) { return b.label.length - a.label.length; });
        for (let i = 0; i < units.length; i++) {
          if (prefix.includes(norm(units[i].label))) { portion = units[i]; break; }
        }
        if (prefix.includes("colher de sopa")) portion = { label: "colher de sopa", grams: 15 };
        else if (prefix.includes("colher de cha")) portion = { label: "colher de chá", grams: 5 };
        else if (prefix.includes("xicara")) portion = { label: "xícara", grams: 150 };
        grams = Math.round(qty * portion.grams);
      }
      if (grams > 0) out.push({ foodId: found.food.id, grams: grams, qty: qty });
    });
    return out;
  }
  function parseDoc(text) {
    const meals = [], unknown = [];
    let cur = null;
    String(text || "").split(/\n/).forEach(function (raw) {
      const line = raw.trim();
      if (!line) return;
      const head = line.match(/^#+\s*(.+)$/) || line.match(/^(.{2,40}):$/);
      if (head) { cur = { name: head[1].trim(), items: [] }; meals.push(cur); return; }
      if (!cur) { cur = { name: "Refeição 1", items: [] }; meals.push(cur); }
      const parsed = parsePhrase(line);
      if (!parsed.length) unknown.push(line);
      parsed.forEach(function (p) { cur.items.push({ foodId: p.foodId, grams: p.grams }); });
    });
    return { meals: meals.filter(function (m) { return m.items.length; }), unknown: unknown };
  }
  function docPreviewHTML(text) {
    const r = parseDoc(text);
    if (!r.meals.length) return "Nenhum alimento reconhecido ainda." + (r.unknown.length ? " Não entendi: " + esc(r.unknown.join("; ")) : "");
    let kcal = 0, p = 0, c = 0, fat = 0;
    const lines = r.meals.map(function (m) {
      const mt = sumMacros(m.items); kcal += mt.kcal; p += mt.p; c += mt.c; fat += mt.fat;
      return "<strong>" + esc(m.name) + "</strong> " + n(mt.kcal,0) + " kcal";
    });
    return lines.join(" · ") + "<br><strong>Total " + n(kcal,0) + " kcal · P " + n(p,0) + "g C " + n(c,0) + "g G " + n(fat,0) + "g</strong>" +
      (r.unknown.length ? '<br><span class="target-over">Não entendi: ' + esc(r.unknown.join("; ")) + "</span>" : "");
  }
  function phrasePreviewHTML(plan) {
    if (!ui.parsedItems || !ui.parsedItems.length) return '<div class="small muted">Escreva ou dite a frase e toque em "Interpretar frase". Nada é adicionado sem sua confirmação.</div>';
    const patient = plan ? getPatient(plan.patientId) : null;
    const conflicts = [];
    let html = '<div class="card card-flat"><div class="eyebrow" style="margin-bottom:6px">Entendido (' + ui.parsedItems.length + ')</div>' +
      '<div class="small muted" style="margin-bottom:8px">Confira e ajuste as gramas antes de adicionar:</div>';
    ui.parsedItems.forEach(function (p, idx) {
      const f = FOOD_MAP[p.foodId];
      if (!f) return;
      const c = allergenConflict(f, patient);
      if (c.length) conflicts.push(f.name + " (" + allergenLabelList(c) + ")");
      html += '<div class="list-item" style="padding:9px 0"><div class="item-main"><div class="item-title">' + esc(f.name) +
        (c.length ? ' <span class="badge badge-danger">' + icon("alert") + ' Alérgeno</span>' : '') + '</div>' +
        '<div class="item-sub">' + esc(bestMeasure(f, p.grams)) + ' · ' + n(f.kcal * p.grams / 100, 0) + ' kcal</div></div>' +
        '<div style="width:92px;flex:none"><input type="number" min="1" step="1" value="' + p.grams + '" data-parse-grams="' + idx + '" aria-label="Gramas de ' + esc(f.name) + '" style="min-height:40px;padding:6px 8px"></div></div>';
    });
    html += '</div>';
    if (conflicts.length) {
      html += '<div class="alert-box" style="margin-top:10px">' + icon("alert") +
        '<div><strong>Alerta de alergia antes de confirmar</strong><div>' + esc(conflicts.join("; ")) + ' consta na ficha do paciente. Se adicionar, os itens serão marcados.</div></div></div>';
    }
    const anyConflict = conflicts.length > 0;
    html += '<div class="row" style="margin-top:12px"><button type="button" class="btn btn-soft" data-act="clear-parsed">Limpar</button>' +
      '<button type="button" class="btn' + (anyConflict ? " btn-danger" : "") + '" data-act="confirm-parsed">' + icon("check") + ' ' +
      (anyConflict ? "Adicionar com alerta" : "Adicionar à refeição") + '</button></div>';
    return html;
  }
  function startDictation() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast("Ditado por voz não disponível neste navegador. Você pode digitar a frase normalmente.", true); return; }
    if (ui.recognition) {
      try { ui.recognition.stop(); } catch (e) {}
      ui.recognition = null;
      refreshAddFoodBody();
      return;
    }
    const rec = new SR();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onstart = function () { ui.recognition = rec; refreshAddFoodBody(); toast("Ouvindo... fale a frase agora."); };
    rec.onresult = function (e) {
      const txt = e.results[0][0].transcript;
      const ta = document.getElementById("phrase-input");
      if (ta) {
        ui.phraseText = (ta.value ? ta.value.trim() + ", " : "") + txt;
        ta.value = ui.phraseText;
      }
    };
    rec.onerror = function (e) { toast("Não foi possível reconhecer a voz: " + (e.error || "erro") + ". Você pode digitar.", true); };
    rec.onend = function () { ui.recognition = null; refreshAddFoodBody(); };
    try { rec.start(); } catch (e) { toast("Não foi possível iniciar o ditado neste navegador.", true); }
  }
  function refreshAddFoodBody() {
    const box = document.getElementById("add-food-body");
    if (!box || !ui.addFoodContext) return;
    const plan = getPlan(ui.addFoodContext.planId);
    const meal = plan && allPlanMeals(plan).find(function (m) { return m.id === ui.addFoodContext.mealId; });
    if (!plan || !meal) return;
    box.innerHTML = addFoodBodyHTML(plan, meal);
  }

  function openEditItemModal(planId, mealId, itemId) {
    const found = findMealItem(planId, mealId, itemId);
    if (!found) return;
    const f = FOOD_MAP[found.item.foodId];
    if (!f) return;
    const units = foodUnits(f);
    const body = '<form id="form-edit-item" data-form="edit-item" data-plan="' + esc(planId) + '" data-meal="' + esc(mealId) + '" data-item="' + esc(itemId) + '">' +
      '<div class="card card-flat"><strong>' + esc(f.name) + '</strong><div class="small muted">' + n(f.kcal, 0) + ' kcal / 100 g</div></div>' +
      '<div class="grid-2" style="margin-top:14px">' +
        '<div class="field"><label for="ei-qty">Quantidade</label><input id="ei-qty" name="qty" type="number" min="0.25" step="0.25" value="1"></div>' +
        '<div class="field"><label for="ei-unit">Medida</label><select id="ei-unit" name="unit">' +
          units.map(function (u) {
            const q = u.grams ? found.item.grams / u.grams : 1;
            return '<option value="' + esc(u.label) + '" data-grams="' + u.grams + '"' + (Math.abs(q - Math.round(q * 4) / 4) < 0.05 ? " selected" : "") + '>' + esc(u.label) + ' (' + u.grams + ' g)</option>';
          }).join("") + '</select></div>' +
      '</div>' +
      '<div class="field"><label for="ei-grams">Total em gramas</label><input id="ei-grams" name="grams" type="number" min="1" step="1" value="' + found.item.grams + '"></div>' +
      '<div id="ei-preview" class="small muted"></div></form>';
    const wrap = openModal("Editar quantidade", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-edit-item" class="btn">Salvar</button>');
    function sync() {
      const sel = wrap.querySelector("#ei-unit");
      const g = Number(sel.options[sel.selectedIndex].getAttribute("data-grams")) || 100;
      wrap.querySelector("#ei-grams").value = Math.round((Number(wrap.querySelector("#ei-qty").value) || 0) * g);
      preview();
    }
    function preview() {
      const gm = Number(wrap.querySelector("#ei-grams").value) || 0;
      wrap.querySelector("#ei-preview").textContent = n(gm, 0) + ' g ≈ ' + bestMeasure(f, gm) + ' · ' + n(f.kcal * gm / 100, 0) + ' kcal';
    }
    wrap.querySelector("#ei-qty").addEventListener("input", sync);
    wrap.querySelector("#ei-unit").addEventListener("change", sync);
    wrap.querySelector("#ei-grams").addEventListener("input", preview);
    preview();
  }

  function openSwapModal(planId, mealId, itemId) {
    const found = findMealItem(planId, mealId, itemId);
    if (!found) return;
    const orig = FOOD_MAP[found.item.foodId];
    if (!orig) return;
    const patient = getPatient(found.plan.patientId);
    const cands = D.FOODS.filter(function (f) {
      return f.id !== orig.id && f.category === orig.category && orig.kcal > 0 &&
        Math.abs(f.kcal - orig.kcal) / orig.kcal <= 0.4;
    }).sort(function (a, b) { return Math.abs(a.kcal - orig.kcal) - Math.abs(b.kcal - orig.kcal); }).slice(0, 8);
    if (!cands.length) { toast("Não encontrei substitutos parecidos nesta categoria.", true); return; }
    const body = '<div class="info-box" style="margin-bottom:12px">' + icon("info") +
      '<div>Trocando <strong>' + esc(orig.name) + '</strong> (' + n(found.item.grams, 0) + ' g, ' + n(orig.kcal * found.item.grams / 100, 0) +
      ' kcal) por alimentos da mesma categoria com calorias parecidas. A quantidade equivalente já está calculada.</div></div>' +
      cands.map(function (c) {
        const gm = Math.max(5, Math.round(found.item.grams * orig.kcal / c.kcal / 5) * 5);
        const conf = allergenConflict(c, patient);
        return '<div class="card card-flat" style="margin-bottom:8px"><div class="row-between">' +
          '<div><strong>' + esc(c.name) + '</strong>' +
          (conf.length ? ' <span class="badge badge-danger">' + icon("alert") + ' ' + esc(allergenLabelList(conf)) + '</span>' : '') +
          '<div class="small muted">' + n(gm, 0) + ' g ≈ ' + esc(bestMeasure(c, gm)) + ' · ' + n(c.kcal * gm / 100, 0) + ' kcal</div></div>' +
          '<button type="button" class="btn btn-sm btn-soft" data-act="apply-swap" data-plan="' + esc(planId) + '" data-meal="' + esc(mealId) + '" data-item="' + esc(itemId) + '" data-food="' + esc(c.id) + '" data-grams="' + gm + '">Trocar</button>' +
          '</div></div>';
      }).join("");
    openModal("Troca equivalente", body, '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>');
  }

  // ---------- Segurança: PIN local e backup criptografado ----------
  const PIN_KEY = "nutri_em_maos_pin_v1";
  function sha256Hex(str) {
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    function utf8Bytes(s) {
      const out = []; const enc = unescape(encodeURIComponent(s));
      for (let i = 0; i < enc.length; i++) out.push(enc.charCodeAt(i));
      return out;
    }
    const bytes = utf8Bytes(str);
    const bitLenHi = Math.floor((bytes.length * 8) / 4294967296);
    const bitLenLo = (bytes.length * 8) >>> 0;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    bytes.push((bitLenHi >>> 24) & 255, (bitLenHi >>> 16) & 255, (bitLenHi >>> 8) & 255, bitLenHi & 255,
               (bitLenLo >>> 24) & 255, (bitLenLo >>> 16) & 255, (bitLenLo >>> 8) & 255, bitLenLo & 255);
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a, h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
    const w = new Array(64);
    for (let i = 0; i < bytes.length; i += 64) {
      for (let t = 0; t < 16; t++) {
        w[t] = ((bytes[i + t * 4] << 24) | (bytes[i + t * 4 + 1] << 16) | (bytes[i + t * 4 + 2] << 8) | bytes[i + t * 4 + 3]) >>> 0;
      }
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0; d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map(function (x) { return ("00000000" + x.toString(16)).slice(-8); }).join("");
  }
  function randomSaltHex() {
    const arr = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(arr);
    else for (let i = 0; i < 16; i++) arr[i] = Math.floor(Math.random() * 256);
    return Array.prototype.map.call(arr, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function hashPin(pin, salt) {
    let h = salt + ":" + pin;
    for (let i = 0; i < 1000; i++) h = sha256Hex(h + ":" + salt);
    return h;
  }
  function getPinRecord() {
    try { const raw = localStorage.getItem(PIN_KEY); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function openPinSettingsModal() {
    const rec = getPinRecord();
    const body = '<div class="stack"><p class="small muted">' + (rec ? "PIN ativo neste aparelho. Você pode alterá-lo ou desativá-lo." : "Defina um PIN numérico (4 a 8 dígitos) para exigir ao abrir o app neste navegador.") + '</p>' +
      '<div class="info-box">' + icon("shield") + '<div class="small">O PIN é guardado apenas como hash neste navegador. Se esquecer, só será possível desbloquear importando um backup em outro navegador (não substitui a senha do celular).</div></div>' +
      '<form data-form="pin" class="stack">' +
        fieldHTML("pin", rec ? "Novo PIN (4–8 dígitos)" : "PIN (4–8 dígitos)", "", { type: "password", placeholder: "Ex.: 1234", inputmode: "numeric", pattern: "[0-9]*", autocomplete: "off", maxlength: 8 }) +
        '<label class="check-chip" style="width:100%;justify-content:flex-start"><input type="checkbox" name="pinNow" style="width:20px;height:20px;accent-color:var(--brand)"> Exigir PIN agora ao abrir o app</label>' +
      '</form></div>';
    const extra = rec ? '<button type="button" class="btn btn-danger" data-act="remove-pin">Remover PIN</button>' : '';
    openModal(rec ? "PIN do app" : "Criar PIN do app", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' + extra +
      '<button type="button" class="btn" data-act="save-pin">Salvar PIN</button>');
  }
  function showLockScreen() {
    const rec = getPinRecord();
    if (!rec) return;
    let overlay = document.getElementById("pin-lock-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "pin-lock-overlay";
      overlay.className = "modal-backdrop";
      overlay.style.zIndex = "9999";
      document.body.appendChild(overlay);
    }
    overlay.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-label="App bloqueado"><div class="modal-head"><h2>App bloqueado</h2></div>' +
      '<div class="modal-body"><form id="form-unlock" class="stack" data-form="unlock">' +
      fieldHTML("unlockPin", "Digite seu PIN", "", { type: "password", placeholder: "••••", inputmode: "numeric", pattern: "[0-9]*", autocomplete: "one-time-code", maxlength: 8 }) +
      '<div class="small muted">Os dados estão protegidos por PIN local neste navegador.</div></form></div>' +
      '<div class="modal-foot"><button type="submit" form="form-unlock" class="btn">Desbloquear</button></div></div>';
    const inp = overlay.querySelector("input");
    if (inp) setTimeout(function () { inp.focus(); }, 80);
  }
  function hideLockScreen() {
    const overlay = document.getElementById("pin-lock-overlay");
    if (overlay) overlay.remove();
  }
  function b64encodeBytes(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function b64decodeBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function subtleAvailable() {
    return !!(window.crypto && window.crypto.subtle && window.crypto.getRandomValues);
  }
  async function deriveKey(password, saltBytes, usages) {
    const enc = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
    return window.crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations: 150000, hash: "SHA-256" },
      baseKey, { name: "AES-GCM", length: 256 }, false, usages
    );
  }
  async function encryptBackupJSON(password) {
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, ["encrypt"]);
    const payload = new TextEncoder().encode(JSON.stringify(state));
    const cipherBuf = await window.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, payload);
    return JSON.stringify({
      app: "nutricao-em-maos", format: "enc-backup-v1",
      kdf: "PBKDF2-SHA256-150000", cipher: "AES-GCM-256",
      salt: b64encodeBytes(salt), iv: b64encodeBytes(iv),
      data: b64encodeBytes(new Uint8Array(cipherBuf))
    });
  }
  async function decryptBackupJSON(text, password) {
    const env = JSON.parse(text);
    if (!env || env.format !== "enc-backup-v1") throw new Error("Formato de backup inválido.");
    const key = await deriveKey(password, b64decodeBytes(env.salt), ["decrypt"]);
    const plainBuf = await window.crypto.subtle.decrypt({ name: "AES-GCM", iv: b64decodeBytes(env.iv) }, key, b64decodeBytes(env.data));
    return JSON.parse(new TextDecoder().decode(plainBuf));
  }
  function openExportBackupModal() {
    const body = '<div class="stack"><p class="small">O backup inclui fichas, medidas, notas, planos e treinos. Para proteger o arquivo com uma senha, preencha abaixo (recomendado).</p>' +
      '<form id="form-backup-export" data-form="backup-export" class="stack">' +
        fieldHTML("password", "Senha do backup (opcional, mín. 6 caracteres)", "", { type: "password", placeholder: "Deixe vazio para exportar sem senha", hint: subtleAvailable() ? "Com senha, o arquivo será criptografado (AES-GCM)." : "Criptografia indisponível em HTTP não-local. Abra via HTTPS para backup criptografado." }) +
      '</form></div>';
    openModal("Exportar backup", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-backup-export" class="btn">' + icon("download") + ' Exportar</button>');
  }

  function openAdjustModal(planId) {
    const plan = getPlan(planId);
    if (!plan) return;
    const total = planTotals(plan);
    const target = (plan.target && plan.target.kcal) || 0;
    if (total.kcal <= 0 || target <= 0) { toast("Defina uma meta de calorias e adicione alimentos antes de ajustar.", true); return; }
    const rawFactor = target / total.kcal;
    const factor = Math.min(2.0, Math.max(0.5, rawFactor));
    const rows = [];
    let after = 0;
    let limitedCount = 0;
    (plan.meals || []).forEach(function (m) {
      (m.items || []).forEach(function (it) {
        const f = FOOD_MAP[it.foodId];
        if (!f) return;
        const maxG = 400;
        let ng = Math.max(5, Math.round(it.grams * factor / 5) * 5);
        if (ng > maxG) { ng = maxG; limitedCount++; }
        const oldKcal = f.kcal * it.grams / 100, newKcal = f.kcal * ng / 100;
        after += newKcal;
        rows.push('<div class="list-item" style="padding:8px 0"><div class="item-main"><div class="item-title small">' + esc(f.name) + '</div>' +
          '<div class="item-sub">' + esc(m.name) + '</div></div>' +
          '<div class="small num">' + esc(qtyLabel(f, it.grams)) + ' → <strong>' + esc(qtyLabel(f, ng)) + '</strong> <span class="muted">(' + n(oldKcal, 0) + ' → ' + n(newKcal, 0) + ' kcal)</span></div></div>');
      });
    });
    if (!rows.length) { toast("Adicione alimentos ao plano antes de ajustar.", true); return; }
    const capped = Math.abs(factor - rawFactor) > 0.01 || limitedCount > 0;
    const warn = capped ? '<div class="alert-box" style="margin-top:8px">' + icon("alert") + '<div>Algumas porções foram limitadas (fator máx. 2x e 400 g por item) para evitar sugestões absurdas. Revise manualmente os itens marcados pelo total final.</div></div>' : '';
    const body = '<div class="card card-tint" style="margin-bottom:12px"><div class="row-between"><div>' +
      '<div class="eyebrow">Antes → Depois</div><div class="strong num">' + n(total.kcal, 0) + ' kcal → ' + n(after, 0) + ' kcal</div></div>' +
      '<span class="badge badge-brand">Meta ' + n(target, 0) + ' kcal</span></div>' +
      '<div class="small muted" style="margin-top:6px">Fator proporcional: ' + n(factor, 2) + 'x. Nada é alterado até você confirmar.</div>' + warn + '</div>' +
      '<div class="card">' + rows.join("") + '</div>';
    openModal("Ajustar para a meta", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="button" class="btn" data-act="apply-adjust" data-id="' + esc(planId) + '" data-factor="' + factor + '">Aplicar ajuste</button>');
  }
  function planDocHTML(plan) {
    const c = cfg(), patient = getPatient(plan.patientId), t = planTotals(plan), target = plan.target || {};
    let meals = "";
    (plan.meals || []).forEach(function (m) {
      const mt = mealTotals(m);
      meals += '<h3>' + esc(m.name) + '</h3>';
      if (!(m.items || []).length) meals += '<p class="muted">Sem alimentos</p>';
      else {
        meals += '<table><tr><th>Alimento</th><th>Quantidade</th><th>Medida caseira</th><th>Kcal</th></tr>';
        m.items.forEach(function (it) {
          const f = FOOD_MAP[it.foodId];
          if (!f) return;
          meals += '<tr><td>' + esc(f.name) + (it.flagged ? ' <b>[ALÉRGENO]</b>' : '') + '</td>' +
            '<td>' + esc(qtyLabel(f, it.grams)) + '</td><td>' + esc(bestMeasure(f, it.grams)) + '</td>' +
            '<td>' + n(f.kcal * it.grams / 100, 0) + '</td></tr>';
        });
        meals += '</table><p class="sub">Total da refeição: ' + n(mt.kcal, 0) + ' kcal · P ' + n(mt.p, 1) + ' g · C ' + n(mt.c, 1) + ' g · G ' + n(mt.fat, 1) + ' g</p>';
      }
    });
    return '<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">' +
      '<head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>' + esc(plan.name) + '</title><style>' +
      'body{font-family:Arial,Helvetica,sans-serif;color:#222;font-size:11pt;line-height:1.4}' +
      'h1{font-size:18pt;margin:0 0 4pt}h2{font-size:13pt;margin:14pt 0 4pt;color:#355441}h3{font-size:11.5pt;margin:12pt 0 4pt}' +
      'table{border-collapse:collapse;width:100%;margin:4pt 0}th,td{border:1px solid #ccc;padding:4pt 6pt;text-align:left;font-size:10pt}' +
      'th{background:#eef3ef}.sub,.muted{color:#555;font-size:9.5pt}.head{margin-bottom:10pt;border-bottom:2px solid #355441;padding-bottom:8pt}' +
      '</style></head><body>' +
      '<div class="head"><h1>' + esc(plan.name) + '</h1>' +
      '<p><b>' + esc(c.professionalName) + '</b>' + (c.professionalRole ? ' · ' + esc(c.professionalRole) : '') + '</p>' +
      '<p>Paciente: <b>' + esc(patient ? patient.name : "—") + '</b> · Emitido em ' + esc(dateBR(todayISO())) + '</p></div>' +
      '<h2>Totais do dia</h2><p><b>' + n(t.kcal, 0) + ' kcal</b> · Proteínas ' + n(t.p, 1) + ' g · Carboidratos ' + n(t.c, 1) + ' g · Gorduras ' + n(t.fat, 1) + ' g</p>' +
      (target.kcal ? '<p class="sub">Meta: ' + n(target.kcal, 0) + ' kcal · P ' + n(target.p, 0) + ' g · C ' + n(target.c, 0) + ' g · G ' + n(target.f, 0) + ' g</p>' : '') +
      meals + '<p class="sub" style="margin-top:16pt">Documento gerado por ' + esc(c.professionalName) + ' como apoio ao acompanhamento nutricional.</p>' +
      '</body></html>';
  }
  function planWhatsAppText(plan) {
    const c = cfg(), patient = getPatient(plan.patientId), t = planTotals(plan);
    const lines = ["Plano alimentar — " + plan.name, c.professionalName + (c.professionalRole ? " (" + c.professionalRole + ")" : ""),
      "Paciente: " + (patient ? patient.name : "—"), "", "TOTAIS DO DIA",
      n(t.kcal, 0) + " kcal · P " + n(t.p, 0) + "g · C " + n(t.c, 0) + "g · G " + n(t.fat, 0) + "g", ""];
    (plan.meals || []).forEach(function (m) {
      const mt = mealTotals(m);
      lines.push(m.name.toUpperCase() + " (" + n(mt.kcal, 0) + " kcal)");
      if (!(m.items || []).length) lines.push("- (sem alimentos)");
      m.items.forEach(function (it) {
        const f = FOOD_MAP[it.foodId];
        if (f) lines.push("- " + f.name + ": " + qtyLabel(f, it.grams) + " (" + bestMeasure(f, it.grams) + ")" + (it.flagged ? " [ALÉRGENO]" : ""));
      });
      lines.push("");
    });
    lines.push("Valores e quantidades conferidas com a profissional.");
    return lines.join("\n");
  }

  // Tema do PDF segue o tema escolhido no site (v35).
  function pdfTheme() {
    const id = cfg().defaultTheme || "salvia";
    const P = {
      "salvia":        { label: "Inicial",       accent: "#111111", accent2: "#444444", dark: "#111111", soft: "#f1f1ef", border: "#dededb", text: "#171717", muted: "#5c5c58", headBg: "#111111", headText: "#ffffff" },
      "finexy":        { label: "Finexy",        accent: "#f04e23", accent2: "#ff7a45", dark: "#221612", soft: "#fdf0ea", border: "#f3d9cf", text: "#241a16", muted: "#7a655c", headBg: "#221612", headText: "#ffffff" },
      "noite-laranja": { label: "Noite Laranja", accent: "#ff7a1a", accent2: "#ffb25e", dark: "#111111", soft: "#fff3e8", border: "#f0ddc9", text: "#1c1712", muted: "#77675a", headBg: "#111111", headText: "#ffffff" },
      "dropify":       { label: "Dropify",       accent: "#7c6cf0", accent2: "#b7aaff", dark: "#241d4d", soft: "#f0edfd", border: "#ddd6f7", text: "#201b38", muted: "#6d6790", headBg: "#241d4d", headText: "#ffffff" },
      "wise":          { label: "Wise",          accent: "#c9b91f", accent2: "#f5e663", dark: "#17171d", soft: "#fbf9e3", border: "#eae4b8", text: "#1d1d17", muted: "#6f6c58", headBg: "#17171d", headText: "#f5e663" },
      "skillset":      { label: "Skillset",      accent: "#3a3a3a", accent2: "#8a8a8a", dark: "#111111", soft: "#f2f2f2", border: "#dedede", text: "#171717", muted: "#5f5f5f", headBg: "#111111", headText: "#ffffff" },
      "webdesign":     { label: "Web Design",    accent: "#000000", accent2: "#555555", dark: "#000000", soft: "#f4f4f4", border: "#e0e0e0", text: "#111111", muted: "#5a5a5a", headBg: "#000000", headText: "#ffffff" },
      "anjey":         { label: "Anjey",         accent: "#3b2418", accent2: "#a79bcf", dark: "#3b2418", soft: "#faf3e7", border: "#e7dac4", text: "#2b1d13", muted: "#7d6c5c", headBg: "#3b2418", headText: "#fffaf0" },
      "pulsetrack":    { label: "PulseTrack",    accent: "#65a30d", accent2: "#b7e33c", dark: "#1a2e05", soft: "#f2f9e2", border: "#ddecc0", text: "#1c2610", muted: "#63744e", headBg: "#1a2e05", headText: "#d9ff70" },
      "fusion":        { label: "Fusion",        accent: "#ff6a1a", accent2: "#ffb25e", dark: "#111111", soft: "#fff2ea", border: "#f3ddcd", text: "#1e1712", muted: "#7a675a", headBg: "#111111", headText: "#ffffff" },
      "aurora":        { label: "Aurora",        accent: "#7c3aed", accent2: "#06b6d4", dark: "#1e1548", soft: "#f0ebfd", border: "#ddd2f7", text: "#211845", muted: "#6d6396", headBg: "#1e1548", headText: "#ffffff" },
      "oceano":        { label: "Oceano",        accent: "#0e7490", accent2: "#22d3ee", dark: "#083344", soft: "#e8f5f9", border: "#c4e2ec", text: "#0c2b36", muted: "#5b7d89", headBg: "#083344", headText: "#ffffff" },
      "esmeralda":     { label: "Esmeralda",     accent: "#065f46", accent2: "#10b981", dark: "#052e21", soft: "#e9f5ee", border: "#c8e4d4", text: "#0b2e22", muted: "#5d7d6e", headBg: "#052e21", headText: "#ffffff" },
      "terracota":     { label: "Terracota",     accent: "#c2410c", accent2: "#e8a87c", dark: "#431407", soft: "#fdf0e4", border: "#f0d9c2", text: "#331a0d", muted: "#8a6a55", headBg: "#431407", headText: "#fff7ed" },
      "areia":         { label: "Areia Premium", accent: "#a16207", accent2: "#d6c7a8", dark: "#3a2c0d", soft: "#faf4e2", border: "#e9dcba", text: "#2e2410", muted: "#857550", headBg: "#3a2c0d", headText: "#fffbeb" },
      "crimson":       { label: "Crimson Noir",  accent: "#be123c", accent2: "#fb7185", dark: "#2b0a10", soft: "#fdf0f2", border: "#f5ccd4", text: "#330d16", muted: "#8a5d68", headBg: "#2b0a10", headText: "#fff1f2" },
      "indigo":        { label: "Índigo Meia-noite", accent: "#4f46e5", accent2: "#38bdf8", dark: "#14163d", soft: "#ececfd", border: "#cfd1f5", text: "#1a1c45", muted: "#666a96", headBg: "#14163d", headText: "#ffffff" },
      "matcha":        { label: "Matcha",        accent: "#4d7c0f", accent2: "#a3b18a", dark: "#26350c", soft: "#f1f6e6", border: "#d9e6c2", text: "#22300f", muted: "#6d7d55", headBg: "#26350c", headText: "#f7fee7" }
    };
    return P[id] || P.salvia;
  }
  function pdfTicks(pct, color, total) {
    total = total || 24;
    const on = Math.max(0, Math.min(total, Math.round((pct || 0) / 100 * total)));
    let s = '<span class="ticks">';
    for (let i = 0; i < total; i++) s += '<i style="background:' + (i < on ? color : "#e6e6e3") + '"></i>';
    return s + '</span>';
  }
  function pdfExecCSS(th) {
    return '.exec-ground{stroke:#ddd;stroke-width:1.4;stroke-linecap:round}' +
      '.exec-torso{stroke:#222;stroke-width:7;stroke-linecap:round}.exec-limb{stroke:#222;stroke-width:5.4;stroke-linecap:round}' +
      '.exec-limb-far{stroke:#bbb;stroke-width:4.6;stroke-linecap:round;opacity:.8}.exec-head{fill:#222}' +
      '.exec-equip{stroke:#999;stroke-width:2.6;stroke-linecap:round}.exec-equip-fill{fill:#999;opacity:.55}' +
      '.exec-cable{stroke:#999;stroke-width:1.6;stroke-dasharray:3 2.4}.exec-pulley{fill:none;stroke:#999;stroke-width:2}' +
      '.exec-bar{stroke:#222;stroke-width:2.6;stroke-linecap:round}.exec-plate{fill:' + th.accent + '}' +
      '.exec-arrow{fill:none;stroke:' + th.accent + ';stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round}' +
      '.wg-fig{background:#1d2320;-webkit-print-color-adjust:exact;print-color-adjust:exact}.repdb-fig{display:flex;gap:6pt}.repdb-fig .repdb-img{width:50%;height:auto;display:block;border-radius:8pt}.repdb-fig .repdb-main{width:100%}.repdb-tag{display:none}';
  }


  // Templates de PDF (v52): layout independente do tema de cor.
  // classico = v35; editorial/minimal/dark/compacto/revista mudam so CSS.
  var PDF_TEMPLATES = [
    { id: "classico", label: "Clássico", desc: "Capa escura + cards (atual)" },
    { id: "editorial", label: "Editorial", desc: "Serifada, capa clara, linha de acento" },
    { id: "minimal", label: "Minimal", desc: "Branco, fino, direto pra imprimir" },
    { id: "dark", label: "Dark Pro", desc: "Fundo escuro, pra tela/WhatsApp" },
    { id: "compacto", label: "Compacto", desc: "Denso, poucas páginas, geladeira" },
    { id: "revista", label: "Revista", desc: "Título grande, KPIs em gradiente" }
  ];
  function pdfTemplate() {
    var id = cfg().pdfTemplate || "classico";
    return PDF_TEMPLATES.some(function (t) { return t.id === id; }) ? id : "classico";
  }
  function pdfTemplateCSS(th) {
    var tpl = pdfTemplate();
    var base = '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}';
    if (tpl === "editorial") return base +
      'body{font-family:Georgia,"Times New Roman",serif}' +
      '.cover,.head{background:#fff;color:' + th.text + ';border:none;border-left:6pt solid ' + th.accent + ';border-radius:0;padding:6pt 0 12pt 16pt}' +
      '.cover h1,h1{font-size:28pt;font-weight:400;letter-spacing:-.01em}' +
      '.brand{color:' + th.accent + ';opacity:1}.accent-bar{display:none}' +
      '.kpi-card{background:#fff;border:none;border-top:2pt solid ' + th.accent + ';border-radius:0;padding:8pt 4pt}' +
      '.meal,.ex{border:none;border-top:1pt solid ' + th.border + ';border-radius:0;padding:12pt 0;background:#fff}' +
      '.meal-num{background:#fff;color:' + th.accent + ';border:1.6pt solid ' + th.accent + '}' +
      'h2{font-weight:400}.meal-title h2{font-size:16pt}';
    if (tpl === "minimal") return base +
      '.cover,.head{background:#fff;color:#111;border:none;border-bottom:2.4pt solid #111;border-radius:0;padding:0 0 12pt}' +
      '.brand{color:' + th.muted + ';opacity:1}.accent-bar{display:none}' +
      '.kpi-card{background:#fff;border:1pt solid ' + th.border + ';border-radius:4pt}' +
      '.meal,.ex{border:1pt solid ' + th.border + ';border-radius:4pt;background:#fff}' +
      '.meal-num{background:#111;border-radius:4pt}.meal-kcal{color:#111}h2{color:#111}';
    if (tpl === "dark") return base +
      '@page{margin:0}body{background:' + th.dark + ';color:#f5f5f4;padding:14mm}' +
      '.cover,.head{background:rgba(255,255,255,.06);border:1pt solid rgba(255,255,255,.14)}' +
      '.kpi-card{background:rgba(255,255,255,.07);border-color:rgba(255,255,255,.14)}' +
      '.kpi-label,.kpi-goal,.meal-sub,.muted,.note,.cue,.legend{color:rgba(255,255,255,.62)}' +
      '.kpi-val span,.meal-kcal span{color:rgba(255,255,255,.62)}' +
      '.meal,.ex{background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.14)}' +
      'th{color:rgba(255,255,255,.55);border-bottom-color:rgba(255,255,255,.18)}td{border-bottom-color:rgba(255,255,255,.1)}' +
      '.meal-total{background:rgba(255,255,255,.07);color:rgba(255,255,255,.7)}.meal-total strong{color:#fff}' +
      '.footer{border-top-color:rgba(255,255,255,.16);color:rgba(255,255,255,.6)}' +
      '.illustration-backdrop{fill:rgba(255,255,255,.08)}.anat-body,.anat-head{fill:rgba(255,255,255,.16);stroke:rgba(255,255,255,.3)}' +
      '.exec-torso,.exec-limb,.exec-bar{stroke:#f5f5f4}.exec-head{fill:#f5f5f4}.exec-ground{stroke:rgba(255,255,255,.25)}';
    if (tpl === "compacto") return base +
      '@page{margin:10mm 10mm 12mm}body{font-size:9.3pt;line-height:1.32}' +
      '.cover,.head{border-radius:8pt;padding:12pt 14pt 10pt;margin-bottom:9pt}.cover h1,h1{font-size:18pt;margin:2pt 0 5pt}' +
      '.accent-bar{height:3pt;margin-top:8pt}.kpis{gap:6pt;margin-bottom:9pt}.kpi-card{border-radius:7pt;padding:7pt 8pt}.kpi-val{font-size:14pt}' +
      '.meal,.ex{border-radius:7pt;padding:8pt 10pt 7pt;margin-bottom:7pt}.meal-head{margin-bottom:4pt}.meal-num{width:20pt;height:20pt;font-size:10pt}' +
      '.meal-title h2{font-size:11.5pt}.meal-kcal{font-size:12.5pt}th,td{padding:3pt 5pt;font-size:8.6pt}' +
      '.meal-total{padding:5pt 8pt;margin-top:5pt;font-size:8.6pt}.illus{flex-basis:86pt}.illus svg{width:86pt}' +
      'h2{font-size:11.5pt;margin:10pt 0 5pt}.ex-name{font-size:11pt}.presc{font-size:10pt}';
    if (tpl === "revista") { const lum = function (hex) { const m = /^#([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return 0; const v = parseInt(m[1], 16); return (0.2126 * (v >> 16) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)) / 255; };
      const ink = Math.min(lum(th.accent), lum(th.accent2)) > 0.45 ? "#141414" : "#ffffff";
      const inkSoft = ink === "#ffffff" ? "rgba(255,255,255,.82)" : "rgba(20,20,20,.72)";
      return base +
      '.cover,.head{border-radius:20pt;padding:26pt 26pt 22pt}.cover h1,h1{font-size:34pt;line-height:1.02}' +
      '.brand{font-size:11pt}.accent-bar{height:8pt;border-radius:4pt}' +
      '.kpis{gap:8pt}.kpi-card{border:none;border-radius:16pt;color:' + ink + ';background:linear-gradient(145deg,' + th.accent + ',' + th.accent2 + ')}' +
      '.kpi-card:nth-child(2){background:linear-gradient(145deg,' + th.dark + ',' + th.accent + ')}' +
      '.kpi-card:nth-child(3){background:linear-gradient(145deg,' + th.accent2 + ',' + th.accent + ')}' +
      '.kpi-card:nth-child(4){background:linear-gradient(145deg,' + th.dark + ',' + th.accent2 + ')}' +
      '.kpi-label,.kpi-goal,.kpi-val span{color:' + inkSoft + '}' +
      '.meal,.ex{border:none;border-radius:18pt;background:' + th.soft + ';padding:16pt 18pt}' +
      '.meal-num{width:34pt;height:34pt;font-size:15pt}.meal-title h2{font-size:16pt}.meal-total{background:#fff}'; }
    return base;
  }


  // v90/v91: a barra do PDF mora no DOM pai, fora do iframe. Dentro do
  // srcdoc ela morria no iOS: o script de segurança do index apaga
  // atributos on* e sandboxa iframe sem sandbox (sem allow-same-origin/
  // allow-modals), então onclick/window.parent/print nunca disparavam.
  // Aqui os botões são criados com createElement + addEventListener.
  function pdfNavCSS() {
    return '@media screen{body{padding:12px}}';
  }
  function workoutWhatsAppText(w) {
    var p = getPatient(w.patientId);
    var lines = ['Plano de treino — ' + w.name, 'Paciente: ' + (p ? p.name : '—'), ''];
    (w.sessions || []).forEach(function (s, si) {
      lines.push('SESSÃO ' + (si + 1) + ': ' + String(s.name || '').toUpperCase());
      (s.exercises || []).forEach(function (ex, i) {
        lines.push((i + 1) + '. ' + (ex.name || 'Exercício') + ' — ' + (ex.sets || '3') + ' séries × ' + (ex.reps || '10-12') +
          ' · descanso ' + (ex.descanso || ex.rest || '60-90s'));
      });
      lines.push('');
    });
    lines.push('Anota o peso feito em cada série e me manda como foi.');
    return lines.join('\n');
  }
  // v86/v90: PDF dentro do app (overlay + iframe na mesma aba), barra
  // de ações no pai. iPhone bloqueia window.open assíncrono; sem pop-up.
  var pdfOverlayEl = null;
  function closePdfOverlay() {
    if (pdfOverlayEl) { pdfOverlayEl.remove(); pdfOverlayEl = null; }
    document.body.classList.remove('pdf-open');
    document.documentElement.style.overflow = '';
  }
  function pdfToolbarButton(label, action, bg, color) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.dataset.pdfAction = action;
    b.style.cssText = 'min-height:44px;border:0;border-radius:999px;padding:0 15px;' +
      'font:700 14px -apple-system,"Segoe UI",Arial,sans-serif;cursor:pointer;' +
      'background:' + bg + ';color:' + color + ';position:relative;z-index:3;pointer-events:auto;-webkit-tap-highlight-color:transparent;touch-action:manipulation';
    return b;
  }
  function openPdfWindow(html, kind, id) {
    closePdfOverlay();
    var wrap = document.createElement('div');
    wrap.className = 'pdf-overlay';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-label', 'Visualização do PDF');
    wrap.dataset.pdfKind = kind || '';
    wrap.dataset.pdfId = id || '';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#fff;display:flex;flex-direction:column;isolation:isolate;pointer-events:auto';

    var bar = document.createElement('div');
    bar.className = 'pdf-toolbar';
    bar.setAttribute('aria-label', 'Ações do PDF');
    bar.style.cssText = 'position:relative;z-index:2;flex:0 0 auto;display:flex;gap:7px;flex-wrap:wrap;align-items:center;pointer-events:auto;' +
      'padding:calc(env(safe-area-inset-top,0px) + 9px) 10px 9px;background:#111;-webkit-backdrop-filter:none;backdrop-filter:none';

    var back = pdfToolbarButton('← Voltar', 'close', '#fff', '#111');
    back.addEventListener('click', function () { window.NutriOSPdfActions.close(); });

    var label = document.createElement('label');
    label.textContent = 'Estilo ';
    label.style.cssText = 'color:#fff;font:700 13px -apple-system,"Segoe UI",Arial,sans-serif;display:flex;align-items:center;gap:6px';
    var select = document.createElement('select');
    select.setAttribute('aria-label', 'Mudar estilo do PDF');
    select.dataset.pdfAction = 'style';
    select.dataset.pickerDone = '1';
    select.style.cssText = 'min-height:44px;max-width:150px;border:0;border-radius:999px;padding:0 12px;' +
      'font:700 14px -apple-system,"Segoe UI",Arial,sans-serif;background:#fff;color:#111;touch-action:manipulation';
    PDF_TEMPLATES.forEach(function (t) {
      var opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.label;
      if (pdfTemplate() === t.id) opt.selected = true;
      select.appendChild(opt);
    });
    select.addEventListener('change', function () {
      window.NutriOSPdfActions.style(kind, id, select.value);
    });
    label.appendChild(select);

    var add = pdfToolbarButton('+ Acrescentar', 'add', '#fff', '#111');
    add.addEventListener('click', function () { window.NutriOSPdfActions.add(kind, id); });
    var whats = pdfToolbarButton('WhatsApp · PDF', 'whatsapp', '#25d366', '#062b16');
    whats.addEventListener('click', function () { window.NutriOSPdfActions.whatsapp(kind, id); });
    var print = pdfToolbarButton('Baixar PDF', 'print', '#f4f1ea', '#111');
    print.addEventListener('click', function () { window.NutriOSPdfActions.print(kind, id); });

    bar.appendChild(back);
    bar.appendChild(label);
    bar.appendChild(add);
    bar.appendChild(whats);
    bar.appendChild(print);

    var frame = document.createElement('iframe');
    frame.className = 'pdf-overlay-frame';
    frame.title = 'PDF';
    // Sandbox explícito ANTES de entrar no DOM: sem isso o script de
    // segurança do index impõe um sem allow-same-origin/allow-modals e
    // o pai perde acesso ao contentWindow (print quebra no iOS).
    frame.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-modals');
    frame.style.cssText = 'position:relative;z-index:1;flex:1 1 auto;width:100%;min-height:0;border:0;background:#fff;-webkit-overflow-scrolling:touch';
    frame.srcdoc = html;
    wrap.appendChild(bar);
    wrap.appendChild(frame);
    document.body.classList.add('pdf-open');
    document.body.appendChild(wrap);
    pdfOverlayEl = wrap;
    document.documentElement.style.overflow = 'hidden';
    // v94: prepara o PDF real (com desenhos) enquanto ele olha a prévia,
    // pra o clique em WhatsApp compartilhar na hora, sem perder o gesto.
    if (kind && id) { try { preparePdfFile(kind, id); } catch (e) {} }
    return true;
  }

  function planPrintHTML(plan) {
    const c = cfg(), patient = getPatient(plan.patientId), t = planTotals(plan), target = plan.target || {};
    const th = pdfTheme();
    const pctKcal = target.kcal ? Math.round(t.kcal / target.kcal * 100) : null;
    const macroCard = function (label, val, goal, unit) {
      const pct = goal ? Math.round(val / goal * 100) : null;
      return '<div class="kpi-card"><div class="kpi-label">' + label + '</div><div class="kpi-val">' + n(val, unit === "kcal" ? 0 : 1) + '<span> ' + unit + '</span></div>' +
        (goal ? '<div class="kpi-goal">meta ' + n(goal, 0) + ' ' + unit + ' · ' + pct + '%</div>' + pdfTicks(pct, pct > 105 ? "#d81f3e" : th.accent) : '') + '</div>';
    };
    let meals = "";
    (plan.meals || []).forEach(function (m, mi) {
      const mt = mealTotals(m);
      const share = t.kcal ? Math.round(mt.kcal / t.kcal * 100) : 0;
      meals += '<section class="meal"><div class="meal-head"><div class="meal-num">' + (mi + 1) + '</div><div class="meal-title"><h2>' + esc(m.name) + '</h2>' +
        '<div class="meal-sub">' + (m.time ? esc(m.time) + ' · ' : '') + (m.items || []).length + ' itens · ' + share + '% do dia</div></div>' +
        '<div class="meal-kcal">' + n(mt.kcal, 0) + '<span> kcal</span></div></div>';
      if (!(m.items || []).length) {
        meals += '<p class="muted">Sem alimentos cadastrados nesta refeição.</p>';
      } else {
        meals += '<table><thead><tr><th style="width:30%">Alimento</th><th style="width:13%">Quantidade</th><th style="width:21%">Medida caseira</th><th class="r" style="width:11%">Kcal</th><th class="r" style="width:8%">P (g)</th><th class="r" style="width:8%">C (g)</th><th class="r" style="width:9%">G (g)</th></tr></thead><tbody>';
        (m.items || []).forEach(function (it) {
          const f = FOOD_MAP[it.foodId]; if (!f) return;
          const mm = itemMacros(it);
          meals += '<tr><td class="food">' + esc(f.name) + (it.flagged ? ' <span class="allergen">ALÉRGENO</span>' : '') + '</td>' +
            '<td>' + n(it.grams, 0) + ' g</td><td class="muted">' + esc(bestMeasure(f, it.grams)) + '</td>' +
            '<td class="r strong">' + n(mm.kcal, 0) + '</td><td class="r">' + n(mm.p, 1) + '</td><td class="r">' + n(mm.c, 1) + '</td><td class="r">' + n(mm.fat, 1) + '</td></tr>';
        });
        meals += '</tbody></table><div class="meal-total"><span>Total da refeição</span><strong>' + n(mt.kcal, 0) + ' kcal · P ' + n(mt.p, 1) + ' g · C ' + n(mt.c, 1) + ' g · G ' + n(mt.fat, 1) + ' g</strong></div>';
      }
      meals += '</section>';
    });

    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<title>' + esc(plan.name) + '</title><style>' +
      '@page{size:A4;margin:14mm 14mm 16mm;@bottom-center{content:"nutriOS · Página " counter(page) " de " counter(pages);font-family:Arial,sans-serif;font-size:8pt;color:#999}}' +
      '*{box-sizing:border-box}body{font-family:"Segoe UI",Arial,Helvetica,sans-serif;color:' + th.text + ';font-size:10.5pt;line-height:1.45;margin:0}' +
      '.cover{background:' + th.headBg + ';color:' + th.headText + ';border-radius:14pt;padding:20pt 22pt 18pt;margin-bottom:14pt}' +
      '.brand{font-size:10pt;font-weight:800;letter-spacing:.14em;text-transform:uppercase;opacity:.75}' +
      '.cover h1{font-size:25pt;font-weight:800;margin:4pt 0 8pt;letter-spacing:-.02em;line-height:1.1}' +
      '.cover .meta{display:flex;gap:18pt;flex-wrap:wrap;font-size:9.5pt;opacity:.92}.cover .meta b{font-weight:700}' +
      '.accent-bar{height:5pt;border-radius:3pt;background:linear-gradient(90deg,' + th.accent + ',' + th.accent2 + ');margin-top:14pt}' +
      '.kpis{display:flex;gap:10pt;margin-bottom:14pt}.kpi-card{flex:1;background:' + th.soft + ';border:1pt solid ' + th.border + ';border-radius:12pt;padding:11pt 12pt}' +
      '.kpi-label{font-size:8pt;font-weight:800;letter-spacing:.1em;text-transform:uppercase;color:' + th.muted + '}' +
      '.kpi-val{font-size:19pt;font-weight:800;letter-spacing:-.02em;margin:2pt 0}.kpi-val span{font-size:10pt;font-weight:600;color:' + th.muted + '}' +
      '.kpi-goal{font-size:8.5pt;color:' + th.muted + ';margin-bottom:5pt}' +
      '.ticks{display:flex;gap:1.6pt}.ticks i{flex:1;height:7pt;border-radius:2pt;display:block}' +
      '.meal{border:1pt solid ' + th.border + ';border-radius:12pt;padding:13pt 15pt 11pt;margin-bottom:11pt;page-break-inside:avoid;background:#fff}' +
      '.meal-head{display:flex;align-items:center;gap:11pt;margin-bottom:8pt}' +
      '.meal-num{width:26pt;height:26pt;border-radius:50%;background:' + th.accent + ';color:#fff;font-weight:800;font-size:12pt;display:flex;align-items:center;justify-content:center;flex:0 0 auto}' +
      '.meal-title{flex:1}.meal-title h2{font-size:13.5pt;margin:0;letter-spacing:-.01em}.meal-sub{font-size:8.5pt;color:' + th.muted + '}' +
      '.meal-kcal{font-size:16pt;font-weight:800;color:' + th.accent + '}.meal-kcal span{font-size:9pt;color:' + th.muted + ';font-weight:600}' +
      'table{width:100%;border-collapse:collapse}th,td{padding:5pt 6pt;text-align:left;font-size:9.3pt;vertical-align:top}' +
      'th{font-size:7.8pt;font-weight:800;text-transform:uppercase;letter-spacing:.07em;color:' + th.muted + ';border-bottom:1.6pt solid ' + th.border + '}' +
      'td{border-bottom:.7pt solid ' + th.border + '}tr:last-child td{border-bottom:none}' +
      '.r{text-align:right}.strong{font-weight:700}.food{font-weight:600}.muted{color:' + th.muted + '}' +
      '.allergen{background:#fde8ec;color:#b3122f;font-size:7.5pt;font-weight:800;border-radius:4pt;padding:1pt 4pt;letter-spacing:.05em}' +
      '.meal-total{display:flex;justify-content:space-between;gap:12pt;background:' + th.soft + ';border-radius:8pt;padding:7pt 10pt;margin-top:8pt;font-size:9.3pt;color:' + th.muted + '}.meal-total strong{color:' + th.text + '}' +
      '.footer{margin-top:14pt;padding-top:10pt;border-top:1.4pt solid ' + th.border + ';color:' + th.muted + ';font-size:8.5pt}' +
      '@media print{.no-print{display:none}}' + pdfNavCSS() + pdfTemplateCSS(th) +
      '</style></head><body>' +
      '<div class="cover"><div class="brand">nutriOS · Plano alimentar</div><h1>' + esc(plan.name) + '</h1>' +
      '<div class="meta"><span>Paciente <b>' + esc(patient ? patient.name : "—") + '</b></span><span>Profissional <b>' + esc(c.professionalName) + '</b>' + (c.professionalRole ? ' · ' + esc(c.professionalRole) : '') + (c.professionalRegistration ? ' · ' + esc(c.professionalRegistration) : '') + '</span><span>Emitido em <b>' + esc(dateBR(todayISO())) + '</b></span>' +
      (function () { const nx = appointmentsSorted().find(function (a) { return a.patientId === plan.patientId && a.date >= todayISO() && a.status !== "concluida" && a.status !== "faltou"; }); return nx ? '<span>Próximo retorno <b>' + esc(dateBR(nx.date)) + ' · ' + esc(nx.time) + '</b></span>' : ''; })() + '</div>' +
      '<div class="accent-bar"></div></div>' +
      '<div class="kpis">' + macroCard("Energia", t.kcal, target.kcal, "kcal") + macroCard("Proteínas", t.p, target.p, "g") + macroCard("Carboidratos", t.c, target.c, "g") + macroCard("Gorduras", t.fat, target.f, "g") + '</div>' +
      (pctKcal !== null ? '<p style="font-size:9pt;color:' + th.muted + ';margin:-6pt 0 12pt">O plano entrega <strong style="color:' + th.text + '">' + pctKcal + '%</strong> da meta energética do dia.</p>' : '') +
      meals +
      (plan.guidance ? '<section class="meal"><h2 style="font-size:13pt;margin:0 0 6pt">Orientações</h2><p style="white-space:pre-wrap;margin:0">' + esc(plan.guidance) + '</p></section>' : '') +
      (plan.waterGoal ? '<p style="font-size:10pt"><strong>Meta de água:</strong> ' + esc(plan.waterGoal) + '</p>' : '') +
      '<div class="footer"><p><strong>Elaborado por:</strong> ' + esc(c.professionalName) + (c.professionalRole ? ' — ' + esc(c.professionalRole) : '') + '</p>' +
      '<p><em>Material educativo de apoio ao acompanhamento nutricional. Não substitui avaliação profissional individualizada. Quantidades e valores podem ser ajustados conforme a evolução do paciente.</em></p></div>' +
      '</body></html>';
  }
  function printPlanPDF(plan) { openPdfWindow(planPrintHTML(plan), 'dieta', plan.id); }

  function seriesTableHTML(ex) {
    var total = parseInt(String(ex.sets || '3'), 10);
    if (!isFinite(total) || total < 1) total = 3;
    total = Math.min(total, 12);
    var rows = '';
    for (var i = 1; i <= total; i++) {
      rows += '<tr><td class="set-n">' + i + '</td><td>' + esc(ex.reps || '10-12') + '</td>';
      for (var wk = 0; wk < 4; wk++) rows += '<td class="write"></td><td class="write"></td>';
      rows += '</tr>';
    }
    var weekHeads = '', subHeads = '';
    for (var w = 1; w <= 4; w++) {
      weekHeads += '<th colspan="2" class="week-head">Semana ' + w + '</th>';
      subHeads += '<th>Peso</th><th>Reps</th>';
    }
    return '<div class="month-note"><strong>Registro de 1 mês:</strong> anote peso e reps de cada série nas semanas 1, 2, 3 e 4.</div>' +
      '<table class="series-table month-table"><thead><tr><th rowspan="2">Série</th><th rowspan="2">Reps alvo</th>' + weekHeads + '</tr>' +
      '<tr>' + subHeads + '</tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function printTreinoPDF(workoutId) {
    const w = (state.workouts || []).find(function (x) { return x.id === workoutId; });
    if (!w) return;
    const p = getPatient(w.patientId);
    const th = pdfTheme();
    let body = '<div class="head"><div class="brand">nutriOS · Plano de treino</div><h1>' + esc(w.name) + '</h1>' +
      '<p class="meta">Paciente <strong>' + esc(p ? p.name : '—') + '</strong> · Objetivo <strong>' + esc(w.goal || '—') + '</strong> · Emitido em <strong>' + esc(dateBR(todayISO())) + '</strong></p><div class="accent-bar"></div>' +
      '<p class="legend"><span class="dot primary"></span> músculo principal &nbsp; <span class="dot secondary"></span> músculos auxiliares</p></div>';
    (w.sessions || []).forEach(function (s, si) {
      body += '<h2>Sessão ' + (si + 1) + ': ' + esc(s.name) + '</h2><p class="month-dates">Datas — Semana 1: ______ &nbsp; Semana 2: ______ &nbsp; Semana 3: ______ &nbsp; Semana 4: ______</p>';
      if (!(s.exercises || []).length) body += '<p class="note">Sem exercícios cadastrados nesta sessão.</p>';
      (s.exercises || []).forEach(function (ex, i) {
        var f = window.EXERCICIOS_MOVEKIT && window.EXERCICIOS_MOVEKIT.find(function (e) { return e.id === (ex.movekitId || ex.delavierId); });
        if (!f && ex.customExerciseId) f = (state.customExercises || []).find(function (e) { return e.id === ex.customExerciseId; });
        var illus = (workoutModule && workoutModule.muscleIllustration) ? workoutModule.muscleIllustration(f || { grupo: '', musculos: '' }, true) : '';
        var execEx = Object.assign({}, f || {}, ex, { name: ex.name || (f && f.name) || 'Exercício' });
        var execIllus = (workoutModule && workoutModule.executionIllustration) ? workoutModule.executionIllustration(execEx) : '';
        var cue = (workoutModule && workoutModule.executionCue) ? workoutModule.executionCue(execEx) : '';
        body += '<div class="ex"><div class="illus">' + illus + '</div><div class="info">' +
          '<div class="ex-name">' + (i + 1) + '. ' + esc(ex.name || (f ? f.name : 'Exercício')) + '</div>' +
          (f && f.musculos ? '<div class="muscles">' + esc(f.musculos) + '</div>' : '') +
          '<div class="presc"><strong>' + esc(ex.sets || '3') + ' séries × ' + esc(ex.reps || '10-12') + '</strong> · carga ' + esc(ex.load || '—') + ' · descanso ' + esc(ex.descanso || ex.rest || '60-90s') + '</div>' +
          (f && f.equipamento ? '<div class="note">Equipamento: ' + esc(f.equipamento) + '</div>' : '') +
          (ex.notes ? '<div class="note">' + esc(ex.notes) + '</div>' : '') +
          seriesTableHTML(ex) +
          (execIllus ? '<div class="exec">' + execIllus + (cue ? '<div class="cue"><strong>Como executar:</strong> ' + esc(cue) + '</div>' : '') + '</div>' : '') +
          '</div></div>';
      });
    });
    if (w.notes) body += '<div class="ex"><div class="info"><div class="ex-name">Orientações gerais</div><div class="note" style="white-space:pre-wrap">' + esc(w.notes) + '</div></div></div>';
    body += '<div class="footer">' + (cfg().professionalRegistration ? esc(cfg().professionalName) + ' · ' + esc(cfg().professionalRegistration) + '<br>' : '') + 'Gerado pelo nutriOS — ferramenta de apoio ao profissional de Educação Física e Nutrição. Ilustrações esquemáticas dos músculos solicitados; não substituem avaliação individualizada.<br>Exercise data by <a href="https://repdb.co" rel="nofollow">RepDB (repdb.co)</a></div>';
    const html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Treino — ' + esc(w.name) + '</title><style>' +
      '@page{size:A4;margin:16mm 15mm 18mm;@bottom-center{content:"Página " counter(page) " de " counter(pages);font-family:Arial,sans-serif;font-size:8pt;color:#888}}' +
      'body{font-family:"Segoe UI",Arial,sans-serif;color:#171717;margin:0;font-size:10.5pt}' +
      '.head{background:' + th.headBg + ';color:' + th.headText + ';border-radius:14pt;padding:18pt 20pt 15pt;margin-bottom:12pt}.brand{font-size:9.5pt;font-weight:800;letter-spacing:.14em;text-transform:uppercase;opacity:.75}h1{font-size:24pt;margin:4pt 0 7pt;letter-spacing:-.02em}.accent-bar{height:5pt;border-radius:3pt;background:linear-gradient(90deg,' + th.accent + ',' + th.accent2 + ');margin-top:12pt}' +
      '.meta{margin:0;opacity:.92}.legend{color:' + th.muted + ';font-size:9pt;margin:2pt 0 10pt}.dot{display:inline-block;width:9pt;height:9pt;border-radius:50%;vertical-align:-1pt}.dot.primary{background:#d81f3e}.dot.secondary{background:#f3a6b4}' +
      'h2{font-size:13.5pt;margin:16pt 0 8pt;color:' + th.accent + ';border-bottom:1.6pt solid ' + th.border + ';padding-bottom:4pt}' +
      '.ex{display:flex;gap:14pt;border:1pt solid ' + th.border + ';border-radius:12pt;padding:11pt 13pt;margin:0 0 10pt;page-break-inside:avoid;background:#fff}.info{flex:1}.exec{margin-top:8pt;max-width:300pt}.exec svg{width:100%;height:auto;display:block}.cue{font-size:9pt;color:' + th.muted + ';margin-top:4pt}.cue strong{color:' + th.text + '}' + pdfExecCSS(th) +
      '.illus{flex:0 0 118pt}.illus svg{width:118pt;height:auto;display:block}' +
      '.illustration-backdrop{fill:#f4f4f2}.anat-body{fill:#e8e8e6;stroke:#c9c9c6}.anat-head{fill:#e8e8e6;stroke:#c9c9c6}' +
      '.anat-detail{fill:none;stroke:#c9c9c6;stroke-width:.7}.muscle-primary{fill:#d81f3e}.muscle-secondary{fill:#f3a6b4}' +
      '.muscle-fiber{fill:none;stroke:rgba(255,255,255,.75);stroke-width:.8;stroke-linecap:round}.anat-label{font-size:6.5px;fill:#888;letter-spacing:.12em;font-family:Arial}' +
      '.ex-name{font-size:12.5pt;font-weight:700}.muscles{color:' + th.accent + ';font-weight:600;margin:2pt 0 6pt}.presc{font-size:11pt}.note{color:#555;margin-top:4pt}' +
      '.month-note{font-size:9pt;color:' + th.muted + ';margin-top:8pt}.month-dates{font-size:9.5pt;color:' + th.muted + ';margin:-2pt 0 10pt}' +
      '.series-table{width:100%;border-collapse:collapse;margin-top:5pt;font-size:8.6pt;table-layout:fixed}.series-table th{background:' + th.soft + ';color:' + th.text + ';text-align:center;padding:4pt 3pt;border:1pt solid ' + th.border + '}.series-table .week-head{background:' + th.accent + ';color:#fff}.series-table td{padding:4pt 3pt;border:1pt solid ' + th.border + ';height:21pt;vertical-align:middle;text-align:center}.series-table .set-n{font-weight:800;width:34pt}.series-table .write{background:#fff}.series-table thead{display:table-header-group}.series-table tr{page-break-inside:avoid}' +
      '.footer{margin-top:16pt;border-top:1pt solid #ddd;padding-top:8pt;color:#666;font-size:8.5pt}' + pdfNavCSS() + pdfTemplateCSS(th) +
      '</style></head><body>' + body + '</body></html>';
    openPdfWindow(html, 'treino', w.id);
  }

  // v92: PDF REAL gerado no aparelho (arquivo .pdf), compartilhado como
  // arquivo via Web Share (WhatsApp recebe o documento bonito, não texto).
  // Escritor PDF próprio, sem biblioteca: Helvetica/WinAnsi, A4, paginado.
  function pdfBytes(str) {
    var map = { '—': 0x97, '–': 0x96, '“': 0x93, '”': 0x94, '‘': 0x91, '’': 0x92, '…': 0x85, '•': 0x95, '←': 0x3c, '→': 0x3e, '✓': 0x76 };
    var out = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) {
      var ch = str[i], code = str.charCodeAt(i);
      out[i] = code < 256 ? code : (map[ch] || 0x3f);
    }
    return out;
  }
  function pdfEsc(s) {
    return String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[\r\n]+/g, ' ');
  }
  var pdfMeasureCtx = null;
  try { pdfMeasureCtx = document.createElement('canvas').getContext('2d'); } catch (e) { pdfMeasureCtx = null; }
  function pdfTextW(s, size, bold) {
    s = String(s == null ? '' : s);
    if (pdfMeasureCtx) {
      pdfMeasureCtx.font = (bold ? '700 ' : '400 ') + size + 'px ' + (window.__pdfSerif ? 'Georgia, "Times New Roman", serif' : 'Arial, Helvetica, sans-serif');
      return pdfMeasureCtx.measureText(s).width;
    }
    return s.length * size * (bold ? 0.56 : 0.52);
  }
  function pdfWrap(s, size, bold, width) {
    var words = String(s == null ? '' : s).split(/\s+/).filter(Boolean), lines = [], cur = '';
    words.forEach(function (w) {
      while (pdfTextW(w, size, bold) > width && w.length > 1) {
        var cut = Math.max(1, Math.floor(w.length * width / pdfTextW(w, size, bold)) - 1);
        if (cur) { lines.push(cur); cur = ''; }
        lines.push(w.slice(0, cut)); w = w.slice(cut);
      }
      var next = cur ? cur + ' ' + w : w;
      if (pdfTextW(next, size, bold) <= width || !cur) cur = next;
      else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }
  function pdfColor(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '#111111'));
    if (!m) return '0 0 0';
    var v = parseInt(m[1], 16);
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]
      .map(function (x) { return x.toFixed(3); }).join(' ');
  }
  function makePdfDoc(st) {
    st = st || {};
    var W = 595.28, H = 841.89, M = st.margin || 40, pages = [[]], y = H - M, images = [];
    var doc = { W: W, H: H, M: M, cw: W - M * 2, serif: !!st.serif, st: st };
    try { window.__pdfSerif = !!st.serif; } catch (e) {}
    function pageBg() { if (st.pageBg && st.pageBg !== '#ffffff') pages[pages.length-1].push(pdfColor(st.pageBg) + ' rg 0 0 ' + W + ' ' + H + ' re f'); }
    pageBg();
    function ops() { return pages[pages.length - 1]; }
    doc.y = function () { return y; };
    doc.setY = function (v) { y = v; };
    doc.newPage = function () { pages.push([]); y = H - M; pageBg(); };
    doc.ensure = function (h) { if (y - h < M + 4) doc.newPage(); };
    doc.rect = function (x, top, w, h, fill, stroke) {
      var o = ops();
      if (fill) o.push(pdfColor(fill) + ' rg');
      if (stroke) o.push(pdfColor(stroke) + ' RG 0.8 w');
      o.push(x.toFixed(1) + ' ' + (top - h).toFixed(1) + ' ' + w.toFixed(1) + ' ' + h.toFixed(1) + ' re ' + (fill && stroke ? 'B' : fill ? 'f' : 'S'));
    };
    doc.line = function (x1, yy, x2, color, wdt) {
      ops().push(pdfColor(color) + ' RG ' + (wdt || 0.8) + ' w ' + x1.toFixed(1) + ' ' + yy.toFixed(1) + ' m ' + x2.toFixed(1) + ' ' + yy.toFixed(1) + ' l S');
    };
    doc.vline = function (x, top, bottom, color, wdt) {
      ops().push(pdfColor(color) + ' RG ' + (wdt || 0.8) + ' w ' + x.toFixed(1) + ' ' + top.toFixed(1) + ' m ' + x.toFixed(1) + ' ' + bottom.toFixed(1) + ' l S');
    };
    doc.addImage = function (jpeg) {
      if (!jpeg || !jpeg.bytes || !jpeg.bytes.length) return null;
      var name = 'Im' + (images.length + 1);
      images.push({ name: name, bytes: jpeg.bytes, w: jpeg.w || 512, h: jpeg.h || 512 });
      return name;
    };
    doc.image = function (name, x, top, w, h) {
      if (!name) return;
      ops().push('q ' + w.toFixed(1) + ' 0 0 ' + h.toFixed(1) + ' ' + x.toFixed(1) + ' ' + (top - h).toFixed(1) + ' cm /' + name + ' Do Q');
    };
    doc.text = function (x, top, s, size, bold, color, align, width) {
      s = String(s == null ? '' : s);
      var tx = x;
      if (align === 'right' && width) tx = x + width - pdfTextW(s, size, bold);
      if (align === 'center' && width) tx = x + (width - pdfTextW(s, size, bold)) / 2;
      ops().push('BT /' + (doc.serif ? (bold ? 'F4' : 'F3') : (bold ? 'F2' : 'F1')) + ' ' + size + ' Tf ' + pdfColor(color || '#171717') + ' rg ' +
        tx.toFixed(1) + ' ' + (top - size).toFixed(1) + ' Td (' + pdfEsc(s) + ') Tj ET');
    };
    // Parágrafo com quebra; devolve altura usada. Avança o cursor.
    doc.para = function (x, s, size, bold, color, width, leading) {
      var lines = pdfWrap(s, size, bold, width), lh = leading || size * 1.32;
      lines.forEach(function (ln) {
        doc.ensure(lh + 2);
        doc.text(x, y, ln, size, bold, color);
        y -= lh;
      });
      return lines.length * lh;
    };
    doc.gap = function (h) { y -= h; };
    doc.finish = function (title) {
      var total = pages.length;
      pages.forEach(function (p, i) {
        p.push('BT /F1 8 Tf ' + pdfColor(st.footer || '#999999') + ' rg ' + M + ' 26 Td (nutriOS · Página ' + (i + 1) + ' de ' + total + ') Tj ET');
      });
      var objects = [];
      function obj(body) { objects.push(body); return objects.length; }
      var fontR = obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
      var fontB = obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
      var fontS = obj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>');
      var fontSB = obj('<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');
      var imageIds = {};
      images.forEach(function (im) {
        imageIds[im.name] = obj({ dict: '<< /Type /XObject /Subtype /Image /Width ' + im.w + ' /Height ' + im.h +
          ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + im.bytes.length + ' >>', bytes: im.bytes });
      });
      var xobjectDict = images.length
        ? ' /XObject << ' + images.map(function (im) { return '/' + im.name + ' ' + imageIds[im.name] + ' 0 R'; }).join(' ') + ' >>'
        : '';
      var pageIds = [], contentIds = [];
      pages.forEach(function (p) {
        var stream = p.join('\n');
        contentIds.push(obj('<< /Length ' + pdfBytes(stream).length + ' >>\nstream\n' + stream + '\nendstream'));
        pageIds.push(0);
      });
      var pagesId = objects.length + pageIds.length + 1;
      pages.forEach(function (p, i) {
        pageIds[i] = obj('<< /Type /Page /Parent ' + pagesId + ' 0 R /MediaBox [0 0 ' + W + ' ' + H + '] ' +
          '/Resources << /Font << /F1 ' + fontR + ' 0 R /F2 ' + fontB + ' 0 R /F3 ' + fontS + ' 0 R /F4 ' + fontSB + ' 0 R >>' + xobjectDict + ' >> /Contents ' + contentIds[i] + ' 0 R >>');
      });
      obj('<< /Type /Pages /Kids [' + pageIds.map(function (id) { return id + ' 0 R'; }).join(' ') + '] /Count ' + total + ' >>');
      var infoId = obj('<< /Title (' + pdfEsc(title || 'nutriOS') + ') /Creator (nutriOS) >>');
      var catalogId = obj('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>');
      var chunks = [], offsets = [], len = 0;
      function push(s) { var b = typeof s === 'string' ? pdfBytes(s) : s; chunks.push(b); len += b.length; }
      push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
      objects.forEach(function (body, i) {
        offsets[i] = len;
        if (body && typeof body === 'object' && body.bytes) {
          push((i + 1) + ' 0 obj\n' + body.dict + '\nstream\n');
          push(body.bytes);
          push('\nendstream\nendobj\n');
        } else {
          push((i + 1) + ' 0 obj\n' + body + '\nendobj\n');
        }
      });
      var xref = len;
      push('xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n');
      offsets.forEach(function (off) {
        push(('0000000000' + off).slice(-10) + ' 00000 n \n');
      });
      push('trailer\n<< /Size ' + (objects.length + 1) + ' /Root ' + catalogId + ' 0 R /Info ' + infoId + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF');
      var all = new Uint8Array(len), pos = 0;
      chunks.forEach(function (b) { all.set(b, pos); pos += b.length; });
      return new Blob([all], { type: 'application/pdf' });
    };
    return doc;
  }

  // v93: PDF real respeita o template escolhido na prévia (6 estilos),
  // não só a cor do tema. Mesma linguagem visual do pdfTemplateCSS.
  function pdfRealStyle(th) {
    var tpl = pdfTemplate();
    var st = { tpl: tpl, margin: 40, k: 1, serif: false, title: 24, pageBg: '#ffffff',
      text: th.text, muted: th.muted, border: th.border, soft: th.soft, card: '#ffffff',
      accent: th.accent, accent2: th.accent2, headBg: th.headBg, headText: th.headText,
      tableHead: th.soft, footer: '#999999', kpiCards: null };
    if (tpl === 'editorial') { st.serif = true; st.headBg = '#ffffff'; st.headText = th.text; st.soft = '#ffffff'; st.tableHead = '#ffffff'; }
    if (tpl === 'minimal') { st.headBg = '#ffffff'; st.headText = '#111111'; st.accent = '#111111'; st.accent2 = '#111111'; st.soft = '#ffffff'; st.tableHead = '#ffffff'; st.text = '#111111'; }
    if (tpl === 'dark') { st.pageBg = th.dark; st.headBg = '#262626'; st.headText = '#f5f5f4'; st.text = '#f5f5f4'; st.muted = '#b8b8b2'; st.border = '#454545'; st.soft = '#242424'; st.card = '#202020'; st.tableHead = '#2b2b2b'; st.footer = '#9a9a94'; st.accent = th.accent2; }
    if (tpl === 'compacto') { st.margin = 28; st.k = 0.84; st.title = 19; }
    if (tpl === 'revista') { st.title = 33; st.kpiCards = [th.accent, th.dark, th.accent2, th.dark]; }
    return st;
  }
  function pdfCover(doc, th, brand, title, metaLines) {
    var st = doc.st || pdfRealStyle(th);
    var top = doc.y(), ts = st.title;
    var titleLines = pdfWrap(title, ts, true, doc.cw - 40);
    var lh = ts * 1.18, metaLh = 15 * st.k;
    var h = (30 + titleLines.length * lh + metaLines.length * metaLh + 16) * (st.tpl === 'compacto' ? 0.9 : 1);
    if (st.tpl === 'revista') {
      var mix = function (a, b, t) { var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
        var c = [16, 8, 0].map(function (sh) { return Math.round(((pa >> sh) & 255) + (((pb >> sh) & 255) - ((pa >> sh) & 255)) * t); });
        return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join(''); };
      for (var gi = 0; gi < 36; gi++) { var gt = gi / 35;
        doc.rect(doc.M + doc.cw * gi / 36, top, doc.cw / 36 + 1, h, gt < .5 ? mix(th.accent, th.dark, gt * 2) : mix(th.dark, th.accent2, (gt - .5) * 2)); }
    } else if (st.tpl === 'editorial' || st.tpl === 'minimal') {
      doc.rect(doc.M, top, doc.cw, h, '#ffffff');
      if (st.tpl === 'editorial') doc.rect(doc.M, top, 6, h, th.accent);
      else doc.line(doc.M, top - h + 2, doc.M + doc.cw, '#111111', 2.4);
    } else {
      doc.rect(doc.M, top, doc.cw, h, st.headBg, st.tpl === 'dark' ? st.border : null);
    }
    var x = doc.M + (st.tpl === 'editorial' ? 22 : st.tpl === 'minimal' ? 0 : 20);
    var yy = top - 15 * st.k;
    doc.text(x, yy, brand.toUpperCase(), 9, true, st.tpl === 'editorial' ? th.accent : st.tpl === 'minimal' ? st.muted : st.headText);
    yy -= 11;
    titleLines.forEach(function (ln) { doc.text(x, yy, ln, ts, st.tpl !== 'editorial', st.headText); yy -= lh; });
    yy -= 2;
    metaLines.forEach(function (ln) { doc.text(x, yy, ln, 10, false, st.headText); yy -= metaLh; });
    if (st.tpl === 'classico' || st.tpl === 'compacto') doc.rect(doc.M, top - h + 5, doc.cw, 5, th.accent);
    if (st.tpl === 'revista') doc.rect(doc.M, top - h + 8, doc.cw, 8, th.accent2);
    doc.setY(top - h - 12 * st.k);
  }
  function pdfFileName(base, patient) {
    var clean = function (s) {
      return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'nutriOS';
    };
    return clean(base) + (patient && patient.name ? '-' + clean(patient.name) : '') + '.pdf';
  }
  function planPdfBlob(plan, opts) {
    var c = cfg(), patient = getPatient(plan.patientId), t = planTotals(plan), target = plan.target || {};
    var th = pdfTheme(), st = pdfRealStyle(th), doc = makePdfDoc(st);
    pdfCover(doc, th, 'nutriOS · Plano alimentar', plan.name, [
      'Paciente: ' + (patient ? patient.name : '—') + '    Profissional: ' + c.professionalName + (c.professionalRole ? ' · ' + c.professionalRole : ''),
      'Emitido em ' + dateBR(todayISO())
    ]);
    // KPIs
    var kpis = [
      ['ENERGIA', n(t.kcal, 0) + ' kcal', target.kcal ? 'meta ' + n(target.kcal, 0) + ' kcal' : ''],
      ['PROTEÍNAS', n(t.p, 1) + ' g', target.p ? 'meta ' + n(target.p, 0) + ' g' : ''],
      ['CARBOIDRATOS', n(t.c, 1) + ' g', target.c ? 'meta ' + n(target.c, 0) + ' g' : ''],
      ['GORDURAS', n(t.fat, 1) + ' g', target.f ? 'meta ' + n(target.f, 0) + ' g' : '']
    ];
    var kw = (doc.cw - 24) / 4, ky = doc.y();
    kpis.forEach(function (k, i) {
      var x = doc.M + i * (kw + 8);
      var kbg = st.kpiCards ? st.kpiCards[i] : st.soft;
      var kink = st.kpiCards ? '#ffffff' : st.text, ksoft = st.kpiCards ? '#e8e8e8' : st.muted;
      if (st.tpl === 'editorial') { doc.rect(x, ky, kw, 58, '#ffffff'); doc.line(x, ky - 2, x + kw, th.accent, 2); }
      else doc.rect(x, ky, kw, 58, kbg, st.kpiCards ? null : st.border);
      doc.text(x + 10, ky - 8, k[0], 7.5, true, ksoft);
      doc.text(x + 10, ky - 22, k[1], 15, true, kink);
      if (k[2]) doc.text(x + 10, ky - 42, k[2], 8.5, false, ksoft);
    });
    doc.setY(ky - 58 - 12);
    var cols = [196, 58, 112, 42, 36, 36, 35].map(function (v) { return v * doc.cw / 515; });
    (plan.meals || []).forEach(function (m, mi) {
      var mt = mealTotals(m);
      doc.ensure(64);
      if (st.tpl === 'editorial') { doc.rect(doc.M, doc.y(), 26, 26, '#ffffff', th.accent); doc.text(doc.M, doc.y() - 5, String(mi + 1), 13, true, th.accent, 'center', 26); } else { doc.rect(doc.M, doc.y(), 26, 26, st.accent); doc.text(doc.M, doc.y() - 5, String(mi + 1), 13, true, '#ffffff', 'center', 26); }
      doc.text(doc.M + 36, doc.y() - 1, m.name, 14, true, st.text);
      doc.text(doc.M + 36, doc.y() - 19, (m.time ? m.time + ' · ' : '') + (m.items || []).length + ' itens', 9, false, st.muted);
      doc.text(doc.M + doc.cw - 110, doc.y() - 1, n(mt.kcal, 0) + ' kcal', 15, true, st.accent, 'right', 110);
      doc.gap(36 * st.k);
      if (!(m.items || []).length) {
        doc.para(doc.M, 'Sem alimentos cadastrados nesta refeição.', 10, false, st.muted, doc.cw);
        doc.gap(10 * st.k);
        return;
      }
      var heads = ['ALIMENTO', 'QTD', 'MEDIDA CASEIRA', 'KCAL', 'P (g)', 'C (g)', 'G (g)'];
      doc.ensure(20);
      var hx = doc.M;
      heads.forEach(function (hd, ci) {
        doc.text(hx, doc.y(), hd, 7.5, true, st.muted, ci >= 3 ? 'right' : 'left', cols[ci] - 6);
        hx += cols[ci];
      });
      doc.gap(12 * st.k);
      doc.line(doc.M, doc.y(), doc.M + doc.cw, st.border, 1.4);
      doc.gap(6 * st.k);
      (m.items || []).forEach(function (it) {
        var f = FOOD_MAP[it.foodId]; if (!f) return;
        var mm = itemMacros(it);
        var nameLines = pdfWrap(f.name + (it.flagged ? ' [ALÉRGENO]' : ''), 10, true, cols[0] - 8);
        var measLines = pdfWrap(bestMeasure(f, it.grams), 9.5, false, cols[2] - 8);
        var rows = Math.max(nameLines.length, measLines.length), rh = rows * 13 + 5;
        doc.ensure(rh + 4);
        var ry = doc.y();
        nameLines.forEach(function (ln, li) { doc.text(doc.M, ry - li * 13, ln, 10, true, st.text); });
        doc.text(doc.M + cols[0], ry, n(it.grams, 0) + ' g', 10, false, st.text);
        measLines.forEach(function (ln, li) { doc.text(doc.M + cols[0] + cols[1], ry - li * 13, ln, 9.5, false, st.muted); });
        var nums = [n(mm.kcal, 0), n(mm.p, 1), n(mm.c, 1), n(mm.fat, 1)], nx = doc.M + cols[0] + cols[1] + cols[2];
        nums.forEach(function (v, ci) {
          doc.text(nx, ry, v, 10, ci === 0, st.text, 'right', cols[3 + ci] - 6);
          nx += cols[3 + ci];
        });
        doc.gap(rh);
        doc.line(doc.M, doc.y() + 3, doc.M + doc.cw, st.border, 0.6);
      });
      doc.ensure(30);
      doc.rect(doc.M, doc.y(), doc.cw, 24, st.soft);
      doc.text(doc.M + 10, doc.y() - 6, 'Total da refeição', 9.5, false, st.muted);
      doc.text(doc.M + doc.cw - 260, doc.y() - 6,
        n(mt.kcal, 0) + ' kcal · P ' + n(mt.p, 1) + ' g · C ' + n(mt.c, 1) + ' g · G ' + n(mt.fat, 1) + ' g',
        9.5, true, st.text, 'right', 250);
      doc.gap((24 + 12) * st.k);
    });
    if (plan.guidance) {
      doc.ensure(40);
      doc.text(doc.M, doc.y(), 'Orientações', 13, true, st.text); doc.gap(20 * st.k);
      doc.para(doc.M, plan.guidance, 10.5, false, st.text, doc.cw);
      doc.gap(6 * st.k);
    }
    if (plan.waterGoal) { doc.para(doc.M, 'Meta de água: ' + plan.waterGoal, 10.5, true, st.text, doc.cw); doc.gap(4 * st.k); }
    if (opts && opts.habitLink) {
      doc.ensure(64);
      doc.text(doc.M, doc.y(), 'Acompanhamento de hábitos', 13, true, st.text); doc.gap(19 * st.k);
      doc.para(doc.M, 'Abra o link, crie sua conta e registre seu dia e as cargas do treino:', 10, false, st.muted, doc.cw);
      doc.para(doc.M, opts.habitLink, 9, true, st.accent, doc.cw, 12);
      doc.gap(8 * st.k);
    }
    doc.ensure(38);
    doc.line(doc.M, doc.y(), doc.M + doc.cw, st.border, 1.2); doc.gap(8 * st.k);
    doc.para(doc.M, 'Elaborado por: ' + c.professionalName + (c.professionalRole ? ' — ' + c.professionalRole : ''), 9.5, true, st.text, doc.cw);
    doc.para(doc.M, 'Material educativo de apoio ao acompanhamento nutricional. Não substitui avaliação profissional individualizada.', 9, false, st.muted, doc.cw);
    return { blob: doc.finish(plan.name), fileName: pdfFileName('Plano-alimentar-' + plan.name, patient), patient: patient };
  }
  // v94: desenhos início/pico embutidos no PDF real. As imagens são
  // baixadas do CDN já usado na prévia, rasterizadas em JPEG no aparelho
  // e embutidas como XObject — o arquivo enviado abre com desenho, sem
  // depender de internet na hora de ler. Sem par conferido, entra o SVG
  // honesto músculo/equipamento (nunca desenho de outro exercício).
  var pdfIllustrationCache = {};
  function pdfSvgBlob(svg, th) {
    var styled = String(svg || '');
    var vb = /viewBox="([\d.\s-]+)"/.exec(styled);
    var dims = vb ? vb[1].trim().split(/\s+/).map(Number) : [0, 0, 212, 108];
    var w = Math.max(212, Math.round((dims[2] || 212) * 3));
    var h = Math.round(w * (dims[3] || 108) / (dims[2] || 212));
    styled = styled.replace(/<svg([^>]*)>/, '<svg$1 xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '">' +
      '<style>' + pdfExecCSS(th) +
      '.illustration-backdrop{fill:#f4f4f2}.anat-body,.anat-head{fill:#e8e8e6;stroke:#c9c9c6}' +
      '.anat-detail{fill:none;stroke:#c9c9c6;stroke-width:.7}.muscle-primary{fill:#d81f3e}.muscle-secondary{fill:#f3a6b4}' +
      '.muscle-fiber{fill:none;stroke:rgba(255,255,255,.75);stroke-width:.8;stroke-linecap:round}' +
      '.anat-label{font-size:6.5px;fill:#777;letter-spacing:.12em;font-family:Arial}</style>');
    return new Blob([styled], { type: 'image/svg+xml;charset=utf-8' });
  }
  function pdfRasterize(blob, bg) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        try {
          var scale = Math.min(1, 640 / Math.max(1, img.naturalWidth || img.width));
          var w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
          var h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = bg || '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          canvas.toBlob(function (jpg) {
            if (!jpg) { reject(new Error('jpeg')); return; }
            jpg.arrayBuffer().then(function (buf) {
              resolve({ bytes: new Uint8Array(buf), w: w, h: h });
            }, reject);
          }, 'image/jpeg', 0.84);
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image')); };
      img.src = url;
    });
  }
  function loadPdfIllustration(exercise, th) {
    var sources = null;
    try {
      sources = (workoutModule && workoutModule.executionIllustrationSources)
        ? workoutModule.executionIllustrationSources(exercise) : null;
    } catch (e) { sources = null; }
    if (!sources) return Promise.resolve(null);
    var key = sources.images
      ? sources.images.map(function (i) { return i.src; }).join('|')
      : 'svg:' + String(sources.svg || '').length + ':' + String(exercise && exercise.name || '');
    if (pdfIllustrationCache[key]) return pdfIllustrationCache[key];
    var promise;
    if (sources.images && sources.images.length) {
      promise = Promise.all(sources.images.map(function (item) {
        return fetch(item.src, { mode: 'cors', referrerPolicy: 'no-referrer' })
          .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.blob(); })
          .then(function (blob) { return pdfRasterize(blob, sources.dark ? '#1d2320' : '#ffffff'); })
          .then(function (jpeg) { return { jpeg: jpeg, label: item.label || '' }; });
      })).then(function (items) {
        return { items: items, dark: !!sources.dark };
      }).catch(function () {
        if (!sources.fallbackSvg) return null;
        return pdfRasterize(pdfSvgBlob(sources.fallbackSvg, th), '#ffffff')
          .then(function (jpeg) { return { items: [{ jpeg: jpeg, label: '' }], dark: false }; })
          .catch(function () { return null; });
      });
    } else if (sources.svg) {
      promise = pdfRasterize(pdfSvgBlob(sources.svg, th), '#ffffff')
        .then(function (jpeg) { return { items: [{ jpeg: jpeg, label: '' }], dark: false }; })
        .catch(function () { return null; });
    } else {
      promise = Promise.resolve(null);
    }
    promise = Promise.race([
      promise,
      new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 9000); })
    ]);
    pdfIllustrationCache[key] = promise;
    return promise;
  }
  function loadWorkoutIllustrations(w, th) {
    var jobs = [];
    (w.sessions || []).forEach(function (s, si) {
      (s.exercises || []).forEach(function (ex, i) {
        var f = window.EXERCICIOS_MOVEKIT && window.EXERCICIOS_MOVEKIT.find(function (e) { return e.id === (ex.movekitId || ex.delavierId); });
        if (!f && ex.customExerciseId) f = (state.customExercises || []).find(function (e) { return e.id === ex.customExerciseId; });
        var execEx = Object.assign({}, f || {}, ex, { name: ex.name || (f && f.name) || 'Exercício' });
        jobs.push(loadPdfIllustration(execEx, th).then(function (illus) {
          return { key: si + ':' + i, illus: illus };
        }));
      });
    });
    return Promise.all(jobs).then(function (list) {
      var map = {};
      list.forEach(function (x) { map[x.key] = x.illus; });
      return map;
    });
  }
  function drawPdfIllustration(doc, st, illus, x, top, w, h) {
    doc.rect(x, top, w, h, illus && illus.dark ? '#1d2320' : st.soft, st.border);
    if (!illus || !illus.items || !illus.items.length) {
      doc.text(x, top - h / 2 + 6, 'Desenho indisponível', 8.5, false, st.muted, 'center', w);
      return;
    }
    var n = illus.items.length, gap = 6, labelH = 14;
    var boxW = (w - gap * (n + 1)) / n, boxH = h - labelH - 8;
    illus.items.forEach(function (item, i) {
      var bx = x + gap + i * (boxW + gap);
      var ratio = Math.min(boxW / item.jpeg.w, boxH / item.jpeg.h);
      var iw = item.jpeg.w * ratio, ih = item.jpeg.h * ratio;
      var name = doc.addImage(item.jpeg);
      doc.image(name, bx + (boxW - iw) / 2, top - 4 - (boxH - ih) / 2, iw, ih);
      if (item.label) {
        doc.text(bx, top - h + labelH - 3, item.label, 7.5, true,
          illus.dark ? '#f5f5f4' : st.muted, 'center', boxW);
      }
    });
  }
  function workoutPdfBlob(w, illustrations, opts) {
    var c = cfg(), p = getPatient(w.patientId), th = pdfTheme(), st = pdfRealStyle(th), doc = makePdfDoc(st);
    pdfCover(doc, th, 'nutriOS · Plano de treino', w.name, [
      'Paciente: ' + (p ? p.name : '—') + '    Objetivo: ' + (w.goal || '—'),
      'Emitido em ' + dateBR(todayISO()) + '    Profissional: ' + c.professionalName,
      'Registro de 1 mês · Semanas 1, 2, 3 e 4'
    ]);
    doc.para(doc.M, 'Como usar: em cada exercício, siga o desenho de início e pico. A cada treino, anote na semana correspondente o peso usado e as reps feitas em cada série.', 10, false, st.muted, doc.cw, 14);
    doc.gap(10 * st.k);
    (w.sessions || []).forEach(function (s, si) {
      doc.ensure(58);
      doc.text(doc.M, doc.y(), 'Sessão ' + (si + 1) + ': ' + s.name, 14, true, st.accent);
      doc.gap(19 * st.k);
      doc.para(doc.M, 'Datas — Semana 1: __________    Semana 2: __________    Semana 3: __________    Semana 4: __________', 9.5, false, st.muted, doc.cw, 13);
      doc.gap(4 * st.k);
      doc.line(doc.M, doc.y(), doc.M + doc.cw, st.border, 1.4);
      doc.gap(13 * st.k);
      if (!(s.exercises || []).length) {
        doc.para(doc.M, 'Sem exercícios cadastrados nesta sessão.', 10, false, st.muted, doc.cw);
        doc.gap(10 * st.k);
      }
      (s.exercises || []).forEach(function (ex, i) {
        var f = window.EXERCICIOS_MOVEKIT && window.EXERCICIOS_MOVEKIT.find(function (e) { return e.id === (ex.movekitId || ex.delavierId); });
        var total = parseInt(String(ex.sets || '3'), 10);
        if (!isFinite(total) || total < 1) total = 3;
        total = Math.min(total, 12);
        var rowH = st.tpl === 'compacto' ? 20 : 23;
        var tableH = 34 + total * rowH;
        var illusH = st.tpl === 'compacto' ? 96 : 112;
        doc.ensure(illusH + tableH + 78);
        doc.para(doc.M, (i + 1) + '. ' + (ex.name || (f ? f.name : 'Exercício')), 12.5, true, st.text, doc.cw, 16);
        var topY = doc.y(), illusW = 198, leftW = doc.cw - illusW - 12;
        if (f && f.musculos) doc.para(doc.M, f.musculos, 9.5, true, st.accent, leftW, 13);
        doc.para(doc.M, (ex.sets || '3') + ' séries × ' + (ex.reps || '10-12') + ' · carga inicial ' + (ex.load || '—') +
          ' · descanso ' + (ex.descanso || ex.rest || '60-90s') + (f && f.equipamento ? ' · ' + f.equipamento : ''), 10.5, false, st.text, leftW, 14);
        if (ex.notes) doc.para(doc.M, ex.notes, 9.5, false, st.muted, leftW, 13);
        var leftEnd = doc.y();
        drawPdfIllustration(doc, st, illustrations && illustrations[si + ':' + i],
          doc.M + doc.cw - illusW, topY, illusW, illusH);
        doc.setY(Math.min(leftEnd, topY - illusH) - 7);
        var execEx = Object.assign({}, f || {}, ex, { name: ex.name || (f && f.name) || 'Exercício' });
        var cue = (workoutModule && workoutModule.executionCue) ? workoutModule.executionCue(execEx) : '';
        if (cue && ex.notes && cue === ex.notes) cue = (f && f.notes) || '';
        if (cue && cue !== ex.notes) doc.para(doc.M, 'Como executar: ' + cue, 9.5, false, st.muted, doc.cw, 13);
        doc.gap(5 * st.k);
        // Tabela do mês inteiro: série x (peso/reps em cada semana).
        var scale = doc.cw / 515;
        var fixed = [36, 63], weekW = (515 - fixed[0] - fixed[1]) / 4;
        var cols = [fixed[0] * scale, fixed[1] * scale];
        for (var wk0 = 0; wk0 < 4; wk0++) cols.push(weekW * scale);
        var hx = doc.M, hy = doc.y();
        doc.rect(doc.M, hy, doc.cw, 34, st.tableHead, st.border);
        doc.text(hx, hy - 10, 'SÉRIE', 8, true, st.text, 'center', cols[0]);
        doc.text(hx + cols[0], hy - 10, 'REPS ALVO', 8, true, st.text, 'center', cols[1]);
        var wx = hx + cols[0] + cols[1];
        for (var wk = 1; wk <= 4; wk++) {
          var weekBg = st.tpl === 'editorial' || st.tpl === 'minimal' ? st.tableHead : st.accent;
          var weekInk = st.tpl === 'editorial' || st.tpl === 'minimal' ? st.accent : '#ffffff';
          doc.rect(wx, hy, cols[1 + wk], 18, weekBg, st.border);
          doc.text(wx, hy - 4, 'SEMANA ' + wk, 8.5, true, weekInk, 'center', cols[1 + wk]);
          doc.text(wx, hy - 21, 'Peso', 8, true, st.muted, 'center', cols[1 + wk] / 2);
          doc.text(wx + cols[1 + wk] / 2, hy - 21, 'Reps', 8, true, st.muted, 'center', cols[1 + wk] / 2);
          wx += cols[1 + wk];
        }
        doc.gap(34);
        for (var r = 1; r <= total; r++) {
          doc.ensure(rowH + 4);
          var ry = doc.y();
          if (r % 2 === 0) doc.rect(doc.M, ry, doc.cw, rowH, st.soft);
          doc.rect(doc.M, ry, doc.cw, rowH, null, st.border);
          doc.text(doc.M, ry - (rowH / 2 - 4), String(r), 10, true, st.text, 'center', cols[0]);
          doc.text(doc.M + cols[0], ry - (rowH / 2 - 4), String(ex.reps || '10-12'), 9.5, false, st.text, 'center', cols[1]);
          var vx = doc.M;
          cols.forEach(function (cw2, ci) {
            if (ci > 0) doc.vline(vx, ry, ry - rowH, st.border, 0.6);
            if (ci >= 2) doc.vline(vx + cw2 / 2, ry, ry - rowH, st.border, 0.6);
            vx += cw2;
          });
          doc.gap(rowH);
        }
        doc.gap(15 * st.k);
      });
    });
    if (w.notes) {
      doc.ensure(40);
      doc.text(doc.M, doc.y(), 'Orientações gerais', 13, true, st.text); doc.gap(20 * st.k);
      doc.para(doc.M, w.notes, 10.5, false, st.text, doc.cw);
      doc.gap(10 * st.k);
    }
    if (opts && opts.habitLink) {
      doc.ensure(64);
      doc.text(doc.M, doc.y(), 'Acompanhamento de hábitos', 13, true, st.text); doc.gap(19 * st.k);
      doc.para(doc.M, 'Abra o link, crie sua conta e registre seu dia e as cargas deste treino:', 10, false, st.muted, doc.cw);
      doc.para(doc.M, opts.habitLink, 9, true, st.accent, doc.cw, 12);
      doc.gap(8 * st.k);
    }
    doc.ensure(52);
    doc.line(doc.M, doc.y(), doc.M + doc.cw, st.border, 1.2); doc.gap(8 * st.k);
    doc.para(doc.M, 'Gerado pelo nutriOS — ferramenta de apoio ao profissional. Não substitui avaliação individualizada.', 9, false, st.muted, doc.cw);
    doc.para(doc.M, 'Ilustrações de execução: RepDB (repdb.co), Workout Guide/Bryl Lim e wger, com créditos e licenças no aplicativo; desenhos esquemáticos nos demais exercícios.', 8.5, false, st.muted, doc.cw);
    return { blob: doc.finish(w.name), fileName: pdfFileName('Treino-' + w.name, p), patient: p };
  }
  function pdfForKind(kind, id) {
    if (kind === 'treino') {
      var w = (state.workouts || []).find(function (x) { return x.id === id; });
      return w ? workoutPdfBlob(w) : null;
    }
    var plan = getPlan(id);
    return plan ? planPdfBlob(plan) : null;
  }
  var pdfReadyCache = {};
  function pdfCacheKey(kind, id) {
    var base = kind + ':' + id + ':' + pdfTemplate() + ':' + (cfg().defaultTheme || '');
    try {
      var obj = kind === 'treino'
        ? (state.workouts || []).find(function (x) { return x.id === id; })
        : getPlan(id);
      var json = JSON.stringify(obj || {}), hash = 0;
      for (var i = 0; i < json.length; i++) hash = ((hash << 5) - hash + json.charCodeAt(i)) | 0;
      return base + ':' + json.length + ':' + hash;
    } catch (e) { return base; }
  }
  function preparePdfFile(kind, id) {
    var key = pdfCacheKey(kind, id);
    if (pdfReadyCache[key]) return pdfReadyCache[key];
    var promise;
    if (kind === 'treino') {
      var w = (state.workouts || []).find(function (x) { return x.id === id; });
      if (!w) return Promise.resolve(null);
      promise = loadWorkoutIllustrations(w, pdfTheme())
        .then(function (illustrations) { return workoutPdfBlob(w, illustrations); })
        .catch(function () { return workoutPdfBlob(w, {}); });
    } else {
      promise = Promise.resolve().then(function () { return pdfForKind(kind, id); });
    }
    pdfReadyCache[key] = promise;
    promise.then(function (file) {
      if (file) pdfReadyCache[key + ':file'] = file;
    }).catch(function () { delete pdfReadyCache[key]; });
    return promise;
  }
  function readyPdfFile(kind, id) {
    return pdfReadyCache[pdfCacheKey(kind, id) + ':file'] || null;
  }
  function downloadPdfFile(file) {
    var url = URL.createObjectURL(file.blob);
    var a = document.createElement('a');
    a.href = url; a.download = file.fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  // Compartilha o ARQUIVO .pdf (folha do sistema → WhatsApp). Sem Web
  // Share de arquivo, baixa o PDF pra anexar manualmente. Nunca texto.
  function sharePdfFile(kind, id) {
    var file = readyPdfFile(kind, id);
    if (!file) {
      toast('Preparando PDF com os desenhos…');
      preparePdfFile(kind, id).then(function (prepared) {
        if (!prepared) { toast('Não foi possível gerar o PDF. Tenta de novo.', true); return; }
        sharePreparedPdfFile(kind, prepared);
      }).catch(function () { toast('Não foi possível gerar o PDF. Tenta de novo.', true); });
      return;
    }
    sharePreparedPdfFile(kind, file);
  }
  function sharePreparedPdfFile(kind, file) {
    var pdfFile = null;
    try { pdfFile = new File([file.blob], file.fileName, { type: 'application/pdf' }); } catch (e) { pdfFile = null; }
    var first = file.patient && file.patient.name ? String(file.patient.name).split(' ')[0] : '';
    var shareData = pdfFile ? {
      files: [pdfFile],
      title: file.fileName.replace(/\.pdf$/, ''),
      text: (first ? 'Oi, ' + first + '! ' : 'Oi! ') + 'Segue seu ' + (kind === 'treino' ? 'plano de treino' : 'plano alimentar') + ' em PDF.'
    } : null;
    if (shareData && navigator.share && (!navigator.canShare || navigator.canShare(shareData))) {
      navigator.share(shareData).then(function () {
        toast('PDF enviado.');
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return; // ele cancelou a folha
        downloadPdfFile(file);
        toast('Compartilhar falhou: PDF baixado. Anexa o arquivo no WhatsApp.', true);
      });
      return;
    }
    downloadPdfFile(file);
    toast('PDF baixado: ' + file.fileName + '. Anexa o arquivo no WhatsApp.');
  }

  // v95: pacote da paciente — dieta PDF + treino PDF + link de hábitos
  // numa folha de compartilhamento só (WhatsApp recebe 2 documentos e a
  // mensagem com o link). Prepara antes do toque final pra não perder o
  // gesto do iPhone gerando PDF/link depois do clique de compartilhar.
  var patientPackage = null;
  function patientPackageMessage(pkg) {
    var first = pkg.patient && pkg.patient.name ? String(pkg.patient.name).split(' ')[0] : '';
    return 'Oi' + (first ? ', ' + first : '') + '! Segue seu pacote completo:\n' +
      '1) Dieta em PDF anexada\n' +
      '2) Treino em PDF anexado, com desenhos e tabela das semanas 1 a 4\n' +
      '3) Acompanhamento de hábitos: ' + pkg.link + '\n\n' +
      'Abre o link, cria sua conta com e-mail e senha, preenche como foi seu dia, registra as cargas do treino série a série e toca em enviar.';
  }
  function setPackageStatus(html, isErr) {
    var box = document.getElementById('patient-package-status');
    if (box) box.innerHTML = '<div class="' + (isErr ? 'alert-box' : 'info-box') + '">' + icon(isErr ? 'alert' : 'info') + '<div>' + html + '</div></div>';
  }
  function openPatientPackage(patientId) {
    var p = getPatient(patientId);
    if (!p) return;
    var plans = plansForPatient(p.id), workouts = getWorkouts(p.id);
    if (!plans.length || !workouts.length) {
      toast('Complete a dieta e o treino antes de enviar o pacote.', true);
      return;
    }
    var logged = !!(window.NutriCloud && window.NutriCloud.isLoggedIn());
    patientPackage = { patient: p, patientId: p.id, planId: plans[0].id, workoutId: workouts[0].id,
      link: '', linkWorkoutId: '', dietFile: null, workoutFile: null, ready: false };
    var selectHTML = function (id, label, items) {
      if (items.length < 2) return '<div class="small"><span class="muted">' + label + ':</span> <strong>' + esc(items[0].name) + '</strong></div>';
      return '<label class="field"><span class="field-label">' + label + '</span><select id="' + id + '">' +
        items.map(function (it) { return '<option value="' + esc(it.id) + '">' + esc(it.name) + '</option>'; }).join('') + '</select></label>';
    };
    var body = '<div class="stack" style="gap:12px">' +
      '<p class="small muted" style="margin:0">Prepara os dois PDFs e gera um link novo de acompanhamento já com o treino atual. Depois, um toque abre a folha de compartilhamento: escolha <strong>WhatsApp</strong> e a paciente.</p>' +
      selectHTML('package-plan-sel', 'Dieta', plans) +
      selectHTML('package-workout-sel', 'Treino', workouts) +
      '<div class="small muted">✓ Dieta em PDF &nbsp;·&nbsp; ✓ Treino em PDF com desenhos &nbsp;·&nbsp; ✓ Link de hábitos na mensagem</div>' +
      (logged ? '' : '<div class="alert-box">' + icon('alert') + '<div>Entre na sua conta em <strong>Configurações → Conta e sincronização</strong> para gerar o link de hábitos.</div></div>') +
      '<div id="patient-package-status"></div>' +
      '<div id="patient-package-link"></div></div>';
    var foot = '<button type="button" class="btn btn-secondary" data-act="close-modal">Fechar</button>' +
      '<button type="button" class="btn btn-ghost" id="patient-package-fallback" data-act="fallback-patient-package" disabled>Baixar + copiar link</button>' +
      '<button type="button" class="btn btn-secondary" id="patient-package-prepare" data-act="prepare-patient-package"' + (logged ? '' : ' disabled') + '>Preparar pacote</button>' +
      '<button type="button" class="btn" id="patient-package-share" data-act="share-patient-package" disabled>Compartilhar no WhatsApp</button>';
    var wrap = openModal('Pacote completo · ' + p.name, body, foot);
    [['package-plan-sel', 'planId'], ['package-workout-sel', 'workoutId']].forEach(function (pair) {
      var sel = wrap.querySelector('#' + pair[0]);
      if (!sel) return;
      sel.addEventListener('change', function () {
        patientPackage[pair[1]] = sel.value;
        patientPackage.ready = false;
        patientPackage.dietFile = null;
        patientPackage.workoutFile = null;
        var share = document.getElementById('patient-package-share');
        var fallback = document.getElementById('patient-package-fallback');
        if (share) share.disabled = true;
        if (fallback) fallback.disabled = true;
        setPackageStatus('Seleção mudou. Toque em <strong>Preparar pacote</strong> de novo.');
      });
    });
  }
  function preparePatientPackage(el) {
    var pkg = patientPackage;
    if (!pkg) return;
    var plan = getPlan(pkg.planId);
    if (!plan) { toast('Dieta não encontrada.', true); return; }
    guardPlanSafety(plan, 'enviar este pacote', function () {
      el.disabled = true;
      el.textContent = 'Preparando...';
      setPackageStatus('Gerando dieta, treino com desenhos e link de acompanhamento...');
      var linkPromise = (pkg.link && pkg.linkWorkoutId === pkg.workoutId)
        ? Promise.resolve(pkg.link)
        : createHabitInvite(pkg.patient);
      linkPromise.then(function (link) {
        var workout = getWorkouts(pkg.patientId).find(function (w) { return w.id === pkg.workoutId; });
        if (!workout) throw new Error('Treino não encontrado.');
        return Promise.all([
          Promise.resolve(planPdfBlob(plan, { habitLink: link })),
          loadWorkoutIllustrations(workout, pdfTheme())
            .then(function (illustrations) { return workoutPdfBlob(workout, illustrations, { habitLink: link }); })
            .catch(function () { return workoutPdfBlob(workout, {}, { habitLink: link }); }),
          Promise.resolve(link)
        ]);
      }).then(function (res) {
        if (!res[0] || !res[1] || !res[2]) throw new Error('Não foi possível preparar todos os itens do pacote.');
        pkg.dietFile = res[0];
        pkg.workoutFile = res[1];
        pkg.link = res[2];
        pkg.linkWorkoutId = pkg.workoutId;
        pkg.ready = true;
        var linkBox = document.getElementById('patient-package-link');
        if (linkBox) linkBox.innerHTML = '<label class="field"><span class="field-label">Link de acompanhamento</span>' +
          '<input id="patient-package-link-input" readonly value="' + esc(pkg.link) + '"></label>';
        setPackageStatus('<strong>Pacote pronto.</strong> ' + esc(pkg.dietFile.fileName) + ' + ' + esc(pkg.workoutFile.fileName) + ' + link. Toque em compartilhar e escolha o WhatsApp.');
        var share = document.getElementById('patient-package-share');
        var fallback = document.getElementById('patient-package-fallback');
        if (share) share.disabled = false;
        if (fallback) fallback.disabled = false;
        el.textContent = 'Preparar de novo';
      }).catch(function (e) {
        pkg.ready = false;
        setPackageStatus(esc(e.message || 'Não foi possível preparar o pacote.'), true);
        toast(e.message || 'Não foi possível preparar o pacote.', true);
        el.textContent = 'Tentar de novo';
      }).finally(function () { el.disabled = false; });
    });
  }
  function fallbackPatientPackage() {
    var pkg = patientPackage;
    if (!pkg || !pkg.ready) return;
    downloadPdfFile(pkg.dietFile);
    setTimeout(function () { downloadPdfFile(pkg.workoutFile); }, 400);
    copyText(patientPackageMessage(pkg));
    toast('PDFs baixados e mensagem com o link copiada. Anexa os dois no WhatsApp.');
  }
  function sharePatientPackage() {
    var pkg = patientPackage;
    if (!pkg || !pkg.ready) { toast('Prepare o pacote primeiro.', true); return; }
    var files = [];
    try {
      files = [
        new File([pkg.dietFile.blob], pkg.dietFile.fileName, { type: 'application/pdf' }),
        new File([pkg.workoutFile.blob], pkg.workoutFile.fileName, { type: 'application/pdf' })
      ];
    } catch (e) { files = []; }
    var shareData = files.length === 2 ? {
      files: files,
      title: 'Pacote completo · ' + pkg.patient.name,
      text: patientPackageMessage(pkg)
    } : null;
    if (shareData && navigator.share && (!navigator.canShare || navigator.canShare(shareData))) {
      navigator.share(shareData).then(function () {
        toast('Pacote enviado: dieta, treino e link juntos.');
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        fallbackPatientPackage();
      });
      return;
    }
    fallbackPatientPackage();
  }

  // Ações da barra do PDF (v90: barra no DOM pai, listeners diretos).
  window.NutriOSPdfActions = {
    close: function () { closePdfOverlay(); },
    style: function (kind, id, template) {
      state.config = Object.assign({}, state.config, { pdfTemplate: template });
      saveState(); render();
      if (kind === 'treino') { printTreinoPDF(id); return; }
      var plan = getPlan(id);
      if (plan) openPdfWindow(planPrintHTML(plan), 'dieta', plan.id);
    },
    print: function (kind, id) {
      var file = readyPdfFile(kind, id);
      if (file) {
        downloadPdfFile(file);
        toast('PDF baixado: ' + file.fileName);
        return;
      }
      toast('Preparando PDF com os desenhos…');
      preparePdfFile(kind, id).then(function (prepared) {
        if (!prepared) { toast('Não foi possível gerar o PDF. Tenta de novo.', true); return; }
        downloadPdfFile(prepared);
        toast('PDF baixado: ' + prepared.fileName);
      }).catch(function () { toast('Não foi possível gerar o PDF. Tenta de novo.', true); });
    },
    add: function (kind, id) {
      closePdfOverlay();
      if (kind === 'treino') {
        if (workoutModule && workoutModule.openWorkoutExercisesModal) workoutModule.openWorkoutExercisesModal(id);
        else toast('Módulo de treino não carregado. Reabre o app e tenta de novo.', true);
      } else {
        var plan = getPlan(id);
        var meal = plan && (plan.meals || [])[0];
        if (meal) openAddFoodModal(plan.id, meal.id);
        else toast('Este plano ainda não tem refeição para acrescentar alimento.', true);
      }
    },
    whatsapp: function (kind, id) { sharePdfFile(kind, id); }
  };
  function openExportModal(planId) {
    const plan = getPlan(planId);
    if (!plan) return;
    const txt = planWhatsAppText(plan);
    const conflicts = planAllergenConflicts(plan);
    const body = '<div class="stack">' +
      (conflicts.length ? '<div class="alert-box">' + icon("alert") + '<div><strong>Alérgeno neste plano</strong><div>' +
        conflicts.map(function (c) { return esc(c.food.name) + " (" + esc(allergenLabelList(c.keys)) + ")"; }).join("; ") +
        '. Exportar pede confirmação.</div></div></div>' : '') +
      '<div class="card card-flat"><strong>PDF (imprimir/salvar)</strong><div class="small muted">Abre a visualização de impressão — no celular/tablet escolha “Salvar como PDF”. Layout A4 limpo.</div>' +
      '<button type="button" class="btn btn-block" style="margin-top:10px" data-act="print-pdf" data-id="' + esc(plan.id) + '">' + icon("doc") + ' Exportar PDF</button></div>' +
      '<div class="card card-flat"><strong>Arquivo para Word</strong><div class="small muted">Gera um arquivo .doc formatado, com nome da profissional, paciente, refeições, gramas, medidas caseiras e totais do dia.</div>' +
      '<button type="button" class="btn btn-block btn-secondary" style="margin-top:10px" data-act="download-doc" data-id="' + esc(plan.id) + '">' + icon("download") + ' Baixar documento .doc</button></div>' +
      '<div class="card card-flat"><strong>Resumo para WhatsApp</strong><div class="small muted">Texto limpo do plano para copiar ou abrir direto no WhatsApp.</div>' +
      '<div class="doc-preview" style="margin-top:10px">' + esc(txt) + '</div>' +
      '<div class="row" style="margin-top:10px"><button type="button" class="btn btn-secondary" data-act="copy-whatsapp" data-id="' + esc(plan.id) + '">' + icon("copy") + ' Copiar texto</button>' +
      '<button type="button" class="btn" data-act="share-pdf" data-id="' + esc(plan.id) + '">' + icon("check") + ' Abrir no WhatsApp</button></div></div>' +
      '</div>';
    openModal("Exportar e compartilhar", body, '<button type="button" class="btn btn-secondary" data-act="close-modal">Fechar</button>');
  }

  function anonymizeText(text, patient) {
    let out = String(text || "");
    const name = patient ? String(patient.name || "").trim() : "";
    if (name) out = out.replace(new RegExp(escapeRegExp(name), "gi"), "[PACIENTE]");
    out = out.replace(/(?:\+?55\s*)?\(?\d{2}\)?\s*\d{4,5}-?\s*\d{4}/g, "[TELEFONE]");
    out = out.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL]");
    out = out.replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[CPF]");
    return out;
  }
  function openNoteForm(note, presetPatientId) {
    const isNew = !note;
    note = note || { id: null, patientId: presetPatientId || (state.patients[0] && state.patients[0].id) || "", date: todayISO(), text: "" };
    if (!state.patients.length) { toast("Cadastre um paciente antes de escrever notas.", true); return; }
    const body = '<form id="form-note" data-form="note" data-id="' + esc(isNew ? "" : note.id) + '">' +
      '<div class="grid-2">' +
        fieldHTML("patientId", "Paciente *", note.patientId, { type: "select", options: state.patients.map(function (p) { return { value: p.id, label: p.name }; }) }) +
        fieldHTML("date", "Data *", note.date, { type: "date" }) +
      '</div>' +
      fieldHTML("text", "Nota da consulta *", note.text, { type: "textarea", error: "Escreva o conteúdo da nota." }) +
      '</form>';
    openModal(isNew ? "Nova nota de consulta" : "Editar nota", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-note" class="btn">Salvar nota</button>');
  }
  function openDiaryForm(entry, patientId) {
    const p = getPatient(patientId) || getPatient(ui.patientId);
    if (!p) { toast("Cadastre um paciente primeiro.", true); return; }
    const isNew = !entry;
    entry = entry || { id: null, date: todayISO(), category: "Observação", title: "", text: "", pinned: false };
    const body = '<form id="form-diary" data-form="diary" data-id="' + esc(isNew ? "" : entry.id) + '" data-patient="' + esc(p.id) + '">' +
      '<div class="small muted" style="margin-bottom:10px">Diário de <strong>' + esc(p.name) + '</strong> — observação privada do profissional.</div>' +
      '<div class="grid-2">' +
        fieldHTML("date", "Data *", entry.date, { type: "date" }) +
        fieldHTML("category", "Categoria", entry.category || "Observação", { type: "select", options: DIARY_CATEGORIES.map(function (c) { return { value: c, label: c }; }) }) +
      '</div>' +
      fieldHTML("title", "Título (opcional)", entry.title || "", { placeholder: "Ex.: relatou muita fome à noite" }) +
      fieldHTML("text", "Observação *", entry.text || "", { type: "textarea", error: "Escreva a observação." }) +
      '<label class="check-chip" style="width:100%;justify-content:flex-start;margin-top:10px"><input type="checkbox" name="pinned"' + (entry.pinned ? " checked" : "") + ' style="width:20px;height:20px;accent-color:var(--brand)"> Fixar no topo do diário</label>' +
      '</form>';
    openModal(isNew ? "Nova entrada do diário" : "Editar entrada do diário", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-diary" class="btn">Salvar entrada</button>');
  }
  function openAnonymizeModal(noteId) {
    const note = state.notes.find(function (x) { return x.id === noteId; });
    if (!note) return;
    const out = anonymizeText(note.text, getPatient(note.patientId));
    const body = '<div class="info-box" style="margin-bottom:12px">' + icon("shield") +
      '<div><strong>Cópia anonimizada para revisar</strong><div>Nome, telefone, e-mail e CPF foram substituídos por marcadores. Nada é enviado automaticamente: revisa e copie se quiser.</div></div></div>' +
      '<div class="doc-preview">' + esc(out) + '</div>';
    openModal("Anonimizar para IA", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Fechar</button>' +
      '<button type="button" class="btn" data-act="copy-anonymized" data-text="' + esc(out) + '">' + icon("copy") + ' Copiar texto anonimizado</button>');
  }

  function openMeasuresForm(patientId) {
    const p = getPatient(patientId) || getPatient(ui.patientId);
    if (!p) { toast("Cadastre um paciente primeiro.", true); return; }
    const m = p.measurements || {};
    const fld = function (name, label, min, max) {
      return fieldHTML(name, label, m[name] || "", { type: "number", step: "0.1", min: min, max: max, inputmode: "decimal" });
    };
    const body = '<form id="form-measures" data-form="patient-measures" data-id="' + esc(p.id) + '">' +
      '<div class="small muted" style="margin-bottom:10px">Circunferências de <strong>' + esc(p.name) + '</strong> em cm. Resultado ao vivo com base científica: % de gordura pelo método Navy (Hodgdon & Beckett, 1984), cintura e RCQ pelos cortes da OMS, RCE com corte 0,5 e IMC OMS.</div>' +
      '<div class="grid-2">' +
        fld("neck", "Pescoço (cm)", 20, 80) + fld("waist", "Cintura (cm)", 30, 250) +
        fld("hip", "Quadril (cm)", 40, 250) + fld("arm", "Braço (cm)", 10, 80) +
        fld("thigh", "Coxa (cm)", 20, 120) + fld("calf", "Panturrilha (cm)", 15, 80) +
        fieldHTML("weight", "Peso atual (kg)", p.weight || "", { type: "number", step: "0.1", min: 10, max: 400, inputmode: "decimal" }) +
        fieldHTML("date", "Data", todayISO(), { type: "date" }) +
      '</div>' +
      '<div class="card" style="margin-top:10px"><div class="eyebrow" style="margin-bottom:6px">Calculadora de medidas</div>' +
      '<div id="measures-results">' + measuresResultsHTML(p.sex, p.age, p.height, p.weight, m) + '</div></div></form>';
    openModal("Medidas e circunferências", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-measures" class="btn">Salvar medidas</button>');
  }
  function openEvoForm(patientId) {
    if (!state.patients.length) { toast("Cadastre um paciente primeiro.", true); return; }
    const pid = patientId || (ui.patientId || state.patients[0].id);
    const body = '<form id="form-evo" data-form="evo">' +
      fieldHTML("patientId", "Paciente *", pid, { type: "select", options: state.patients.map(function (p) { return { value: p.id, label: p.name }; }) }) +
      fieldHTML("date", "Data *", todayISO(), { type: "date" }) +
      '<div class="grid-2">' +
        fieldHTML("weight", "Peso (kg) *", "", { type: "number", step: "0.1", min: 10, max: 400, error: "Peso inválido (10-400 kg)." }) +
        fieldHTML("waist", "Cintura (cm)", "", { type: "number", step: "0.1", min: 30, max: 250 }) +
        fieldHTML("leanMass", "Massa magra (kg)", "", { type: "number", step: "0.1", min: 5, max: 200 }) +
        fieldHTML("bodyFat", "Gordura corporal (%) opcional", "", { type: "number", step: "0.1", min: 1, max: 80 }) +
      '</div></form>';
    openModal("Nova medição", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="submit" form="form-evo" class="btn">Registrar medição</button>');
  }

  function applyImportedState(parsed) {
    parsed = normalizeState(parsed);
    if (!parsed || !Array.isArray(parsed.patients) || !Array.isArray(parsed.plans)) {
      toast("Este arquivo não parece ser um backup do app.", true); return;
    }
    const counts = parsed.patients.length + " paciente(s), " + parsed.plans.length + " plano(s), " +
      parsed.appointments.length + " consulta(s), " + (parsed.workouts || []).length + " treino(s)";
    confirmAction("Importar backup", "O arquivo traz " + counts + ". Os dados atuais serão substituídos (também no outro aparelho, se sincronizar). Uma cópia de segurança do estado atual fica guardada neste navegador.", function () {
      snapshotState("antes-de-importar-backup");
      state = parsed;
      ui.sub = null; ui.tab = "hoje"; ui.planId = null; ui.patientId = null; ui.shoppingPlanId = null; ui.workoutPatientId = null;
      rebuildFoodMap(); saveState(); render(); toast("Backup importado com sucesso.");
    }, { okLabel: "Importar e substituir" });
  }
  function openEncryptedImportModal(rawText) {
    if (!subtleAvailable()) { toast("Este backup é criptografado, mas o navegador exige HTTPS (ou localhost) para decifrar.", true); return; }
    const body = '<form id="form-backup-import-pass" class="stack" data-form="backup-import">' +
      '<p class="small muted">Este backup está criptografado. Digite a senha usada na exportação.</p>' +
      fieldHTML("password", "Senha do backup", "", { type: "password" }) + '</form>';
    const wrap = openModal("Backup protegido por senha", body,
      '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
      '<button type="button" class="btn" data-act="decrypt-import">Desbloquear e importar</button>');
    wrap._rawBackupText = rawText;
    wrap.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); runEncryptedImport(wrap); });
  }
  function runEncryptedImport(wrap) {
    wrap = wrap || (ui.modalStack[ui.modalStack.length - 1]);
    if (!wrap) return;
    const form = wrap.querySelector("form");
    const pass = form.elements.password.value;
    if (!pass) { markInvalid(form, "password"); return; }
    decryptBackupJSON(wrap._rawBackupText, pass).then(function (parsed) {
      closeModal(wrap);
      applyImportedState(parsed);
    }).catch(function () {
      toast("Senha incorreta ou arquivo corrompido.", true);
    });
  }
  function exportBackup() { openExportBackupModal(); }
  function importBackupFile(file) {
    const reader = new FileReader();
    reader.onload = function () {
      const text = String(reader.result || "");
      let parsed;
      try { parsed = JSON.parse(text); }
      catch (e) { toast("Arquivo inválido: não foi possível ler o JSON.", true); return; }
      if (parsed && parsed.format === "enc-backup-v1") { openEncryptedImportModal(text); return; }
      applyImportedState(parsed);
    };
    reader.readAsText(file);
  }

  function safeFileName(name) {
    return String(name || "plano").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "plano";
  }
  function replaceItemWithAllergyCheck(plan, meal, item, food, grams) {
    function doReplace(flagged) {
      item.foodId = food.id;
      item.grams = grams;
      item.flagged = !!flagged;
      saveState(); render(); toast(food.name + " substituído(a) na refeição.");
    }
    const conflict = allergenConflict(food, getPatient(plan.patientId));
    if (conflict.length) {
      confirmAction("Alerta de alergia",
        food.name + " contém " + allergenLabelList(conflict) + ", que consta na ficha de " + patientName(plan.patientId) + ".",
        function () { doReplace(true); },
        { danger: true, okLabel: "Trocar mesmo assim", extra: "O item será marcado com o aviso de alérgeno no plano." });
    } else doReplace(false);
  }

  const ACTIONS = {
    "tab": function (el) { ui.tab = el.dataset.tab; ui.sub = null; render(); },
    "reload-app": function () { window.location.reload(); },
    "go-tab": function (el) { ui.tab = el.dataset.tab; ui.sub = null; render(); },
    "go-sub": function (el) { ui.tab = el.dataset.tab || "mais"; ui.sub = el.dataset.sub; render(); },
    "back": function () { ui.sub = null; render(); },
    "shopping-days": function (el) { ui.shoppingDays = Math.max(1, Math.min(30, Number(el.dataset.days) || 1)); render(); },
    "whatsapp-patient": function (el) {
      const pat = getPatient(el.dataset.id);
      if (pat) openWhatsAppTo(pat, "Oi, " + String(pat.name || "").split(" ")[0] + "! Tudo bem?");
    },
    "close-modal": function (el) { closeModal(el.closest(".modal-backdrop")); },
    "scroll-consultas": function () {
      const box = document.getElementById("consultas");
      if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    "new-appt": function (el) { openAppointmentForm(null, el.dataset.type); },
    "edit-appt": function (el) {
      const a = state.appointments.find(function (x) { return x.id === el.dataset.id; });
      if (a) openAppointmentForm(a);
    },
    "cycle-appt": function (el) {
      const a = state.appointments.find(function (x) { return x.id === el.dataset.id; });
      if (!a) return;
      const i = STATUS_ORDER.indexOf(a.status);
      a.status = STATUS_ORDER[(i + 1) % STATUS_ORDER.length];
      saveState(); render();
    },
    "complete-appt": function (el) { openCloseAppointment(el.dataset.id); },
    "new-patient": function () { openPatientForm(); },
    "open-patient": function (el) { ui.tab = "pacientes"; ui.sub = "paciente-ficha"; ui.patientId = el.dataset.id; render(); },
    "open-evo-for": function (el) { ui.tab = "evolucao"; ui.sub = null; ui.patientId = el.dataset.id; render(); },
    "edit-patient": function (el) { openPatientForm(getPatient(el.dataset.id)); },
    "delete-patient": function (el) {
      const p = getPatient(el.dataset.id);
      if (!p) return;
      confirmAction("Excluir paciente", "Excluir " + p.name + " e todos os planos, notas, medições e treinos vinculados?", function () {
        snapshotState("antes-de-excluir-paciente");
        const id = p.id;
        state.patients = state.patients.filter(function (x) { return x.id !== id; });
        ["appointments", "plans", "notes", "evolutions", "checkins", "packages", "payments", "workouts"].forEach(function (k) {
          state[k] = state[k].filter(function (x) { return x.patientId !== id; });
        });
        if (ui.patientId === id) { ui.patientId = null; ui.sub = null; }
        if (ui.selectedPlanPatient === id) ui.selectedPlanPatient = null;
        ui.planId = null; ui.notesPatientId = null; ui.shoppingPlanId = null; ui.dashPatientId = null; ui.checkinPatientId = null;
        saveState(); render(); toast("Paciente excluído.");
      }, { danger: true, extra: "Isso é irreversível e não dá para desfazer.", okLabel: "Excluir" });
    },
    "start-plan": function () { openPlanForm(); },
    "new-plan": function () { openPlanForm(); },
    "new-plan-for": function (el) { openPlanForm(el.dataset.id); },
    "open-plan": function (el) {
      const pl = getPlan(el.dataset.id);
      if (!pl) return;
      guardPlanSafety(pl, "abrir este plano", function () {
        ui.tab = "plano"; ui.sub = null; ui.planId = pl.id; ui.patientId = pl.patientId; ui.selectedPlanPatient = pl.patientId; render();
      }, { allergenOnly: true });
    },
    "manage-plan": function (el) { openManagePlanModal(el.dataset.id); },
    "duplicate-plan": function (el) {
      const pl = getPlan(el.dataset.id);
      if (!pl) return;
      guardPlanSafety(pl, "duplicar este plano", function () {
      const copy = JSON.parse(JSON.stringify(pl));
      copy.id = uid("pln");
      copy.name = pl.name + " (cópia)";
      (copy.meals || []).forEach(function (m) {
        m.id = uid("meal");
        (m.items || []).forEach(function (it) { it.id = uid("ali"); });
      });
      state.plans.push(copy);
      ui.planId = copy.id; ui.selectedPlanPatient = copy.patientId;
      closeModal(); saveState(); render(); toast("Plano duplicado.");
      }, { allergenOnly: true });
    },
    "save-template": function (el) {
      const pl = getPlan(el.dataset.id);
      if (!pl) return;
      state.planTemplates = state.planTemplates || [];
      const tpl = JSON.parse(JSON.stringify(pl));
      tpl.id = uid("tpl"); tpl.createdAt = new Date().toISOString();
      delete tpl.patientId;
      state.planTemplates.push(tpl);
      closeModal(); saveState(); render();
      toast("Modelo \"" + tpl.name + "\" salvo. Aplique em Mais → Modelos de plano.");
    },
    "apply-template": function (el) {
      const tpl = (state.planTemplates || []).find(function (x) { return x.id === el.dataset.id; });
      if (!tpl) return;
      if (!state.patients.length) { toast("Cadastre um paciente primeiro.", true); return; }
      const body = '<form id="form-apply-template" data-form="apply-template" data-id="' + esc(tpl.id) + '">' +
        fieldHTML("patientId", "Paciente *", state.patients[0].id, { type: "select", options: state.patients.map(function (p) { return { value: p.id, label: p.name }; }) }) +
        fieldHTML("name", "Nome do plano", tpl.name, {}) +
        '<div class="field-hint">Cria uma cópia editável para o paciente. O modelo original não muda. Confira alergias e metas antes de entregar.</div></form>';
      openModal("Aplicar modelo · " + tpl.name, body,
        '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
        '<button type="submit" form="form-apply-template" class="btn">Criar plano</button>');
    },
    "delete-template": function (el) {
      const tpl = (state.planTemplates || []).find(function (x) { return x.id === el.dataset.id; });
      if (!tpl) return;
      confirmAction("Excluir modelo", "Excluir o modelo \"" + tpl.name + "\"? Os planos já criados a partir dele não mudam.", function () {
        state.planTemplates = state.planTemplates.filter(function (x) { return x.id !== tpl.id; });
        saveState(); render(); toast("Modelo excluído.");
      }, { danger: true, okLabel: "Excluir modelo" });
    },
    "new-checkin": function (el) { openCheckinForm(el.dataset.id); },
    "portal-session": function (el) {
      const inv = habitInviteFromHash(); if (!inv) return;
      portalCollectDraft(inv); portalSaveHabitDraft(inv);
      ui.portalSessionId = el.dataset.id;
      const wrap = document.getElementById("portal-workout-wrap");
      if (wrap) { wrap.innerHTML = portalWorkoutHTML(inv); portalRefreshProgress(); }
    },
    "portal-check": function (el) {
      const inv = habitInviteFromHash(); const on = !el.classList.contains("on");
      el.classList.toggle("on", on); el.setAttribute("aria-pressed", String(on));
      portalRefreshProgress(); if (inv) portalCollectDraft(inv);
      if (on) portalStartRest(el);
      if (navigator.vibrate) navigator.vibrate(on ? 25 : 10);
    },
    "portal-water": function (el) {
      const input = document.querySelector('[name="water"]'); if (!input) return;
      input.value = Math.min(10, Math.round(((Number(input.value) || 0) + Number(el.dataset.amount)) * 100) / 100);
      const inv = habitInviteFromHash(); if (inv) portalSaveHabitDraft(inv);
    },
    "portal-sleep": function (el) {
      const input = document.querySelector('[name="sleep"]'); if (!input) return;
      input.value = Math.max(0, Math.min(24, (Number(input.value) || 0) + Number(el.dataset.amount)));
      const inv = habitInviteFromHash(); if (inv) portalSaveHabitDraft(inv);
    },
    "portal-rest": async function (el) {
      const inv = habitInviteFromHash(); if (!inv) return;
      el.disabled = true;
      try {
        await portalSubmitEvent(inv, "rest", todayISO(), null, null, "");
        toast("Descanso registrado. Presença mantida, +10 XP.");
        ui.portalData = null; portalSaveHabitDraft(inv); loadPatientPortal(inv);
      } catch (e) { toast(e.message || "Não foi possível registrar o descanso.", true); el.disabled = false; }
    },
    "portal-repair": function () {
      const form = document.querySelector('[data-form="patient-habit-checkin"]');
      if (!form) return;
      form.elements.date.value = isoAddDays(todayISO(), -1);
      const det = document.querySelector(".portal-date"); if (det) det.open = true;
      form.scrollIntoView({ behavior: "smooth", block: "center" });
      toast("Registrando ontem. Feche o dia normalmente.");
    },
    "portal-ics": function () {
      const inv = habitInviteFromHash();
      const timeEl = document.getElementById("portal-reminder-time");
      const anchorEl = document.getElementById("portal-anchor");
      const time = timeEl && timeEl.value ? timeEl.value : "19:00";
      const anchor = anchorEl ? anchorEl.value.trim() : "";
      try { localStorage.setItem("nutrios-portal-reminder", time); localStorage.setItem("nutrios-portal-anchor", anchor); } catch (e) {}
      const parts = time.split(":"); const today = todayISO().replace(/-/g, "");
      const dt = today + "T" + String(parts[0]).padStart(2, "0") + String(parts[1] || "00").padStart(2, "0") + "00";
      const url = location.href;
      const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//nutriOS//aluno v54//PT-BR", "BEGIN:VEVENT",
        "UID:nutrios-checkin-" + Date.now() + "@befoda.github.io",
        "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
        "DTSTART;TZID=America/Bahia:" + dt, "RRULE:FREQ=DAILY",
        "SUMMARY:nutriOS · fechar o dia" + (anchor ? " (" + anchor.replace(/[,;]/g, " ") + ")" : ""),
        "DESCRIPTION:Treino ou descanso + check-in rápido: " + url,
        "URL:" + url, "BEGIN:VALARM", "TRIGGER:PT0M", "ACTION:DISPLAY", "DESCRIPTION:nutriOS · fechar o dia", "END:VALARM",
        "END:VEVENT", "END:VCALENDAR"].join("\r\n");
      const blob = new Blob([ics], { type: "text/calendar" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
      a.download = "nutrios-lembrete-diario.ics"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      toast("Calendário baixado. Abra o arquivo para ativar o lembrete diário.");
    },
    "portal-reminder": async function () {
      const input = document.getElementById("portal-reminder-time");
      const time = input && input.value ? input.value : "19:00";
      try { localStorage.setItem("nutrios-portal-reminder", time); } catch (e) {}
      if (!("Notification" in window)) { toast("Este navegador não suporta notificações. Use o lembrete do calendário.", true); return; }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { toast("Notificação não autorizada. O calendário continua valendo.", true); return; }
      toast("Aviso às " + time + " com o app aberto. Com o app fechado, quem lembra é o calendário.");
      if (!window.__nutriosReminderTimer) window.__nutriosReminderTimer = setInterval(function () {
        const t = localStorage.getItem("nutrios-portal-reminder") || "19:00";
        const now = bahiaParts();
        const hhmm = String(now.hour).padStart(2, "0") + ":" + String(now.minute).padStart(2, "0");
        const key = "nutrios-portal-reminded-" + now.iso;
        if (hhmm === t && !localStorage.getItem(key)) { localStorage.setItem(key, "1");
          if (navigator.serviceWorker && navigator.serviceWorker.ready) navigator.serviceWorker.ready.then(function (reg) { reg.showNotification("nutriOS · fechar o dia", { body: "Treino ou descanso + check-in. Leva 1 minuto." }); }).catch(function () { new Notification("nutriOS · fechar o dia", { body: "Treino ou descanso + check-in." }); });
          else new Notification("nutriOS · fechar o dia", { body: "Treino ou descanso + check-in." });
        }
      }, 30000);
    },
    "portal-close-day": function (el) { portalCloseDay(el); },
    "kudos-quick": function (el) {
      const input = document.getElementById("kudos-msg");
      if (input) { input.value = el.dataset.msg || ""; input.focus(); }
    },
    "send-kudos": async function (el) {
      const input = document.getElementById("kudos-msg");
      const msg = input ? input.value.trim() : "";
      if (!msg) { toast("Escreva uma frase curta pro aluno.", true); return; }
      el.disabled = true;
      try {
        await supabaseRest("/rest/v1/patient_kudos", { method: "POST", headers: { "Prefer": "return=minimal" },
          body: JSON.stringify({ patient_id: el.dataset.id, message: msg.slice(0, 200) }) });
        if (input) input.value = "";
        toast("Kudos enviado. Aparece no topo da página do aluno.");
      } catch (e) {
        toast(/patient_kudos|schema cache|does not exist/i.test(e.message || "")
          ? "Falta rodar o SQL v54 no Supabase para ativar os kudos." : (e.message || "Não foi possível enviar o kudos."), true);
      } finally { el.disabled = false; }
    },
    "share-habit-link": function (el) { openHabitShare(el.dataset.id); },
    "send-patient-package": function (el) { openPatientPackage(el.dataset.id); },
    "prepare-patient-package": function (el) { preparePatientPackage(el); },
    "share-patient-package": function () { sharePatientPackage(); },
    "fallback-patient-package": function () { fallbackPatientPackage(); },
    "open-patient-workout": function (el) { ui.tab = "treino"; ui.sub = null; ui.patientId = el.dataset.id; ui.workoutPatientId = el.dataset.id; render(); },
    "import-habit-submissions": function (el) { importHabitSubmissions(el.dataset.id, false); },
    "create-habit-link": async function (el) {
      const p = getPatient(el.dataset.id);
      if (!p) return;
      el.disabled = true; el.textContent = "Gerando...";
      try {
        const link = await createHabitInvite(p);
        const box = document.getElementById("habit-link-box");
        if (box) box.innerHTML = '<label class="field"><span class="field-label">Link do paciente</span>' +
          '<input id="habit-link-input" readonly value="' + esc(link) + '"></label>' +
          '<div class="row" style="margin-top:10px"><button type="button" class="btn btn-secondary" data-act="copy-habit-link">Copiar link</button>' +
          '<button type="button" class="btn" data-act="whatsapp-habit-link" data-id="' + esc(p.id) + '">Mandar no WhatsApp</button></div>';
        el.textContent = "Gerar outro link";
      } catch (e) {
        toast(e.message || "Não foi possível gerar o link.", true);
        el.textContent = "Gerar link";
      } finally { el.disabled = false; }
    },
    "copy-habit-link": function () {
      const input = document.getElementById("habit-link-input");
      if (input) copyText(input.value);
    },
    "whatsapp-habit-link": function (el) {
      const p = getPatient(el.dataset.id);
      const input = document.getElementById("habit-link-input");
      if (!p || !input) return;
      const first = String(p.name || "").split(" ")[0];
      openWhatsAppTo(p, "Olá, " + first + "! Este é seu portal de acompanhamento (hábitos + treino): " + input.value + "\n\nAbre, cria sua conta com e-mail e senha, preenche como foi seu dia, registra as cargas do treino série a série e toca em enviar. — " + cfg().professionalName);
    },
    "revoke-habit-links": function (el) {
      const p = getPatient(el.dataset.id);
      if (!p) return;
      confirmAction("Revogar links", "Revogar todos os links de hábitos de " + p.name + "? Quem tiver o link não conseguirá mais enviar.", async function () {
        try {
          await supabaseRest("/rest/v1/habit_invites?patient_id=eq." + encodeURIComponent(p.id), {
            method: "PATCH", headers: { "Prefer": "return=minimal" }, body: JSON.stringify({ active: false })
          });
          try { await supabaseRest("/rest/v1/nutri_aluno_eventos?tipo=eq.workout_snapshot&meta->>patientId=eq." + encodeURIComponent(p.id), { method: "DELETE", headers: { "Prefer": "return=minimal" } }); } catch (e) {}
          closeModal(); toast("Links revogados.");
        } catch (e) { toast(e.message || "Não foi possível revogar.", true); }
      }, { danger: true, okLabel: "Revogar" });
    },
    "delete-checkin": function (el) {
      const c = (state.checkins || []).find(function (x) { return x.id === el.dataset.id; });
      if (!c) return;
      confirmAction("Excluir check-in", "Excluir o check-in de " + dateBR(c.date) + " de " + patientName(c.patientId) + "?", function () {
        state.checkins = (state.checkins || []).filter(function (x) { return x.id !== c.id; });
        saveState(); render(); toast("Check-in excluído.");
      }, { danger: true, okLabel: "Excluir" });
    },
    "remind-appt": function (el) {
      const a = state.appointments.find(function (x) { return x.id === el.dataset.id; });
      if (!a) return;
      const p = getPatient(a.patientId);
      const first = p ? String(p.name).split(" ")[0] : "";
      openWhatsAppTo(p, "Olá, " + first + "! Passando para lembrar do seu retorno dia " + dateBR(a.date) + " às " + a.time + ". Qualquer imprevisto, me avisa por aqui. — " + cfg().professionalName);
    },
    "barcode-food": function () { openBarcodeModal(); },
    "barcode-camera": function () { startBarcodeCamera(); },
    "delete-plan": function (el) {
      const pl = getPlan(el.dataset.id);
      if (!pl) return;
      confirmAction("Excluir plano", "Excluir o plano \"" + pl.name + "\"? As notas e medições do paciente serão mantidas.", function () {
        state.plans = state.plans.filter(function (x) { return x.id !== pl.id; });
        ui.planId = null; ui.shoppingPlanId = null;
        closeModal(); saveState(); render(); toast("Plano excluído.");
      }, { danger: true, okLabel: "Excluir plano" });
    },
    "edit-target": function (el) { openTargetModal(el.dataset.id); },
    "adjust-target": function (el) { openAdjustModal(el.dataset.id); },
    "apply-adjust": function (el) {
      const plan = getPlan(el.dataset.id), factor = Number(el.dataset.factor);
      if (!plan || !isFinite(factor) || factor <= 0) return;
      const safe = Math.min(2.0, Math.max(0.5, factor));
      (plan.meals || []).forEach(function (m) {
        (m.items || []).forEach(function (it) {
          let ng = Math.max(5, Math.round(it.grams * safe / 5) * 5);
          if (ng > 400) ng = 400;
          it.grams = ng;
        });
      });
      closeModal(); saveState(); render(); toast("Porções ajustadas (com limite de segurança por item). Revise os totais.");
    },
    "export-plan": function (el) {
      const plan = getPlan(el.dataset.id);
      if (plan) guardPlanSafety(plan, "exportar", function () { openExportModal(plan.id); });
    },
    "print-pdf": function (el) {
      const plan = getPlan(el.dataset.id);
      if (!plan) return;
      printPlanPDF(plan);
    },
    "print-treino-pdf": function (el) {
      printTreinoPDF(el.dataset.id);
    },
    "download-doc": function (el) {
      const plan = getPlan(el.dataset.id);
      if (!plan) return;
      downloadFile(safeFileName(plan.name) + ".doc", planDocHTML(plan), "application/msword;charset=utf-8");
      toast("Documento gerado. Você pode abrir no Word ou compartilhar.");
    },
    "copy-whatsapp": function (el) {
      const plan = getPlan(el.dataset.id);
      if (plan) copyText(planWhatsAppText(plan));
    },
    "share-pdf": function (el) { sharePdfFile('dieta', el.dataset.id); },
    "open-shopping-for": function (el) {
      ui.tab = "mais"; ui.sub = "shopping"; ui.shoppingPlanId = el.dataset.id; render();
    },
    "copy-shopping": function (el) {
      const plan = getPlan(el.dataset.id);
      if (plan) copyText(shoppingText(plan, shoppingData(plan)));
    },
    "plan-day": function (el) { ui.planDay = el.dataset.day; render(); },
    "copy-day": function (el) {
      const plan = getPlan(el.dataset.id); if (!plan) return;
      if (!plan.days) plan.days = {};
      plan.days[ui.planDay || "todos"] = cloneMeals(plan.meals);
      saveState(); render(); toast("Base copiada para este dia.");
    },
    "apply-doc": function (el) {
      const plan = getPlan(el.dataset.id); if (!plan) return;
      const ta = document.getElementById("doc-editor"); if (!ta) return;
      const r = parseDoc(ta.value);
      if (!r.meals.length) { toast("Nenhum alimento reconhecido no documento.", true); return; }
      const day = ui.planDay || "todos";
      const old = planMeals(plan, day);
      const patient = getPatient(plan.patientId);
      const built = r.meals.map(function (m) {
        const prev = old.find(function (x) { return norm(x.name) === norm(m.name); });
        return { id: prev ? prev.id : uid("meal"), name: m.name, goalKcal: prev ? prev.goalKcal : null, done: prev ? !!prev.done : false,
          items: m.items.map(function (it) { const f = FOOD_MAP[it.foodId]; return { id: uid("ali"), foodId: it.foodId, grams: it.grams, flagged: f ? allergenConflict(f, patient).length > 0 : false }; }) };
      });
      if (day === "todos") plan.meals = built;
      else { if (!plan.days) plan.days = {}; plan.days[day] = built; }
      saveState(); render();
      toast("Dieta aplicada" + (r.unknown.length ? ". Não entendi: " + r.unknown.join("; ") : "."));
    },
    "toggle-meal-done": function (el) {
      const plan = getPlan(el.dataset.plan);
      const meal = plan && allPlanMeals(plan).find(function (m) { return m.id === el.dataset.meal; });
      if (!meal) return;
      meal.done = !meal.done; saveState(); render();
    },
    "add-meal": function (el) {
      const plan = getPlan(el.dataset.id);
      if (!plan) return;
      openModal("Adicionar refeição",
        '<form id="form-add-meal" data-form="add-meal" data-id="' + esc(plan.id) + '">' +
        fieldHTML("name", "Nome da refeição *", "", { placeholder: "Ex.: Ceia", error: "Informe o nome da refeição." }) + '</form>',
        '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
        '<button type="submit" form="form-add-meal" class="btn">Adicionar refeição</button>');
    },
    "rename-meal": function (el) {
      const plan = getPlan(el.dataset.plan);
      const meal = plan && allPlanMeals(plan).find(function (m) { return m.id === el.dataset.meal; });
      if (!meal) return;
      openModal("Renomear refeição",
        '<form id="form-rename-meal" data-form="rename-meal" data-plan="' + esc(plan.id) + '" data-meal="' + esc(meal.id) + '">' +
        fieldHTML("name", "Nome da refeição *", meal.name, { error: "Informe o nome da refeição." }) + '</form>',
        '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
        '<button type="submit" form="form-rename-meal" class="btn">Salvar</button>');
    },
    "delete-meal": function (el) {
      const plan = getPlan(el.dataset.plan);
      const meal = plan && allPlanMeals(plan).find(function (m) { return m.id === el.dataset.meal; });
      if (!plan || !meal) return;
      confirmAction("Excluir refeição", "Remover \"" + meal.name + "\" e todos os alimentos dela?", function () {
        plan.meals = plan.meals.filter(function (m) { return m.id !== meal.id; });
        Object.keys(plan.days || {}).forEach(function (d) { plan.days[d] = plan.days[d].filter(function (m) { return m.id !== meal.id; }); });
        saveState(); render(); toast("Refeição removida.");
      }, { danger: true, okLabel: "Excluir refeição" });
    },
    "add-food": function (el) { openAddFoodModal(el.dataset.plan, el.dataset.meal); },
    "food-tab": function (el) { ui.foodTab = el.dataset.tab; refreshAddFoodBody(); },
    "food-source": function (el) {
      ui.foodSource = el.dataset.source;
      ui.foodRequestToken++;
      ui.foodRemoteResults = []; ui.foodRemoteError = ""; ui.foodRemoteQuery = ""; ui.foodRemoteLoading = false;
      refreshAddFoodBody();
      if ((ui.foodSource === "off" || ui.foodSource === "usda") && ui.foodSearch.trim().length >= 2) searchFoodSource(ui.foodSearch);
    },
    "choose-remote-food": function (el) { persistRemoteFood(el.dataset.index); },
    "retry-food-source": function () { if (ui.foodSearch.trim().length >= 2) searchFoodSource(ui.foodSearch); },
    "toggle-allergen": function (el) {
      const on = el.getAttribute("aria-pressed") === "true";
      el.setAttribute("aria-pressed", String(!on));
    },
    "pick-food": function (el) {
      const ctx = ui.addFoodContext;
      if (ctx) openFoodItemModal(ctx.planId, ctx.mealId, el.dataset.food);
    },
    "dictate": function () { startDictation(); },
    "interpret-phrase": function () {
      const ta = document.getElementById("phrase-input");
      ui.phraseText = ta ? ta.value : "";
      ui.parsedItems = parsePhrase(ui.phraseText);
      refreshAddFoodBody();
      if (!ui.parsedItems.length && ui.phraseText.trim()) toast("Não reconheci nenhum alimento do banco nessa frase. Tente escrever o nome do alimento com a quantidade.", true);
    },
    "clear-parsed": function () { ui.parsedItems = []; refreshAddFoodBody(); },
    "confirm-parsed": function () {
      const ctx = ui.addFoodContext;
      if (!ctx || !ui.parsedItems.length) return;
      const plan = getPlan(ctx.planId), meal = plan && (plan.meals || []).find(function (m) { return m.id === ctx.mealId; });
      if (!plan || !meal) return;
      const patient = getPatient(plan.patientId);
      const items = ui.parsedItems.filter(function (p) { return !!FOOD_MAP[p.foodId]; });
      const conflicts = [];
      items.forEach(function (p) {
        const c = allergenConflict(FOOD_MAP[p.foodId], patient);
        if (c.length) conflicts.push(FOOD_MAP[p.foodId].name + " (" + allergenLabelList(c) + ")");
      });
      function doAdd() {
        items.forEach(function (p) {
          const f = FOOD_MAP[p.foodId];
          meal.items.push({ id: uid("ali"), foodId: f.id, grams: p.grams, flagged: allergenConflict(f, patient).length > 0 });
        });
        ui.parsedItems = []; ui.phraseText = "";
        closeModal(); saveState(); render();
        toast(items.length + " alimento(s) adicionado(s) à refeição.");
      }
      if (conflicts.length) {
        closeModal();
        confirmAction("Alerta de alergia", "Os itens abaixo contêm alérgenos da ficha de " + patientName(plan.patientId) + ": " + conflicts.join("; ") + ".", doAdd,
          { danger: true, okLabel: "Adicionar com alerta", extra: "Os itens serão marcados com o aviso no plano." });
      } else doAdd();
    },
    "edit-item": function (el) { openEditItemModal(el.dataset.plan, el.dataset.meal, el.dataset.item); },
    "swap-item": function (el) { openSwapModal(el.dataset.plan, el.dataset.meal, el.dataset.item); },
    "apply-swap": function (el) {
      const found = findMealItem(el.dataset.plan, el.dataset.meal, el.dataset.item);
      const food = FOOD_MAP[el.dataset.food];
      if (!found || !food) return;
      const grams = Math.max(1, Number(el.dataset.grams) || found.item.grams);
      closeModal();
      replaceItemWithAllergyCheck(found.plan, found.meal, found.item, food, grams);
    },
    "delete-item": function (el) {
      const found = findMealItem(el.dataset.plan, el.dataset.meal, el.dataset.item);
      if (!found) return;
      const f = FOOD_MAP[found.item.foodId];
      confirmAction("Remover alimento", "Remover " + (f ? f.name : "este item") + " de " + found.meal.name + "?", function () {
        found.meal.items = found.meal.items.filter(function (x) { return x.id !== found.item.id; });
        saveState(); render(); toast("Alimento removido.");
      }, { danger: true, okLabel: "Remover" });
    },
    "toggle-hide-weight": function (el) {
      const p = getPatient(el.dataset.id);
      if (!p) return;
      p.hideWeight = !p.hideWeight;
      ui.evoMetric = p.hideWeight ? "tendencia" : "peso";
      saveState(); render(); toast(p.hideWeight ? "Peso oculto no gráfico e no resumo." : "Peso visível novamente.");
    },
    "apply-tmb-target": function (el) {
      const form = el.closest("form");
      if (!form) return;
      const sex = form.elements.sex ? form.elements.sex.value : "";
      let age = formNum(form, "age");
      const birthDate = form.elements.birthDate ? form.elements.birthDate.value : "";
      if (birthDate) {
        const bd = parseISO(birthDate), nowD = new Date();
        let calcAge = nowD.getFullYear() - bd.getFullYear();
        if (nowD.getMonth() < bd.getMonth() || (nowD.getMonth() === bd.getMonth() && nowD.getDate() < bd.getDate())) calcAge--;
        if (calcAge >= 1 && calcAge <= 120) age = calcAge;
      }
      const height = formNum(form, "height");
      const weight = formNum(form, "weight");
      const activity = form.elements.activityLevel ? form.elements.activityLevel.value : "leve";
      const tmb = calcTMB(sex, weight, height, age);
      if (!tmb) { toast("Preencha sexo, idade, altura e peso para calcular.", true); return; }
      const get = calcGET(tmb, activity);
      if (form.elements.targetKcal) form.elements.targetKcal.value = get.kcal;
      toast("Meta calórica ajustada para o GET estimado (" + get.kcal + " kcal). Revise conforme objetivo.");
    },
    "new-evo": function (el) { openEvoForm(el.dataset.id); },
    "patient-measures": function (el) { openMeasuresForm(el.dataset.id); },
    "evo-metric": function (el) { ui.evoMetric = el.dataset.metric; render(); },
    "delete-evo": function (el) {
      const r = state.evolutions.find(function (x) { return x.id === el.dataset.id; });
      if (!r) return;
      confirmAction("Excluir medição", "Excluir a medição de " + dateBR(r.date) + "?", function () {
        const pat = getPatient(r.patientId);
        state.evolutions = state.evolutions.filter(function (x) { return x.id !== r.id; });
        if (pat) {
          const rest = evolutionsForPatient(pat.id);
          const lw = lastValidRecord(rest, "weight");
          if (lw) pat.weight = lw.weight;
          else if (r._prevPatientWeight != null) pat.weight = r._prevPatientWeight;
          const lm = rest.slice().reverse().find(function (x) {
            return validMetric(x.waist) != null || (x.measurements && Object.keys(x.measurements).length);
          });
          if (lm) {
            pat.measurements = Object.assign({}, lm.measurements || {}, { date: lm.date });
            if (validMetric(lm.waist) != null) pat.measurements.waist = lm.waist;
          } else if (r._prevMeasurements) pat.measurements = r._prevMeasurements;
        }
        saveState(); render(); toast("Medição excluída.");
      }, { danger: true, okLabel: "Excluir" });
    },
    "new-note-for": function (el) { openNoteForm(null, el.dataset.id); },
    "edit-note": function (el) {
      const nt = state.notes.find(function (x) { return x.id === el.dataset.id; });
      if (nt) openNoteForm(nt);
    },
    "delete-note": function (el) {
      const nt = state.notes.find(function (x) { return x.id === el.dataset.id; });
      if (!nt) return;
      confirmAction("Excluir nota", "Excluir a nota de " + dateBR(nt.date) + "? Esta ação não pode ser desfeita.", function () {
        state.notes = state.notes.filter(function (x) { return x.id !== nt.id; });
        saveState(); render(); toast("Nota excluída.");
      }, { danger: true, okLabel: "Excluir nota" });
    },
    "dash-patient": function (el) { ui.dashPatientId = el.dataset.id; ui.checkinPatientId = el.dataset.id; render(); },
    "new-diary-for": function (el) { openDiaryForm(null, el.dataset.id); },
    "edit-diary": function (el) {
      const p = getPatient(ui.patientId); if (!p) return;
      const e = diaryEntries(p).find(function (x) { return x.id === el.dataset.id; });
      if (e) openDiaryForm(e, p.id);
    },
    "pin-diary": function (el) {
      const p = getPatient(ui.patientId); if (!p || !Array.isArray(p.diary)) return;
      const e = p.diary.find(function (x) { return x.id === el.dataset.id; });
      if (!e) return;
      e.pinned = !e.pinned; saveState(); render();
      toast(e.pinned ? "Entrada fixada no topo." : "Entrada desafixada.");
    },
    "delete-diary": function (el) {
      const p = getPatient(ui.patientId); if (!p || !Array.isArray(p.diary)) return;
      const e = p.diary.find(function (x) { return x.id === el.dataset.id; });
      if (!e) return;
      confirmAction("Excluir entrada do diário", "Excluir a entrada de " + dateBR(e.date) + "? Esta ação não pode ser desfeita.", function () {
        p.diary = p.diary.filter(function (x) { return x.id !== e.id; });
        saveState(); render(); toast("Entrada excluída.");
      }, { danger: true, okLabel: "Excluir entrada" });
    },
    "diary-filter": function (el) { ui.diaryFilter = el.dataset.cat || ""; ui.diaryShowAll = false; render(); },
    "diary-toggle-all": function () { ui.diaryShowAll = !ui.diaryShowAll; render(); },
    "anonymize-note": function (el) { openAnonymizeModal(el.dataset.id); },
    "copy-anonymized": function (el) { copyText(el.dataset.text || ""); },
    "new-workout": function (el) { openWorkoutForm(null, el.dataset.id || ui.workoutPatientId); },
    "edit-workout": function (el) { const w=(state.workouts||[]).find(function(x){return x.id===el.dataset.id;}); if(w) openWorkoutForm(w); },
    "delete-workout": function (el) { const w=(state.workouts||[]).find(function(x){return x.id===el.dataset.id;}); if(!w) return; confirmAction("Excluir treino","Excluir \""+w.name+"\"?", function(){ state.workouts=(state.workouts||[]).filter(function(x){return x.id!==w.id;}); saveState(); render(); toast("Treino excluído."); }, {danger:true, okLabel:"Excluir"}); },
    "edit-workout-exercises": function (el) { workoutModule.openWorkoutExercisesModal(el.dataset.id); },
    "treino-grupo": function (el) { workoutModule.openGroupExercisesForPatient(ui.workoutPatientId, el.dataset.grupo); },
    "add-session": function (el) { const w=(state.workouts||[]).find(function(x){return x.id===el.dataset.id;}); if(!w) return; (w.sessions=w.sessions||[]).push({id:uid("ws"),name:"Sessão "+((w.sessions.length||0)+1),exercises:[]}); saveState(); closeModal(); render(); workoutModule.openWorkoutExercisesModal(w.id); },
    "del-session": function (el) { const w=(state.workouts||[]).find(function(x){return x.id===el.dataset.id;}); if(!w) return; const idx=(w.sessions||[]).findIndex(function(x){return x.id===el.dataset.si;}); if(idx<0) return; w.sessions.splice(idx,1); saveState(); closeModal(); render(); workoutModule.openWorkoutExercisesModal(w.id); },
    "del-exercise": function (el) {
      const w=(state.workouts||[]).find(function(x){return x.id===el.dataset.w;}); if(!w) return;
      const sess=(w.sessions||[]).find(function(x){return x.id===el.dataset.s;}); if(!sess) return;
      const idx=(sess.exercises||[]).findIndex(function(x){return x.id===el.dataset.e;}); if(idx<0) return;
      const exName=sess.exercises[idx].name || "exercício";
      const wasModal=ui.modalStack.length>0;
      confirmAction("Remover exercício", "Remover \"" + exName + "\" deste treino?", function () {
        const i2=(sess.exercises||[]).findIndex(function(x){return x.id===el.dataset.e;});
        if(i2<0) return;
        sess.exercises.splice(i2,1); saveState(); render(); toast("Exercício removido.");
        if(wasModal) workoutModule.openWorkoutExercisesModal(w.id);
      }, { danger:true, okLabel:"Remover" });
    },
    "duplicate-workout": function (el) {
      const w=(state.workouts||[]).find(function(x){return x.id===el.dataset.id;}); if(!w) return;
      const copy=JSON.parse(JSON.stringify(w));
      copy.id=uid("wrk"); copy.name=w.name+" (cópia)";
      (copy.sessions||[]).forEach(function(sess){ sess.id=uid("ws"); (sess.exercises||[]).forEach(function(ex){ ex.id=uid("we"); }); });
      state.workouts.push(copy); saveState(); render(); toast("Treino duplicado.");
    },
    "edit-exercise": function (el) { workoutModule.openEditExerciseModal(el.dataset.w, el.dataset.s, el.dataset.e); },
    "choose-pdf-template": function (el) {
      state.config = Object.assign({}, state.config, { pdfTemplate: el.dataset.template });
      saveState(); renderKeepingSettings(); toast("Template de PDF atualizado.");
    },
    "choose-theme": function (el) {
      state.config = Object.assign({}, state.config, { defaultTheme: el.dataset.theme });
      saveState(); renderKeepingSettings(); toast("Tema atualizado.");
    },
    "toggle-glass": function () {
      state.config = Object.assign({}, state.config, { translucent: !cfg().translucent });
      saveState(); renderKeepingSettings(); toast(cfg().translucent ? "Translúcido ligado." : "Translúcido desligado.");
    },
    "export-backup": function () { exportBackup(); },
    "decrypt-import": function () { runEncryptedImport(); },
    "pin-settings": function () { openPinSettingsModal(); },
    "lock-now": function () { if (getPinRecord()) showLockScreen(); else toast("Crie um PIN primeiro.", true); },
    "remove-pin": function () {
      confirmAction("Remover PIN", "O app deixará de pedir PIN ao abrir neste navegador. Continuar?", function () {
        try { localStorage.removeItem(PIN_KEY); } catch (e) {}
        closeModal(); render(); toast("PIN removido.");
      }, { danger: true, okLabel: "Remover PIN" });
    },
    "save-pin": function () {
      const form = document.querySelector('#modal-root form[data-form="pin"]');
      if (!form) return;
      const pin = String(form.elements.pin.value || "").trim();
      if (!/^\d{4,8}$/.test(pin)) { markInvalid(form, "pin"); toast("O PIN deve ter de 4 a 8 dígitos numéricos.", true); return; }
      const salt = randomSaltHex();
      try { localStorage.setItem(PIN_KEY, JSON.stringify({ salt: salt, hash: hashPin(pin, salt) })); }
      catch (e) { toast("Não foi possível salvar o PIN neste navegador.", true); return; }
      closeModal(); render(); toast("PIN salvo! Ele será exigido ao abrir o app.");
    },
    "import-backup": function () {
      const inp = document.getElementById("backup-file");
      if (inp) inp.click();
    },
    "restore-sample": function () {
      confirmAction("Restaurar dados de exemplo", "Os dados atuais serão substituídos pelos 4 pacientes fictícios de demonstração.", function () {
        snapshotState("antes-de-restaurar-exemplo");
        state = normalizeState(D.sampleState()) || D.sampleState();
        ui.tab = "hoje"; ui.sub = null; ui.patientId = null; ui.selectedPlanPatient = null;
        ui.planId = null; ui.notesPatientId = null; ui.shoppingPlanId = null; ui.dashPatientId = null; ui.checkinPatientId = null;
        saveState(); render(); toast("Dados de exemplo restaurados.");
      }, { danger: true, requireType: "EXEMPLO", okLabel: "Restaurar exemplo" });
    },
    "wipe-all": function () {
      confirmAction("Apagar todos os dados", "Todos os pacientes, planos, notas, treinos e registros serão removidos deste navegador. Faça um backup antes, se precisar.", function () {
        snapshotState("antes-de-apagar-tudo");
        const keepConfig = cfg();
        state = { patients: [], appointments: [], plans: [], notes: [], evolutions: [], checkins: [], packages: [], payments: [], workouts: [], customFoods: [], customExercises: [], workoutLogs: [], planTemplates: [], recipes: [], config: keepConfig, shoppingChecked: {}, tombstones: (state && state.tombstones) || {} };
        ui.tab = "hoje"; ui.sub = null; ui.patientId = null; ui.selectedPlanPatient = null;
        ui.planId = null; ui.notesPatientId = null; ui.shoppingPlanId = null; ui.dashPatientId = null; ui.checkinPatientId = null; ui.workoutPatientId = null;
        saveState(); render(); toast("Todos os dados foram apagados.");
      }, { danger: true, requireType: "APAGAR", okLabel: "Apagar tudo" });
    },
    "sync-now": function () { syncFromCloud({ toast: true }); },
    "cloud-logout": function () {
      confirmAction("Sair da conta", "Seus dados continuam neste aparelho. A sincronização para até você entrar de novo.", async function () {
        const cloud = window.NutriCloud;
        if (cloud) await cloud.signOut();
        setCloudStatus({ mode: "signedout", error: "", lastSync: "" });
        render(); toast("Conta desconectada.");
      }, { okLabel: "Sair" });
    }
  };

  const CHANGES = {
    "switch-plan-patient": function (el) {
      const plans = plansForPatient(el.value);
      const first = plans.length ? plans[0] : null;
      const apply = function () { ui.selectedPlanPatient = el.value; ui.planId = first ? first.id : null; render(); };
      if (first) guardPlanSafety(first, "abrir este plano", apply, { allergenOnly: true, onCancel: function () { render(); } }); else apply();
    },
    "switch-plan": function (el) {
      const pl = getPlan(el.value);
      if (pl) guardPlanSafety(pl, "abrir este plano", function () { ui.planId = pl.id; render(); }, { allergenOnly: true });
      else { ui.planId = el.value; render(); }
    },
    "switch-evo-patient": function (el) { ui.patientId = el.value; ui.evoMetric = "peso"; render(); },
    "switch-checkin-patient": function (el) { ui.checkinPatientId = el.value; ui.dashPatientId = el.value; render(); },
    "switch-notes-patient": function (el) { ui.notesPatientId = el.value; render(); },
    "switch-shopping-plan": function (el) { ui.shoppingPlanId = el.value; render(); },
    "new-custom-food": function () { openCustomFoodForm(null); },
    "new-custom-food-from-plan": function () { openCustomFoodForm(null); toast('Após salvar, abra novamente "Adicionar alimento" para usá-lo.'); },
    "edit-custom-food": function (el) { const f = (state.customFoods || []).find(function (x) { return x.id === el.dataset.id; }); if (f) openCustomFoodForm(f); },
    "delete-custom-food": function (el) {
      const f = (state.customFoods || []).find(function (x) { return x.id === el.dataset.id; });
      if (!f) return;
      confirmAction("Excluir alimento", "Excluir \"" + f.name + "\"? Itens já adicionados aos planos perderão a referência deste alimento.", function () {
        state.customFoods = (state.customFoods || []).filter(function (x) { return x.id !== f.id; });
        rebuildFoodMap(); saveState(); render(); toast("Alimento excluído.");
      }, { danger: true, okLabel: "Excluir" });
    },
    "new-recipe": function () { openRecipeForm(null); },
    "edit-recipe": function (el) { const r = (state.recipes || []).find(function (x) { return x.id === el.dataset.id; }); if (r) openRecipeForm(r); },
    "delete-recipe": function (el) {
      const r = (state.recipes || []).find(function (x) { return x.id === el.dataset.id; });
      if (!r) return;
      confirmAction("Excluir receita", "Excluir a receita \"" + r.name + "\"?", function () {
        state.recipes = (state.recipes || []).filter(function (x) { return x.id !== r.id; });
        saveState(); render(); toast("Receita excluída.");
      }, { danger: true, okLabel: "Excluir" });
    },
    "open-recipe-add": function (el) { const r = (state.recipes || []).find(function (x) { return x.id === el.dataset.id; }); if (r) openAddRecipeToMealModal(r); },
    "open-my-recipes": function () { closeModal(); ui.tab = "mais"; ui.sub = "foodbank"; render(); },
    "recipe-add-ing": function () {
      const sel = document.getElementById("f-newFoodId");
      if (!sel || !sel.value) { toast("Escolha um alimento na lista ao lado.", true); return; }
      const list = recipeDraftItems();
      list.push({ foodId: sel.value, grams: 100 });
      setRecipeDraftItems(list);
      sel.value = "";
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    },
    "recipe-remove-ing": function (el) {
      const list = recipeDraftItems();
      list.splice(Number(el.dataset.idx), 1);
      setRecipeDraftItems(list);
    },
    "save-recipe-draft": function () {
      const form = document.getElementById("form-recipe");
      if (!form) return;
      const name = form.elements.name.value.trim();
      const servings = Math.max(1, Math.round(Number(form.elements.servings.value) || 1));
      if (!name) { markInvalid(form, "name"); toast("Informe o nome da receita.", true); return; }
      const items = commitRecipeIngredientsBeforeSubmit().map(function (it) { return { foodId: it.foodId, grams: Math.round(it.grams) }; });
      if (!items.length) { toast("Adicione pelo menos um ingrediente.", true); return; }
      const data = { name: name, servings: servings, notes: form.elements.notes.value.trim(), items: items };
      state.recipes = state.recipes || [];
      if (form.dataset.id) {
        const r = state.recipes.find(function (x) { return x.id === form.dataset.id; });
        if (r) Object.assign(r, data);
      } else state.recipes.push(Object.assign({ id: uid("rct") }, data));
      closeModal(); saveState();
      if (ui.tab !== "mais" || ui.sub !== "foodbank") { ui.tab = "mais"; ui.sub = "foodbank"; }
      render(); toast("Receita salva!");
    },
    "switch-workout-patient": function (el) { ui.workoutPatientId = el.value; ui.treinoGrupoFiltro = null; render(); },
    "shopping-check": function (el) {
      state.shoppingChecked[el.dataset.key] = el.checked;
      saveState();
      const label = el.closest(".shopping-item");
      if (label) label.classList.toggle("done", el.checked);
    }
  };

  function validateCPF(cpf) {
    cpf = String(cpf).replace(/[^\d]/g, "");
    if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
    let sum = 0, rem;
    for (let i = 0; i < 9; i++) sum += parseInt(cpf.charAt(i)) * (10 - i);
    rem = (sum * 10) % 11;
    if (rem === 10 || rem === 11) rem = 0;
    if (rem !== parseInt(cpf.charAt(9))) return false;
    sum = 0;
    for (let i = 0; i < 10; i++) sum += parseInt(cpf.charAt(i)) * (11 - i);
    rem = (sum * 10) % 11;
    if (rem === 10 || rem === 11) rem = 0;
    return rem === parseInt(cpf.charAt(10));
  }

  function validateRequired(form, names) {
    clearInvalid(form);
    for (let i = 0; i < names.length; i++) {
      const f = form.elements[names[i]];
      if (!f || !String(f.value || "").trim()) { markInvalid(form, names[i]); return false; }
    }
    return true;
  }

  function handleForm(form) {
    const kind = form.dataset.form;
    if (kind === "pin") { ACTIONS["save-pin"](); return; }
    if (kind === "recipe") { CHANGES["save-recipe-draft"](); return; }
    if (kind === "unlock") {
      const rec = getPinRecord();
      const pin = String(form.elements.unlockPin.value || "").trim();
      if (!rec || hashPin(pin, rec.salt) === rec.hash) { hideLockScreen(); render(); toast("Bem-vindo(a) de volta."); }
      else { markInvalid(form, "unlockPin"); toast("PIN incorreto.", true); }
    } else if (kind === "backup-export") {
      const pass = String(form.elements.password.value || "").trim();
      if (pass && pass.length < 6) { markInvalid(form, "password"); toast("A senha do backup precisa de pelo menos 6 caracteres (ou deixe vazio).", true); return; }
      if (!pass) {
        closeModal();
        confirmAction("Exportar sem senha?", "O arquivo ficará legível para qualquer pessoa que o abrir. Para proteger os dados dos pacientes, prefira informar uma senha.", function () {
          const data = JSON.stringify(state, null, 2);
          try { localStorage.setItem("nutrios_last_backup", todayISO()); } catch (e) {} downloadFile("backup-nutricao-" + todayISO() + ".json", data, "application/json;charset=utf-8");
          toast("Backup exportado sem senha. Guarde em local seguro.");
        }, { okLabel: "Exportar sem senha" });
        return;
      }
      if (!subtleAvailable()) { toast("Criptografia indisponível em HTTP simples. Abra o app por HTTPS para exportar com senha.", true); return; }
      closeModal();
      encryptBackupJSON(pass).then(function (out) {
        try { localStorage.setItem("nutrios_last_backup", todayISO()); } catch (e) {} downloadFile("backup-nutricao-criptografado-" + todayISO() + ".json", out, "application/json;charset=utf-8");
        toast("Backup criptografado exportado!");
      }).catch(function (e) { toast("Não foi possível criptografar: " + e.message, true); });
    } else if (kind === "close-appt") {
      const a = state.appointments.find(function (x) { return x.id === form.dataset.id; });
      if (!a) return;
      a.status = "concluida";
      const made = ["consulta concluída"];
      if (form.elements.makeNote && form.elements.makeNote.checked) {
        state.notes.push({ id: uid("note"), patientId: a.patientId, date: todayISO(), text: "Consulta de " + dateBR(a.date) + " (" + (APPT_TYPES[a.type] || a.type) + ").\n\nConduta / observações: " });
        made.push("nota criada");
      }
      const returnDays = Number(form.elements.returnDays && form.elements.returnDays.value) || 0;
      if (returnDays > 0) {
        state.appointments.push({ id: uid("apt"), patientId: a.patientId, date: dateOffset(returnDays), time: (form.elements.returnTime && form.elements.returnTime.value) || a.time || "09:00", duration: a.duration || 60, type: "retorno", status: "confirmada" });
        made.push("retorno em " + returnDays + " dias");
      }
      closeModal(); saveState(); render(); toast("Fechado: " + made.join(" · ") + ".");
    } else if (kind === "appointment") {
      if (!validateRequired(form, ["patientId", "date", "time"])) return;
      const data = {
        patientId: form.elements.patientId.value,
        date: form.elements.date.value,
        time: form.elements.time.value,
        type: form.elements.type.value || "primeira",
        status: form.elements.status.value || "confirmada",
        duration: Math.max(15, Math.min(240, Number(form.elements.duration && form.elements.duration.value) || 60))
      };
      const toMin = function (t) { const pp = String(t || "0:0").split(":"); return Number(pp[0]) * 60 + Number(pp[1] || 0); };
      const conflict = state.appointments.find(function (x) {
        if (x.id === form.dataset.id || x.date !== data.date || x.status === "faltou" || x.status === "concluida") return false;
        const a0 = toMin(data.time), a1 = a0 + data.duration;
        const b0 = toMin(x.time), b1 = b0 + (Number(x.duration) || 60);
        return a0 < b1 && b0 < a1;
      });
      if (conflict && !form._conflictOk) {
        confirmAction("Conflito de horário", "Já existe consulta nesse horário (" + patientName(conflict.patientId) + ", " + dateBR(conflict.date) + " " + conflict.time + "). Deseja agendar mesmo assim?", function () {
          form._conflictOk = true; handleForm(form);
        }, { okLabel: "Agendar mesmo assim" });
        return;
      }
      if (data.date < todayISO() && !form._pastOk) {
        confirmAction("Data no passado", "A data " + dateBR(data.date) + " já passou. Deseja salvar mesmo assim?", function () {
          form._pastOk = true; handleForm(form);
        }, { okLabel: "Salvar mesmo assim" });
        return;
      }
      if (form.dataset.id) {
        const a = state.appointments.find(function (x) { return x.id === form.dataset.id; });
        if (a) Object.assign(a, data);
      } else state.appointments.push(Object.assign({ id: uid("apt") }, data));
      closeModal(); saveState(); render(); toast("Consulta salva.");
    } else if (kind === "patient") {
      if (!validateRequired(form, ["name", "age"])) return;
      const cpf = String(form.elements.cpf.value || "").trim();
      if (cpf && !validateCPF(cpf)) { markInvalid(form, "cpf"); toast("CPF inválido.", true); return; }
      const email = String(form.elements.email.value || "").trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { markInvalid(form, "email"); toast("E-mail inválido. Confira o campo E-mail.", true); return; }
      const birthDate = form.elements.birthDate ? String(form.elements.birthDate.value || "").trim() : "";
      let age = formNum(form, "age");
      if (birthDate) {
        const bd = parseISO(birthDate), nowD = new Date();
        if (!bd || bd > nowD) { markInvalid(form, "birthDate"); toast("Data de nascimento inválida.", true); return; }
        age = nowD.getFullYear() - bd.getFullYear() - ((nowD.getMonth() < bd.getMonth() || (nowD.getMonth() === bd.getMonth() && nowD.getDate() < bd.getDate())) ? 1 : 0);
      }
      const height = formNum(form, "height");
      const weight = formNum(form, "weight");
      const targetKcal = formNum(form, "targetKcal", 2000);
      if (!between(age, 1, 120)) { markInvalid(form, "age"); toast("Idade deve estar entre 1 e 120.", true); return; }
      if (form.elements.height.value && !between(height, 50, 260)) { markInvalid(form, "height"); toast("Altura deve estar entre 50 e 260 cm.", true); return; }
      if (form.elements.weight.value && !between(weight, 10, 400)) { markInvalid(form, "weight"); toast("Peso deve estar entre 10 e 400 kg.", true); return; }
      if (!between(targetKcal, 500, 12000)) { markInvalid(form, "targetKcal"); toast("Meta calórica deve estar entre 500 e 12000 kcal.", true); return; }
      const measures = measuresFromForm(form);
      const measureRanges = { neck: [20, 80], waist: [30, 250], hip: [40, 250], arm: [10, 80], thigh: [20, 120], calf: [15, 80] };
      for (const mk of Object.keys(measureRanges)) {
        if (form.elements[mk] && form.elements[mk].value && !between(measures[mk], measureRanges[mk][0], measureRanges[mk][1])) {
          markInvalid(form, mk); toast("Medida fora do intervalo (" + measureRanges[mk][0] + "-" + measureRanges[mk][1] + " cm). Confira a fita.", true); return;
        }
      }
      const selected = Array.prototype.slice.call(form.querySelectorAll('[data-act="toggle-allergen"][aria-pressed="true"]'))
        .map(function (b) { return b.dataset.allergen; });
      const allergies = [];
      selected.concat(splitCSV(form.elements.allergiesText.value)).forEach(function (v) {
        if (v && !allergies.some(function (x) { return norm(x) === norm(v); })) allergies.push(v);
      });
      const targetData = {
        kcal: targetKcal,
        p: clamp(formNum(form, "targetP", 125), 0, 600),
        c: clamp(formNum(form, "targetC", 222), 0, 1500),
        f: clamp(formNum(form, "targetF", 68), 0, 500)
      };
      if (confirmTargetMismatch(form, targetData, function () { handleForm(form); })) return;
      const data = {
        name: form.elements.name.value.trim(),
        age: age,
        sex: form.elements.sex.value,
        height: form.elements.height.value ? height : "",
        weight: form.elements.weight.value ? weight : "",
        activityLevel: form.elements.activityLevel ? form.elements.activityLevel.value : "leve",
        goal: form.elements.goal.value.trim(),
        allergies: allergies,
        intolerances: splitCSV(form.elements.intolerances.value),
        conditions: form.elements.conditions ? form.elements.conditions.value.trim() : "",
        birthDate: birthDate || "",
        restrictions: form.elements.restrictions.value.trim(),
        preferences: form.elements.preferences.value.trim(),
        observations: form.elements.observations.value.trim(),
        phone: form.elements.phone.value.trim(),
        email: form.elements.email.value.trim(),
        cpf: form.elements.cpf.value.trim(),
        hideWeight: !!form.elements.hideWeight.checked,
        measurements: (function () {
          const prev = form.dataset.id ? (getPatient(form.dataset.id) || {}).measurements : null;
          const same = prev && ["neck","waist","hip","arm","thigh","calf"].every(function (k) {
            return (Number(prev[k]) > 0 ? Number(prev[k]) : null) === (Number(measures[k]) > 0 ? Number(measures[k]) : null);
          });
          const clean = {};
          Object.keys(measures).forEach(function (k) { if (Number(measures[k]) > 0) clean[k] = measures[k]; });
          if (Object.keys(clean).length) clean.date = same && prev.date ? prev.date : todayISO();
          return clean;
        })(),
        target: targetData
      };
      if (form.dataset.id) {
        const p = getPatient(form.dataset.id);
        if (p) Object.assign(p, data);
      } else {
        const np = Object.assign({ id: uid("pat") }, data);
        state.patients.push(np);
        ui.patientId = np.id;
        const bf0 = calcBodyFatNavy(data.sex, data.height, measures.neck, measures.waist, measures.hip);
        if ((data.weight > 0) || measures.waist > 0) {
          state.evolutions.push({
            id: uid("evo"), patientId: np.id, date: todayISO(),
            weight: data.weight > 0 ? data.weight : null,
            waist: measures.waist > 0 ? measures.waist : null,
            leanMass: (bf0 != null && data.weight > 0) ? Math.round(data.weight * (1 - bf0 / 100) * 10) / 10 : null,
            bodyFat: bf0 != null ? bf0 : null,
            measurements: Object.assign({}, measures)
          });
        }
      }
      closeModal(); saveState(); render(); toast("Ficha salva.");
    } else if (kind === "plan") {
      if (!validateRequired(form, ["patientId", "name"])) return;
      const kcal=formNum(form,"kcal",0), p=formNum(form,"p",0), c=formNum(form,"c",0), f=formNum(form,"f",0);
      if(!between(kcal,500,12000)){ markInvalid(form,"kcal"); toast("Meta calórica deve estar entre 500 e 12000 kcal.", true); return; }
      if(!between(p,0,600)||!between(c,0,1500)||!between(f,0,500)){ toast("Macros fora do limite permitido.", true); return; }
      if (confirmTargetMismatch(form, { kcal: kcal, p: p, c: c, f: f }, function () { handleForm(form); })) return;
      const pl = {
        id: uid("pln"),
        patientId: form.elements.patientId.value,
        name: form.elements.name.value.trim(),
        target: { kcal: kcal, p: p, c: c, f: f },
        meals: ["Café da manhã", "Almoço", "Lanche da tarde", "Jantar"].map(function (nm) {
          return { id: uid("meal"), name: nm, items: [] };
        })
      };
      state.plans.push(pl);
      ui.planId = pl.id; ui.selectedPlanPatient = pl.patientId; ui.tab = "plano"; ui.sub = null;
      closeModal(); saveState(); render(); toast("Plano criado. Adicione os alimentos de cada refeição.");
    } else if (kind === "target" || kind === "rename-plan") {
      const pl = getPlan(form.dataset.id);
      if (!pl) return;
      if (kind === "target") {
        const kcal=formNum(form,"kcal",0), p=formNum(form,"p",0), c=formNum(form,"c",0), f=formNum(form,"f",0);
        if(!between(kcal,500,12000)){ markInvalid(form,"kcal"); toast("Meta calórica deve estar entre 500 e 12000 kcal.", true); return; }
        if(!between(p,0,600)||!between(c,0,1500)||!between(f,0,500)){ toast("Macros fora do limite permitido.", true); return; }
        if (confirmTargetMismatch(form, { kcal: kcal, p: p, c: c, f: f }, function () { handleForm(form); })) return;
        pl.target = { kcal:kcal, p:p, c:c, f:f };
      } else {
        if (!validateRequired(form, ["name"])) return;
        pl.name = form.elements.name.value.trim();
      }
      closeModal(); saveState(); render(); toast("Plano atualizado.");
    } else if (kind === "plan-guidance") {
      const pl = getPlan(form.dataset.id);
      if (!pl) return;
      pl.guidance = form.elements.guidance.value.trim();
      pl.waterGoal = form.elements.waterGoal.value.trim();
      closeModal(); saveState(); render(); toast("Orientações salvas. Elas saem no PDF.");
    } else if (kind === "add-meal") {
      const pl = getPlan(form.dataset.id);
      if (!pl) return;
      if (!validateRequired(form, ["name"])) return;
      const day = ui.planDay || "todos";
      const nm = { id: uid("meal"), name: form.elements.name.value.trim(), items: [] };
      if (day === "todos") pl.meals.push(nm);
      else { if (!pl.days) pl.days = {}; if (!pl.days[day]) pl.days[day] = cloneMeals(pl.meals); pl.days[day].push(nm); }
      closeModal(); saveState(); render(); toast("Refeição adicionada.");
    } else if (kind === "rename-meal") {
      const pl = getPlan(form.dataset.plan);
      const meal = pl && allPlanMeals(pl).find(function (m) { return m.id === form.dataset.meal; });
      if (!meal || !validateRequired(form, ["name"])) return;
      meal.name = form.elements.name.value.trim();
      closeModal(); saveState(); render(); toast("Refeição renomeada.");
    } else if (kind === "food-item") {
      const pl = getPlan(form.dataset.plan);
      const meal = pl && allPlanMeals(pl).find(function (m) { return m.id === form.dataset.meal; });
      const food = FOOD_MAP[form.dataset.food];
      const unitKind = (food && food.unit) || "g";
      const gramsEl = form.elements.grams || form.querySelector("#fi-grams, #ei-grams, [name=grams]"); const rawQty = Number(gramsEl && gramsEl.value) || 0;
      const rawGrams = unitKind === "ml" ? rawQty * mlDensity(food) : (unitKind === "scoop" ? rawQty * scoopGrams(food) : rawQty);
      const grams = Math.round(rawGrams * 10) / 10;
      if (!pl || !meal || !food || !(grams > 0) || grams > 5000) { markInvalid(form, "grams"); toast("Quantidade deve ser maior que zero (máx. 5000 g).", true); return; }
      closeModal();
      addItemWithAllergyCheck(pl, meal, food, grams);
    } else if (kind === "edit-item") {
      const found = findMealItem(form.dataset.plan, form.dataset.meal, form.dataset.item);
      const gramsEl2 = form.elements.grams || form.querySelector("#ei-grams, #fi-grams, [name=grams]"); const grams = Number(String(gramsEl2 ? gramsEl2.value : "").replace(",", "."));
      if (!found || !(grams > 0) || grams > 5000) { markInvalid(form, "grams"); toast("Quantidade deve ser maior que zero (máx. 5000 g).", true); return; }
      found.item.grams = grams;
      closeModal(); saveState(); render(); toast("Quantidade atualizada.");
    } else if (kind === "apply-template") {
      const tpl = (state.planTemplates || []).find(function (x) { return x.id === form.dataset.id; });
      if (!tpl || !validateRequired(form, ["patientId"])) return;
      const pl = JSON.parse(JSON.stringify(tpl));
      pl.id = uid("pln");
      pl.patientId = form.elements.patientId.value;
      pl.name = String(form.elements.name.value || tpl.name).trim() || tpl.name;
      delete pl.createdAt;
      (pl.meals || []).forEach(function (meal) {
        meal.id = uid("meal");
        (meal.items || []).forEach(function (it) { it.id = uid("ali"); it.flagged = false; });
      });
      const createFromTemplate = function () {
        state.plans.push(pl);
        ui.planId = pl.id; ui.selectedPlanPatient = pl.patientId; ui.tab = "plano"; ui.sub = null;
        closeModal(); saveState(); render();
        toast("Plano criado a partir do modelo. Confira alergias e metas.");
      };
      guardPlanSafety(pl, "criar este plano para " + patientName(pl.patientId), createFromTemplate);
    } else if (kind === "patient-habit-auth") {
      const invite = habitInviteFromHash();
      if (!invite || !validateRequired(form, ["email", "password"])) return;
      const email = form.elements.email.value.trim();
      const password = form.elements.password.value;
      if (password.length < 6) { markInvalid(form, "password"); toast("Senha com no mínimo 6 caracteres.", true); return; }
      const mode = form._submitter && form._submitter.dataset.patientAuthMode === "login" ? "login" : "signup";
      if (form._submitter) { form._submitter.disabled = true; form._submitter.textContent = "Aguarde..."; }
      (async function () {
        try {
          if (mode === "signup") {
            const r = await window.NutriCloud.signUp(email, password);
            if (r && !r.access_token) {
              toast("Conta criada. Confirme seu e-mail e volte a este link para entrar.");
              renderPatientHabits(invite);
              return;
            }
          } else {
            await window.NutriCloud.signIn(email, password);
          }
          toast("Conta pronta. Agora preencha seus hábitos.");
          renderPatientHabits(invite);
        } catch (e) {
          toast(e.message || "Não foi possível entrar.", true);
          renderPatientHabits(invite);
        }
      })();
    } else if (kind === "patient-habit-checkin") {
      const btn = document.querySelector('[data-act="portal-close-day"]');
      if (btn) portalCloseDay(btn);
      return;
      const invite = habitInviteFromHash();
      if (!invite) return;
      const adherence = Math.round(formNum(form, "adherence", 0));
      const hunger = Math.round(formNum(form, "hunger", 0));
      const water = formNum(form, "water", 0);
      const sleep = formNum(form, "sleep", 0);
      if (!form.elements.date.value) { markInvalid(form, "date"); toast("Informe a data.", true); return; }
      if (!between(adherence, 1, 5)) { markInvalid(form, "adherence"); toast("Adesão deve ser de 1 a 5.", true); return; }
      if (form.elements.hunger.value && !between(hunger, 1, 5)) { markInvalid(form, "hunger"); toast("Fome deve ser de 1 a 5.", true); return; }
      if (form.elements.water.value && !between(water, 0, 10)) { markInvalid(form, "water"); toast("Água deve ser de 0 a 10 litros.", true); return; }
      if (form.elements.sleep.value && !between(sleep, 0, 24)) { markInvalid(form, "sleep"); toast("Sono deve ser de 0 a 24 horas.", true); return; }
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Enviando..."; }
      (async function () {
        try {
          await supabaseRest("/rest/v1/rpc/submit_habit_checkin", {
            method: "POST",
            body: JSON.stringify({
              p_token: invite.token,
              p_date: form.elements.date.value,
              p_adherence: adherence,
              p_hunger: form.elements.hunger.value ? hunger : null,
              p_water: form.elements.water.value ? water : null,
              p_sleep: form.elements.sleep.value ? sleep : null,
              p_trained: !!form.elements.trained.checked,
              p_note: String(form.elements.note.value || "").trim()
            })
          });
          const result = document.getElementById("patient-habit-result");
          const zapText = encodeURIComponent("Olá! Acabei de preencher meu acompanhamento de hábitos de " + dateBR(form.elements.date.value) + " no nutriOS.");
          if (result) result.classList.add("habit-result-ok"), result.innerHTML = '<strong>Recebido. Obrigado, dia registrado!</strong> ' +
            (invite.professionalPhone ? '<a href="https://wa.me/' + esc(invite.professionalPhone) + '?text=' + zapText + '" target="_blank" rel="noopener noreferrer">Avisar no WhatsApp</a>' : 'Seu profissional já pode ver no acompanhamento.');
          toast("Hábitos enviados.");
        } catch (e) {
          toast(e.message || "Não foi possível enviar. Tente de novo.", true);
        } finally {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Enviar para acompanhamento"; }
        }
      })();
    } else if (kind === "checkin") {
      const pid = form.dataset.id;
      const adherence = Math.round(formNum(form, "adherence", 0));
      const hunger = Math.round(formNum(form, "hunger", 0));
      const water = formNum(form, "water", 0);
      const sleep = formNum(form, "sleep", 0);
      if (!between(adherence, 1, 5)) { markInvalid(form, "adherence"); toast("Adesão deve ser de 1 a 5.", true); return; }
      if (form.elements.hunger.value && !between(hunger, 1, 5)) { markInvalid(form, "hunger"); toast("Fome deve ser de 1 a 5.", true); return; }
      if (form.elements.water.value && !between(water, 0, 10)) { markInvalid(form, "water"); toast("Água deve ser de 0 a 10 litros.", true); return; }
      if (form.elements.sleep.value && !between(sleep, 0, 24)) { markInvalid(form, "sleep"); toast("Sono deve ser de 0 a 24 horas.", true); return; }
      state.checkins = state.checkins || [];
      const data = {
        patientId: pid, date: todayISO(), adherence: adherence,
        hunger: form.elements.hunger.value ? hunger : "",
        water: form.elements.water.value ? water : "",
        sleep: form.elements.sleep.value ? sleep : "",
        trained: !!form.elements.trained.checked,
        note: String(form.elements.note.value || "").trim()
      };
      const existing = state.checkins.find(function (x) { return x.patientId === pid && x.date === todayISO(); });
      if (existing) Object.assign(existing, data);
      else state.checkins.push(Object.assign({ id: uid("chk") }, data));
      ui.checkinPatientId = pid;
      closeModal(); saveState(); render(); toast("Check-in salvo.");
    } else if (kind === "barcode") {
      const code = String(form.elements.code.value || "").trim();
      closeModal();
      lookupBarcode(code);
    } else if (kind === "note") {
      if (!validateRequired(form, ["patientId", "date", "text"])) return;
      const data = { patientId: form.elements.patientId.value, date: form.elements.date.value, text: form.elements.text.value.trim() };
      if (form.dataset.id) {
        const nt = state.notes.find(function (x) { return x.id === form.dataset.id; });
        if (nt) Object.assign(nt, data);
      } else state.notes.push(Object.assign({ id: uid("nte") }, data));
      closeModal(); saveState(); render(); toast("Nota salva.");
    } else if (kind === "diary") {
      if (!validateRequired(form, ["date", "text"])) return;
      const pat = getPatient(form.dataset.patient);
      if (!pat) return;
      if (!Array.isArray(pat.diary)) pat.diary = [];
      const data = {
        date: form.elements.date.value,
        category: DIARY_CATEGORIES.includes(form.elements.category.value) ? form.elements.category.value : "Observação",
        title: String(form.elements.title.value || "").trim(),
        text: String(form.elements.text.value || "").trim(),
        pinned: !!form.elements.pinned.checked
      };
      if (form.dataset.id) {
        const e = pat.diary.find(function (x) { return x.id === form.dataset.id; });
        if (e) Object.assign(e, data, { updatedAt: new Date().toISOString() });
      } else pat.diary.push(Object.assign({ id: uid("dia"), createdAt: new Date().toISOString() }, data));
      closeModal(); saveState(); render(); toast("Entrada do diário salva.");
    } else if (kind === "patient-measures") {
      const pat = getPatient(form.dataset.id);
      if (!pat) return;
      const measures = measuresFromForm(form);
      const ranges = { neck: [20, 80], waist: [30, 250], hip: [40, 250], arm: [10, 80], thigh: [20, 120], calf: [15, 80] };
      for (const k in ranges) {
        if (form.elements[k].value && !between(measures[k], ranges[k][0], ranges[k][1])) {
          markInvalid(form, k); toast("Medida fora do intervalo plausível (" + ranges[k][0] + "-" + ranges[k][1] + " cm).", true); return;
        }
      }
      const w = formNum(form, "weight");
      if (form.elements.weight.value && !between(w, 10, 400)) { markInvalid(form, "weight"); toast("Peso deve estar entre 10 e 400 kg.", true); return; }
      const date = form.elements.date.value || todayISO();
      const prevWeight = pat.weight, prevMeasurements = pat.measurements ? JSON.parse(JSON.stringify(pat.measurements)) : null;
      const isCurrent = !pat.measurements || !pat.measurements.date || date >= pat.measurements.date;
      if (isCurrent) pat.measurements = Object.assign({}, measures, { date: date });
      if (w > 0 && isCurrent) pat.weight = w;
      const bf = calcBodyFatNavy(pat.sex, pat.height, measures.neck, measures.waist, measures.hip);
      if (w > 0 || measures.waist > 0) {
        const rec = {
          patientId: pat.id, date: date,
          weight: w > 0 ? w : null,
          waist: measures.waist > 0 ? measures.waist : null,
          leanMass: (bf != null && w > 0) ? Math.round(w * (1 - bf / 100) * 10) / 10 : null,
          bodyFat: bf != null ? bf : null,
          measurements: Object.assign({}, measures),
          _prevPatientWeight: prevWeight, _prevMeasurements: prevMeasurements
        };
        const sameDay = state.evolutions.find(function (x) { return x.patientId === pat.id && x.date === date; });
        if (sameDay) {
          ["weight", "waist", "leanMass", "bodyFat"].forEach(function (k) { if (rec[k] != null) sameDay[k] = rec[k]; });
          sameDay.measurements = Object.assign({}, sameDay.measurements || {}, rec.measurements);
          if (sameDay._prevPatientWeight == null) sameDay._prevPatientWeight = prevWeight;
          if (!sameDay._prevMeasurements) sameDay._prevMeasurements = prevMeasurements;
        } else state.evolutions.push(Object.assign({ id: uid("evo") }, rec));
      }
      closeModal(); saveState(); render(); toast("Medidas salvas.");
    } else if (kind === "evo") {
      if (!validateRequired(form, ["patientId", "date", "weight"])) return;
      const w = formNum(form, "weight");
      const waist = formNum(form, "waist");
      const leanMass = formNum(form, "leanMass");
      const bodyFat = formNum(form, "bodyFat");
      if (!between(w, 10, 400)) { markInvalid(form, "weight"); toast("Peso deve estar entre 10 e 400 kg.", true); return; }
      if (form.elements.waist.value && !between(waist, 30, 250)) { markInvalid(form, "waist"); toast("Cintura inválida (30-250 cm).", true); return; }
      if (form.elements.leanMass.value && !between(leanMass, 5, 200)) { markInvalid(form, "leanMass"); toast("Massa magra inválida (5-200 kg).", true); return; }
      if (form.elements.bodyFat.value && !between(bodyFat, 1, 80)) { markInvalid(form, "bodyFat"); toast("Gordura corporal inválida (1-80%).", true); return; }
      const p = getPatient(form.elements.patientId.value);
      const data = {
        patientId: form.elements.patientId.value,
        date: form.elements.date.value,
        weight: w,
        waist: form.elements.waist.value ? waist : null,
        leanMass: form.elements.leanMass.value ? leanMass : null,
        bodyFat: form.elements.bodyFat.value ? bodyFat : null,
        _prevPatientWeight: p ? p.weight : null,
        _prevMeasurements: p && p.measurements ? JSON.parse(JSON.stringify(p.measurements)) : null
      };
      state.evolutions.push(Object.assign({ id: uid("evo") }, data));
      if (p) {
        const latest = lastValidRecord(evolutionsForPatient(p.id), "weight");
        if (latest && latest.date === data.date) p.weight = w;
        if (data.waist != null && (!p.measurements || !p.measurements.date || data.date >= p.measurements.date)) {
          p.measurements = Object.assign({}, p.measurements || {}, { waist: data.waist, date: data.date });
        }
      }
      closeModal(); saveState(); render(); toast("Medição registrada.");
    } else if (kind === "custom-food") {
      if (!validateRequired(form, ["name", "kcal", "p", "c", "fat"])) return;
      const kcal = formNum(form, "kcal"), p = formNum(form, "p"), c = formNum(form, "c"), fat = formNum(form, "fat");
      if (!(kcal >= 0 && kcal <= 1000) || !(p >= 0 && p <= 100) || !(c >= 0 && c <= 100) || !(fat >= 0 && fat <= 100)) {
        toast("Confira os macros por 100 g (kcal 0–1000; macros 0–100).", true); return;
      }
      if (p * 4 + c * 4 + fat * 9 > kcal * 1.35 + 40) {
        toast("Atenção: calorias e macros parecem incompatíveis (macros geram ~" + Math.round(p * 4 + c * 4 + fat * 9) + " kcal vs " + kcal + " kcal). Ajuste antes de salvar.", true); return;
      }
      const unit = form.elements.unit.value || "g";
      const mlDensity = Math.min(2, Math.max(0.5, formNum(form, "mlDensity", 1) || 1));
      const scoopGrams = Math.min(300, Math.max(5, formNum(form, "scoopGrams", 30) || 30));
      const portions = [];
      if (unit === "ml") portions.push({ label: "copo (200 ml)", grams: Math.round(200 * mlDensity * 10) / 10 });
      else if (unit === "scoop") portions.push({ label: "1,5 scoops", grams: Math.round(scoopGrams * 1.5 * 10) / 10 });
      parseExtraPortions(form.elements.extraPortions.value).forEach(function (p) { portions.push(p); });
      const micros = {};
      [["m_fiber","fiber"],["m_sodium","sodium"],["m_calcium","calcium"],["m_iron","iron"],["m_potassium","potassium"],["m_vitC","vitC"]].forEach(function (pair) {
        const v = formNum(form, pair[0], 0);
        if (v > 0) micros[pair[1]] = v;
      });
      const allergens = Array.prototype.slice.call(form.querySelectorAll('[data-act="toggle-allergen"][aria-pressed="true"]')).map(function (b) { return b.dataset.allergen; });
      const data = {
        name: form.elements.name.value.trim(),
        category: form.elements.category.value.trim() || "Alimento próprio",
        unit: unit, mlDensity: mlDensity, scoopGrams: scoopGrams,
        kcal: kcal, p: p, c: c, fat: fat,
        portions: portions, allergens: allergens, micros: micros, custom: true, aliases: []
      };
      state.customFoods = state.customFoods || [];
      if (form.dataset.id) {
        const f = state.customFoods.find(function (x) { return x.id === form.dataset.id; });
        if (f) Object.assign(f, data);
      } else state.customFoods.push(Object.assign({ id: uid("cf") }, data));
      closeModal(); rebuildFoodMap(); saveState(); render(); toast("Alimento salvo no seu banco!");
    } else if (kind === "add-recipe-meal") {
      const recipe = (state.recipes || []).find(function (x) { return x.id === form.dataset.id; });
      if (!recipe) return;
      const parts = String(form.elements.targetMeal.value || "").split("|");
      const pl = getPlan(parts[0]);
      const meal = pl && (pl.meals || []).find(function (m) { return m.id === parts[1]; });
      const portions = Math.min(20, Math.max(0.25, formNum(form, "portions", 1) || 1));
      if (!pl || !meal) { toast("Selecione uma refeição válida.", true); return; }
      const factor = portions / Math.max(1, Number(recipe.servings) || 1);
      const patient = getPatient(pl.patientId);
      const prepared = [];
      let conflicts = 0;
      (recipe.items || []).forEach(function (it) {
        const f = FOOD_MAP[it.foodId];
        if (!f) return;
        const grams = Math.round(numOr(it.grams, 0) * factor * 10) / 10;
        if (!(grams > 0)) return;
        const cf = allergenConflict(f, patient);
        if (cf.length) conflicts++;
        prepared.push({ id: uid("it"), foodId: f.id, grams: grams, flagged: cf.length > 0, recipeName: recipe.name });
      });
      const doAdd = function () {
        prepared.forEach(function (it) { meal.items.push(it); });
        closeModal(); saveState();
        ui.tab = "plano"; ui.planId = pl.id; ui.selectedPlanPatient = pl.patientId; ui.sub = null;
        render(); toast("Receita adicionada à refeição (" + portions + " porção/ões).");
      };
      if (conflicts && !form._allergyOk) {
        confirmAction("Alerta de alergia", "Esta receita tem " + conflicts + " item(ns) com alérgeno da ficha de " + patientName(pl.patientId) + ". Adicionar mesmo assim?", function () { form._allergyOk = true; doAdd(); }, { danger: true, okLabel: "Adicionar mesmo assim" });
        return;
      }
      doAdd();
    } else if (kind === "workout-exercise-new") {
      if (!validateRequired(form, ["name", "group"])) return;
      const w = (state.workouts || []).find(function (x) { return x.id === form.dataset.w; });
      if (!w) { toast("Treino não encontrado. Abra a lista novamente.", true); return; }
      const exercise = {
        id: uid("custom-ex"), custom: true, name: form.elements.name.value.trim(),
        grupo: form.elements.group.value, musculos: form.elements.muscles.value.trim(),
        equipamento: form.elements.equipment.value.trim(), series: form.elements.sets.value.trim() || "3",
        reps: form.elements.reps.value.trim() || "10-12", load: form.elements.load.value.trim(),
        descanso: form.elements.rest.value.trim() || "60-90s", notes: form.elements.notes.value.trim()
      };
      state.customExercises = state.customExercises || [];
      state.customExercises.push(exercise);
      w.sessions = w.sessions || [];
      let session = w.sessions[0];
      if (!session) {
        session = { id: uid("ws"), name: "Sessão 1", exercises: [] };
        w.sessions.push(session);
      }
      session.exercises = session.exercises || [];
      session.exercises.push({
        id: uid("we"), name: exercise.name, customExerciseId: exercise.id,
        sets: exercise.series, reps: exercise.reps, load: exercise.load,
        descanso: exercise.descanso, notes: exercise.notes
      });
      closeModal();
      saveState();
      render();
      workoutModule.refreshExerciseGroup(exercise.grupo);
      toast("Exercício salvo e adicionado ao treino.");
    } else if (kind === "edit-ex") {
      const w = (state.workouts || []).find(function (x) { return x.id === form.dataset.w; });
      const s = w && (w.sessions || []).find(function (x) { return x.id === form.dataset.s; });
      const ex = s && (s.exercises || []).find(function (x) { return x.id === form.dataset.e; });
      if (!w || !s || !ex) { toast("Treino ou exercício não encontrado.", true); return; }
      ex.name = form.elements.name.value.trim() || ex.name;
      ex.sets = form.elements.sets.value.trim() || ex.sets;
      ex.reps = form.elements.reps.value.trim() || ex.reps;
      ex.load = form.elements.load.value.trim();
      ex.descanso = form.elements.rest.value.trim();
      ex.notes = form.elements.notes.value.trim();
      closeModal();
      if (ui.modalStack.length) closeModal();
      saveState(); render(); toast("Exercício atualizado.");
      workoutModule.openWorkoutExercisesModal(w.id);
    } else if (kind === "workout") {
      if (!validateRequired(form, ["patientId","name"])) return;
      const data = { patientId: form.elements.patientId.value, name: form.elements.name.value.trim(), goal: form.elements.goal.value.trim(), notes: form.elements.notes.value.trim() };
      state.workouts = state.workouts || [];
      if (form.dataset.id) { const w=state.workouts.find(function(x){return x.id===form.dataset.id;}); if(w) Object.assign(w,data); }
      else { const nw = Object.assign({id:uid("wrk"), sessions:[{id:uid("ws"),name:"Sessão 1",exercises:[]}]}, data); state.workouts.push(nw); ui.workoutPatientId = nw.patientId; }
      closeModal(); saveState(); render(); toast("Treino salvo.");
    } else if (kind === "settings") {
      if (!validateRequired(form, ["professionalName"])) return;
      state.config = Object.assign({}, state.config, {
        professionalName: form.elements.professionalName.value.trim(),
        professionalRole: form.elements.professionalRole.value.trim(),
        giftSignature: form.elements.giftSignature.value.trim(),
        professionalPhone: form.elements.professionalPhone ? form.elements.professionalPhone.value.trim() : "",
        professionalRegistration: form.elements.professionalRegistration ? form.elements.professionalRegistration.value.trim() : ""
      });
      closeModal(); saveState(); render(); toast("Configurações salvas.");
    } else if (kind === "cloud-auth") {
      if (!validateRequired(form, ["email", "password"])) return;
      const cloud = window.NutriCloud;
      if (!cloud || !cloud.hasConfig()) { toast("Nuvem não configurada.", true); return; }
      const email = form.elements.email.value.trim();
      const password = form.elements.password.value;
      if (password.length < 6) { markInvalid(form, "password"); return; }
      const submitter = form._submitter;
      const mode = submitter && submitter.dataset.cloudMode === "signup" ? "signup" : "login";
      if (submitter) { submitter.disabled = true; submitter.textContent = "Aguarde..."; }
      (async function () {
        try {
          if (mode === "signup") {
            const r = await cloud.signUp(email, password);
            if (r && !r.access_token && r.user && !r.session) {
              toast("Conta criada. Confirme seu e-mail e depois entre."); 
              if (submitter) { submitter.disabled = false; submitter.textContent = "Criar conta"; }
              return;
            }
          } else {
            await cloud.signIn(email, password);
          }
          await syncFromCloud({ toast: true });
          render();
        } catch (e) {
          toast((e && e.message) || "Não foi possível entrar.", true);
          if (submitter) { submitter.disabled = false; submitter.textContent = mode === "signup" ? "Criar conta" : "Entrar"; }
        }
      })();
    }
  }

  function init() {
    state = loadState();
    const patientInvite = habitInviteFromHash();
    workoutModule = createWorkoutModule({
      getState: function () { return state; },
      getUI: function () { return ui; },
      getPatient: getPatient,
      getWorkouts: getWorkouts,
      workoutTotals: workoutTotals,
      emptyState: emptyState,
      icon: icon,
      esc: esc,
      fieldHTML: fieldHTML,
      openModal: openModal,
      closeModal: closeModal,
      render: render,
      openWorkoutForm: function (patientId) { openWorkoutForm(null, patientId); },
      uid: uid,
      toast: toast,
      saveState: saveState
    });
    rebuildFoodMap();
    if (!patientInvite && window.NutriCloud && window.NutriCloud.hasConfig() && window.NutriCloud.isLoggedIn()) {
      setCloudStatus({ mode: "syncing" });
      syncFromCloud();
    } else if (window.NutriCloud && window.NutriCloud.hasConfig()) {
      setCloudStatus({ mode: "signedout" });
    }
    document.addEventListener("visibilitychange", function () {
      if (patientInvite || !window.NutriCloud) return;
      if (!document.hidden && window.NutriCloud.isLoggedIn()) syncFromCloud({ silent: true });
      if (document.hidden && cloudDirtyAt() && window.NutriCloud.isLoggedIn()) { clearTimeout(cloudTimer); pushToCloud(); }
    });
    if (typeof window.addEventListener === "function") {
      window.addEventListener("online", function () {
        if (!patientInvite && window.NutriCloud && window.NutriCloud.isLoggedIn()) syncFromCloud({ silent: true });
      });
      window.addEventListener("focus", function () {
        if (!patientInvite && window.NutriCloud && window.NutriCloud.isLoggedIn()) syncFromCloud({ silent: true });
      });
      window.addEventListener("pageshow", function () {
        if (!patientInvite && window.NutriCloud && window.NutriCloud.isLoggedIn()) syncFromCloud({ silent: true });
      });
      window.addEventListener("pagehide", function () {
        if (!patientInvite && cloudDirtyAt() && window.NutriCloud && window.NutriCloud.isLoggedIn()) { clearTimeout(cloudTimer); pushToCloud(); }
      });
    }
    // v102: tablet aberto em primeiro plano nunca buscava de novo; paciente
    // criado no celular so aparecia reabrindo o app. Agora busca a cada 20s.
    setInterval(function () {
      if (!patientInvite && !document.hidden && window.NutriCloud && window.NutriCloud.isLoggedIn()) syncFromCloud({ silent: true });
    }, 20000);
    document.addEventListener("click", function (e) {
      if (e.target.matches && e.target.matches("[data-backdrop]")) { closeModal(e.target); return; }
      const el = e.target.closest("[data-act]");
      if (!el || el.tagName === "SELECT" || el.tagName === "INPUT") return;
      // Alguns botões (alimentos/receitas) ficaram registrados em CHANGES;
      // o clique precisa enxergar os dois mapas, senão o botão fica morto.
      const fn = ACTIONS[el.dataset.act] || CHANGES[el.dataset.act];
      if (fn) { e.preventDefault(); fn(el); }
    });
    document.addEventListener("change", function (e) {
      const el = e.target;
      if (el.id === "taco-csv-file" && el.files && el.files[0]) {
        importTacoCSV(el.files[0]);
        el.value = "";
        return;
      }
      if (el.id === "backup-file" && el.files && el.files[0]) {
        importBackupFile(el.files[0]);
        el.value = "";
        return;
      }
      if (el.dataset.mealGoal) {
        const plan = getPlan(el.dataset.plan);
        const meal = plan && allPlanMeals(plan).find(function (m) { return m.id === el.dataset.mealGoal; });
        if (meal) { meal.goalKcal = Math.max(0, Number(el.value) || 0) || null; saveState(); render(); }
        return;
      }
      if (el.form) clearInvalid(el.form);
      const fn = el.dataset.act && CHANGES[el.dataset.act];
      if (fn) fn(el);
    });
    document.addEventListener("input", function (e) {
      const el = e.target;
      if (el.form) clearInvalid(el.form);
      const live = el.dataset.live;
      if (live === "dash-quick") {
        ui.dashQuick = el.value;
        clearTimeout(ui._dashTimer);
        ui._dashTimer = setTimeout(function () {
          const box = document.getElementById("dash-quick-results");
          if (box) box.innerHTML = dashQuickHTML(ui.dashQuick);
        }, 90);
      } else if (live === "patient-search") {
        ui.patientSearch = el.value;
        const q = norm(ui.patientSearch);
        const list = state.patients.filter(function (p) { return !q || norm(p.name).includes(q) || norm(p.goal).includes(q); })
          .sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR"); });
        const box = document.getElementById("patients-list");
        if (box) box.innerHTML = patientListHTML(list);
      } else if (live === "food-search") {
        ui.foodSearch = el.value;
        const box = document.getElementById("food-results");
        if (ui.foodSource === "local") {
          if (box) box.innerHTML = foodResultsHTML(ui.foodSearch);
        } else if (ui.foodSource === "off" || ui.foodSource === "usda") {
          ui.foodRequestToken++;
          ui.foodRemoteResults = []; ui.foodRemoteError = ""; ui.foodRemoteQuery = ""; ui.foodRemoteLoading = false;
          if (box) box.innerHTML = foodSourceResultsHTML(ui.foodSearch);
          clearTimeout(ui._foodSearchTimer);
          if (ui.foodSearch.trim().length >= 2) {
            ui._foodSearchTimer = setTimeout(function () { searchFoodSource(ui.foodSearch); }, 350);
          }
        } else if (box) box.innerHTML = foodSourceResultsHTML(ui.foodSearch);
      } else if (live === "usda-api-key") {
        ui.usdaApiKey = el.value;
      } else if (live === "doc-editor") {
        const box = document.getElementById("doc-editor-preview");
        if (box) box.innerHTML = docPreviewHTML(el.value);
      } else if (el.id === "phrase-input") {
        ui.phraseText = el.value;
      } else if (el.form && el.form.dataset && el.form.dataset.form === "patient-measures" && ["weight", "neck", "waist", "hip", "arm", "thigh", "calf"].includes(el.name)) {
        const form = el.form;
        const pat = getPatient(form.dataset.id);
        const mbox = form.querySelector("#measures-results");
        if (pat && mbox) mbox.innerHTML = measuresResultsHTML(pat.sex, pat.age, pat.height, formNum(form, "weight"), measuresFromForm(form));
      } else if (el.form && el.form.dataset && el.form.dataset.form === "patient" && ["age", "height", "weight", "sex", "activityLevel", "neck", "waist", "hip", "arm", "thigh", "calf"].includes(el.name)) {
        const form = el.form;
        const wrap = form.querySelector("#energy-estimate-wrap");
        if (wrap) {
          wrap.innerHTML = energyEstimateHTML(form.elements.sex ? form.elements.sex.value : "", formNum(form, "weight"), formNum(form, "height"), formNum(form, "age"), form.elements.activityLevel ? form.elements.activityLevel.value : "leve");
        }
        const mbox = form.querySelector("#measures-results");
        if (mbox) {
          mbox.innerHTML = measuresResultsHTML(form.elements.sex ? form.elements.sex.value : "", formNum(form, "age"), formNum(form, "height"), formNum(form, "weight"), measuresFromForm(form));
        }
      } else if (el.dataset.parseGrams != null) {
        const idx = Number(el.dataset.parseGrams);
        if (ui.parsedItems[idx]) ui.parsedItems[idx].grams = Number(el.value) || 0;
      }
    });
    document.addEventListener("submit", function (e) {
      const form = e.target;
      if (!form.dataset || !form.dataset.form) return;
      e.preventDefault();
      form._submitter = e.submitter || null;
      try { handleForm(form); }
      catch (err) { console.error(err); toast("Não foi possível salvar: " + (err && err.message ? err.message : "erro inesperado") + ". Nada foi apagado; confira os campos e tente de novo.", true); }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && ui.modalStack.length) closeModal();
    });
    if (patientInvite) renderPatientHabits(patientInvite);
    else if (getPinRecord()) {
      // PIN antes de renderizar: dado real não entra no DOM atrás da trava.
      showLockScreen();
    } else render();
    let hiddenAt = 0;
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 2 * 60 * 1000 && getPinRecord() && !patientInvite) showLockScreen();
    });
    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
      const hadController = !!navigator.serviceWorker.controller;
      let reloadingForUpdate = false;
      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (!hadController || reloadingForUpdate) return;
        if (ui.modalStack.length) { toast("Nova versão pronta. Feche esta janela e reabra o app para atualizar."); return; }
        reloadingForUpdate = true;
        window.location.reload();
      });
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
        .then(function (registration) { return registration.update(); })
        .catch(function () {});
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

/* v55 luz ambiente: anoitece com o dia, sem trocar o tema manual */
(function(){function amb(){var h=new Date().getHours();var p=h<6?"madrugada":h<12?"manha":h<18?"tarde":"noite";document.documentElement.setAttribute("data-ambient",p);}amb();setInterval(amb,15*60*1000);})();

/* ===== Top3 design aprovado 01/01/2027 (60fps/BoardUI/Bencho) ===== */
;(function(){
'use strict';
if(window.__bzTop3)return;window.__bzTop3=true;
var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function vibrate(ms){try{if(navigator.vibrate)navigator.vibrate(ms);}catch(e){}}

/* Press-hold que acelera: segurar repete cada vez mais rápido. */
function holdRepeat(btn,fn){
  var t1=null,t2=null,repeated=false,delay=190;
  function stop(){clearTimeout(t1);clearInterval(t2);t1=t2=null;}
  btn.addEventListener('pointerdown',function(ev){
    if(ev.pointerType==='mouse'&&ev.button!==0)return;
    repeated=false;delay=190;
    t1=setTimeout(function tick(){
      repeated=true;fn();
      delay=Math.max(60,delay-28);
      t2=setTimeout(tick,delay);
    },460);
  });
  ['pointerup','pointercancel','pointerleave','lostpointercapture'].forEach(function(n){btn.addEventListener(n,stop);});
  btn.addEventListener('click',function(ev){
    if(repeated){ev.preventDefault();ev.stopImmediatePropagation();repeated=false;}
  },true);
}
/* LifeOS: +5% / +10 min segurando (delegação, itens rerenderizam) */
document.addEventListener('pointerdown',function(ev){
  var btn=ev.target.closest&&ev.target.closest('[data-action="book-plus5"],[data-action="book-plus10"]');
  if(!btn||btn.__bzHold)return;btn.__bzHold=true;
  holdRepeat(btn,function(){btn.click();});
  btn.dispatchEvent(new PointerEvent('pointerdown',{bubbles:false,pointerType:ev.pointerType,button:0}));
},true);

/* Swipe pra concluir (desfazer fica no fluxo existente de cada app).
   LifeOS: prioridade -> check (toast Desfazer). nutriOS: série -> check (swipe de novo desmarca). */
var swipe=null;
document.addEventListener('pointerdown',function(ev){
  if(swipe||(ev.pointerType==='mouse'&&ev.button!==0))return;
  if(ev.target.closest('button,input,select,textarea,a,[data-drag-handle]'))return;
  var el=ev.target.closest&&ev.target.closest('.todo-item');
  if(!el)return;
  swipe={el:el,id:ev.pointerId,x0:ev.clientX,y0:ev.clientY,dx:0,lock:false};
  el.classList.add('bz-swipe');
});
document.addEventListener('pointermove',function(ev){
  if(!swipe||ev.pointerId!==swipe.id)return;
  var dx=ev.clientX-swipe.x0,dy=ev.clientY-swipe.y0;
  if(!swipe.lock){
    if(Math.abs(dx)<10&&Math.abs(dy)<10)return;
    if(Math.abs(dy)>Math.abs(dx)){swipe.el.classList.remove('bz-swipe');swipe=null;return;}
    swipe.lock=true;swipe.el.classList.add('is-swiping');
  }
  swipe.dx=Math.max(-24,Math.min(110,dx));
  if(!reduced)swipe.el.style.transform='translateX('+swipe.dx+'px)';
  swipe.el.classList.toggle('bz-swipe-ready',swipe.dx>72);
},{passive:true});
function endSwipe(commit){
  if(!swipe)return;var s=swipe;swipe=null;
  s.el.classList.remove('is-swiping','bz-swipe-ready');
  s.el.style.transition=reduced?'':'transform .32s cubic-bezier(.22,1.36,.36,1)';
  s.el.style.transform='';
  setTimeout(function(){s.el.style.transition='';},340);
  if(commit&&s.dx>72){
    var btn=s.el.querySelector('[data-action="toggle"],[data-act="portal-check"]');
    if(btn){vibrate(10);btn.click();}
  }
}
document.addEventListener('pointerup',function(ev){if(swipe&&ev.pointerId===swipe.id)endSwipe(true);});
document.addEventListener('pointercancel',function(ev){if(swipe&&ev.pointerId===swipe.id)endSwipe(false);});

/* Bottom sheet: arrastar o topo do modal pra baixo fecha (snap/flick);
   soltar antes volta com mola. Só celular, onde o modal é sheet. */
var sheet=null;
document.addEventListener('pointerdown',function(ev){
  if(window.innerWidth>700||sheet)return;
  var head=ev.target.closest&&ev.target.closest('.modal-head');
  if(!head||ev.target.closest('button,input,select,textarea'))return;
  var modal=head.closest('.modal');if(!modal)return;
  sheet={modal:modal,id:ev.pointerId,y0:ev.clientY,dy:0,t0:Date.now()};
  modal.style.animation='none';modal.style.transition='none';
});
document.addEventListener('pointermove',function(ev){
  if(!sheet||ev.pointerId!==sheet.id)return;
  sheet.dy=Math.max(0,ev.clientY-sheet.y0);
  if(!reduced)sheet.modal.style.transform='translateY('+sheet.dy+'px)';
},{passive:true});
function endSheet(){
  if(!sheet)return;var s=sheet;sheet=null;
  var flick=s.dy>36&&(Date.now()-s.t0)<260;
  if(s.dy>96||flick){
    var close=s.modal.querySelector('[data-act="close-modal"]');
    s.modal.style.transform='';s.modal.style.transition='';
    if(close)close.click();
  }else{
    s.modal.style.transition=reduced?'':'transform .36s cubic-bezier(.22,1.36,.36,1)';
    s.modal.style.transform='';
    setTimeout(function(){s.modal.style.transition='';},380);
  }
}
document.addEventListener('pointerup',function(ev){if(sheet&&ev.pointerId===sheet.id)endSheet();});
document.addEventListener('pointercancel',function(ev){if(sheet&&ev.pointerId===sheet.id)endSheet();});

/* Bencho: stepper de carga com snap de 2,5 kg + press-hold.
   Portal do aluno (kg por série) e campo Carga do editor de exercício. */
function snap25(v){return Math.round(v/2.5)*2.5;}
function fmt(v){return String(Math.round(v*10)/10).replace('.',',');}
function stepLoad(input,dir){
  var raw=String(input.value||'').replace(',','.');
  var cur=parseFloat(raw);if(!isFinite(cur))cur=0;
  var next=snap25(cur+dir*2.5);if(next<0)next=0;
  input.value=input.type==='number'?String(next):fmt(next)+' kg';
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
  vibrate(6);
}
function enhanceLoad(input){
  if(!input||input.__bzStep)return;input.__bzStep=true;
  var wrap=document.createElement('span');wrap.className='bz-stepper';
  input.parentNode.insertBefore(wrap,input);wrap.appendChild(input);
  [-1,1].forEach(function(dir){
    var b=document.createElement('button');
    b.type='button';b.className='bz-step-btn';
    b.textContent=dir<0?'−2,5':'+2,5';
    b.setAttribute('aria-label',(dir<0?'Diminuir':'Aumentar')+' carga em 2,5 kg');
    if(dir<0)wrap.insertBefore(b,input);else wrap.appendChild(b);
    b.addEventListener('click',function(){stepLoad(input,dir);});
    holdRepeat(b,function(){stepLoad(input,dir);});
  });
}
function enhanceAll(){
  document.querySelectorAll('#form-edit-ex input[name="load"]').forEach(enhanceLoad);
}
enhanceAll();
var mo=new MutationObserver(function(){enhanceAll();});
mo.observe(document.body,{childList:true,subtree:true});
})();

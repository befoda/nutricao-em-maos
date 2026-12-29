// ============================================================
// SUPLEMENTOS — base local curada (29/12/2026)
// Carregar DEPOIS de js/data.js. Mescla em APP_DATA.FOODS no
// mesmo formato dos alimentos (valores por 100 g), categoria
// "Suplementos", para entrar na busca e no plano alimentar.
//
// Valores: rótulo genérico de referência — variam por marca;
// conferir o rótulo do produto real antes de usar no plano.
// "porção" = porção usual declarada em rótulo, só referência
// de cálculo; NÃO é recomendação de dose. Sem prescrição:
// uso e dose são decisão do profissional responsável.
// Evidência: grupo AIS (Australian Institute of Sport) quando
// aplicável — A forte em situação específica, B emergente,
// C sem suporte claro. Regularização no Brasil: conferir o
// número de notificação/registro na Anvisa no rótulo.
// Fontes externas para produto específico: ver FONTES abaixo.
// ============================================================
(function () {
  if (!window.APP_DATA || !Array.isArray(window.APP_DATA.FOODS)) return;

  function sup(id, name, kcal, p, c, fat, allergens, portionGrams, aliases, ais, alerta) {
    return {
      id: id, name: name, category: "Suplementos",
      kcal: kcal, p: p, c: c, fat: fat,
      allergens: allergens || [],
      portions: [{ label: "porção do rótulo", grams: portionGrams }, { label: "100 g", grams: 100 }],
      aliases: aliases || [],
      suplemento: true, ais: ais || "—", alerta: alerta || "",
      dataSource: "Base local de suplementos (rótulo genérico)"
    };
  }

  var SUPLEMENTOS = [
    // Proteínas em pó (AIS A como sports food)
    sup("sup_whey_concentrado", "Whey protein concentrado", 380, 80, 8, 4, ["leite"], 30, ["whey", "whey protein", "proteína do soro"], "A", "Contém lactose em quantidade variável."),
    sup("sup_whey_isolado", "Whey protein isolado", 370, 86, 4, 1, ["leite"], 30, ["whey isolado", "isolate"], "A", "Menor lactose que o concentrado; conferir rótulo."),
    sup("sup_caseina", "Caseína (proteína do leite)", 360, 80, 6, 1.5, ["leite"], 30, ["caseína", "casein"], "A", "Digestão lenta; contém leite."),
    sup("sup_albumina", "Albumina (proteína da clara)", 380, 82, 4, 1, ["ovo"], 30, ["albumina", "clara em pó"], "A", "Contém ovo."),
    sup("sup_proteina_soja", "Proteína isolada de soja", 340, 85, 2, 1, ["soja"], 30, ["proteína de soja", "soy protein"], "A", "Contém soja."),
    sup("sup_blend_vegetal", "Blend proteico vegetal (soja+ervilha)", 380, 75, 10, 4, ["soja"], 30, ["blend vegetal", "proteína vegetal", "vegan protein"], "A", "Composição varia muito por marca."),
    sup("sup_colageno", "Colágeno hidrolisado", 360, 90, 0, 0, [], 10, ["colágeno", "collagen"], "B", "Perfil de aminoácidos incompleto; não substitui proteína total."),
    sup("sup_barra_proteina", "Barra de proteína", 350, 30, 40, 12, ["leite", "soja"], 60, ["barra proteica", "protein bar"], "A", "Açúcar e gordura variam muito; conferir rótulo."),
    sup("sup_hipercalorico", "Hipercalórico (mass gainer)", 400, 15, 75, 3, ["leite"], 100, ["hipercalórico", "mass gainer", "massa"], "A", "Densidade calórica alta; açúcar varia por marca."),

    // Ergogênicos com evidência (AIS A performance)
    sup("sup_creatina", "Creatina monohidratada", 0, 0, 0, 0, [], 3, ["creatina", "creatine"], "A", "Sem calorias no cálculo do plano."),
    sup("sup_beta_alanina", "Beta-alanina", 0, 0, 0, 0, [], 3, ["beta alanina", "beta-alanine"], "A", "Pode causar formigamento (parestesia)."),
    sup("sup_cafeina", "Cafeína (cápsula/comprimido)", 0, 0, 0, 0, [], 0.2, ["cafeína", "caffeine"], "A", "Somar com café/energéticos do dia; atenção ao sono."),
    sup("sup_nitrato", "Nitrato / suco de beterraba concentrado", 250, 8, 55, 0, [], 70, ["nitrato", "beterraba concentrada", "beetroot"], "A", "Produto e concentração variam; conferir rótulo."),
    sup("sup_bicarbonato", "Bicarbonato de sódio", 0, 0, 0, 0, [], 5, ["bicarbonato"], "A", "Risco gastrointestinal; uso só com acompanhamento."),
    sup("sup_pre_treino", "Pré-treino (fórmula pronta)", 350, 0, 70, 0, [], 10, ["pré-treino", "pre workout"], "C", "Fórmula varia; cafeína e estimulantes escondidos são o risco. Conferir rótulo inteiro."),

    // Carboidratos / energia
    sup("sup_maltodextrina", "Maltodextrina", 380, 0, 95, 0, [], 30, ["malto", "maltodextrina"], "A", "Carboidrato rápido."),
    sup("sup_dextrose", "Dextrose", 400, 0, 100, 0, [], 30, ["dextrose", "glicose em pó"], "A", "Carboidrato rápido."),
    sup("sup_palatinose", "Palatinose (isomaltulose)", 400, 0, 100, 0, [], 30, ["palatinose", "isomaltulose"], "B", "Liberação mais lenta que maltodextrina."),
    sup("sup_gel_carboidrato", "Gel de carboidrato", 250, 0, 62, 0, [], 30, ["gel", "gel energético"], "A", "Sports food para esforço prolongado."),
    sup("sup_isotonico_po", "Isotônico / repositor eletrolítico em pó", 360, 0, 90, 0, [], 20, ["isotônico", "eletrólitos", "repositor"], "A", "Sódio varia por marca."),
    sup("sup_eaa", "Aminoácidos essenciais (EAA)", 400, 100, 0, 0, [], 10, ["eaa", "aminoácidos essenciais"], "B", "Rótulo pode declarar 0 kcal; aqui conta ~4 kcal/g de aminoácido."),
    sup("sup_bcaa", "BCAA", 400, 100, 0, 0, [], 10, ["bcaa"], "C", "Sem vantagem clara com proteína total adequada."),
    sup("sup_glutamina", "Glutamina", 400, 100, 0, 0, [], 5, ["glutamina"], "C", "Sem suporte claro para hipertrofia em saudáveis."),
    sup("sup_citrulina", "Citrulina malato", 0, 0, 0, 0, [], 6, ["citrulina"], "B", "Evidência emergente."),

    // Micronutrientes e outros (calorias desprezíveis no plano)
    sup("sup_omega3", "Ômega-3 (óleo de peixe, cápsula)", 900, 0, 0, 100, ["peixe"], 1, ["ômega 3", "omega 3", "óleo de peixe"], "B", "Contém peixe; EPA/DHA por cápsula variam."),
    sup("sup_vitamina_d", "Vitamina D", 0, 0, 0, 0, [], 0.1, ["vitamina d", "colecalciferol"], "A*", "Grupo A só para corrigir deficiência comprovada."),
    sup("sup_ferro", "Ferro", 0, 0, 0, 0, [], 0.1, ["ferro"], "A*", "Grupo A só para corrigir deficiência comprovada; exame antes."),
    sup("sup_multivitaminico", "Multivitamínico", 0, 0, 0, 0, [], 1, ["multivitamínico", "polivitamínico"], "C", "Não substitui alimentação; doses variam."),
    sup("sup_magnesio", "Magnésio", 0, 0, 0, 0, [], 1, ["magnésio"], "C", "Forma química muda absorção e efeito intestinal."),
    sup("sup_zinco", "Zinco", 0, 0, 0, 0, [], 0.1, ["zinco"], "C", "Excesso interfere na absorção de cobre."),
    sup("sup_vitamina_b12", "Vitamina B12", 0, 0, 0, 0, [], 0.1, ["b12", "cobalamina"], "B", "Relevante em dietas sem produtos animais; exame orienta."),
    sup("sup_vitamina_c", "Vitamina C", 0, 0, 0, 0, [], 1, ["vitamina c", "ácido ascórbico"], "C", "Sem suporte claro para desempenho em saudáveis."),
    sup("sup_probiotico", "Probiótico", 0, 0, 0, 0, [], 1, ["probiótico"], "B", "Cepa e dose mudam tudo; conferir rótulo.")
  ];

  // Mescla sem duplicar: se o id já existir, atualiza o registro.
  var byId = {};
  window.APP_DATA.FOODS.forEach(function (f) { byId[f.id] = f; });
  SUPLEMENTOS.forEach(function (s) {
    if (byId[s.id]) Object.assign(byId[s.id], s);
    else { window.APP_DATA.FOODS.push(s); byId[s.id] = s; }
  });
  // O whey antigo ("whey", categoria Outros) vira o concentrado da base.
  if (byId["whey"] && byId["sup_whey_concentrado"]) {
    byId["whey"].category = "Suplementos";
    byId["whey"].suplemento = true;
    byId["whey"].ais = "A";
  }
  if (Array.isArray(window.APP_DATA.SHOPPING_CATEGORIES) &&
      window.APP_DATA.SHOPPING_CATEGORIES.indexOf("Suplementos") < 0) {
    window.APP_DATA.SHOPPING_CATEGORIES.push("Suplementos");
  }

  window.APP_DATA.SUPLEMENTOS = SUPLEMENTOS;
  // Bases externas para produto específico (consulta, não cópia em massa):
  window.APP_DATA.FONTES_SUPLEMENTOS = [
    { nome: "NIH DSLD — rótulos de suplementos (EUA)", url: "https://dsld.od.nih.gov/", uso: "Buscar produto/ingrediente e ler o rótulo; API pública CC0." },
    { nome: "Open Food Facts — produtos embalados", url: "https://world.openfoodfacts.org/", uso: "Código de barras e rótulo, inclusive marcas vendidas no Brasil; colaborativo, conferir." },
    { nome: "USDA FoodData Central — branded foods", url: "https://fdc.nal.usda.gov/", uso: "Composição de produtos americanos por 100 g." },
    { nome: "Anvisa — suplemento autorizado?", url: "https://www.gov.br/anvisa/pt-br/assuntos/alimentos/suplementos-alimentares/como-saber-se-um-suplemento-alimentar-e-autorizado", uso: "Conferir notificação/registro pelo número no rótulo. Regularizado não significa eficaz." },
    { nome: "NIH ODS — fichas de evidência e segurança", url: "https://ods.od.nih.gov/HealthInformation/healthprofessional.aspx", uso: "Efeito, segurança e interações por ingrediente." },
    { nome: "AIS Sports Supplement Framework", url: "https://www.ais.gov.au/nutrition/supplements", uso: "Classificação A/B/C/D por evidência no esporte." }
  ];
})();

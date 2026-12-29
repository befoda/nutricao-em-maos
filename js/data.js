(function () {
  const CATEGORY_DEFAULT_PORTIONS = {
    "Hortifruti": [{ label: "unidade", grams: 120 }, { label: "xícara", grams: 150 }, { label: "colher de sopa", grams: 30 }],
    "Proteínas": [{ label: "porção", grams: 100 }, { label: "unidade", grams: 100 }, { label: "colher de sopa", grams: 25 }],
    "Laticínios": [{ label: "xícara", grams: 200 }, { label: "colher de sopa", grams: 15 }, { label: "fatia", grams: 30 }],
    "Grãos e Massas": [{ label: "xícara", grams: 150 }, { label: "colher de sopa", grams: 25 }, { label: "fatia", grams: 30 }],
    "Temperos": [{ label: "colher de sopa", grams: 15 }, { label: "colher de chá", grams: 5 }],
    "Outros": [{ label: "unidade", grams: 30 }, { label: "colher de sopa", grams: 15 }]
  };

  function food(id, name, category, kcal, p, c, fat, allergens, portions, aliases) {
    return {
      id: id,
      name: name,
      category: category,
      kcal: kcal,
      p: p,
      c: c,
      fat: fat,
      allergens: allergens || [],
      portions: portions || CATEGORY_DEFAULT_PORTIONS[category],
      aliases: aliases || []
    };
  }

  const H = "Hortifruti", P = "Proteínas", L = "Laticínios", G = "Grãos e Massas", T = "Temperos", O = "Outros";
  const u = function (grams, label) { return { label: label || "unidade", grams: grams }; };
  const xs = function (grams) { return { label: "xícara", grams: grams }; };
  const cs = function (grams) { return { label: "colher de sopa", grams: grams }; };
  const cc = function (grams) { return { label: "colher de chá", grams: grams }; };
  const slice = function (grams) { return { label: "fatia", grams: grams }; };

  const FOODS = [
    food("banana", "Banana prata", H, 89, 1.1, 22.8, 0.3, [], [u(90), xs(150)], ["banana", "bananas"]),
    food("maca", "Maçã", H, 52, 0.3, 13.8, 0.2, [], [u(150), xs(150)], ["maçã", "maca", "maçãs"]),
    food("laranja", "Laranja", H, 47, 0.9, 11.8, 0.1, [], [u(180), xs(180)], ["laranja", "laranjas"]),
    food("mamao", "Mamão papaia", H, 39, 0.5, 9.8, 0.1, [], [xs(150), u(300)], ["mamão", "mamao"]),
    food("manga", "Manga", H, 60, 0.8, 15.0, 0.4, [], [u(250), xs(160)], ["manga", "mangas"]),
    food("melancia", "Melancia", H, 30, 0.6, 7.6, 0.2, [], [xs(170), slice(200)], ["melancia"]),
    food("morango", "Morango", H, 32, 0.7, 7.7, 0.3, [], [u(12), xs(150)], ["morango", "morangos"]),
    food("uva", "Uva", H, 69, 0.7, 18.1, 0.2, [], [xs(150), u(5)], ["uva", "uvas"]),
    food("abacaxi", "Abacaxi", H, 50, 0.5, 12.6, 0.1, [], [xs(165), slice(120)], ["abacaxi"]),
    food("limao", "Limão", H, 25, 1.1, 6.9, 0.3, [], [u(60), cc(5)], ["limão", "limao"]),
    food("tomate", "Tomate", H, 18, 0.9, 3.9, 0.2, [], [u(100), xs(150), cs(30)], ["tomate", "tomates"]),
    food("alface", "Alface", H, 15, 1.4, 2.9, 0.2, [], [xs(100), cs(20)], ["alface"]),
    food("rucula", "Rúcula", H, 25, 2.6, 3.7, 0.7, [], [xs(60), cs(15)], ["rúcula", "rucula"]),
    food("espinafre", "Espinafre", H, 23, 2.9, 3.6, 0.4, [], [xs(100), cs(30)], ["espinafre"]),
    food("couve", "Couve", H, 27, 2.6, 4.0, 0.4, [], [xs(80), cs(20)], ["couve"]),
    food("brocolis", "Brócolis", H, 34, 2.8, 6.6, 0.4, [], [xs(130), cs(35)], ["brócolis", "brocolis"]),
    food("cenoura", "Cenoura", H, 41, 0.9, 9.6, 0.2, [], [u(80), xs(130), cs(30)], ["cenoura", "cenouras"]),
    food("beterraba", "Beterraba", H, 43, 1.6, 9.6, 0.2, [], [u(100), xs(150)], ["beterraba"]),
    food("batata_doce", "Batata-doce", H, 86, 1.6, 20.1, 0.1, [], [u(150), xs(150), cs(40)], ["batata-doce", "batata doce", "batata-doce cozida"]),
    food("batata_inglesa", "Batata inglesa", H, 77, 2.0, 17.5, 0.1, [], [u(130), xs(150)], ["batata", "batata inglesa", "batata cozida"]),
    food("mandioca", "Mandioca cozida", H, 125, 1.2, 30.1, 0.2, [], [u(120), cs(40)], ["mandioca", "aipim", "macaxeira"]),
    food("abobrinha", "Abobrinha", H, 17, 1.2, 3.1, 0.2, [], [xs(130), cs(30)], ["abobrinha"]),
    food("berinjela", "Berinjela", H, 25, 1.0, 5.9, 0.2, [], [xs(120), u(200)], ["berinjela"]),
    food("pimentao", "Pimentão", H, 20, 0.9, 4.6, 0.2, [], [u(100), cs(30)], ["pimentão", "pimentao"]),
    food("pepino", "Pepino", H, 15, 0.7, 3.6, 0.1, [], [u(120), xs(150)], ["pepino"]),
    food("cebola", "Cebola", H, 40, 1.1, 9.3, 0.1, [], [u(80), cs(30)], ["cebola"]),
    food("alho", "Alho", H, 149, 6.4, 33.1, 0.5, [], [cc(3), u(3)], ["alho", "dente de alho"]),
    food("abacate", "Abacate", H, 160, 2.0, 8.5, 14.7, [], [xs(150), cs(40)], ["abacate"]),
    food("milho", "Milho verde", H, 112, 3.4, 22.8, 1.5, [], [xs(150), cs(40)], ["milho", "milho verde"]),
    food("vagem", "Vagem", H, 31, 1.8, 7.0, 0.2, [], [xs(130), cs(35)], ["vagem", "vagens"]),
    food("chuchu", "Chuchu", H, 17, 0.8, 3.9, 0.1, [], [u(150), xs(150)], ["chuchu"]),
    food("quiabo", "Quiabo", H, 33, 1.9, 7.5, 0.2, [], [xs(130), u(10)], ["quiabo"]),
    food("repolho", "Repolho", H, 25, 1.3, 5.8, 0.2, [], [xs(120), cs(30)], ["repolho"]),
    food("cogumelo", "Cogumelo", H, 22, 3.1, 3.3, 0.3, [], [xs(100), cs(30)], ["cogumelo", "cogumelos"]),
    food("melao", "Melão", H, 34, 0.8, 8.3, 0.2, [], [xs(160), slice(150)], ["melão", "melao"]),
    food("pera", "Pera", H, 57, 0.4, 15.2, 0.1, [], [u(160)], ["pera"]),
    food("kiwi", "Kiwi", H, 61, 1.1, 14.7, 0.5, [], [u(75)], ["kiwi"]),
    food("caju", "Caju", H, 46, 0.9, 10.4, 0.3, [], [u(100), xs(150)], ["caju"]),
    food("goiaba", "Goiaba", H, 68, 1.3, 15.6, 1.0, [], [u(150), xs(150)], ["goiaba"]),
    food("tangerina", "Tangerina", H, 44, 0.8, 10.6, 0.2, [], [u(100)], ["tangerina", "mexerica"]),
    food("salada_mista", "Salada mista", H, 20, 1.2, 3.6, 0.2, [], [xs(150), cs(40)], ["salada", "salada mista"]),

    food("ovo", "Ovo", P, 143, 12.6, 0.7, 9.5, ["ovo"], [u(50)], ["ovo", "ovos"]),
    food("frango_peito", "Peito de frango grelhado", P, 165, 31.0, 0.0, 3.6, [], [u(120), cs(35)], ["peito de frango", "frango", "frango grelhado"]),
    food("frango_coxa", "Coxa de frango", P, 185, 25.0, 0.0, 9.0, [], [u(120)], ["coxa de frango", "frango"]),
    food("carne_magra", "Carne bovina magra", P, 190, 27.0, 0.0, 8.5, [], [u(120), cs(40)], ["carne", "carne bovina", "bife", "patinho"]),
    food("carne_moida", "Carne moída", P, 215, 25.0, 0.0, 12.0, [], [cs(50), u(100)], ["carne moída", "carne moida"]),
    food("picanha", "Picanha", P, 290, 24.0, 0.0, 21.0, [], [u(120)], ["picanha"]),
    food("porco", "Carne de porco magra", P, 198, 26.0, 0.0, 10.0, [], [u(120)], ["porco", "carne de porco", "lombo"]),
    food("tilapia", "Tilápia grelhada", P, 128, 26.0, 0.0, 2.5, ["peixe"], [u(120), cs(40)], ["tilápia", "tilapia", "peixe"]),
    food("salmao", "Salmão", P, 208, 20.0, 0.0, 13.0, ["peixe"], [u(120)], ["salmão", "salmao"]),
    food("sardinha", "Sardinha", P, 175, 24.0, 0.0, 8.5, ["peixe"], [u(100)], ["sardinha"]),
    food("atum", "Atum em água", P, 116, 25.0, 0.0, 1.0, ["peixe"], [cs(50), u(100)], ["atum", "atum em água"]),
    food("camarao", "Camarão", P, 99, 24.0, 0.2, 0.3, ["frutos do mar"], [u(100), cs(40)], ["camarão", "camarao"]),
    food("tofu", "Tofu", P, 76, 8.0, 1.9, 4.2, ["soja"], [u(100), cs(40)], ["tofu"]),
    food("presunto", "Presunto", P, 165, 19.0, 1.5, 9.0, [], [slice(25)], ["presunto"]),
    food("linguica", "Linguiça", P, 290, 18.0, 1.0, 24.0, [], [u(60)], ["linguiça", "linguica"]),
    food("hamburguer", "Hambúrguer de carne", P, 250, 20.0, 1.0, 18.0, [], [u(90)], ["hambúrguer", "hamburguer"]),

    food("leite_integral", "Leite integral", L, 61, 3.2, 4.8, 3.3, ["leite"], [xs(200), cs(15)], ["leite", "leite integral"]),
    food("leite_desnatado", "Leite desnatado", L, 35, 3.4, 5.0, 0.2, ["leite"], [xs(200), cs(15)], ["leite desnatado", "leite"]),
    food("iogurte_natural", "Iogurte natural", L, 62, 3.5, 4.7, 3.3, ["leite"], [xs(170), u(120)], ["iogurte", "iogurte natural", "coalhada"]),
    food("iogurte_grego", "Iogurte grego", L, 97, 9.0, 4.0, 5.0, ["leite"], [u(120), xs(170)], ["iogurte grego"]),
    food("queijo_minas", "Queijo minas frescal", L, 265, 17.0, 2.0, 21.0, ["leite"], [slice(30), u(50)], ["queijo", "queijo minas", "queijo fresco"]),
    food("mussarela", "Queijo mussarela", L, 280, 20.0, 2.0, 22.0, ["leite"], [slice(30)], ["mussarela", "queijo mussarela", "queijo"]),
    food("parmesao", "Queijo parmesão", L, 392, 35.0, 3.2, 25.0, ["leite"], [cs(15), cc(5)], ["parmesão", "parmesao", "queijo parmesão"]),
    food("requeijao", "Requeijão cremoso", L, 275, 7.0, 4.0, 26.0, ["leite"], [cs(20)], ["requeijão", "requeijao"]),
    food("manteiga", "Manteiga", L, 717, 0.6, 0.1, 81.0, ["leite"], [cs(15), cc(5)], ["manteiga"]),
    food("creme_de_leite", "Creme de leite", L, 193, 2.1, 2.8, 19.0, ["leite"], [cs(15), u(200)], ["creme de leite"]),
    food("ricota", "Ricota", L, 174, 16.0, 2.5, 11.0, ["leite"], [cs(30), slice(30)], ["ricota"]),
    food("leite_condensado", "Leite condensado", L, 320, 7.5, 54.0, 8.5, ["leite"], [cs(20)], ["leite condensado"]),

    food("arroz_cozido", "Arroz cozido", G, 128, 2.5, 28.0, 0.2, [], [cs(25), xs(150)], ["arroz", "arroz cozido", "arroz branco"]),
    food("arroz_integral", "Arroz integral cozido", G, 123, 2.7, 25.6, 1.0, [], [cs(25), xs(150)], ["arroz integral", "arroz integral cozido"]),
    food("feijao_carioca", "Feijão carioca cozido", G, 76, 4.8, 13.6, 0.5, [], [cs(30), xs(180)], ["feijão", "feijao", "feijão carioca"]),
    food("feijao_preto", "Feijão preto cozido", G, 77, 4.5, 13.7, 0.5, [], [cs(30), xs(180)], ["feijão preto", "feijao preto"]),
    food("lentilha", "Lentilha cozida", G, 116, 9.0, 20.0, 0.4, [], [cs(30), xs(180)], ["lentilha"]),
    food("grao_de_bico", "Grão-de-bico cozido", G, 164, 8.9, 27.4, 2.6, [], [cs(30), xs(160)], ["grão-de-bico", "grao de bico"]),
    food("macarrao", "Macarrão cozido", G, 131, 4.5, 25.0, 1.1, ["glúten"], [xs(150), cs(35)], ["macarrão", "macarrao", "massa", "espaguete"]),
    food("macarrao_integral", "Macarrão integral cozido", G, 124, 5.3, 24.0, 0.8, ["glúten"], [xs(150), cs(35)], ["macarrão integral"]),
    food("pao_integral", "Pão integral", G, 247, 8.5, 43.0, 3.5, ["glúten"], [slice(30), u(50)], ["pão integral", "pao integral"]),
    food("pao_frances", "Pão francês", G, 298, 8.5, 57.0, 2.5, ["glúten"], [u(50), slice(30)], ["pão francês", "pao frances", "pão", "pao"]),
    food("pita", "Pão pita integral", G, 250, 9.0, 47.0, 2.5, ["glúten"], [u(60)], ["pita", "pão pita"]),
    food("aveia", "Aveia em flocos", G, 389, 13.5, 66.0, 7.0, [], [cs(30), xs(90)], ["aveia", "aveia em flocos"]),
    food("granola", "Granola", G, 470, 10.0, 62.0, 20.0, ["glúten", "castanhas"], [cs(30), xs(100)], ["granola"]),
    food("farinha_trigo", "Farinha de trigo", G, 364, 10.3, 76.0, 1.0, ["glúten"], [cs(30), xs(120)], ["farinha de trigo", "farinha"]),
    food("farinha_rosca", "Farinha de rosca", G, 370, 11.0, 73.0, 2.0, ["glúten"], [cs(25)], ["farinha de rosca"]),
    food("tapioca", "Tapioca (goma)", G, 357, 0.1, 88.0, 0.0, [], [cs(30), u(40)], ["tapioca", "goma de tapioca"]),
    food("cuscuz", "Cuscuz de milho", G, 120, 3.0, 25.0, 0.6, [], [u(100), cs(40)], ["cuscuz"]),
    food("polenta", "Polenta cozida", G, 95, 2.3, 20.0, 0.3, [], [cs(40), xs(180)], ["polenta"]),
    food("quinoa", "Quinoa cozida", G, 120, 4.4, 21.3, 1.9, [], [cs(30), xs(160)], ["quinoa"]),

    food("azeite", "Azeite de oliva", T, 884, 0.0, 0.0, 100.0, [], [cs(15), cc(5)], ["azeite", "azeite de oliva", "óleo"]),
    food("oleo_soja", "Óleo de soja", T, 884, 0.0, 0.0, 100.0, ["soja"], [cs(15), cc(5)], ["óleo", "oleo", "óleo de soja"]),
    food("sal", "Sal de cozinha", T, 0, 0.0, 0.0, 0.0, [], [cc(5)], ["sal"]),
    food("acucar", "Açúcar refinado", T, 387, 0.0, 100.0, 0.0, [], [cs(12), cc(4)], ["açúcar", "acucar"]),
    food("mel", "Mel", T, 304, 0.3, 82.0, 0.0, [], [cs(20), cc(7)], ["mel"]),
    food("molho_soja", "Molho de soja", T, 53, 8.0, 4.9, 0.6, ["soja", "glúten"], [cs(15), cc(5)], ["molho de soja", "shoyu"]),
    food("vinagre", "Vinagre", T, 21, 0.0, 0.04, 0.0, [], [cs(15)], ["vinagre"]),
    food("oregano", "Orégano", T, 265, 9.0, 63.0, 4.3, [], [cc(2)], ["orégano", "oregano"]),
    food("pimenta", "Pimenta-do-reino", T, 251, 10.4, 64.0, 3.3, [], [cc(2)], ["pimenta", "pimenta-do-reino"]),
    food("curry", "Curry em pó", T, 325, 14.0, 56.0, 5.0, [], [cc(3)], ["curry"]),
    food("paprika", "Páprica", T, 282, 12.0, 54.0, 4.0, [], [cc(3)], ["páprica", "paprika"]),

    food("amendoim", "Amendoim", O, 567, 25.8, 16.1, 49.2, ["amendoim"], [cs(15), u(2)], ["amendoim"]),
    food("castanha_para", "Castanha-do-pará", O, 659, 14.0, 11.0, 67.0, ["castanhas"], [u(5), cs(15)], ["castanha-do-pará", "castanha do para", "castanha"]),
    food("amendoa", "Amêndoa", O, 579, 21.0, 21.0, 50.0, ["castanhas"], [u(5), cs(15)], ["amêndoa", "amendoa", "amêndoas"]),
    food("nozes", "Nozes", O, 654, 15.0, 14.0, 65.0, ["castanhas"], [u(5), cs(15)], ["nozes", "noz"]),
    food("cafe", "Café coado", O, 2, 0.1, 0.0, 0.0, [], [xs(150), u(50)], ["café", "cafe"]),
    food("chocolate_amargo", "Chocolate amargo 70%", O, 598, 8.0, 45.0, 42.0, ["leite"], [u(10), slice(20)], ["chocolate", "chocolate amargo"]),
    food("suco_laranja", "Suco de laranja", O, 45, 0.7, 10.4, 0.2, [], [xs(200)], ["suco de laranja", "suco"]),
    food("agua_coco", "Água de coco", O, 19, 0.7, 3.7, 0.2, [], [xs(200), u(330)], ["água de coco", "agua de coco"]),
    food("barra_cereal", "Barra de cereal", O, 390, 7.0, 65.0, 11.0, ["glúten", "castanhas"], [u(25)], ["barra de cereal"]),
    food("biscoito_integral", "Biscoito integral", O, 430, 8.0, 68.0, 14.0, ["glúten"], [u(10)], ["biscoito", "biscoito integral"]),
    food("pasta_amendoim", "Pasta de amendoim", O, 588, 25.0, 20.0, 50.0, ["amendoim"], [cs(16)], ["pasta de amendoim"]),
    food("whey", "Whey protein", O, 380, 80.0, 8.0, 4.0, ["leite"], [cs(30), u(30)], ["whey", "whey protein", "suplemento"])
  ];

  const ALLERGEN_LABELS = {
    "leite": "Leite",
    "ovo": "Ovo",
    "glúten": "Glúten",
    "amendoim": "Amendoim",
    "castanhas": "Castanhas",
    "soja": "Soja",
    "peixe": "Peixe",
    "frutos do mar": "Frutos do mar"
  };

  const MEAL_NAMES = ["Café da manhã", "Lanche da manhã", "Almoço", "Lanche da tarde", "Jantar", "Ceia"];
  const SHOPPING_CATEGORIES = ["Hortifruti", "Proteínas", "Laticínios", "Grãos e Massas", "Temperos", "Outros"];

  function dateOffset(days) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return isoDate(d);
  }

  function isoDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function uid(prefix) {
    return (prefix || "id") + "_" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function sampleState() {
    const p1 = uid("pac"), p2 = uid("pac"), p3 = uid("pac"), p4 = uid("pac");
    const today = dateOffset(0);

    const patients = [
      {
        id: p1, name: "Clara Mendes", age: 28, sex: "Feminino", height: 165, weight: 62.4,
        goal: "Emagrecimento saudável", allergies: ["leite"], intolerances: ["lactose"],
        restrictions: "Evita frituras e refrigerantes", preferences: "Gosta de frutas, saladas e café",
        observations: "Prefere almoços práticos para levar ao trabalho.",
        phone: "(71) 99999-0101", email: "clara.mendes@exemplo.invalid", cpf: "123.456.789-01",
        hideWeight: false, target: { kcal: 1600, p: 95, c: 180, f: 50 }
      },
      {
        id: p2, name: "Rafael Souza", age: 35, sex: "Masculino", height: 178, weight: 84.0,
        goal: "Ganho de massa muscular", allergies: [], intolerances: [],
        restrictions: "Nenhuma", preferences: "Prefere refeições volumosas e práticas",
        observations: "Treina musculação 5x por semana.",
        phone: "(71) 99999-0202", email: "rafael.souza@exemplo.invalid", cpf: "123.456.789-02",
        hideWeight: false, target: { kcal: 2800, p: 180, c: 340, f: 80 }
      },
      {
        id: p3, name: "Bia Nogueira", age: 42, sex: "Feminino", height: 160, weight: 70.2,
        goal: "Controle glicêmico", allergies: ["amendoim", "castanhas"], intolerances: [],
        restrictions: "Sem doces açucarados", preferences: "Gosta de comida caseira",
        observations: "Acompanhamento mensal com exames de glicemia.",
        phone: "(71) 99999-0303", email: "bia.nogueira@exemplo.invalid", cpf: "123.456.789-03",
        hideWeight: false, target: { kcal: 1750, p: 90, c: 190, f: 60 }
      },
      {
        id: p4, name: "Lucas Ferreira", age: 24, sex: "Masculino", height: 172, weight: 68.5,
        goal: "Reeducação alimentar", allergies: ["ovo", "frutos do mar"], intolerances: [],
        restrictions: "Não consome peixes com casca", preferences: "Gosta de pão integral e frutas",
        observations: "Começa agora o acompanhamento nutricional.",
        phone: "(71) 99999-0404", email: "lucas.ferreira@exemplo.invalid", cpf: "123.456.789-04",
        hideWeight: false, target: { kcal: 2200, p: 120, c: 270, f: 65 }
      }
    ];

    const appointments = [
      { id: uid("con"), patientId: p1, date: today, time: "09:00", type: "primeira", status: "confirmada" },
      { id: uid("con"), patientId: p2, date: today, time: "11:30", type: "retorno", status: "aguardando" },
      { id: uid("con"), patientId: p3, date: today, time: "15:00", type: "online", status: "confirmada" },
      { id: uid("con"), patientId: p4, date: dateOffset(2), time: "10:00", type: "primeira", status: "confirmada" },
      { id: uid("con"), patientId: p1, date: dateOffset(5), time: "14:00", type: "retorno", status: "aguardando" },
      { id: uid("con"), patientId: p2, date: dateOffset(7), time: "08:30", type: "retorno", status: "confirmada" },
      { id: uid("con"), patientId: p4, date: dateOffset(-4), time: "16:00", type: "retorno", status: "aguardando" }
    ];

    function meal(name, items) {
      return { id: uid("ref"), name: name, items: items };
    }
    function item(foodId, grams, flagged) {
      return { id: uid("ali"), foodId: foodId, grams: grams, flagged: !!flagged };
    }

    const plans = [
      {
        id: uid("pla"), patientId: p1, name: "Plano de emagrecimento — Fase 1",
        target: { kcal: 1600, p: 95, c: 180, f: 50 },
        meals: [
          meal("Café da manhã", [item("cafe", 150), item("leite_integral", 100, true), item("pao_integral", 60), item("ovo", 100), item("banana", 90)]),
          meal("Lanche da manhã", [item("maca", 150), item("iogurte_natural", 120, true)]),
          meal("Almoço", [item("arroz_integral", 120), item("feijao_carioca", 120), item("frango_peito", 130), item("salada_mista", 150), item("azeite", 10)]),
          meal("Lanche da tarde", [item("batata_doce", 130), item("castanha_para", 10)]),
          meal("Jantar", [item("tilapia", 130), item("brocolis", 120), item("arroz_integral", 80), item("azeite", 8)])
        ]
      },
      {
        id: uid("pla"), patientId: p2, name: "Plano de ganho de massa",
        target: { kcal: 2800, p: 180, c: 340, f: 80 },
        meals: [
          meal("Café da manhã", [item("aveia", 80), item("leite_integral", 250), item("banana", 180), item("ovo", 150), item("pasta_amendoim", 30)]),
          meal("Almoço", [item("arroz_cozido", 250), item("feijao_carioca", 180), item("carne_magra", 180), item("azeite", 15)]),
          meal("Lanche da tarde", [item("pao_integral", 90), item("frango_peito", 120), item("iogurte_grego", 170)]),
          meal("Jantar", [item("macarrao", 220), item("carne_moida", 150), item("tomate", 100), item("parmesao", 15)]),
          meal("Ceia", [item("whey", 30), item("castanha_para", 20)])
        ]
      }
    ];

    const notes = [
      {
        id: uid("not"), patientId: p1, date: today,
        text: "Primeira consulta. Paciente: Clara Mendes. Contato: (71) 99999-0101, clara.mendes@exemplo.invalid, CPF 123.456.789-01. Relata alergia a leite desde a infância e intolerância à lactose. Objetivo: perder peso de forma sustentável sem passar fome. Orientada a ler rótulos e evitar queijos e leite integral."
      },
      {
        id: uid("not"), patientId: p2, date: dateOffset(-3),
        text: "Retorno: boa adesão ao plano. Aumentou o consumo de proteínas e relatou melhora no rendimento do treino. Ajustar carboidratos no pré-treino."
      },
      {
        id: uid("not"), patientId: p3, date: dateOffset(-6),
        text: "Avaliação inicial para controle glicêmico. Evitar amendoim e castanhas por alergia. Fracionar refeições em 5 momentos ao dia."
      }
    ];

    const evolutions = [
      { id: uid("evo"), patientId: p1, date: dateOffset(-120), weight: 66.8, waist: 82, leanMass: 43.2, bodyFat: 35.3 },
      { id: uid("evo"), patientId: p1, date: dateOffset(-90), weight: 65.7, waist: 80, leanMass: 43.6, bodyFat: 33.6 },
      { id: uid("evo"), patientId: p1, date: dateOffset(-60), weight: 64.5, waist: 78, leanMass: 44.0, bodyFat: 31.8 },
      { id: uid("evo"), patientId: p1, date: dateOffset(-30), weight: 63.4, waist: 76.5, leanMass: 44.3, bodyFat: 30.1 },
      { id: uid("evo"), patientId: p1, date: dateOffset(-3), weight: 62.4, waist: 75, leanMass: 44.6, bodyFat: 28.5 },
      { id: uid("evo"), patientId: p2, date: dateOffset(-75), weight: 81.0, waist: 88, leanMass: 60.5, bodyFat: 25.3 },
      { id: uid("evo"), patientId: p2, date: dateOffset(-35), weight: 82.8, waist: 86, leanMass: 62.0, bodyFat: 25.1 },
      { id: uid("evo"), patientId: p2, date: dateOffset(-2), weight: 84.0, waist: 85, leanMass: 63.4, bodyFat: 24.5 },
      { id: uid("evo"), patientId: p3, date: dateOffset(-60), weight: 72.1, waist: 92, leanMass: 42.0, bodyFat: 41.7 },
      { id: uid("evo"), patientId: p3, date: dateOffset(-5), weight: 70.2, waist: 89, leanMass: 42.8, bodyFat: 39.0 }
    ];

    const packages = [
      { id: uid("pac"), patientId: p1, name: "Pacote 10 consultas", total: 10, used: 3, expiresAt: dateOffset(10) },
      { id: uid("pac"), patientId: p2, name: "Pacote 12 consultas", total: 12, used: 4, expiresAt: dateOffset(60) },
      { id: uid("pac"), patientId: p3, name: "Pacote 5 consultas", total: 5, used: 5, expiresAt: dateOffset(30) }
    ];

    const payments = [
      { id: uid("pag"), patientId: p1, description: "Consulta de acompanhamento", amount: 180, dueDate: dateOffset(3), paid: false },
      { id: uid("pag"), patientId: p2, description: "Pacote 12 consultas (1ª parcela)", amount: 240, dueDate: dateOffset(-5), paid: true, paidAt: dateOffset(-5) },
      { id: uid("pag"), patientId: p3, description: "Retorno", amount: 150, dueDate: dateOffset(-1), paid: false },
      { id: uid("pag"), patientId: p4, description: "Primeira consulta", amount: 180, dueDate: dateOffset(-2), paid: true, paidAt: dateOffset(-2) }
    ];

    return {
      version: 1,
      _seed: true,
      config: {},
      customFoods: [],
      recipes: [],
      workouts: [],
      patients: patients,
      appointments: appointments,
      plans: plans,
      notes: notes,
      evolutions: evolutions,
      packages: packages,
      payments: payments,
      shoppingChecked: {}
    };
  }

  window.APP_DATA = {
    FOODS: FOODS,
    ALLERGEN_LABELS: ALLERGEN_LABELS,
    MEAL_NAMES: MEAL_NAMES,
    SHOPPING_CATEGORIES: SHOPPING_CATEGORIES,
    sampleState: sampleState,
    uid: uid,
    isoDate: isoDate
  };
})();

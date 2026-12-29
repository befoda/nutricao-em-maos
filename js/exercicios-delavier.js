(function () {
  const EXERCICIOS_DELAVIER = [
    // ---------------- PEITORAL ----------------
    { id: "del_peito_01", grupo: "Peitoral", name: "Desenvolvimento deitado (supino) com barra", musculos: "Peitoral maior, tríceps, deltóide anterior", equipamento: "Barra e banco", series: 4, reps: "8-12", descanso: "90s", notes: "Movimento básico para peitoral." },
    { id: "del_peito_02", grupo: "Peitoral", name: "Desenvolvimento inclinado com halteres", musculos: "Peitoral maior (porção clavicular), tríceps", equipamento: "Halteres e banco inclinado", series: 3, reps: "10-12", descanso: "60-90s", notes: "Ênfase na porção superior do peitoral." },
    { id: "del_peito_03", grupo: "Peitoral", name: "Desenvolvimento declinado com halteres", musculos: "Peitoral maior (porção esternocostal)", equipamento: "Halteres e banco declinado", series: 3, reps: "10-12", descanso: "60-90s", notes: "Ênfase na porção inferior do peitoral." },
    { id: "del_peito_04", grupo: "Peitoral", name: "Desenvolvimento deitado com halteres", musculos: "Peitoral maior, deltóide anterior, tríceps", equipamento: "Halteres e banco", series: 3, reps: "10-12", descanso: "60s", notes: "Amplitude maior que com barra." },
    { id: "del_peito_05", grupo: "Peitoral", name: "Puxada na barra em T", musculos: "Peitoral maior, latíssimo do dorso, deltóide posterior", equipamento: "Barra em T", series: 3, reps: "10-12", descanso: "60s", notes: "Puxada horizontal para peitoral e dorso." },
    { id: "del_peito_06", grupo: "Peitoral", name: "Crucifixo com halteres deitado", musculos: "Peitoral maior", equipamento: "Halteres e banco", series: 3, reps: "12-15", descanso: "45-60s", notes: "Abra os braços lentamente, sem descer demais." },

    // ---------------- COSTAS / DORSO ----------------
    { id: "del_dorso_01", grupo: "Costas", name: "Puxada vertical com barra, mãos separadas", musculos: "Latíssimo do dorso, redondo maior, bíceps", equipamento: "Polia alta", series: 4, reps: "10-12", descanso: "60s", notes: "Pegada mais larga que os ombros." },
    { id: "del_dorso_02", grupo: "Costas", name: "Puxada vertical com barra, mãos próximas", musculos: "Latíssimo do dorso, bíceps, braquial", equipamento: "Polia alta", series: 3, reps: "10-12", descanso: "60s", notes: "Ênfase na porção inferior do latíssimo." },
    { id: "del_dorso_03", grupo: "Costas", name: "Puxada horizontal com barra", musculos: "Latíssimo do dorso, romboides, trapézio médio", equipamento: "Polia baixa ou aparelho", series: 3, reps: "10-12", descanso: "60-90s", notes: "Traga as omoplatas juntas." },
    { id: "del_dorso_04", grupo: "Costas", name: "Puxada horizontal com um haltere", musculos: "Latíssimo do dorso, romboides, trapézio", equipamento: "Halter e banco", series: 3, reps: "10-12", descanso: "60s", notes: "Um braço de cada vez, apoio no banco." },
    { id: "del_dorso_05", grupo: "Costas", name: "Levantamento terra, membros inferiores estendidos", musculos: "Eretores da espinha, glúteos, isquiotibiais, trapézio", equipamento: "Barra", series: 3, reps: "5-8", descanso: "120-180s", notes: "Coluna neutra, técnica prima." },
    { id: "del_dorso_06", grupo: "Costas", name: "Levantamento terra, estilo sumô", musculos: "Eretores da espinha, glúteos, adutores, trapézio", equipamento: "Barra", series: 3, reps: "5-8", descanso: "120-180s", notes: "Pegada larga, pés para fora." },
    { id: "del_dorso_07", grupo: "Costas", name: "Pullover com polia alta (membros estendidos)", musculos: "Latíssimo do dorso, peitoral maior, tríceps (cabeça longa)", equipamento: "Polia alta", series: 3, reps: "12-15", descanso: "60s", notes: "Braços estendidos, puxe sobre o peito." },

    // ---------------- OMBROS ----------------
    { id: "del_ombro_01", grupo: "Ombros", name: "Desenvolvimento atrás da nuca com barra", musculos: "Deltóide (partes acromial e espinal), trapézio, tríceps", equipamento: "Barra e banco", series: 4, reps: "8-12", descanso: "90s", notes: "Evite se houver dor no ombro (síndrome do impacto)." },
    { id: "del_ombro_02", grupo: "Ombros", name: "Desenvolvimento pela frente com barra", musculos: "Deltóide (partes clavicular e acromial), peitoral maior, tríceps", equipamento: "Barra e banco", series: 4, reps: "8-12", descanso: "90s", notes: "Prefira esta versão para ombros mais seguros." },
    { id: "del_ombro_03", grupo: "Ombros", name: "Desenvolvimento deitado com halteres", musculos: "Deltóide (parte clavicular), peitoral maior", equipamento: "Halteres e banco", series: 3, reps: "10-12", descanso: "60s", notes: "Cotovelos ao longo do corpo, ombro protegido." },
    { id: "del_ombro_04", grupo: "Ombros", name: "Elevação lateral dos membros superiores com halteres", musculos: "Deltóide lateral", equipamento: "Halteres", series: 3, reps: "12-15", descanso: "45s", notes: "Não balance o corpo." },
    { id: "del_ombro_05", grupo: "Ombros", name: "Elevação lateral, tronco inclinado para a frente", musculos: "Deltóide posterior, redondo menor, infra-espinal", equipamento: "Halteres", series: 3, reps: "12-15", descanso: "45s", notes: "Tronco quase horizontal, coluna neutra." },
    { id: "del_ombro_06", grupo: "Ombros", name: "Elevação alternada frontal com um haltere", musculos: "Deltóide anterior, peitoral maior (parte clavicular)", equipamento: "Halter", series: 3, reps: "12-15", descanso: "45s", notes: "Leve o haltere à frente, até a altura dos ombros." },
    { id: "del_ombro_07", grupo: "Ombros", name: "Elevação lateral deitado de lado", musculos: "Deltóide lateral", equipamento: "Halter e banco", series: 3, reps: "12-15", descanso: "45s", notes: "Deitado de lado, braço superior trava o movimento." },
    { id: "del_ombro_08", grupo: "Ombros", name: "Elevação lateral alternada com polia baixa", musculos: "Deltóide lateral", equipamento: "Polia baixa", series: 3, reps: "12-15", descanso: "45s", notes: "Tensão constante ao longo do movimento." },
    { id: "del_ombro_09", grupo: "Ombros", name: "Elevação frontal alternada com polia baixa", musculos: "Deltóide anterior", equipamento: "Polia baixa", series: 3, reps: "12-15", descanso: "45s", notes: "Puxe a alça na frente do corpo." },
    { id: "del_ombro_10", grupo: "Ombros", name: "Posterior dos ombros com polias lado a lado", musculos: "Deltóide posterior, trapézio, redondo menor", equipamento: "Duas polias baixas", series: 3, reps: "12-15", descanso: "45s", notes: "Braços cruzados na frente, abra para trás." },
    { id: "del_ombro_11", grupo: "Ombros", name: "Posterior dos ombros com aparelho específico", musculos: "Deltóide posterior, trapézio", equipamento: "Aparelho posterior dos ombros", series: 3, reps: "12-15", descanso: "45s", notes: "Isolamento do deltóide posterior." },
    { id: "del_ombro_12", grupo: "Ombros", name: "Elevação dos ombros com multiexercitador", musculos: "Trapézio superior, elevador da escápula", equipamento: "Multiexercitador", series: 3, reps: "12-15", descanso: "60s", notes: "Encostamento de ombros (shrug)." },

    // ---------------- BÍCEPS ----------------
    { id: "del_biceps_01", grupo: "Bíceps", name: "Flexão alternada dos antebraços com rotação do punho", musculos: "Braquiorradial, braquial, bíceps braquial", equipamento: "Halteres", series: 3, reps: "10-12", descanso: "60s", notes: "Gire o punho (supinação) ao final da flexão." },
    { id: "del_biceps_02", grupo: "Bíceps", name: "Flexão alternada, cotovelo apoiado sobre a coxa", musculos: "Bíceps braquial, braquial", equipamento: "Halter", series: 3, reps: "10-12", descanso: "60s", notes: "Rosca concentrada. Isola o bíceps." },
    { id: "del_biceps_03", grupo: "Bíceps", name: "Flexão com halteres em pegada de martelo", musculos: "Braquiorradial, bíceps braquial, braquial", equipamento: "Halteres", series: 3, reps: "10-12", descanso: "60s", notes: "Punhos neutros durante todo o movimento." },
    { id: "del_biceps_04", grupo: "Bíceps", name: "Flexão alternada dos antebraços com polia alta", musculos: "Bíceps braquial", equipamento: "Polia alta", series: 3, reps: "10-12", descanso: "60s", notes: "Puxe a alça em supinação." },
    { id: "del_biceps_05", grupo: "Bíceps", name: "Bíceps, braços em cruz, com polia alta", musculos: "Bíceps braquial (cabeça curta), braquial", equipamento: "Duas polias altas", series: 3, reps: "12-15", descanso: "45s", notes: "Braços abertos, puxe as alças em direção à cabeça." },
    { id: "del_biceps_06", grupo: "Bíceps", name: "Flexão dos antebraços com barra, mãos em supinação", musculos: "Bíceps braquial, braquial, braquiorradial", equipamento: "Barra", series: 3, reps: "10-12", descanso: "60s", notes: "Rosca direta. Mantenha o tronco ereto." },
    { id: "del_biceps_07", grupo: "Bíceps", name: "Bíceps com aparelho Larry Scott", musculos: "Bíceps braquial, braquial", equipamento: "Banco Scott e barra", series: 3, reps: "10-12", descanso: "60s", notes: "Rosca Scott. Apoie os cotovelos na inclinação." },
    { id: "del_biceps_08", grupo: "Bíceps", name: "Flexão dos antebraços com barra no banco Larry Scott", musculos: "Bíceps braquial, braquial", equipamento: "Banco Scott e barra", series: 3, reps: "10-12", descanso: "60s", notes: "Variação da rosca Scott com apoio no banco." },
    { id: "del_biceps_09", grupo: "Bíceps", name: "Flexão dos antebraços com barra, mãos em pronação", musculos: "Braquiorradial, braquial, bíceps (menos intenso)", equipamento: "Barra", series: 3, reps: "10-12", descanso: "60s", notes: "Punhos em pronação (palmas para baixo)." },

    // ---------------- TRÍCEPS ----------------
    { id: "del_triceps_01", grupo: "Tríceps", name: "Tríceps com polia alta, mãos em pronação", musculos: "Tríceps braquial", equipamento: "Polia alta", series: 3, reps: "10-12", descanso: "60s", notes: "Mantenha cotovelos colados ao corpo." },
    { id: "del_triceps_02", grupo: "Tríceps", name: "Tríceps com polia alta, mãos em supinação", musculos: "Tríceps braquial (cabeça medial)", equipamento: "Polia alta", series: 3, reps: "12-15", descanso: "45s", notes: "Pegada em supinação, peso leve." },
    { id: "del_triceps_03", grupo: "Tríceps", name: "Extensão alternada dos antebraços com polia alta, mãos em supinação", musculos: "Tríceps braquial (cabeça curta)", equipamento: "Polia alta", series: 3, reps: "12-15", descanso: "45s", notes: "Um braço de cada vez." },
    { id: "del_triceps_04", grupo: "Tríceps", name: "Extensão dos antebraços com barra, deitado sobre um banco", musculos: "Tríceps braquial", equipamento: "Barra EZ e banco", series: 3, reps: "10-12", descanso: "60-90s", notes: "Tríceps testa. Desça a barra até a testa." },
    { id: "del_triceps_05", grupo: "Tríceps", name: "Extensão dos antebraços, deitado com halteres", musculos: "Tríceps braquial (todas as cabeças)", equipamento: "Halteres e banco", series: 3, reps: "10-12", descanso: "60-90s", notes: "Trabalho uniforme das três cabeças." },
    { id: "del_triceps_06", grupo: "Tríceps", name: "Extensão vertical alternada dos membros superiores com halteres", musculos: "Tríceps braquial (cabeça longa)", equipamento: "Halter", series: 3, reps: "10-12", descanso: "60s", notes: "Braço vertical, leve o haltere atrás da nuca." },
    { id: "del_triceps_07", grupo: "Tríceps", name: "Extensão dos antebraços, sentado, com haltere pelas duas mãos", musculos: "Tríceps braquial (cabeça longa)", equipamento: "Halter", series: 3, reps: "10-12", descanso: "60s", notes: "Tríceps francês sentado." },
    { id: "del_triceps_08", grupo: "Tríceps", name: "Extensão dos antebraços, sentado com barra", musculos: "Tríceps braquial", equipamento: "Barra e banco", series: 3, reps: "10-12", descanso: "60s", notes: "Leve a barra atrás da nuca." },
    { id: "del_triceps_09", grupo: "Tríceps", name: "Extensão alternada dos antebraços com um haltere, tronco inclinado para a frente", musculos: "Tríceps braquial", equipamento: "Halter", series: 3, reps: "10-12", descanso: "60s", notes: "Coice de tríceps. Tronco inclinado, coluna neutra." },
    { id: "del_triceps_10", grupo: "Tríceps", name: "Extensão dos antebraços entre dois bancos", musculos: "Tríceps braquial, peitoral maior, deltóide anterior", equipamento: "Dois bancos", series: 3, reps: "até falha", descanso: "60s", notes: "Mergulho entre bancos. Pode adicionar carga nas coxas." },

    // ---------------- PERNAS ----------------
    { id: "del_pernas_01", grupo: "Pernas", name: "Agachamento com a barra na frente", musculos: "Quadríceps, glúteos, isquiotibiais, core", equipamento: "Barra", series: 4, reps: "8-10", descanso: "90-120s", notes: "Agachamento frontal (barra sobre ombros/peito)." },
    { id: "del_pernas_02", grupo: "Pernas", name: "Agachamento com os membros inferiores afastados", musculos: "Quadríceps, glúteos, adutores", equipamento: "Barra", series: 4, reps: "8-10", descanso: "90-120s", notes: "Pé mais largo que os ombros." },
    { id: "del_pernas_03", grupo: "Pernas", name: "Agachamento (O agachamento)", musculos: "Quadríceps, glúteos, isquiotibiais", equipamento: "Barra", series: 4, reps: "8-10", descanso: "90-120s", notes: "Agachamento clássico com barra nas costas." },
    { id: "del_pernas_04", grupo: "Pernas", name: "Prensa com as coxas inclinadas", musculos: "Quadríceps, glúteos", equipamento: "Máquina prensa", series: 3, reps: "10-12", descanso: "60-90s", notes: "Pés na plataforma, empurre." },
    { id: "del_pernas_05", grupo: "Pernas", name: "Prensa inclinada ou hack squat", musculos: "Quadríceps, glúteos", equipamento: "Máquina hack squat", series: 3, reps: "10-12", descanso: "60-90s", notes: "Costas apoiadas na almofada." },
    { id: "del_pernas_06", grupo: "Pernas", name: "Flexão dos joelhos, deitado com aparelho específico (leg curl)", musculos: "Isquiotibiais", equipamento: "Máquina leg curl deitado", series: 3, reps: "10-12", descanso: "60s", notes: "Flexione os joelhos levando os calcanhares aos glúteos." },
    { id: "del_pernas_07", grupo: "Pernas", name: "Flexão dos joelhos, em pé, alternado, com aparelho específico", musculos: "Isquiotibiais", equipamento: "Máquina leg curl em pé", series: 3, reps: "10-12 cada perna", descanso: "60s", notes: "Uma perna de cada vez." },
    { id: "del_pernas_08", grupo: "Pernas", name: "Flexão dos joelhos, sentado, com aparelho específico", musculos: "Isquiotibiais", equipamento: "Máquina leg curl sentado", series: 3, reps: "10-12", descanso: "60s", notes: "Encosto das costas, flexione os joelhos." },
    { id: "del_pernas_09", grupo: "Pernas", name: "Extensão do quadril com polia baixa", musculos: "Glúteos, isquiotibiais", equipamento: "Polia baixa", series: 3, reps: "12-15", descanso: "45s", notes: "Puxe a alça para trás com a perna estendida." },
    { id: "del_pernas_10", grupo: "Pernas", name: "Extensão do quadril no solo", musculos: "Glúteos, isquiotibiais", equipamento: "Peso corporal", series: 3, reps: "15-20", descanso: "45s", notes: "Quatro apoios, leve a perna para trás." },
    { id: "del_pernas_11", grupo: "Pernas", name: "Extensão do quadril com aparelho específico", musculos: "Glúteos", equipamento: "Máquina extensão do quadril", series: 3, reps: "12-15", descanso: "60s", notes: "Isolamento dos glúteos." },

    // ---------------- PANTURRILHA ----------------
    { id: "del_pant_01", grupo: "Panturrilha", name: "Flexão plantar, sentado no aparelho específico", musculos: "Sóleo", equipamento: "Máquina panturrilha sentado", series: 4, reps: "12-15", descanso: "45s", notes: "Foco no sóleo (joelhos flexionados)." },
    { id: "del_pant_02", grupo: "Panturrilha", name: "Flexão plantar com aparelho específico", musculos: "Gastrocnêmio, sóleo", equipamento: "Máquina panturrilha em pé", series: 4, reps: "12-15", descanso: "45s", notes: "Peso sobre os ombros, suba na ponta dos pés." },
    { id: "del_pant_03", grupo: "Panturrilha", name: "Flexão plantar de um pé com haltere", musculos: "Gastrocnêmio, sóleo", equipamento: "Halter", series: 3, reps: "12-15 cada pé", descanso: "45s", notes: "Um pé de cada vez, equilíbrio." },
    { id: "del_pant_04", grupo: "Panturrilha", name: "Flexão plantar com peso sobre a pelve (donkey calf raise)", musculos: "Gastrocnêmio, sóleo", equipamento: "Banco e parceiro/peso", series: 3, reps: "12-15", descanso: "60s", notes: "Tronco apoiado no banco, peso sobre a pelve." },
    { id: "del_pant_05", grupo: "Panturrilha", name: "Sóleos com a barra", musculos: "Sóleo", equipamento: "Barra e banco", series: 3, reps: "15-20", descanso: "45s", notes: "Joelhos flexionados sobre o banco." },

    // ---------------- GLÚTEOS ----------------
    { id: "del_gluteo_01", grupo: "Glúteos", name: "Abdução do quadril, em pé, com polia baixa", musculos: "Glúteo médio, glúteo mínimo, tensor da fáscia lata", equipamento: "Polia baixa", series: 3, reps: "12-15 cada perna", descanso: "45s", notes: "Leve a perna para o lado." },
    { id: "del_gluteo_02", grupo: "Glúteos", name: "Abdução do quadril no solo", musculos: "Glúteo médio, glúteo mínimo", equipamento: "Peso corporal", series: 3, reps: "15-20 cada perna", descanso: "45s", notes: "Deitado de lado, eleve a perna superior." },
    { id: "del_gluteo_03", grupo: "Glúteos", name: "Abdutores, sentado, com aparelho específico", musculos: "Glúteo médio, glúteo mínimo, tensor da fáscia lata", equipamento: "Máquina abdutor", series: 3, reps: "12-15", descanso: "45s", notes: "Abra os joelhos contra a resistência." },
    { id: "del_gluteo_04", grupo: "Glúteos", name: "Adutores com aparelho específico", musculos: "Adutores", equipamento: "Máquina adutor", series: 3, reps: "12-15", descanso: "45s", notes: "Feche os joelhos contra a resistência." },
    { id: "del_gluteo_05", grupo: "Glúteos", name: "Adutores com polia baixa", musculos: "Adutores", equipamento: "Polia baixa", series: 3, reps: "12-15 cada perna", descanso: "45s", notes: "Leve a perna através do corpo." },

    // ---------------- ABDOMINAIS ----------------
    { id: "del_abd_01", grupo: "Abdominais", name: "Elevação do tronco com pés fixos (crunch)", musculos: "Reto abdominal", equipamento: "Peso corporal / banco", series: 3, reps: "15-20", descanso: "45s", notes: "Pernas apoiadas sobre banco, eleve o tronco." },
    { id: "del_abd_02", grupo: "Abdominais", name: "Elevação do tronco suspenso em banco inclinado", musculos: "Reto abdominal, oblíquos", equipamento: "Banco inclinado", series: 3, reps: "12-15", descanso: "60s", notes: "Pés presos, eleve o tronco até a posição sentada." },
    { id: "del_abd_03", grupo: "Abdominais", name: "Abdominal (crunch) com aparelho específico", musculos: "Reto abdominal", equipamento: "Máquina abdominal", series: 3, reps: "15-20", descanso: "45s", notes: "Encosto e almofada sobre o peito." },
    { id: "del_abd_04", grupo: "Abdominais", name: "Flexão do tronco para frente (good morning)", musculos: "Eretores da espinha, glúteos, isquiotibiais", equipamento: "Barra", series: 3, reps: "10-12", descanso: "60s", notes: "Barra nas costas, incline o tronco para frente com pernas levemente flexionadas." },
    { id: "del_abd_05", grupo: "Abdominais", name: "Rotação do tronco com bastão", musculos: "Oblíquos", equipamento: "Bastão", series: 3, reps: "15-20 cada lado", descanso: "45s", notes: "Sentado ou em pé, gire o tronco de um lado para o outro." },
    { id: "del_abd_06", grupo: "Abdominais", name: "Elevação do tronco no banco", musculos: "Reto abdominal", equipamento: "Banco abdominal", series: 3, reps: "15-20", descanso: "45s", notes: "Pés presos, eleve o tronco contra a gravidade." },
    { id: "del_abd_07", grupo: "Abdominais", name: "Elevação do tronco no aparelho específico", musculos: "Reto abdominal", equipamento: "Máquina abdominal", series: 3, reps: "15-20", descanso: "45s", notes: "Movimento guiado pela máquina." },

    // ---------------- ANTEBRAÇOS ----------------
    { id: "del_ante_01", grupo: "Antebraços", name: "Extensão dos punhos com barra", musculos: "Extensor radial longo e curto do carpo, extensor dos dedos", equipamento: "Barra", series: 3, reps: "12-15", descanso: "45s", notes: "Antebraços apoiados, punhos em pronação, estenda os punhos." },
    { id: "del_ante_02", grupo: "Antebraços", name: "Flexão dos punhos com barra", musculos: "Flexor radial do carpo, palmar longo, flexor ulnar do carpo", equipamento: "Barra", series: 3, reps: "12-15", descanso: "45s", notes: "Antebraços apoiados, punhos em supinação, flexione os punhos." },
  ];

  window.EXERCICIOS_DELAVIER = EXERCICIOS_DELAVIER;

  function exerciciosPorGrupo() {
    var grupos = {};
    (window.EXERCICIOS_DELAVIER || []).forEach(function (e) {
      if (!grupos[e.grupo]) grupos[e.grupo] = [];
      grupos[e.grupo].push(e);
    });
    var ordem = ["Peitoral", "Costas", "Ombros", "Bíceps", "Tríceps", "Pernas", "Panturrilha", "Glúteos", "Abdominais", "Antebraços"];
    var resultado = {};
    ordem.forEach(function (g) {
      if (grupos[g]) resultado[g] = grupos[g];
    });
    Object.keys(grupos).forEach(function (g) {
      if (!resultado[g]) resultado[g] = grupos[g];
    });
    return resultado;
  }

  window.exerciciosPorGrupo = exerciciosPorGrupo;
})();

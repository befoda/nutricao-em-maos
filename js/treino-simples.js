// ============================================================
// TREINO SIMPLES - Funciona como o Hevy
// Sem prompt, sem enrolação. Exercícios pré-definidos do Delavier.
// Requer: js/exercicios-delavier.js carregado ANTES deste arquivo.
// ============================================================

function createWorkoutModule(app) {
function exerciseIllustration(group) {
  const highlight = {
    Peitoral: '<path d="M40 29 Q48 25 56 29 L55 38 Q48 35 41 38Z" class="muscle-highlight"/>',
    Costas: '<path d="M39 29 Q43 27 47 30 L45 45 L39 42Z M49 30 Q53 27 57 29 L57 42 L51 45Z" class="muscle-highlight"/>',
    Ombros: '<circle cx="37" cy="27" r="5" class="muscle-highlight"/><circle cx="59" cy="27" r="5" class="muscle-highlight"/>',
    Bíceps: '<path d="M38 31 L30 44 M58 31 L66 44" class="muscle-stroke"/>',
    Tríceps: '<path d="M36 31 L28 44 M60 31 L68 44" class="muscle-stroke"/>',
    Pernas: '<path d="M44 55 L41 69 M52 55 L55 69" class="muscle-stroke"/>',
    Panturrilha: '<path d="M41 72 L40 84 M55 72 L56 84" class="muscle-stroke"/>',
    Glúteos: '<path d="M38 45 Q48 42 58 45 L57 54 Q48 58 39 54Z" class="muscle-highlight"/>',
    Abdominais: '<rect x="44" y="38" width="4" height="4" rx="1" class="muscle-highlight"/><rect x="50" y="38" width="4" height="4" rx="1" class="muscle-highlight"/><rect x="44" y="44" width="4" height="4" rx="1" class="muscle-highlight"/><rect x="50" y="44" width="4" height="4" rx="1" class="muscle-highlight"/>',
    Antebraços: '<path d="M30 46 L33 55 M66 46 L63 55" class="muscle-stroke"/>'
  }[group] || "";
  return '<svg class="exercise-illustration" viewBox="0 0 96 96" role="img" aria-label="Ilustração de ' + app.esc(group) + '">' +
    '<rect class="illustration-backdrop" x="1" y="1" width="94" height="94" rx="20"/>' +
    '<circle class="figure-fill" cx="48" cy="14" r="7"/>' +
    '<path class="figure-fill" d="M39 24 Q48 20 57 24 L60 48 Q57 55 48 57 Q39 55 36 48Z"/>' +
    '<path class="figure-line" d="M39 28 27 42 31 55 M57 28 69 42 65 55 M43 54 41 84 M53 54 55 84"/>' +
    highlight +
    '</svg>';
}

function viewTreino() {
  const state = app.getState();
  const ui = app.getUI();
  if (!window.EXERCICIOS_DELAVIER || !window.exerciciosPorGrupo) {
    return '<div class="section stack"><div class="alert-box">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 9v5M12 17h.01"/></svg>' +
      '<div><strong>Banco de exercícios não carregado</strong><div class="small" style="margin-top:4px">O arquivo <code>js/exercicios-delavier.js</code> não foi encontrado ou não carregou antes de <code>js/treino-simples.js</code>.</div></div></div>' +
      '<div class="ghost-empty"><div class="empty-icon">⚠️</div><h3>Treino indisponível</h3><p>Corrija a ordem dos scripts no index.html para ativar a aba Treino.</p></div></div>';
  }
  if (!state.patients.length) {
    return app.emptyState('Cadastre um paciente primeiro', 'Os treinos são criados por paciente (educação física).', 'Novo paciente', 'new-patient');
  }
  state.workouts = state.workouts || [];
  const pid = ui.workoutPatientId || (app.getPatient(ui.patientId) ? ui.patientId : state.patients[0].id);
  ui.workoutPatientId = pid;
  const p = app.getPatient(pid) || state.patients[0];
  const list = app.getWorkouts(p.id);
  const grupos = exerciciosPorGrupo();
  const grupoIds = Object.keys(grupos);

  let html = '<div class="section"><div class="row-between" style="margin-bottom:10px"><div><div class="eyebrow">Paciente · Educação Física</div><h2>Treinos</h2></div>' +
    '<button type="button" class="btn btn-sm" data-act="new-workout" data-id="' + app.esc(p.id) + '">' + app.icon('plus') + ' Novo treino</button></div>' +
    '<select id="workout-patient-sel" data-act="switch-workout-patient">' + state.patients.map(function (x) { return '<option value="' + app.esc(x.id) + '"' + (x.id === p.id ? ' selected' : '') + '>' + app.esc(x.name) + '</option>'; }).join('') + '</select></div>';

  html += '<div class="treino-grupos">' + grupoIds.map(function (g) {
    return '<button type="button" class="treino-chip" data-act="treino-grupo" data-grupo="' + app.esc(g) + '">' + app.esc(g) + ' (' + grupos[g].length + ')</button>';
  }).join('') + '</div>';

  if (!list.length) {
    return html + app.emptyState('Nenhum treino para ' + p.name, 'Crie um treino e adicione exercícios pré-definidos do Guia Delavier.', 'Criar treino', 'new-workout', ' data-id="' + app.esc(p.id) + '"');
  }

  html += '<div class="section">' + list.map(function (w) {
    const tt = app.workoutTotals(w);
    var sessionsFiltro = (w.sessions || []).map(function (s) {
      var exs = (s.exercises || []).filter(function (ex) {
        if (!ui.treinoGrupoFiltro) return true;
        var f = window.EXERCICIOS_DELAVIER && window.EXERCICIOS_DELAVIER.find(function (e) { return e.id === ex.delavierId; });
        return f && f.grupo === ui.treinoGrupoFiltro;
      });
      return { id: s.id, name: s.name, exercises: exs };
    }).filter(function (s) { return s.exercises.length > 0; });
    var ttF = { sessions: sessionsFiltro.length, exercises: sessionsFiltro.reduce(function (a, s) { return a + s.exercises.length; }, 0) };

    return '<div class="card" style="margin-bottom:10px"><div class="row-between"><div><div class="item-title">' + app.esc(w.name) + '</div><div class="small muted">' + app.esc(w.goal || 'Sem objetivo') + ' · ' + ttF.sessions + ' sessão(ões) · ' + ttF.exercises + ' exercício(s)' + (ui.treinoGrupoFiltro ? ' (filtrado: ' + app.esc(ui.treinoGrupoFiltro) + ')' : '') + '</div></div>' +
    '<div class="row"><button type="button" class="btn btn-sm btn-soft" data-act="edit-workout-exercises" data-id="' + app.esc(w.id) + '">Editar exercícios</button>' +
    '<button type="button" class="btn btn-sm btn-secondary" data-act="print-treino-pdf" data-id="' + app.esc(w.id) + '">' + app.icon('doc') + ' PDF paciente</button>' +
    '<button type="button" class="icon-btn" data-act="edit-workout" data-id="' + app.esc(w.id) + '" aria-label="Editar treino">' + app.icon('edit') + '</button>' +
    '<button type="button" class="icon-btn" data-act="delete-workout" data-id="' + app.esc(w.id) + '" aria-label="Excluir treino">' + app.icon('trash') + '</button></div></div>' +
      (sessionsFiltro.map(function (s) {
        return '<div class="divider"></div><div class="strong" style="margin-bottom:6px">' + app.esc(s.name) + '</div>' +
          (s.exercises.length ? '<div class="list">' + s.exercises.map(function (ex) {
            var f = window.EXERCICIOS_DELAVIER && window.EXERCICIOS_DELAVIER.find(function (e) { return e.id === ex.delavierId; });
            var meta = '';
            if (f) meta = '<span class="chip" style="font-size:.7rem">' + app.esc(f.grupo) + '</span>';
            return '<div class="treino-ex-card" style="padding:10px 12px"><div class="exercise-main">' + exerciseIllustration(f ? f.grupo : '') + '<div class="exercise-details"><div class="ex-head"><div class="item-title">' + app.esc(ex.name || (f ? f.name : 'Exercício')) + '</div>' + meta + '</div>' +
              '<div class="ex-sub">' + app.esc(ex.sets || '3') + ' x ' + app.esc(ex.reps || '10-12') + ' · carga ' + app.esc(ex.load || '—') + ' · descanso ' + app.esc(ex.descanso || ex.rest || '60-90s') + (ex.notes ? ' · ' + app.esc(ex.notes) : '') + '</div></div>' +
              '<div class="ex-actions"><button type="button" class="btn btn-sm btn-soft" data-act="edit-exercise" data-w="' + app.esc(w.id) + '" data-s="' + app.esc(s.id) + '" data-e="' + app.esc(ex.id) + '">Editar</button>' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="del-exercise" data-w="' + app.esc(w.id) + '" data-s="' + app.esc(s.id) + '" data-e="' + app.esc(ex.id) + '">Remover</button></div></div>';
          }).join('') + '</div>' : '<div class="small muted">Sem exercícios neste grupo.</div>');
      }).join('')) +
      (w.notes ? '<div class="divider"></div><div class="small muted">' + app.esc(w.notes) + '</div>' : '') +
      '</div>';
  }).join('') + '</div>';
  return html;
}

function openWorkoutExercisesModal(workoutId) {
  if (!window.EXERCICIOS_DELAVIER || !window.exerciciosPorGrupo) { app.toast('Banco de exercícios não carregado.', true); return; }
  const state = app.getState();
  const w = (state.workouts || []).find(function (x) { return x.id === workoutId; }); if (!w) return;
  w.sessions = w.sessions || [];
  const grupos = exerciciosPorGrupo();
  const grupoIds = Object.keys(grupos);

  let body = '<div class="ex-modal-body stack">';
  body += '<div class="ex-modal-groups"><div class="eyebrow">Exercícios (Guia Delavier)</div>' +
    '<div class="treino-grupos">' + grupoIds.map(function (g) {
      return '<button type="button" class="treino-chip" data-act="treino-grupo-sel" data-grupo="' + app.esc(g) + '">' + app.esc(g) + '</button>';
    }).join('') + '</div></div>';
  body += '<div id="treino-grupo-lista"></div>';
  body += '<div class="row" style="gap:8px"><button type="button" class="btn btn-sm btn-soft" data-act="add-session" data-id="' + app.esc(w.id) + '">+ Sessão</button>' +
    '<button type="button" class="btn btn-sm btn-secondary" data-act="close-modal">Concluir</button></div></div>';

  const wrap = app.openModal('Exercícios — ' + w.name, body, '');

  var curGrupo = grupoIds[0];
  function renderGrupo(g) {
    curGrupo = g;
    var box = document.getElementById('treino-grupo-lista');
    var its = (grupos[g] || []).map(function (e) {
      var ja = false, jaEx = null;
      (w.sessions || []).forEach(function (s) { (s.exercises || []).forEach(function (ex) { if (ex.delavierId === e.id) { ja = true; jaEx = ex; } }); });
      return '<div class="ex-modal-item" data-act="treino-add-ex" data-id="' + app.esc(e.id) + '" data-w="' + app.esc(w.id) + '">' +
        exerciseIllustration(e.grupo) +
        '<div style="flex:1"><div class="exi-name">' + app.esc(e.name) + (ja ? ' <span class="badge badge-ok">adicionado</span>' : '') + '</div>' +
        '<span class="exi-mus">' + app.esc(e.musculos) + '</span>' +
        '<div class="tiny" style="margin-top:2px;color:var(--dim)">' + app.esc(e.equipamento) + ' · ' + app.esc(e.series) + 'x' + app.esc(e.reps) + ' · descanso ' + app.esc(e.descanso) + '</div></div>' +
        (ja ? '<button type="button" class="btn btn-sm btn-soft" data-act="treino-edit-ex" data-id="' + app.esc(e.id) + '" data-w="' + app.esc(w.id) + '" data-exid="' + app.esc(jaEx.id) + '">Editar séries</button>' : '') +
        '</div>';
    }).join('');
    box.innerHTML = its ? '<div class="ex-modal-list">' + its + '</div>' : '<div class="small muted">Sem exercícios neste grupo.</div>';
    wrap.querySelectorAll('.treino-chip').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.grupo === g ? 'true' : 'false');
    });
  }
  renderGrupo(curGrupo);

  wrap.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el) return;
    if (el.dataset.act === 'treino-grupo-sel') { renderGrupo(el.dataset.grupo); return; }
    if (el.dataset.act === 'treino-add-ex') {
      var e = window.EXERCICIOS_DELAVIER.find(function (x) { return x.id === el.dataset.id; });
      if (!e) return;
      var sess = (w.sessions || [])[0];
      if (!sess) { sess = { id: app.uid('ws'), name: 'Sessão 1', exercises: [] }; w.sessions.push(sess); }
      var exists = (sess.exercises || []).find(function (ex) { return ex.delavierId === e.id; });
      if (exists) { app.toast('Já adicionado nesta sessão.'); return; }
      sess.exercises = sess.exercises || [];
      var newex = { id: app.uid('we'), name: e.name, delavierId: e.id, sets: e.series, reps: e.reps, load: '', descanso: e.descanso, notes: e.notes || '' };
      sess.exercises.push(newex);
      app.saveState(); renderGrupo(curGrupo); app.toast('Exercício adicionado.');
      openEditExerciseModal(w.id, sess.id, newex.id);
      return;
    }
    if (el.dataset.act === 'treino-edit-ex') {
      var sessId = null;
      (w.sessions || []).forEach(function (s) { (s.exercises || []).forEach(function (ex) { if (ex.id === el.dataset.exid) sessId = s.id; }); });
      openEditExerciseModal(el.dataset.w, sessId, el.dataset.exid);
      return;
    }
  }, true);
}

function openEditExerciseModal(wId, sId, eId) {
  if (!window.EXERCICIOS_DELAVIER) { app.toast('Banco de exercícios não carregado.', true); return; }
  const state = app.getState();
  const w = (state.workouts || []).find(function (x) { return x.id === wId; }); if (!w) return;
  const s = sId ? (w.sessions || []).find(function (x) { return x.id === sId; }) : null; if (!s) return;
  const ex = (s.exercises || []).find(function (x) { return x.id === eId; }); if (!ex) return;
  const f = window.EXERCICIOS_DELAVIER && window.EXERCICIOS_DELAVIER.find(function (x) { return x.id === ex.delavierId; });
  const body = '<div class="exercise-editor-intro">' + exerciseIllustration(f ? f.grupo : '') + '<div><strong>' + app.esc(ex.name || (f ? f.name : 'Exercício')) + '</strong><div class="small muted">' + app.esc(f ? f.grupo : '') + '</div></div></div>' +
    '<form id="form-edit-ex" data-form="edit-ex" data-w="' + app.esc(wId) + '" data-s="' + app.esc(sId) + '" data-e="' + app.esc(eId) + '">' +
    app.fieldHTML("name", "Nome", ex.name || (f ? f.name : "")) +
    '<div class="grid-2">' + app.fieldHTML("sets", "Séries", ex.sets || "3") + app.fieldHTML("reps", "Repetições", ex.reps || "10-12") + '</div>' +
    '<div class="grid-2">' + app.fieldHTML("load", "Carga", ex.load || "") + app.fieldHTML("rest", "Descanso", ex.descanso || "60-90s") + '</div>' +
    app.fieldHTML("notes", "Observações", ex.notes || "", { type: "textarea" }) +
    '</form>';
  app.openModal("Editar exercício", body,
    '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
    '<button type="submit" form="form-edit-ex" class="btn">Salvar</button>');
}

return { viewTreino: viewTreino, openWorkoutExercisesModal: openWorkoutExercisesModal, openEditExerciseModal: openEditExerciseModal };
}

// ============================================================
// TREINO SIMPLES - Funciona como o Hevy
// Sem prompt, sem enrolação. Exercícios pré-definidos do Delavier.
// ============================================================

function viewTreino() {
  if (!state.patients.length) {
    return emptyState('Cadastre um paciente primeiro', 'Os treinos s\u00e3o criados por paciente (educa\u00e7\u00e3o f\u00edsica).', 'Novo paciente', 'new-patient');
  }
  state.workouts = state.workouts || [];
  const pid = ui.workoutPatientId || (getPatient(ui.patientId) ? ui.patientId : state.patients[0].id);
  ui.workoutPatientId = pid;
  const p = getPatient(pid) || state.patients[0];
  const list = getWorkouts(p.id);
  const grupos = exerciciosPorGrupo();
  const grupoIds = Object.keys(grupos);

  let html = '<div class="section"><div class="row-between" style="margin-bottom:10px"><div><div class="eyebrow">Paciente · Educa\u00e7\u00e3o F\u00edsica</div><h2>Treinos</h2></div>' +
    '<button type="button" class="btn btn-sm" data-act="new-workout" data-id="' + esc(p.id) + '">' + icon('plus') + ' Novo treino</button></div>' +
    '<select id="workout-patient-sel" data-act="switch-workout-patient">' + state.patients.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === p.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></div>';

  html += '<div class="treino-grupos">' + grupoIds.map(function (g) {
    return '<button type="button" class="treino-chip" data-act="treino-grupo" data-grupo="' + esc(g) + '">' + esc(g) + ' (' + grupos[g].length + ')</button>';
  }).join('') + '</div>';

  if (!list.length) {
    return html + emptyState('Nenhum treino para ' + p.name, 'Crie um treino e adicione exerc\u00edcios pr\u00e9-definidos do Guia Delavier.', 'Criar treino', 'new-workout', ' data-id="' + esc(p.id) + '"');
  }

  html += '<div class="section">' + list.map(function (w) {
    const tt = workoutTotals(w);
    var sessionsFiltro = (w.sessions || []).map(function (s) {
      var exs = (s.exercises || []).filter(function (ex) {
        if (!ui.treinoGrupoFiltro) return true;
        var f = window.EXERCICIOS_DELAVIER && window.EXERCICIOS_DELAVIER.find(function (e) { return e.id === ex.delavierId; });
        return f && f.grupo === ui.treinoGrupoFiltro;
      });
      return { id: s.id, name: s.name, exercises: exs };
    }).filter(function (s) { return s.exercises.length > 0; });
    var ttF = { sessions: sessionsFiltro.length, exercises: sessionsFiltro.reduce(function (a, s) { return a + s.exercises.length; }, 0) };

    return '<div class="card" style="margin-bottom:10px"><div class="row-between"><div><div class="item-title">' + esc(w.name) + '</div><div class="small muted">' + esc(w.goal || 'Sem objetivo') + ' · ' + ttF.sessions + ' sess\u00e3o(ões) · ' + ttF.exercises + ' exerc\u00edcio(s)' + (ui.treinoGrupoFiltro ? ' (filtrado: ' + esc(ui.treinoGrupoFiltro) + ')' : '') + '</div></div>' +
      '<div class="row"><button type="button" class="btn btn-sm btn-soft" data-act="edit-workout-exercises" data-id="' + esc(w.id) + '">Editar exerc\u00edcios</button>' +
      '<button type="button" class="btn btn-sm btn-secondary" data-act="print-treino-pdf" data-id="' + esc(w.id) + '">' + icon('doc') + ' PDF paciente</button>' +
      '<button type="button" class="icon-btn" data-act="edit-workout" data-id="' + esc(w.id) + '" aria-label="Editar treino">' + icon('edit') + '</button>' +
      '<button type="button" class="icon-btn" data-act="delete-workout" data-id="' + esc(w.id) + '" aria-label="Excluir treino">' + icon('trash') + '</button></div></div>' +
      (sessionsFiltro.map(function (s) {
        return '<div class="divider"></div><div class="strong" style="margin-bottom:6px">' + esc(s.name) + '</div>' +
          (s.exercises.length ? '<div class="list">' + s.exercises.map(function (ex) {
            var f = window.EXERCICIOS_DELAVIER && window.EXERCICIOS_DELAVIER.find(function (e) { return e.id === ex.delavierId; });
            var meta = '';
            if (f) meta = '<span class="chip" style="font-size:.7rem">' + esc(f.grupo) + '</span>';
            return '<div class="treino-ex-card" style="padding:10px 12px"><div class="ex-head"><div class="item-title">' + esc(ex.name || (f ? f.name : 'Exerc\u00edcio')) + '</div>' + meta + '</div>' +
              '<div class="ex-sub">' + esc(ex.sets || '3') + ' x ' + esc(ex.reps || '10-12') + ' · carga ' + esc(ex.load || '—') + ' · descanso ' + esc(ex.rest || '60-90s') + (ex.notes ? ' · ' + esc(ex.notes) : '') + '</div>' +
              '<div class="ex-actions"><button type="button" class="btn btn-sm btn-soft" data-act="edit-exercise" data-w="' + esc(w.id) + '" data-s="' + esc(s.id) + '" data-e="' + esc(ex.id) + '">Editar</button>' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="del-exercise" data-w="' + esc(w.id) + '" data-s="' + esc(s.id) + '" data-e="' + esc(ex.id) + '">Remover</button></div></div>';
          }).join('') + '</div>' : '<div class="small muted">Sem exerc\u00edcios neste grupo.</div>');
      }).join('')) +
      (w.notes ? '<div class="divider"></div><div class="small muted">' + esc(w.notes) + '</div>' : '') +
      '</div>';
  }).join('') + '</div>';
  return html;
}

function openWorkoutExercisesModal(workoutId) {
  const w = (state.workouts || []).find(function (x) { return x.id === workoutId; }); if (!w) return;
  w.sessions = w.sessions || [];
  const grupos = exerciciosPorGrupo();
  const grupoIds = Object.keys(grupos);

  let body = '<div class="ex-modal-body stack">';
  body += '<div class="row-between" style="margin-bottom:8px"><div class="eyebrow">Exerc\u00edcios (Guia Delavier)</div>' +
    '<div class="treino-grupos" style="gap:6px">' + grupoIds.map(function (g) {
      return '<button type="button" class="treino-chip" data-act="treino-grupo-sel" data-grupo="' + esc(g) + '">' + esc(g) + '</button>';
    }).join('') + '</div></div>';
  body += '<div id="treino-grupo-lista" style="max-height:44vh;overflow-y:auto;margin-bottom:10px"></div>';
  body += '<div class="row" style="gap:8px"><button type="button" class="btn btn-sm btn-soft" data-act="add-session" data-id="' + esc(w.id) + '">+ Sess\u00e3o</button>' +
    '<button type="button" class="btn btn-sm btn-secondary" data-act="close-modal">Concluir</button></div></div>';

  const wrap = openModal('Exerc\u00edcios — ' + w.name, body, '');

  var curGrupo = grupoIds[0];
  function renderGrupo(g) {
    curGrupo = g;
    var box = document.getElementById('treino-grupo-lista');
    var its = (grupos[g] || []).map(function (e) {
      var ja = false, jaEx = null;
      (w.sessions || []).forEach(function (s) { (s.exercises || []).forEach(function (ex) { if (ex.delavierId === e.id) { ja = true; jaEx = ex; } }); });
      return '<div class="ex-modal-item" data-act="treino-add-ex" data-id="' + esc(e.id) + '" data-w="' + esc(w.id) + '">' +
        '<div style="flex:1"><div class="exi-name">' + esc(e.name) + (ja ? ' <span class="badge badge-ok">adicionado</span>' : '') + '</div>' +
        '<span class="exi-mus">' + esc(e.musculos) + '</span>' +
        '<div class="tiny" style="margin-top:2px;color:var(--dim)">' + esc(e.equipamento) + ' · ' + esc(e.series) + 'x' + esc(e.reps) + ' · descanso ' + esc(e.descanso) + '</div></div>' +
        (ja ? '<button type="button" class="btn btn-sm btn-soft" data-act="treino-edit-ex" data-id="' + esc(e.id) + '" data-w="' + esc(w.id) + '" data-exid="' + esc(jaEx.id) + '">Editar s\u00e9ries</button>' : '') +
        '</div>';
    }).join('');
    box.innerHTML = its ? '<div class="ex-modal-list">' + its + '</div>' : '<div class="small muted">Sem exerc\u00edcios neste grupo.</div>';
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
      if (!sess) { sess = { id: uid('ws'), name: 'Sess\u00e3o 1', exercises: [] }; w.sessions.push(sess); }
      var exists = (sess.exercises || []).find(function (ex) { return ex.delavierId === e.id; });
      if (exists) { toast('J\u00e1 adicionado nesta sess\u00e3o.'); return; }
      sess.exercises = sess.exercises || [];
      var newex = { id: uid('we'), name: e.name, delavierId: e.id, sets: e.series, reps: e.reps, load: '', descanso: e.descanso, notes: e.notes || '' };
      sess.exercises.push(newex);
      saveState(); renderGrupo(curGrupo); toast('Exerc\u00edcio adicionado.');
      openEditExerciseModal(w.id, sess.id, newex.id);
      return;
    }
    if (el.dataset.act === 'treino-edit-ex') {
      openEditExerciseModal(el.dataset.w, null, el.dataset.exid);
      return;
    }
  }, true);
}

function openEditExerciseModal(wId, sId, eId) {
  const w = (state.workouts || []).find(function (x) { return x.id === wId; }); if (!w) return;
  const s = (w.sessions || []).find(function (x) { return x.id === sId; }); if (!s) return;
  const ex = (s.exercises || []).find(function (x) { return x.id === eId; }); if (!ex) return;
  const f = window.EXERCICIOS_DELAVIER && window.EXERCICIOS_DELAVIER.find(function (x) { return x.id === ex.delavierId; });
  const body = '<form id="form-edit-ex" data-form="edit-ex" data-w="' + esc(wId) + '" data-s="' + esc(sId) + '" data-e="' + esc(eId) + '">' +
    fieldHTML("name", "Nome", ex.name || (f ? f.name : "")) +
    '<div class="grid-2">' + fieldHTML("sets", "S\u00e9ries", ex.sets || "3") + fieldHTML("reps", "Repeti\u00e7\u00f5es", ex.reps || "10-12") + '</div>' +
    '<div class="grid-2">' + fieldHTML("load", "Carga", ex.load || "") + fieldHTML("rest", "Descanso", ex.descanso || "60-90s") + '</div>' +
    fieldHTML("notes", "Observa\u00e7\u00f5es", ex.notes || "", { type: "textarea" }) +
    '</form>';
  openModal("Editar exerc\u00edcio", body,
    '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
    '<button type="submit" form="form-edit-ex" class="btn">Salvar</button>');
}

function workoutTotals(w) {
  var ex = 0;
  (w.sessions || []).forEach(function (s) { ex += (s.exercises || []).length; });
  return { sessions: (w.sessions || []).length, exercises: ex };
}

// ============================================================
// TREINO SIMPLES - Funciona como o Hevy
// Sem prompt, sem enrolação. Exercícios pré-definidos do Delavier.
// Requer: js/exercicios-delavier.js carregado ANTES deste arquivo.
// ============================================================

function createWorkoutModule(app) {
let refreshExerciseGroup = null;
function asArray(value) { return Array.isArray(value) ? value : []; }
function asObjects(value) { return asArray(value).filter(function (item) { return item && typeof item === 'object'; }); }
function validCustomExercises(state) {
  return asObjects(state && state.customExercises).filter(function (exercise) {
    return typeof exercise.grupo === 'string' && exercise.grupo.trim();
  });
}
// ============================================================
// Reordenar exercícios com o toque (v15)
// Alça dedicada + Pointer Events: funciona com dedo, caneta e mouse,
// sem bloquear a rolagem do resto da tela. A ordem nova é gravada no
// estado (saveState) e sobrevive a fechar/reabrir o app.
// Com filtro de grupo ativo, só os exercícios visíveis trocam de lugar
// entre si; os ocultos ficam exatamente nas posições que estavam.
// ============================================================
let exDrag = null;
let exReorderBound = false;

function commitVisibleOrder(workoutId, sessionId, orderedVisibleIds) {
  const state = app.getState();
  const w = asObjects(state.workouts).find(function (x) { return x.id === workoutId; });
  if (!w) return false;
  const s = asObjects(w.sessions).find(function (x) { return x.id === sessionId; });
  if (!s || !Array.isArray(s.exercises)) return false;
  const byId = {};
  let duplicated = false;
  s.exercises.forEach(function (ex) {
    if (!ex || typeof ex !== 'object' || ex.id == null) return;
    if (byId[ex.id]) duplicated = true;
    byId[ex.id] = ex;
  });
  if (duplicated) return false;
  const queue = orderedVisibleIds.map(function (id) { return byId[id]; }).filter(Boolean);
  if (queue.length !== orderedVisibleIds.length) return false;
  const visible = {};
  orderedVisibleIds.forEach(function (id) { visible[id] = true; });
  let qi = 0;
  const next = s.exercises.map(function (ex) {
    if (ex && typeof ex === 'object' && visible[ex.id]) return queue[qi++];
    return ex;
  });
  const changed = next.some(function (ex, i) { return ex !== s.exercises[i]; });
  if (!changed) return false;
  s.exercises = next;
  app.saveState();
  return true;
}

function refocusDragHandle(exerciseId) {
  const handles = document.querySelectorAll('[data-drag-handle]');
  for (let i = 0; i < handles.length; i++) {
    if (handles[i].dataset.e === String(exerciseId)) { handles[i].focus(); return; }
  }
}

function moveExerciseBy(workoutId, sessionId, listEl, exerciseId, delta) {
  const ids = Array.prototype.map.call(
    listEl.querySelectorAll('.treino-ex-card[data-ex-id]'),
    function (card) { return card.dataset.exId; }
  );
  const from = ids.indexOf(String(exerciseId));
  const to = from + delta;
  if (from < 0 || to < 0 || to >= ids.length) return false;
  ids.splice(to, 0, ids.splice(from, 1)[0]);
  if (!commitVisibleOrder(workoutId, sessionId, ids)) return false;
  app.render();
  refocusDragHandle(exerciseId);
  app.toast('Ordem atualizada.');
  return true;
}

function endExDrag(commit) {
  if (!exDrag) return;
  const drag = exDrag;
  exDrag = null;
  if (drag.raf) cancelAnimationFrame(drag.raf);
  drag.items.forEach(function (item) {
    item.el.style.transform = '';
    item.el.classList.remove('is-dragging', 'is-shifted');
  });
  drag.list.classList.remove('is-reordering');
  document.body.classList.remove('ex-reordering');
  drag.handle.removeAttribute('aria-grabbed');
  if (!commit || !drag.active || drag.targetIndex === drag.startIndex) return;
  const ids = drag.items.map(function (item) { return item.id; });
  ids.splice(drag.targetIndex, 0, ids.splice(drag.startIndex, 1)[0]);
  if (commitVisibleOrder(drag.workoutId, drag.sessionId, ids)) {
    app.render();
    refocusDragHandle(drag.exerciseId);
    app.toast('Ordem atualizada.');
  }
}

function updateExDrag(clientY) {
  const drag = exDrag;
  if (!drag) return;
  const dy = (clientY + window.scrollY) - drag.startDocY;
  if (!drag.active && Math.abs(dy) < 5) return;
  drag.active = true;
  const pointerDocY = clientY + window.scrollY;
  let target = drag.startIndex;
  drag.items.forEach(function (item, i) {
    if (i === drag.startIndex) return;
    const mid = item.docTop + item.height / 2;
    if (i < drag.startIndex && pointerDocY < mid) target = Math.min(target, i);
    if (i > drag.startIndex && pointerDocY > mid) target = Math.max(target, i);
  });
  drag.targetIndex = target;
  drag.items.forEach(function (item, i) {
    if (i === drag.startIndex) {
      item.el.style.transform = 'translateY(' + dy + 'px) scale(1.015)';
    } else if (drag.startIndex < target && i > drag.startIndex && i <= target) {
      item.el.style.transform = 'translateY(' + (-drag.slot) + 'px)';
      item.el.classList.add('is-shifted');
    } else if (target < drag.startIndex && i >= target && i < drag.startIndex) {
      item.el.style.transform = 'translateY(' + drag.slot + 'px)';
      item.el.classList.add('is-shifted');
    } else {
      item.el.style.transform = '';
      item.el.classList.remove('is-shifted');
    }
  });
}

function autoScrollExDrag() {
  if (!exDrag) return;
  const y = exDrag.lastClientY;
  const edge = 72;
  let step = 0;
  if (y < edge) step = -Math.ceil((edge - y) / 6);
  else if (y > window.innerHeight - edge) step = Math.ceil((y - (window.innerHeight - edge)) / 6);
  if (step) {
    window.scrollBy(0, step);
    updateExDrag(y);
  }
  exDrag.raf = requestAnimationFrame(autoScrollExDrag);
}

function bindExerciseReorder() {
  if (exReorderBound || typeof document === 'undefined' || !document.addEventListener) return;
  exReorderBound = true;

  document.addEventListener('pointerdown', function (ev) {
    const handle = ev.target && ev.target.closest ? ev.target.closest('[data-drag-handle]') : null;
    if (!handle || exDrag) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const card = handle.closest('.treino-ex-card[data-ex-id]');
    const list = handle.closest('[data-reorder-list]');
    if (!card || !list) return;
    const cards = Array.prototype.slice.call(list.querySelectorAll('.treino-ex-card[data-ex-id]'));
    if (cards.length < 2) return;
    const startIndex = cards.indexOf(card);
    if (startIndex < 0) return;
    ev.preventDefault();
    const items = cards.map(function (el) {
      const rect = el.getBoundingClientRect();
      return { el: el, id: el.dataset.exId, docTop: rect.top + window.scrollY, height: rect.height };
    });
    const neighbour = items[startIndex + 1] || items[startIndex - 1];
    const slot = neighbour
      ? Math.abs(neighbour.docTop - items[startIndex].docTop)
      : items[startIndex].height + 10;
    exDrag = {
      pointerId: ev.pointerId,
      handle: handle,
      list: list,
      items: items,
      startIndex: startIndex,
      targetIndex: startIndex,
      slot: slot || items[startIndex].height + 10,
      startDocY: ev.clientY + window.scrollY,
      lastClientY: ev.clientY,
      active: false,
      raf: null,
      workoutId: list.dataset.w,
      sessionId: list.dataset.s,
      exerciseId: card.dataset.exId
    };
    card.classList.add('is-dragging');
    list.classList.add('is-reordering');
    document.body.classList.add('ex-reordering');
    handle.setAttribute('aria-grabbed', 'true');
    if (handle.setPointerCapture) {
      try { handle.setPointerCapture(ev.pointerId); } catch (e) { /* segue sem captura */ }
    }
    if (handle.focus) handle.focus({ preventScroll: true });
    exDrag.raf = requestAnimationFrame(autoScrollExDrag);
  });

  document.addEventListener('pointermove', function (ev) {
    if (!exDrag || ev.pointerId !== exDrag.pointerId) return;
    ev.preventDefault();
    exDrag.lastClientY = ev.clientY;
    updateExDrag(ev.clientY);
  }, { passive: false });

  document.addEventListener('pointerup', function (ev) {
    if (!exDrag || ev.pointerId !== exDrag.pointerId) return;
    endExDrag(true);
  });
  document.addEventListener('pointercancel', function (ev) {
    if (!exDrag || ev.pointerId !== exDrag.pointerId) return;
    endExDrag(false);
  });
  /* Se a captura do ponteiro cair ou a janela perder o foco no meio do
     arrasto, encerra e limpa os transforms — nunca deixa card deslocado. */
  document.addEventListener('lostpointercapture', function (ev) {
    if (!exDrag || ev.pointerId !== exDrag.pointerId) return;
    endExDrag(false);
  });
  window.addEventListener('blur', function () { if (exDrag) endExDrag(false); });
  document.addEventListener('contextmenu', function (ev) {
    if (ev.target && ev.target.closest && ev.target.closest('[data-drag-handle]')) ev.preventDefault();
  });

  // Teclado: setas na alça movem o exercício (acessibilidade no notebook).
  document.addEventListener('keydown', function (ev) {
    if (exDrag && ev.key === 'Escape') { endExDrag(false); return; }
    const handle = ev.target && ev.target.closest ? ev.target.closest('[data-drag-handle]') : null;
    if (!handle) return;
    const list = handle.closest('[data-reorder-list]');
    if (!list) return;
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      moveExerciseBy(list.dataset.w, list.dataset.s, list, handle.dataset.e, ev.key === 'ArrowUp' ? -1 : 1);
    }
  });
}

function dragHandleHTML(workoutId, sessionId, exercise, position, total, name) {
  if (total < 2) return '';
  return '<button type="button" class="ex-drag-handle" data-drag-handle data-w="' + app.esc(workoutId) +
    '" data-s="' + app.esc(sessionId) + '" data-e="' + app.esc(exercise.id) +
    '" aria-label="Arrastar para reordenar ' + app.esc(name) + ' (posição ' + position + ' de ' + total +
    '). Segure e arraste, ou use as setas do teclado."' +
    ' title="Segure e arraste para mudar a ordem">' +
    '<svg viewBox="0 0 16 24" aria-hidden="true"><circle cx="5" cy="5" r="1.8"/><circle cx="11" cy="5" r="1.8"/>' +
    '<circle cx="5" cy="12" r="1.8"/><circle cx="11" cy="12" r="1.8"/>' +
    '<circle cx="5" cy="19" r="1.8"/><circle cx="11" cy="19" r="1.8"/></svg></button>';
}

function exerciseIllustration(group) {
  // Redesign 29/12/2026: corpo frente/costas, músculo em preto sobre vidro claro.
  const highlight = {
    'Peitoral': '<path class="muscle-highlight" d="M39.5 25.5 Q43 23.5 47.3 24.5 L47.3 33 Q43 34.5 40 32.5 Q38.8 28.5 39.5 25.5Z"/><path class="muscle-highlight" d="M56.5 25.5 Q53 23.5 48.7 24.5 L48.7 33 Q53 34.5 56 32.5 Q57.2 28.5 56.5 25.5Z"/><path class="muscle-line" d="M40.5 29 Q44 27.8 47 28.5 M55.5 29 Q52 27.8 49 28.5"/>',
    'Costas': '<path class="muscle-secondary" d="M41 21.5 Q48 19.5 55 21.5 L52.5 28 Q48 26 43.5 28Z"/><path class="muscle-highlight" d="M38.5 27 Q43 26 46.8 29 L45.5 45 Q41 43 38.8 38 Q38 31 38.5 27Z"/><path class="muscle-highlight" d="M57.5 27 Q53 26 49.2 29 L50.5 45 Q55 43 57.2 38 Q58 31 57.5 27Z"/><path class="muscle-line" d="M41 32 Q43.5 36 44.5 41 M55 32 Q52.5 36 51.5 41"/>',
    'Ombros': '<path class="muscle-highlight" d="M38 21 Q32.5 22.5 32 28 Q32.2 33 36.5 33.5 Q39.5 32 39.8 27 Q39.8 23 38 21Z"/><path class="muscle-highlight" d="M58 21 Q63.5 22.5 64 28 Q63.8 33 59.5 33.5 Q56.5 32 56.2 27 Q56.2 23 58 21Z"/><path class="muscle-line" d="M35.5 24 Q34 28 35 32 M60.5 24 Q62 28 61 32"/>',
    'Bíceps': '<path class="muscle-highlight" d="M36.5 30 Q33 29 31.8 33 Q31 39 33.5 42.5 Q36.5 43.5 37.5 39 Q38.5 33 36.5 30Z"/><path class="muscle-highlight" d="M59.5 30 Q63 29 64.2 33 Q65 39 62.5 42.5 Q59.5 43.5 58.5 39 Q57.5 33 59.5 30Z"/><path class="muscle-line" d="M34.5 32.5 Q33.5 37 34.5 41 M61.5 32.5 Q62.5 37 61.5 41"/>',
    'Tríceps': '<path class="muscle-highlight" d="M36.8 29.5 Q33.2 29 32 33.5 Q31.8 40 34.5 44 Q37.2 43.5 37.8 38 Q38.2 32.5 36.8 29.5Z"/><path class="muscle-highlight" d="M59.2 29.5 Q62.8 29 64 33.5 Q64.2 40 61.5 44 Q58.8 43.5 58.2 38 Q57.8 32.5 59.2 29.5Z"/><path class="muscle-line" d="M34.8 32 Q36 37 35.2 42 M61.2 32 Q60 37 60.8 42"/>',
    'Pernas': '<path class="muscle-highlight" d="M41.5 54.5 Q45 53 47 55.5 L46 68 Q43.5 70 41.8 67.5 Q40.5 60 41.5 54.5Z"/><path class="muscle-highlight" d="M54.5 54.5 Q51 53 49 55.5 L50 68 Q52.5 70 54.2 67.5 Q55.5 60 54.5 54.5Z"/><path class="muscle-secondary" d="M41.2 55 Q40 62 41 68.5 L39.8 68 Q39.5 60 41.2 55Z M54.8 55 Q56 62 55 68.5 L56.2 68 Q56.5 60 54.8 55Z"/><path class="muscle-line" d="M44 57 L43.8 66 M52 57 L52.2 66"/>',
    'Panturrilha': '<path class="muscle-highlight" d="M41 69 Q44.5 67.5 46 70.5 Q45.8 76 44 79.5 Q41.8 79 41 75 Q40.6 71.5 41 69Z"/><path class="muscle-highlight" d="M55 69 Q51.5 67.5 50 70.5 Q50.2 76 52 79.5 Q54.2 79 55 75 Q55.4 71.5 55 69Z"/><path class="muscle-line" d="M43.5 71 L43.2 78 M52.5 71 L52.8 78"/>',
    'Glúteos': '<path class="muscle-highlight" d="M39.5 46.5 Q43.5 44.5 47.3 46 L47.3 55 Q43.5 57 40.5 54.5 Q38.8 50.5 39.5 46.5Z"/><path class="muscle-highlight" d="M56.5 46.5 Q52.5 44.5 48.7 46 L48.7 55 Q52.5 57 55.5 54.5 Q57.2 50.5 56.5 46.5Z"/><path class="muscle-line" d="M40.5 52.5 Q44 54.5 47 53.8 M55.5 52.5 Q52 54.5 49 53.8"/>',
    'Abdominais': '<path class="muscle-secondary" d="M39 34 Q40.5 42 41.5 50 L39.5 50 Q38.5 41 39 34Z M57 34 Q55.5 42 54.5 50 L56.5 50 Q57.5 41 57 34Z"/><rect class="muscle-highlight" x="41.6" y="35.5" width="5.4" height="4.6" rx="1.6"/><rect class="muscle-highlight" x="49.0" y="35.5" width="5.4" height="4.6" rx="1.6"/><rect class="muscle-highlight" x="41.6" y="41.3" width="5.4" height="4.6" rx="1.6"/><rect class="muscle-highlight" x="49.0" y="41.3" width="5.4" height="4.6" rx="1.6"/><rect class="muscle-highlight" x="41.6" y="47.1" width="5.4" height="4.6" rx="1.6"/><rect class="muscle-highlight" x="49.0" y="47.1" width="5.4" height="4.6" rx="1.6"/>',
    'Antebraços': '<path class="muscle-highlight" d="M31.5 41 Q34.5 40 35.8 43 L34.8 50 Q32.5 51 31.2 48 Q30.5 44 31.5 41Z"/><path class="muscle-highlight" d="M64.5 41 Q61.5 40 60.2 43 L61.2 50 Q63.5 51 64.8 48 Q65.5 44 64.5 41Z"/><path class="muscle-line" d="M33.5 43 L33 49 M62.5 43 L63 49"/>'
  }[group] || "";
  const back = ({'Peitoral': 'front', 'Costas': 'back', 'Ombros': 'front', 'Bíceps': 'front', 'Tríceps': 'back', 'Pernas': 'front', 'Panturrilha': 'back', 'Glúteos': 'back', 'Abdominais': 'front', 'Antebraços': 'front'}[group] === "back");
  return '<svg class="exercise-illustration" viewBox="0 0 96 96" role="img" aria-label="Ilustração de ' + app.esc(group) + '">' +
    '<rect class="illustration-backdrop" x="1" y="1" width="94" height="94" rx="22"/>' +
    '<circle class="illustration-ring" cx="48" cy="48" r="41"/>' +
    '<circle class="figure-head" cx="48" cy="11" r="6.5"/>' +
    '<path class="figure-body" d="M42 19 Q48 17 54 19 L58 21 Q63 23 64 28 L66 44 Q66.5 48 63.5 48.5 Q61 49 60.5 45 L59 34 L58 47 Q58 52 55 54 L56 66 L57.5 84 Q57.6 87 54.8 87 Q52.2 87 52 84 L49.5 62 Q48.7 58 48 58 Q47.3 58 46.5 62 L44 84 Q43.8 87 41.2 87 Q38.4 87 38.5 84 L40 66 L41 54 Q38 52 38 47 L37 34 L35.5 45 Q35 49 32.5 48.5 Q29.5 48 30 44 L32 28 Q33 23 38 21Z"/>' +
    (back ? '<path class="figure-detail" d="M48 20 L48 52 M40 24 Q44 28 48 29 Q52 28 56 24"/>' : '<path class="figure-detail" d="M48 30 L48 52 M41 53 Q48 56 55 53"/>') +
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
  state.patients = asObjects(state.patients);
  if (!state.patients.length) {
    return app.emptyState('Cadastre um paciente primeiro', 'Os treinos são criados por paciente (educação física).', 'Novo paciente', 'new-patient');
  }
  state.workouts = asObjects(state.workouts);
  const pid = ui.workoutPatientId || (app.getPatient(ui.patientId) ? ui.patientId : state.patients[0].id);
  ui.workoutPatientId = pid;
  const p = app.getPatient(pid) || state.patients[0];
  const list = app.getWorkouts(p.id);
  const grupos = exerciciosPorGrupo() || {};
  state.customExercises = validCustomExercises(state);
  state.customExercises.forEach(function (exercise) {
    if (!grupos[exercise.grupo]) grupos[exercise.grupo] = [];
    grupos[exercise.grupo].push(exercise);
  });
  const grupoIds = Object.keys(grupos);

  let html = '<div class="section"><div class="row-between" style="margin-bottom:10px"><div><div class="eyebrow">Paciente · Educação Física</div><h2>Treinos</h2></div>' +
    '<button type="button" class="btn btn-sm" data-act="new-workout" data-id="' + app.esc(p.id) + '">' + app.icon('plus') + ' Novo treino</button></div>' +
    '<select id="workout-patient-sel" data-act="switch-workout-patient">' + state.patients.map(function (x) { return '<option value="' + app.esc(x.id) + '"' + (x.id === p.id ? ' selected' : '') + '>' + app.esc(x.name) + '</option>'; }).join('') + '</select></div>';

  html += '<div class="treino-grupos">' + grupoIds.map(function (g) {
    return '<button type="button" class="treino-chip treino-chip-card" data-act="treino-grupo" data-grupo="' + app.esc(g) + '">' + exerciseIllustration(g) + '<span class="treino-chip-name">' + app.esc(g) + '</span><span class="treino-chip-count">' + grupos[g].length + ' exercícios</span></button>';
  }).join('') + '</div>';

  if (!list.length) {
    return html + app.emptyState('Nenhum treino para ' + p.name, 'Crie um treino e adicione exercícios pré-definidos do Guia Delavier.', 'Criar treino', 'new-workout', ' data-id="' + app.esc(p.id) + '"');
  }

  html += '<div class="section">' + list.map(function (w) {
    const tt = app.workoutTotals(w);
    var sessionsFiltro = asObjects(w.sessions).map(function (s) {
      var exs = asObjects(s.exercises).filter(function (ex) {
        if (!ui.treinoGrupoFiltro) return true;
        var f = findExercise(ex);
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
          (s.exercises.length > 1 ? '<div class="small muted ex-reorder-hint">Segure a alça <span aria-hidden="true">⠿</span> e arraste para mudar a ordem.</div>' : '') +
          (s.exercises.length ? '<div class="list treino-ex-list" data-reorder-list data-w="' + app.esc(w.id) + '" data-s="' + app.esc(s.id) + '">' + s.exercises.map(function (ex, exIndex) {
            var f = findExercise(ex);
            var meta = '';
            if (f) meta = '<span class="chip" style="font-size:.7rem">' + app.esc(f.grupo) + '</span>';
            var exName = ex.name || (f ? f.name : 'Exercício');
            return '<div class="treino-ex-card" data-ex-id="' + app.esc(ex.id) + '" style="padding:10px 12px"><div class="exercise-main">' + dragHandleHTML(w.id, s.id, ex, exIndex + 1, s.exercises.length, exName) + exerciseIllustration(f ? f.grupo : '') + '<div class="exercise-details"><div class="ex-head"><div class="item-title">' + app.esc(exName) + '</div>' + meta + '</div>' +
              '<div class="ex-sub">' + app.esc(ex.sets || '3') + ' x ' + app.esc(ex.reps || '10-12') + ' · carga ' + app.esc(ex.load || '—') + ' · descanso ' + app.esc(ex.descanso || ex.rest || '60-90s') + (ex.notes ? ' · ' + app.esc(ex.notes) : '') + '</div></div></div>' +
              '<div class="ex-actions"><button type="button" class="btn btn-sm btn-soft" data-act="edit-exercise" data-w="' + app.esc(w.id) + '" data-s="' + app.esc(s.id) + '" data-e="' + app.esc(ex.id) + '">Editar</button>' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="del-exercise" data-w="' + app.esc(w.id) + '" data-s="' + app.esc(s.id) + '" data-e="' + app.esc(ex.id) + '">Remover</button></div></div>';
          }).join('') + '</div>' : '<div class="small muted">Sem exercícios neste grupo.</div>');
      }).join('')) +
      (w.notes ? '<div class="divider"></div><div class="small muted">' + app.esc(w.notes) + '</div>' : '') +
      '</div>';
  }).join('') + '</div>';
  return html;
}

function openWorkoutExercisesModal(workoutId, initialGroup) {
  if (!window.EXERCICIOS_DELAVIER || !window.exerciciosPorGrupo) { app.toast('Banco de exercícios não carregado.', true); return; }
  const state = app.getState();
  const w = asObjects(state.workouts).find(function (x) { return x.id === workoutId; }); if (!w) return;
  w.sessions = asObjects(w.sessions);
  const grupos = exerciciosPorGrupo() || {};
  state.customExercises = validCustomExercises(state);
  state.customExercises.forEach(function (exercise) {
    if (!grupos[exercise.grupo]) grupos[exercise.grupo] = [];
    grupos[exercise.grupo].push(exercise);
  });
  const grupoIds = Object.keys(grupos);

  let body = '<div class="ex-modal-body stack">';
  body += '<div class="ex-modal-groups"><div class="eyebrow">Exercícios (Guia Delavier)</div>' +
    '<div class="treino-grupos">' + grupoIds.map(function (g) {
      return '<button type="button" class="treino-chip treino-chip-mini" data-act="treino-grupo-sel" data-grupo="' + app.esc(g) + '">' + exerciseIllustration(g) + '<span>' + app.esc(g) + '</span></button>';
    }).join('') + '</div></div>';
  body += '<div class="row-between"><strong id="treino-grupo-titulo"></strong><button type="button" class="btn btn-sm btn-soft" data-act="workout-new-exercise" data-w="' + app.esc(w.id) + '">+ Novo exercício</button></div>' +
    '<div id="treino-grupo-lista"></div>';
  body += '<div class="row" style="gap:8px"><button type="button" class="btn btn-sm btn-soft" data-act="add-session" data-id="' + app.esc(w.id) + '">+ Sessão</button>' +
    '<button type="button" class="btn btn-sm btn-secondary" data-act="close-modal">Concluir</button></div></div>';

  const wrap = app.openModal('Exercícios — ' + w.name, body, '');

  var curGrupo = grupoIds.indexOf(initialGroup) >= 0 ? initialGroup : grupoIds[0];
  function renderGrupo(g) {
    curGrupo = g;
    var title = document.getElementById('treino-grupo-titulo');
    if (title) title.textContent = g;
    var box = document.getElementById('treino-grupo-lista');
    var its = (grupos[g] || []).map(function (e) {
      var ja = false, jaEx = null;
      asObjects(w.sessions).forEach(function (s) { asObjects(s.exercises).forEach(function (ex) { var exercise = findExercise(ex); if (exercise && exercise.id === e.id) { ja = true; jaEx = ex; } }); });
      return '<div class="ex-modal-item" data-act="treino-add-ex" data-id="' + app.esc(e.id) + '" data-w="' + app.esc(w.id) + '">' +
        exerciseIllustration(e.grupo) +
        '<div style="flex:1"><div class="exi-name">' + app.esc(e.name) + (ja ? ' <span class="badge badge-ok">adicionado</span>' : '') + '</div>' +
        '<span class="exi-mus">' + app.esc(e.musculos || 'Grupo ' + e.grupo) + '</span>' +
        '<div class="tiny" style="margin-top:2px;color:var(--dim)">' + app.esc(e.equipamento || 'Sem equipamento') + ' · ' + app.esc(e.series || 3) + 'x' + app.esc(e.reps || '10-12') + ' · descanso ' + app.esc(e.descanso || '60-90s') + '</div></div>' +
        (ja ? '<button type="button" class="btn btn-sm btn-soft" data-act="treino-edit-ex" data-id="' + app.esc(e.id) + '" data-w="' + app.esc(w.id) + '" data-exid="' + app.esc(jaEx.id) + '">Editar séries</button>' : '') +
        '</div>';
    }).join('');
    box.innerHTML = its ? '<div class="ex-modal-list">' + its + '</div>' : '<div class="small muted">Sem exercícios neste grupo.</div>';
    wrap.querySelectorAll('.treino-chip').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.grupo === g ? 'true' : 'false');
    });
  }
  refreshExerciseGroup = function (group) {
    grupos[group] = asObjects(window.EXERCICIOS_DELAVIER).filter(function (exercise) { return exercise.grupo === group; })
      .concat(validCustomExercises(state).filter(function (exercise) { return exercise.grupo === group; }));
    renderGrupo(group);
  };
  renderGrupo(curGrupo);

  wrap.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el) return;
    if (el.dataset.act === 'workout-new-exercise') { openCustomExerciseModal(w.id, curGrupo); return; }
    if (el.dataset.act === 'treino-grupo-sel') { renderGrupo(el.dataset.grupo); return; }
    if (el.dataset.act === 'treino-add-ex') {
      var e = findExerciseById(el.dataset.id);
      if (!e) return;
      w.sessions = asObjects(w.sessions);
      var sess = w.sessions[0];
      if (!sess) { sess = { id: app.uid('ws'), name: 'Sessão 1', exercises: [] }; w.sessions.push(sess); }
      sess.exercises = asObjects(sess.exercises);
      var exists = sess.exercises.find(function (ex) { var exercise = findExercise(ex); return exercise && exercise.id === e.id; });
      if (exists) { app.toast('Já adicionado nesta sessão.'); return; }
      var newex = { id: app.uid('we'), name: e.name, delavierId: e.custom ? '' : e.id, customExerciseId: e.custom ? e.id : '', sets: e.series || 3, reps: e.reps || '10-12', load: e.load || e.carga || '', descanso: e.descanso || '60-90s', notes: e.notes || e.notas || '' };
      sess.exercises.push(newex);
      app.saveState(); app.render(); renderGrupo(curGrupo); app.toast('Exercício adicionado.');
      openEditExerciseModal(w.id, sess.id, newex.id);
      return;
    }
    if (el.dataset.act === 'treino-edit-ex') {
      var sessId = null;
      asObjects(w.sessions).forEach(function (s) { asObjects(s.exercises).forEach(function (ex) { if (ex.id === el.dataset.exid) sessId = s.id; }); });
      openEditExerciseModal(el.dataset.w, sessId, el.dataset.exid);
      return;
    }
  }, true);
}

function openGroupExercisesForPatient(patientId, group) {
  const workouts = app.getWorkouts(patientId);
  if (!workouts.length) {
    app.toast('Crie um treino para adicionar exercícios.', true);
    app.openWorkoutForm(patientId);
    return;
  }
  if (workouts.length === 1) { openWorkoutExercisesModal(workouts[0].id, group); return; }
  const body = '<div class="small muted" style="margin-bottom:10px">Selecione em qual treino deseja abrir a lista de ' + app.esc(group) + '.</div>' +
    '<div class="list">' + workouts.map(function (workout) {
      return '<button type="button" class="list-item" data-act="select-workout-for-group" data-id="' + app.esc(workout.id) + '" data-grupo="' + app.esc(group) + '">' +
        '<span class="item-title">' + app.esc(workout.name) + '</span><span class="small muted">' + app.esc(workout.goal || 'Sem objetivo') + '</span></button>';
    }).join('') + '</div>';
  const wrap = app.openModal('Escolha o treino', body, '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>');
  wrap.addEventListener('click', function (ev) {
    const el = ev.target.closest('[data-act="select-workout-for-group"]');
    if (!el) return;
    ev.stopPropagation();
    app.closeModal(wrap);
    openWorkoutExercisesModal(el.dataset.id, el.dataset.grupo);
  });
}

function openCustomExerciseModal(workoutId, group) {
  const groups = Object.keys(exerciciosPorGrupo());
  (app.getState().customExercises || []).forEach(function (exercise) {
    if (groups.indexOf(exercise.grupo) < 0) groups.push(exercise.grupo);
  });
  if (group && groups.indexOf(group) < 0) groups.push(group);
  const form = '<form id="form-workout-exercise-new" data-form="workout-exercise-new" data-w="' + app.esc(workoutId) + '">' +
    app.fieldHTML('name', 'Nome do exercício *', '', { error: 'Informe o nome do exercício.' }) +
    app.fieldHTML('group', 'Grupo muscular *', group || groups[0], { type: 'select', options: groups, error: 'Selecione um grupo muscular.' }) +
    app.fieldHTML('muscles', 'Músculos trabalhados', '') +
    app.fieldHTML('equipment', 'Equipamento', '') +
    '<div class="grid-2">' + app.fieldHTML('sets', 'Séries', '3') + app.fieldHTML('reps', 'Repetições', '10-12') + '</div>' +
    '<div class="grid-2">' + app.fieldHTML('load', 'Carga inicial', '') + app.fieldHTML('rest', 'Descanso', '60-90s') + '</div>' +
    app.fieldHTML('notes', 'Observações', '', { type: 'textarea' }) + '</form>';
  app.openModal('Novo exercício', form,
    '<button type="button" class="btn btn-secondary" data-act="close-modal">Cancelar</button>' +
    '<button type="submit" form="form-workout-exercise-new" class="btn">Salvar e adicionar</button>');
}

function allExercises() {
  const state = app.getState();
  return asObjects(window.EXERCICIOS_DELAVIER).concat(validCustomExercises(state));
}
function findExerciseById(id) { return allExercises().find(function (exercise) { return exercise.id === id; }); }
function findExercise(workoutExercise) {
  if (!workoutExercise || typeof workoutExercise !== 'object') return null;
  return findExerciseById(workoutExercise.customExerciseId || workoutExercise.delavierId) || null;
}

function openEditExerciseModal(wId, sId, eId) {
  if (!window.EXERCICIOS_DELAVIER) { app.toast('Banco de exercícios não carregado.', true); return; }
  const state = app.getState();
  const w = asObjects(state.workouts).find(function (x) { return x.id === wId; }); if (!w) return;
  const s = sId ? asObjects(w.sessions).find(function (x) { return x.id === sId; }) : null; if (!s) return;
  const ex = asObjects(s.exercises).find(function (x) { return x.id === eId; }); if (!ex) return;
  const f = findExercise(ex);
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

bindExerciseReorder();
return { viewTreino: viewTreino, openWorkoutExercisesModal: openWorkoutExercisesModal, openGroupExercisesForPatient: openGroupExercisesForPatient, openEditExerciseModal: openEditExerciseModal, refreshExerciseGroup: function (group) { if (refreshExerciseGroup) refreshExerciseGroup(group); } };
}

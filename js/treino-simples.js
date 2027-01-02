// ============================================================
// TREINO SIMPLES - Funciona como o Hevy
// Sem prompt, sem enrolação. Exercícios pré-definidos do MoveKit (CC BY 4.0).
// Requer: js/exercicios-movekit.js carregado ANTES deste arquivo.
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
// v39: o banco externo trazia "Puxada na barra em T" em Peitoral, com
// músculos de costas. Corrige em memória (não altera o arquivo do banco):
// nome de puxada/remada ou músculo dorsal/romboides fora de Costas vai
// para Costas. "Barra" sozinho não muda nada (supino com barra é peito).
let exerciseBankNormalized = false;
function normalizeExerciseBank() {
  if (exerciseBankNormalized || !window.EXERCICIOS_MOVEKIT) return;
  exerciseBankNormalized = true;
  const plain = function (v) {
    return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  };
  asObjects(window.EXERCICIOS_MOVEKIT).forEach(function (exercise) {
    const name = plain(exercise.name || exercise.nome || exercise.exerciseName);
    const muscles = plain(exercise.musculos);
    const backName = /puxada|remada|barra em t|levantamento terra/.test(name);
    const backMuscle = /latissimo|grande dorsal|romboides|dorsal/.test(muscles);
    if ((backName || backMuscle) && plain(exercise.grupo) !== 'costas') exercise.grupo = 'Costas';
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

var TOUCH_LITE = !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse) and (min-width: 600px) and (min-height: 600px)').matches); /* v47 Redmi: SVG leve em toque */
function exerciseIllustration(group) {
  // v75: grupos do MoveKit (16) mapeados para o destaque certo; grupo
  // desconhecido cai no corpo neutro, nunca no músculo de outro grupo.
  group = ({ 'Quadríceps': 'Pernas', 'Panturrilhas': 'Panturrilha', 'Core': 'Abdominais' })[group] || group;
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
    'Antebraços': '<path class="muscle-highlight" d="M31.5 41 Q34.5 40 35.8 43 L34.8 50 Q32.5 51 31.2 48 Q30.5 44 31.5 41Z"/><path class="muscle-highlight" d="M64.5 41 Q61.5 40 60.2 43 L61.2 50 Q63.5 51 64.8 48 Q65.5 44 64.5 41Z"/><path class="muscle-line" d="M33.5 43 L33 49 M62.5 43 L63 49"/>',
    'Posteriores de coxa': '<path class="muscle-highlight" d="M40.5 56 Q44 54.5 47 56.5 L46.2 68 Q43.5 69.5 41.5 67 Q40 61 40.5 56Z"/><path class="muscle-highlight" d="M55.5 56 Q52 54.5 49 56.5 L49.8 68 Q52.5 69.5 54.5 67 Q56 61 55.5 56Z"/><path class="muscle-line" d="M43.8 58 L43.6 66 M52.2 58 L52.4 66"/>',
    'Adutores': '<path class="muscle-highlight" d="M45.5 55 Q47.5 55 47.8 59 L47 68 Q45.6 67.5 45.2 63 Q45 58 45.5 55Z"/><path class="muscle-highlight" d="M50.5 55 Q48.5 55 48.2 59 L49 68 Q50.4 67.5 50.8 63 Q51 58 50.5 55Z"/>',
    'Lombar': '<path class="muscle-highlight" d="M43.5 38 Q46.5 37 47.3 41 L47 52 Q44.5 52 43.6 48 Q43 42 43.5 38Z"/><path class="muscle-highlight" d="M52.5 38 Q49.5 37 48.7 41 L49 52 Q51.5 52 52.4 48 Q53 42 52.5 38Z"/><path class="muscle-line" d="M45.4 41 L45.4 50 M50.6 41 L50.6 50"/>',
    'Trapézio': '<path class="muscle-highlight" d="M39 20 Q48 17.5 57 20 L53.5 30 Q48 27.5 42.5 30Z"/><path class="muscle-line" d="M42 22 Q48 20.5 54 22"/>',
    'Pescoço': '<path class="muscle-highlight" d="M44.5 14.5 L51.5 14.5 L52.5 20 Q48 21.5 43.5 20Z"/>',
    'Tibial anterior': '<path class="muscle-highlight" d="M41.5 70 Q44 69.5 44.6 73 L44 82 Q42.4 81.5 41.6 77 Q41.2 72.5 41.5 70Z"/><path class="muscle-highlight" d="M54.5 70 Q52 69.5 51.4 73 L52 82 Q53.6 81.5 54.4 77 Q54.8 72.5 54.5 70Z"/>'
  }[group] || "";
  const back = ({'Peitoral': 'front', 'Costas': 'back', 'Ombros': 'front', 'Bíceps': 'front', 'Tríceps': 'back', 'Pernas': 'front', 'Panturrilha': 'back', 'Glúteos': 'back', 'Abdominais': 'front', 'Antebraços': 'front', 'Posteriores de coxa': 'back', 'Adutores': 'front', 'Lombar': 'back', 'Trapézio': 'back', 'Pescoço': 'front', 'Tibial anterior': 'front'}[group] === "back");
  return '<svg class="exercise-illustration" viewBox="0 0 96 96" role="img" aria-label="Ilustração de ' + app.esc(group) + '">' +
    (TOUCH_LITE ? '' : '<rect class="illustration-backdrop" x="1" y="1" width="94" height="94" rx="22"/><circle class="illustration-ring" cx="48" cy="48" r="41"/>') +
    '<circle class="figure-head" cx="48" cy="11" r="6.5"/>' +
    '<path class="figure-body" d="M42 19 Q48 17 54 19 L58 21 Q63 23 64 28 L66 44 Q66.5 48 63.5 48.5 Q61 49 60.5 45 L59 34 L58 47 Q58 52 55 54 L56 66 L57.5 84 Q57.6 87 54.8 87 Q52.2 87 52 84 L49.5 62 Q48.7 58 48 58 Q47.3 58 46.5 62 L44 84 Q43.8 87 41.2 87 Q38.4 87 38.5 84 L40 66 L41 54 Q38 52 38 47 L37 34 L35.5 45 Q35 49 32.5 48.5 Q29.5 48 30 44 L32 28 Q33 23 38 21Z"/>' +
    (TOUCH_LITE ? '' : (back ? '<path class="figure-detail" d="M48 20 L48 52 M40 24 Q44 28 48 29 Q52 28 56 24"/>' : '<path class="figure-detail" d="M48 30 L48 52 M41 53 Q48 56 55 53"/>')) +
    highlight +
    '</svg>';
}

// Ilustração anatômica detalhada por exercício (v34): frente + costas,
// músculo primário forte, secundários claros, fibras desenhadas.
function muscleRegionsFor(exercise) {
  const t = ((exercise && exercise.musculos) || '').toLowerCase();
  const parts = t.split(',').map(function (s) { return s.trim(); }).filter(Boolean);
  const found = [];
  function add(key, level) { if (!found.some(function (x) { return x.key === key; })) found.push({ key: key, level: level }); }
  parts.forEach(function (p, i) {
    const lv = i === 0 ? 'primary' : 'secondary';
    if (/peitoral/.test(p)) { if (/clavicular/.test(p)) add('pecUpper', lv); else if (/esternocostal/.test(p)) add('pecLower', lv); else { add('pecUpper', lv); add('pecLower', lv); } }
    else if (/delt/.test(p)) { if (/posterior|espinal/.test(p)) add('deltPost', lv); else if (/lateral|acromial/.test(p)) add('deltLat', lv); else if (/anterior|clavicular/.test(p)) add('deltAnt', lv); else { add('deltAnt', lv); add('deltLat', lv); add('deltPost', lv); } if (/acromial e espinal/.test(p)) add('deltPost', lv); if (/clavicular e acromial/.test(p)) add('deltLat', lv); }
    else if (/latíssimo|latissimo/.test(p)) add('lat', lv);
    else if (/redondo maior/.test(p)) add('teresMajor', lv);
    else if (/redondo menor|infra/.test(p)) add('cuff', lv);
    else if (/romboid/.test(p)) add('rhomboid', lv);
    else if (/trapézio superior|elevador/.test(p)) add('trapUpper', lv);
    else if (/trapézio/.test(p)) { add('trapMid', lv); add('trapUpper', 'secondary'); }
    else if (/eretores/.test(p)) add('erectors', lv);
    else if (/tríceps|triceps/.test(p)) { if (/longa/.test(p)) add('triLong', lv); else if (/medial|curta/.test(p)) add('triMed', lv); else { add('triLong', lv); add('triLat', lv); } }
    else if (/braquiorradial/.test(p)) add('brachioradialis', lv);
    else if (/braquial/.test(p) && !/bíceps|biceps/.test(p)) add('brachialis', lv);
    else if (/bíceps|biceps/.test(p)) { add('biceps', lv); if (/braquial/.test(p)) add('brachialis', 'secondary'); }
    else if (/flexor|palmar/.test(p)) add('forearmFlex', lv);
    else if (/extensor/.test(p)) add('forearmExt', lv);
    else if (/quadríceps|quadriceps/.test(p)) { add('rectusFem', lv); add('vastusLat', lv); add('vastusMed', lv); }
    else if (/isquiotibiais/.test(p)) add('hamstrings', lv);
    else if (/adutores/.test(p)) add('adductors', lv);
    else if (/glúteo médio|gluteo medio|tensor/.test(p)) add('gluteMed', lv);
    else if (/glúteo|gluteo/.test(p)) add('gluteMax', lv);
    else if (/gastrocn/.test(p)) add('gastroc', lv);
    else if (/sóleo|soleo/.test(p)) add('soleus', lv);
    else if (/reto abdominal/.test(p)) add('abs', lv);
    else if (/oblíqu|obliqu/.test(p)) add('obliques', lv);
    else if (/^ombros?$/.test(p)) { add('deltAnt', lv); add('deltLat', lv); add('deltPost', 'secondary'); }
    else if (/^costas$/.test(p)) { add('lat', lv); add('trapMid', 'secondary'); add('rhomboid', 'secondary'); }
    else if (/posteriores/.test(p)) add('hamstrings', lv);
    else if (/panturrilhas?/.test(p)) { add('gastroc', lv); add('soleus', 'secondary'); }
    else if (/^lombar$/.test(p)) add('erectors', lv);
    else if (/^antebra/.test(p)) { add('forearmFlex', lv); add('forearmExt', 'secondary'); }
    else if (/tibial/.test(p)) { /* sem região desenhada: não pinta músculo errado */ }
    else if (/pesco/.test(p)) add('trapUpper', lv);
    else if (/core/.test(p)) { add('abs', lv === 'primary' ? 'primary' : 'secondary'); add('obliques', 'secondary'); }
  });
  if (!found.length && exercise && exercise.grupo) {
    const g = { 'Peitoral': ['pecUpper','pecLower'], 'Costas': ['lat','trapMid'], 'Ombros': ['deltAnt','deltLat'], 'Bíceps': ['biceps'], 'Tríceps': ['triLong','triLat'], 'Pernas': ['rectusFem','vastusLat'], 'Quadríceps': ['rectusFem','vastusLat','vastusMed'], 'Panturrilha': ['gastroc'], 'Panturrilhas': ['gastroc','soleus'], 'Glúteos': ['gluteMax'], 'Abdominais': ['abs'], 'Core': ['abs','obliques'], 'Antebraços': ['forearmFlex'], 'Posteriores de coxa': ['hamstrings'], 'Adutores': ['adductors'], 'Lombar': ['erectors'], 'Trapézio': ['trapUpper','trapMid'], 'Pescoço': ['trapUpper'], 'Tibial anterior': [] }[exercise.grupo] || [];
    g.forEach(function (k) { add(k, 'primary'); });
  }
  return found;
}
function muscleIllustration(exercise, big) {
  const regions = muscleRegionsFor(exercise);
  // Corpos frente (cx=34) e costas (cx=86), viewBox 120x132.
  function body(cx, back) {
    return '<ellipse class="anat-head" cx="' + cx + '" cy="10" rx="4.9" ry="6.4"/>' +
      '<path class="anat-body" d="M' + (cx-5) + ' 18 Q' + cx + ' 16 ' + (cx+5) + ' 18 L' + (cx+11) + ' 21 Q' + (cx+15) + ' 23 ' + (cx+15.5) + ' 29 L' + (cx+17) + ' 46 Q' + (cx+17.4) + ' 50 ' + (cx+14.8) + ' 50.4 Q' + (cx+12.6) + ' 50.6 ' + (cx+12.2) + ' 46 L' + (cx+11) + ' 34 L' + (cx+10) + ' 48 Q' + (cx+10) + ' 53 ' + (cx+7) + ' 55 L' + (cx+8) + ' 72 L' + (cx+9.5) + ' 108 Q' + (cx+9.6) + ' 112 ' + (cx+6.8) + ' 112 Q' + (cx+4.2) + ' 112 ' + (cx+4) + ' 108 L' + (cx+1.5) + ' 74 Q' + (cx+0.8) + ' 68 ' + cx + ' 68 Q' + (cx-0.8) + ' 68 ' + (cx-1.5) + ' 74 L' + (cx-4) + ' 108 Q' + (cx-4.2) + ' 112 ' + (cx-6.8) + ' 112 Q' + (cx-9.6) + ' 112 ' + (cx-9.5) + ' 108 L' + (cx-8) + ' 72 L' + (cx-7) + ' 55 Q' + (cx-10) + ' 53 ' + (cx-10) + ' 48 L' + (cx-11) + ' 34 L' + (cx-12.2) + ' 46 Q' + (cx-12.6) + ' 50.6 ' + (cx-14.8) + ' 50.4 Q' + (cx-17.4) + ' 50 ' + (cx-17) + ' 46 L' + (cx-15.5) + ' 29 Q' + (cx-15) + ' 23 ' + (cx-11) + ' 21Z"/>' +
      (back ? '<path class="anat-detail" d="M' + cx + ' 19 L' + cx + ' 54 M' + (cx-8) + ' 24 Q' + (cx-4) + ' 28 ' + cx + ' 29 Q' + (cx+4) + ' 28 ' + (cx+8) + ' 24"/>' : '<path class="anat-detail" d="M' + cx + ' 31 L' + cx + ' 54 M' + (cx-7) + ' 55 Q' + cx + ' 58 ' + (cx+7) + ' 55"/>');
  }
  // Regiões: [lado, caminho relativo a cx=0, fibras]
  const R = {
    pecUpper: ['f', 'M-9.5 23 Q-5 21 -0.6 22 L-0.6 27.5 Q-5 28 -8.6 26.4 Q-9.8 24.6 -9.5 23Z M9.5 23 Q5 21 0.6 22 L0.6 27.5 Q5 28 8.6 26.4 Q9.8 24.6 9.5 23Z', 'M-8.5 24.5 Q-5 23.4 -1.5 23.8 M8.5 24.5 Q5 23.4 1.5 23.8'],
    pecLower: ['f', 'M-8.6 27 Q-4.5 28.4 -0.6 28 L-0.6 33.5 Q-4.5 34.6 -7.8 32.6 Q-9 29.8 -8.6 27Z M8.6 27 Q4.5 28.4 0.6 28 L0.6 33.5 Q4.5 34.6 7.8 32.6 Q9 29.8 8.6 27Z', 'M-7.8 29.5 Q-4.5 31 -1.5 30.8 M7.8 29.5 Q4.5 31 1.5 30.8'],
    deltAnt: ['f', 'M-10.5 20.5 Q-13.5 22 -13.6 27 Q-13.4 31 -10.8 31.4 Q-8.8 30 -8.6 25.5 Q-8.7 21.8 -10.5 20.5Z M10.5 20.5 Q13.5 22 13.6 27 Q13.4 31 10.8 31.4 Q8.8 30 8.6 25.5 Q8.7 21.8 10.5 20.5Z', 'M-11.8 23 Q-12.4 27 -11.4 30 M11.8 23 Q12.4 27 11.4 30'],
    deltLat: ['f', 'M-13.8 22.5 Q-15.8 25 -15.4 30 Q-15 34 -12.4 34.4 Q-11 31 -11.2 26 Q-11.4 23 -13.8 22.5Z M13.8 22.5 Q15.8 25 15.4 30 Q15 34 12.4 34.4 Q11 31 11.2 26 Q11.4 23 13.8 22.5Z', 'M-14.2 25 Q-14.6 29 -13.4 33 M14.2 25 Q14.6 29 13.4 33'],
    deltPost: ['b', 'M-10.5 20.5 Q-14 22 -14.2 27.5 Q-13.8 32 -10.8 32 Q-8.8 30 -8.8 25 Q-9 21.8 -10.5 20.5Z M10.5 20.5 Q14 22 14.2 27.5 Q13.8 32 10.8 32 Q8.8 30 8.8 25 Q9 21.8 10.5 20.5Z', 'M-12 23 Q-12.8 27 -11.6 31 M12 23 Q12.8 27 11.6 31'],
    biceps: ['f', 'M-13.2 31 Q-15.4 32.5 -15 38 Q-14.6 43 -12.2 43.6 Q-10.6 42 -10.8 36 Q-11 32 -13.2 31Z M13.2 31 Q15.4 32.5 15 38 Q14.6 43 12.2 43.6 Q10.6 42 10.8 36 Q11 32 13.2 31Z', 'M-13.4 33.5 Q-13.8 38 -12.8 42 M13.4 33.5 Q13.8 38 12.8 42'],
    brachialis: ['f', 'M-15 38.5 Q-13.8 38 -13.2 41 Q-13.4 44 -14.8 44.4 Q-15.6 41.5 -15 38.5Z M15 38.5 Q13.8 38 13.2 41 Q13.4 44 14.8 44.4 Q15.6 41.5 15 38.5Z', ''],
    brachioradialis: ['f', 'M-14.6 43 Q-12.8 42.6 -12.4 46 L-13.6 52 Q-15.2 51.6 -15.4 47.5 Q-15.3 44.6 -14.6 43Z M14.6 43 Q12.8 42.6 12.4 46 L13.6 52 Q15.2 51.6 15.4 47.5 Q15.3 44.6 14.6 43Z', 'M-14 45 L-14.2 50 M14 45 L14.2 50'],
    forearmFlex: ['f', 'M-13.8 44 Q-11.8 44 -11.6 48 L-12.6 53 Q-14.4 52.6 -14.6 48.5 Q-14.5 45.6 -13.8 44Z M13.8 44 Q11.8 44 11.6 48 L12.6 53 Q14.4 52.6 14.6 48.5 Q14.5 45.6 13.8 44Z', 'M-13 46 L-13.2 51 M13 46 L13.2 51'],
    forearmExt: ['b', 'M-13.8 44 Q-11.8 44 -11.6 48 L-12.6 53 Q-14.4 52.6 -14.6 48.5 Q-14.5 45.6 -13.8 44Z M13.8 44 Q11.8 44 11.6 48 L12.6 53 Q14.4 52.6 14.6 48.5 Q14.5 45.6 13.8 44Z', 'M-13 46 L-13.2 51 M13 46 L13.2 51'],
    triLong: ['b', 'M-12.8 30.5 Q-10.6 30.4 -10.4 36 L-11 43 Q-13 43.4 -13.8 39 Q-14 33 -12.8 30.5Z M12.8 30.5 Q10.6 30.4 10.4 36 L11 43 Q13 43.4 13.8 39 Q14 33 12.8 30.5Z', 'M-11.8 33 Q-11.6 38 -12 42 M11.8 33 Q11.6 38 12 42'],
    triLat: ['b', 'M-14.8 31.5 Q-13.4 31.2 -13.2 36 L-13.8 42 Q-15.4 41.6 -15.6 37 Q-15.6 33 -14.8 31.5Z M14.8 31.5 Q13.4 31.2 13.2 36 L13.8 42 Q15.4 41.6 15.6 37 Q15.6 33 14.8 31.5Z', 'M-14.4 34 Q-14.4 38 -14.2 41 M14.4 34 Q14.4 38 14.2 41'],
    triMed: ['b', 'M-13.4 40 Q-11.8 39.6 -11.4 42.4 Q-12 45 -13.6 44.8 Q-14.4 42.4 -13.4 40Z M13.4 40 Q11.8 39.6 11.4 42.4 Q12 45 13.6 44.8 Q14.4 42.4 13.4 40Z', ''],
    lat: ['b', 'M-9.8 29 Q-5 27.6 -1.2 30.5 L-2.2 47 Q-6.5 45 -9.2 39 Q-10.4 33 -9.8 29Z M9.8 29 Q5 27.6 1.2 30.5 L2.2 47 Q6.5 45 9.2 39 Q10.4 33 9.8 29Z', 'M-8 33 Q-6 38 -4.6 44 M8 33 Q6 38 4.6 44'],
    teresMajor: ['b', 'M-9.6 26.5 Q-6.5 25.6 -4.4 28 Q-6 30.4 -9 30 Q-10.2 28.4 -9.6 26.5Z M9.6 26.5 Q6.5 25.6 4.4 28 Q6 30.4 9 30 Q10.2 28.4 9.6 26.5Z', ''],
    cuff: ['b', 'M-8.8 24.5 Q-5.5 23.8 -3.8 26 Q-5.2 28 -8.2 27.6 Q-9.4 26.2 -8.8 24.5Z M8.8 24.5 Q5.5 23.8 3.8 26 Q5.2 28 8.2 27.6 Q9.4 26.2 8.8 24.5Z', ''],
    rhomboid: ['b', 'M-4.6 26 Q-1 25 -0.4 28 L-0.4 35 Q-3 34.6 -4.8 32 Q-5.4 28.6 -4.6 26Z M4.6 26 Q1 25 0.4 28 L0.4 35 Q3 34.6 4.8 32 Q5.4 28.6 4.6 26Z', 'M-3.8 28 L-1.2 33 M3.8 28 L1.2 33'],
    trapUpper: ['b', 'M-7.5 19.5 Q0 17.4 7.5 19.5 L5.5 24.5 Q0 22.6 -5.5 24.5Z', 'M-5 20.6 Q0 19.2 5 20.6'],
    trapMid: ['b', 'M-8.5 24 Q0 21.8 8.5 24 L4 33 Q0 31.4 -4 33Z', 'M-6 26 Q0 24.4 6 26'],
    erectors: ['b', 'M-3.4 38 Q-0.8 37.4 -0.5 42 L-0.8 54 Q-3 54 -3.8 49 Q-4 42 -3.4 38Z M3.4 38 Q0.8 37.4 0.5 42 L0.8 54 Q3 54 3.8 49 Q4 42 3.4 38Z', 'M-2 41 L-2 52 M2 41 L2 52'],
    abs: ['f', 'M-4.8 36 h4.2 v4.4 h-4.2Z M0.6 36 h4.2 v4.4 h-4.2Z M-4.8 41.4 h4.2 v4.4 h-4.2Z M0.6 41.4 h4.2 v4.4 h-4.2Z M-4.8 46.8 h4.2 v4.4 h-4.2Z M0.6 46.8 h4.2 v4.4 h-4.2Z', ''],
    obliques: ['f', 'M-9.4 35 Q-6.8 37 -6.2 44 L-6.8 52 L-9.6 51 Q-10.4 42 -9.4 35Z M9.4 35 Q6.8 37 6.2 44 L6.8 52 L9.6 51 Q10.4 42 9.4 35Z', 'M-8.6 39 L-7.2 49 M8.6 39 L7.2 49'],
    rectusFem: ['f', 'M-5.6 57 Q-2.8 56 -1.6 59 L-2.2 74 Q-4.4 75.4 -5.8 72.6 Q-6.6 64 -5.6 57Z M5.6 57 Q2.8 56 1.6 59 L2.2 74 Q4.4 75.4 5.8 72.6 Q6.6 64 5.6 57Z', 'M-3.8 60 L-3.6 72 M3.8 60 L3.6 72'],
    vastusLat: ['f', 'M-9 57.5 Q-6.4 56.4 -5.8 60 L-6.4 73 Q-8.8 73.4 -9.4 69 Q-9.6 62 -9 57.5Z M9 57.5 Q6.4 56.4 5.8 60 L6.4 73 Q8.8 73.4 9.4 69 Q9.6 62 9 57.5Z', 'M-7.8 60 L-7.6 71 M7.8 60 L7.6 71'],
    vastusMed: ['f', 'M-2.4 70 Q-0.8 69.6 -0.6 73 Q-1.2 76.4 -3 75.8 Q-3.8 73 -2.4 70Z M2.4 70 Q0.8 69.6 0.6 73 Q1.2 76.4 3 75.8 Q3.8 73 2.4 70Z', ''],
    adductors: ['f', 'M-2.2 57 Q-0.6 57.4 -0.5 63 L-1.4 72 Q-3 71 -3 64 Q-2.9 59 -2.2 57Z M2.2 57 Q0.6 57.4 0.5 63 L1.4 72 Q3 71 3 64 Q2.9 59 2.2 57Z', 'M-1.6 60 L-1.8 70 M1.6 60 L1.8 70'],
    hamstrings: ['b', 'M-8.6 58 Q-4.5 56.6 -1.8 59 L-2.4 74 Q-6 75 -8.2 71.6 Q-9.4 64 -8.6 58Z M8.6 58 Q4.5 56.6 1.8 59 L2.4 74 Q6 75 8.2 71.6 Q9.4 64 8.6 58Z', 'M-5.4 60 L-5 72 M5.4 60 L5 72'],
    gluteMax: ['b', 'M-9.2 48 Q-4.8 45.8 -0.7 47.4 L-0.7 57 Q-4.8 59.2 -8.2 56.4 Q-10 52 -9.2 48Z M9.2 48 Q4.8 45.8 0.7 47.4 L0.7 57 Q4.8 59.2 8.2 56.4 Q10 52 9.2 48Z', 'M-8 53.5 Q-4.6 55.6 -1.6 54.8 M8 53.5 Q4.6 55.6 1.6 54.8'],
    gluteMed: ['b', 'M-10 47.5 Q-7.4 45.8 -5.8 48 L-6.6 54 Q-9.4 54.4 -10.2 51 Q-10.4 49 -10 47.5Z M10 47.5 Q7.4 45.8 5.8 48 L6.6 54 Q9.4 54.4 10.2 51 Q10.4 49 10 47.5Z', ''],
    gastroc: ['b', 'M-8.4 78 Q-4.8 76.4 -2.6 79.6 Q-3 86 -5 90.6 Q-7.6 90 -8.4 85 Q-8.8 81 -8.4 78Z M8.4 78 Q4.8 76.4 2.6 79.6 Q3 86 5 90.6 Q7.6 90 8.4 85 Q8.8 81 8.4 78Z', 'M-5.6 80 L-5.4 89 M5.6 80 L5.4 89'],
    soleus: ['b', 'M-7.6 90 Q-4.8 89 -3.4 92 L-4.2 100 Q-6.8 99.6 -7.6 95.6 Q-8 92.6 -7.6 90Z M7.6 90 Q4.8 89 3.4 92 L4.2 100 Q6.8 99.6 7.6 95.6 Q8 92.6 7.6 90Z', 'M-5.4 92 L-5.2 99 M5.4 92 L5.2 99']
  };
  let shapes = '';
  regions.forEach(function (r) {
    const def = R[r.key]; if (!def) return;
    const cx = def[0] === 'b' ? 86 : 34;
    shapes += '<g transform="translate(' + cx + ' 6) scale(1.32 0.96)"><path class="muscle-' + r.level + '" d="' + def[1] + '"/>' + (def[2] ? '<path class="muscle-fiber" d="' + def[2] + '"/>' : '') + '</g>';
  });
  const label = exercise ? (exercise.name || exercise.grupo || 'Exercício') : 'Exercício';
  return '<svg class="exercise-illustration anat' + (big ? ' anat-big' : '') + '" viewBox="0 0 120 132" role="img" aria-label="Músculos trabalhados: ' + app.esc((exercise && exercise.musculos) || label) + '">' +
    '<rect class="illustration-backdrop" x="1" y="1" width="118" height="130" rx="20"/>' +
     '<g transform="translate(34 6) scale(1.32 0.96) translate(-34 0)">' + body(34, false) + '</g><g transform="translate(86 6) scale(1.32 0.96) translate(-86 0)">' + body(86, true) + '</g>' + shapes +
    '<text class="anat-label" x="34" y="127" text-anchor="middle">FRENTE</text><text class="anat-label" x="86" y="127" text-anchor="middle">COSTAS</text></svg>';
}

// Ilustração de execução (v35): posição inicial -> final, por padrão de movimento.
function executionPatternFor(exercise) {
  // v75: pose de execução SÓ para movimentos exatos da lista abaixo
  // (id do MoveKit ou nome exato de exercício antigo/customizado).
  // Sem casamento, retorna null e a tela mostra músculo/equipamento —
  // nunca a pose de outro exercício. Antes, o fallback era 'curl' e a
  // maioria dos 697 exercícios caía em rosca de bíceps.
  const id = String((exercise && exercise.id) || '');
  const byId = {
    'mk_barbell-bench-press': 'benchPress', 'mk_dumbbell-bench-press': 'benchPress',
    'mk_machine-pulldown': 'pulldown',
    'mk_barbell-bent-over-row-overhand': 'row', 'mk_underhand-barbell-row': 'row',
    'mk_dumbbell-neutral-grip-bent-over-row': 'row', 'mk_dumbbell-row-bilateral': 'row',
    'mk_barbell-deadlift': 'deadlift',
    'mk_barbell-squat': 'squat',
    'mk_machine-leg-press': 'legPress',
    'mk_barbell-overhead-press': 'shoulderPress', 'mk_standing-dumbbell-overhead-press': 'shoulderPress',
    'mk_dumbbell-lateral-raise': 'lateralRaise',
    'mk_dumbbell-curl': 'curl', 'mk_barbell-curl': 'curl',
    'mk_cable-rope-pushdown': 'pushdown', 'mk_cable-bar-pushdown': 'pushdown',
    'mk_dumbbell-tricep-kickback': 'kickback',
    'mk_cable-kickback': 'hipExt',
    'mk_seated-calf-raise': 'calfSeat', 'mk_calf-raise-seated': 'calfSeat',
    'mk_crunches': 'crunch'
  };
  if (byId[id]) return byId[id];
  const name = String((exercise && exercise.name) || '').trim().toLowerCase();
  const byName = {
    'supino reto com barra': 'benchPress', 'supino reto com halteres': 'benchPress',
    'puxada frontal na polia': 'pulldown', 'puxada vertical': 'pulldown',
    'remada curvada com barra': 'row', 'remada curvada com halteres': 'row',
    'levantamento terra com barra': 'deadlift', 'levantamento terra': 'deadlift',
    'agachamento livre com barra': 'squat', 'agachamento com barra': 'squat',
    'leg press 45°': 'legPress', 'leg press': 'legPress',
    'desenvolvimento com barra em pé': 'shoulderPress', 'desenvolvimento com halteres em pé': 'shoulderPress',
    'elevação lateral com halteres': 'lateralRaise',
    'rosca direta': 'curl', 'rosca de bíceps com halteres': 'curl',
    'tríceps corda': 'pushdown', 'tríceps pulley com barra reta': 'pushdown', 'tríceps na polia': 'pushdown',
    'tríceps coice com halteres': 'kickback',
    'coice na polia': 'hipExt',
    'panturrilha sentado com halter': 'calfSeat', 'panturrilha sentado na máquina': 'calfSeat',
    'abdominal supra': 'crunch'
  };
  return byName[name] || null;
}
function exerciseTileIllustration(exercise, mini) {
  // Visual honesto sem pose: músculo do grupo + equipamento, sem fingir execução.
  const grupo = (exercise && exercise.grupo) || '';
  const equip = String((exercise && exercise.equipamento) || '').split(',')[0].trim();
  const label = [grupo, equip].filter(Boolean).join(' · ');
  return '<svg class="execution-illustration exercise-tile' + (mini ? ' execution-illustration-mini' : '') + '" viewBox="0 0 212 108" role="img" aria-label="' + app.esc(label || 'Exercício') + '">' +
    '<rect class="illustration-backdrop" x="1" y="1" width="210" height="106" rx="18"/>' +
    '<g transform="translate(14 6) scale(0.96)">' + exerciseIllustration(grupo).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '') + '</g>' +
    '<text class="anat-label exercise-tile-label" x="150" y="50" text-anchor="middle">' + app.esc((grupo || 'EXERCÍCIO').toUpperCase()) + '</text>' +
    (equip ? '<text class="anat-label exercise-tile-equip" x="150" y="66" text-anchor="middle">' + app.esc(equip.toUpperCase()) + '</text>' : '') +
    '</svg>';
}
// Pose: [cabeça, ombro, quadril, cotovelo, mão, joelho, pé]
const EXEC_POSES = {
  benchPress: { equip: 'benchBar', cue: 'Desça a barra até o peito com cotovelos a ~45° e empurre até estender.', a: [[30,56],[39,58],[63,60],[40,47],[40,35],[79,68],[81,88]], b: [[30,56],[39,58],[63,60],[32,63],[42,51],[79,68],[81,88]] },
  fly: { equip: 'benchDb', cue: 'Abra os braços em arco com cotovelo levemente flexionado e feche sobre o peito.', a: [[30,56],[39,58],[63,60],[40,47],[40,35],[79,68],[81,88]], b: [[30,56],[39,58],[63,60],[29,53],[22,62],[79,68],[81,88]] },
  pulldown: { equip: 'cableHigh', cue: 'Puxe a barra até a altura do queixo, peito aberto, sem balançar o tronco.', a: [[50,24],[50,34],[50,58],[40,23],[45,12],[63,62],[63,88]], b: [[50,24],[50,34],[50,58],[37,43],[49,35],[63,62],[63,88]] },
  row: { equip: 'db', cue: 'Tronco inclinado e coluna neutra: puxe levando o cotovelo para trás.', a: [[30,34],[38,40],[58,50],[37,55],[36,68],[62,70],[64,90]], b: [[30,34],[38,40],[58,50],[57,43],[49,55],[62,70],[64,90]] },
  deadlift: { equip: 'bar', cue: 'Quadril para trás, barra perto das pernas; suba empurrando o chão.', a: [[28,38],[37,44],[57,52],[38,62],[39,79],[59,72],[61,90]], b: [[52,20],[52,30],[52,54],[52,44],[52,60],[53,72],[53,90]] },
  pullover: { equip: 'cableHigh', cue: 'Braços quase estendidos: traga a barra em arco até as coxas.', a: [[44,22],[48,32],[54,56],[40,24],[30,17],[56,72],[57,90]], b: [[44,22],[48,32],[54,56],[46,48],[43,63],[56,72],[57,90]] },
  shoulderPress: { equip: 'db', cue: 'Empurre acima da cabeça até estender, sem arquear a lombar.', a: [[52,22],[52,32],[52,56],[39,45],[38,33],[53,72],[53,90]], b: [[52,22],[52,32],[52,56],[51,21],[51,10],[53,72],[53,90]] },
  lateralRaise: { equip: 'db', cue: 'Eleve até a altura dos ombros, cotovelo levemente flexionado.', a: [[52,22],[52,32],[52,56],[47,46],[45,61],[53,72],[53,90]], b: [[52,22],[52,32],[52,56],[38,33],[25,31],[53,72],[53,90]] },
  frontRaise: { equip: 'db', cue: 'Eleve à frente até a altura dos ombros, sem embalo.', a: [[52,22],[52,32],[52,56],[48,47],[47,62],[53,72],[53,90]], b: [[52,22],[52,32],[52,56],[40,36],[29,33],[53,72],[53,90]] },
  rearDelt: { equip: 'db', cue: 'Tronco inclinado: abra os braços para os lados apertando as omoplatas.', a: [[30,34],[38,40],[58,50],[37,55],[36,68],[62,70],[64,90]], b: [[30,34],[38,40],[58,50],[30,42],[20,47],[62,70],[64,90]] },
  shrug: { equip: 'db', cue: 'Eleve os ombros em direção às orelhas e desça devagar.', a: [[52,24],[52,35],[52,57],[48,48],[47,63],[53,73],[53,90]], b: [[52,22],[52,29],[52,57],[48,43],[47,57],[53,73],[53,90]] },
  curl: { equip: 'db', cue: 'Cotovelo fixo ao lado do tronco: flexione sem balançar.', a: [[52,22],[52,32],[52,56],[49,47],[48,62],[53,72],[53,90]], b: [[52,22],[52,32],[52,56],[49,47],[41,36],[53,72],[53,90]] },
  pushdown: { equip: 'cableHigh', cue: 'Cotovelo colado ao tronco: estenda até travar embaixo.', a: [[52,22],[52,32],[52,56],[47,44],[41,35],[53,72],[53,90]], b: [[52,22],[52,32],[52,56],[47,45],[47,62],[53,72],[53,90]] },
  skullcrusher: { equip: 'benchBar', cue: 'Cotovelos apontando para cima: desça até perto da testa e estenda.', a: [[30,56],[39,58],[63,60],[39,47],[39,35],[79,68],[81,88]], b: [[30,56],[39,58],[63,60],[39,48],[28,42],[79,68],[81,88]] },
  overheadExt: { equip: 'db', cue: 'Cotovelos fechados ao lado da cabeça: desça atrás e estenda.', a: [[52,24],[52,34],[52,58],[45,24],[46,12],[53,73],[53,90]], b: [[52,24],[52,34],[52,58],[45,25],[35,31],[53,73],[53,90]] },
  kickback: { equip: 'db', cue: 'Braço paralelo ao tronco: estenda o antebraço para trás.', a: [[30,34],[38,40],[58,50],[45,48],[40,60],[62,70],[64,90]], b: [[30,34],[38,40],[58,50],[45,48],[61,46],[62,70],[64,90]] },
  dip: { equip: 'dip', cue: 'Desça flexionando os cotovelos até ~90° e empurre de volta.', a: [[50,16],[50,26],[50,50],[46,40],[45,54],[52,68],[44,82]], b: [[50,26],[50,36],[50,60],[38,44],[45,54],[52,76],[44,88]] },
  squat: { equip: 'barBack', cue: 'Quadril para trás e para baixo, joelhos na direção dos pés; suba empurrando o chão.', a: [[52,20],[52,30],[52,54],[44,40],[45,52],[53,72],[53,90]], b: [[40,30],[44,40],[62,58],[37,50],[38,62],[48,72],[50,90]] },
  legPress: { equip: 'machine', cue: 'Empurre a plataforma até quase estender, sem travar os joelhos.', a: [[28,34],[34,44],[48,60],[40,56],[44,66],[58,48],[76,42]], b: [[28,34],[34,44],[48,60],[40,56],[44,66],[66,52],[82,46]] },
  legCurl: { equip: 'bench', cue: 'Flexione os joelhos levando os calcanhares aos glúteos.', a: [[24,52],[32,56],[56,58],[36,66],[34,76],[74,60],[90,62]], b: [[24,52],[32,56],[56,58],[36,66],[34,76],[74,60],[62,42]] },
  hipExt: { equip: 'none', cue: 'Eleve a perna para trás apertando o glúteo, sem arquear a lombar.', a: [[30,44],[38,50],[56,52],[40,66],[38,80],[58,72],[58,90]], b: [[30,44],[38,50],[56,52],[40,66],[38,80],[74,46],[90,40]] },
  calfStand: { equip: 'step', cue: 'Suba na ponta dos pés o mais alto que der e desça devagar.', a: [[52,20],[52,30],[52,54],[48,44],[47,59],[53,72],[53,88]], b: [[52,16],[52,26],[52,50],[48,40],[47,55],[53,68],[50,84]] },
  calfSeat: { equip: 'bench', cue: 'Eleve os calcanhares com os joelhos flexionados e pause no topo.', a: [[46,24],[46,34],[48,56],[42,48],[44,58],[64,60],[64,86]], b: [[46,24],[46,34],[48,56],[42,48],[44,58],[64,60],[60,82]] },
  abduction: { equip: 'cableLow', cue: 'Afaste a perna para o lado sem inclinar o tronco.', a: [[52,20],[52,30],[52,54],[48,44],[47,59],[53,72],[53,90]], b: [[52,20],[52,30],[52,54],[48,44],[47,59],[68,66],[84,74]] },
  adduction: { equip: 'cableLow', cue: 'Traga a perna para dentro cruzando a linha do corpo.', a: [[52,20],[52,30],[52,54],[48,44],[47,59],[70,68],[86,78]], b: [[52,20],[52,30],[52,54],[48,44],[47,59],[50,72],[46,90]] },
  crunch: { equip: 'none', cue: 'Enrole o tronco tirando as omoplatas do chão, sem puxar o pescoço.', a: [[26,72],[34,74],[56,76],[38,66],[32,60],[72,62],[74,84]], b: [[32,58],[40,64],[56,76],[42,56],[37,49],[72,62],[74,84]] },
  goodMorning: { equip: 'barBack', cue: 'Quadril para trás com coluna neutra até sentir o posterior; volte apertando o glúteo.', a: [[52,20],[52,30],[52,54],[44,40],[45,52],[53,72],[53,90]], b: [[28,36],[37,42],[58,52],[40,54],[41,67],[60,72],[61,90]] },
  rotation: { equip: 'stick', cue: 'Gire o tronco de um lado ao outro com o quadril firme.', a: [[52,20],[52,30],[52,54],[40,34],[30,30],[47,72],[46,90]], b: [[52,20],[52,30],[52,54],[64,34],[74,30],[57,72],[58,90]] },
  wristCurl: { equip: 'benchBar', cue: 'Antebraço apoiado: flexione só o punho, devagar.', a: [[44,30],[46,40],[50,62],[40,56],[34,66],[56,74],[57,90]], b: [[44,30],[46,40],[50,62],[40,56],[34,52],[56,74],[57,90]] },
  wristExt: { equip: 'benchBar', cue: 'Antebraço apoiado: estenda só o punho, devagar.', a: [[44,30],[46,40],[50,62],[40,56],[34,52],[56,74],[57,90]], b: [[44,30],[46,40],[50,62],[40,56],[34,66],[56,74],[57,90]] }
};
function execFigure(pose, equip, ox, lite) {
  const P = pose.map(function (p) { return [p[0] + ox, p[1]]; });
  const head = P[0], S = P[1], H = P[2], E = P[3], W = P[4], K = P[5], A = P[6];
  function line(a, b, cls) { return '<line class="' + cls + '" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '"/>'; }
  let s = '';
  if (equip === 'bench' || equip === 'benchBar' || equip === 'benchDb') s += '<rect class="exec-equip-fill" x="' + (ox + 16) + '" y="64" width="58" height="5" rx="2"/><line class="exec-equip" x1="' + (ox + 22) + '" y1="69" x2="' + (ox + 22) + '" y2="90"/><line class="exec-equip" x1="' + (ox + 68) + '" y1="69" x2="' + (ox + 68) + '" y2="90"/>';
  if (equip === 'dip') s += '<rect class="exec-equip-fill" x="' + (ox + 30) + '" y="54" width="10" height="36" rx="2"/><rect class="exec-equip-fill" x="' + (ox + 62) + '" y="54" width="10" height="36" rx="2"/>';
  if (equip === 'machine') s += '<rect class="exec-equip-fill" x="' + (ox + 78) + '" y="26" width="7" height="48" rx="3" transform="rotate(14 ' + (ox + 81) + ' 50)"/><rect class="exec-equip-fill" x="' + (ox + 18) + '" y="58" width="34" height="6" rx="3"/>';
  if (equip === 'step') s += '<rect class="exec-equip-fill" x="' + (ox + 38) + '" y="88" width="30" height="5" rx="2"/>';
  if (equip === 'cableHigh') s += '<circle class="exec-pulley" cx="' + (ox + 52) + '" cy="7" r="3.4"/><line class="exec-cable" x1="' + (ox + 52) + '" y1="7" x2="' + W[0] + '" y2="' + W[1] + '"/>';
  if (equip === 'cableLow') s += '<circle class="exec-pulley" cx="' + (ox + 90) + '" cy="86" r="3.4"/><line class="exec-cable" x1="' + (ox + 90) + '" y1="86" x2="' + A[0] + '" y2="' + A[1] + '"/>';
  // membros distantes (mais claros)
  const off = function (p) { return [p[0] + 5, p[1] + 1]; };
  if (!lite) s += line(off(S), off(E), 'exec-limb-far') + line(off(E), off(W), 'exec-limb-far') + line(off(H), off(K), 'exec-limb-far') + line(off(K), off(A), 'exec-limb-far');
  s += line(S, H, 'exec-torso') + line(H, K, 'exec-limb') + line(K, A, 'exec-limb') + line(S, E, 'exec-limb') + line(E, W, 'exec-limb');
  s += '<circle class="exec-head" cx="' + head[0] + '" cy="' + head[1] + '" r="6"/>';
  if (equip === 'bar' || equip === 'benchBar') s += '<line class="exec-bar" x1="' + (W[0] - 13) + '" y1="' + W[1] + '" x2="' + (W[0] + 13) + '" y2="' + W[1] + '"/><rect class="exec-plate" x="' + (W[0] - 16) + '" y="' + (W[1] - 7) + '" width="4" height="14" rx="1.6"/><rect class="exec-plate" x="' + (W[0] + 12) + '" y="' + (W[1] - 7) + '" width="4" height="14" rx="1.6"/>';
  if (equip === 'barBack') s += '<line class="exec-bar" x1="' + (S[0] - 14) + '" y1="' + (S[1] - 2) + '" x2="' + (S[0] + 14) + '" y2="' + (S[1] - 2) + '"/><rect class="exec-plate" x="' + (S[0] - 17) + '" y="' + (S[1] - 9) + '" width="4" height="14" rx="1.6"/><rect class="exec-plate" x="' + (S[0] + 13) + '" y="' + (S[1] - 9) + '" width="4" height="14" rx="1.6"/>';
  if (equip === 'db' || equip === 'benchDb') s += '<line class="exec-bar" x1="' + (W[0] - 6) + '" y1="' + W[1] + '" x2="' + (W[0] + 6) + '" y2="' + W[1] + '"/><rect class="exec-plate" x="' + (W[0] - 8.5) + '" y="' + (W[1] - 5) + '" width="3.4" height="10" rx="1.4"/><rect class="exec-plate" x="' + (W[0] + 5.1) + '" y="' + (W[1] - 5) + '" width="3.4" height="10" rx="1.4"/>';
  if (equip === 'stick') s += '<line class="exec-bar" x1="' + (S[0] - 24) + '" y1="' + (S[1] - 3) + '" x2="' + (S[0] + 24) + '" y2="' + (S[1] - 3) + '"/>';
  return s;
}

// v80: ilustrações só para pares conferidos nome inglês + músculo +
// equipamento: RepDB 375 + Workout Guide 34 + wger 11 = 420/697.
// Búlgaro peso corporal saiu do RepDB: a imagem tem halteres (só a
// variante com halteres mantém o par). Arte Workout Guide é branca/
// transparente: painel escuro obrigatório, senão vira quadro branco. Sem par, fica o SVG
// honesto músculo/equipamento — nunca imagem de outro exercício.
// Licença RepDB free: uso dentro do app com crédito visível; imagens
// servidas pelo CDN deles (exercise-dataset.com), nenhuma cópia crua
// neste repositório público. Valor "id" = par start/peak; "id:main" =
// pose única (isometria/alongamento).
var REPDB_MAP = {'mk_90-90-hip-switches':'90-90-switch','mk_abdominals-stretch-variation-one':'cobra-stretch:main','mk_adductor-groin-stretch':'seated-straddle-stretch:main','mk_alternating-hammer-curl':'hammer-curl','mk_arc-trainer':'elliptical-trainer:main','mk_archer-push-up':'archer-push-ups','mk_arnold-press':'arnold-press','mk_assault-bike':'air-bike:main','mk_back-extension':'back-extension','mk_band-assisted-pull-up':'band-assisted-pull-ups','mk_band-external-rotation':'band-shoulder-external-rotation','mk_band-glute-bridge':'banded-glute-bridge','mk_band-good-morning':'banded-good-morning','mk_band-hip-abduction':'banded-standing-hip-abduction','mk_band-overhead-press':'banded-overhead-press','mk_band-pull-through':'band-pull-through','mk_band-romanian-deadlift':'banded-romanian-deadlift','mk_band-row':'banded-standing-row','mk_band-squat':'banded-squat','mk_banded-clamshell':'banded-clamshell','mk_barbell-behind-the-back-30-degree-shrug':'behind-the-back-barbell-shrug','mk_barbell-bench-press':'bench-press','mk_barbell-bent-over-row':'barbell-row','mk_barbell-bent-over-row-overhand':'barbell-row','mk_barbell-box-squats':'barbell-box-squat','mk_barbell-bulgarian-split-squat':'barbell-bulgarian-split-squat','mk_barbell-clean-and-jerk':'clean-and-jerk','mk_barbell-close-grip-bench-press':'close-grip-bench-press','mk_barbell-curl':'barbell-curl','mk_barbell-deadlift':'deadlift','mk_barbell-drag-curl':'drag-curl','mk_barbell-floor-press':'floor-press','mk_barbell-forward-lunges':'barbell-lunge','mk_barbell-front-raise':'barbell-front-raise','mk_barbell-glute-bridge':'barbell-glute-bridge','mk_barbell-hip-thrust':'hip-thrust','mk_barbell-incline-bench-press':'incline-bench-press','mk_barbell-lunge':'barbell-lunge','mk_barbell-muscle-snatch':'muscle-snatch','mk_barbell-overhead-press':'ohp','mk_barbell-pullover':'barbell-pullover','mk_barbell-rack-pull':'rack-pull','mk_barbell-rear-delt-row':'barbell-rear-delt-row','mk_barbell-reverse-lunge':'barbell-reverse-lunge','mk_barbell-romanian-deadlift':'romanian-deadlift','mk_barbell-shrug':'shrug','mk_barbell-skullcrusher':'skull-crusher','mk_barbell-snatch':'snatch','mk_barbell-squat':'squat','mk_barbell-stiff-leg-deadlifts':'stiff-leg-deadlift','mk_barbell-thruster':'thruster','mk_barbell-upright-row':'upright-row','mk_barbell-walking-lunge':'barbell-lunge','mk_barbell-wrist-curl':'barbell-wrist-curl','mk_battle-ropes':'battle-ropes:main','mk_bear-crawl':'bear-crawl','mk_behind-the-neck-press':'behind-the-neck-press','mk_bench-dips':'bench-dips','mk_bench-dragon-flag':'dragon-flag','mk_bicycle-crunches':'bicycle-crunch','mk_bird-dog':'bird-dog','mk_bodyweight-alternating-lateral-lunge':'side-lunge','mk_bodyweight-alternating-reverse-lunges':'bodyweight-reverse-lunge','mk_bodyweight-box-squat':'box-squat','mk_bodyweight-donkey-calf-raise':'donkey-calf-raise','mk_bodyweight-elevated-push-up':'incline-push-ups','mk_bodyweight-hip-abduction':'standing-hip-abduction','mk_bodyweight-knee-push-ups':'knee-push-ups','mk_bodyweight-reverse-lunge':'bodyweight-reverse-lunge','mk_bodyweight-russian-twist':'russian-twist','mk_bodyweight-squat':'bodyweight-squat','mk_bodyweight-step-up':'step-ups','mk_box-jump':'box-jump','mk_burpee':'burpees:main','mk_cable-bar-curl':'cable-curl','mk_cable-bar-pushdown':'tricep-pushdown','mk_cable-chest-press':'cable-chest-press','mk_cable-crossover-rear-delt-fly':'cable-reverse-fly','mk_cable-external-rotation':'cable-external-rotation','mk_cable-front-raise':'cable-front-raise','mk_cable-high-to-low-fly':'cable-fly','mk_cable-kickback':'cable-kickback','mk_cable-low-single-arm-lateral-raise':'cable-lateral-raise','mk_cable-overhead-straight-bar-extensions':'cable-overhead-tricep-extension','mk_cable-overhead-tricep-press':'cable-overhead-tricep-extension','mk_cable-pallof-press':'cable-pallof-press','mk_cable-pec-fly':'cable-fly','mk_cable-pull-through':'cable-pull-through','mk_cable-rope-hammer-curl':'cable-hammer-curl','mk_cable-rope-overhead-tricep-extension':'cable-overhead-tricep-extension','mk_cable-rope-pullover':'straight-arm-pulldown','mk_cable-rope-pushdown':'tricep-pushdown','mk_cable-rope-upright-row':'cable-upright-row','mk_cable-seated-single-arm-row':'one-arm-seated-cable-row','mk_cable-single-arm-rope-pushdown':'single-arm-tricep-pushdown','mk_cable-single-leg-laying-leg-curl':'single-leg-lying-leg-curl','mk_cable-tricep-kickback':'cable-tricep-kickback','mk_cable-upright-row':'cable-upright-row','mk_cable-wrist-curl':'cable-wrist-curl','mk_calf-raise-seated':'seated-calf-raise','mk_captains-chair-knee-raise':'captains-chair-knee-raise','mk_cat-camel':'cat-cow:main','mk_chest-supported-dumbbell-row':'chest-supported-db-row','mk_chin-ups':'chin-ups','mk_close-grip-barbell-curl':'close-grip-barbell-curl','mk_close-grip-incline-push-up':'incline-push-ups','mk_copenhagen-plank':'copenhagen-plank:main','mk_cossack-squat':'cossack-squat','mk_cross-body-hammer-curl':'cross-body-hammer-curl','mk_crunches':'crunches','mk_cycling-cooldown':'cycling:main','mk_cycling-intervals':'cycling:main','mk_cycling-sprint':'cycling:main','mk_cycling-warmup':'cycling:main','mk_dead-bug':'dead-bug','mk_dead-hang':'dead-hang:main','mk_decline-barbell-bench-press':'decline-bench-press-barbell','mk_decline-crunch':'decline-crunch','mk_decline-push-up':'decline-push-up','mk_deficit-deadlift':'deficit-deadlift','mk_diamond-push-ups':'diamond-push-ups','mk_double-kettlebell-clean-and-press':'double-kettlebell-clean-and-press','mk_dumbbell-alternating-forward-lunge':'db-lunge','mk_dumbbell-bench-press':'db-bench-press','mk_dumbbell-bulgarian-split-squat':'bulgarian-split-squat','mk_dumbbell-chest-fly':'db-fly','mk_dumbbell-close-grip-push-up':'close-grip-push-ups','mk_dumbbell-concentration-curl':'concentration-curl','mk_dumbbell-curl':'bicep-curl','mk_dumbbell-deadlift':'dumbbell-deadlift','mk_dumbbell-decline-bench-press':'decline-bench-press','mk_dumbbell-decline-chest-fly':'decline-db-fly','mk_dumbbell-farmer-carry':'dumbbell-farmers-walk:main','mk_dumbbell-front-raise':'dumbbell-front-raise','mk_dumbbell-front-squat':'dumbbell-front-squat','mk_dumbbell-front-squat-tempo':'dumbbell-front-squat','mk_dumbbell-goblet-squat':'db-goblet-squat','mk_dumbbell-hammer-curl':'hammer-curl','mk_dumbbell-hammer-preacher-curl':'preacher-hammer-curl','mk_dumbbell-incline-bench-press':'incline-db-press','mk_dumbbell-incline-chest-fly':'incline-dumbbell-fly','mk_dumbbell-incline-curl':'incline-db-curl','mk_dumbbell-incline-hammer-curl':'incline-hammer-curl','mk_dumbbell-incline-row':'chest-supported-db-row','mk_dumbbell-lateral-raise':'lateral-raise','mk_dumbbell-laying-reverse-fly':'dumbbell-reverse-fly','mk_dumbbell-neutral-grip-bent-over-row':'bent-over-db-row','mk_dumbbell-preacher-curl':'db-preacher-curl','mk_dumbbell-pullover':'db-pullover','mk_dumbbell-push-press':'dumbbell-push-press','mk_dumbbell-rear-delt-fly':'rear-delt-fly','mk_dumbbell-reverse-lunge':'reverse-lunge','mk_dumbbell-row-bilateral':'bent-over-db-row','mk_dumbbell-row-unilateral':'single-arm-db-row','mk_dumbbell-seated-full-lateral-raise':'seated-dumbbell-lateral-raise','mk_dumbbell-seated-lateral-raises':'seated-dumbbell-lateral-raise','mk_dumbbell-seated-overhead-press':'seated-db-press','mk_dumbbell-seated-overhead-tricep-extension':'seated-dumbbell-tricep-extension','mk_dumbbell-shrug':'db-shrug','mk_dumbbell-side-bend':'dumbbell-side-bend','mk_dumbbell-single-arm-chest-press':'single-arm-dumbbell-bench-press','mk_dumbbell-single-arm-clean-and-press':'dumbbell-clean-and-press','mk_dumbbell-single-arm-neutral-overhead-press':'one-arm-dumbbell-shoulder-press','mk_dumbbell-single-arm-row':'single-arm-db-row','mk_dumbbell-skullcrusher':'db-skull-crusher','mk_dumbbell-spinal-jefferson-curl':'jefferson-curl','mk_dumbbell-squat':'db-squat','mk_dumbbell-standing-single-arm-hammer-curl':'single-arm-hammer-curl','mk_dumbbell-sumo-squat':'db-sumo-squat','mk_dumbbell-tricep-kickback':'tricep-kickback','mk_dumbbell-upright-row':'dumbbell-upright-row','mk_dumbbell-walking-lunges':'db-lunge','mk_dumbbell-windmill':'dumbbell-windmill','mk_dumbbell-wrist-curl':'dumbbell-wrist-curl','mk_dumbbell-wrist-extension':'db-reverse-wrist-curl','mk_elbow-side-plank':'side-plank:main','mk_elliptical':'elliptical-trainer:main','mk_ez-bar-preacher-curl':'preacher-curl','mk_ez-bar-skullcrusher':'ez-bar-lying-tricep-extension','mk_ez-bar-upright-row':'ez-bar-upright-row','mk_fire-hydrants':'fire-hydrant','mk_floor-press':'dumbbell-floor-press','mk_forward-lunge':'lunge','mk_frog-rock-backs':'frog-stretch:main','mk_front-plank':'plank:main','mk_front-squat':'front-squat','mk_glute-bridge':'glute-bridge','mk_goblet-squat-prying-hold':'goblet-squat','mk_good-mornings':'bodyweight-good-morning','mk_half-kneeling-hip-flexor-rock':'half-kneeling-hip-flexor-rock','mk_hammer-strength-iso-lateral-bench-press':'chest-press-machine','mk_hand-plank':'high-plank:main','mk_hang-clean':'hang-clean','mk_hang-power-clean':'hang-power-clean','mk_hang-snatch':'hang-snatch','mk_hanging-knee-raises':'hanging-knee-raise','mk_hanging-leg-raise':'hanging-leg-raise','mk_heel-and-toe-walks':'heel-to-toe-walk:main','mk_high-knees-running':'high-knees:main','mk_hill-climb-repeats':'cycling:main','mk_hip-hinge-speed-romanian-deadlift':'dumbbell-romanian-deadlift','mk_hollow-body-hold':'hollow-body-hold:main','mk_incline-push-up':'incline-push-ups','mk_incline-treadmill-walk':'incline-treadmill-walk:main','mk_indoor-cycling-spin':'cycling:main','mk_inverted-row':'inverted-row','mk_jump-rope':'jump-rope:main','mk_jump-squats':'jump-squat','mk_jumping-jack':'jumping-jacks','mk_kettlebell-curl':'kettlebell-curl','mk_kettlebell-farmers-carry':'kettlebell-farmers-walk:main','mk_kettlebell-floor-press':'kettlebell-floor-press','mk_kettlebell-goblet-curl':'kettlebell-curl','mk_kettlebell-goblet-squat':'goblet-squat','mk_kettlebell-halo':'kettlebell-halo','mk_kettlebell-hip-thrust':'kettlebell-hip-thrust','mk_kettlebell-row':'double-kettlebell-row','mk_kettlebell-shrug':'kettlebell-shrug','mk_kettlebell-single-arm-row':'one-arm-kettlebell-row','mk_kettlebell-suitcase-carry':'suitcase-carry:main','mk_kettlebell-sumo-deadlift':'kettlebell-sumo-deadlift','mk_kettlebell-swing':'kettlebell-swing','mk_kettlebell-turkish-get-up':'kettlebell-turkish-get-ups','mk_kettlebell-windmill':'kettlebell-windmills','mk_kneeling-cable-crunch':'cable-crunch','mk_l-sit-hold-parallel-bars':'l-sit:main','mk_landmine-press':'landmine-press','mk_landmine-t-bar-rows':'t-bar-row','mk_lat-pulldown':'lat-pulldown','mk_leg-swings-front-to-back':'leg-swing-front-to-back','mk_loaded-wrist-extensor-eccentric':'db-reverse-wrist-curl','mk_loaded-wrist-flexor-eccentric':'dumbbell-wrist-curl','mk_long-run':'running:main','mk_lunge-walking':'walking-lunge','mk_lying-leg-curl':'leg-curl','mk_lying-single-arm-lateral-raise':'side-lying-lateral-raise','mk_lying-straight-leg-raise':'lying-leg-raise','mk_machine-45-degree-single-leg-press':'single-leg-press','mk_machine-assisted-pull-up':'assisted-pull-ups','mk_machine-back-extension':'machine-back-extension','mk_machine-cable-v-bar-push-downs':'v-bar-tricep-pushdown','mk_machine-chest-press':'chest-press-machine','mk_machine-crunch':'machine-seated-crunch','mk_machine-dips':'seated-dip-machine','mk_machine-face-pulls':'face-pull','mk_machine-front-military-press':'machine-shoulder-press','mk_machine-hack-squat':'hack-squat','mk_machine-hip-abduction':'hip-abduction','mk_machine-hip-adduction':'hip-adduction','mk_machine-horizontal-leg-press':'horizontal-leg-press','mk_machine-leg-extension':'leg-extension','mk_machine-leg-press':'leg-press','mk_machine-pec-fly':'machine-chest-fly','mk_machine-plate-loaded-leg-extension':'leg-extension','mk_machine-preacher-curl':'machine-preacher-curl','mk_machine-pulldown':'lat-pulldown','mk_machine-seated-cable-row':'seated-cable-row','mk_machine-seated-calf-raises':'seated-calf-raise','mk_machine-tricep-extension':'machine-triceps-extension','mk_mountain-climber':'mountain-climbers','mk_muscle-up':'muscle-ups','mk_narrow-pulldown':'close-grip-lat-pulldown','mk_neutral-grip-dumbbell-bench-press':'db-bench-press','mk_neutral-grip-lat-pulldown':'v-bar-lat-pulldown','mk_neutral-grip-pull-up':'neutral-grip-pull-ups','mk_nordic-hamstring-curl':'nordic-hamstring-curl','mk_pallof-press':'banded-pallof-press','mk_parralel-bar-dips':'dips','mk_pendlay-row':'pendlay-row','mk_pike-push-up':'pike-push-ups','mk_pistol-squat':'pistol-squat','mk_plate-pinch':'plate-pinch','mk_plyometric-push-up-test':'plyo-push-up','mk_power-clean':'hang-power-clean','mk_prone-press-up-spinal-extension':'cobra-stretch:main','mk_prying-goblet-squat':'goblet-squat','mk_pull-ups':'pull-up','mk_push-jerk':'push-jerk','mk_push-up':'push-up','mk_quadruped-bent-knee-hip-extension':'glute-kickback','mk_reverse-crunch':'reverse-crunches','mk_reverse-grip-barbell-curl':'reverse-curl','mk_reverse-pec-deck':'machine-reverse-fly','mk_rkc-plank':'plank:main','mk_rowing-intervals':'rowing-machine','mk_rowing-machine-steady-state':'rowing-machine','mk_rowing-sprint':'rowing-machine','mk_running-cooldown':'running:main','mk_running-intervals':'running:main','mk_scapular-pull-up':'scapular-pull-ups','mk_seated-barbell-military-press':'seated-barbell-overhead-press','mk_seated-chin-tuck-neck-retraction':'chin-tuck-hold:main','mk_seated-dumbbell-curl':'seated-dumbbell-curl','mk_seated-lateral-neck-flexion-hold':'neck-side-stretch:main','mk_seated-leg-curl':'seated-leg-curl','mk_selectorized-overhead-press-machine':'machine-shoulder-press','mk_single-arm-dumbbell-bench-press':'single-arm-dumbbell-bench-press','mk_single-arm-dumbbell-overhead-press':'one-arm-dumbbell-shoulder-press','mk_single-arm-dumbbell-snatch':'dumbbell-snatch','mk_single-arm-kettlebell-military-press-to-side':'one-arm-kettlebell-shoulder-press','mk_single-arm-landmine-press':'one-arm-landmine-press','mk_single-arm-lat-pulldown':'one-arm-lat-pulldown','mk_single-arm-tricep-extension':'single-arm-dumbbell-overhead-tricep-extension','mk_single-leg-dumbbell-romanian-deadlift':'single-leg-romanian-deadlift','mk_single-leg-glute-bridge':'single-leg-glute-bridge','mk_single-leg-hip-thrust':'single-leg-hip-thrust','mk_single-leg-press':'single-leg-press','mk_single-leg-standing-calf-raise':'single-leg-calf-raise','mk_single-legged-romanian-deadlifts':'single-leg-rdl-hold:main','mk_sit-up':'sit-ups','mk_ski-erg':'ski-erg','mk_sled-push':'sled-push:main','mk_smith-machine-bench-press':'smith-machine-bench-press','mk_smith-machine-bent-over-row':'smith-machine-bent-over-row','mk_smith-machine-bulgarian-split-squat':'smith-machine-bulgarian-split','mk_smith-machine-calf-raise':'smith-machine-calf-raise','mk_smith-machine-close-grip-bench-press':'smith-machine-bench-press','mk_smith-machine-decline-bench-press':'smith-machine-decline-bench-press','mk_smith-machine-front-squat':'smith-machine-front-squat','mk_smith-machine-incline-bench-press':'smith-machine-incline-bench-press','mk_smith-machine-overhead-press':'smith-machine-shoulder-press','mk_smith-machine-seated-overhead-press':'seated-smith-machine-shoulder-press','mk_smith-machine-squat':'smith-machine-squat','mk_smith-machine-standing-shrugs':'smith-machine-shrug','mk_spider-curl':'spider-curl','mk_split-jerk':'split-jerk','mk_split-squat-isometric-hold':'isometric-split-squat:main','mk_stability-ball-feet-elevated-push-up':'stability-ball-push-up','mk_stability-ball-leg-curl':'ball-leg-curl','mk_stair-climber':'stair-climber:main','mk_standing-calf-raise-machine':'standing-calf-raise','mk_standing-dumbbell-overhead-press':'dumbbell-shoulder-press','mk_standing-neutral-grip-dumbbell-overhead-press':'dumbbell-shoulder-press','mk_steady-state-ride':'cycling:main','mk_step-up':'step-ups','mk_straight-arm-lat-pulldown':'straight-arm-pulldown','mk_straight-arm-rope-pulldown-light':'straight-arm-pulldown','mk_sumo-deadlift':'sumo-deadlift','mk_supermans':'superman','mk_suspension-assisted-single-leg-squat':'trx-pistol-squat','mk_suspension-biceps-curl':'trx-bicep-curl','mk_suspension-chest-press':'trx-chest-press','mk_suspension-face-pull':'trx-face-pull','mk_suspension-hamstring-curl':'trx-hamstring-curl','mk_suspension-inverted-row':'trx-row','mk_suspension-lunge':'trx-lunge','mk_suspension-row':'trx-row','mk_suspension-side-plank':'trx-side-plank:main','mk_suspension-squat':'trx-squat','mk_suspension-standing-triceps-extension':'trx-tricep-extension','mk_suspension-y-raise':'trx-y-fly','mk_tempo-run':'running:main','mk_toes-to-bar':'toes-to-bar','mk_trail-run':'running:main','mk_trap-bar-deadlift':'hex-bar-deadlift','mk_treadmill-run':'treadmill-running:main','mk_turkish-get-up':'kettlebell-turkish-get-ups','mk_two-arm-kettlebell-military-press':'double-kettlebell-overhead-press','mk_underhand-barbell-row':'reverse-grip-bent-over-row','mk_v-up':'v-ups','mk_wall-ball':'wall-ball:main','mk_wall-sit':'wall-sit:main','mk_weighted-pull-ups':'weighted-pull-up','mk_wide-grip-barbell-bench-press':'wide-grip-bench-press','mk_wide-grip-barbell-curl':'barbell-curl','mk_wide-grip-lat-pulldown':'lat-pulldown','mk_wide-grip-pull-up':'wide-grip-pull-ups','mk_wide-grip-seated-cable-row':'wide-grip-seated-cable-row','mk_wide-incline-push-up':'incline-push-ups','mk_wide-push-up':'wide-grip-push-ups','mk_wide-push-ups':'wide-grip-push-ups','mk_worlds-greatest-stretch':'worlds-greatest-stretch','mk_wrist-roller':'wrist-roller','mk_zercher-squat':'zercher-squat','mk_zottman-curl':'zottman-curl'};
var REPDB_CREDIT_HTML = 'Exercise data by <a href="https://repdb.co" target="_blank" rel="nofollow noopener noreferrer">RepDB (repdb.co)</a> · Ilustrações de Bryl Lim (Workout Guide, https://bryllim.com), parte adaptada de arte do Everkinetic, sob <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> · Imagens wger: AlucardEvil40 (CC-BY-SA 4.0), Davidgj32 (CC-BY-SA 4.0), Everkinetic (CC-BY-SA 3.0), Settebello (CC-BY-SA 4.0), cynomops (CC-BY-SA 4.0), nishant0712 (CC-BY-SA 4.0), philip (CC-BY-SA 4.0), shushu (CC-BY-SA 4.0), tuna2 (CC-BY-SA 4.0), yuhonas/free-exercise-db (CC0) (wger.de)';
// v81: crédito completo recolhido numa linha discreta expansível.
// Licenças exigem atribuição — ela continua visível (fontes nomeadas
// no summary) e completa ao tocar, sem caixa gigante na tela.
function creditsDetailsHTML() {
  return '<details class="credits-details"><summary>Créditos das ilustrações · MoveKit · RepDB</summary>' +
    '<div class="credits-body">Banco de exercícios: <a href="https://github.com/movekit-dev/exercise-database" target="_blank" rel="noopener noreferrer">MoveKit Exercise Database</a> · CC BY 4.0 · ' +
    (window.EXERCICIOS_MOVEKIT || []).length + ' exercícios em pt-BR.<br>' + REPDB_CREDIT_HTML +
    ' · ilustrações início/pico nos exercícios com par conferido.</div></details>';
}
var WG_MAP = {'mk_arm-circles-front-back':'arm-circles','mk_assisted-pistol-squat':'assisted-pistol-squat','mk_band-high-face-pull':'banded-face-pull','mk_band-wood-chopper':'banded-woodchop','mk_banded-monster-walk':'banded-monster-walk','mk_belt-squat':'belt-squat','mk_cable-hip-abduction':'cable-standing-hip-abduction','mk_cable-single-arm-neutral-grip-row':'single-arm-cable-row','mk_cable-single-arm-underhand-grip-row':'single-arm-cable-row','mk_cable-wood-chopper':'cable-woodchop','mk_decline-sit-up':'decline-sit-up','mk_dumbbell-lateral-lunge':'dumbbell-lateral-lunge','mk_dumbbell-russian-twist':'weighted-russian-twist','mk_dumbbell-step-up-high':'step-up','mk_dumbbell-step-up-low':'step-up','mk_frog-pump':'frog-pump','mk_front-foot-elevated-split-squat':'front-foot-elevated-split-squat','mk_glute-kickback-machine':'machine-glute-kickback','mk_hiking':'hiking','mk_horizontal-leg-press-calf-press':'leg-press-calf-raise','mk_kettlebell-romanian-deadlift':'kettlebell-romanian-deadlift','mk_l-sit-pull-up':'l-sit-pull-up','mk_leg-press-calf-raise':'leg-press-calf-raise','mk_machine-lateral-raise':'machine-lateral-raise','mk_machine-neutral-row':'machine-row','mk_machine-underhand-row':'machine-row','mk_meadows-row':'meadows-row','mk_plate-front-raise':'plate-front-raise','mk_push-up-plus':'scapular-push-up','mk_single-leg-step-down':'step-down','mk_skater-bound':'skater-hop','mk_squat-thrusts':'squat-thrust','mk_standing-cable-hip-abduction':'cable-standing-hip-abduction','mk_towel-slide-leg-curl':'towel-hamstring-curl'};
var WGER_MAP = {"mk_banded-ankle-dorsiflexion-mobilization": {"u": "https://wger.de/media/exercise-images/1865/c2c9848e-5094-4ed9-bd81-0831b6551483.png", "a": "Davidgj32", "l": "CC-BY-SA 4.0"}, "mk_barbell-clean-and-press": {"u": "https://wger.de/media/exercise-images/1901/046f0f42-0ed5-48c5-a9ee-41de25e3b6a0.png", "a": "nishant0712", "l": "CC-BY-SA 4.0"}, "mk_cable-bench-chest-fly": {"u": "https://wger.de/media/exercise-images/1922/eb750ee5-3220-4128-aef1-5e2f1ccff40a.webp", "a": "shushu", "l": "CC-BY-SA 4.0"}, "mk_devil-press": {"u": "https://wger.de/media/exercise-images/1556/a23c820b-e08b-4911-a6a4-80f16c15d2e0.png", "a": "Settebello", "l": "CC-BY-SA 4.0"}, "mk_dumbbell-seated-rear-delt-fly": {"u": "https://wger.de/media/exercise-images/1098/fa5328a2-64cb-4afb-a283-b3d948ddaf3f.jpg", "a": "philip", "l": "CC-BY-SA 4.0"}, "mk_hip-circles": {"u": "https://wger.de/media/exercise-images/1862/93d993f8-1d8c-4e21-99c6-08b2fe424a17.png", "a": "Davidgj32", "l": "CC-BY-SA 4.0"}, "mk_hip-hinge-drill": {"u": "https://wger.de/media/exercise-images/1392/a02c9c7d-f42d-43e0-9946-1b99b014daee.png", "a": "Everkinetic", "l": "CC-BY-SA 3.0"}, "mk_suspension-chest-fly": {"u": "https://wger.de/media/exercise-images/2763/36fd86ef-b465-479e-98c1-5f7db1b94698.png", "a": "tuna2", "l": "CC-BY-SA 4.0"}, "mk_suspension-inverted-biceps-curl": {"u": "https://wger.de/media/exercise-images/958/947ac249-475d-44ed-bed3-8dc433374f59.png", "a": "cynomops", "l": "CC-BY-SA 4.0"}, "mk_tate-press": {"u": "https://wger.de/media/exercise-images/1824/8e0dfec1-026e-4f95-926b-056d6c6c1333.jpg", "a": "yuhonas/free-exercise-db", "l": "CC0"}, "mk_seated-calf-raise": {"u": "https://wger.de/media/exercise-images/1620/edd40e39-e337-4460-a8dd-6127d40ddd16.jpeg", "a": "AlucardEvil40", "l": "CC-BY-SA 4.0"}};
function extIllustration(exercise, mini) {
  var resolved = exercise;
  if (exercise && exercise.name && typeof findExerciseByName === 'function' && !WG_MAP[exercise.id] && !WGER_MAP[exercise.id]) { try { resolved = findExerciseByName(exercise.name) || exercise; } catch (e) {} }
  var label = app.esc((resolved && resolved.name) || 'Exercício');
  var cls = 'execution-illustration repdb-fig ext-fig wg-fig' + (mini ? ' execution-illustration-mini' : '');
  var wg = resolved && WG_MAP[resolved.id];
  if (wg) { var b = 'https://cdn.jsdelivr.net/npm/@bryllim/workout-guide@1.0.0/assets/' + wg + '/frame-';
    return '<span class="' + cls + '" role="img" aria-label="Como executar: ' + label + ' (início e pico)">' +
      '<img class="repdb-img ext-img" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + b + '1.png" alt="">' +
      '<img class="repdb-img repdb-peak ext-img" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + b + '3.png" alt="">' +
      '<span class="repdb-tag repdb-tag-start">INÍCIO</span><span class="repdb-tag repdb-tag-peak">PICO</span>' +
      '<template class="repdb-fallback">' + exerciseTileIllustration(resolved, mini) + '</template></span>'; }
  var wg2 = resolved && WGER_MAP[resolved.id];
  if (wg2) return '<span class="' + cls + '" role="img" aria-label="Como executar: ' + label + '">' +
    '<img class="repdb-img repdb-main ext-img" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + wg2.u + '" alt="">' +
    '<template class="repdb-fallback">' + exerciseTileIllustration(resolved, mini) + '</template></span>';
  return null;
}

function repdbIllustration(exercise, mini) {
  // v78: exercício antigo (pré-MoveKit) guarda só nome/id velho no treino;
  // resolve pelo nome exato antes de desistir e cair no SVG.
  var resolved = exercise;
  if ((!exercise || !REPDB_MAP[exercise.id]) && exercise && exercise.name && typeof findExerciseByName === 'function') {
    try { resolved = findExerciseByName(exercise.name) || exercise; } catch (e) { resolved = exercise; }
  }
  var raw = resolved && REPDB_MAP[resolved.id];
  exercise = resolved;
  if (!raw) return null;
  var main = /:main$/.test(raw);
  var rid = main ? raw.slice(0, -5) : raw;
  var base = 'https://exercise-dataset.com/images/flat/' + rid;
  var label = app.esc((exercise && exercise.name) || 'Exercício');
  var cls = 'execution-illustration repdb-fig' + (mini ? ' execution-illustration-mini' : '');
  if (main) {
    return '<span class="' + cls + '" role="img" aria-label="Como executar: ' + label + '">' +
      '<img class="repdb-img repdb-main" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + base + '-main.webp" alt="">' +
      '<template class="repdb-fallback">' + exerciseTileIllustration(exercise, mini) + '</template></span>';
  }
  return '<span class="' + cls + '" role="img" aria-label="Como executar: ' + label + ' (início e pico)">' +
    '<img class="repdb-img repdb-start" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + base + '-start.webp" alt="">' +
    '<img class="repdb-img repdb-peak" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="' + base + '-peak.webp" alt="">' +
    '<span class="repdb-tag repdb-tag-start">INÍCIO</span><span class="repdb-tag repdb-tag-peak">PICO</span>' +
    '<template class="repdb-fallback">' + exerciseTileIllustration(exercise, mini) + '</template></span>';
}
// Se a imagem RepDB falhar (offline/CDN), volta o SVG — sem buraco na tela.
if (typeof document !== 'undefined' && !window.__repdbFallbackBound) {
  window.__repdbFallbackBound = true;
  var swapFallback = function (img) {
    if (!img || !img.classList || !img.classList.contains('repdb-img')) return;
    var fig = img.closest ? img.closest('.repdb-fig') : null;
    if (!fig) return;
    var tpl = fig.querySelector('template.repdb-fallback');
    if (tpl && tpl.innerHTML) fig.outerHTML = tpl.innerHTML;
  };
  document.addEventListener('error', function (ev) { swapFallback(ev.target); }, true);
  // Imagem que "carrega" quebrada/vazia (naturalWidth 0) também cai pro SVG:
  // nunca quadro branco no lugar da ilustração.
  document.addEventListener('load', function (ev) {
    var img = ev.target;
    if (img && img.classList && img.classList.contains('repdb-img') && !img.naturalWidth) swapFallback(img);
  }, true);
}


// v83: ilustração original só deste exercício antigo (sem par licenciado
// conferido): agachamento sumô frontal, pés afastados e pontas para fora,
// início em pé e pico com quadril baixo/joelhos seguindo os pés. Sem
// equipamento presumido, porque o cadastro da Helen não informa carga.
function isWideStanceSquat(exercise) {
  var id = String((exercise && exercise.id) || '');
  if (id === 'del_74' || id === 'del_pernas_02') return true;
  var legacyId = String((exercise && (exercise.delavierId || exercise.movekitId)) || '');
  if (legacyId === 'del_74' || legacyId === 'del_pernas_02') return true;
  var name = String((exercise && (exercise.name || exercise.nome)) || '')
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ').trim();
  return name === 'agachamento com os membros inferiores afastados' ||
    name === 'agachamento com os membros inferiores afastados (sumo)';
}
function wideStanceSquatIllustration(mini) {
  function figure(cx, peak) {
    var hipY = peak ? 132 : 104, shoulderY = peak ? 82 : 58, headY = peak ? 58 : 34;
    var kneeY = peak ? 158 : 140, kneeDx = peak ? 48 : 34, footDx = 58;
    var handY = peak ? 126 : 104;
    return '<g stroke-linecap="round" stroke-linejoin="round">' +
      '<line x1="' + (cx-footDx-18) + '" y1="190" x2="' + (cx+footDx+18) + '" y2="190" stroke="#d8d5cf" stroke-width="4"/>' +
      // pernas: coxa e canela dos dois lados, base larga
      '<path d="M' + (cx-14) + ' ' + hipY + ' L' + (cx-kneeDx) + ' ' + kneeY + ' L' + (cx-footDx) + ' 186" fill="none" stroke="#c98a5e" stroke-width="17"/>' +
      '<path d="M' + (cx+14) + ' ' + hipY + ' L' + (cx+kneeDx) + ' ' + kneeY + ' L' + (cx+footDx) + ' 186" fill="none" stroke="#d99a68" stroke-width="17"/>' +
      // shorts
      '<path d="M' + (cx-27) + ' ' + (hipY-12) + ' L' + (cx+27) + ' ' + (hipY-12) + ' L' + (cx+(peak?42:34)) + ' ' + (hipY+(peak?30:38)) + ' L' + (cx+8) + ' ' + (hipY+(peak?24:34)) + ' L' + cx + ' ' + (hipY+12) + ' L' + (cx-8) + ' ' + (hipY+(peak?24:34)) + ' L' + (cx-(peak?42:34)) + ' ' + (hipY+(peak?30:38)) + ' Z" fill="#20242a"/>' +
      // tronco/camiseta
      '<path d="M' + (cx-25) + ' ' + shoulderY + ' Q' + cx + ' ' + (shoulderY-10) + ' ' + (cx+25) + ' ' + shoulderY + ' L' + (cx+20) + ' ' + (hipY-8) + ' L' + (cx-20) + ' ' + (hipY-8) + ' Z" fill="#b3202f"/>' +
      // braços à frente, mãos juntas
      '<path d="M' + (cx-23) + ' ' + (shoulderY+4) + ' L' + (cx-30) + ' ' + (shoulderY+34) + ' L' + (cx-5) + ' ' + handY + '" fill="none" stroke="#c98a5e" stroke-width="13"/>' +
      '<path d="M' + (cx+23) + ' ' + (shoulderY+4) + ' L' + (cx+30) + ' ' + (shoulderY+34) + ' L' + (cx+5) + ' ' + handY + '" fill="none" stroke="#d99a68" stroke-width="13"/>' +
      '<circle cx="' + cx + '" cy="' + handY + '" r="8" fill="#d99a68"/>' +
      // cabeça/cabelo curto
      '<circle cx="' + cx + '" cy="' + headY + '" r="17" fill="#d99a68"/>' +
      '<path d="M' + (cx-17) + ' ' + (headY-3) + ' Q' + (cx-14) + ' ' + (headY-20) + ' ' + cx + ' ' + (headY-19) + ' Q' + (cx+15) + ' ' + (headY-20) + ' ' + (cx+17) + ' ' + (headY-3) + ' Q' + cx + ' ' + (headY-10) + ' ' + (cx-17) + ' ' + (headY-3) + ' Z" fill="#25211f"/>' +
      // tênis com pontas para fora
      '<path d="M' + (cx-footDx-17) + ' 190 L' + (cx-footDx+10) + ' 190 L' + (cx-footDx+7) + ' 180 L' + (cx-footDx-8) + ' 180 Z" fill="#f4f1ea" stroke="#20242a" stroke-width="2.5"/>' +
      '<path d="M' + (cx+footDx-10) + ' 190 L' + (cx+footDx+17) + ' 190 L' + (cx+footDx+8) + ' 180 L' + (cx+footDx-7) + ' 180 Z" fill="#f4f1ea" stroke="#20242a" stroke-width="2.5"/>' +
      '</g>';
  }
  return '<svg class="execution-illustration wide-squat-fig' + (mini ? ' execution-illustration-mini' : '') + '" viewBox="0 0 424 224" role="img" aria-label="Como executar: agachamento com membros inferiores afastados, início e pico">' +
    '<rect x="1" y="1" width="422" height="222" rx="24" fill="#f4f1ea"/>' +
    figure(106, false) + figure(318, true) +
    '<path d="M198 104 L226 104 M216 94 L227 104 L216 114" fill="none" stroke="#b3202f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<text x="106" y="214" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="700" letter-spacing="2" fill="#6b675f">INÍCIO</text>' +
    '<text x="318" y="214" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="700" letter-spacing="2" fill="#6b675f">PICO</text></svg>';
}

function executionIllustration(exercise, mini) {
  if (isWideStanceSquat(exercise)) return wideStanceSquatIllustration(mini);
  var repdb = repdbIllustration(exercise, mini);
  if (repdb) return repdb;
  var ext = extIllustration(exercise, mini);
  if (ext) return ext;
  const key = executionPatternFor(exercise);
  if (!key || !EXEC_POSES[key]) return exerciseTileIllustration(exercise, mini);
  const base = EXEC_POSES[key];
  const equipTxt = String((exercise && exercise.equipamento) || '').toLowerCase() + ' ' + String((exercise && exercise.name) || '').toLowerCase();
  let equip = base.equip;
  if (key === 'benchPress') equip = /halter/.test(equipTxt) ? 'benchDb' : 'benchBar';
  else if (key === 'row' || key === 'curl' || key === 'shoulderPress' || key === 'lateralRaise' || key === 'kickback') equip = /barra/.test(equipTxt) && !/halter/.test(equipTxt) ? 'bar' : 'db';
  const d = { a: base.a, b: base.b, equip: equip, cue: base.cue };
  return '<svg class="execution-illustration' + (mini ? ' execution-illustration-mini' : '') + '" viewBox="0 0 212 108" role="img" aria-label="Como executar: posição inicial e final">' +
    ((mini && TOUCH_LITE) ? '' : '<rect class="illustration-backdrop" x="1" y="1" width="210" height="106" rx="18"/>') +
    '<line class="exec-ground" x1="8" y1="93" x2="96" y2="93"/><line class="exec-ground" x1="116" y1="93" x2="204" y2="93"/>' +
    execFigure(d.a, d.equip, 0, mini && TOUCH_LITE) + execFigure(d.b, d.equip, 108, mini && TOUCH_LITE) +
    '<path class="exec-arrow" d="M99 50 L110 50 M105 44 L111 50 L105 56"/>' +
    '<text class="anat-label" x="52" y="104" text-anchor="middle">INÍCIO</text><text class="anat-label" x="160" y="104" text-anchor="middle">FIM</text></svg>';
}
// v94: fontes da ilustração para embutir no PDF real (início/pico).
// Mesma resolução da prévia: RepDB -> Workout Guide/wger -> SVG honesto.
function executionIllustrationSources(exercise) {
  if (isWideStanceSquat(exercise)) return { svg: wideStanceSquatIllustration(false), labels: [] };
  var resolved = exercise;
  if ((!exercise || !REPDB_MAP[exercise.id]) && exercise && exercise.name && typeof findExerciseByName === 'function') {
    try { resolved = findExerciseByName(exercise.name) || exercise; } catch (e) { resolved = exercise; }
  }
  var raw = resolved && REPDB_MAP[resolved.id];
  if (raw) {
    var main = /:main$/.test(raw), rid = main ? raw.slice(0, -5) : raw;
    var base = 'https://exercise-dataset.com/images/flat/' + rid;
    return main
      ? { images: [{ src: base + '-main.webp', label: 'EXECUÇÃO' }], fallbackSvg: exerciseTileIllustration(resolved, false) }
      : { images: [{ src: base + '-start.webp', label: 'INÍCIO' }, { src: base + '-peak.webp', label: 'PICO' }], fallbackSvg: exerciseTileIllustration(resolved, false) };
  }
  var extResolved = exercise;
  if (exercise && exercise.name && typeof findExerciseByName === 'function' && !WG_MAP[exercise.id] && !WGER_MAP[exercise.id]) {
    try { extResolved = findExerciseByName(exercise.name) || exercise; } catch (e) { extResolved = exercise; }
  }
  var wg = extResolved && WG_MAP[extResolved.id];
  if (wg) {
    var wb = 'https://cdn.jsdelivr.net/npm/@bryllim/workout-guide@1.0.0/assets/' + wg + '/frame-';
    return { dark: true, images: [{ src: wb + '1.png', label: 'INÍCIO' }, { src: wb + '3.png', label: 'PICO' }], fallbackSvg: exerciseTileIllustration(extResolved, false) };
  }
  var wg2 = extResolved && WGER_MAP[extResolved.id];
  if (wg2) return { images: [{ src: wg2.u, label: 'EXECUÇÃO' }], fallbackSvg: exerciseTileIllustration(extResolved, false) };
  return { svg: executionIllustration(exercise, false), labels: [] };
}
function executionCue(exercise) { if (isWideStanceSquat(exercise)) return 'Pés mais largos que os ombros e pontas para fora: desça com joelhos seguindo os pés e tronco firme; suba empurrando o chão.'; const d = EXEC_POSES[executionPatternFor(exercise)]; if (d) return d.cue; return (exercise && exercise.notes) || ''; }
function viewTreino() {
  const state = app.getState();
  const ui = app.getUI();
  if (!window.EXERCICIOS_MOVEKIT || !window.exerciciosPorGrupo) {
    return '<div class="section stack"><div class="alert-box">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 9v5M12 17h.01"/></svg>' +
      '<div><strong>Banco de exercícios não carregado</strong><div class="small" style="margin-top:4px">O arquivo <code>js/exercicios-movekit.js</code> não foi encontrado ou não carregou antes de <code>js/treino-simples.js</code>.</div></div></div>' +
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
  normalizeExerciseBank();
  const grupos = exerciciosPorGrupo() || {};
  state.customExercises = validCustomExercises(state);
  state.customExercises.forEach(function (exercise) {
    if (!grupos[exercise.grupo]) grupos[exercise.grupo] = [];
    grupos[exercise.grupo].push(exercise);
  });
  const grupoIds = Object.keys(grupos);

  let html = '<div class="section"><div class="row-between" style="margin-bottom:10px"><div><div class="eyebrow">Paciente · Educação Física</div><h2>Treinos</h2></div>' +
    '<button type="button" class="btn btn-sm" data-act="new-workout" data-id="' + app.esc(p.id) + '">' + app.icon('plus') + ' Novo treino</button></div>' +
    '<select aria-label="Paciente" id="workout-patient-sel" data-act="switch-workout-patient">' + state.patients.map(function (x) { return '<option value="' + app.esc(x.id) + '"' + (x.id === p.id ? ' selected' : '') + '>' + app.esc(x.name) + '</option>'; }).join('') + '</select>' +
    '</div>';

  html += '<div class="treino-grupos">' + grupoIds.map(function (g) {
    return '<button type="button" class="treino-chip treino-chip-card" data-act="treino-grupo" data-grupo="' + app.esc(g) + '">' + exerciseIllustration(g) + '<span class="treino-chip-name">' + app.esc(g) + '</span><span class="treino-chip-count">' + grupos[g].length + ' exercícios</span></button>';
  }).join('') + '</div>';

  if (!list.length) {
    return html + app.emptyState('Nenhum treino para ' + p.name, 'Crie um treino e adicione exercícios pré-definidos do MoveKit.', 'Criar treino', 'new-workout', ' data-id="' + app.esc(p.id) + '"');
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
    (function () {
      var vol = {};
      asObjects(w.sessions).forEach(function (sess) {
        asObjects(sess.exercises).forEach(function (ex) {
          var f = findExercise(ex);
          var g = f ? f.grupo : 'Outros';
          var sets = parseInt(String(ex.sets || '3'), 10);
          if (!isFinite(sets) || sets < 0) sets = 0;
          vol[g] = (vol[g] || 0) + sets;
        });
      });
      var keys = Object.keys(vol).filter(function (g) { return vol[g] > 0; }).sort(function (a, b) { return vol[b] - vol[a]; });
      if (!keys.length) return '';
      return '<div class="small muted" style="margin-top:8px"><strong>Volume semanal:</strong> ' +
        keys.map(function (g) { return app.esc(g) + ' ' + vol[g] + ' séries'; }).join(' · ') + '</div>';
    })() +
    '<div class="row"><button type="button" class="btn btn-sm btn-ghost" data-act="duplicate-workout" data-id="' + app.esc(w.id) + '">Duplicar</button><button type="button" class="btn btn-sm btn-soft" data-act="edit-workout-exercises" data-id="' + app.esc(w.id) + '">Editar exercícios</button>' +
    '<button type="button" class="btn btn-sm btn-secondary" data-act="print-treino-pdf" data-id="' + app.esc(w.id) + '">' + app.icon('doc') + ' PDF paciente</button>' +
    '<button type="button" class="icon-btn" data-act="edit-workout" data-id="' + app.esc(w.id) + '" aria-label="Editar treino">' + app.icon('edit') + '</button>' +
    '<button type="button" class="icon-btn" data-act="delete-workout" data-id="' + app.esc(w.id) + '" aria-label="Excluir treino">' + app.icon('trash') + '</button></div></div>' +
      (sessionsFiltro.map(function (s) {
        return '<div class="divider"></div><div class="strong" style="margin-bottom:6px">' + app.esc(s.name) + '</div>' +
          (s.exercises.length > 1 ? '<div class="small muted ex-reorder-hint">Segure a alça <span aria-hidden="true">⠿</span> e arraste para mudar a ordem.</div>' : '') +
          (s.exercises.length ? '<div class="list treino-ex-list" data-reorder-list data-w="' + app.esc(w.id) + '" data-s="' + app.esc(s.id) + '">' + s.exercises.map(function (ex, exIndex) {
            var f = findExercise(ex);
            var meta = '';
            if (f) meta = '<span class="chip" style="font-size:.7rem">' + app.esc(f.grupo) + '</span>' + (f.musculos ? '<div class="ex-muscles">' + app.esc(f.musculos) + '</div>' : '');
            var exName = ex.name || (f ? f.name : 'Exercício');
            return '<div class="treino-ex-card" data-ex-id="' + app.esc(ex.id) + '" style="padding:10px 12px"><div class="exercise-main">' + dragHandleHTML(w.id, s.id, ex, exIndex + 1, s.exercises.length, exName) + executionIllustration(f || ex, true) + '<div class="exercise-details"><div class="ex-head"><div class="item-title">' + app.esc(exName) + '</div>' + meta + '</div>' +
              '<div class="ex-sub">' + app.esc(ex.sets || '3') + ' x ' + app.esc(ex.reps || '10-12') + ' · carga ' + app.esc(ex.load || '—') + ' · descanso ' + app.esc(ex.descanso || ex.rest || '60-90s') + (ex.notes ? ' · ' + app.esc(ex.notes) : '') + '</div></div></div>' +
              '<div class="ex-actions"><button type="button" class="btn btn-sm btn-soft" data-act="edit-exercise" data-w="' + app.esc(w.id) + '" data-s="' + app.esc(s.id) + '" data-e="' + app.esc(ex.id) + '">Editar</button>' +
              '<button type="button" class="btn btn-sm btn-ghost" data-act="del-exercise" data-w="' + app.esc(w.id) + '" data-s="' + app.esc(s.id) + '" data-e="' + app.esc(ex.id) + '">Remover</button></div></div>';
          }).join('') + '</div>' : '<div class="small muted">Sem exercícios neste grupo.</div>');
      }).join('')) +
      (w.notes ? '<div class="divider"></div><div class="small muted">' + app.esc(w.notes) + '</div>' : '') +
      '</div>';
  }).join('') + '</div>';
  html += creditsDetailsHTML();
  return html;
}

function openWorkoutExercisesModal(workoutId, initialGroup) {
  if (!window.EXERCICIOS_MOVEKIT || !window.exerciciosPorGrupo) { app.toast('Banco de exercícios não carregado.', true); return; }
  const state = app.getState();
  const w = asObjects(state.workouts).find(function (x) { return x.id === workoutId; }); if (!w) return;
  w.sessions = asObjects(w.sessions);
  normalizeExerciseBank();
  const grupos = exerciciosPorGrupo() || {};
  state.customExercises = validCustomExercises(state);
  state.customExercises.forEach(function (exercise) {
    if (!grupos[exercise.grupo]) grupos[exercise.grupo] = [];
    grupos[exercise.grupo].push(exercise);
  });
  const grupoIds = Object.keys(grupos);

  let body = '<div class="ex-modal-body stack">';
  body += '<div class="ex-modal-groups"><div class="eyebrow">Exercícios (MoveKit · CC BY 4.0)</div>' + '<input type="search" id="treino-busca" placeholder="Buscar exercício, músculo ou equipamento" aria-label="Buscar exercício" style="width:100%;min-height:44px;margin:8px 0">' +
    '<div class="treino-grupos">' + grupoIds.map(function (g) {
      return '<button type="button" class="treino-chip treino-chip-mini" data-act="treino-grupo-sel" data-grupo="' + app.esc(g) + '">' + exerciseIllustration(g) + '<span>' + app.esc(g) + '</span></button>';
    }).join('') + '</div></div>';
  body += '<div class="row-between"><strong id="treino-grupo-titulo"></strong><button type="button" class="btn btn-sm btn-soft" data-act="workout-new-exercise" data-w="' + app.esc(w.id) + '">+ Novo exercício</button></div>' +
    '<div id="treino-grupo-lista"></div>';
  body += '<div class="row" style="gap:8px;flex-wrap:wrap">' + w.sessions.map(function (ss) { return '<span class="small muted">' + app.esc(ss.name || 'Sessão') + '</span><button type="button" class="btn btn-sm btn-ghost" data-act="del-session" data-id="' + app.esc(w.id) + '" data-si="' + app.esc(ss.id) + '" aria-label="Excluir sessão">Excluir</button>'; }).join('') + '<button type="button" class="btn btn-sm btn-soft" data-act="add-session" data-id="' + app.esc(w.id) + '">+ Sessão</button>' +
    '<button type="button" class="btn btn-sm btn-secondary" data-act="close-modal">Concluir</button></div></div>';

  const wrap = app.openModal('Exercícios — ' + w.name, body, '');

  var curGrupo = grupoIds.indexOf(initialGroup) >= 0 ? initialGroup : grupoIds[0];
  function renderGrupo(g) {
    curGrupo = g;
    var title = document.getElementById('treino-grupo-titulo');
    if (title) title.textContent = g;
    var box = document.getElementById('treino-grupo-lista');
    var qEl=document.getElementById('treino-busca'); var q=qEl?qEl.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''):''; var pool=q?allExercises().filter(function(e){return !e.custom;}):(grupos[g]||[]); if(q)pool=pool.filter(function(e){return (e.name+' '+(e.aliases||'')+' '+(e.musculos||'')+' '+(e.equipamento||'')+' '+e.grupo).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').indexOf(q)>=0;}).slice(0,80); var its = pool.map(function (e) {
      var ja = false, jaEx = null;
      asObjects(w.sessions).forEach(function (s) { asObjects(s.exercises).forEach(function (ex) { var exercise = findExercise(ex); if (exercise && exercise.id === e.id) { ja = true; jaEx = ex; } }); });
      return '<div class="ex-modal-item" data-act="treino-add-ex" data-id="' + app.esc(e.id) + '" data-w="' + app.esc(w.id) + '">' +
        executionIllustration(e, true) +
        '<div class="exi-info"><div class="exi-name">' + app.esc(e.name) + (ja ? ' <span class="badge badge-ok">adicionado</span>' : '') + '</div>' +
        '<span class="exi-mus">' + app.esc(e.musculos || 'Grupo ' + e.grupo) + '</span>' +
        '<div class="tiny" style="margin-top:2px;color:var(--dim)">' + app.esc(e.equipamento || 'Sem equipamento') + ' · ' + app.esc(e.series || 3) + 'x' + app.esc(e.reps || '10-12') + ' · descanso ' + app.esc(e.descanso || '60-90s') + '</div>' +
        '</div>' +
        (ja ? '<button type="button" class="btn btn-sm btn-soft" data-act="treino-edit-ex" data-id="' + app.esc(e.id) + '" data-w="' + app.esc(w.id) + '" data-exid="' + app.esc(jaEx.id) + '">Editar séries</button>' : '') +
        '</div>';
    }).join('');
    box.innerHTML = its ? '<div class="ex-modal-list">' + its + '</div>' : '<div class="small muted">Nenhum exercício encontrado.</div>';
    wrap.querySelectorAll('.treino-chip').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.grupo === g ? 'true' : 'false');
    });
  }
  refreshExerciseGroup = function (group) {
    grupos[group] = asObjects(window.EXERCICIOS_MOVEKIT).filter(function (exercise) { return exercise.grupo === group; })
      .concat(validCustomExercises(state).filter(function (exercise) { return exercise.grupo === group; }));
    renderGrupo(group);
  };
  renderGrupo(curGrupo);
  var busca=document.getElementById('treino-busca'); if(busca)busca.addEventListener('input',function(){renderGrupo(curGrupo);});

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
      var newex = { id: app.uid('we'), name: e.name, delavierId: e.custom ? '' : e.id, movekitId: e.custom ? '' : e.id, customExerciseId: e.custom ? e.id : '', sets: e.series || 3, reps: e.reps || '10-12', load: e.load || e.carga || '', descanso: e.descanso || '60-90s', notes: e.notes || e.notas || '' };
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
  normalizeExerciseBank();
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
  normalizeExerciseBank();
  const state = app.getState();
  return asObjects(window.EXERCICIOS_MOVEKIT).concat(validCustomExercises(state));
}
function findExerciseById(id) { return allExercises().find(function (exercise) { return exercise.id === id; }); }
function plainExerciseName(value) {
  return String(value || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
}
// Nomes da base antiga (Delavier) -> id MoveKit equivalente conferido.
var OLD_EXERCISE_NAME_TO_MOVEKIT = {
  'supino reto com barra': 'mk_barbell-bench-press',
  'supino reto com halteres': 'mk_dumbbell-bench-press',
  'puxada frontal na polia': 'mk_lat-pulldown',
  'puxada vertical': 'mk_lat-pulldown',
  'remada curvada com barra': 'mk_barbell-bent-over-row',
  'remada curvada com halteres': 'mk_dumbbell-row-bilateral',
  'levantamento terra com barra': 'mk_barbell-deadlift',
  'levantamento terra': 'mk_barbell-deadlift',
  'agachamento livre com barra': 'mk_barbell-squat',
  'agachamento com barra': 'mk_barbell-squat',
  'leg press 45°': 'mk_machine-leg-press',
  'leg press': 'mk_machine-leg-press',
  'desenvolvimento com barra em pe': 'mk_barbell-overhead-press',
  'elevacao lateral com halteres': 'mk_dumbbell-lateral-raise',
  'rosca direta': 'mk_barbell-curl',
  'rosca de biceps com halteres': 'mk_dumbbell-curl',
  'triceps pulley com barra reta': 'mk_cable-bar-pushdown',
  'triceps coice com halteres': 'mk_dumbbell-tricep-kickback',
  'coice na polia': 'mk_cable-kickback',
  'panturrilha sentado na maquina': 'mk_calf-raise-seated',
  'abdominal supra': 'mk_crunches'
};
function findExerciseByName(name) {
  var wanted = plainExerciseName(name);
  if (!wanted) return null;
  var mappedId = OLD_EXERCISE_NAME_TO_MOVEKIT[wanted];
  if (mappedId) {
    var mapped = findExerciseById(mappedId);
    if (mapped) return mapped;
  }
  var matches = allExercises().filter(function (exercise) {
    if (plainExerciseName(exercise.name || exercise.nome) === wanted) return true;
    var aliases = exercise.aliases;
    if (Array.isArray(aliases)) return aliases.some(function (a) { return plainExerciseName(a) === wanted; });
    if (typeof aliases === 'string') return aliases.split(/[,;]/).some(function (a) { return plainExerciseName(a) === wanted; });
    return false;
  });
  if (!matches.length) return null;
  // Nome repetido: prefere o par com ilustração RepDB conferida.
  return matches.find(function (exercise) { return !!REPDB_MAP[exercise.id]; }) || matches[0];
}
function findExercise(workoutExercise) {
  if (!workoutExercise || typeof workoutExercise !== 'object') return null;
  return findExerciseById(workoutExercise.customExerciseId || workoutExercise.movekitId || workoutExercise.delavierId) ||
    findExerciseByName(workoutExercise.name) || null;
}

function openEditExerciseModal(wId, sId, eId) {
  if (!window.EXERCICIOS_MOVEKIT) { app.toast('Banco de exercícios não carregado.', true); return; }
  const state = app.getState();
  const w = asObjects(state.workouts).find(function (x) { return x.id === wId; }); if (!w) return;
  const s = sId ? asObjects(w.sessions).find(function (x) { return x.id === sId; }) : null; if (!s) return;
  const ex = asObjects(s.exercises).find(function (x) { return x.id === eId; }); if (!ex) return;
  const f = findExercise(ex);
  const body = '<div class="exercise-editor-intro">' + muscleIllustration(f, true) + '<div><strong>' + app.esc(ex.name || (f ? f.name : 'Exercício')) + '</strong><div class="small muted">' + app.esc(f ? f.grupo : '') + (f && f.musculos ? ' · ' + app.esc(f.musculos) : '') + '</div></div></div>' +
    '<div class="execution-box">' + executionIllustration(f || ex) + '<div class="small"><strong>Como executar:</strong> ' + app.esc(executionCue(f || ex)) + '</div></div>' +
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
return { muscleIllustration: muscleIllustration, executionIllustration: executionIllustration, executionIllustrationSources: executionIllustrationSources, executionCue: executionCue, findExercise: findExercise, findExerciseByName: findExerciseByName, repdbCreditHTML: REPDB_CREDIT_HTML, viewTreino: viewTreino, openWorkoutExercisesModal: openWorkoutExercisesModal, openGroupExercisesForPatient: openGroupExercisesForPatient, openEditExerciseModal: openEditExerciseModal, refreshExerciseGroup: function (group) { if (refreshExerciseGroup) refreshExerciseGroup(group); } };
}

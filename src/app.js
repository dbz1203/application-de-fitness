const STORAGE_KEY = "pulsefit.workouts.v2";
const ACTIVE_KEY = "pulsefit.activeWorkoutId.v2";
const CARDIO_TYPES = new Set(["cardio"]);
const STRETCH_TYPES = new Set(["étirements"]);

const state = {
  tab: "session",
  detailWorkoutId: null,
  editingWorkoutId: null,
  editingSectionId: null,
  editingExercise: null,
  workouts: loadWorkouts(),
  activeWorkoutId: localStorage.getItem(ACTIVE_KEY) || null,
  session: null,
};

const els = {
  title: document.querySelector("#screenTitle"),
  backButton: document.querySelector("#backButton"),
  sessionScreen: document.querySelector("#sessionScreen"),
  workoutsScreen: document.querySelector("#workoutsScreen"),
  sessionView: document.querySelector("#sessionView"),
  workoutsView: document.querySelector("#workoutsView"),
  navItems: document.querySelectorAll(".nav-item"),
  workoutMode: document.querySelector("#workoutMode"),
  workoutModeContent: document.querySelector("#workoutModeContent"),
  workoutModal: document.querySelector("#workoutModal"),
  workoutForm: document.querySelector("#workoutForm"),
  sectionModal: document.querySelector("#sectionModal"),
  sectionForm: document.querySelector("#sectionForm"),
  exerciseModal: document.querySelector("#exerciseModal"),
  exerciseForm: document.querySelector("#exerciseForm"),
};

function uid() {
  return crypto.randomUUID();
}

function now() {
  return new Date().toISOString();
}

function loadWorkouts() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveWorkouts() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.workouts));
    if (state.activeWorkoutId) {
      localStorage.setItem(ACTIVE_KEY, state.activeWorkoutId);
    } else {
      localStorage.removeItem(ACTIVE_KEY);
    }
  } catch {
    alert("Le navigateur n’a pas assez d’espace pour sauvegarder ce média. Essaie avec une image ou une vidéo plus légère.");
  }
}

function sortByOrder(items) {
  return [...items].sort((a, b) => Number(a.order) - Number(b.order));
}

function findWorkout(id) {
  return state.workouts.find((workout) => workout.id === id) || null;
}

function getActiveWorkout() {
  return findWorkout(state.activeWorkoutId);
}

function allExercises(workout) {
  return sortByOrder(workout.sections).flatMap((section) =>
    sortByOrder(section.exercises).map((exercise) => ({ section, exercise })),
  );
}

function exerciseCount(workout) {
  return workout.sections.reduce((total, section) => total + section.exercises.length, 0);
}

function estimateMinutes(workout) {
  const seconds = workout.sections.reduce((sectionTotal, section) => {
    return (
      sectionTotal +
      section.exercises.reduce((exerciseTotal, exercise) => {
        if (isCardioSection(section) || isStretchSection(section)) {
          return exerciseTotal + durationToSeconds(exercise.duration || exercise.stretchDuration);
        }
        const sets = Number(exercise.sets) || 1;
        const rest = Number(exercise.rest) || 0;
        return exerciseTotal + sets * 45 + Math.max(0, sets - 1) * rest;
      }, 0)
    );
  }, 0);
  return Math.max(1, Math.ceil(seconds / 60));
}

function normalizeType(type) {
  return String(type || "").trim().toLowerCase();
}

function isCardioSection(section) {
  return CARDIO_TYPES.has(normalizeType(section?.type));
}

function isStretchSection(section) {
  return STRETCH_TYPES.has(normalizeType(section?.type));
}

function exerciseMode(section) {
  if (isCardioSection(section)) return "cardio";
  if (isStretchSection(section)) return "stretch";
  return "strength";
}

function durationToSeconds(value) {
  const text = String(value || "").trim().toLowerCase().replace(",", ".");
  const number = Number.parseFloat(text);
  if (!Number.isFinite(number)) return 0;
  if (text.includes("min")) return number * 60;
  return number;
}

function exerciseSummary(exercise, section) {
  if (isCardioSection(section)) {
    return [exercise.duration, exercise.power].filter(Boolean).map(escapeHtml).join(" · ");
  }
  if (isStretchSection(section)) {
    return escapeHtml(exercise.duration || exercise.stretchDuration || "");
  }
  return `${exercise.sets} séries · ${exercise.reps} reps · ${exercise.weight} kg · ${exercise.rest}s repos`;
}

function lastPerformanceText(exercise, section) {
  const last = exercise.lastPerformance;
  if (!last) return "";
  if (isCardioSection(section)) {
    return [last.duration, last.power].filter(Boolean).map(escapeHtml).join(" · ");
  }
  if (isStretchSection(section)) {
    return escapeHtml(last.duration || "");
  }
  return `${last.weight} kg · ${last.sets} x ${last.reps}`;
}

function plannedPerformance(exercise, section) {
  if (isCardioSection(section)) {
    return {
      duration: exercise.duration || "",
      power: exercise.power || "",
    };
  }
  if (isStretchSection(section)) {
    return {
      duration: exercise.duration || exercise.stretchDuration || "",
    };
  }
  return {
    sets: Number(exercise.sets) || 1,
    reps: Number(exercise.reps) || 1,
    weight: Number(exercise.weight) || 0,
    rest: Number(exercise.rest) || 0,
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function readMediaFile(file) {
  return new Promise((resolve) => {
    if (!file || !file.name || file.size === 0) {
      resolve({ data: "", name: "" });
      return;
    }

    const reader = new FileReader();
    reader.addEventListener("load", () => resolve({ data: reader.result, name: file.name }));
    reader.addEventListener("error", () => resolve({ data: "", name: "" }));
    reader.readAsDataURL(file);
  });
}

function renderCover(workout, size = "normal") {
  if (workout.coverImage) {
    return `<img class="cover-image ${size}" src="${workout.coverImage}" alt="Image de ${escapeHtml(workout.name)}" />`;
  }

  return `
    <div class="cover-placeholder ${size}">
      <span>${escapeHtml(workout.category || "Fitness")}</span>
    </div>
  `;
}

function renderExerciseRow(exercise, section, editable = false) {
  const sectionId = section.id;
  const lastPerformance = lastPerformanceText(exercise, section);
  return `
    <article class="exercise-row">
      ${
        exercise.image
          ? `<img class="exercise-thumb" src="${exercise.image}" alt="Image de ${escapeHtml(exercise.name)}" />`
          : `<div class="exercise-thumb placeholder-thumb">${escapeHtml(exercise.name.slice(0, 1).toUpperCase())}</div>`
      }
      <div class="exercise-info">
        <strong>${escapeHtml(exercise.name)}</strong>
        <span>${exerciseSummary(exercise, section)}</span>
        ${lastPerformance ? `<p><strong>Dernière séance :</strong> ${lastPerformance}</p>` : ""}
        ${exerciseMode(section) === "strength" && exercise.notes ? `<p>${escapeHtml(exercise.notes)}</p>` : ""}
        ${exercise.video ? `<video class="inline-video" src="${exercise.video}" controls playsinline></video>` : ""}
      </div>
      ${
        editable
          ? `
            <div class="row-actions">
              <button type="button" data-action="move-exercise-up" data-section-id="${sectionId}" data-exercise-id="${exercise.id}">↑</button>
              <button type="button" data-action="move-exercise-down" data-section-id="${sectionId}" data-exercise-id="${exercise.id}">↓</button>
              <button type="button" data-action="edit-exercise" data-section-id="${sectionId}" data-exercise-id="${exercise.id}">Modifier</button>
              <button type="button" data-action="delete-exercise" data-section-id="${sectionId}" data-exercise-id="${exercise.id}">Supprimer</button>
            </div>
          `
          : ""
      }
    </article>
  `;
}

function renderSections(workout, editable = false) {
  if (!workout.sections.length) {
    return `<div class="empty-state">Ajoute une section pour construire cet entraînement.</div>`;
  }

  return sortByOrder(workout.sections)
    .map(
      (section) => `
        <section class="training-section">
          <header class="section-header">
            <div>
              <p class="eyebrow">${escapeHtml(section.type)}</p>
              <h3>${escapeHtml(section.name)}</h3>
            </div>
            ${
              editable
                ? `
                  <div class="row-actions">
                    <button type="button" data-action="move-section-up" data-section-id="${section.id}">↑</button>
                    <button type="button" data-action="move-section-down" data-section-id="${section.id}">↓</button>
                    <button type="button" data-action="edit-section" data-section-id="${section.id}">Modifier</button>
                    <button type="button" data-action="delete-section" data-section-id="${section.id}">Supprimer</button>
                  </div>
                `
                : ""
            }
          </header>
          <div class="exercise-list">
            ${
              section.exercises.length
                ? sortByOrder(section.exercises).map((exercise) => renderExerciseRow(exercise, section, editable)).join("")
                : `<div class="empty-state small">Aucun exercice dans cette section.</div>`
            }
          </div>
        </section>
      `,
    )
    .join("");
}

function renderSessionTab() {
  const workout = getActiveWorkout();
  els.title.textContent = "Séance";
  els.backButton.classList.add("hidden");

  if (!workout) {
    els.sessionView.innerHTML = `
      <div class="empty-state main-empty">
        <strong>${state.workouts.length ? "Choisis un entraînement dans Mes entraînements" : "Tu n’as pas encore d’entraînement"}</strong>
        <button class="primary-button" type="button" data-action="${state.workouts.length ? "go-workouts" : "create-workout"}">
          ${state.workouts.length ? "Voir mes entraînements" : "Créer mon premier entraînement"}
        </button>
      </div>
    `;
    return;
  }

  els.sessionView.innerHTML = `
    <article class="active-card">
      ${renderCover(workout, "large")}
      <div class="card-body">
        <p class="eyebrow">${escapeHtml(workout.category)}</p>
        <h2>${escapeHtml(workout.name)}</h2>
        <p class="muted">${escapeHtml(workout.description)}</p>
        <div class="meta-row">
          <span>${exerciseCount(workout)} exercices</span>
          <span>${estimateMinutes(workout)} min</span>
        </div>
      </div>
    </article>
    <div class="content-block">
      ${renderSections(workout)}
    </div>
    <div class="fixed-action">
      <button class="primary-button wide" type="button" data-action="start-session">Commencer l’entraînement</button>
    </div>
  `;
}

function renderWorkoutsTab() {
  els.title.textContent = state.detailWorkoutId ? "Détail" : "Mes entraînements";
  els.backButton.classList.toggle("hidden", !state.detailWorkoutId);

  if (state.detailWorkoutId) {
    renderWorkoutDetail();
    return;
  }

  els.workoutsView.innerHTML = `
    <div class="section-heading">
      <h2>Mes entraînements</h2>
      <button class="primary-button" type="button" data-action="create-workout">+ Créer un entraînement</button>
    </div>
    <div class="workout-list">
      ${
        state.workouts.length
          ? state.workouts
              .map(
                (workout) => `
                  <button class="workout-card" type="button" data-action="open-workout" data-workout-id="${workout.id}">
                    ${renderCover(workout)}
                    <div class="card-body">
                      <p class="eyebrow">${escapeHtml(workout.category)}</p>
                      <h3>${escapeHtml(workout.name)}</h3>
                      <p class="muted">${escapeHtml(workout.description)}</p>
                      <div class="meta-row">
                        <span>${exerciseCount(workout)} exercices</span>
                        <span>${estimateMinutes(workout)} min</span>
                        ${workout.id === state.activeWorkoutId ? `<span>séance active</span>` : ""}
                      </div>
                    </div>
                  </button>
                `,
              )
              .join("")
          : `
            <div class="empty-state main-empty">
              <strong>Tu n’as pas encore d’entraînement</strong>
              <button class="primary-button" type="button" data-action="create-workout">Créer mon premier entraînement</button>
            </div>
          `
      }
    </div>
  `;
}

function renderWorkoutDetail() {
  const workout = findWorkout(state.detailWorkoutId);
  if (!workout) {
    state.detailWorkoutId = null;
    renderWorkoutsTab();
    return;
  }

  els.workoutsView.innerHTML = `
    <article class="detail-page">
      ${renderCover(workout, "hero")}
      <div class="detail-body">
        <p class="eyebrow">${escapeHtml(workout.category)}</p>
        <h2>${escapeHtml(workout.name)}</h2>
        <p class="muted">${escapeHtml(workout.description)}</p>
        ${workout.video ? `<video class="workout-video" src="${workout.video}" controls playsinline></video>` : ""}
        <div class="meta-row">
          <span>${exerciseCount(workout)} exercices</span>
          <span>${estimateMinutes(workout)} min</span>
        </div>
        <div class="detail-actions">
          <button class="primary-button" type="button" data-action="choose-workout" data-workout-id="${workout.id}">Choisir cette séance</button>
          <button class="secondary-button" type="button" data-action="edit-workout" data-workout-id="${workout.id}">Modifier</button>
          <button class="danger-button" type="button" data-action="delete-workout" data-workout-id="${workout.id}">Supprimer</button>
          <button class="secondary-button" type="button" data-action="add-section" data-workout-id="${workout.id}">Ajouter une section</button>
          <button class="secondary-button" type="button" data-action="add-exercise" data-workout-id="${workout.id}">Ajouter un exercice</button>
        </div>
      </div>
      <div class="content-block">
        ${renderSections(workout, true)}
      </div>
    </article>
  `;
}

function render() {
  els.sessionScreen.classList.toggle("active", state.tab === "session");
  els.workoutsScreen.classList.toggle("active", state.tab === "workouts");
  els.navItems.forEach((item) => item.classList.toggle("active", item.dataset.tab === state.tab));

  if (state.tab === "session") renderSessionTab();
  if (state.tab === "workouts") renderWorkoutsTab();
}

function switchTab(tab) {
  state.tab = tab;
  if (tab !== "workouts") state.detailWorkoutId = null;
  render();
}

function updateOrders(items) {
  sortByOrder(items).forEach((item, index) => {
    item.order = index + 1;
  });
}

function moveItem(items, itemId, direction) {
  const ordered = sortByOrder(items);
  const index = ordered.findIndex((item) => item.id === itemId);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= ordered.length) return false;
  [ordered[index], ordered[nextIndex]] = [ordered[nextIndex], ordered[index]];
  ordered.forEach((item, orderIndex) => {
    item.order = orderIndex + 1;
  });
  return true;
}

function openWorkoutForm(workoutId = null) {
  const workout = findWorkout(workoutId);
  state.editingWorkoutId = workoutId;
  document.querySelector("#workoutModalTitle").textContent = workout ? "Modifier l’entraînement" : "Créer un entraînement";
  els.workoutForm.elements.name.value = workout?.name || "";
  els.workoutForm.elements.description.value = workout?.description || "";
  els.workoutForm.elements.category.value = workout?.category || "";
  els.workoutForm.elements.coverImage.value = "";
  els.workoutForm.elements.video.value = "";
  els.workoutModal.showModal();
}

function closeWorkoutForm() {
  els.workoutModal.close();
  els.workoutForm.reset();
  state.editingWorkoutId = null;
}

function openSectionForm(sectionId = null) {
  const workout = findWorkout(state.detailWorkoutId);
  const section = workout?.sections.find((item) => item.id === sectionId);
  state.editingSectionId = sectionId;
  document.querySelector("#sectionModalTitle").textContent = section ? "Modifier la section" : "Ajouter une section";
  els.sectionForm.elements.name.value = section?.name || "";
  els.sectionForm.elements.type.value = section?.type || "muscle principal";
  els.sectionModal.showModal();
}

function closeSectionForm() {
  els.sectionModal.close();
  els.sectionForm.reset();
  state.editingSectionId = null;
}

function populateSectionSelect(selectedSectionId = "") {
  const workout = findWorkout(state.detailWorkoutId);
  const select = els.exerciseForm.elements.sectionId;
  select.innerHTML = sortByOrder(workout?.sections || [])
    .map((section) => `<option value="${section.id}">${escapeHtml(section.name)}</option>`)
    .join("");
  select.value = selectedSectionId || select.options[0]?.value || "";
  updateExerciseFormFields();
}

function selectedExerciseSection() {
  const workout = findWorkout(state.detailWorkoutId);
  return workout?.sections.find((section) => section.id === els.exerciseForm.elements.sectionId.value) || null;
}

function updateExerciseFormFields() {
  const mode = exerciseMode(selectedExerciseSection());
  els.exerciseForm.querySelectorAll("[data-fields]").forEach((group) => {
    group.classList.toggle("hidden", group.dataset.fields !== mode);
  });
}

function openExerciseForm(sectionId = null, exerciseId = null) {
  const workout = findWorkout(state.detailWorkoutId);
  if (!workout) return;

  if (!workout.sections.length) {
    openSectionForm();
    return;
  }

  const section = workout.sections.find((item) => item.id === sectionId) || sortByOrder(workout.sections)[0];
  const exercise = section?.exercises.find((item) => item.id === exerciseId) || null;
  state.editingExercise = exercise ? { sectionId: section.id, exerciseId: exercise.id } : null;

  document.querySelector("#exerciseModalTitle").textContent = exercise ? "Modifier l’exercice" : "Ajouter un exercice";
  populateSectionSelect(section?.id);
  els.exerciseForm.elements.name.value = exercise?.name || "";
  els.exerciseForm.elements.sets.value = exercise?.sets || 4;
  els.exerciseForm.elements.reps.value = exercise?.reps || 10;
  els.exerciseForm.elements.weight.value = exercise?.weight || 0;
  els.exerciseForm.elements.rest.value = exercise?.rest || 90;
  els.exerciseForm.elements.notes.value = exercise?.notes || "";
  els.exerciseForm.elements.duration.value = exercise?.duration || "";
  els.exerciseForm.elements.power.value = exercise?.power || "";
  els.exerciseForm.elements.stretchDuration.value = exercise?.duration || exercise?.stretchDuration || "";
  els.exerciseForm.elements.image.value = "";
  els.exerciseForm.elements.video.value = "";
  updateExerciseFormFields();
  els.exerciseModal.showModal();
}

function closeExerciseForm() {
  els.exerciseModal.close();
  els.exerciseForm.reset();
  state.editingExercise = null;
}

function deleteWorkout(workoutId) {
  const workout = findWorkout(workoutId);
  if (!workout || !confirm(`Supprimer "${workout.name}" ?`)) return;
  state.workouts = state.workouts.filter((item) => item.id !== workoutId);
  if (state.activeWorkoutId === workoutId) state.activeWorkoutId = state.workouts[0]?.id || null;
  state.detailWorkoutId = null;
  saveWorkouts();
  render();
}

function deleteSection(sectionId) {
  const workout = findWorkout(state.detailWorkoutId);
  const section = workout?.sections.find((item) => item.id === sectionId);
  if (!workout || !section || !confirm(`Supprimer la section "${section.name}" ?`)) return;
  workout.sections = workout.sections.filter((item) => item.id !== sectionId);
  updateOrders(workout.sections);
  workout.updatedAt = now();
  saveWorkouts();
  render();
}

function deleteExercise(sectionId, exerciseId) {
  const workout = findWorkout(state.detailWorkoutId);
  const section = workout?.sections.find((item) => item.id === sectionId);
  const exercise = section?.exercises.find((item) => item.id === exerciseId);
  if (!workout || !section || !exercise || !confirm(`Supprimer "${exercise.name}" ?`)) return;
  section.exercises = section.exercises.filter((item) => item.id !== exerciseId);
  updateOrders(section.exercises);
  workout.updatedAt = now();
  saveWorkouts();
  render();
}

function startSession() {
  const workout = getActiveWorkout();
  const sequence = workout ? allExercises(workout) : [];
  if (!workout || !sequence.length) {
    alert("Ajoute au moins un exercice avant de commencer.");
    return;
  }

  state.session = {
    workoutId: workout.id,
    exerciseIndex: 0,
    currentSet: 1,
    finished: false,
    actuals: Object.fromEntries(
      sequence.map(({ section, exercise }) => [exercise.id, plannedPerformance(exercise, section)]),
    ),
    saved: false,
  };
  renderWorkoutMode();
  els.workoutMode.classList.remove("hidden");
}

function currentSessionExercise() {
  const workout = findWorkout(state.session?.workoutId);
  const sequence = workout ? allExercises(workout) : [];
  return {
    workout,
    sequence,
    current: sequence[state.session?.exerciseIndex || 0],
  };
}

function renderWorkoutMode() {
  if (!state.session) return;
  const { workout, sequence, current } = currentSessionExercise();

  if (state.session.finished || !workout || !current) {
    els.workoutModeContent.innerHTML = `
      <div class="mode-card finish-card">
        <h2>Séance terminée</h2>
        <p class="muted">Bien joué. Ton entraînement est complet.</p>
        <button class="primary-button wide" type="button" data-action="close-session">Fermer</button>
      </div>
    `;
    return;
  }

  const exercise = current.exercise;
  const actual = state.session.actuals[exercise.id] || plannedPerformance(exercise, current.section);
  const lastPerformance = lastPerformanceText(exercise, current.section);
  const mode = exerciseMode(current.section);
  const totalSets = Number(actual.sets || exercise.sets) || 1;

  els.workoutModeContent.innerHTML = `
    <div class="mode-card">
      <p class="eyebrow">${escapeHtml(current.section.name)} · ${state.session.exerciseIndex + 1}/${sequence.length}</p>
      <h2>${escapeHtml(exercise.name)}</h2>
      ${
        exercise.image
          ? `<img class="mode-image" src="${exercise.image}" alt="Image de ${escapeHtml(exercise.name)}" />`
          : `<div class="mode-image placeholder-mode">${escapeHtml(exercise.name.slice(0, 1).toUpperCase())}</div>`
      }
      ${exercise.video ? `<video class="workout-video" src="${exercise.video}" controls playsinline></video>` : ""}
      ${lastPerformance ? `<div class="last-performance"><strong>Dernière séance :</strong><span>${lastPerformance}</span></div>` : ""}
      ${renderSessionInputs(exercise, current.section, actual)}
      ${mode === "strength" && exercise.notes ? `<p class="muted">${escapeHtml(exercise.notes)}</p>` : ""}
      <div class="mode-actions">
        ${mode === "strength" ? `<button class="primary-button wide" type="button" data-action="complete-set">Série terminée</button>` : ""}
        <button class="${mode === "strength" ? "secondary-button" : "primary-button"} wide" type="button" data-action="next-exercise">Exercice suivant</button>
        <button class="danger-button wide" type="button" data-action="finish-session">Terminer la séance</button>
      </div>
    </div>
  `;
}

function renderSessionInputs(exercise, section, actual) {
  if (isCardioSection(section)) {
    return `
      <div class="session-fields">
        <label>
          Durée
          <input data-session-field="duration" value="${escapeHtml(actual.duration || "")}" placeholder="15 min" />
        </label>
        <label>
          Puissance / Résistance
          <input data-session-field="power" value="${escapeHtml(actual.power || "")}" placeholder="Puissance 12" />
        </label>
      </div>
    `;
  }

  if (isStretchSection(section)) {
    return `
      <div class="session-fields">
        <label>
          Durée
          <input data-session-field="duration" value="${escapeHtml(actual.duration || "")}" placeholder="30 sec" />
        </label>
      </div>
    `;
  }

  return `
    <div class="mode-grid">
      <label>
        <strong>${state.session.currentSet}/${actual.sets || exercise.sets}</strong>
        Séries
        <input data-session-field="sets" type="number" min="1" value="${escapeHtml(actual.sets || exercise.sets || 1)}" />
      </label>
      <label>
        Répétitions
        <input data-session-field="reps" type="number" min="1" value="${escapeHtml(actual.reps || exercise.reps || 1)}" />
      </label>
      <label>
        Poids
        <input data-session-field="weight" type="number" min="0" step="0.5" value="${escapeHtml(actual.weight ?? exercise.weight ?? 0)}" />
      </label>
      <label>
        Repos
        <input data-session-field="rest" type="number" min="0" step="15" value="${escapeHtml(actual.rest ?? exercise.rest ?? 0)}" />
      </label>
    </div>
  `;
}

function updateCurrentActual(field, value) {
  const { current } = currentSessionExercise();
  if (!current) return;
  const actual = state.session.actuals[current.exercise.id] || plannedPerformance(current.exercise, current.section);
  actual[field] = ["sets", "reps", "weight", "rest"].includes(field) ? Number(value) || 0 : value;
  state.session.actuals[current.exercise.id] = actual;
  if (field === "sets") {
    state.session.currentSet = Math.min(state.session.currentSet, Math.max(1, Number(actual.sets) || 1));
  }
}

function saveSessionPerformance() {
  if (!state.session || state.session.saved) return;
  const workout = findWorkout(state.session.workoutId);
  if (!workout) return;

  allExercises(workout).forEach(({ section, exercise }) => {
    const actual = state.session.actuals[exercise.id];
    if (!actual) return;
    exercise.lastPerformance = {
      ...actual,
      completedAt: now(),
      sectionType: section.type,
    };
  });

  workout.updatedAt = now();
  state.session.saved = true;
  saveWorkouts();
}

function finishSession() {
  if (!state.session) return;
  saveSessionPerformance();
  state.session.finished = true;
  renderWorkoutMode();
}

function completeSet() {
  const { current } = currentSessionExercise();
  if (!current) return;
  const actual = state.session.actuals[current.exercise.id] || plannedPerformance(current.exercise, current.section);
  const totalSets = Number(actual.sets || current.exercise.sets) || 1;

  if (state.session.currentSet < totalSets) {
    state.session.currentSet += 1;
  } else {
    nextExercise();
    return;
  }
  renderWorkoutMode();
}

function nextExercise() {
  const { sequence } = currentSessionExercise();
  if (state.session.exerciseIndex < sequence.length - 1) {
    state.session.exerciseIndex += 1;
    state.session.currentSet = 1;
  } else {
    finishSession();
    return;
  }
  renderWorkoutMode();
}

function closeSession() {
  state.session = null;
  els.workoutMode.classList.add("hidden");
  render();
}

function handleAction(action, target) {
  const workoutId = target.dataset.workoutId;
  const sectionId = target.dataset.sectionId;
  const exerciseId = target.dataset.exerciseId;
  const workout = findWorkout(state.detailWorkoutId);

  if (action === "go-workouts") switchTab("workouts");
  if (action === "create-workout") openWorkoutForm();
  if (action === "open-workout") {
    state.detailWorkoutId = workoutId;
    render();
  }
  if (action === "choose-workout") {
    state.activeWorkoutId = workoutId;
    saveWorkouts();
    switchTab("session");
  }
  if (action === "edit-workout") openWorkoutForm(workoutId);
  if (action === "delete-workout") deleteWorkout(workoutId);
  if (action === "add-section") openSectionForm();
  if (action === "edit-section") openSectionForm(sectionId);
  if (action === "delete-section") deleteSection(sectionId);
  if (action === "add-exercise") openExerciseForm();
  if (action === "edit-exercise") openExerciseForm(sectionId, exerciseId);
  if (action === "delete-exercise") deleteExercise(sectionId, exerciseId);
  if (action === "move-section-up" && workout && moveItem(workout.sections, sectionId, -1)) {
    workout.updatedAt = now();
    saveWorkouts();
    render();
  }
  if (action === "move-section-down" && workout && moveItem(workout.sections, sectionId, 1)) {
    workout.updatedAt = now();
    saveWorkouts();
    render();
  }
  if (action === "move-exercise-up" && workout) {
    const section = workout.sections.find((item) => item.id === sectionId);
    if (section && moveItem(section.exercises, exerciseId, -1)) {
      workout.updatedAt = now();
      saveWorkouts();
      render();
    }
  }
  if (action === "move-exercise-down" && workout) {
    const section = workout.sections.find((item) => item.id === sectionId);
    if (section && moveItem(section.exercises, exerciseId, 1)) {
      workout.updatedAt = now();
      saveWorkouts();
      render();
    }
  }
  if (action === "start-session") startSession();
  if (action === "complete-set") completeSet();
  if (action === "next-exercise") nextExercise();
  if (action === "finish-session") finishSession();
  if (action === "close-session") closeSession();
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

document.addEventListener("click", (event) => {
  const actionTarget = event.target.closest("[data-action]");
  if (!actionTarget) return;
  handleAction(actionTarget.dataset.action, actionTarget);
});

document.addEventListener("input", (event) => {
  const field = event.target.dataset.sessionField;
  if (field) updateCurrentActual(field, event.target.value);
});

els.navItems.forEach((item) => {
  item.addEventListener("click", () => switchTab(item.dataset.tab));
});

els.backButton.addEventListener("click", () => {
  state.detailWorkoutId = null;
  render();
});

els.exerciseForm.elements.sectionId.addEventListener("change", updateExerciseFormFields);

els.workoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = new FormData(els.workoutForm);
  const coverImage = await readMediaFile(data.get("coverImage"));
  const video = await readMediaFile(data.get("video"));
  const existing = findWorkout(state.editingWorkoutId);

  if (existing) {
    existing.name = data.get("name").trim();
    existing.description = data.get("description").trim();
    existing.category = data.get("category").trim() || "Personnalisé";
    existing.coverImage = coverImage.data || existing.coverImage;
    existing.coverImageName = coverImage.name || existing.coverImageName;
    existing.video = video.data || existing.video;
    existing.videoName = video.name || existing.videoName;
    existing.updatedAt = now();
  } else {
    const newWorkout = {
      id: uid(),
      name: data.get("name").trim(),
      description: data.get("description").trim(),
      category: data.get("category").trim() || "Personnalisé",
      coverImage: coverImage.data,
      coverImageName: coverImage.name,
      video: video.data,
      videoName: video.name,
      sections: [],
      createdAt: now(),
      updatedAt: now(),
    };
    state.workouts.unshift(newWorkout);
    state.detailWorkoutId = newWorkout.id;
  }

  saveWorkouts();
  closeWorkoutForm();
  state.tab = "workouts";
  render();
});

els.sectionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const workout = findWorkout(state.detailWorkoutId);
  if (!workout) return;

  const data = new FormData(els.sectionForm);
  const existing = workout.sections.find((section) => section.id === state.editingSectionId);

  if (existing) {
    existing.name = data.get("name").trim();
    existing.type = data.get("type");
  } else {
    workout.sections.push({
      id: uid(),
      name: data.get("name").trim(),
      type: data.get("type"),
      order: workout.sections.length + 1,
      exercises: [],
    });
  }

  workout.updatedAt = now();
  saveWorkouts();
  closeSectionForm();
  render();
});

els.exerciseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const workout = findWorkout(state.detailWorkoutId);
  if (!workout) return;

  const data = new FormData(els.exerciseForm);
  const nextSection = workout.sections.find((section) => section.id === data.get("sectionId"));
  if (!nextSection) return;

  const image = await readMediaFile(data.get("image"));
  const video = await readMediaFile(data.get("video"));
  const mode = exerciseMode(nextSection);
  const previous = state.editingExercise
    ? workout.sections
        .find((section) => section.id === state.editingExercise.sectionId)
        ?.exercises.find((exercise) => exercise.id === state.editingExercise.exerciseId)
    : null;

  const payload = {
    id: previous?.id || uid(),
    name: data.get("name").trim(),
    image: image.data || previous?.image || "",
    imageName: image.name || previous?.imageName || "",
    video: video.data || previous?.video || "",
    videoName: video.name || previous?.videoName || "",
    duration: mode === "stretch" ? data.get("stretchDuration").trim() : data.get("duration").trim(),
    power: mode === "cardio" ? data.get("power").trim() : "",
    sets: mode === "strength" ? Number(data.get("sets")) || 1 : previous?.sets || 1,
    reps: mode === "strength" ? Number(data.get("reps")) || 1 : previous?.reps || 1,
    weight: mode === "strength" ? Number(data.get("weight")) || 0 : previous?.weight || 0,
    rest: mode === "strength" ? Number(data.get("rest")) || 0 : previous?.rest || 0,
    notes: mode === "strength" ? data.get("notes").trim() : "",
    lastPerformance: previous?.lastPerformance || null,
    order: previous?.order || nextSection.exercises.length + 1,
  };

  if (previous && state.editingExercise.sectionId !== nextSection.id) {
    const oldSection = workout.sections.find((section) => section.id === state.editingExercise.sectionId);
    oldSection.exercises = oldSection.exercises.filter((exercise) => exercise.id !== previous.id);
    updateOrders(oldSection.exercises);
    payload.order = nextSection.exercises.length + 1;
    nextSection.exercises.push(payload);
  } else if (previous) {
    const index = nextSection.exercises.findIndex((exercise) => exercise.id === previous.id);
    nextSection.exercises[index] = payload;
  } else {
    nextSection.exercises.push(payload);
  }

  updateOrders(nextSection.exercises);
  workout.updatedAt = now();
  saveWorkouts();
  closeExerciseForm();
  render();
});

["cancelWorkoutForm", "closeWorkoutForm"].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("click", closeWorkoutForm);
});
["cancelSectionForm", "closeSectionForm"].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("click", closeSectionForm);
});
["cancelExerciseForm", "closeExerciseForm"].forEach((id) => {
  document.querySelector(`#${id}`).addEventListener("click", closeExerciseForm);
});

if (state.activeWorkoutId && !findWorkout(state.activeWorkoutId)) {
  state.activeWorkoutId = null;
  saveWorkouts();
}

render();
registerServiceWorker();

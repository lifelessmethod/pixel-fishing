import { LOCATIONS, RARITIES, MUTATIONS, FISH, UPGRADES, WEATHERS, weatherFor, upgradeCost } from "./data.js";
import { SoundEngine } from "./audio.js";
import { initCodeInspector } from "./inspector.js";

const canvas = document.querySelector("#gameCanvas");
let ctx = canvas.getContext("2d", { alpha: false });
ctx.imageSmoothingEnabled = false;

const $ = (selector) => document.querySelector(selector);
const ui = {
  score: $("#scoreValue"), coins: $("#coinsValue"), caught: $("#caughtValue"),
  weather: $("#weatherValue"), weatherText: $("#weatherText"), depth: $("#depthValue"), location: $("#locationCaption"),
  phase: $("#phaseCaption"), action: $("#actionButton"), hint: $("#actionHint"),
  title: $("#titleOverlay"), start: $("#startButton"), toast: $("#toast"),
  locations: $("#locationList"), quest: $("#questText"), questProgress: $("#questProgress"),
  lastCatch: $("#lastCatch"), modalBackdrop: $("#modalBackdrop"), modal: $("#modal"),
  sound: $("#soundButton"), pause: $("#pauseButton"), live: $("#liveStatus")
};

const STORAGE_KEY = "sea-pixel-fishing-v1";
const VERSION = 1;
const sound = new SoundEngine();
const query = new URLSearchParams(location.search);
let seed = Number(query.get("seed")) || ((Date.now() ^ 0x9e3779b9) >>> 0);

// Все случайные события проходят через один генератор: удобно повторять тесты.
function random() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const formatNumber = (value) => Math.floor(value).toLocaleString("ru-RU");

function freshSave() {
  return {
    version: VERSION, score: 0, coins: 0, totalCaught: 0, bestWeight: 0,
    unlocked: [true, false, false], location: 0,
    upgrades: { rod: 0, reel: 0, line: 0, lure: 0 },
    discovered: [], records: {},
    lastCatch: null, kingCaught: false, sound: true
  };
}

function loadSave() {
  const clean = freshSave();
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!raw || raw.version !== VERSION) return clean;
    for (const key of ["score", "coins", "totalCaught", "bestWeight"]) {
      if (Number.isFinite(raw[key]) && raw[key] >= 0) clean[key] = raw[key];
    }
    clean.location = clamp(Number(raw.location) || 0, 0, 2);
    clean.unlocked = clean.unlocked.map((value, i) => Boolean(raw.unlocked?.[i]) || i === 0);
    if (!clean.unlocked[clean.location]) clean.location = 0;
    for (const upgrade of UPGRADES) {
      clean.upgrades[upgrade.id] = clamp(Math.floor(Number(raw.upgrades?.[upgrade.id]) || 0), 0, upgrade.max);
    }
    clean.kingCaught = Boolean(raw.kingCaught);
    clean.sound = raw.sound !== false;
    clean.discovered = Array.isArray(raw.discovered) ? [...new Set(raw.discovered.filter((id) => FISH.some((fish) => fish.id === id)))] : [];
    clean.records = raw.records && typeof raw.records === "object" ? raw.records : {};
    if (raw.lastCatch && typeof raw.lastCatch.name === "string") {
      clean.lastCatch = raw.lastCatch;
      if (!clean.discovered.includes(raw.lastCatch.id)) clean.discovered.push(raw.lastCatch.id);
    }
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }
  return clean;
}

let save = loadSave();
sound.enabled = save.sound;
let hasSave = save.totalCaught > 0 || save.score > 0 || save.coins > 0;

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(save)); }
  catch { showToast("Не удалось сохранить прогресс"); }
}

const game = {
  mode: "title", phase: "idle", returnMode: "playing",
  meter: 0, meterDirection: 1, accuracy: 0, castTime: 0,
  waitTime: 0, biteWindow: 0, depth: 0, hookX: 330, hookY: 86,
  fish: null, tension: 20, reelProgress: 10, fightTime: 0,
  inputHeld: false,
  weatherId: "clear", weatherTime: 55,
  catchTime: 0, shake: 0, flash: 0, elapsed: 0,
  uiTimer: 0, toastTimer: 0, fps: 60, frames: 0, fpsTime: 0
};

const ambientFish = Array.from({ length: 12 }, () => ({
  x: random() * 480, y: 115 + random() * 140, speed: 3 + random() * 7,
  size: 1 + Math.floor(random() * 3), direction: random() > 0.5 ? 1 : -1,
  tone: Math.floor(random() * 3)
}));
const bubbles = Array.from({ length: 24 }, () => ({
  x: random() * 480, y: 90 + random() * 180, speed: 4 + random() * 8, size: random() > 0.7 ? 2 : 1
}));
const particles = Array.from({ length: 72 }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, color: "#fff", size: 1 }));

function spawnParticles(x, y, color, count = 10, splash = false) {
  let spawned = 0;
  for (const p of particles) {
    if (p.active) continue;
    p.active = true; p.x = x; p.y = y;
    p.vx = (random() - 0.5) * (splash ? 65 : 42);
    p.vy = splash ? -25 - random() * 55 : (random() - 0.5) * 38;
    p.life = 0.45 + random() * 0.55; p.color = color; p.size = random() > 0.65 ? 2 : 1;
    if (++spawned >= count) break;
  }
}

function showToast(text, duration = 1.8) {
  ui.toast.textContent = text;
  ui.toast.hidden = false;
  ui.live.textContent = text;
  game.toastTimer = duration;
}

function resetFishing() {
  game.phase = "idle"; game.fish = null; game.depth = 0;
  game.hookY = 86; game.inputHeld = false; game.accuracy = 0;
  game.tension = 20; game.reelProgress = 10;
}

function startGame() {
  sound.unlock();
  game.mode = "playing";
  resetFishing();
  ui.title.hidden = true;
  closeModal(false);
  updateInterface(true);
  showToast("Останови шкалу рядом со 100%");
}

function currentWeather() { return weatherFor(save.location, game.weatherId); }

function setWeather(id, notify = true) {
  game.weatherId = weatherFor(save.location, id).id;
  game.weatherTime = 75 + random() * 55;
  if (notify) {
    const weather = currentWeather();
    showToast(`Погода: ${weather.name}. ${weather.description}`, 3.2);
    sound.play(weather.id === "clear" ? "click" : "perfect");
  }
  updateInterface(true);
}

function changeWeather() {
  const options = WEATHERS.filter((weather) => weather.location === save.location && weather.id !== game.weatherId);
  const next = options[Math.floor(random() * options.length)];
  setWeather(next.id);
}

function maxDepth() { return 55 + save.upgrades.rod * 10; }

function chooseMutation() {
  let roll = random() - save.upgrades.lure * 0.009;
  for (let i = MUTATIONS.length - 1; i >= 1; i--) {
    if (roll < MUTATIONS[i].chance) return MUTATIONS[i];
  }
  return MUTATIONS[0];
}

function createFish(depth) {
  const location = save.location;
  const weather = currentWeather();
  const candidates = FISH.filter((fish) => fish.location === location && !fish.legendary && fish.minDepth <= depth);
  const available = candidates.length ? candidates : FISH.filter((fish) => fish.location === location && !fish.legendary && fish.minDepth === 0);
  const kingBonus = weather.fish.includes("king") ? 3.5 : 1;
  if (location === 2 && depth >= 96 && random() < (0.025 + save.upgrades.lure * 0.01) * kingBonus) {
    return buildCatch(FISH.find((fish) => fish.legendary), depth);
  }
  const weights = { common: 58, uncommon: 25, rare: 10, epic: 3.5 };
  const weightFor = (fish) => (weights[fish.rarity] + (fish.rarity === "common" ? 0 : save.upgrades.lure * 1.4)) * (weather.fish.includes(fish.id) ? 5 : 1);
  let total = 0;
  for (const fish of available) total += weightFor(fish);
  let roll = random() * total;
  let selected = available[0];
  for (const fish of available) {
    roll -= weightFor(fish);
    if (roll <= 0) { selected = fish; break; }
  }
  return buildCatch(selected, depth);
}

function buildCatch(species, depth) {
  const weight = species.min + (species.max - species.min) * (0.12 + Math.pow(random(), 1.8) * 0.88);
  const mutation = chooseMutation();
  const rarity = RARITIES[species.rarity];
  const points = Math.round(species.base * (0.65 + weight / species.max) * rarity.multiplier * mutation.multiplier * (1 + depth / 170));
  return {
    id: species.id, name: species.name, rarity: species.rarity, rarityName: rarity.name,
    weight, points, mutation: mutation.id, mutationName: mutation.name,
    depth: Math.round(depth), color: mutation.color || species.color,
    shape: species.shape, difficulty: species.difficulty,
    legendary: Boolean(species.legendary)
  };
}

function doAction() {
  if (game.mode !== "playing") return;
  sound.unlock();
  if (game.phase === "idle") {
    game.phase = "charging"; game.meter = 0; game.meterDirection = 1;
    sound.play("click");
  } else if (game.phase === "charging") {
    game.accuracy = Math.round(game.meter);
    game.depth = Math.round(12 + (maxDepth() - 12) * game.accuracy / 100);
    game.hookX = 285 + game.accuracy * 0.85;
    game.castTime = 0; game.phase = "casting";
    sound.play(game.accuracy >= 97 ? "perfect" : "cast");
    if (game.accuracy >= 97) showToast("Идеальный заброс: 100% глубины");
  } else if (game.phase === "bite") {
    game.phase = "reeling";
    game.fish = createFish(game.depth);
    game.tension = 22; game.reelProgress = 12; game.fightTime = 0;
    game.shake = 0.16;
    spawnParticles(game.hookX, game.hookY, "#d9f3e9", 12, true);
    sound.play("cast");
  }
}

function loseFish(reason) {
  sound.play("fail");
  showToast(reason);
  spawnParticles(game.hookX, game.hookY, "#ef6f6c", 8);
  resetFishing();
}

function landFish() {
  const fish = game.fish;
  game.phase = "caught"; game.catchTime = 2.6; game.inputHeld = false;
  save.score += fish.points;
  const coins = Math.max(4, Math.round(fish.points * 0.27));
  const isNewSpecies = !save.discovered.includes(fish.id);
  if (isNewSpecies) save.discovered.push(fish.id);
  const record = save.records[fish.id] || { count: 0, maxWeight: 0 };
  record.count = Math.floor(Number(record.count) || 0) + 1;
  record.maxWeight = Math.max(Number(record.maxWeight) || 0, fish.weight);
  save.records[fish.id] = record;
  save.coins += coins; save.totalCaught++;
  save.bestWeight = Math.max(save.bestWeight, fish.weight);
  save.lastCatch = { ...fish, coins };
  if (fish.legendary) save.kingCaught = true;
  hasSave = true;
  persist();
  spawnParticles(game.hookX, 88, fish.color, fish.legendary ? 36 : 22, true);
  game.flash = fish.legendary ? 0.5 : 0.18;
  game.shake = fish.legendary ? 0.5 : 0.2;
  sound.play(fish.rarity === "epic" || fish.legendary ? "rare" : "catch");
  showToast(isNewSpecies ? `Новый вид в журнале: ${fish.name}!` : `+${formatNumber(fish.points)} очков · +${coins} монет`, 2.8);
  updateInterface(true);
}

function showVictory() {
  game.mode = "victory";
  openVictory();
}

function locationButtons() {
  ui.locations.replaceChildren();
  LOCATIONS.forEach((location, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `location-button${save.location === index ? " active" : ""}`;
    button.dataset.location = String(index);
    button.dataset.code = "selectLocation";
    const status = save.unlocked[index] ? (save.location === index ? "ВЫБРАНО" : "ОТКРЫТО") : `${location.cost} М · ${location.requiredCatch} РЫБ`;
    button.innerHTML = `<span>${location.name}</span><small>${status}</small>`;
    button.setAttribute("aria-pressed", String(save.location === index));
    ui.locations.append(button);
  });
}

function selectLocation(index) {
  if (game.mode !== "playing" || game.phase !== "idle") {
    showToast("Локацию можно сменить только перед забросом");
    return;
  }
  const location = LOCATIONS[index];
  if (!save.unlocked[index]) {
    if (save.totalCaught < location.requiredCatch) {
      showToast(`Нужно поймать рыбы: ${save.totalCaught}/${location.requiredCatch}`);
      return;
    }
    if (save.coins < location.cost) {
      showToast(`Нужно ещё ${location.cost - save.coins} монет`);
      return;
    }
    save.coins -= location.cost;
    save.unlocked[index] = true;
    sound.play("buy");
    showToast(`Открыта локация: ${location.name}`);
  }
  save.location = index;
  setWeather("clear", false);
  persist();
  updateInterface(true);
}

function lastCatchCard() {
  const fish = save.lastCatch;
  if (!fish) {
    ui.lastCatch.innerHTML = '<div class="catch-empty">Садок пока пуст.<br>Первый заброс ждёт.</div>';
    return;
  }
  const rarity = RARITIES[fish.rarity] || RARITIES.common;
  ui.lastCatch.innerHTML = `
    <div class="catch-name">${fish.name}</div>
    <div class="catch-tags"><span class="tag" style="color:${rarity.color}">${rarity.name}</span>${fish.mutation !== "none" ? `<span class="tag">${fish.mutationName}</span>` : ""}</div>
    <div class="catch-details"><span>Масса: <b>${fish.weight.toFixed(2)} кг</b></span><span>Глубина: <b>${fish.depth} м</b></span><span>Награда: <b>+${formatNumber(fish.points)} очков</b></span></div>`;
}

function phaseText() {
  const map = {
    idle: ["ЗАБРОСИТЬ УДОЧКУ", "Нажми действие, затем останови шкалу рядом со 100%."],
    charging: ["ОСТАНОВИТЬ ШКАЛУ", `Точность заброса: ${Math.round(game.meter)}%. Цель — 100%.`],
    casting: ["ЛЕСКА ОПУСКАЕТСЯ", `Приманка направляется на глубину ${game.depth} м.`],
    waiting: ["ЖДЁМ КЛЁВ", "Смотри на поплавок. При знаке ! нажми действие."],
    bite: ["ПОДСЕЧЬ!", "Клёв! Нажми действие, пока рыба не ушла."],
    reeling: [game.inputHeld ? "ТЯНЕМ ЛЕСКУ" : "УДЕРЖИВАТЬ ДЛЯ ПОДТЯЖКИ", "Удерживай для подтяжки, отпускай при высоком натяжении."],
    caught: ["УЛОВ НА БОРТУ", "Награда уже добавлена в садок и статистику."]
  };
  return map[game.phase] || map.idle;
}

function updateInterface(force = false) {
  if (!force && game.uiTimer > 0) return;
  game.uiTimer = 0.08;
  ui.score.textContent = formatNumber(save.score);
  ui.coins.textContent = formatNumber(save.coins);
  ui.caught.textContent = formatNumber(save.totalCaught);
  const weather = currentWeather();
  ui.weather.textContent = weather.name;
  ui.weatherText.innerHTML = `<strong>${weather.name}</strong><br>${weather.description}. Событие действует ещё ${Math.ceil(game.weatherTime)} с.`;
  ui.depth.textContent = game.depth ? `${game.depth} м` : "—";
  ui.location.textContent = LOCATIONS[save.location].name.toUpperCase();
  const [actionText, hint] = phaseText();
  ui.action.textContent = actionText;
  ui.hint.textContent = hint;
  ui.action.disabled = game.mode !== "playing" || ["casting", "waiting", "caught"].includes(game.phase);
  ui.pause.disabled = game.mode === "title" || game.mode === "victory";
  ui.sound.textContent = sound.enabled ? "ЗВУК: ДА" : "ЗВУК: НЕТ";
  ui.sound.setAttribute("aria-pressed", String(sound.enabled));
  ui.phase.textContent = game.phase === "reeling" ? `НАТЯЖЕНИЕ ${Math.round(game.tension)}%` : "ПРОБЕЛ / КЛИК — ДЕЙСТВИЕ";
  if (force) { locationButtons(); lastCatchCard(); }
  if (save.kingCaught) {
    ui.quest.innerHTML = "<strong>Король глубин пойман!</strong><br>Можно продолжать коллекцию и улучшать рекорды.";
    ui.questProgress.style.width = "100%";
  } else if (!save.unlocked[1]) {
    ui.quest.innerHTML = "Открой <strong>Коралловый риф</strong>: поймай 12 рыб и накопи 900 монет.";
    ui.questProgress.style.width = `${Math.round((Math.min(1, save.totalCaught / 12) * 0.18 + Math.min(1, save.coins / 900) * 0.12) * 100)}%`;
  } else if (!save.unlocked[2]) {
    ui.quest.innerHTML = "Открой <strong>Северную бездну</strong>: поймай 35 рыб и накопи 3000 монет.";
    ui.questProgress.style.width = `${Math.round(30 + Math.min(1, save.totalCaught / 35) * 20 + Math.min(1, save.coins / 3000) * 15)}%`;
  } else if (save.upgrades.rod < 5) {
    ui.quest.innerHTML = "Улучши <strong>удилище до 5 уровня</strong>: Король глубин живёт не выше 96 метров.";
    ui.questProgress.style.width = `${65 + save.upgrades.rod * 5}%`;
  } else {
    ui.quest.innerHTML = "Поймай <strong>Короля глубин</strong> от 96 м. Во время северного сияния его шанс заметно выше.";
    ui.questProgress.style.width = "95%";
  }
}

function openModal(html, kind, returnMode = game.mode) {
  game.returnMode = returnMode;
  ui.modal.innerHTML = html;
  ui.modal.dataset.kind = kind;
  ui.modal.classList.toggle("wide", kind === "journal");
  ui.modalBackdrop.hidden = false;
  requestAnimationFrame(() => {
    ui.modal.scrollTop = 0;
    ui.modal.querySelector("button")?.focus({ preventScroll: true });
  });
}

function closeModal(restore = true) {
  ui.modalBackdrop.hidden = true;
  ui.modal.replaceChildren();
  if (restore && game.mode === "modal") game.mode = game.returnMode;
  updateInterface(true);
}

function openJournal() {
  if (game.mode === "victory") return;
  const returnMode = game.mode;
  game.mode = "modal";
  const entries = FISH.map((fish) => {
    const unlocked = save.discovered.includes(fish.id);
    const location = LOCATIONS[fish.location].name;
    const portrait = `<canvas class="fish-portrait" width="72" height="48" data-portrait="${fish.id}" role="img" aria-label="${unlocked ? `Портрет: ${fish.name}` : "Силуэт неизвестной рыбы"}"></canvas>`;
    if (!unlocked) {
      return `<article class="fish-entry locked" data-code="openJournal">${portrait}<div class="fish-entry-info"><h3>Неизвестный вид</h3><p>${location} · глубина от ${fish.minDepth} м</p><p>Запись откроется после первой поимки.</p></div></article>`;
    }
    const record = save.records[fish.id] || { count: 1, maxWeight: 0 };
    const preferred = WEATHERS.filter((weather) => weather.fish.includes(fish.id)).map((weather) => weather.name).join(", ");
    const activeBonus = currentWeather().fish.includes(fish.id);
    return `<article class="fish-entry" data-code="openJournal">${portrait}<div class="fish-entry-info"><h3>${fish.name}</h3><div class="catch-tags"><span class="tag" style="color:${RARITIES[fish.rarity].color}">${RARITIES[fish.rarity].name}</span><span class="tag">${location}</span></div><p>Глубина: от ${fish.minDepth} м · масса: ${fish.min}–${fish.max} кг</p><p>${preferred ? `Любимая погода: ${preferred}` : "Погодных предпочтений нет"}</p>${activeBonus ? '<div class="weather-bonus">Сейчас шанс поимки увеличен в 5 раз</div>' : ""}<div class="fish-record">Поймано: ${record.count} · рекорд: ${Number(record.maxWeight).toFixed(2)} кг</div></div></article>`;
  }).join("");
  openModal(`<h2 id="modalTitle">Журнал рыбака</h2><div class="journal-summary"><span>Открыто видов: <strong>${save.discovered.length}/${FISH.length}</strong></span><span>Новые записи появляются после поимки</span></div><div class="journal-list">${entries}</div><div class="modal-actions"><button class="primary" type="button" data-close>ЗАКРЫТЬ ЖУРНАЛ</button></div>`, "journal", returnMode);
  paintJournalPortraits();
}

function paintJournalPortraits() {
  // Портреты используют тот же спрайт, что и рыба на игровом Canvas.
  for (const portrait of ui.modal.querySelectorAll("[data-portrait]")) {
    const species = FISH.find((fish) => fish.id === portrait.dataset.portrait);
    const unlocked = save.discovered.includes(species.id);
    const portraitContext = portrait.getContext("2d");
    portraitContext.imageSmoothingEnabled = false;
    portraitContext.fillStyle = "#09131f";
    portraitContext.fillRect(0, 0, portrait.width, portrait.height);
    const gameContext = ctx;
    try {
      ctx = portraitContext;
      drawFish({ ...species, color: unlocked ? species.color : "#294354", mutation: "none" }, 36, 25, 1.35, 1);
    } finally {
      ctx = gameContext;
    }
  }
}

function openShop() {
  if (game.mode === "victory") return;
  const returnMode = game.mode;
  game.mode = "modal";
  renderShop(returnMode);
}

function renderShop(returnMode = game.returnMode) {
  const rows = UPGRADES.map((upgrade) => {
    const level = save.upgrades[upgrade.id];
    const maxed = level >= upgrade.max;
    const cost = maxed ? 0 : upgradeCost(upgrade, level);
    return `<div class="upgrade" data-code="buyUpgrade"><div><h3>${upgrade.name}</h3><p>${upgrade.description}</p><div class="upgrade-level">Уровень ${level}/${upgrade.max}</div></div><button type="button" data-upgrade="${upgrade.id}" ${maxed || save.coins < cost ? "disabled" : ""}>${maxed ? "МАКСИМУМ" : `${cost} МОНЕТ`}</button></div>`;
  }).join("");
  openModal(`<h2 id="modalTitle">Морская мастерская</h2><p>Баланс: <strong>${formatNumber(save.coins)} монет</strong>. Улучшения действуют сразу.</p><div class="upgrade-list">${rows}</div><div class="modal-actions"><button class="primary" type="button" data-close>НАЗАД К РЫБАЛКЕ</button></div>`, "shop", returnMode);
}

function buyUpgrade(id) {
  const upgrade = UPGRADES.find((item) => item.id === id);
  if (!upgrade) return;
  const level = save.upgrades[id];
  if (level >= upgrade.max) return;
  const cost = upgradeCost(upgrade, level);
  if (save.coins < cost) { showToast("Недостаточно монет"); return; }
  save.coins -= cost; save.upgrades[id]++;
  hasSave = true; persist(); sound.play("buy");
  renderShop(game.returnMode);
  updateInterface(true);
}

function openPause() {
  if (game.mode !== "playing") return;
  game.mode = "paused"; game.inputHeld = false;
  openModal(`<h2 id="modalTitle">Пауза</h2><p>Рыбалка, погода и натяжение лески остановлены.</p><div class="modal-actions"><button class="primary" type="button" data-resume>ПРОДОЛЖИТЬ</button><button type="button" data-shop>СНАСТИ</button><button class="danger" type="button" data-restart>ПЕРЕЗАПУСК</button></div>`, "pause", "playing");
}

function openRestart() {
  if (game.mode === "title" && !hasSave) return;
  const returnMode = game.mode;
  game.mode = "modal"; game.inputHeld = false;
  openModal(`<h2 id="modalTitle">Начать заново?</h2><p>Все очки, монеты, улов, локации и улучшения будут удалены. Это действие нельзя отменить.</p><div class="modal-actions"><button class="danger" type="button" data-confirm-restart>УДАЛИТЬ ПРОГРЕСС</button><button class="primary" type="button" data-close>ОТМЕНА</button></div>`, "restart", returnMode);
}

function confirmRestart() {
  localStorage.removeItem(STORAGE_KEY);
  save = freshSave(); hasSave = false;
  sound.enabled = true; seed = ((Date.now() ^ 0x9e3779b9) >>> 0);
  game.mode = "playing";
  setWeather("clear", false);
  resetFishing(); closeModal(false); ui.title.hidden = true;
  updateInterface(true); showToast("Новая игра начата");
}

function openVictory() {
  openModal(`<h2 id="modalTitle">Легенда поймана!</h2><p>Король глубин на борту. Экспедиция завершена, но ты можешь продолжить ловлю, собирать мутации и ставить рекорды.</p><div class="result-grid"><div class="result-cell"><b>${formatNumber(save.score)}</b><span>ВСЕГО ОЧКОВ</span></div><div class="result-cell"><b>${save.totalCaught}</b><span>ВСЕГО РЫБ</span></div><div class="result-cell"><b>${save.bestWeight.toFixed(1)}</b><span>РЕКОРД, КГ</span></div></div><div class="modal-actions"><button class="primary" type="button" data-continue>ПРОДОЛЖИТЬ ЛОВЛЮ</button><button type="button" data-title>В ГЛАВНОЕ МЕНЮ</button></div>`, "victory", "victory");
}

function update(dt) {
  game.elapsed += dt;
  game.uiTimer -= dt;
  game.frames++; game.fpsTime += dt;
  if (game.fpsTime >= 1) { game.fps = Math.round(game.frames / game.fpsTime); game.frames = 0; game.fpsTime = 0; }
  if (game.toastTimer > 0) {
    game.toastTimer -= dt;
    if (game.toastTimer <= 0) ui.toast.hidden = true;
  }
  game.shake = Math.max(0, game.shake - dt);
  game.flash = Math.max(0, game.flash - dt);

  for (const fish of ambientFish) {
    fish.x += fish.speed * fish.direction * dt;
    if (fish.direction > 0 && fish.x > 500) fish.x = -20;
    if (fish.direction < 0 && fish.x < -20) fish.x = 500;
  }
  for (const bubble of bubbles) {
    bubble.y -= bubble.speed * dt;
    if (bubble.y < 90) { bubble.y = 265; bubble.x = random() * 480; }
  }
  for (const p of particles) {
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) { p.active = false; continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 70 * dt;
  }

  sound.update(dt, game.mode === "playing");
  if (game.mode !== "playing") { updateInterface(); return; }

  game.weatherTime -= dt;
  if (game.weatherTime <= 0) changeWeather();

  if (game.phase === "charging") {
    game.meter += game.meterDirection * (92 + save.location * 8) * dt;
    if (game.meter >= 100) { game.meter = 100; game.meterDirection = -1; }
    if (game.meter <= 0) { game.meter = 0; game.meterDirection = 1; }
  } else if (game.phase === "casting") {
    game.castTime += dt;
    const t = clamp(game.castTime / 0.85, 0, 1);
    game.hookY = 86 + (game.depth / maxDepth()) * 145 * (t * t * (3 - 2 * t));
    if (t >= 1) {
      game.phase = "waiting";
      game.waitTime = Math.max(0.75, 1.5 + random() * 1.8 - save.upgrades.lure * 0.16);
      spawnParticles(game.hookX, 88, "#b7e4df", 9, true);
    }
  } else if (game.phase === "waiting") {
    game.waitTime -= dt;
    if (game.waitTime <= 0) {
      game.phase = "bite"; game.biteWindow = 0.88 + save.upgrades.lure * 0.05;
      game.shake = 0.12; sound.play("bite");
    }
  } else if (game.phase === "bite") {
    game.biteWindow -= dt;
    if (game.biteWindow <= 0) loseFish("Рыба ушла с приманкой");
  } else if (game.phase === "reeling") {
    const fish = game.fish;
    game.fightTime += dt;
    const capacity = 18 + save.upgrades.rod * 12;
    const overload = Math.max(0, fish.weight - capacity) / Math.max(1, capacity);
    if (game.inputHeld) {
      game.tension += (17 + fish.difficulty * 10 + overload * 20 - save.upgrades.line * 1.5) * dt;
      let speed = 16 + save.upgrades.reel * 3.2 - fish.difficulty * 2.3;
      if (game.tension > 82) speed *= 0.5;
      game.reelProgress += speed * dt;
    } else {
      game.tension -= (25 + save.upgrades.line * 3.2) * dt;
      game.reelProgress -= (1.1 + fish.difficulty * 1.3) * dt;
    }
    game.tension = clamp(game.tension, 0, 105);
    game.reelProgress = clamp(game.reelProgress, 0, 100);
    game.hookY = 86 + (1 - game.reelProgress / 100) * (game.depth / maxDepth()) * 145;
    if (game.tension >= 100) loseFish("Леска порвалась от натяжения");
    else if (game.reelProgress >= 100) landFish();
    else if (game.fightTime > 3 && game.reelProgress <= 0) loseFish("Рыба сорвалась с крючка");
  } else if (game.phase === "caught") {
    game.catchTime -= dt;
    if (game.catchTime <= 0) {
      if (game.fish?.legendary) showVictory();
      else resetFishing();
    }
  }
  updateInterface();
}

function toggleSound() {
  sound.enabled = !sound.enabled;
  save.sound = sound.enabled; persist();
  if (sound.enabled) { sound.unlock(); sound.play("click"); }
  updateInterface(true);
}

ui.start.addEventListener("click", startGame);
ui.action.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  if (game.phase === "reeling" && game.mode === "playing") game.inputHeld = true;
  else doAction();
});
canvas.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  if (game.phase === "reeling" && game.mode === "playing") game.inputHeld = true;
  else doAction();
});
window.addEventListener("pointerup", () => { game.inputHeld = false; });
window.addEventListener("pointercancel", () => { game.inputHeld = false; });

window.addEventListener("keydown", (event) => {
  if (["Space", "ArrowUp", "ArrowDown"].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  if (event.code === "Space") {
    if (ui.modalBackdrop.hidden && game.mode === "playing") {
      if (game.phase === "reeling") game.inputHeld = true;
      else doAction();
    } else if (game.mode === "title") startGame();
  }
  if (event.code === "KeyP" || event.code === "Escape") {
    if (game.mode === "playing") openPause();
    else if (game.mode === "paused") { game.mode = "playing"; closeModal(false); }
    else if (game.mode === "modal" && ["shop", "journal", "restart"].includes(ui.modal.dataset.kind)) closeModal();
  }
  if (event.code === "KeyM") toggleSound();
});
window.addEventListener("keyup", (event) => { if (event.code === "Space") game.inputHeld = false; });
window.addEventListener("blur", () => { game.inputHeld = false; });
document.addEventListener("visibilitychange", () => { if (document.hidden && game.mode === "playing") openPause(); });

$("#journalButton").addEventListener("click", openJournal);
$("#shopButton").addEventListener("click", openShop);
$("#soundButton").addEventListener("click", toggleSound);
$("#pauseButton").addEventListener("click", openPause);
$("#restartButton").addEventListener("click", openRestart);
ui.locations.addEventListener("click", (event) => {
  const button = event.target.closest("[data-location]");
  if (button) selectLocation(Number(button.dataset.location));
});
ui.modal.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.upgrade) buyUpgrade(button.dataset.upgrade);
  if (button.hasAttribute("data-close")) {
    if (game.mode === "paused") game.mode = "playing";
    closeModal(game.mode !== "paused");
  }
  if (button.hasAttribute("data-resume")) { game.mode = "playing"; closeModal(false); }
  if (button.hasAttribute("data-shop")) { game.mode = "modal"; renderShop("playing"); }
  if (button.hasAttribute("data-restart")) { game.mode = "playing"; openRestart(); }
  if (button.hasAttribute("data-confirm-restart")) confirmRestart();
  if (button.hasAttribute("data-continue")) { game.mode = "playing"; resetFishing(); closeModal(false); }
  if (button.hasAttribute("data-title")) {
    game.mode = "title"; closeModal(false); resetFishing(); ui.title.hidden = false;
    ui.start.textContent = "ПРОДОЛЖИТЬ РЫБАЛКУ"; updateInterface(true);
  }
});
ui.modalBackdrop.addEventListener("click", (event) => {
  if (event.target === ui.modalBackdrop && ["shop", "journal", "restart"].includes(ui.modal.dataset.kind)) closeModal();
});

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function text(value, x, y, size = 8, color = "#e8f1df", align = "left") {
  ctx.font = `bold ${size}px "Courier New", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#07131f";
  ctx.fillText(value, Math.round(x) + 1, Math.round(y) + 1);
  ctx.fillStyle = color;
  ctx.fillText(value, Math.round(x), Math.round(y));
}

function drawBackground() {
  const location = LOCATIONS[save.location];
  rect(0, 0, 480, 44, location.sky[0]);
  rect(0, 44, 480, 42, location.sky[1]);
  if (save.location === 2) {
    for (let i = 0; i < 18; i++) rect((i * 71 + 23) % 470, 8 + (i * 17) % 43, i % 4 === 0 ? 2 : 1, 1, "#cbd5cf");
    rect(390, 18, 19, 12, "#d8d8c5"); rect(386, 22, 27, 8, "#d8d8c5");
    rect(390, 30, 19, 3, "#7b7890");
  } else {
    const drift = reducedMotion ? 0 : (game.elapsed * 2) % 540;
    for (let i = 0; i < 3; i++) {
      const x = ((i * 183 + 25 - drift + 540) % 540) - 30;
      const y = 18 + i * 11;
      rect(x, y, 35, 5, "#e9edd9"); rect(x + 7, y - 4, 18, 4, "#e9edd9"); rect(x + 12, y + 5, 28, 3, "#b7d5c9");
    }
  }
  // Дальние острова и горизонт.
  rect(16, 69, 65, 5, "#527d75"); rect(28, 64, 35, 5, "#527d75"); rect(41, 60, 12, 4, "#527d75");
  rect(390, 72, 60, 4, "#527d75"); rect(411, 67, 22, 5, "#527d75");
  rect(0, 82, 480, 48, location.water[0]);
  rect(0, 130, 480, 65, location.water[1]);
  rect(0, 195, 480, 75, location.water[2]);
  const waveOffset = reducedMotion ? 0 : Math.floor(game.elapsed * 8) % 24;
  for (let x = -24; x < 500; x += 24) {
    rect(x + waveOffset, 84, 12, 2, "#9ed6cc"); rect(x + 8 - waveOffset, 91, 9, 1, "#4b9fa2");
    rect(x + 4 - waveOffset, 111, 7, 1, "#2e7380"); rect(x + 14 + waveOffset, 143, 8, 1, "#20526a");
  }
  // Лучи света под водой.
  ctx.globalAlpha = 0.09;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = "#d9f3df";
    ctx.beginPath(); ctx.moveTo(60 + i * 95, 90); ctx.lineTo(15 + i * 100, 240); ctx.lineTo(42 + i * 100, 240); ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (save.location === 1) drawReef();
  if (save.location === 2) drawAbyssRocks();
}

function drawReef() {
  for (let i = 0; i < 9; i++) {
    const x = 12 + i * 58;
    const h = 8 + (i * 7) % 16;
    const color = i % 2 ? "#9b6170" : "#527c70";
    rect(x, 264 - h, 5, h, color); rect(x - 4, 258 - h, 5, 4, color); rect(x + 4, 253 - h, 5, 5, color);
  }
}

function drawAbyssRocks() {
  for (let i = 0; i < 11; i++) {
    const x = i * 48 - 8;
    const h = 7 + (i * 13) % 21;
    rect(x, 270 - h, 32, h, "#0b172a"); rect(x + 6, 264 - h, 18, 6, "#0b172a");
    if (i % 3 === 0) rect(x + 17, 260 - h, 2, 2, "#6aa2a0");
  }
}

function drawWeather() {
  const id = currentWeather().id;
  if (id === "rain" || id === "storm") {
    if (id === "storm") { ctx.globalAlpha = 0.22; rect(0, 0, 480, 270, "#071321"); ctx.globalAlpha = 1; }
    const count = id === "storm" ? 58 : 36;
    for (let i = 0; i < count; i++) {
      const x = (i * 43 + game.elapsed * 47) % 520 - 20;
      const y = (i * 29 + game.elapsed * (id === "storm" ? 120 : 85)) % 105;
      rect(x, y, 1, id === "storm" ? 7 : 5, "#b9d8d5");
    }
  } else if (id === "cold") {
    ctx.globalAlpha = 0.2;
    for (let i = 0; i < 5; i++) rect((i * 117 + game.elapsed * 5) % 560 - 60, 42 + i * 10, 100, 5, "#e3eee5");
    ctx.globalAlpha = 1;
  } else if (id === "aurora") {
    ctx.globalAlpha = 0.28;
    for (let i = 0; i < 4; i++) {
      const y = 13 + i * 9 + Math.round(Math.sin(game.elapsed * 0.8 + i) * 3);
      rect(40 + i * 18, y, 310 - i * 30, 4, i % 2 ? "#70d6a5" : "#7cc8d8");
    }
    ctx.globalAlpha = 1;
  } else if (id === "bloom") {
    for (let i = 0; i < 32; i++) {
      const x = (i * 67 + 19) % 470;
      const y = 105 + ((i * 31 - game.elapsed * 5 + 400) % 150);
      rect(x, y, i % 4 === 0 ? 2 : 1, 1, i % 3 ? "#d8c976" : "#80d4ae");
    }
  }
}

function drawAmbientLife() {
  const colors = ["#123d50", "#17495a", "#1d5160"];
  for (const fish of ambientFish) {
    const x = Math.round(fish.x), y = Math.round(fish.y), s = fish.size;
    const color = colors[fish.tone];
    rect(x, y, 5 * s, 2 * s, color);
    rect(x + (fish.direction > 0 ? -2 * s : 5 * s), y - s, 2 * s, 4 * s, color);
  }
  for (const bubble of bubbles) {
    ctx.strokeStyle = "#4d7e89"; ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(bubble.x), Math.round(bubble.y), bubble.size, bubble.size);
  }
}

function drawBoat() {
  const bob = reducedMotion ? 0 : Math.round(Math.sin(game.elapsed * 2.2) * 1.5);
  const y = 77 + bob;
  // Тень, корпус и яркие планки лодки.
  rect(55, 95 + bob, 130, 3, "#174c5c");
  rect(62, y + 4, 119, 11, "#482e32"); rect(70, y + 15, 101, 5, "#482e32");
  rect(58, y, 126, 6, "#e6b25f"); rect(64, y + 6, 113, 7, "#a85145");
  rect(73, y + 13, 96, 4, "#713b3b"); rect(83, y + 17, 76, 3, "#2d2931");
  rect(68, y - 2, 42, 3, "#f4d17a"); rect(153, y - 2, 25, 3, "#f4d17a");
  // Рыбак в жёлтых непромокаемых вещах.
  rect(111, y - 28, 13, 15, "#142637"); rect(109, y - 24, 16, 18, "#e9b84f");
  rect(112, y - 34, 11, 10, "#d99a72"); rect(108, y - 36, 18, 4, "#f3c85c"); rect(112, y - 39, 12, 4, "#f3c85c");
  rect(121, y - 30, 2, 2, "#172433"); rect(108, y - 7, 6, 9, "#263e4b"); rect(120, y - 7, 6, 9, "#263e4b");
  rect(123, y - 22, 14, 4, "#e9b84f"); rect(135, y - 21, 4, 4, "#d99a72");
  // Удилище и катушка.
  ctx.strokeStyle = "#252c32"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(136, y - 20); ctx.lineTo(173, y - 47); ctx.stroke();
  ctx.strokeStyle = "#d4be72"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(137, y - 21); ctx.lineTo(173, y - 47); ctx.stroke();
  rect(134, y - 18, 5, 5, "#ef6f6c");
  // Носовой флажок.
  rect(72, y - 26, 2, 25, "#273945"); rect(74, y - 25, 12, 7, "#ef6f6c");
}

function drawFish(fish, x, y, scale = 1, direction = 1) {
  if (!fish) return;
  ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(direction * scale, scale);
  const c = fish.color || "#91b8ad", dark = "#152b3c";
  const light = fish.mutation === "golden" ? "#fff0a6" : "#d9eee2";
  const poly = (points, color) => {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath(); ctx.fill();
  };
  if (fish.shape === 3) {
    // У ската широкие ступенчатые крылья и длинный хвост.
    poly([[-15,0],[-9,-3],[-6,-7],[5,-7],[9,-3],[15,0],[8,4],[-8,4]], dark);
    poly([[-11,0],[-5,-4],[5,-4],[11,0],[6,2],[-6,2]], c);
    rectLocal(12, 0, 12, 2, c); rectLocal(4, -3, 2, 2, light);
  } else if (fish.shape === 5) {
    // Ремнетел вытянут в длинную ленту, а не в прямоугольник.
    poly([[-22,-2],[-14,-4],[8,-4],[15,-7],[19,-4],[19,3],[13,5],[5,3],[-13,3],[-22,6],[-19,1]], dark);
    poly([[-18,-1],[-10,-2],[9,-2],[15,-4],[16,1],[11,2],[4,1],[-11,1],[-18,3]], c);
    rectLocal(12, -3, 2, 2, light); rectLocal(13, -3, 1, 1, dark);
  } else {
    const high = fish.shape === 2 ? 5 : 7;
    // Силуэт собран из ступенек: хвост, плавники, тело и отдельный глаз.
    poly([[-8,0],[-19,-high],[-17,-2],[-17,2],[-19,high]], dark);
    poly([[-10,0],[-16,-high+2],[-15,0],[-16,high-2]], c);
    poly([[-10,-3],[-6,-3],[-6,-high],[5,-high],[5,-5],[10,-5],[10,-3],[13,-3],[13,3],[9,3],[9,5],[4,5],[4,high],[-6,high],[-6,4],[-10,4]], dark);
    poly([[-7,-2],[-4,-2],[-4,-high+2],[4,-high+2],[4,-3],[9,-3],[9,-1],[11,-1],[11,2],[7,2],[7,3],[2,3],[2,high-2],[-4,high-2],[-4,2],[-7,2]], c);
    poly([[-4,-high],[-1,-high-4],[3,-high]], c);
    rectLocal(7, -3, 3, 3, light); rectLocal(9, -3, 1, 2, dark);
    rectLocal(-3, 2, 4, 2, light);
    if (fish.shape === 1) { rectLocal(-2, -high+2, 2, 4, dark); rectLocal(3, -3, 2, 4, dark); }
    if (fish.shape === 4) { rectLocal(3, -high-7, 2, 7, c); rectLocal(3, -high-9, 5, 3, light); }
  }
  if (fish.mutation === "crystal") { rectLocal(-4, -11, 3, 4, "#d9ffff"); rectLocal(1, -10, 3, 3, "#d9ffff"); }
  ctx.restore();
}

function rectLocal(x, y, w, h, color) { rect(x, y, w, h, color); }

function drawLineAndHook() {
  if (game.phase === "idle" || game.phase === "charging") return;
  const rodX = 173, rodY = 30;
  ctx.strokeStyle = "#c5ded2"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(rodX, rodY); ctx.lineTo(Math.round(game.hookX), Math.round(game.hookY)); ctx.stroke();
  rect(game.hookX - 1, game.hookY, 3, 4, "#ef6f6c");
  if (game.phase === "waiting" || game.phase === "bite") {
    const bob = Math.round(Math.sin(game.elapsed * 8) * 2);
    rect(game.hookX - 3, game.hookY + 5 + bob, 6, 5, "#e8d8a0");
  }
  if (game.phase === "reeling") {
    const direction = Math.sin(game.elapsed * 7) > 0 ? 1 : -1;
    drawFish(game.fish, game.hookX + direction * 13, game.hookY + 5, 0.8 + Math.min(0.7, game.fish.weight / 80), direction);
  }
  if (game.phase === "caught") {
    const jump = Math.sin(clamp((2.6 - game.catchTime) / 2.6, 0, 1) * Math.PI) * 45;
    drawFish(game.fish, 220, 84 - jump, game.fish.legendary ? 1.7 : 1.25, 1);
  }
}

function drawBar(x, y, w, h, value, color, label) {
  rect(x - 2, y - 2, w + 4, h + 4, "#09131f"); rect(x, y, w, h, "#263b46"); rect(x, y, w * clamp(value, 0, 100) / 100, h, color);
  text(label, x, y - 11, 7, "#e8f1df");
}

function drawGameplayUI() {
  if (game.mode === "title") return;
  text(LOCATIONS[save.location].short, 10, 9, 8, LOCATIONS[save.location].accent);
  text(currentWeather().name.toUpperCase(), 470, 9, 7, "#d5e5d8", "right");
  if (game.phase === "charging") {
    rect(80, 224, 320, 29, "#09131f"); rect(84, 228, 312, 21, "#203e4b");
    rect(369, 232, 23, 13, game.meter >= 97 ? "#fff0a6" : "#70d6a5");
    rect(100, 234, 280, 6, "#375b64"); rect(364, 232, 16, 10, "#ffd166");
    const marker = 100 + game.meter * 2.8;
    rect(marker - 2, 228, 5, 18, "#ef6f6c");
    text(`${Math.round(game.meter)}%`, 240, 211, 9, game.meter >= 97 ? "#ffd166" : "#e8f1df", "center");
    text("ЦЕЛЬ 100%", 385, 215, 7, "#ffd166", "right");
  }
  if (game.depth > 0 && !["caught"].includes(game.phase)) {
    rect(455, 102, 2, 130, "#527586");
    const markerY = 102 + game.depth / maxDepth() * 130;
    rect(450, markerY, 12, 2, "#ffd166"); text(`${game.depth}М`, 447, markerY - 3, 6, "#e8f1df", "right");
  }
  if (game.phase === "bite") {
    const pulse = Math.floor(game.elapsed * 10) % 2;
    text("!", game.hookX, game.hookY - 30 - pulse * 3, 22, "#ffd166", "center");
    text("ПОДСЕЧЬ", game.hookX, game.hookY - 42, 8, "#e8f1df", "center");
  }
  if (game.phase === "reeling") {
    rect(87, 219, 306, 42, "rgba(9,19,31,0.9)");
    drawBar(100, 233, 125, 7, game.reelProgress, "#70d6a5", "ПОДТЯЖКА");
    drawBar(253, 233, 125, 7, game.tension, game.tension > 82 ? "#ef6f6c" : "#ffd166", "НАТЯЖЕНИЕ");
    rect(354, 229, 2, 15, "#e8f1df");
  }
  if (game.phase === "caught" && game.fish) {
    text(game.fish.name.toUpperCase(), 240, 184, game.fish.name.length > 22 ? 9 : 11, game.fish.legendary ? "#ffd166" : "#e8f1df", "center");
    text(`${game.fish.weight.toFixed(2)} КГ · ${game.fish.mutationName.toUpperCase()}`, 240, 200, 7, "#c4d9cf", "center");
  }
}

function render() {
  const shakeX = game.shake > 0 && !reducedMotion ? Math.round(Math.sin(game.elapsed * 83) * 1.5) : 0;
  const shakeY = game.shake > 0 && !reducedMotion ? Math.round(Math.cos(game.elapsed * 97)) : 0;
  ctx.save(); ctx.translate(shakeX, shakeY);
  drawBackground(); drawWeather(); drawAmbientLife(); drawBoat(); drawLineAndHook();
  for (const p of particles) if (p.active) rect(p.x, p.y, p.size, p.size, p.color);
  drawGameplayUI();
  if (game.flash > 0) { ctx.globalAlpha = Math.min(0.35, game.flash); rect(0, 0, 480, 270, "#fff5c7"); ctx.globalAlpha = 1; }
  ctx.restore();
}

let previousTime = performance.now();
let accumulator = 0;
const STEP = 1 / 60;
function loop(now) {
  const frameTime = Math.min(0.1, (now - previousTime) / 1000);
  previousTime = now; accumulator += frameTime;
  while (accumulator >= STEP) { update(STEP); accumulator -= STEP; }
  render();
  requestAnimationFrame(loop);
}

ui.start.textContent = hasSave ? "ПРОДОЛЖИТЬ РЫБАЛКУ" : "НАЧАТЬ РЫБАЛКУ";
initCodeInspector();
updateInterface(true);
requestAnimationFrame(loop);
requestAnimationFrame(() => { window.__GAME_READY__ = true; });

window.__gameProbe = () => ({
  mode: game.mode, phase: game.phase, meter: game.meter, accuracy: game.accuracy,
  depth: game.depth, tension: game.tension, reelProgress: game.reelProgress,
  score: save.score, coins: save.coins, caught: save.totalCaught, location: save.location,
  upgrades: { ...save.upgrades }, fps: game.fps,
  weather: currentWeather().id, weatherTime: game.weatherTime,
  discovered: [...save.discovered], records: { ...save.records },
  particles: particles.reduce((sum, p) => sum + (p.active ? 1 : 0), 0)
});

// Тестовые команды доступны только с явным параметром ?test=1.
if (query.get("test") === "1") {
  window.__gameDebug = {
    action: doAction,
    setMeter(value) { if (game.phase === "charging") game.meter = clamp(value, 0, 100); },
    forceBite() { if (["waiting", "casting"].includes(game.phase)) { game.phase = "bite"; game.biteWindow = 2; } },
    forceCatch(rarity = "common") {
      if (game.mode !== "playing") return;
      const species = FISH.find((fish) => fish.rarity === rarity && fish.location === save.location) || FISH.find((fish) => fish.location === save.location);
      game.fish = buildCatch(species, Math.max(game.depth, species.minDepth));
      game.depth = Math.max(game.depth, species.minDepth); landFish();
    },
    addCoins(value) { save.coins += value; persist(); updateInterface(true); },
    setCaught(value) { save.totalCaught = value; persist(); updateInterface(true); },
    setLocation(index) { save.unlocked[index] = true; save.location = index; setWeather("clear", false); resetFishing(); updateInterface(true); },
    setWeather(id) { setWeather(id, false); },
    tickWeather() { game.weatherTime = 0.02; },
    sampleSpecies(depth, count = 100) { return Array.from({ length: count }, () => createFish(depth).id); },
    win() { game.fish = buildCatch(FISH.find((fish) => fish.legendary), 100); landFish(); game.catchTime = 0.02; },
    snapshot: () => ({ game, save })
  };
}

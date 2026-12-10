const SNIPPETS = {
  startGame: `function startGame() {
  sound.unlock();
  game.mode = "playing";
  resetFishing();
  ui.title.hidden = true;
  updateInterface(true);
}`,
  doAction: `function doAction() {
  if (game.mode !== "playing") return;
  if (game.phase === "idle") {
    game.phase = "charging";
  } else if (game.phase === "charging") {
    game.accuracy = Math.round(game.meter);
    game.phase = "casting";
  } else if (game.phase === "bite") {
    game.phase = "reeling";
    game.fish = createFish(game.depth);
  }
}`,
  updateInterface: `function updateInterface() {
  ui.score.textContent = formatNumber(save.score);
  ui.coins.textContent = formatNumber(save.coins);
  ui.caught.textContent = formatNumber(save.totalCaught);
  ui.weather.textContent = currentWeather().name;
}`,
  render: `function render() {
  drawBackground();
  drawWeather();
  drawAmbientLife();
  drawBoat();
  drawLineAndHook();
  drawGameplayUI();
}`,
  openJournal: `function openJournal() {
  const entries = FISH.map((fish) => {
    const unlocked = save.discovered.includes(fish.id);
    // Создание HTML-карточки и портрета рыбы
  }).join("");
  paintJournalPortraits();
}`,
  openShop: `function openShop() {
  const returnMode = game.mode;
  game.mode = "modal";
  renderShop(returnMode);
}`,
  buyUpgrade: `function buyUpgrade(id) {
  const level = save.upgrades[id];
  const cost = upgradeCost(upgrade, level);
  save.coins -= cost;
  save.upgrades[id]++;
  persist();
}`,
  selectLocation: `function selectLocation(index) {
  const location = LOCATIONS[index];
  save.coins -= location.cost;
  save.unlocked[index] = true;
  save.location = index;
  setWeather("clear", false);
  persist();
}`,
  currentWeather: `function currentWeather() {
  return weatherFor(save.location, game.weatherId);
}

// Бонус активной погоды:
weather.fish.includes(fish.id) ? 5 : 1;`,
  landFish: `function landFish() {
  const fish = game.fish;
  save.score += fish.points;
  save.coins += coins;
  save.totalCaught++;
  save.records[fish.id] = record;
  save.lastCatch = { ...fish, coins };
  persist();
}`,
  toggleSound: `function toggleSound() {
  sound.enabled = !sound.enabled;
  save.sound = sound.enabled;
  persist();
  updateInterface(true);
}`,
  openPause: `function openPause() {
  if (game.mode !== "playing") return;
  game.mode = "paused";
  game.inputHeld = false;
  // Открытие модального окна паузы
}`,
  openRestart: `function confirmRestart() {
  localStorage.removeItem(STORAGE_KEY);
  save = freshSave();
  game.mode = "playing";
  setWeather("clear", false);
  resetFishing();
}`,
  openModal: `function openModal(html, kind, returnMode) {
  game.returnMode = returnMode;
  ui.modal.innerHTML = html;
  ui.modal.dataset.kind = kind;
  ui.modalBackdrop.hidden = false;
}`
};

export function initCodeInspector() {
  const panel = document.createElement("aside");
  panel.id = "codeInspector";
  panel.setAttribute("aria-live", "polite");
  panel.innerHTML = "<strong></strong><pre><code></code></pre>";
  document.body.append(panel);

  const title = panel.querySelector("strong");
  const code = panel.querySelector("code");
  let hovered = null;
  let shiftHeld = false;

  function positionPanel(event) {
    const width = Math.min(470, window.innerWidth - 24);
    const left = Math.min(event.clientX + 16, window.innerWidth - width - 12);
    const top = Math.min(event.clientY + 18, window.innerHeight - panel.offsetHeight - 12);
    panel.style.left = `${Math.max(12, left)}px`;
    panel.style.top = `${Math.max(12, top)}px`;
  }

  function showCode(element, event) {
    if (!element || element === panel || panel.contains(element)) return;
    const owner = element.closest("[data-code]");
    const functionName = owner?.dataset.code;
    title.textContent = functionName
      ? `${element.tagName.toLowerCase()} → ${functionName}()`
      : `${element.tagName.toLowerCase()} → HTML-элемент`;
    code.textContent = functionName
      ? SNIPPETS[functionName] || `Обработчик: ${functionName}()`
      : element.cloneNode(false).outerHTML;
    panel.classList.add("visible");
    positionPanel(event);
  }

  document.addEventListener("pointerover", (event) => {
    hovered = event.target instanceof Element ? event.target : null;
    if (shiftHeld) showCode(hovered, event);
  });

  document.addEventListener("pointermove", (event) => {
    hovered = event.target instanceof Element ? event.target : null;
    if (shiftHeld) showCode(hovered, event);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key !== "Shift") return;
    shiftHeld = true;
    if (hovered) showCode(hovered, { clientX: innerWidth / 2, clientY: innerHeight / 2 });
  });

  window.addEventListener("keyup", (event) => {
    if (event.key !== "Shift") return;
    shiftHeld = false;
    panel.classList.remove("visible");
  });

  window.addEventListener("blur", () => {
    shiftHeld = false;
    panel.classList.remove("visible");
  });
}

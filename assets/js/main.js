import {
  PRESETS,
  DEFAULT_CONFIG,
  DEFAULT_PRESET_KEY,
  BOARD_LIMITS,
  STORAGE_KEYS,
  getBoardKey,
  getConfigLabel
} from "./config.js";
import { clamp, formatTime } from "./utils.js";
import { sound } from "./audio.js";
import { LeaderboardStore } from "./leaderboard.js";
import { MinesweeperGame } from "./game.js";

const boardElement = document.getElementById("board");
const boardAreaElement = document.querySelector(".board-area");
const boardCover = document.getElementById("board-cover");
const boardCoverAction = document.getElementById("board-cover-action");
const statusElement = document.getElementById("status");
const timerElement = document.getElementById("timer");
const mineCounterElement = document.getElementById("mine-counter");

const presetSelect = document.getElementById("preset-select");
const presetCustomOption = presetSelect?.querySelector('option[value="custom"]') ?? null;
const customForm = document.querySelector(".custom-form");
const themeToggleButton = document.querySelector(".theme-toggle");
const leaderboardOverlay = document.getElementById("leaderboard-overlay");
const leaderboardOverlayTitle = document.getElementById("leaderboard-overlay-title");
const leaderboardOverlayDialog = leaderboardOverlay?.querySelector(".leaderboard-overlay__dialog") ?? null;
const leaderboardOverlayBackdrop = leaderboardOverlay?.querySelector(".leaderboard-overlay__backdrop") ?? null;
const leaderboardOverlayMessage = document.getElementById("leaderboard-overlay-message");
const leaderboardOverlaySubtitle = document.getElementById("leaderboard-overlay-subtitle");
const leaderboardOverlayList = document.getElementById("leaderboard-overlay-list");
const leaderboardOverlayEmpty = document.getElementById("leaderboard-overlay-empty");
const leaderboardOverlayClose = document.getElementById("leaderboard-overlay-close");
const viewLeaderboardButton = document.querySelector(".view-leaderboard");
const nicknameDisplay = document.getElementById("nickname-display");
const nicknameDisplayValue = document.getElementById("nickname-display-value");
const nicknameEditBlock = document.getElementById("nickname-edit-block");
const nicknameEditButton = document.getElementById("nickname-edit-button");
const nicknameCancelButton = document.getElementById("nickname-cancel-button");
const answerOverlay = document.getElementById("board-answer-overlay");
const nicknameForm = document.getElementById("nickname-form");
const nicknameInput = document.getElementById("nickname-input");

if (boardElement && !boardElement.hasAttribute("tabindex")) {
  boardElement.setAttribute("tabindex", "-1");
}

const rowsInput = customForm?.elements.namedItem("rows") ?? null;
const colsInput = customForm?.elements.namedItem("cols") ?? null;
const minesInput = customForm?.elements.namedItem("mines") ?? null;

const leaderboard = new LeaderboardStore();
const params = (() => {
  try {
    return new URLSearchParams(window.location.search);
  } catch (_) {
    return new URLSearchParams();
  }
})();
const devMode = (() => {
  const raw = (params.get("dev") ?? params.get("debug") ?? "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
})();
const ANSWER_HINT_MESSAGE = "提示：首次点击任意格后可查看答案";
const dateFormatter = new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit" });

let activePresetKey = DEFAULT_PRESET_KEY;
let currentConfig = { ...DEFAULT_CONFIG };
let currentTheme = "light";
let manualThemeSelection = false;
let overlayBoardKey = null;
let overlayHighlightTimestamp = null;
let overlayLabel = "";
let overlayRank = null;
let overlayElapsedSeconds = 0;
let overlaySource = null;
let isEditingNickname = false;
let answerOverlayVisible = false;
let answerRevealActive = false;
let answerHintActive = false;
let statusMessageCache = "";
let boardCoverShownAt = 0;
const answerState = {
  board: null,
  config: null
};
const BOARD_COVER_ACTION_GUARD_MS = 220;

function getNow() {
  return typeof performance !== "undefined" && typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function showBoardCover({ variant = "restart", actionLabel, focusAction = true } = {}) {
  if (!boardCover) return;
  const defaultActions = {
    win: "重新开始",
    loss: "重新开始",
    restart: "重新开始"
  };
  const resolvedAction = actionLabel ?? defaultActions[variant] ?? "重新开始";
  if (boardCoverAction) {
    boardCoverAction.textContent = resolvedAction;
  }
  boardCover.dataset.state = variant;
  boardCover.hidden = false;
  boardCover.setAttribute("aria-hidden", "false");
  boardCoverShownAt = getNow();
  if (boardElement) {
    boardElement.classList.add("is-blurred");
  }
  if (focusAction && boardCoverAction) {
    requestAnimationFrame(() => {
      boardCoverAction.focus({ preventScroll: true });
    });
  }
}

function hideBoardCover() {
  if (!boardCover || boardCover.hidden) return;
  if (document.activeElement === boardCoverAction) {
    boardCoverAction.blur();
    if (boardElement && typeof boardElement.focus === "function") {
      boardElement.focus({ preventScroll: true });
    }
  }
  boardCover.hidden = true;
  boardCover.setAttribute("aria-hidden", "true");
  if (boardElement) {
    boardElement.classList.remove("is-blurred");
  }
}

function beginNewGame({ hideCover = true, focusBoard = false } = {}) {
  if (hideCover) hideBoardCover();
  game.startNewGame();
  if (focusBoard && boardElement) {
    boardElement.focus?.({ preventScroll: true });
  }
}

if (leaderboardOverlay) {
  leaderboardOverlay.hidden = true;
  leaderboardOverlay.setAttribute("aria-hidden", "true");
}

if (customForm) {
  if (devMode) {
    customForm.hidden = false;
    customForm.removeAttribute("aria-hidden");
  } else {
    customForm.hidden = true;
    customForm.setAttribute("aria-hidden", "true");
  }
}

const layoutMediaQuery = window.matchMedia ? window.matchMedia("(min-width: 681px)") : null;
let isDesktopLayout = layoutMediaQuery ? layoutMediaQuery.matches : true;
if (!isDesktopLayout) {
  activePresetKey = DEFAULT_PRESET_KEY;
  currentConfig = { ...PRESETS[DEFAULT_PRESET_KEY] };
}

function getReadyStatusMessage() {
  return isDesktopLayout
    ? "准备开扫！操作：点击翻开，右键插旗"
    : "准备开扫！操作：轻触翻开，长按插旗";
}

const game = new MinesweeperGame({
  boardElement,
  statusElement,
  timerElement,
  mineCounterElement,
  sound,
  onWin: handleWin,
  onLoss: handleLoss,
  onAnswerUpdate: updateAnswerDebugBoard,
  getReadyMessage: getReadyStatusMessage
});

game.setConfig(currentConfig, activePresetKey);
beginNewGame();

initialiseNickname();
initTheme();
setupControls();
setupAnswerRevealShortcut();
setupLayoutWatcher();
refreshPresetUI();
refreshCustomForm();

function setupControls() {
  presetSelect?.addEventListener("change", () => {
    if (!isDesktopLayout) {
      const presetKey = presetSelect.value;
      if (PRESETS[presetKey]) {
        activePresetKey = presetKey;
        currentConfig = { ...PRESETS[presetKey] };
        applyConfig();
        beginNewGame();
      }
      refreshPresetUI();
      return;
    }
    const presetKey = presetSelect.value;
    if (!PRESETS[presetKey]) {
      refreshPresetUI();
      return;
    }
    closeLeaderboardOverlay({ restartGame: false });
    activePresetKey = presetKey;
    currentConfig = { ...PRESETS[presetKey] };
    applyConfig();
    beginNewGame();
  });

  customForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!devMode) return;
    if (!isDesktopLayout) return;
    if (!rowsInput || !colsInput || !minesInput) return;
    closeLeaderboardOverlay({ restartGame: false });
    const rows = clamp(parseInt(rowsInput.value, 10), BOARD_LIMITS.rows.min, BOARD_LIMITS.rows.max);
    const cols = clamp(parseInt(colsInput.value, 10), BOARD_LIMITS.cols.min, BOARD_LIMITS.cols.max);
    const maxMines = rows * cols - 1;
    let mines = parseInt(minesInput.value, 10);
    if (!Number.isFinite(mines) || mines < BOARD_LIMITS.mines.min) mines = BOARD_LIMITS.mines.min;
    if (mines > maxMines) mines = maxMines;

    currentConfig = { rows, cols, mines };
    activePresetKey = null;
    refreshCustomForm();
    applyConfig();
    beginNewGame();
  });

  boardCoverAction?.addEventListener("click", (event) => {
    const now = getNow();
    if (now - boardCoverShownAt < BOARD_COVER_ACTION_GUARD_MS) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    closeLeaderboardOverlay({ restartGame: false, focusElement: boardCoverAction });
    beginNewGame({ focusBoard: true });
  });

  boardCoverAction?.addEventListener("pointerdown", (event) => {
    const now = getNow();
    if (now - boardCoverShownAt < BOARD_COVER_ACTION_GUARD_MS) {
      event.preventDefault();
      event.stopPropagation();
    }
  });

  themeToggleButton?.addEventListener("click", () => toggleTheme(true));

  viewLeaderboardButton?.addEventListener("click", () => {
    const boardKey = getBoardKey(currentConfig, activePresetKey);
    openLeaderboardOverlay({
      boardKey,
      label: getConfigLabel(currentConfig, activePresetKey),
      rank: null,
      highlightTimestamp: null,
      elapsedSeconds: null,
      source: "manual"
    });
  });

  nicknameForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = nicknameInput?.value ?? "";
    const saved = leaderboard.setNickname(value);
    if (overlayBoardKey && Number.isFinite(overlayHighlightTimestamp)) {
      leaderboard.updateEntryName(overlayBoardKey, overlayHighlightTimestamp, saved);
    }
    if (nicknameInput) nicknameInput.value = saved;
    setNicknameEditing(false);
    if (leaderboardOverlay && !leaderboardOverlay.hidden && overlayBoardKey) {
      renderLeaderboardOverlay(overlayBoardKey, { highlightTimestamp: overlayHighlightTimestamp });
    }
  });

  nicknameEditButton?.addEventListener("click", () => {
    setNicknameEditing(true, { focusInput: true });
  });

  nicknameCancelButton?.addEventListener("click", () => {
    setNicknameEditing(false);
  });

  leaderboardOverlayClose?.addEventListener("click", () => {
    const focusTarget = overlaySource === "manual"
      ? viewLeaderboardButton ?? themeToggleButton ?? boardCoverAction
      : boardCoverAction ?? themeToggleButton ?? viewLeaderboardButton;
    closeLeaderboardOverlay({ restartGame: false, focusElement: focusTarget });
  });

  leaderboardOverlay?.addEventListener("click", (event) => {
    if (event.target === leaderboardOverlay || event.target === leaderboardOverlayBackdrop) {
      closeLeaderboardOverlay({ restartGame: false });
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && leaderboardOverlay && !leaderboardOverlay.hidden) {
      closeLeaderboardOverlay({ restartGame: false });
    }
  });
}

function setupAnswerRevealShortcut() {
  if (!answerOverlay) return;
  hideAnswerOverlay();
  if (!devMode) return;

  const handleRevealKeyDown = (event) => {
    if (!isAnswerRevealKey(event)) return;
    if (event.repeat) return;
    if (shouldIgnoreAnswerKeyEvent(event)) return;
    if (leaderboardOverlay && !leaderboardOverlay.hidden) return;
    answerRevealActive = true;
    showAnswerOverlay();
  };

  const handleRevealKeyUp = (event) => {
    if (!isAnswerRevealKey(event)) return;
    answerRevealActive = false;
    hideAnswerOverlay();
  };

  const handleWindowResize = () => {
    if (answerOverlayVisible) {
      renderAnswerOverlay();
    }
  };

  document.addEventListener("keydown", handleRevealKeyDown);
  document.addEventListener("keyup", handleRevealKeyUp);
  window.addEventListener("blur", () => {
    if (!devMode) return;
    answerRevealActive = false;
    hideAnswerOverlay();
  });
  window.addEventListener("resize", handleWindowResize);
}

function showAnswerHint() {
  if (answerHintActive) return;
  if (!statusElement) return;
  statusMessageCache = statusElement.textContent ?? "";
  statusElement.textContent = ANSWER_HINT_MESSAGE;
  answerHintActive = true;
}

function clearAnswerHint() {
  if (!answerHintActive) return;
  if (statusElement) {
    statusElement.textContent = statusMessageCache || getReadyStatusMessage();
  }
  answerHintActive = false;
  statusMessageCache = "";
}

function isAnswerRevealKey(event) {
  if (!event) return false;
  if (event.code === "Backquote") return true;
  const key = (event.key ?? "").trim();
  return key === "`" || key === "·" || key === "~";
}

function shouldIgnoreAnswerKeyEvent(event) {
  const target = event.target;
  if (!target) return false;
  if (typeof target.closest === "function") {
    if (target.closest("input, textarea, select, [contenteditable=true], [contenteditable='']")) {
      return true;
    }
  }
  return false;
}

function setupLayoutWatcher() {
  if (!layoutMediaQuery) return;
  layoutMediaQuery.addEventListener("change", (event) => {
    isDesktopLayout = event.matches;
    closeLeaderboardOverlay({ restartGame: false });
    hideAnswerOverlay();
    game.refreshResponsiveLayout?.();
    refreshPresetUI();
    refreshCustomForm();
    const status = typeof game.getGameStatus === "function" ? game.getGameStatus() : null;
    if (status === "idle" && statusElement) {
      statusElement.textContent = getReadyStatusMessage();
    }
  });
}

function applyConfig() {
  hideAnswerOverlay();
  game.setConfig(currentConfig, activePresetKey);
  refreshPresetUI();
  refreshCustomForm();
  if (leaderboardOverlay && !leaderboardOverlay.hidden && overlayBoardKey) {
    renderLeaderboardOverlay(overlayBoardKey, { highlightTimestamp: overlayHighlightTimestamp });
  }
}

function refreshNicknameDisplay() {
  const saved = leaderboard.getNickname();
  if (nicknameDisplayValue) nicknameDisplayValue.textContent = saved;
  if (nicknameInput) nicknameInput.value = saved;
}

function setNicknameEditing(editing, { focusInput = false } = {}) {
  isEditingNickname = editing;
  refreshNicknameDisplay();
  if (nicknameDisplay) nicknameDisplay.hidden = editing;
  if (nicknameEditBlock) nicknameEditBlock.hidden = !editing;
  if (editing && focusInput && nicknameInput) {
    nicknameInput.focus({ preventScroll: true });
    nicknameInput.select?.();
  }
}

function updateAnswerDebugBoard({ config, board } = {}) {
  answerState.config = config ?? currentConfig;
  answerState.board = Array.isArray(board) && board.length > 0 ? board : null;
  if (!devMode) {
    hideAnswerOverlay();
    return;
  }

  if (!answerState.board) {
    hideAnswerOverlay();
    if (answerRevealActive) {
      showAnswerHint();
    }
    return;
  }

  clearAnswerHint();

  if (answerRevealActive) {
    showAnswerOverlay();
  } else if (answerOverlayVisible) {
    renderAnswerOverlay();
  }
}

function renderAnswerOverlay() {
  if (!devMode || !answerOverlay || !boardElement || !boardAreaElement) return;
  if (!answerState.board || answerState.board.length === 0) {
    hideAnswerOverlay();
    return;
  }

  const rows = answerState.config?.rows ?? currentConfig.rows;
  const cols = answerState.config?.cols ?? currentConfig.cols;
  const fragment = document.createDocumentFragment();

  answerOverlay.innerHTML = "";
  answerOverlay.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;

  answerState.board.forEach((row) => {
    row.forEach((cell) => {
      const element = document.createElement("div");
      element.className = "answer-cell";
      if (cell.hasMine) {
        element.classList.add("mine");
        element.textContent = "💣";
      } else if (cell.adjacent > 0) {
        element.textContent = cell.adjacent;
        element.dataset.value = cell.adjacent;
        element.classList.add("safe");
      } else {
        element.classList.add("zero");
      }
      if (cell.triggered) {
        element.classList.add("triggered");
      }
      fragment.appendChild(element);
    });
  });

  answerOverlay.appendChild(fragment);

  const areaRect = boardAreaElement.getBoundingClientRect();
  const boardRect = boardElement.getBoundingClientRect();
  const boardStyles = window.getComputedStyle(boardElement);
  const gapValue = boardStyles.getPropertyValue("gap") || boardStyles.getPropertyValue("grid-gap");
  const paddingValue = boardStyles.getPropertyValue("padding") || "0px";
  const radiusValue = boardStyles.getPropertyValue("border-radius") || "12px";
  if (gapValue) {
    answerOverlay.style.gap = gapValue.trim();
  }
  answerOverlay.style.padding = paddingValue.trim();
  answerOverlay.style.borderRadius = radiusValue.trim();
  const top = boardRect.top - areaRect.top;
  const left = boardRect.left - areaRect.left;

  answerOverlay.style.width = `${boardRect.width}px`;
  answerOverlay.style.height = `${boardRect.height}px`;
  answerOverlay.style.top = `${top}px`;
  answerOverlay.style.left = `${left}px`;
  answerOverlay.setAttribute("aria-hidden", "false");
}

function showAnswerOverlay() {
  if (!devMode || !answerOverlay) return;
  if (!answerState.board || answerState.board.length === 0) {
    showAnswerHint();
    return;
  }
  clearAnswerHint();
  if (!answerOverlayVisible) {
    answerOverlay.hidden = false;
    answerOverlay.setAttribute("aria-hidden", "false");
    answerOverlayVisible = true;
  }
  requestAnimationFrame(() => {
    if (!answerOverlayVisible) return;
    renderAnswerOverlay();
  });
}

function hideAnswerOverlay() {
  if (!answerOverlay) return;
  answerOverlay.hidden = true;
  answerOverlay.setAttribute("aria-hidden", "true");
  answerOverlayVisible = false;
  clearAnswerHint();
}

function refreshPresetUI() {
  if (!presetSelect) return;
  if (activePresetKey && PRESETS[activePresetKey]) {
    presetSelect.value = activePresetKey;
    if (presetCustomOption) {
      presetCustomOption.hidden = true;
    }
    if (customForm) {
      customForm.hidden = true;
      customForm.setAttribute("aria-hidden", "true");
    }
  } else {
    if (presetCustomOption) {
      const label = getConfigLabel(currentConfig, activePresetKey);
      presetCustomOption.hidden = false;
      presetCustomOption.textContent = label;
    }
    presetSelect.value = "custom";
    if (customForm && devMode) {
      customForm.hidden = false;
      customForm.setAttribute("aria-hidden", "false");
    }
  }
}

function refreshCustomForm() {
  if (!rowsInput || !colsInput || !minesInput) return;
  rowsInput.value = currentConfig.rows;
  colsInput.value = currentConfig.cols;
  minesInput.value = currentConfig.mines;
  const showCustom = !activePresetKey || !PRESETS[activePresetKey];
  if (customForm) {
    customForm.hidden = !showCustom;
    customForm.setAttribute("aria-hidden", showCustom ? "false" : "true");
  }
}

function initialiseNickname() {
  refreshNicknameDisplay();
  setNicknameEditing(false);
}

function handleWin({ config, presetKey, elapsed }) {
  hideAnswerOverlay();
  const timestamp = Date.now();
  const boardKey = getBoardKey(config, presetKey);
  const label = getConfigLabel(config, presetKey);
  const result = leaderboard.recordResult({
    key: boardKey,
    label,
    config,
    name: leaderboard.getNickname(),
    time: elapsed,
    timestamp
  });
  const entries = Array.isArray(result.entries) ? result.entries : leaderboard.getEntries(boardKey);
  const hasNewEntry = entries.some((entry) => entry.timestamp === timestamp);
  if (Number.isFinite(result.rank) && result.rank <= entries.length && hasNewEntry) {
    openLeaderboardOverlay({
      boardKey,
      label,
      rank: result.rank,
      highlightTimestamp: timestamp,
      elapsedSeconds: elapsed,
      source: "win"
    });
  } else {
    overlayBoardKey = null;
    overlayHighlightTimestamp = null;
    overlayLabel = "";
    overlayRank = null;
    overlayElapsedSeconds = 0;
  }

  const overlayVisible = leaderboardOverlay && !leaderboardOverlay.hidden;
  showBoardCover({
    variant: "win",
    focusAction: !overlayVisible
  });
}

function handleLoss() {
  hideAnswerOverlay();
  closeLeaderboardOverlay({ restartGame: false });
  showBoardCover({ variant: "loss" });
}

function openLeaderboardOverlay({
  boardKey,
  label,
  rank = null,
  highlightTimestamp = null,
  elapsedSeconds = 0,
  source = "manual"
}) {
  hideAnswerOverlay();
  if (!leaderboardOverlay || !leaderboardOverlayList || !leaderboardOverlayEmpty) return;
  overlayBoardKey = boardKey;
  overlayHighlightTimestamp = highlightTimestamp;
  overlayLabel = label;
  overlayRank = rank;
  overlayElapsedSeconds = elapsedSeconds;
  overlaySource = source;

  renderLeaderboardOverlay(boardKey, { highlightTimestamp });

  if (leaderboardOverlaySubtitle) {
    leaderboardOverlaySubtitle.textContent = label;
  }

  if (leaderboardOverlayMessage) {
    const parts = [];
    if (Number.isFinite(rank)) {
      parts.push(`当前排名 #${rank}`);
    }
    if (Number.isFinite(elapsedSeconds)) {
      parts.push(`用时 ${formatTime(elapsedSeconds)}`);
    }
    leaderboardOverlayMessage.textContent = parts.length > 0 ? parts.join(" · ") : "当前模式排行榜";
  }

  if (leaderboardOverlayTitle) {
    leaderboardOverlayTitle.textContent = source === "win" ? "恭喜上榜！" : "本地排行榜";
  }

  setNicknameEditing(source === "win");

  leaderboardOverlay.hidden = false;
  leaderboardOverlay.setAttribute("aria-hidden", "false");
  document.body.classList.add("leaderboard-open");

  if (leaderboardOverlayDialog && !leaderboardOverlayDialog.hasAttribute("tabindex")) {
    leaderboardOverlayDialog.setAttribute("tabindex", "-1");
  }

  requestAnimationFrame(() => {
    if (isEditingNickname && nicknameInput) {
      nicknameInput.focus({ preventScroll: true });
      nicknameInput.select?.();
    } else if (leaderboardOverlayDialog) {
      leaderboardOverlayDialog.focus({ preventScroll: true });
    }
  });
}

function closeLeaderboardOverlay({ restartGame, focusElement } = {}) {
  hideAnswerOverlay();
  const shouldRestart = Boolean(restartGame);
  const defaultFocus = overlaySource === "manual"
    ? viewLeaderboardButton ?? themeToggleButton ?? boardCoverAction
    : boardCoverAction ?? themeToggleButton ?? viewLeaderboardButton;
  const focusTarget = focusElement ?? defaultFocus;

  if (!leaderboardOverlay || leaderboardOverlay.hidden) {
    overlaySource = null;
    setNicknameEditing(false);
    if (shouldRestart) beginNewGame();
    return;
  }

  leaderboardOverlay.hidden = true;
  leaderboardOverlay.setAttribute("aria-hidden", "true");
  document.body.classList.remove("leaderboard-open");

  overlayBoardKey = null;
  overlayHighlightTimestamp = null;
  overlayLabel = "";
  overlayRank = null;
  overlayElapsedSeconds = 0;
  overlaySource = null;
  setNicknameEditing(false);

  if (focusTarget) {
    requestAnimationFrame(() => {
      focusTarget.focus?.({ preventScroll: true });
    });
  }

  if (shouldRestart) {
    beginNewGame();
  }
}

function renderLeaderboardOverlay(boardKey, { highlightTimestamp = null } = {}) {
  if (!leaderboardOverlayList || !leaderboardOverlayEmpty) return;
  const entries = leaderboard.getEntries(boardKey);
  leaderboardOverlayList.innerHTML = "";
  leaderboardOverlayList.scrollTop = 0;

  if (entries.length === 0) {
    leaderboardOverlayEmpty.hidden = false;
    return;
  }

  leaderboardOverlayEmpty.hidden = true;
  entries.forEach((entry, index) => {
    const item = document.createElement("li");
    item.className = "leaderboard-row";
    const rankPosition = index + 1;
    if (rankPosition <= 3) {
      item.classList.add(`leaderboard-row--rank-${rankPosition}`);
    }
    if (highlightTimestamp && entry.timestamp === highlightTimestamp) {
      item.classList.add("new-entry");
    }

    const rankSpan = document.createElement("span");
    rankSpan.className = "leaderboard-rank";
    rankSpan.textContent = `#${rankPosition}`;
    if (rankPosition <= 3) {
      rankSpan.classList.add(`leaderboard-rank--medal-${rankPosition}`);
    }

    const mainColumn = document.createElement("div");
    mainColumn.className = "leaderboard-entry";

    const nameSpan = document.createElement("div");
    nameSpan.className = "leaderboard-entry-name";
    nameSpan.textContent = entry.name;

    const meta = document.createElement("div");
    meta.className = "leaderboard-entry-meta";
    const timeSpan = document.createElement("span");
    timeSpan.textContent = `${entry.time}s · ${formatTime(entry.time)}`;
    const date = new Date(entry.timestamp);
    const dateSpan = document.createElement("span");
    dateSpan.textContent = dateFormatter.format(date);
    meta.appendChild(timeSpan);
    meta.appendChild(dateSpan);

    mainColumn.appendChild(nameSpan);
    mainColumn.appendChild(meta);

    const timeColumn = document.createElement("span");
    timeColumn.className = "leaderboard-entry-time";
    timeColumn.textContent = formatTime(entry.time);
    timeColumn.title = `${entry.time} 秒`;

    item.appendChild(rankSpan);
    item.appendChild(mainColumn);
    item.appendChild(timeColumn);

    leaderboardOverlayList.appendChild(item);
  });
}

function initTheme() {
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)") ?? null;
  const storedTheme = loadStoredTheme();
  if (storedTheme === "light" || storedTheme === "dark") {
    applyTheme(storedTheme, { persist: false });
    manualThemeSelection = true;
  } else {
    const initialTheme = prefersDark?.matches ? "dark" : "light";
    applyTheme(initialTheme, { persist: false });
  }

  if (prefersDark) {
    const handler = (event) => {
      if (manualThemeSelection) return;
      applyTheme(event.matches ? "dark" : "light", { persist: false });
    };
    if (prefersDark.addEventListener) {
      prefersDark.addEventListener("change", handler);
    } else if (prefersDark.addListener) {
      prefersDark.addListener(handler);
    }
  }
  updateThemeToggleLabel();
}

function toggleTheme(manual = false) {
  const nextTheme = currentTheme === "dark" ? "light" : "dark";
  applyTheme(nextTheme, { manual });
}

function applyTheme(theme, { persist = true, manual = false } = {}) {
  if (theme !== "light" && theme !== "dark") return;
  currentTheme = theme;
  document.documentElement.dataset.theme = theme;
  updateThemeToggleLabel();
  if (manual) manualThemeSelection = true;
  if (persist) saveTheme(theme);
}

function updateThemeToggleLabel() {
  if (!themeToggleButton) return;
  const isDark = currentTheme === "dark";
  themeToggleButton.textContent = isDark ? "●" : "○";
  const label = isDark ? "切换为浅色主题" : "切换为深色主题";
  themeToggleButton.setAttribute("aria-label", label);
  themeToggleButton.setAttribute("title", label);
}

function loadStoredTheme() {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.theme);
  } catch (_) {
    return null;
  }
}

function saveTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.theme, theme);
  } catch (_) {
    /* ignore persistence errors */
  }
}

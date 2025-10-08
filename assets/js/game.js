import { shuffle } from "./utils.js";

const TOUCH_LONG_PRESS_MS = 360;

export class MinesweeperGame {
  #contextMenuHandler;

  constructor({
    boardElement,
    statusElement,
    timerElement,
    mineCounterElement,
    sound,
    onWin,
    onLoss,
    onAnswerUpdate,
    getReadyMessage
  }) {
    this.boardElement = boardElement;
    this.boardAreaElement = (boardElement?.parentElement && boardElement.parentElement.classList.contains("board-area"))
      ? boardElement.parentElement
      : null;
    this.statusElement = statusElement;
    this.timerElement = timerElement;
    this.mineCounterElement = mineCounterElement;
    this.sound = sound;
    this.callbacks = { onWin, onLoss, onAnswerUpdate, getReadyMessage };

    this.config = { rows: 9, cols: 9, mines: 10 };
    this.presetKey = null;
    this.boardState = [];
    this.firstClick = true;
    this.timerId = null;
    this.elapsed = 0;
    this.remainingFlags = this.config.mines;
    this.revealedSafeCells = 0;
    this.gameStatus = "idle";

    this.#contextMenuHandler = this.#handleContextMenu.bind(this);
    this.boardElement?.addEventListener("contextmenu", this.#contextMenuHandler);
  }

  dispose() {
    this.stopTimer();
    this.boardElement?.removeEventListener("contextmenu", this.#contextMenuHandler);
  }

  setConfig(config, presetKey = null) {
    this.config = { rows: config.rows, cols: config.cols, mines: config.mines };
    this.presetKey = presetKey;
  }

  getConfig() {
    return { ...this.config };
  }

  getPresetKey() {
    return this.presetKey;
  }

  getElapsedSeconds() {
    return this.elapsed;
  }

  getGameStatus() {
    return this.gameStatus;
  }

  startNewGame() {
    this.stopTimer();
    this.firstClick = true;
    this.elapsed = 0;
    this.remainingFlags = this.config.mines;
    this.revealedSafeCells = 0;
    this.gameStatus = "idle";
    this.callbacks.onAnswerUpdate?.({ config: this.getConfig(), board: null });
    this.#buildEmptyBoard();
    this.#renderBoard();
    this.#updateMineCounter();
    this.#updateTimer();
    const readyMessage = typeof this.callbacks.getReadyMessage === "function"
      ? this.callbacks.getReadyMessage()
      : "准备开扫！";
    this.#setStatus(readyMessage);
  }

  handleReveal(row, col) {
    if (this.gameStatus === "lost" || this.gameStatus === "won") return;
    const cell = this.boardState[row]?.[col];
    if (!cell || cell.revealed || cell.flagged) return;

    const firstInteraction = this.firstClick;
    if (this.firstClick) {
      this.#plantMines(row, col);
      this.#calculateAdjacents();
      this.#notifyAnswerUpdate();
      this.firstClick = false;
      this.#startTimer();
      this.gameStatus = "running";
      this.sound?.play("intro");
    }

    const result = this.#revealCell(cell, { playSound: !firstInteraction });
    if (result.triggeredMine) {
      this.#finalizeLoss(cell);
    }
  }

  handleFlag(row, col) {
    if (this.gameStatus === "lost" || this.gameStatus === "won") return;
    if (this.firstClick) return;
    const cell = this.boardState[row]?.[col];
    if (!cell || cell.revealed) return;

    cell.flagged = !cell.flagged;
    this.remainingFlags += cell.flagged ? -1 : 1;
    this.#updateMineCounter();
    this.#updateCellVisual(cell);
    if (this.gameStatus !== "lost" && this.gameStatus !== "won") {
      this.sound?.play(cell.flagged ? "flag" : "unflag");
    }
  }

  handleChord(row, col) {
    if (this.gameStatus === "lost" || this.gameStatus === "won") return;
    const cell = this.boardState[row]?.[col];
    if (!cell || !cell.revealed || cell.adjacent === 0) return;

    const neighbors = this.#getNeighbors(cell.row, cell.col);
    const flaggedCount = neighbors.filter((neighbor) => neighbor.flagged).length;
    if (flaggedCount !== cell.adjacent) return;

    let triggeredMine = false;
    let totalRevealed = 0;

    for (const neighbor of neighbors) {
      if (neighbor.flagged || neighbor.revealed) continue;
      const result = this.#revealCell(neighbor);
      if (result.triggeredMine) {
        triggeredMine = true;
        break;
      }
      if (result.revealed) {
        totalRevealed += result.count;
      }
    }

    if (triggeredMine) {
      this.#finalizeLoss(cell);
      return;
    }

    if (totalRevealed > 0 && this.gameStatus !== "lost") {
      this.sound?.play(totalRevealed > 1 ? "cascade" : "reveal");
    }
  }

  stopTimer() {
    if (this.timerId) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  refreshResponsiveLayout() {
    this.#applyResponsiveBoardStyles();
  }

  #buildEmptyBoard() {
    this.boardState = Array.from({ length: this.config.rows }, (_, row) =>
      Array.from({ length: this.config.cols }, (_, col) => ({
        row,
        col,
        hasMine: false,
        adjacent: 0,
        revealed: false,
        flagged: false,
        element: null
      }))
    );
    this.totalSafeCells = this.config.rows * this.config.cols - this.config.mines;
  }

  #applyResponsiveBoardStyles() {
    if (!this.boardElement) return;
    const aspectRatio = `${this.config.rows} / ${this.config.cols}`;
    const isMobileLayout = window.matchMedia?.("(max-width: 680px)")?.matches ?? false;
    const potentialArea = this.boardAreaElement && this.boardAreaElement.isConnected
      ? this.boardAreaElement
      : (this.boardElement.parentElement?.classList?.contains("board-area")
        ? this.boardElement.parentElement
        : null);

    if (potentialArea && potentialArea.classList.contains("board-area")) {
      this.boardAreaElement = potentialArea;
    }

    if (isMobileLayout) {
      this.boardElement.style.aspectRatio = aspectRatio;
      if (this.boardAreaElement) {
        this.boardAreaElement.style.aspectRatio = aspectRatio;
        this.boardAreaElement.classList.toggle("board-area--square", this.config.rows === this.config.cols);
      }
    } else {
      this.boardElement.style.removeProperty("aspect-ratio");
      if (this.boardAreaElement) {
        this.boardAreaElement.style.removeProperty("aspect-ratio");
        this.boardAreaElement.classList.remove("board-area--square");
      }
    }

    const longestSide = Math.max(this.config.rows, this.config.cols);
    let size = "small";
    if (longestSide >= 22) {
      size = "large";
    } else if (longestSide >= 15) {
      size = "medium";
    }
    this.boardElement.dataset.size = size;
  }

  #renderBoard() {
    if (!this.boardElement) return;
    this.boardElement.innerHTML = "";
    this.boardElement.style.gridTemplateColumns = `repeat(${this.config.cols}, minmax(0, 1fr))`;
    this.boardElement.style.gridTemplateRows = `repeat(${this.config.rows}, minmax(0, 1fr))`;
    this.#applyResponsiveBoardStyles();

    this.boardState.forEach((row) => {
      row.forEach((cell) => {
        const element = document.createElement("button");
        element.type = "button";
        element.className = "cell";
        element.dataset.row = cell.row;
        element.dataset.col = cell.col;
        element.dataset.longPressContext = "0";
        element.setAttribute("role", "gridcell");
        element.setAttribute("aria-label", "未揭开");

        let longPressTimer = null;
        let contextmenuGuardTimer = null;
        let longPressTriggered = false;

        const clearLongPress = () => {
          if (longPressTimer) {
            window.clearTimeout(longPressTimer);
            longPressTimer = null;
          }
        };

        const clearContextmenuGuardTimer = () => {
          if (contextmenuGuardTimer) {
            window.clearTimeout(contextmenuGuardTimer);
            contextmenuGuardTimer = null;
          }
        };

        const setContextmenuGuardActive = () => {
          clearContextmenuGuardTimer();
          element.dataset.longPressContext = "1";
        };

        const resetContextmenuGuardImmediate = () => {
          clearContextmenuGuardTimer();
          element.dataset.longPressContext = "0";
        };

        const resetContextmenuGuardWithDelay = () => {
          clearContextmenuGuardTimer();
          contextmenuGuardTimer = window.setTimeout(() => {
            element.dataset.longPressContext = "0";
            contextmenuGuardTimer = null;
          }, 250);
        };

        const cancelTouchInteraction = (event) => {
          if (event.pointerType !== "touch") return;
          clearLongPress();
          element.releasePointerCapture?.(event.pointerId);
          if (longPressTriggered) {
            resetContextmenuGuardWithDelay();
          } else {
            resetContextmenuGuardImmediate();
          }
          longPressTriggered = false;
        };

        element.addEventListener("pointerdown", (event) => {
          if (event.pointerType === "touch") {
            event.preventDefault();
            resetContextmenuGuardImmediate();
            longPressTriggered = false;
            clearLongPress();
            element.setPointerCapture?.(event.pointerId);
            longPressTimer = window.setTimeout(() => {
              longPressTimer = null;
              longPressTriggered = true;
              setContextmenuGuardActive();
              this.handleFlag(cell.row, cell.col);
            }, TOUCH_LONG_PRESS_MS);
            return;
          }

          if (event.pointerType === "mouse" && event.button !== 0) {
            return;
          }

          clearLongPress();
          resetContextmenuGuardImmediate();
          longPressTriggered = false;
        });

        element.addEventListener("pointerup", (event) => {
          if (event.pointerType === "touch") {
            if (!longPressTriggered) {
              this.handleReveal(cell.row, cell.col);
            }
            event.preventDefault();
            cancelTouchInteraction(event);
            return;
          }

          if (event.button === 0) {
            this.handleReveal(cell.row, cell.col);
          }
          clearLongPress();
          resetContextmenuGuardImmediate();
          longPressTriggered = false;
        });

        element.addEventListener("pointercancel", cancelTouchInteraction);
        element.addEventListener("pointerleave", cancelTouchInteraction);

        element.addEventListener("contextmenu", (event) => {
          event.preventDefault();
          if (element.dataset.longPressContext === "1") {
            resetContextmenuGuardImmediate();
            return;
          }
          resetContextmenuGuardImmediate();
          this.handleFlag(cell.row, cell.col);
        });
        element.addEventListener("dblclick", () => this.handleChord(cell.row, cell.col));

        this.boardElement.appendChild(element);
        cell.element = element;
      });
    });
  }

  #plantMines(excludeRow, excludeCol) {
    const available = [];
    for (let row = 0; row < this.config.rows; row += 1) {
      for (let col = 0; col < this.config.cols; col += 1) {
        if (row === excludeRow && col === excludeCol) continue;
        available.push({ row, col });
      }
    }

    shuffle(available);

    for (let i = 0; i < this.config.mines; i += 1) {
      const { row, col } = available[i];
      this.boardState[row][col].hasMine = true;
    }
  }

  #calculateAdjacents() {
    this.boardState.forEach((row) => {
      row.forEach((cell) => {
        if (cell.hasMine) {
          cell.adjacent = -1;
          return;
        }
        const count = this.#getNeighbors(cell.row, cell.col).filter((neighbor) => neighbor.hasMine).length;
        cell.adjacent = count;
      });
    });
  }

  #revealCell(cell, { playSound = false } = {}) {
    if (cell.revealed || cell.flagged) {
      return { revealed: false, triggeredMine: false, count: 0 };
    }

    cell.revealed = true;
    if (cell.hasMine) {
      this.#updateCellVisual(cell);
      return { revealed: false, triggeredMine: true, count: 0 };
    }

    let revealedCount = 1;
    this.revealedSafeCells += 1;
    this.#updateCellVisual(cell);

    if (cell.adjacent === 0) {
      const queue = [cell];
      while (queue.length > 0) {
        const current = queue.shift();
        this.#getNeighbors(current.row, current.col).forEach((neighbor) => {
          if (!neighbor.revealed && !neighbor.hasMine && !neighbor.flagged) {
            neighbor.revealed = true;
            this.revealedSafeCells += 1;
            revealedCount += 1;
            this.#updateCellVisual(neighbor);
            if (neighbor.adjacent === 0) {
              queue.push(neighbor);
            }
          }
        });
      }
    }

    this.#checkWinCondition();

    if (playSound && this.gameStatus !== "lost") {
      const key = revealedCount > 1 || cell.adjacent === 0 ? "cascade" : "reveal";
      this.sound?.play(key);
    }

    return { revealed: true, triggeredMine: false, count: revealedCount };
  }

  #finalizeLoss(triggerCell) {
    if (this.gameStatus === "lost") return;
    this.gameStatus = "lost";
    this.stopTimer();
    this.#revealAllMines(triggerCell);
    this.boardState.forEach((row) => {
      row.forEach((cell) => {
        if (cell.flagged && cell.hasMine && cell.element) {
          cell.element.classList.add("flagged-final");
        }
        if (!cell.hasMine && cell.flagged && cell.element) {
          cell.element.classList.add("wrong-flag");
          cell.element.textContent = "✕";
          cell.element.setAttribute("aria-label", "误标记的旗子");
        }
        if (cell.element) cell.element.disabled = true;
      });
    });
    this.#notifyAnswerUpdate({ triggeredCell: triggerCell });
    this.#setStatus("踩雷了，遗憾！重新试试吧。");
    this.sound?.play("loss");
    this.callbacks.onLoss?.({
      config: this.getConfig(),
      presetKey: this.presetKey,
      elapsed: this.elapsed
    });
  }

  #checkWinCondition() {
    if (this.revealedSafeCells !== this.totalSafeCells) return;
    if (this.gameStatus === "won") return;
    this.gameStatus = "won";
    this.stopTimer();
    this.#setStatus("恭喜排雷成功！");
    this.sound?.play("win");
    this.boardState.forEach((row) => {
      row.forEach((cell) => {
        if (cell.hasMine && !cell.flagged) {
          cell.flagged = true;
          this.#updateCellVisual(cell);
        }
        if (cell.hasMine && cell.flagged && cell.element) {
          cell.element.classList.add("flagged-final");
        }
        if (cell.element) cell.element.disabled = true;
      });
    });
    this.remainingFlags = 0;
    this.#updateMineCounter();
    this.#notifyAnswerUpdate();
    this.callbacks.onWin?.({
      config: this.getConfig(),
      presetKey: this.presetKey,
      elapsed: this.elapsed
    });
  }

  #revealAllMines(triggeredCell) {
    this.boardState.forEach((row) => {
      row.forEach((cell) => {
        if (!cell.hasMine) return;
        cell.revealed = true;
        if (cell.element) {
          cell.element.classList.add("mine");
          cell.element.classList.toggle("triggered", cell === triggeredCell);
          cell.element.textContent = "";
          cell.element.setAttribute("aria-label", cell === triggeredCell ? "引爆地雷" : "地雷");
        }
      });
    });
  }

  #updateCellVisual(cell) {
    const { element } = cell;
    if (!element) return;

    element.classList.remove("wrong-flag");
    element.classList.remove("flagged-final");
    element.classList.toggle("revealed", cell.revealed);
    element.classList.toggle("flagged", cell.flagged);
    element.disabled = cell.revealed || this.gameStatus === "lost" || this.gameStatus === "won";

    if (cell.flagged) {
      element.textContent = "";
      element.setAttribute("aria-label", "旗标");
      element.dataset.value = "";
      return;
    }

    if (!cell.revealed) {
      element.textContent = "";
      element.setAttribute("aria-label", "未揭开");
      element.dataset.value = "";
      return;
    }

    if (cell.adjacent > 0) {
      element.textContent = cell.adjacent;
      element.dataset.value = cell.adjacent;
      element.setAttribute("aria-label", `${cell.adjacent} 个相邻地雷`);
    } else {
      element.textContent = "";
      element.dataset.value = "";
      element.setAttribute("aria-label", "空白安全格");
    }
  }

  #getNeighbors(row, col) {
    const neighbors = [];
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (nr < 0 || nr >= this.config.rows || nc < 0 || nc >= this.config.cols) continue;
        neighbors.push(this.boardState[nr][nc]);
      }
    }
    return neighbors;
  }

  #startTimer() {
    this.stopTimer();
    this.timerId = window.setInterval(() => {
      this.elapsed += 1;
      this.#updateTimer();
    }, 1000);
  }

  #updateTimer() {
    if (this.timerElement) {
      this.timerElement.textContent = `时间: ${String(this.elapsed).padStart(3, "0")}`;
    }
  }

  #updateMineCounter() {
    if (this.mineCounterElement) {
      const prefix = this.remainingFlags < 0 ? "-" : "";
      const value = Math.abs(this.remainingFlags);
      this.mineCounterElement.textContent = `雷: ${prefix}${String(value).padStart(3, "0")}`;
    }
  }

  #setStatus(message) {
    if (this.statusElement) {
      this.statusElement.textContent = message;
    }
  }

  #notifyAnswerUpdate({ triggeredCell = null } = {}) {
    if (!this.callbacks.onAnswerUpdate) return;
    const snapshot = this.boardState.map((row) =>
      row.map((cell) => ({
        hasMine: cell.hasMine,
        adjacent: cell.adjacent,
        triggered: triggeredCell ? cell === triggeredCell : false
      }))
    );
    this.callbacks.onAnswerUpdate({
      config: this.getConfig(),
      board: snapshot
    });
  }

  #handleContextMenu(event) {
    event.preventDefault();
  }
}

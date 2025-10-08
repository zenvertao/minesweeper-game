import { LEADERBOARD_SIZE, STORAGE_KEYS } from "./config.js";

function createDefaultData() {
  return { version: 1, boards: {} };
}
const DEFAULT_NICKNAME = "玩家";

function cloneConfig(config = {}) {
  const { rows = 0, cols = 0, mines = 0 } = config;
  return { rows, cols, mines };
}

export class LeaderboardStore {
  constructor() {
    this.storage = getStorage();
    this.data = this.#loadLeaderboard();
    if (!this.data.boards) this.data.boards = {};
    this.nickname = this.#loadNickname();
  }

  getNickname() {
    return this.nickname;
  }

  setNickname(name) {
    const next = (name ?? "").trim() || DEFAULT_NICKNAME;
    this.nickname = next;
    this.#saveNickname();
    return this.nickname;
  }

  recordResult({ key, label, config, name, time, timestamp = Date.now() }) {
    if (!key || !config) return { rank: null, entries: [] };
    const board = this.#ensureBoard(key, label, config);
    const entryName = (name ?? this.nickname ?? DEFAULT_NICKNAME).trim() || DEFAULT_NICKNAME;
    const entry = { name: entryName, time, timestamp };
    board.entries.push(entry);
    board.entries.sort((a, b) => {
      if (a.time === b.time) return a.timestamp - b.timestamp;
      return a.time - b.time;
    });
    if (board.entries.length > LEADERBOARD_SIZE) {
      board.entries.length = LEADERBOARD_SIZE;
    }
    const rankIndex = board.entries.findIndex((item) => item === entry);
    this.#saveLeaderboard();
    return { rank: rankIndex >= 0 ? rankIndex + 1 : null, entries: board.entries.slice() };
  }

  getEntries(key) {
    const board = this.data.boards[key];
    return board ? board.entries.slice() : [];
  }

  updateEntryName(key, timestamp, name) {
    if (!key || !Number.isFinite(timestamp)) return false;
    const board = this.data.boards[key];
    if (!board || !Array.isArray(board.entries)) return false;
    const nextName = (name ?? this.nickname ?? DEFAULT_NICKNAME).trim() || DEFAULT_NICKNAME;
    let changed = false;
    board.entries = board.entries.map((entry) => {
      if (!changed && entry.timestamp === timestamp) {
        changed = entry.name !== nextName;
        return { ...entry, name: nextName };
      }
      return entry;
    });
    if (changed) {
      this.#saveLeaderboard();
    }
    return changed;
  }

  getBoards() {
    return Object.entries(this.data.boards).map(([key, board]) => ({
      key,
      label: board.label,
      config: cloneConfig(board.config)
    }));
  }

  #ensureBoard(key, label, config) {
    const boards = this.data.boards;
    if (!boards[key]) {
      boards[key] = { label, config: cloneConfig(config), entries: [] };
    } else {
      boards[key].label = label ?? boards[key].label;
      boards[key].config = cloneConfig(config);
    }
    return boards[key];
  }

  #loadLeaderboard() {
    if (!this.storage) return createDefaultData();
    try {
      const raw = this.storage.getItem(STORAGE_KEYS.leaderboard);
      if (!raw) return createDefaultData();
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object" || !data.boards) return createDefaultData();
      const boards = data.boards;
      Object.keys(boards).forEach((key) => {
        const board = boards[key];
        if (!board || typeof board !== "object") {
          delete boards[key];
        } else {
          board.entries = Array.isArray(board.entries) ? board.entries : [];
          board.config = cloneConfig(board.config ?? {});
          board.label = board.label ?? "未知模式";
        }
      });
      return { version: 1, boards };
    } catch (_) {
      return createDefaultData();
    }
  }

  #loadNickname() {
    if (!this.storage) return DEFAULT_NICKNAME;
    try {
      const value = this.storage.getItem(STORAGE_KEYS.nickname);
      const fallback = (value ?? "").trim();
      return fallback || DEFAULT_NICKNAME;
    } catch (_) {
      return DEFAULT_NICKNAME;
    }
  }

  #saveLeaderboard() {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEYS.leaderboard, JSON.stringify(this.data));
    } catch (_) {
      /* ignore persistence errors */
    }
  }

  #saveNickname() {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEYS.nickname, this.nickname);
    } catch (_) {
      /* ignore persistence errors */
    }
  }
}

function getStorage() {
  try {
    const storage = window.localStorage;
    const testKey = "__ms_test__";
    storage.setItem(testKey, testKey);
    storage.removeItem(testKey);
    return storage;
  } catch (_) {
    return null;
  }
}

export const PRESETS = {
  beginner: { rows: 9, cols: 9, mines: 10, label: "初级 · 9×9 · 10雷" },
  intermediate: { rows: 16, cols: 16, mines: 40, label: "中级 · 16×16 · 40雷" },
  expert: { rows: 16, cols: 30, mines: 99, label: "高级 · 16×30 · 99雷" }
};

export const DEFAULT_PRESET_KEY = "beginner";
export const DEFAULT_CONFIG = { ...PRESETS[DEFAULT_PRESET_KEY] };

export const BOARD_LIMITS = {
  rows: { min: 4, max: 30 },
  cols: { min: 4, max: 30 },
  mines: { min: 1 }
};

export const STORAGE_KEYS = {
  theme: "minesweeper-theme",
  leaderboard: "minesweeper-leaderboard",
  nickname: "minesweeper-nickname"
};

export const LEADERBOARD_SIZE = 10;

export function getBoardKey(config, presetKey) {
  if (presetKey && PRESETS[presetKey]) {
    return `preset:${presetKey}`;
  }
  const { rows, cols, mines } = config;
  return `custom:${rows}x${cols}:${mines}`;
}

export function getConfigLabel(config, presetKey) {
  if (presetKey && PRESETS[presetKey]) {
    return PRESETS[presetKey].label;
  }
  const { rows, cols, mines } = config;
  return `自定义 · ${rows}×${cols} · ${mines}雷`;
}

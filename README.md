# Minesweeper Game

<div align="center">
  <p>一个面向桌面与移动端的高质感网页扫雷游戏</p>
  <p><a href="https://zenvertao.github.io/minesweeper-game/">🎮 在线演示</a></p>
  <p><a href="README.en.md">English</a> | 中文</p>
</div>

## ✨ 主要特点
- 响应式棋盘：自动匹配屏幕尺寸，移动端零边距布局
- 中央覆盖层重开机制：胜负后展示模糊效果与“重新开始”按钮
- 本地排行榜：胜利后自动上榜，可实时编辑昵称
- 深浅色主题一致性：按钮、棋格、雷/旗/数字均做细致调色
- 开发者模式：`?dev=1` 开启自定义参数与答案叠层（按 ` 键）

## 🎮 操作说明
- 桌面（PC）
  - 翻开：左键点击
  - 插旗：右键点击
- 移动（Mobile）
  - 翻开：轻触方块
  - 插旗：长按方块

## 🚀 使用指南
### 直接运行
下载项目后直接打开 `index.html` 即可开始游戏。

### 本地服务器
```bash
python3 -m http.server 8080
# 或
npx http-server -p 8080
```

## 📁 项目结构
```
.
├─ assets/favicon.svg        # 网站图标
├─ index.html                # 单页入口，引用样式与脚本
├─ assets/
│  ├─ css/styles.css         # 全量样式：主题、棋盘、覆盖层、排行榜
│  └─ js/
│     ├─ main.js             # UI 控制、布局响应、排行榜与主题切换
│     ├─ game.js             # 掌管游戏逻辑、手势处理、覆盖层联动
│     ├─ leaderboard.js      # 本地排行榜存储与渲染
│     ├─ audio.js            # 游戏音效播放
│     └─ config.js           # 难度预设与参数限制
```

## 🏆 排行榜
- 本地存储 Top N 成绩，记录名称、用时与时间戳
- 胜利上榜时弹出排行榜并高亮最新成绩
- 可随时编辑昵称，自动同步历史记录

## 🔧 兼容性
- 支持 Chrome、Firefox、Edge、Safari（含 iOS）等现代浏览器
- 建议通过本地服务器访问，以确保 ES 模块能正常加载

---

<div align="center">
  <p>Made with ❤️ by Zenver Tao</p>
  <p><a href="LICENSE">开源许可：MIT License</a></p>
</div>

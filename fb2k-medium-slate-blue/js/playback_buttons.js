/**
 * @description 播放控制按钮 — 播放/暂停、停止、上下曲、快进快退、播放模式、随机
 */

"use strict";

include("lib/config.js");
const PANEL_CONFIG = THEME_CONFIG.create(THEME_CONFIG.PANEL.PLAYBACK_BUTTONS);
window.DrawMode = PANEL_CONFIG.get(THEME_CONFIG.KEY.DRAW_MODE);

include("lib/utils.js");
include("lib/data.js");
include("lib/interaction.js");
include("lib/theme.js");
include("lib/icons.js");
include("lib/i18n.js");

window.DefineScript("Playback Buttons", {
  author: "Bananadurian",
  version: "2.1.0",
  options: { grab_focus: THEME.CFG.GRAB_FOCUS },
});

// ============================================================================
// 1. 工具
// ============================================================================

let tooltip = _createDefaultTooltip();

// ============================================================================
// 2. 资源定义
// ============================================================================

// TitleFormat 定义
const lovedTf = fb.TitleFormat("%loved%");
let playing_track_metadb = fb.IsPlaying ? fb.GetNowPlaying() : null;

const BTN_LAYOUT = {
  itemGap: _scale(10),
  sizes: { S: _scale(18), L: _scale(18) },
  items: [
    {
      key: "love",
      size: "S",
      img: "love_off",
      func: () => fb.RunContextCommand("Last.fm/Love"),
      tipText: I18N.t("playback_buttons.love_on"),
    },
    {
      key: "replay",
      size: "S",
      img: "replay",
      func: () => fb.Play(),
      tipText: I18N.t("playback_buttons.replay"),
    },
    {
      key: "stop",
      size: "S",
      img: "stop",
      func: () => fb.Stop(),
      tipText: I18N.t("playback_buttons.stop"),
    },
    {
      key: "rewind",
      size: "S",
      img: "rewind",
      func: () => fb.RunMainMenuCommand("Playback/Seek/Back by 5 seconds"),
      tipText: I18N.t("playback_buttons.rewind"),
    },
    {
      key: "prev",
      size: "L",
      img: "previous",
      func: () => fb.Prev(),
      tipText: I18N.t("playback_buttons.prev"),
    },
    {
      key: "play",
      size: "L",
      img: "play",
      func: () => fb.PlayOrPause(),
      tipText: I18N.t("playback_buttons.play"),
    },
    {
      key: "next",
      size: "L",
      img: "next",
      func: () => fb.Next(),
      tipText: I18N.t("playback_buttons.next"),
    },
    {
      key: "forward",
      size: "S",
      img: "forward",
      func: () => fb.RunMainMenuCommand("Playback/Seek/Ahead by 5 seconds"),
      tipText: I18N.t("playback_buttons.forward"),
    },
    {
      key: "order",
      size: "S",
      img: "order_default",
      func: () => togglePlaybackOrder(),
      tipText: I18N.t("playback_buttons.order"),
    },
    {
      key: "random",
      size: "S",
      img: "random",
      func: () => fb.Random(),
      tipText: I18N.t("playback_buttons.random"),
    },
  ],
};

// ============================================================================
// 3. 业务逻辑
// ============================================================================

const buttons = {};
let currentHoverBtn = null;
let panelW = window.Width;
let panelH = window.Height;

// 透明同步通知 freshness 窗口与兜底延迟 — 通道定义见 lib/data.js NOTIFY.TRANSPARENT_SYNC
let transparentTrackRepaintTimer = null;
let lastTransparentNotifyEpoch = 0;
let lastTransparentNotifyTs = 0;

const ORDER_CONFIG = {
  0: {
    img: "order_default",
    hover: "order_default_hover",
    tip: I18N.t("playback_buttons.order_mode_0"),
  },
  1: {
    img: "order_repeat",
    hover: "order_repeat_hover",
    tip: I18N.t("playback_buttons.order_mode_1"),
  },
  2: {
    img: "order_track",
    hover: "order_track_hover",
    tip: I18N.t("playback_buttons.order_mode_2"),
  },
  3: {
    img: "order_default",
    hover: "order_default_hover",
    tip: I18N.t("playback_buttons.order_mode_3"),
  },
  4: {
    img: "order_shuffle",
    hover: "order_shuffle_hover",
    tip: I18N.t("playback_buttons.order_mode_4"),
  },
  default: {
    img: "order_default",
    hover: "order_default_hover",
    tip: I18N.t("playback_buttons.order_mode_default"),
  },
};

/** 从 BTN_LAYOUT 配置创建所有按钮并同步初始状态 */
function createButtons() {
  BTN_LAYOUT.items.forEach((it) => {
    buttons[it.key] = new Button({
      imgNormal: iconMgr.get("player", it.img),
      imgHover: iconMgr.get("player", it.img + "_hover"),
      func: it.func,
      tipText: it.tipText,
    });
  });
  syncButtonStates();
}

/** 主题模式变化后原位刷新所有按钮图标，保留几何与 hover 状态 */
function refreshIcons() {
  BTN_LAYOUT.items.forEach((it) => {
    const btn = buttons[it.key];
    if (!btn) return;
    btn.updateState(
      iconMgr.get("player", it.img),
      iconMgr.get("player", it.img + "_hover"),
      btn.tipText,
    );
  });
  syncButtonStates();
}

/** 同步播放/暂停按钮图标与提示文字 */
function syncPlayPauseState() {
  if (fb.IsPlaying && !fb.IsPaused) {
    buttons.play.updateState(
      iconMgr.get("player", "pause"),
      iconMgr.get("player", "pause_hover"),
      I18N.t("playback_buttons.pause"),
    );
  } else {
    buttons.play.updateState(
      iconMgr.get("player", "play"),
      iconMgr.get("player", "play_hover"),
      I18N.t("playback_buttons.play"),
    );
  }
}

/** 同步停止按钮图标（区分普通停止 / 稍后停止） */
function syncStopState() {
  if (fb.StopAfterCurrent) {
    buttons.stop.updateState(
      iconMgr.get("player", "stop_after"),
      iconMgr.get("player", "stop_hover"),
      I18N.t("playback_buttons.stop_after_current"),
      () => fb.Stop(),
    );
  } else {
    buttons.stop.updateState(
      iconMgr.get("player", "stop"),
      iconMgr.get("player", "stop_hover"),
      I18N.t("playback_buttons.stop_default"),
      () => fb.Stop(),
    );
  }
}

/** 同步播放模式按钮图标与提示文字 */
function syncOrderState() {
  const orderId = plman.PlaybackOrder;
  const cfg = ORDER_CONFIG[orderId] || ORDER_CONFIG.default;
  buttons.order.updateState(
    iconMgr.get("player", cfg.img),
    iconMgr.get("player", cfg.hover),
    cfg.tip,
  );
}

/**
 * 同步 喜欢 按钮图标与提示文字
 * 依赖foo_scrobble组件，
 * 支持love标记(目前自定义存储标签是 loved，没有写入音频文件)，字段（默认 %lfm_love%/ loved）：
 * 被喜爱时为 1，被厌恶时为 -1，否则为空。
 * @param {FbMetadbHandle} metadb
 */
function syncLoveState() {
  if (!playing_track_metadb) return null;
  const loved = lovedTf.EvalWithMetadb(playing_track_metadb);
  // console.log("==================loved");
  // console.log(loved);
  // Button.updateState(imgNormal, imgHover, tipText, func, imgActivate)
  let imgNormal, imgHover, tipText, func;
  if (!loved) {
    imgNormal = iconMgr.get("player", "love_off");
    imgHover = iconMgr.get("player", "love_on");
    tipText = I18N.t("playback_buttons.love_on");
    func = () => fb.RunContextCommand("Last.fm/Love");
  } else if (loved==="1") {
    imgNormal = iconMgr.get("player", "love_on");
    imgHover = iconMgr.get("player", "love_off");
    tipText = I18N.t("playback_buttons.love_off");
    func = () => fb.RunContextCommand("Last.fm/Unlove");
  } else if (loved==="-1") {
    imgNormal = iconMgr.get("player", "hate");
    imgHover = iconMgr.get("player", "love_off");
    tipText = I18N.t("playback_buttons.hate_off");
    func = () => fb.RunContextCommand("Last.fm/Unlove");
  };

  buttons.love.updateState(imgNormal, imgHover, tipText, func);
}

/** 同步所有按钮外观状态（播放/停止/模式） */
function syncButtonStates() {
  syncPlayPauseState();
  syncStopState();
  syncOrderState();
  syncLoveState();
}

/** 循环切换播放模式 (Default → Repeat → Shuffle)，跳过随机模式 */
function togglePlaybackOrder() {
  const cycle = [0, 1, 2, 4]; // 跳过模式 3 (随机播放), 仅循环 Default/Repeat/Shuffle
  const pos = cycle.indexOf(plman.PlaybackOrder);
  const nextIndex = pos === -1 || pos >= cycle.length - 1 ? 0 : pos + 1;
  plman.PlaybackOrder = cycle[nextIndex];
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
function showOrderMenu(x, y) {
  const menu = window.CreatePopupMenu();
  const modes = [
    { id: 0, text: I18N.t("playback_buttons.order_menu_0") },
    { id: 1, text: I18N.t("playback_buttons.order_menu_1") },
    { id: 2, text: I18N.t("playback_buttons.order_menu_2") },
    { id: 3, text: I18N.t("playback_buttons.order_menu_3") },
    { id: 4, text: I18N.t("playback_buttons.order_menu_4") },
    { id: 5, text: I18N.t("playback_buttons.order_menu_5") },
    { id: 6, text: I18N.t("playback_buttons.order_menu_6") },
  ];

  modes.forEach((m, i) => {
    menu.AppendMenuItem(MF_STRING, i + 1, m.text);
  });

  const currentIdx = modes.findIndex((m) => m.id === plman.PlaybackOrder);
  if (currentIdx !== -1) {
    menu.CheckMenuRadioItem(1, modes.length, currentIdx + 1);
  }

  const idx = menu.TrackPopupMenu(x, y);
  if (idx > 0) {
    plman.PlaybackOrder = modes[idx - 1].id;
  }
}

// ============================================================================
// 4. 主回调函数
// ============================================================================

createButtons();

/**
 * @returns {void}
 */
function on_size() {
  if (window.Width <= 0 || window.Height <= 0) return;
  panelW = window.Width;
  panelH = window.Height;

  const cfg = BTN_LAYOUT;
  const items = cfg.items;
  const totalW =
    items.reduce((s, it) => s + cfg.sizes[it.size], 0) +
    cfg.itemGap * (items.length - 1);
  let x = Math.round((panelW - totalW) / 2);
  const cy = Math.round(panelH / 2);
  items.forEach((it) => {
    const btn = buttons[it.key];
    const s = cfg.sizes[it.size];
    btn.x = x;
    btn.y = Math.round(cy - s / 2);
    btn.w = s;
    btn.h = s;
    x += s + cfg.itemGap;
  });
}

/**
 * @param {GdiGraphics} gr
 * @returns {void}
 */
function on_paint(gr) {
  if (!window.IsTransparent) {
    gr.FillSolidRect(0, 0, panelW, panelH, THEME.COL.BG);
  }
  for (let key in buttons) {
    buttons[key].paint(gr);
  }
}

// --- 悬停状态机 ---
/**
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
function on_mouse_move(x, y) {
  let newHoverBtn = null;

  // 查找当前悬停按钮
  for (let key in buttons) {
    if (buttons[key].containsPoint(x, y)) {
      newHoverBtn = buttons[key];
      break;
    }
  }

  if (newHoverBtn !== currentHoverBtn) {
    // 离开旧按钮
    if (currentHoverBtn) {
      currentHoverBtn.deactivate();
    }

    // 进入新按钮
    if (newHoverBtn) {
      newHoverBtn.activate();
      tooltip(newHoverBtn.tipText);
      _setCursor(CURSOR_HAND);
    } else {
      tooltip("");
      _setCursor(CURSOR_ARROW);
    }

    currentHoverBtn = newHoverBtn;
  }
}

/**
 * @returns {void}
 */
function on_mouse_leave() {
  if (currentHoverBtn) {
    currentHoverBtn.deactivate();
    currentHoverBtn = null;
  }
  tooltip("");
  _setCursor(CURSOR_ARROW);
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
function on_mouse_lbtn_up(x, y) {
  if (currentHoverBtn) {
    currentHoverBtn.onLbtnUp(x, y);
  }
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {void}
 */
function on_mouse_lbtn_dblclk(x, y) {
  if (!currentHoverBtn) {
    fb.RunMainMenuCommand("View/Show now playing in playlist");
  }
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function on_mouse_rbtn_up(x, y) {
  if (buttons.stop.containsPoint(x, y)) {
    fb.StopAfterCurrent = !fb.StopAfterCurrent;
    syncStopState();
    return true;
  }
  if (buttons.order.containsPoint(x, y)) {
    showOrderMenu(x, y);
    return true;
  }
  return false;
}

/**
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function on_mouse_rbtn_down(x, y) {
  // 屏蔽默认右键菜单
  for (let key in buttons) {
    if (buttons[key].containsPoint(x, y)) return true;
  }
  return false;
}

function clearTransparentTrackRepaintTimers() {
  if (transparentTrackRepaintTimer) {
    window.ClearTimeout(transparentTrackRepaintTimer);
    transparentTrackRepaintTimer = null;
  }
}

function scheduleTransparentTrackRepaintFallback() {
  if (!window.IsTransparent || !window.IsVisible) return;

  clearTransparentTrackRepaintTimers();
  transparentTrackRepaintTimer = window.SetTimeout(function () {
    transparentTrackRepaintTimer = null;
    if (!window.IsVisible) return;
    if (
      Date.now() - lastTransparentNotifyTs <=
      THEME.LAYOUT.TRANSPARENT_SYNC_NOTIFY_FRESH_MS
    )
      return;
    window.Repaint();
  }, THEME.LAYOUT.TRANSPARENT_REPAINT_FALLBACK_DELAY_MS);
}

/** @returns {void} */
function on_playback_starting() {
  syncPlayPauseState();
}

/**
 *
 * @param {FbMetadbHandle} metadb
 * @returns {void}
 */
function on_playback_new_track(metadb) {
  playing_track_metadb = metadb;
  syncPlayPauseState();
  syncLoveState();
  scheduleTransparentTrackRepaintFallback();
}

/**
 * @param {number} reason
 * @returns {void}
 */
function on_playback_stop(reason) {
  if (reason !== 2) {
    syncPlayPauseState();
    syncStopState();
  }
}
/** @returns {void} */
function on_playback_pause() {
  syncPlayPauseState();
}

function on_metadb_changed(handle_list, fromhook) {
  syncLoveState();
};

/** @returns {void} */
function on_playback_order_changed() {
  syncOrderState();
}

/**
 * @returns {void}
 */
function on_colours_changed() {
  _refreshThemeColors();
  refreshIcons();
  window.Repaint();
}

/**
 * @returns {void}
 */
function on_font_changed() {
  _refreshThemeFonts();
  window.Repaint();
}

/**
 * 透明同步通知：bg_panel_container_control 重绘后触发本面板跟随重绘。
 * 通道与发送方标识见 lib/data.js NOTIFY。
 * @param {string} name
 * @param {*} info
 * @returns {void}
 */
function on_notify_data(name, info) {
  if (!window.IsTransparent) return;
  if (name !== NOTIFY.TRANSPARENT_SYNC.name) return;
  if (!info || typeof info !== "object") return;

  const version = typeof info.v === "number" ? info.v : 0;
  if (version !== NOTIFY.TRANSPARENT_SYNC.version) return;

  const source = typeof info.source === "string" ? info.source : "";
  if (source !== NOTIFY.SOURCE.BG_PANEL_CONTAINER_CONTROL) return;

  const notifyEpoch = typeof info.epoch === "number" ? info.epoch : 0;
  if (notifyEpoch <= lastTransparentNotifyEpoch) return;

  lastTransparentNotifyEpoch = notifyEpoch;
  lastTransparentNotifyTs = Date.now();
  clearTransparentTrackRepaintTimers();
  if (window.IsVisible) window.Repaint();
}

function on_script_unload() {
  clearTransparentTrackRepaintTimers();
  // iconMgr 缓存由 JSplitter 管理生命周期，此处不手动清理
}

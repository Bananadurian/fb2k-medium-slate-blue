/**
 * @description IconManager — 统一图标资源管理：按类别延迟加载 + 缓存，注册表按需激活
 * @requires lib/utils.js (_loadImage)
 * @requires lib/theme.js (ICONS_* 路径常量)
 *
 * ## 生命周期
 * iconMgr 缓存由 JSplitter 管理生命周期，面板 `on_script_unload` 不手动调用
 * `clear()`/`clearAll()`。旧模式 `_disposeImageDict()` 释放私有字典；新模式避免
 * 跨面板引用失效。调试时可在 Console 执行 `iconMgr.clearAll()` 强制重置。
 *
 * ## Theme-mode variants
 * ui/player icons prefer `<category>/dark|light/<filename>`, falling back to
 * `<category>/<filename>`. Add variant files only for icons that need it.
 * Cache keys include the mode. Consumers holding GdiBitmap references (e.g.
 * Button) must re-fetch icons after on_colours_changed for runtime switches.
 */

"use strict";

// ============================================================================
// IconManager
// ============================================================================

class IconManager {
  constructor() {
    this._caches = {
      brands: new Map(),
      flags: new Map(),
      player: new Map(),
      ui: new Map(),
    };
  }

  /**
   * 获取图标，自动缓存 + fallback
   * @param {'brands'|'flags'|'player'|'ui'} category
   * @param {string} name - 注册表键名
   * @param {Object} [opts] - { maxWidth }
   * @returns {GdiBitmap|null}
   */
  get(category, name, opts) {
    opts = opts || {};

    // 键名规范化：统一转小写 + 空格转下划线
    const normalizedName = name.toLowerCase().replace(/\s+/g, "_");

    // 主题模式图标按模式分别缓存；非主题类别沿用原键名
    const supportsTheme = this._supportsTheme(category);
    const cacheKey = supportsTheme
      ? (THEME.IS_DARK ? "dark:" : "light:") + normalizedName
      : normalizedName;

    const cache = this._caches[category];
    if (cache && cache.has(cacheKey)) return cache.get(cacheKey);

    const registry = this._getRegistry(category);
    if (!registry) return null;

    const filename = registry[normalizedName];
    if (!filename) {
      return normalizedName === "default"
        ? null
        : this.get(category, "default", opts);
    }

    const img = this._loadIcon(category, filename, opts);
    if (img) {
      if (cache) cache.set(cacheKey, img);
      return img;
    }
    return normalizedName === "default"
      ? null
      : this.get(category, "default", opts);
  }

  /**
   * 获取注册表（懒加载）
   */
  _getRegistry(category) {
    if (category === "brands") {
      if (!IconManager._BRANDS_LOADED) IconManager._loadBrandsRegistry();
      return IconManager.BRANDS;
    }
    if (category === "player") {
      if (!IconManager._PLAYER_LOADED) IconManager._loadPlayerRegistry();
      return IconManager.PLAYER;
    }
    if (category === "ui") {
      if (!IconManager._UI_LOADED) IconManager._loadUIRegistry();
      return IconManager.UI;
    }
    if (category === "flags") {
      if (!IconManager._FLAGS_LOADED) IconManager._loadFlagsRegistry();
      return IconManager.FLAGS;
    }
    return null;
  }

  /**
   * 获取类别目录路径
   */
  _getCategoryDir(category) {
    if (category === "brands") return ICONS_BRANDS;
    if (category === "player") return ICONS_PLAYER;
    if (category === "ui") return ICONS_UI;
    if (category === "flags") return ICONS_FLAGS;
    return "";
  }

  /**
   * Whether a category supports theme-mode icon variants.
   * Only monochrome UI/player icons need adaptation; brands/flags keep their colours.
   * @param {'brands'|'flags'|'player'|'ui'} category
   * @returns {boolean}
   */
  _supportsTheme(category) {
    return category === "ui" || category === "player";
  }

  /**
   * Load an icon, preferring the current theme-mode subdirectory.
   * @param {'brands'|'flags'|'player'|'ui'} category
   * @param {string} filename
   * @param {Object} opts - { maxWidth }
   * @returns {GdiBitmap|null}
   */
  _loadIcon(category, filename, opts) {
    const dir = this._getCategoryDir(category);
    if (this._supportsTheme(category)) {
      const modeDir = dir + (THEME.IS_DARK ? "dark\\" : "light\\");
      const themed = _loadImage(modeDir + filename, opts.maxWidth);
      if (themed) return themed;
    }
    return _loadImage(dir + filename, opts.maxWidth);
  }

  /**
   * 使缓存中的某个图标失效
   */
  invalidate(category, name) {
    const cache = this._caches[category];
    if (!cache) return;
    const normalizedName = name.toLowerCase().replace(/\s+/g, "_");
    cache.delete(normalizedName);
    cache.delete("dark:" + normalizedName);
    cache.delete("light:" + normalizedName);
  }

  /**
   * 清空某个类别缓存
   */
  clear(category) {
    const cache = this._caches[category];
    if (!cache) return;
    cache.forEach(function (img) {
      if (img && typeof img.Dispose === "function") img.Dispose();
    });
    cache.clear();
  }

  /**
   * 清空所有缓存
   */
  clearAll() {
    for (const key in this._caches) this.clear(key);
  }
}

// ============================================================================
// 懒加载控制
// ============================================================================

IconManager._BRANDS_LOADED = false;
IconManager._PLAYER_LOADED = false;
IconManager._UI_LOADED = false;
IconManager._FLAGS_LOADED = false;

// ============================================================================
// 注册表（值暂用 default.svg 占位，后续替换为实际图标文件名）
// ============================================================================

IconManager._loadBrandsRegistry = function () {
  IconManager.BRANDS = {
    default: "default.png",

    // External URLs (小写 + 下划线，规范化后唯一键名)
    official_website: "house.png",
    soundcloud: "soundcloud.png",
    bandcamp: "bandcamp.png",
    instagram: "instagram.png",
    x: "x-dark.png",
    tiktok: "tiktok.png",
    youtube: "youtube.png",
    discogs: "discogs-light.png",
    allmusic: "allmuisc.png",
    musicbrainz: "musicbrainz.png",
    rate_your_music: "rate_your_music.png",
    album_of_the_year: "album_of_the_year.png",
    pitchfork: "pitchfork.png",
    metacritic: "metacritic.png",
    fandom: "fandom.png",
    wikipedia: "wikipedia-dark.png",
    last_fm: "last_fm.png",
    wikidata: "wikidata.png",
    spotify: "spotify.png",
    apple_music: "apple_music.png",
    amazon_music: "amazon_music.png",
    deezer: "deezer.png",
    genius: "genius.png",
    qobuz: "qobuz.png",
    tidal: "tidal-dark.png",
    youtube_music: "youtube_music.png",
    mora: "mora.png",

    // Source names (物理介质 + 平台来源，已统一小写 + 下划线)
    official_digital: "shopping-bag.png",
    cd: "disc-2.png",
    sacd: "sacd.png",
    sacd_cd_layer: "sacd.png",
    japan_first_press: "disc.png",
    web: "cloud.png",
    hdtracks: "HDtracks.png",
    netease: "NetEase.png",
    qq_music: "qq_music.png",
    "7digital": "7digital.png",
  };
  IconManager._BRANDS_LOADED = true;
};

IconManager._loadPlayerRegistry = function () {
  IconManager.PLAYER = {
    default: "default.png",

    // playback_buttons.js
    replay: "rotate-ccw.png",
    replay_hover: "rotate-ccw_hover.png",

    stop: "circle-stop.png",
    stop_hover: "circle-stop_hover.png",
    stop_after: "circle-stop_after.png",

    rewind: "circle-chevrons-left.png",
    rewind_hover: "circle-chevrons-left_hover.png",

    previous: "circle-chevron-left.png",
    previous_hover: "circle-chevron-left_hover.png",
    play: "circle-play.png",
    play_hover: "circle-play_hover.png",

    pause: "circle-pause.png",
    pause_hover: "circle-pause_hover.png",

    next: "circle-chevron-right.png",
    next_hover: "circle-chevron-right_hover.png",

    forward: "circle-chevrons-right.png",
    forward_hover: "circle-chevrons-right_hover.png",

    order_default: "circle-question-mark.png",
    order_default_hover: "circle-question-mark_hover.png",
    order_repeat: "repeat.png",
    order_repeat_hover: "repeat_hover.png",
    order_track: "repeat-1.png",
    order_track_hover: "repeat-1_hover.png",
    order_shuffle: "shuffle.png",
    order_shuffle_hover: "shuffle_hover.png",

    random: "dices.png",
    random_hover: "dices_hover.png",

    love_on: "heart_on.png",
    love_off: "heart_off.png",
    hate: "heart-crack.png"
  };
  IconManager._PLAYER_LOADED = true;
};

IconManager._loadUIRegistry = function () {
  IconManager.UI = {
    default: "default.png",

    // Metadata headers (biography_v2.js + album_info.js)
    aliases: "user-round.png",
    genres: "circle-small.png",
    country: "default.png",
    born: "calendar.png",
    links: "signpost.png",
    artist: "users-round.png",
    date: "calendar.png",
    language: "languages.png",
    edition: "copyright.png",

    // control_buttons.js aliases
    recent: "rotate-ccw-clock.png",
    recent_hover: "rotate-ccw-clock_hover.png",
    favorite: "flame.png",
    favorite_hover: "flame_hover.png",
    queue: "list-start.png",
    queue_hover: "list-start_hover.png",
    search: "search.png",
    search_hover: "search_hover.png",
    rg_off: "audio-lines-x_replaygain-off.png",
    rg_track: "audio-lines_replaygain-track-on.png",
    rg_album: "audio-lines_replaygain-other-on.png",
    rg_hover: "audio-lines_replaygain_hover.png",
    device_wasapi_ex: "monitor-speaker_wasapi.png",
    device_wasapi_ex_hover: "monitor-speaker_hover.png",
    device_wasapi_share: "monitor-speaker_wasapi-share.png",
    device_wasapi_share_hover: "monitor-speaker_hover.png",
    device_asio: "speaker_asio.png",
    device_asio_hover: "speaker_asio_hover.png",
    device_default: "tablet.png",
    device_default_hover: "tablet_hover.png",
    vol: "volume-2.png",
    vol_hover: "volume-2_hover.png",
    mute: "volume-x.png",
    mute_hover: "volume-x_hover.png",
    menu: "circle-ellipsis.png",
    menu_hover: "circle-ellipsis_hover.png",

    // track_info.js
    star_off: "star_off.png",
    star_on: "star_on.png",

    // Other
    "disc-3": "disc-3.png",
    "disc-3_activate": "disc-3_activate.png",
    "disc-3_hover": "disc-3_hover.png",
    "folder-search": "folder-search.png",
    "folder-search_hover": "folder-search_hover.png",
    library: "library.png",
    "list-music": "list-music.png",
    plus: "plus.png",
    plus_hover: "plus_hover.png",
  };
  IconManager._UI_LOADED = true;
};

IconManager._loadFlagsRegistry = function () {
  IconManager.FLAGS = {
    default: "un.png",

    // ISO 3166-1 alpha-2 国家代码（小写，文件名对应）
    cn: "cn.png",
    tw: "tw.png",
    hk: "hk.png",
    jp: "jp.png",
    us: "us.png",
    gb: "gb.png",
    kr: "kr.png",
    fr: "fr.png",
    de: "de.png",
    it: "it.png",
    es: "es.png",
    ru: "ru.png",
    ca: "ca.png",
    au: "au.png",
    br: "br.png",
    se: "se.png",
    no: "un.png",
    dk: "dk.png",
    fi: "un.png",
    nl: "nl.png",
    in: "un.png",
    pl: "un.png",
    ua: "un.png",
    ch: "un.png",
    at: "un.png",
    be: "un.png",
    ie: "ie.png",
    is: "is.png",
    mx: "un.png",
    ar: "un.png",
    th: "th.png",
    vn: "un.png",
    id: "un.png",
    tr: "un.png",
    gr: "un.png",
    pt: "un.png",
    cz: "un.png",
    hu: "un.png",
    ro: "un.png",
    sg: "un.png",
    za: "un.png",
    il: "un.png",
    nz: "un.png",
    ph: "un.png",
    my: "un.png",
    cl: "cl.png",
    eu: "eu.png",

    // Aliases (小写别名)
    uk: "gb.png",
    chn: "cn.png",
    usa: "us.png",
    jpn: "jp.png",
  };
  IconManager._FLAGS_LOADED = true;
};

// ============================================================================
// 单例
// ============================================================================

const iconMgr = new IconManager();

/* ============================================================================
 * I18N - Centralized Language Detection & Localized UI Strings
 *
 * - Automatically selects Japanese ("ja") when navigator.language starts with "ja"
 * - Defaults to English ("en") for all other locales
 * - Add new strings to both MESSAGES.en and MESSAGES.ja in this file
 * ============================================================================ */
export const MESSAGES = {
  en: {
    // Document & Title Screen
    pageTitle: "Rooftop Runner",
    title: "Rooftop Runner",
    tagline: "Leap the rooftops. Chase the skyline.",
    start: "Start",
    bestChip: (bestStr) => "Best: " + bestStr,

    // How-to-Play
    howtoJump: "CLICK or SPACE to jump (hold for higher)",
    howtoDoubleJump: "Press again in mid-air for a double jump",
    howtoSteer: "Move mouse or A/D to steer",
    howtoJumpTouch: "Tap Jump button to jump (hold for higher)",
    howtoDoubleJumpTouch: "Tap Jump again in mid-air for a double jump",
    howtoSteerTouch: "Hold Left / Right buttons to steer",
    howtoGoal: "Collect coins, dodge birds, pick your route",
    playHint:
      "CLICK / SPACE to jump (hold for higher) · Mid-air press for Double Jump · Mouse / A/D to steer",
    playHintTouch:
      "▲ to jump (hold for higher · mid-air for Double Jump) · Hold ◀▶ to steer",
    touchLeftLabel: "Move Left",
    touchRightLabel: "Move Right",
    touchJumpLabel: "Jump",

    // Live HUD
    hudDistance: "Distance",
    hudScore: "Score",
    hudSkyline: "Skyline",
    muteLabel: "Toggle Sound",
    muteTitle: "Toggle Sound (M)",
    locationValue: (cityName, districtName) => cityName + " · " + districtName,
    warpNextDistrict: "District Warp",
    warpNextCity: "★ City Warp",
    warpRemain: (m) => m + "m",

    // Combo & Fever HUD
    comboCount: (combo, totalMult) =>
      combo + " COMBO" + (totalMult > 1 ? " ×" + totalMult : ""),
    feverTime: "FEVER TIME ×2",
    feverRemaining: (secStr) => "FEVER ×2 · " + secStr + "s",

    // Banners & 3D Gates
    birdBanner: "🐦 Bird Strike! Combo Lost!",
    warpDistrictMilestone: (m) => m + "m MILESTONE!",
    warpDistrictTitle: (districtName) => districtName.toUpperCase(),
    warpDistrictSub: (cityName, districtSub) => cityName + " · " + districtSub,
    warpCityMilestone: (m) => "CITY WARP · " + m + "m MILESTONE!",
    warpCityTitle: (cityName) => cityName.toUpperCase(),
    warpCitySub: (citySub, districtName) => citySub + " · " + districtName,
    gateCityWarp: (cityName) => "CITY WARP: " + cityName.toUpperCase(),
    gateDistrictWarp: (m, districtName) => m + "m · " + districtName.toUpperCase(),

    // 3D Floating Popups
    popupPerfect: "PERFECT +30",
    popupPerfectFever: "PERFECT +60",
    popupNearMiss: "NEAR MISS +25",
    popupNearMissFever: "NEAR MISS +50",
    popupFever: "FEVER ×2!",
    popupBirdHit: "STAGGER!",
    popupWallHit: "BONK!",

    // Result Screen
    newBest: "★ NEW BEST! ★",
    resultDist: (m) => "You ran " + m + "m!",
    resultCoins: (n) => "Coins: " + n,
    resultScore: (scoreStr) => "Score: " + scoreStr,
    resultBest: (bestStr) => "Best: " + bestStr,
    statCombo: "Max Combo",
    statNear: "Near Miss",
    statPerfect: "Perfect",
    statCity: "City",
    playAgain: "Play Again",
    backToTitle: "Back to Title",
    shareOnX: "Share on X",
    shareText: ({ distMeters, scoreStr, coins, cityName, url }) =>
      "I ran " +
      distMeters +
      "m in Rooftop Runner!\nScore: " +
      scoreStr +
      " | Coins: " +
      coins +
      " | City: " +
      cityName +
      "\n" +
      url +
      "\n#RooftopRunner #BrowserGame",

    // Districts (keyed by DISTRICTS[i].id)
    districts: {
      downtown: {
        name: "Downtown",
        subtitle: "Low Rooftops & Tiled Eaves"
      },
      neon: {
        name: "Neon District",
        subtitle: "Bustling Skyline & Glowing Signs"
      },
      harbor: {
        name: "Harbor District",
        subtitle: "Warehouses & Gantry Cranes"
      },
      highrise: {
        name: "High-Rise District",
        subtitle: "Glass Towers & Narrow Ledges"
      }
    },

    // Cities (keyed by CITIES[i].id)
    cities: {
      tokyo: {
        name: "Tokyo",
        subtitle: "Neon Signs & Tower"
      },
      kyoto: {
        name: "Kyoto",
        subtitle: "Tiled Machiya & Pagoda"
      },
      la: {
        name: "Los Angeles",
        subtitle: "Palms & Sunset Boulevards"
      },
      ny: {
        name: "New York",
        subtitle: "Skyscrapers & Water Towers"
      },
      paris: {
        name: "Paris",
        subtitle: "Stone Mansards & Eiffel Tower"
      },
      future: {
        name: "Future City",
        subtitle: "White Domes & Neon Lines"
      }
    }
  },

  ja: {
    // Document & Title Screen
    pageTitle: "屋上ダッシュ",
    title: "屋上ダッシュ",
    tagline: "屋上を駆け抜け、世界の空へ。",
    start: "スタート",
    bestChip: (bestStr) => "ベスト: " + bestStr,

    // How-to-Play
    howtoJump: "クリック または SPACE でジャンプ（長押しで高く）",
    howtoDoubleJump: "空中でもう一度押すと2段ジャンプ",
    howtoSteer: "マウス移動 または A/Dキーで左右に操作",
    howtoJumpTouch: "ジャンプボタンをタップでジャンプ（長押しで高く）",
    howtoDoubleJumpTouch: "空中でもう一度タップで2段ジャンプ",
    howtoSteerTouch: "左右ボタンを押し続けて移動",
    howtoGoal: "コインを集め、鳥をかわし、ルートを選ぼう",
    playHint:
      "クリック / SPACEでジャンプ（長押しで高く） · 空中で2段ジャンプ · マウス / A/Dキーで移動",
    playHintTouch:
      "▲ボタンでジャンプ（長押しで高く・空中で2段） · ◀▶ボタンで移動",
    touchLeftLabel: "左へ移動",
    touchRightLabel: "右へ移動",
    touchJumpLabel: "ジャンプ",

    // Live HUD
    hudDistance: "距離",
    hudScore: "スコア",
    hudSkyline: "エリア",
    muteLabel: "音声のオン／オフ",
    muteTitle: "音声のオン／オフ (M)",
    locationValue: (cityName, districtName) => cityName + " · " + districtName,
    warpNextDistrict: "地区ワープ",
    warpNextCity: "★ 都市ワープ",
    warpRemain: (m) => "あと" + m + "m",

    // Combo & Fever HUD
    comboCount: (combo, totalMult) =>
      combo + " コンボ" + (totalMult > 1 ? " ×" + totalMult : ""),
    feverTime: "フィーバータイム ×2",
    feverRemaining: (secStr) => "フィーバー ×2 · 残り" + secStr + "秒",

    // Banners & 3D Gates
    birdBanner: "🐦 鳥に衝突！コンボが途切れた！",
    warpDistrictMilestone: (m) => m + "m 突破！",
    warpDistrictTitle: (districtName) => districtName,
    warpDistrictSub: (cityName, districtSub) => cityName + " · " + districtSub,
    warpCityMilestone: (m) => "都市ワープ · " + m + "m 突破！",
    warpCityTitle: (cityName) => cityName,
    warpCitySub: (citySub, districtName) => citySub + " · " + districtName,
    gateCityWarp: (cityName) => "都市ワープ: " + cityName,
    gateDistrictWarp: (m, districtName) => m + "m · " + districtName,

    // 3D Floating Popups
    popupPerfect: "パーフェクト +30",
    popupPerfectFever: "パーフェクト +60",
    popupNearMiss: "ニアミス +25",
    popupNearMissFever: "ニアミス +50",
    popupFever: "フィーバー ×2！",
    popupBirdHit: "よろめき！",
    popupWallHit: "激突！",

    // Result Screen
    newBest: "★ ベスト更新！ ★",
    resultDist: (m) => m + "m 走破！",
    resultCoins: (n) => "コイン: " + n,
    resultScore: (scoreStr) => "スコア: " + scoreStr,
    resultBest: (bestStr) => "ベスト: " + bestStr,
    statCombo: "最大コンボ",
    statNear: "ニアミス",
    statPerfect: "パーフェクト",
    statCity: "到達都市",
    playAgain: "もう一度遊ぶ",
    backToTitle: "タイトルに戻る",
    shareOnX: "Xで共有",
    shareText: ({ distMeters, scoreStr, coins, cityName, url }) =>
      "『屋上ダッシュ』で" +
      distMeters +
      "m走破！\nスコア: " +
      scoreStr +
      " / コイン: " +
      coins +
      " / 到達都市: " +
      cityName +
      "\n" +
      url +
      "\n#屋上ダッシュ #ブラウザゲーム",

    // Districts (keyed by DISTRICTS[i].id)
    districts: {
      downtown: {
        name: "ダウンタウン",
        subtitle: "低い屋上と瓦屋根の街並み"
      },
      neon: {
        name: "ネオン街",
        subtitle: "にぎやかな夜景と光る看板"
      },
      harbor: {
        name: "港湾エリア",
        subtitle: "倉庫街とガントリークレーン"
      },
      highrise: {
        name: "高層ビル街",
        subtitle: "ガラス張りの摩天楼と狭い足場"
      }
    },

    // Cities (keyed by CITIES[i].id)
    cities: {
      tokyo: {
        name: "東京",
        subtitle: "ネオン看板と赤いタワー"
      },
      kyoto: {
        name: "京都",
        subtitle: "瓦屋根の町家と五重塔"
      },
      la: {
        name: "ロサンゼルス",
        subtitle: "ヤシ並木と夕焼けの大通り"
      },
      ny: {
        name: "ニューヨーク",
        subtitle: "摩天楼と屋上の給水塔"
      },
      paris: {
        name: "パリ",
        subtitle: "石造りの屋根とエッフェル塔"
      },
      future: {
        name: "未来都市",
        subtitle: "白いドームと光のライン"
      }
    }
  }
};

export function detectLanguage(rawLang) {
  const source =
    rawLang !== undefined
      ? rawLang
      : typeof navigator !== "undefined" && navigator.language
        ? navigator.language
        : "";
  return String(source || "").trim().toLowerCase().startsWith("ja") ? "ja" : "en";
}

export function detectTouchDevice() {
  if (typeof window === "undefined") return false;
  const hasCoarsePointer =
    typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  const hasFinePointer =
    typeof window.matchMedia === "function" && window.matchMedia("(any-pointer: fine)").matches;
  const hasTouchPoints =
    typeof navigator !== "undefined" && (navigator.maxTouchPoints || 0) > 0;
  const hasTouchEvent = "ontouchstart" in window;
  return hasCoarsePointer || ((hasTouchPoints || hasTouchEvent) && !hasFinePointer);
}

let currentLang = detectLanguage();
let currentTouchUI = detectTouchDevice();

export function getLang() {
  return currentLang;
}

export function setLang(rawLang) {
  currentLang = detectLanguage(rawLang);
  return currentLang;
}

export function isTouchUI() {
  return currentTouchUI;
}

export function setTouchUI(enabled) {
  currentTouchUI = Boolean(enabled);
  return currentTouchUI;
}

export function t(key, ...args) {
  const table = MESSAGES[currentLang] || MESSAGES.en;
  const entry = Object.prototype.hasOwnProperty.call(table, key) ? table[key] : MESSAGES.en[key];
  if (typeof entry === "function") {
    return entry(...args);
  }
  return entry !== undefined ? entry : key;
}

export function getCityText(cityId) {
  const table = MESSAGES[currentLang] || MESSAGES.en;
  return (table.cities && table.cities[cityId]) || (MESSAGES.en.cities && MESSAGES.en.cities[cityId]) || {
    name: cityId,
    subtitle: ""
  };
}

export function getDistrictText(districtId) {
  const table = MESSAGES[currentLang] || MESSAGES.en;
  return (
    (table.districts && table.districts[districtId]) ||
    (MESSAGES.en.districts && MESSAGES.en.districts[districtId]) || {
      name: districtId,
      subtitle: ""
    }
  );
}

export function applyStaticI18n(
  doc = typeof document !== "undefined" ? document : null,
  options = {}
) {
  if (!doc) return;
  const touchMode = options.touch !== undefined ? Boolean(options.touch) : currentTouchUI;
  if (doc.documentElement) {
    doc.documentElement.lang = currentLang;
  }
  doc.title = t("pageTitle");

  doc.querySelectorAll("[data-i18n]").forEach((el) => {
    const touchKey = touchMode ? el.getAttribute("data-i18n-touch") : null;
    const key = touchKey || el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
  doc.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const key = el.getAttribute("data-i18n-aria");
    if (key) el.setAttribute("aria-label", t(key));
  });
  doc.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    if (key) el.setAttribute("title", t(key));
  });
}

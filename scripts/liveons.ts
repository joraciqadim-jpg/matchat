
import { load } from "cheerio";

// ======================================================
// LOG SYSTEM
// ======================================================

const SCRIPT_START = Date.now();
let LAST_STAGE_TIME = SCRIPT_START;

function logStage(stage, details = "") {
  const now = Date.now();
  const total = ((now - SCRIPT_START) / 1000).toFixed(2);
  const elapsed = ((now - LAST_STAGE_TIME) / 1000).toFixed(2);

  console.log(
    `\n⏱️ [${new Date().toISOString()}] ${stage}` +
    ` | مدة المرحلة: ${elapsed}s` +
    ` | الوقت الإجمالي: ${total}s` +
    (details ? ` | ${details}` : "")
  );

  LAST_STAGE_TIME = now;
}

function logError(stage, error) {
  console.error(
    `\n❌ [${new Date().toISOString()}] ${stage}`,
    error?.stack || error?.message || error
  );
}

// ======================================================
// BASE64
// ======================================================

function bytesToBase64(bytes) {
  let bin = "";
  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }

  return btoa(bin);
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);

  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }

  return bytes;
}

function utf8ToBase64(str) {
  return bytesToBase64(new TextEncoder().encode(str));
}

function base64ToUtf8(b64) {
  return new TextDecoder().decode(base64ToBytes(b64));
}

// ======================================================
// TOURNAMENT HELPERS
// ======================================================

function getTournamentPriority(tournamentEn) {
  if (!tournamentEn) return 100;

  const nC = tournamentEn.toLowerCase().replace(/\s+\d{4}$/, "").trim();

  if (nC.includes("uefa super cup")) return 0;
  if (nC.includes("uefa nations league")) return 0;
  if (nC.includes("caf africa cup of nations")) return 1;
  if (nC.includes("champions league")) return 1;
  if (nC.includes("europa league")) return 2;
  if (nC.includes("conference league")) return 3;
  if (nC.includes("french super cup")) return 3;
  if (nC.includes("english fa community shield")) return 4;
  if (nC.includes("english premier league")) return 5;
  if (nC.includes("spanish la liga 1")) return 6;
  if (nC.includes("german bundesliga")) return 7;
  if (nC.includes("french ligue 1")) return 8;
  if (nC.includes("italian serie a")) return 9;
  if (nC.includes("portuguese liga 1")) return 10;
  if (nC.includes("dutch eredivisie")) return 11;
  if (nC.includes("saudi pro league")) return 12;
  if (nC.includes("friendly")) return 13;
  if (nC.includes("english championship")) return 14;
  if (nC.includes("brazilian série a")) return 15;
  if (nC.includes("argentinean primera división")) return 16;
  if (nC.includes("spanish la liga 2")) return 17;
  if (nC.includes("english league cup")) return 18;
  if (nC.includes("german cup") || nC.includes("dfb-pokal")) return 19;
  if (nC.includes("italian cup") || nC.includes("coppa italia")) return 20;
  if (nC.includes("french super cup") || nC.includes("trophée des champions")) return 21;
  if (nC.includes("english league one")) return 22;
  if (nC.includes("english")) return 23;
  if (nC.includes("spanish")) return 24;
  if (nC.includes("german")) return 25;
  if (nC.includes("french")) return 26;
  if (nC.includes("italian")) return 27;
  if (nC.includes("dutch")) return 28;
  if (nC.includes("portuguese")) return 29;

  return 100;
}

function getTournamentPrefix(inputName) {
  if (!inputName) return "🏁 ";

  const name = inputName.toLowerCase().trim();

  if (
    name.includes("world cup") ||
    name.includes("uefa nations league") ||
    name.includes("champions league") ||
    name.includes("uefa youth league") ||
    name.includes("europa league") ||
    name.includes("conference league") ||
    name.includes("euro ") ||
    name.includes("afcon") ||
    name.includes("copa america") ||
    name.includes("sudamericana") ||
    name.includes("libertadores") ||
    name.includes("caf") ||
    name.includes("afc")
  ) {
    return "🛡️ ";
  } else if (
    name.includes("cup") ||
    name.includes("pokal") ||
    name.includes("copa")
  ) {
    return "🏆 ";
  } else if (
    name.includes("friendly") ||
    name.includes("friendlies")
  ) {
    return "✨ ";
  }

  const flags = {
    "azerbaijan ": "🇦🇿 ",
    "cypriot ": "🇨🇾 ",
    "albanian ": "🇦🇱 ",
    "greek ": "🇬🇷 ",
    "english ": "🇬🇧 ",
    "malaysian ": "🇲🇾 ",
    "ukrainian ": "🇺🇦 ",
    "scottish ": "🏴󠁧󠁢󠁳󠁣󠁴󠁿 ",
    "spanish ": "🇪🇸 ",
    "italian ": "🇮🇹 ",
    "germany ": "🇩🇪 ",
    "german ": "🇩🇪 ",
    "france ": "🇫🇷 ",
    "french ": "🇫🇷 ",
    "morocco ": "🇲🇦 ",
    "moroccan ": "🇲🇦 ",
    "egypt ": "🇪🇬 ",
    "egyptian ": "🇪🇬 ",
    "saudi ": "🇸🇦 ",
    "qatar ": "🇶🇦 ",
    "uae ": "🇦🇪 ",
    "tunisia ": "🇹🇳 ",
    "algeria ": "🇩🇿 ",
    "belarus": "🇧🇾 ",
    "argentinean ": "🇦🇷 ",
    "argentine ": "🇦🇷 ",
    "brazilian ": "🇧🇷 ",
    "portuguese ": "🇵🇹 ",
    "dutch ": "🇳🇱 ",
    "belgium ": "🇧🇪 ",
    "slovak ": "🇸🇰 ",
    "nwsl ": "🇺🇸 ",
    "colombian ": "🇨🇴 ",
    "croatian ": "🇭🇷 ",
    "uruguay ": "🇺🇾 ",
    "major league soccer (mls)": "🇺🇸 ",
    "national women's soccer league": "🇺🇸 ",
    "mexico ": "🇲🇽 ",
    "japan ": "🇯🇵 ",
    "south korean ": "🇰🇷 ",
    "australian ": "🇦🇺 ",
    "turkish ": "🇹🇷 ",
    "russian ": "🇷🇺 ",
    "chinese ": "🇨🇳 ",
    "slovenian ": "🇸🇮 ",
    "indian ": "🇮🇳 ",
    "czech ": "🇨🇿 ",
    "bulgarian ": "🇧🇬 ",
    "romanian ": "🇷🇴 ",
    "swedish ": "🇸🇪 ",
    "irish ": "🇮🇪 ",
    "norwegian ": "🇳🇴 ",
    "serbian ": "🇷🇸 ",
    "lithuanian ": "🇱🇹 ",
    "kazakhstan ": "🇰🇿 ",
    "polish ": "🇵🇱 ",
    "north macedonian ": "🇲🇰 ",
    "danish ": "🇩🇰 ",
    "swiss ": "🇨🇭 ",
    "austrian ": "🇦🇹 ",
    "estonian ": "🇪🇪 ",
    "south african ": "🇿🇦 ",
    "montenegrin ": "🇲🇪 ",
    "türkiye ": "🇹🇷 ",
    "bosnia-herzegovina ": "🇧🇦 ",
  };

  for (const key in flags) {
    if (name.includes(key)) return flags[key];
  }

  return "🏁 ";
}

function isNationalTournament(tournamentEn) {
  const t = tournamentEn.toLowerCase();

  if (
    t.includes("champions league") ||
    t.includes("europa league") ||
    t.includes("conference league") ||
    t.includes("libertadores") ||
    t.includes("sudamericana") ||
    t.includes("afc")
  ) {
    return false;
  }

  const nationalKeywords = [
    "world cup",
    "euro ",
    "africa cup of nations",
    "nations league",
    "copa america",
    "gold cup",
    "asian cup",
    "international friendly",
    "qualifier",
    "qualification",
    "تصفيات",
  ];

  return nationalKeywords.some((k) => t.includes(k));
}

// ======================================================
// DICTIONARY HELPERS
// ======================================================

function removeAgeSuffix(teamName) {
  return teamName
    .replace(/[- ]\bu[- ]?[0-9]+\b/gi, "")
    .replace(/\bu[- ]?[0-9]+\b/gi, "")
    .replace(/\bunder[- ]?[0-9]+\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanKeyForDict(text) {
  return removeAgeSuffix(text)
    .toLowerCase()
    .replace(/'s\b/g, "")
    .replace(/\s*\(.*?\)\s*/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanArabicClubPrefixes(arText) {
  if (!arText) return "";

  let result = arText.trim();

  const patterns = [
    /^(إيه|ايه|إي|اي|أيه|أي)\s*(سي|سي\.)\s+/gi,
    /^(إف|اف|أف|ف)\s*(سي|سي\.)\s+/gi,
    /^(إس|اس|أس)\s*(سي|سي\.)\s+/gi,
    /^(آر|ار|إر|أر)\s*(سي|سي\.)\s+/gi,
    /^(بي)\s*(إس|اس|أس)\s*(في|في\.)\s+/gi,
    /^(أز|از|إز)\s+/gi,
    /^(سي)\s*(إف|اف|أف)\s+/gi,
    /^(نادي|فريق)\s+/gi,
  ];

  const endPatterns = [
    /\s+(إيه|ايه|إي|اي|أيه|أي)\s*(سي|سي\.)$/gi,
    /\s+(إف|اف|أف|ف)\s*(سي|سي\.)$/gi,
    /\s+(إس|اس|أس)\s*(سي|سي\.)$/gi,
    /\s+(آر|ار|إر|أر)\s*(سي|سي\.)$/gi,
    /\s+(بي)\s*(إس|اس|أس)\s*(في|في\.)$/gi,
    /\s+(أز|از|إز)$/gi,
    /\s+(سي)\s*(إف|اف|أف)$/gi,
  ];

  let previous = "";

  while (result !== previous) {
    previous = result;

    for (const pat of patterns) result = result.replace(pat, "");
    for (const endPat of endPatterns) result = result.replace(endPat, "");
  }

  return result.replace(/\s+/g, " ").trim();
}

function findInDict(rawName, dict, field = "ar") {
  if (!rawName) return null;

  const cleanKey = cleanKeyForDict(rawName);

  for (const key in dict) {
    if (cleanKeyForDict(key) === cleanKey) {
      const val = dict[key];

      if (typeof val === "object" && val?.[field]) return val[field];
      if (typeof val === "string" && field === "ar") return val;
    }
  }

  return null;
}

function processTournamentName(rawTournament) {
  const parts = rawTournament.split(/\s+-\s+/);

  if (parts.length > 2) return `${parts[0].trim()} - ${parts[1].trim()}`;
  if (parts.length === 2) return parts[0].trim();

  return rawTournament.trim();
}

function extractSatDegree(channelStr) {
  const match = channelStr.match(/(\d+(?:\.\d+)?)\s*([EW])/i);

  if (!match) return 999;

  const val = parseFloat(match[1]);

  return match[2].toUpperCase() === "W" ? -val : val;
}

// ======================================================
// ENCRYPTION
// ======================================================

async function encryptData(text, secretKeyStr) {
  const cleanKey = (secretKeyStr || "").trim();
  const encoder = new TextEncoder();

  const keyHash = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(cleanKey)
  );

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyHash,
    { name: "AES-GCM" },
    false,
    ["encrypt"]
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));

  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    cryptoKey,
    encoder.encode(text)
  );

  const combined = new Uint8Array(iv.length + encrypted.byteLength);

  combined.set(iv, 0);
  combined.set(new Uint8Array(encrypted), iv.length);

  return bytesToBase64(combined);
}

async function decryptData(encryptedB64, secretKeyStr) {
  const cleanKey = (secretKeyStr || "").trim();
  const cleanB64 = (encryptedB64 || "").replace(/\s+/g, "");

  const encoder = new TextEncoder();

  const keyHash = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(cleanKey)
  );

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyHash,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  const combined = base64ToBytes(cleanB64);
  const iv = combined.slice(0, 12);
  const encrypted = combined.slice(12);

  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    cryptoKey,
    encrypted
  );

  return new TextDecoder().decode(decrypted);
}

// ======================================================
// CLOUDFLARE COOLDOWN
// ======================================================

async function checkAndSetCooldown(cfConfig, secretKey, cooldownMinutes = 2) {
  if (!cfConfig.ACCOUNT_ID || !cfConfig.NAMESPACE_ID || !cfConfig.API_TOKEN) {
    logStage("🛡️ صمام الأمان", "إعدادات Cloudflare الأولى غير مكتملة؛ تم تجاوز الفحص");
    return true;
  }

  const cfUrl =
    `https://api.cloudflare.com/client/v4/accounts/${cfConfig.ACCOUNT_ID}` +
    `/storage/kv/namespaces/${cfConfig.NAMESPACE_ID}/values/last_run_timestamp`;

  try {
    const res = await fetch(cfUrl, {
      headers: {
        Authorization: `Bearer ${cfConfig.API_TOKEN}`,
      },
    });

    logStage("🛡️ قراءة صمام الأمان", `HTTP ${res.status}`);

    if (res.ok) {
      const wrapper = await res.json();

      if (wrapper?.data) {
        const lastRun = parseInt(
          await decryptData(wrapper.data, secretKey),
          10
        );

        const diffMinutes = (Date.now() - lastRun) / (1000 * 60);

        if (diffMinutes < cooldownMinutes) {
          console.log(
            `🛡️ تم التشغيل قبل ${diffMinutes.toFixed(1)} دقيقة.`
          );

          return false;
        }
      }
    }
  } catch (e) {
    console.warn("⚠️ تعذر القراءة من صمام الأمان:", e.message);
  }

  try {
    const payload = JSON.stringify({
      data: await encryptData(Date.now().toString(), secretKey),
    });

    const putRes = await fetch(cfUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${cfConfig.API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: payload,
    });

    logStage(
      "🛡️ تحديث صمام الأمان",
      `HTTP ${putRes.status}`
    );

    if (!putRes.ok) {
      console.error(
        "⚠️ فشل تحديث صمام الأمان:",
        (await putRes.text()).slice(0, 500)
      );
    }
  } catch (e) {
    console.error("⚠️ فشل تحديث وقت صمام الأمان:", e.message);
  }

  return true;
}

// ======================================================
// PURGE AND WARM WORKERS
// ======================================================

async function purgeAndWarmAllWorkers(workerUrls, purgeSecret) {
  const validUrls = workerUrls.filter((u) => u && u.trim());

  logStage(
    "🔥 تجهيز Workers",
    `عدد الروابط: ${validUrls.length}`
  );

  if (!purgeSecret || validUrls.length === 0) {
    console.warn("⚠️ تم تجاوز تسخين Workers: السر أو الروابط غير متوفرة.");
    return;
  }

  await Promise.all(
    validUrls.map(async (url, index) => {
      const baseUrl = url.replace(/\/+$/, "");

      try {
        const res = await fetch(`${baseUrl}/purge`, {
          method: "POST",
          headers: {
            "X-Purge-Secret": purgeSecret,
          },
        });

        if (res.ok) {
          console.log(`🔥 [Worker #${index + 1}] تم التسخين: ${baseUrl}`);
        } else {
          console.error(
            `⚠️ [Worker #${index + 1}] فشل التسخين HTTP ${res.status}: ${baseUrl}`,
            (await res.text()).slice(0, 300)
          );
        }
      } catch (err) {
        console.error(
          `❌ [Worker #${index + 1}] خطأ اتصال مع ${baseUrl}:`,
          err.message
        );
      }
    })
  );

  logStage("🔥 انتهاء تسخين Workers");
}

// ======================================================
// GET DICTIONARIES
// ======================================================

async function getTeamsDict(owner, repo, secretKey) {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${owner}/${repo}/main/teams_dict.json`
    );

    if (res.ok) {
      const wrapper = await res.json();

      if (!wrapper?.data) return wrapper;

      return JSON.parse(await decryptData(wrapper.data, secretKey));
    }

    console.warn(`⚠️ teams_dict.json: HTTP ${res.status}`);
  } catch (e) {
    console.error("⚠️ فشل teams_dict.json:", e.message);
  }

  return {};
}

async function getChannelsSatellitesDict(owner, repo) {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${owner}/${repo}/main/channels_satellites.json`
    );

    if (res.ok) return (await res.json()) || {};

    console.warn(`⚠️ channels_satellites.json: HTTP ${res.status}`);
  } catch (e) {
    console.warn("⚠️ فشل جلب قنوات الأقمار:", e.message);
  }

  return {};
}

async function getMissingDict(owner, repo) {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${owner}/${repo}/main/missing_translations.json`
    );

    if (res.ok) return (await res.json()) || {};

    console.warn(`⚠️ missing_translations.json: HTTP ${res.status}`);
  } catch (e) {
    console.warn("⚠️ فشل جلب الترجمات المفقودة:", e.message);
  }

  return {};
}

// ======================================================
// GITHUB UPLOADS
// ======================================================

async function uploadMissingChannelsToGitHubTxt(
  filePath,
  newChannels,
  token,
  repo
) {
  logStage(
    "📋 GitHub: تجهيز القنوات المفقودة",
    `قنوات جديدة: ${newChannels.length}`
  );

  const url =
    `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;

  let sha = "";
  let existing = [];

  try {
    const getRes = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "Mozilla/5.0",
      },
    });

    if (getRes.ok) {
      const oldData = await getRes.json();

      sha = oldData.sha || "";

      existing = base64ToUtf8(
        oldData.content.replace(/\n/g, "")
      )
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  } catch (e) {
    console.warn("⚠️ تعذر قراءة ملف القنوات القديم:", e.message);
  }

  const combined = Array.from(
    new Set([...newChannels, ...existing])
  );

  const putRes = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: "📺 تحديث القنوات المفقودة",
      content: utf8ToBase64(combined.join("\n")),
      sha: sha || undefined,
    }),
  });

  if (putRes.ok) {
    console.log(
      `📋 [GitHub] تم تحديث ${filePath} بـ ${combined.length} قناة.`
    );
  } else {
    console.error(
      `❌ [GitHub] فشل تحديث ${filePath}: HTTP ${putRes.status}`,
      (await putRes.text()).slice(0, 500)
    );
  }
}

async function uploadToGitHub(
  filePath,
  data,
  token,
  secretKey,
  repo
) {
  logStage(`📤 GitHub: رفع ${filePath}`);

  const payload = JSON.stringify({
    data: await encryptData(JSON.stringify(data), secretKey),
  });

  const url =
    `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;

  let sha = "";

  try {
    const getRes = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "Mozilla/5.0",
      },
    });

    if (getRes.ok) {
      sha = (await getRes.json()).sha || "";
    }
  } catch (e) {
    console.warn(`⚠️ تعذر قراءة ${filePath} قبل الرفع:`, e.message);
  }

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: "🤖 تحديث تلقائي للماتشات",
      content: utf8ToBase64(payload),
      sha: sha || undefined,
    }),
  });

  if (res.ok) {
    console.log(`🚀 [GitHub] تم تحديث ${filePath}`);
  } else {
    console.error(
      `❌ [GitHub] فشل تحديث ${filePath}: HTTP ${res.status}`,
      (await res.text()).slice(0, 500)
    );
  }
}

async function uploadMissingToGitHub(
  filePath,
  newMissingDict,
  token,
  repo
) {
  logStage(
    "📝 GitHub: رفع الترجمات المفقودة",
    `عدد الترجمات الجديدة: ${Object.keys(newMissingDict).length}`
  );

  const url =
    `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;

  let sha = "";
  let existing = {};

  try {
    const getRes = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": "Mozilla/5.0",
      },
    });

    if (getRes.ok) {
      const oldData = await getRes.json();

      sha = oldData.sha || "";

      existing = JSON.parse(
        base64ToUtf8(oldData.content.replace(/\n/g, ""))
      );
    }
  } catch (e) {
    console.warn("⚠️ تعذر قراءة الترجمات القديمة:", e.message);
  }

  const updated = {
    ...newMissingDict,
    ...existing,
  };

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: "📝 تحديث الكلمات المفقودة",
      content: utf8ToBase64(
        JSON.stringify(updated, null, 2)
      ),
      sha: sha || undefined,
    }),
  });

  if (res.ok) {
    console.log(
      `📝 [GitHub] تم تحديث ${filePath}: ${Object.keys(updated).length} كلمة.`
    );
  } else {
    console.error(
      `❌ [GitHub] فشل تحديث ${filePath}: HTTP ${res.status}`,
      (await res.text()).slice(0, 500)
    );
  }
}

// ======================================================
// GEMINI TRANSLATION
// ======================================================

async function translateBatchWithAI(texts) {
  if (!texts.length) {
    logStage("🤖 الترجمة", "لا توجد كلمات تحتاج إلى ترجمة");
    return {};
  }

  logStage(
    "🤖 بدء الترجمة عبر Gemini",
    `عدد الكلمات: ${texts.length}`
  );

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.error("❌ مفتاح GEMINI_API_KEY غير موجود.");
    return {};
  }

  const emptyStructure = {};

  texts.forEach((t) => {
    emptyStructure[t] = {
      en: "",
      ar: "",
    };
  });

  const systemPrompt = `You are an expert Arabic sports translator specializing in football.

Translate every tournament and football club name.

Return ONLY a valid JSON object.
Preserve every original key exactly as provided.
Each key must contain:
- "en": official English name.
- "ar": accurate Arabic name.

Rules:
- Use standard Arabic.
- Do not add club prefixes such as FC, SC or نادي.
- CSKA must be translated as سيسكا.
- FCSB must be translated as ستيوا بوخاريست.
- Translate Serie A as الممتاز.
- Convert Roman numerals into numbers.
- Do not omit any input key.
- Do not add explanations or Markdown.
- Never return empty translations.`;

  const modelsToTry = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.6-flash",
  ];

  for (const model of modelsToTry) {
    const modelStart = Date.now();

    try {
      console.log(
        `🤖 جاري الترجمة عبر Gemini [${model}]...`
      );

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text: systemPrompt,
                },
              ],
            },
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: JSON.stringify(emptyStructure),
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      if (!res.ok) {
        const errorText = await res.text();

        console.warn(
          `⚠️ Gemini [${model}] فشل (${res.status}) بعد ${((Date.now() - modelStart) / 1000).toFixed(2)}s:`,
          errorText.slice(0, 500)
        );

        continue;
      }

      const data = await res.json();

      const responseText =
        data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!responseText) {
        console.warn(
          `⚠️ Gemini [${model}] أعاد استجابة فارغة.`
        );

        continue;
      }

      let parsed;

      try {
        parsed = JSON.parse(responseText);
      } catch {
        console.warn(
          `⚠️ استجابة JSON غير صالحة من ${model}.`
        );

        continue;
      }

      if (
        !parsed ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        console.warn(
          `⚠️ تنسيق غير صالح من ${model}.`
        );

        continue;
      }

      let validCount = 0;

      for (const key of texts) {
        const item = parsed[key];

        if (
          item &&
          typeof item.en === "string" &&
          item.en.trim() &&
          typeof item.ar === "string" &&
          item.ar.trim()
        ) {
          const arClean = item.ar
            .replace(/پ/g, "ب")
            .replace(/ڤ/g, "ف")
            .replace(/[^\u0600-\u06FF\s0-9\/\-]/g, "")
            .replace(/\s+/g, " ")
            .trim();

          if (arClean) {
            parsed[key] = {
              en: item.en.trim(),
              ar: cleanArabicClubPrefixes(arClean),
            };

            validCount++;
          }
        }
      }

      if (validCount === texts.length) {
        logStage(
          `✅ نجاح Gemini [${model}]`,
          `ترجمة ${validCount}/${texts.length} | مدة النموذج: ${((Date.now() - modelStart) / 1000).toFixed(2)}s`
        );

        return parsed;
      }

      console.warn(
        `⚠️ ${model}: تمت ترجمة ${validCount} من أصل ${texts.length}.`
      );

      // لا نعتمد نتيجة ناقصة؛ نجرب النموذج التالي.
    } catch (e) {
      console.warn(
        `⚠️ خطأ Gemini [${model}] بعد ${((Date.now() - modelStart) / 1000).toFixed(2)}s:`,
        e.message
      );
    }
  }

  logStage(
    "❌ فشل الترجمة",
    `فشلت جميع نماذج Gemini في ترجمة ${texts.length} كلمة`
  );

  return {};
}

// ======================================================
// CLOUDFLARE UPLOAD
// ======================================================

async function uploadToMultipleCloudflare(
  keyName,
  data,
  secretKey,
  cfConfigs
) {
  logStage(
    "☁️ تجهيز Cloudflare",
    `عدد الحسابات: ${cfConfigs.length}`
  );

  const payload = JSON.stringify({
    data: await encryptData(
      JSON.stringify(data),
      secretKey
    ),
  });

  await Promise.all(
    cfConfigs.map(async (cf, i) => {
      if (
        !cf.ACCOUNT_ID ||
        !cf.NAMESPACE_ID ||
        !cf.API_TOKEN
      ) {
        console.warn(
          `⚠️ [Cloudflare #${i + 1}] إعدادات غير مكتملة؛ تم التجاوز.`
        );

        return;
      }

      const cfUrl =
        `https://api.cloudflare.com/client/v4/accounts/${cf.ACCOUNT_ID}` +
        `/storage/kv/namespaces/${cf.NAMESPACE_ID}/values/${keyName}`;

      try {
        const res = await fetch(cfUrl, {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${cf.API_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: payload,
        });

        if (res.ok) {
          console.log(
            `🚀 [Cloudflare #${i + 1}] تم التحديث`
          );
        } else {
          console.error(
            `❌ [Cloudflare #${i + 1}] فشل الرفع: HTTP ${res.status}`,
            (await res.text()).slice(0, 500)
          );
        }
      } catch (e) {
        console.error(
          `💥 [Cloudflare #${i + 1}] خطأ:`,
          e.message
        );
      }
    })
  );

  logStage("☁️ انتهاء الرفع إلى Cloudflare");
}

// ======================================================
// CHANNEL HELPERS
// ======================================================

function extractCountryFromImg(imgSrc) {
  if (!imgSrc || !/\.(gif|png)$/i.test(imgSrc)) {
    return "";
  }

  const fileName = imgSrc.split("/").pop() || "";

  const countryName = fileName
    .replace(/\.(gif|png|jpg|jpeg|webp)$/i, "")
    .replace(/[0-9-_]+$/g, "")
    .trim();

  const invalid = [
    "flag",
    "no_flag",
    "default",
    "blank",
    "ball",
    "icon",
    "logo",
    "spacer",
    "pixel",
    "transparent",
    "bullet",
  ];

  if (
    !countryName ||
    invalid.includes(countryName.toLowerCase())
  ) {
    return "";
  }

  return (
    countryName.charAt(0).toUpperCase() +
    countryName.slice(1)
  );
}

function parsePCBoxOverlibFast(overlibAttr) {
  const results = [];

  const firstQuote = overlibAttr.indexOf("'");
  const secondQuote = overlibAttr.indexOf("'", firstQuote + 1);

  if (firstQuote === -1 || secondQuote === -1) {
    return results;
  }

  const innerHtmlTable = overlibAttr
    .substring(firstQuote + 1, secondQuote)
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"');

  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;

  let rowMatch;

  while ((rowMatch = rowRegex.exec(innerHtmlTable)) !== null) {
    const rowContent = rowMatch[1];

    if (
      rowContent.includes('class="fieldRow"') ||
      rowContent.includes("Satellite") ||
      /dtt|terrestrial/i.test(rowContent)
    ) {
      continue;
    }

    const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    const cols = [];

    let tdMatch;

    while ((tdMatch = tdRegex.exec(rowContent)) !== null) {
      cols.push(
        tdMatch[1].replace(/<[^>]*>/g, "").trim()
      );
    }

    if (cols.length >= 4) {
      let cleanDegree = cols[0]
        .replace(/°/g, "")
        .trim();

      if (cleanDegree.endsWith(".0")) {
        cleanDegree = cleanDegree.slice(0, -2);
      }

      cleanDegree = cleanDegree.toUpperCase();

      let finalSatName = cols[1]
        .split(" ")[0]
        .trim()
        .replace(/^\*+/, "");

      if (
        !finalSatName ||
        /dtt/i.test(finalSatName) ||
        finalSatName === "*"
      ) {
        continue;
      }

      if (
        cleanDegree &&
        !finalSatName.toUpperCase().includes(cleanDegree)
      ) {
        finalSatName = `${finalSatName} ${cleanDegree}`;
      }

      const freqParts = cols[2].split(/\s+/);

      const currentFreq = freqParts[0].replace(/[^0-9]/g, "");

      const currentPol = freqParts[1]
        ? freqParts[1].toUpperCase().trim()
        : "H";

      const currentSR =
        (cols[3] || "27500")
          .split("-")[0]
          .replace(/[^0-9]/g, "") || "27500";

      if (
        !parseInt(currentFreq, 10) ||
        /iptv|dtt/i.test(cols[1])
      ) {
        continue;
      }

      results.push(
        `${finalSatName} ${currentFreq} ${currentPol} ${currentSR}`
      );
    }
  }

  return results;
}

// ======================================================
// MAIN
// ======================================================

async function main() {
  logStage("🚀 بداية تشغيل السكريبت");

  const REPO_OWNER = "joraciqadim-jpg";
  const REPO_NAME = "matchat";

  const SECRET_KEY = process.env.SECRET_KEY;
  const GITHUB_TOKEN = process.env.GITHUB_TOKEN;
  const ZURL = process.env.ZURL;
  const scraperant1 = process.env.scraperant1;

  logStage("🔐 فحص متغيرات البيئة");

  if (!SECRET_KEY || !ZURL || !scraperant1) {
    console.error(
      "❌ مفاتيح ناقصة: SECRET_KEY / ZURL / scraperant1"
    );

    process.exit(1);
  }

  console.log("✅ متغيرات البيئة الأساسية متوفرة.");

  const cfConfigs = [
    {
      ACCOUNT_ID: process.env.CF_ACCOUNT_ID,
      NAMESPACE_ID: process.env.CF_NAMESPACE_ID,
      API_TOKEN: process.env.CF_API_TOKEN,
    },
    {
      ACCOUNT_ID: process.env.CF_ACCOUNT_ID2,
      NAMESPACE_ID: process.env.CF_NAMESPACE_ID2,
      API_TOKEN: process.env.CF_API_TOKEN2,
    },
    {
      ACCOUNT_ID: process.env.CF_ACCOUNT_ID2f,
      NAMESPACE_ID: process.env.CF_NAMESPACE_ID2f,
      API_TOKEN: process.env.CF_API_TOKEN2f,
    },
    {
      ACCOUNT_ID: process.env.CF_ACCOUNT_ID3,
      NAMESPACE_ID: process.env.CF_NAMESPACE_ID3,
      API_TOKEN: process.env.CF_API_TOKEN3,
    },
    {
      ACCOUNT_ID: process.env.CF_ACCOUNT_ID3r,
      NAMESPACE_ID: process.env.CF_NAMESPACE_ID3r,
      API_TOKEN: process.env.CF_API_TOKEN3r,
    },
    {
      ACCOUNT_ID: process.env.CF_ACCOUNT_ID1d,
      NAMESPACE_ID: process.env.CF_NAMESPACE_ID1d,
      API_TOKEN: process.env.CF_API_TOKEN1d,
    },
  ];

  logStage(
    "☁️ إعداد حسابات Cloudflare",
    `عدد الحسابات المعرفة: ${cfConfigs.filter((cf) => cf.ACCOUNT_ID && cf.NAMESPACE_ID && cf.API_TOKEN).length}/${cfConfigs.length}`
  );

  // --------------------------------------------------
  // COOLDOWN
  // --------------------------------------------------

  const canRun = await checkAndSetCooldown(
    cfConfigs[0],
    SECRET_KEY,
    2
  );

  if (!canRun) {
    logStage(
      "🛑 إيقاف التشغيل",
      "صمام الأمان يمنع التشغيل بسبب فترة الانتظار"
    );

    return;
  }

  logStage("✅ اجتياز صمام الأمان");

  // --------------------------------------------------
  // SCRAPINGANT
  // --------------------------------------------------

  logStage("🌐 بدء جلب صفحة المباريات عبر ScrapingAnt");

  const res = await fetch(
    `https://api.scrapingant.com/v2/general?x-api-key=${scraperant1}&url=${encodeURIComponent(ZURL)}&browser=false`
  );

  if (!res.ok) {
    console.warn(
      `⚠️ فشل ScrapingAnt: HTTP ${res.status}`
    );

    console.warn(
      (await res.text()).slice(0, 500)
    );

    return;
  }

  const html = await res.text();

  logStage(
    "📥 استلام HTML",
    `HTTP ${res.status} | حجم الصفحة: ${html.length} حرف`
  );

  if (
    html.includes("Zero balance") ||
    html.includes("Unauthorized") ||
    html.length < 500
  ) {
    console.warn(
      "⚠️ استجابة غير صالحة من ScrapingAnt"
    );

    console.warn(
      `حجم الاستجابة: ${html.length} حرف`
    );

    return;
  }

  // --------------------------------------------------
  // CHANNELS DICTIONARY
  // --------------------------------------------------

  logStage("📡 جلب قاموس القنوات والأقمار");

  const channelsSatDict =
    await getChannelsSatellitesDict(
      REPO_OWNER,
      REPO_NAME
    );

  logStage(
    "📡 انتهاء جلب قاموس القنوات",
    `عدد القنوات في القاموس: ${Object.keys(channelsSatDict).length}`
  );

  const missingChannelsSet = new Set();

  const $ = load(html);
  const matchesData = [];

  const blacklist = [
    "online",
    "play",
    "iplayer",
    "website",
    "player",
    "connect",
    "stream",
    "magenta",
    "itvx",
    "rte player",
    "app",
    "peacock",
    "viaplay",
    "paramount+",
    "discovery+",
    "dazn",
    "megogo",
    "fox tv usa",
    "amazon prime",
    "disney+",
    "espn+",
    "ppv",
    "in flight",
    "geo/r",
    "web",
  ];

  // --------------------------------------------------
  // TIMEZONE
  // --------------------------------------------------

  let detectedOffset = 0;

  const tzMatch = $("body")
    .text()
    .replace(/\s+/g, " ")
    .match(/GMT\s*([+-])\s*([0-9]{2})[:.][0-9]{2}/i);

  if (tzMatch) {
    detectedOffset =
      tzMatch[1] === "+"
        ? parseInt(tzMatch[2], 10)
        : -parseInt(tzMatch[2], 10);
  }

  logStage(
    "🕒 تحديد المنطقة الزمنية",
    `فرق التوقيت: ${detectedOffset} ساعة`
  );

  // --------------------------------------------------
  // MATCH EXTRACTION
  // --------------------------------------------------

  logStage("⚽ بدء استخراج المباريات والقنوات");

  let currentTournament = "Unknown Tournament";

  let totalBlocks = 0;
  let skippedBlocks = 0;
  let matchesWithoutChannels = 0;

  $("span.comp_head, div.blockfix").each((_, el) => {
    const $el = $(el);

    if ($el.is("span.comp_head")) {
      currentTournament = $el.text().trim();
      return;
    }

    totalBlocks++;

    const matchNode = $el.find(
      "div.fLeft[style*='background-color']"
    );

    const timeNode = $el.find("div.fLeft_time_live");

    if (!matchNode.length || !timeNode.length) {
      skippedBlocks++;
      return;
    }

    const timeMatch = timeNode
      .text()
      .trim()
      .match(/([0-9]{2}:[0-9]{2})/);

    if (!timeMatch) {
      skippedBlocks++;
      return;
    }

    const [hStr, mStr] = timeMatch[1].split(":");

    let hour =
      parseInt(hStr, 10) - detectedOffset;

    if (hour < 0) hour += 24;
    if (hour >= 24) hour -= 24;

    const cleanTime =
      `${String(hour).padStart(2, "0")}:${mStr}`;

    const channelsList = [];

    $el.find("a[onmouseover*='overlib']").each((__, link) => {
      const channelName = $(link).text().trim();

      if (
        !channelName ||
        channelName.length < 3 ||
        channelName.includes("📺") ||
        channelName.includes("Live ($/geo/R)") ||
        blacklist.some((b) =>
          channelName.toLowerCase().includes(b)
        )
      ) {
        return;
      }

      const statusTag =
        $(link).attr("class")?.includes("chan_live_free")
          ? "_مفتوحة"
          : "_مشفرة";

      let matched = null;

      for (const k in channelsSatDict) {
        if (
          k.toLowerCase() === channelName.toLowerCase()
        ) {
          matched = channelsSatDict[k];
          break;
        }
      }

      if (!matched) {
        missingChannelsSet.add(channelName);
      }

      let satList = [];

      if (Array.isArray(matched?.satellites)) {
        matched.satellites.forEach((s) => {
          if (s.satellite && s.frequency) {
            satList.push(
              `${s.satellite} ${s.frequency}`
            );
          }
        });
      }

      if (!satList.length) {
        satList = parsePCBoxOverlibFast(
          $(link).attr("onmouseover") || ""
        );
      }

      satList.forEach((sat) => {
        let finalSat = sat;

        if (
          /Sport\s*TV/i.test(channelName) &&
          (
            finalSat.includes("30W") ||
            /Hispasat/i.test(finalSat)
          )
        ) {
          finalSat = finalSat.replace(
            /\b12246\b/g,
            "12360"
          );
        }

        if (
          /Eleven\s*Sports\s*[1-4]\s*Polska/i.test(channelName) &&
          (
            finalSat.includes("13E") ||
            /Hotbird/i.test(finalSat)
          )
        ) {
          finalSat = finalSat
            .replace(/\b11488\b/g, "10796")
            .replace(/\bH\b/gi, "V");
        }

        const entry =
          `📺 ${channelName}${statusTag} [${finalSat}]`;

        if (!channelsList.includes(entry)) {
          channelsList.push(entry);
        }
      });
    });

    const imgs = $el
      .find("div.fix_text")
      .find("img[src*='.gif']");

    const c1 =
      imgs.length >= 1
        ? extractCountryFromImg($(imgs[0]).attr("src"))
        : "";

    const c2 =
      imgs.length >= 2
        ? extractCountryFromImg($(imgs[1]).attr("src"))
        : "";

    if (
      c1.toLowerCase().includes("israel") ||
      c2.toLowerCase().includes("israel")
    ) {
      skippedBlocks++;
      return;
    }

    if (channelsList.length) {
      channelsList.sort(
        (a, b) =>
          extractSatDegree(a) - extractSatDegree(b)
      );

      matchesData.push({
        tournament: currentTournament,
        match: matchNode.text().trim(),
        time: cleanTime,
        channels: channelsList,
        country1En: c1,
        country2En: c2,
      });
    } else {
      matchesWithoutChannels++;
    }
  });

  logStage(
    "⚽ انتهاء استخراج المباريات",
    `المباريات: ${matchesData.length} | القنوات المفقودة: ${missingChannelsSet.size} | الكتل المفحوصة: ${totalBlocks} | المتجاوزة: ${skippedBlocks} | دون قنوات: ${matchesWithoutChannels}`
  );

  // --------------------------------------------------
  // TEAMS DICTIONARY
  // --------------------------------------------------

  logStage("📚 جلب قاموس الفرق");

  const teamsDict = await getTeamsDict(
    REPO_OWNER,
    REPO_NAME,
    SECRET_KEY
  );

  const cleanDict = {};

  for (const k in teamsDict) {
    cleanDict[cleanKeyForDict(k)] = teamsDict[k];
  }

  logStage(
    "📚 تجهيز قاموس الفرق",
    `عدد المفاتيح: ${Object.keys(cleanDict).length}`
  );

  // --------------------------------------------------
  // OLD MISSING DICTIONARY
  // --------------------------------------------------

  logStage("📖 جلب قاموس الترجمات المفقودة");

  const oldMissing = await getMissingDict(
    REPO_OWNER,
    REPO_NAME
  );

  const cleanMissing = {};

  for (const k in oldMissing) {
    cleanMissing[cleanKeyForDict(k)] = oldMissing[k];
  }

  logStage(
    "📖 تجهيز الترجمات السابقة",
    `عدد الترجمات: ${Object.keys(cleanMissing).length}`
  );

  // --------------------------------------------------
  // FIND MISSING TRANSLATIONS
  // --------------------------------------------------

  logStage("🔎 فحص أسماء البطولات والفرق المفقودة");

  const missingKeysSet = new Set();

  for (const m of matchesData) {
    const tName = processTournamentName(m.tournament);

    if (
      !findInDict(tName, cleanDict, "ar") &&
      !findInDict(tName, cleanMissing, "ar")
    ) {
      missingKeysSet.add(tName);
    }

    const std = m.match.replace(/\s+vs\s+/gi, " v ");

    for (
      const part of std.includes(" v ")
        ? std.split(" v ")
        : [std]
    ) {
      if (
        !findInDict(part, cleanDict, "ar") &&
        !findInDict(part, cleanMissing, "ar")
      ) {
        missingKeysSet.add(
          removeAgeSuffix(part.trim())
        );
      }
    }
  }

  logStage(
    "🔎 انتهاء فحص الأسماء",
    `الأسماء الجديدة المطلوب ترجمتها: ${missingKeysSet.size}`
  );

  // --------------------------------------------------
  // TRANSLATION
  // --------------------------------------------------

  const missingSave = {};

  if (missingKeysSet.size) {
    const ai = await translateBatchWithAI(
      Array.from(missingKeysSet)
    );

    let savedCount = 0;

    for (const k in ai) {
      if (ai[k]?.ar && ai[k]?.en) {
        cleanMissing[cleanKeyForDict(k)] = ai[k];
        missingSave[k] = ai[k];
        savedCount++;
      }
    }

    logStage(
      "🌍 حفظ نتائج الترجمة في الذاكرة",
      `تمت إضافة: ${savedCount} من ${missingKeysSet.size}`
    );
  } else {
    logStage(
      "🌍 الترجمة",
      "لا توجد أسماء جديدة"
    );
  }

  // --------------------------------------------------
  // OPTIMIZE MATCHES
  // --------------------------------------------------

  logStage("⚙️ بدء تجهيز قائمة المباريات النهائية");

  const optimized = matchesData.map((m) => {
    const tEn = processTournamentName(m.tournament);

    const std = m.match.replace(/\s+vs\s+/gi, " v ");

    let matchEn = std;
    let matchAr = std;

    if (/\bdraw\b/i.test(m.match)) {
      matchEn = "draw v draw";
      matchAr = "قرعة × قرعة";
    } else if (std.includes(" v ")) {
      const [t1r, t2r] = std
        .split(" v ")
        .map((x) => removeAgeSuffix(x.trim()));

      const t1e =
        findInDict(t1r, cleanDict, "en") ||
        findInDict(t1r, cleanMissing, "en") ||
        t1r;

      const t2e =
        findInDict(t2r, cleanDict, "en") ||
        findInDict(t2r, cleanMissing, "en") ||
        t2r;

      const t1a =
        findInDict(t1r, cleanDict, "ar") ||
        findInDict(t1r, cleanMissing, "ar") ||
        t1e;

      const t2a =
        findInDict(t2r, cleanDict, "ar") ||
        findInDict(t2r, cleanMissing, "ar") ||
        t2e;

      const isNat = isNationalTournament(tEn);

      const isCont =
        /champions league|europa|conference|afc|club world cup|libertadores|sudamericana/i.test(tEn);

      if (!isNat && isCont) {
        const c1e =
          findInDict(m.country1En, cleanDict, "en") ||
          removeAgeSuffix(m.country1En || "");

        const c2e =
          findInDict(m.country2En, cleanDict, "en") ||
          removeAgeSuffix(m.country2En || "");

        const c1a =
          findInDict(m.country1En, cleanDict, "ar") ||
          c1e;

        const c2a =
          findInDict(m.country2En, cleanDict, "ar") ||
          c2e;

        matchEn =
          `${c1e && c1e.toLowerCase() !== t1e.toLowerCase()
            ? `${t1e} (${c1e})`
            : t1e} v ${c2e && c2e.toLowerCase() !== t2e.toLowerCase()
            ? `${t2e} (${c2e})`
            : t2e}`;

        matchAr =
          `${c1a && c1a !== t1a
            ? `${t1a} (${c1a})`
            : t1a} × ${c2a && c2a !== t2a
            ? `${t2a} (${c2a})`
            : t2a}`;
      } else {
        matchEn = `${t1e} v ${t2e}`;
        matchAr = `${t1a} × ${t2a}`;
      }
    }

    const tFixedEn =
      findInDict(tEn, cleanDict, "en") ||
      findInDict(tEn, cleanMissing, "en") ||
      tEn;

    const tFixedAr =
      findInDict(tEn, cleanDict, "ar") ||
      findInDict(tEn, cleanMissing, "ar") ||
      tFixedEn;

    const cEn = tFixedEn
      .trim()
      .replace(/^[🏆🧭🌐🏅🏁⚽✨🏟️🛡️🤝🔥🌍🗺️🎟️📢🌕🥇]\s*/, "");

    const cAr = tFixedAr
      .trim()
      .replace(/^[🏆🧭🌐🏅🏁⚽✨🏟️🛡️🤝🔥🌍🗺️🎟️📢🌕🥇]\s*/, "");

    const prefix = getTournamentPrefix(cEn);

    return {
      tournamentEn: prefix + cEn,
      tournamentAr: prefix + cAr,
      matchEn: removeAgeSuffix(matchEn.trim()),
      matchAr: removeAgeSuffix(matchAr.trim()),
      time: m.time,
      channels: m.channels,
    };
  });

  logStage(
    "⚙️ انتهاء تجهيز المباريات",
    `عدد المباريات الجاهزة: ${optimized.length}`
  );

  // --------------------------------------------------
  // EMPTY CHECK
  // --------------------------------------------------

  if (!optimized.length) {
    logStage(
      "⚠️ إلغاء العملية",
      "قائمة المباريات فارغة؛ لن يتم الرفع"
    );

    return;
  }

  // --------------------------------------------------
  // SORT AND PREPARE
  // --------------------------------------------------

  optimized.sort(
    (a, b) =>
      getTournamentPriority(a.tournamentEn) -
      getTournamentPriority(b.tournamentEn)
  );

  const data = {
    matches: optimized,
  };

  const repo = {
    OWNER: REPO_OWNER,
    NAME: REPO_NAME,
  };

  logStage(
    "📦 تجهيز بيانات الرفع",
    `المباريات: ${optimized.length} | الترجمات الجديدة: ${Object.keys(missingSave).length} | القنوات المفقودة: ${missingChannelsSet.size}`
  );

  // --------------------------------------------------
  // CLOUDFLARE
  // --------------------------------------------------

  await uploadToMultipleCloudflare(
    "matches",
    data,
    SECRET_KEY,
    cfConfigs
  );

  // --------------------------------------------------
  // GITHUB
  // --------------------------------------------------

  if (GITHUB_TOKEN) {
    logStage("🐙 بدء تحديث ملفات GitHub");

    await uploadToGitHub(
      "matches.json",
      data,
      GITHUB_TOKEN,
      SECRET_KEY,
      repo
    );

    if (Object.keys(missingSave).length) {
      await uploadMissingToGitHub(
        "missing_translations.json",
        missingSave,
        GITHUB_TOKEN,
        repo
      );
    } else {
      console.log(
        "📖 لا توجد ترجمات جديدة لحفظها في GitHub."
      );
    }

    if (missingChannelsSet.size) {
      await uploadMissingChannelsToGitHubTxt(
        "miss_channels.txt",
        Array.from(missingChannelsSet),
        GITHUB_TOKEN,
        repo
      );
    } else {
      console.log(
        "📺 لا توجد قنوات جديدة لإضافتها."
      );
    }

    logStage("🐙 انتهاء تحديث ملفات GitHub");
  } else {
    logStage(
      "🐙 تخطي GitHub",
      "GITHUB_TOKEN غير موجود"
    );
  }

  // --------------------------------------------------
  // PURGE AND WARM
  // --------------------------------------------------

  await purgeAndWarmAllWorkers(
    [
      process.env.MATCHAT1,
      process.env.MATCHAT2,
      process.env.MATCHAT2f,
      process.env.MATCHAT3,
      process.env.MATCHAT3r,
      process.env.MATCHAT1d,
    ],
    process.env.PURGE_SECRET
  );

  // --------------------------------------------------
  // COMPLETE
  // --------------------------------------------------

  logStage(
    "🏆 اكتملت العملية",
    `المباريات: ${optimized.length} | القنوات المفقودة: ${missingChannelsSet.size} | الترجمات الجديدة: ${Object.keys(missingSave).length}`
  );

  console.log(
    `\n⏱️ الوقت الإجمالي للتنفيذ: ${((Date.now() - SCRIPT_START) / 1000).toFixed(2)} ثانية`
  );

  console.log("🏆 تمت العملية بنجاح!");
}

// ======================================================
// GLOBAL ERROR HANDLER
// ======================================================

main().catch((e) => {
  logError("خطأ عام في السكريبت", e);
  process.exit(1);
});

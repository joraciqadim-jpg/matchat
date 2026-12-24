// قائمة الكلمات المحظورة للقنوات
const blacklist = [
  "iptv",
  "web",
  "player",
  "app",
  "stream",
  "test",
  "adult",
  "stream_off",
  "تطبيق",
  "online",
  "local",
  "live ($/geo/r)",
];

/**
 * نماذج Groq المتاحة حالياً (ديسمبر 2026)
 * llama-3.3-70b-versatile و llama-3.1-8b-instant أُوقفا عن free/Developer منذ أغسطس 2026
 * الترتيب: الأسرع/الأقل استهلاكاً للـ TPM أولاً لتفادي 429
 */
const GROQ_MODELS = [
  "openai/gpt-oss-20b", // أسرع + TPM أعلى نسبياً → الافتراضي
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
];
const GROQ_MODEL = Deno.env.get("GROQ_MODEL") || GROQ_MODELS[0];

/** انتظار بالميلي ثانية */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** تحويل الأرقام العربية/الشرقية إلى أرقام إنجليزية */
function convertArabicToEnglishDigits(str: string): string {
  if (!str) return "";
  return str.replace(/[٠-٩]/g, (d) => (d.charCodeAt(0) - 1632).toString());
}

/** تنظيف الرموز الغريبة ورموز Unicode الخفية والأعلام */
function cleanUnicodeTags(text: string): string {
  if (!text) return "";
  return text
    .replace(/U\+[0-9A-Fa-f]{4,5}/gi, "")
    .replace(/[\u{E0000}-\u{E007F}\u{1F1E6}-\u{1F1FF}\u{FE0F}]/gu, "")
    .replace(/[\uE000-\uF8FF]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDE4F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** تنقيص 3 ساعات من التوقيت (HH:mm) */
function subtract3Hours(timeStr: string): string {
  if (!timeStr || !timeStr.includes(":")) return timeStr;
  try {
    const parts = timeStr.trim().split(":");
    let hours = parseInt(parts[0], 10);
    const minutes = parseInt(parts[1], 10);
    if (isNaN(hours) || isNaN(minutes)) return timeStr;
    hours = (hours - 3 + 24) % 24;
    return `${hours.toString().padStart(2, "0")}:${
      minutes.toString().padStart(2, "0")
    }`;
  } catch {
    return timeStr;
  }
}

/** تحويل الوقت (HH:mm) إلى دقائق لمقارنة الترتيب الزمني */
function timeToMinutes(timeStr: string): number {
  if (!timeStr || !timeStr.includes(":")) return -1;
  const cleanTime = timeStr.replace(/[^0-9:]/g, "").trim();
  const parts = cleanTime.split(":");
  if (parts.length < 2) return -1;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  return isNaN(h) || isNaN(m) ? -1 : h * 60 + m;
}

function getTournamentPriority(tournamentEn: string | null): number {
  if (!tournamentEn) return 100;
  const nC = tournamentEn.toLowerCase().replace(/\s+\d{4}$/, "").trim();
  if (nC.includes("uefa super cup")) return 0;
  if (nC.includes("uefa nations league")) return 0;
  if (nC.includes("africa cup of nations")) return 1;

  if (nC.includes("champions league")) return 1;
  if (nC.includes("intercontinental cup")) return 1;
  if (nC.includes("confederation cup")) return 2;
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
  if (nC.includes("french super cup") || nC.includes("trophée des champions")) {
    return 21;
  }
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

function getTournamentPrefix(inputName: string): string {
  if (!inputName) return "🏁 ";
  const name = cleanUnicodeTags(inputName).toLowerCase().trim();
  if (
    name.includes("world cup") ||
    name.includes("champions league") ||
    name.includes("uefa nations league") ||
    name.includes("europa league") ||
    name.includes("conference league") ||
    name.includes("intercontinental") ||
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
    name.includes("coppa") ||
    name.includes("copa")
  ) {
    return "🏆 ";
  } else if (name.includes("friendly") || name.includes("friendlies")) {
    return "✨ ";
  }
  const flags: Record<string, string> = {
    "albanian ": "🇦🇱 ",
    "algeria ": "🇩🇿 ",
    "argentine ": "🇦🇷 ",
    "argentinean ": "🇦🇷 ",
    "australian ": "🇦🇺 ",
    "austrian ": "🇦🇹 ",
    "azerbaijan ": "🇦🇿 ",
    belarus: "🇧🇾 ",
    "belgium ": "🇧🇪 ",
    "bosnia-herzegovina ": "🇧🇦 ",
    "brazilian ": "🇧🇷 ",
    "bulgarian ": "🇧🇬 ",
    "chinese ": "🇨🇳 ",
    "colombian ": "🇨🇴 ",
    "croatian ": "🇭🇷 ",
    "cypriot ": "🇨🇾 ",
    "czech ": "🇨🇿 ",
    "danish ": "🇩🇰 ",
    "dutch ": "🇳🇱 ",
    "egypt ": "🇪🇬 ",
    "egyptian ": "🇪🇬 ",
    "emirates ": "🇦🇪 ",
    "english ": "🇬🇧 ",
    "estonian ": "🇪🇪 ",
    "french ": "🇫🇷 ",
    "german ": "🇩🇪 ",
    "germany ": "🇩🇪 ",
    "greek ": "🇬🇷 ",
    "indian ": "🇮🇳 ",
    "iraq ": "🇮🇶 ",
    "irish ": "🇮🇪 ",
    "italian ": "🇮🇹 ",
    "japan ": "🇯🇵 ",
    "kazakhstan ": "🇰🇿 ",
    "lithuanian ": "🇱🇹 ",
    "major league soccer (mls)": "🇺🇸 ",
    "malaysian ": "🇲🇾 ",
    "mexico ": "🇲🇽 ",
    "montenegrin ": "🇲🇪 ",
    "moroccan ": "🇲🇦 ",
    "morocco ": "🇲🇦 ",
    "national women's soccer league": "🇺🇸 ",
    "north macedonian ": "🇲🇰 ",
    "norwegian ": "🇳🇴 ",
    "nwsl ": "🇺🇸 ",
    "usa ": "🇺🇸 ",
    "polish ": "🇵🇱 ",
    "portugal ": "🇵🇹 ",
    "portuguese ": "🇵🇹 ",
    "qatar ": "🇶🇦 ",
    "romanian ": "🇷🇴 ",
    "russian ": "🇷🇺 ",
    "saudi ": "🇸🇦 ",
    "scottish ": "🏴󠁧󠁢󠁳󠁣󠁴󠁿 ",
    "serbian ": "🇷🇸 ",
    "slovak ": "🇸🇰 ",
    "slovenian ": "🇸🇮 ",
    "south african ": "🇿🇦 ",
    "south korean ": "🇰🇷 ",
    "spanish ": "🇪🇸 ",
    "swedish ": "🇸🇪 ",
    "swiss ": "🇨🇭 ",
    "tunisian ": "🇹🇳 ",
    "turkey ": "🇹🇷 ",
    "uae ": "🇦🇪 ",
    "ukrainian ": "🇺🇦 ",
    "uruguay ": "🇺🇾 ",
    "uzbekistan ": "🇺🇿 ",
  };
  for (const key in flags) {
    if (name.includes(key)) return flags[key];
  }
  return "🏁 ";
}

function isNationalTournament(tournamentEn: string): boolean {
  const t = tournamentEn.toLowerCase();
  if (
    t.includes("champions league") ||
    t.includes("europa league") ||
    t.includes("conference league") ||
    t.includes("confederation cup") ||
    t.includes("libertadores") ||
    t.includes("sudamericana") ||
    t.includes("intercontinental")
  ) {
    return false;
  }
  const nationalKeywords = [
    "world cup",
    "euro ",
    "africa cup of nations",
    "nations league",
    "afcon",
    "can",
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

function removeAgeSuffix(teamName: string): string {
  if (!teamName) return "";
  return cleanUnicodeTags(teamName)
    .replace(/[- ]\bu[- ]?[0-9]+\b/gi, "")
    .replace(/\bu[- ]?[0-9]+\b/gi, "")
    .replace(/\bunder[- ]?[0-9]+\b/gi, "")
    .replace(/\s+(U\d+|تحت\s+\d+)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** تنظيف المفتاح للبحث (مبني على المفتاح فقط) */
function cleanKeyForDict(text: string): string {
  return removeAgeSuffix(text)
    .toLowerCase()
    .replace(/'s\b/g, "")
    .replace(/\s*\(.*?\)\s*/g, "")
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanArabicClubPrefixes(arText: string): string {
  if (!arText) return "";
  let result = cleanUnicodeTags(arText).trim();
  const patterns = [
    /^(إيه|ايه|إي|اي|أيه|أي)\s*(سي|سي\.)\s+/i,
    /^(إف|اف|أف|ف)\s*(سي|سي\.)\s+/i,
    /^(إس|اس|أس)\s*(سي|سي\.)\s+/i,
    /^(آر|ار|إر|أر)\s*(سي|سي\.)\s+/i,
    /^(بي)\s*(إس|اس|أس)\s*(في|في\.)\s+/i,
    /^(أز|از|إز)\s+/i,
    /^(سي)\s*(إف|اف|أف)\s+/i,
    /^(نادي|فريق)\s+/i,
  ];
  const endPatterns = [
    /\s+(إيه|ايه|إي|اي|أيه|أي)\s*(سي|سي\.)$/i,
    /\s+(إف|اف|أف|ف)\s*(سي|سي\.)$/i,
    /\s+(إس|اس|أس)\s*(سي|سي\.)$/i,
    /\s+(آر|ار|إر|أر)\s*(سي|سي\.)$/i,
    /\s+(بي)\s*(إس|اس|أس)\s*(في|في\.)$/i,
    /\s+(أز|از|إز)$/i,
    /\s+(سي)\s*(إف|اف|أف)$/i,
  ];

  let previous = "";
  let iterations = 0;
  while (result !== previous && iterations < 5) {
    previous = result;
    for (const pat of patterns) {
      result = result.replace(pat, "");
    }
    for (const endPat of endPatterns) {
      result = result.replace(endPat, "");
    }
    iterations++;
  }

  result = result.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
  return result.replace(/\s+/g, " ").trim();
}

function findInDict(
  rawName: string,
  dict: Record<string, any>,
  field: "ar" | "en" = "ar",
): string | null {
  if (!rawName) return null;
  const cleanKey = cleanKeyForDict(rawName);
  for (const key in dict) {
    if (cleanKeyForDict(key) === cleanKey) {
      const val = dict[key];
      if (typeof val === "object" && val[field]) return val[field];
      if (typeof val === "string" && field === "ar") return val;
    }
  }
  return null;
}

function processTournamentName(rawTournament: string): string {
  const parts = cleanUnicodeTags(rawTournament).split(/\s+-\s+/);
  if (parts.length > 2) {
    return `${parts[0].trim()} - ${parts[1].trim()}`;
  } else if (parts.length === 2) {
    return parts[0].trim();
  }
  return parts[0].trim();
}

/** إزالة الأقواس فقط مع الإبقاء على ما بداخلها */
function stripParenthesesChars(text: string): string {
  if (!text) return "";
  return text.replace(/[()（）]/g, " ").replace(/\s+/g, " ").trim();
}

/** تطبيع اسم القناة للمقارنة */
function normalizeChannelKey(name: string): string {
  return stripParenthesesChars(convertArabicToEnglishDigits(cleanUnicodeTags(name)))
    .toLowerCase()
    .replace(/[''`]/g, "")
    .replace(/[^a-z0-9\u0600-\u06FF\s+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * جلب قاموس الترددات من GitHub
 */
async function getWinFrequencies(
  owner: string,
  repo: string,
): Promise<Record<string, any>> {
  try {
    const rawUrl =
      `https://raw.githubusercontent.com/${owner}/${repo}/main/winfrequencies.json`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const data = await res.json();
      console.log(
        `📡 تم جلب winfrequencies.json بنجاح! عدد القنوات: ${
          Object.keys(data || {}).length
        }`,
      );
      return data || {};
    }
  } catch (e: any) {
    console.warn("⚠️ فشل جلب winfrequencies.json:", e.message || e);
  }
  return {};
}

/**
 * البحث عن تردد القناة في القاموس
 * يرجع: { found, isStream, formattedEntries[], displayName }
 */
function lookupChannelFrequency(
  channelName: string,
  freqDict: Record<string, any>,
): {
  found: boolean;
  isStream: boolean;
  formatted: string[];
  displayName: string;
} {
  const cleanedDisplay = stripParenthesesChars(
    convertArabicToEnglishDigits(cleanUnicodeTags(channelName)),
  ).replace(/\s+/g, " ").trim();

  const searchKey = normalizeChannelKey(channelName);
  if (!searchKey) {
    return { found: false, isStream: false, formatted: [], displayName: cleanedDisplay };
  }

  // بناء فهرس مفاتيح مطبّعة
  let matchedEntry: any = null;
  let matchedKey = "";

  for (const key of Object.keys(freqDict)) {
    if (normalizeChannelKey(key) === searchKey) {
      matchedEntry = freqDict[key];
      matchedKey = key;
      break;
    }
  }

  // محاولة مطابقة جزئية إذا لم نجد تطابقاً تاماً (أسماء قصيرة نسبياً)
  if (!matchedEntry && searchKey.length >= 4) {
    for (const key of Object.keys(freqDict)) {
      const nk = normalizeChannelKey(key);
      if (
        nk === searchKey ||
        (nk.includes(searchKey) && Math.abs(nk.length - searchKey.length) <= 6) ||
        (searchKey.includes(nk) && Math.abs(nk.length - searchKey.length) <= 6)
      ) {
        matchedEntry = freqDict[key];
        matchedKey = key;
        break;
      }
    }
  }

  if (!matchedEntry) {
    return { found: false, isStream: false, formatted: [], displayName: cleanedDisplay };
  }

  const satellites = matchedEntry.satellites || [];
  const formatted: string[] = [];
  let hasOnlyStream = true;

  for (const sat of satellites) {
    const satName = (sat.satellite || "").trim();
    const freq = (sat.frequency || "").trim();
    const satLower = satName.toLowerCase();

    if (
      !satName ||
      satLower === "stream" ||
      satLower === "online" ||
      satLower === "local" ||
      satLower === "ott" ||
      satLower.includes("internet")
    ) {
      continue;
    }

    hasOnlyStream = false;
    const detail = freq ? `${satName} ${freq}` : satName;
    const entry = `📺 ${cleanedDisplay} [${detail}]`;
    if (!formatted.includes(entry)) {
      formatted.push(entry);
    }
  }

  if (hasOnlyStream || formatted.length === 0) {
    return {
      found: true,
      isStream: true,
      formatted: [],
      displayName: cleanedDisplay,
    };
  }

  return {
    found: true,
    isStream: false,
    formatted,
    displayName: cleanedDisplay,
  };
}

/**
 * معالجة القنوات: تنظيف الأقواس + البحث عن التردد + تخطي stream والمفقود
 * تُرجع القنوات الصالحة + قائمة الأسماء المفقودة (بدون تردد)
 */
function processChannelsWithFrequencies(
  rawChannels: string[],
  freqDict: Record<string, any>,
): { channels: string[]; missing: string[] } {
  const finalChannels: string[] = [];
  const missing: string[] = [];
  const seenChannel = new Set<string>();
  const seenMissing = new Set<string>();

  for (let raw of rawChannels) {
    if (!raw) continue;

    let entry = convertArabicToEnglishDigits(raw.trim());
    entry = cleanUnicodeTags(entry);
    // إزالة الأقواس فقط (الإبقاء على المحتوى)
    entry = stripParenthesesChars(entry);

    if (!entry || entry.length < 2) continue;

    const entryLower = entry.toLowerCase();

    // تخطي الكلمات المحظورة الصريحة
    if (
      blacklist.some((bad) => entryLower.includes(bad)) ||
      entryLower.includes("تطبيق")
    ) {
      continue;
    }

    const result = lookupChannelFrequency(entry, freqDict);

    if (!result.found) {
      // قناة غير موجودة في قاموس الترددات → أضفها للمفقودات وتجاوزها
      const missKey = result.displayName || entry;
      if (!seenMissing.has(missKey.toLowerCase())) {
        seenMissing.add(missKey.toLowerCase());
        missing.push(missKey);
      }
      continue;
    }

    if (result.isStream) {
      // قناة stream فقط → تجاوزها
      continue;
    }

    for (const formatted of result.formatted) {
      const k = formatted.toLowerCase();
      if (!seenChannel.has(k)) {
        seenChannel.add(k);
        finalChannels.push(formatted);
      }
    }
  }

  return { channels: finalChannels, missing };
}

/** رفع ملف القنوات المفقودة (نص) إلى GitHub */
async function uploadMissingFrequenciesToGitHub(
  filePath: string,
  missingNames: string[],
  token: string,
  repo: any,
) {
  if (!missingNames.length) return;

  // جلب الملف القديم ودمجه
  let existingLines: string[] = [];
  try {
    const rawUrl =
      `https://raw.githubusercontent.com/${repo.OWNER}/${repo.NAME}/main/${filePath}`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const text = await res.text();
      existingLines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    }
  } catch (_) {}

  const existingSet = new Set(existingLines.map((l) => l.toLowerCase()));
  const newOnes: string[] = [];
  for (const name of missingNames) {
    if (!existingSet.has(name.toLowerCase())) {
      existingSet.add(name.toLowerCase());
      newOnes.push(name);
    }
  }

  if (newOnes.length === 0) {
    console.log("📋 لا توجد قنوات مفقودة جديدة لإضافتها.");
    return;
  }

  const merged = [...newOnes, ...existingLines];
  const content = merged.join("\n") + "\n";
  const base64Content = btoa(unescape(encodeURIComponent(content)));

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
      const oldData = await getRes.json();
      sha = oldData.sha;
    }
  } catch (_) {}

  const response = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: `📡 تحديث قنوات بدون تردد (${newOnes.length} جديدة)`,
      content: base64Content,
      sha: sha || undefined,
    }),
  });

  if (response.ok) {
    console.log(
      `📋 [GitHub] تم تحديث ${filePath} بـ ${newOnes.length} قناة مفقودة جديدة.`,
    );
  } else {
    const errText = await response.text();
    console.error(`💥 فشل رفع ${filePath}: ${errText}`);
  }
}

async function encryptData(
  text: string,
  secretKeyStr: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const keyHash = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(secretKeyStr),
  );
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyHash,
    { name: "AES-GCM" },
    false,
    ["encrypt"],
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv },
    cryptoKey,
    data,
  );
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(encrypted), iv.length);
  return btoa(String.fromCharCode(...combined));
}

async function decryptData(encryptedB64: string, secretKeyStr: string) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(secretKeyStr),
  );
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyHash,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );

  const binaryString = atob(encryptedB64);
  const combined = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    combined[i] = binaryString.charCodeAt(i);
  }

  const iv = combined.slice(0, 12);
  const encrypted = combined.slice(12);

  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: iv },
    cryptoKey,
    encrypted,
  );
  return new TextDecoder().decode(decrypted);
}

async function checkAndSetCooldown(
  cfConfig: any,
  secretKey: string,
  cooldownMinutes: number = 2,
): Promise<boolean> {
  if (!cfConfig.ACCOUNT_ID || !cfConfig.NAMESPACE_ID || !cfConfig.API_TOKEN) {
    return true;
  }
  const keyName = "last_run_timestamp";
  const cfUrl =
    `https://api.cloudflare.com/client/v4/accounts/${cfConfig.ACCOUNT_ID}/storage/kv/namespaces/${cfConfig.NAMESPACE_ID}/values/${keyName}`;
  try {
    const res = await fetch(cfUrl, {
      headers: { Authorization: `Bearer ${cfConfig.API_TOKEN}` },
    });
    if (res.ok) {
      const encryptedWrapper = await res.json();
      if (encryptedWrapper.data) {
        const decryptedStr = await decryptData(
          encryptedWrapper.data,
          secretKey,
        );
        const lastRunTime = parseInt(decryptedStr, 10);
        const now = Date.now();
        const diffMinutes = (now - lastRunTime) / (1000 * 60);
        if (diffMinutes < cooldownMinutes) {
          console.log(
            `🛡️ [صمام الأمان] تم التشغيل مؤخراً قبل ${
              diffMinutes.toFixed(1)
            } دقيقة. يتطلب الانتظار ${cooldownMinutes} دقائق على الأقل.`,
          );
          return false;
        }
      }
    }
  } catch (e: any) {
    console.warn("⚠️ تعذر القراءة من صمام الأمان، سيتم المتابعة:", e.message);
  }
  try {
    const payload = JSON.stringify({
      data: await encryptData(Date.now().toString(), secretKey),
    });
    await fetch(cfUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${cfConfig.API_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: payload,
    });
  } catch (e: any) {
    console.error("⚠️ فشل تحديث وقت صمام الأمان:", e.message);
  }
  return true;
}

async function purgeAndWarmAllWorkers(
  workerUrls: string[],
  purgeSecret: string,
) {
  console.log("🔄 جاري تفريغ وتسخين الكاش لجميع الـ Workers...");

  const requests = workerUrls.map(async (url, index) => {
    if (!url) return;
    const baseUrl = url.replace(/\/+$/, "");
    try {
      const res = await fetch(`${baseUrl}/purge`, {
        method: "POST",
        headers: { "X-Purge-Secret": purgeSecret },
      });

      if (res.ok) {
        console.log(`🔥 [نجاح] تم تسخين الكاش لـ Worker #${index + 1}`);
      } else {
        console.warn(`⚠️ [فشل] لم يتم تسخين الكاش لـ Worker #${index + 1}`);
      }
    } catch (err: any) {
      console.error(`❌ [خطأ] تعذر الاتصال بـ Worker #${index + 1}`);
    }
  });

  await Promise.all(requests);
}

async function uploadToMultipleCloudflare(
  keyName: string,
  data: any,
  secretKey: string,
  cfConfigs: any[],
) {
  const jsonString = JSON.stringify(data);
  const encryptedString = await encryptData(jsonString, secretKey);
  const payload = JSON.stringify({ data: encryptedString });
  const uploadPromises = cfConfigs.map(async (cf, index) => {
    if (!cf.ACCOUNT_ID || !cf.NAMESPACE_ID || !cf.API_TOKEN) return;
    const cfUrl =
      `https://api.cloudflare.com/client/v4/accounts/${cf.ACCOUNT_ID}/storage/kv/namespaces/${cf.NAMESPACE_ID}/values/${keyName}`;
    try {
      const response = await fetch(cfUrl, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${cf.API_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: payload,
      });
      if (response.ok) {
        console.log(
          `🚀 [Cloudflare #${index + 1}] تم تحديث المفتاح المشفر بنجاح!`,
        );
      }
    } catch (err: any) {
      console.error(
        `💥 [Cloudflare #${index + 1}] خطأ أثناء الرفع:`,
        err.message,
      );
    }
  });
  await Promise.all(uploadPromises);
}

async function uploadEncryptedToGitHub(
  filePath: string,
  data: any,
  token: string,
  secretKey: string,
  repo: any,
) {
  const jsonString = JSON.stringify(data);
  const encryptedString = await encryptData(jsonString, secretKey);
  const payload = JSON.stringify({ data: encryptedString });

  const base64Content = btoa(unescape(encodeURIComponent(payload)));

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
      const oldData = await getRes.json();
      sha = oldData.sha;
    }
  } catch (e) {}
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: "🤖 تحديث تلقائي للماتشات المشفرة من السيرفر",
      content: base64Content,
      sha: sha || undefined,
    }),
  });
  if (response.ok) {
    console.log(`🚀 [GitHub] تم تحديث الملف المشفر (${filePath}) بنجاح!`);
  } else {
    const errText = await response.text();
    console.error(`❌ فشل رفع GitHub: ${errText}`);
  }
}

async function getTeamsDict(
  owner: string,
  repo: string,
  secretKey?: string,
): Promise<Record<string, any>> {
  try {
    const rawUrl =
      `https://raw.githubusercontent.com/${owner}/${repo}/main/teams_dict.json`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const data = await res.json();

      if (data && typeof data === "object" && data.data && secretKey) {
        try {
          const decryptedString = await decryptData(data.data, secretKey);
          const parsedDict = JSON.parse(decryptedString);
          console.log(
            `✅ تم فك تشفير القاموس بنجاح! عدد المفاتيح: ${
              Object.keys(parsedDict).length
            }`,
          );
          return parsedDict;
        } catch (e: any) {
          console.warn("⚠️ فشل فك تشفير القاموس:", e.message || e);
          return {};
        }
      }

      console.log("✅ تم جلب قاموس الترجمة بنجاح (نص عادي).");
      return data;
    }
  } catch (e: any) {
    console.error("⚠️ فشل جلب ملف JSON للقاموس:", e.message);
  }
  return {};
}

async function getMissingDict(
  owner: string,
  repo: string,
): Promise<Record<string, any>> {
  try {
    const rawUrl =
      `https://raw.githubusercontent.com/${owner}/${repo}/main/armissing_translations.json`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const data = await res.json();
      console.log("📋 تم جلب ملف الكلمات المفقودة المترجمة مسبقاً بنجاح.");
      return data || {};
    }
  } catch (e) {
    console.log("ℹ️ لم يتم العثور على ملف كلمات مفقودة قديم أو الملف فارغ.");
  }
  return {};
}

/** جلب قاموس الدول والبحث بالمفتاح فقط */
async function getCountriesDict(
  owner: string,
  repo: string,
): Promise<Record<string, any>> {
  try {
    const rawUrl =
      `https://raw.githubusercontent.com/${owner}/${repo}/main/arcountries.json`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const data = await res.json();
      console.log("🌍 تم جلب قاموس الدول (arcountries.json) بنجاح.");

      const normalizedDict: Record<string, any> = {};
      for (const key in data) {
        const cleanK = cleanKeyForDict(key);
        if (cleanK) {
          normalizedDict[cleanK] = data[key];
        }
      }
      return normalizedDict;
    }
  } catch (e) {
    console.log("ℹ️ لم يتم العثور على ملف arcountries.json أو أنه فارغ.");
  }
  return {};
}

/** رفع ودمج قاموس الدول المحدث في أعلى القاموس إلى جيثب */
async function uploadCountriesDictToGitHub(
  filePath: string,
  data: Record<string, any>,
  token: string,
  repo: any,
) {
  const jsonString = JSON.stringify(data, null, 2);
  const base64Content = btoa(unescape(encodeURIComponent(jsonString)));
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
      const oldData = await getRes.json();
      sha = oldData.sha;
    }
  } catch (e) {}
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: "🌍 تحديث وتوسيع قاموس الدول (arcountries.json)",
      content: base64Content,
      sha: sha || undefined,
    }),
  });
  if (response.ok) {
    console.log(`🌍 [GitHub] تم تحديث ملف الدول (${filePath}) بنجاح!`);
  } else {
    const errText = await response.text();
    console.error(`💥 [GitHub] فشل تحديث ملف الدول: ${errText}`);
  }
}

/** محاولة استخراج JSON من نص قد يحتوي markdown أو ضوضاء */
function safeParseJsonObject(content: string): Record<string, any> {
  if (!content) return {};
  const cleaned = content
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    // ابحث عن أول كائن JSON متوازن تقريباً
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch {
        /* ignore */
      }
    }
  }
  return {};
}

/**
 * استدعاء Groq مع:
 * - تجربة عدة نماذج (إن فشل الأول)
 * - json_object أولاً ثم بدونها
 */
async function callGroqJson(
  systemPrompt: string,
  userContent: string,
  temperature = 0.0,
): Promise<Record<string, any>> {
  const apiKey = Deno.env.get("GROQ_API_KEY");
  if (!apiKey) {
    console.warn("⚠️ GROQ_API_KEY غير موجود.");
    return {};
  }

  // ابدأ بالنموذج المختار ثم الباقي
  const preferred = Deno.env.get("GROQ_MODEL") || GROQ_MODEL;
  const modelsToTry = [
    preferred,
    ...GROQ_MODELS.filter((m) => m !== preferred),
  ];

  const fallbackSystem =
    systemPrompt +
    "\n\nIMPORTANT: Reply with ONLY a valid JSON object. No markdown, no explanation, no code fences.";

  const doRequest = async (
    model: string,
    forceJson: boolean,
    sys: string,
  ) => {
    const body: Record<string, any> = {
      model,
      messages: [
        { role: "system", content: sys },
        { role: "user", content: userContent },
      ],
      temperature,
    };
    if (forceJson) {
      body.response_format = { type: "json_object" };
    }

    const response = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );

    if (!response.ok) {
      const errText = await response.text();
      return {
        ok: false as const,
        status: response.status,
        errText,
        content: "",
      };
    }
    const result = await response.json();
    const content = result?.choices?.[0]?.message?.content || "";
    return { ok: true as const, status: 200, errText: "", content };
  };

  /** استخراج ثواني الانتظار من رسالة 429 إن وُجدت */
  const parseRetryAfterSec = (errText: string): number => {
    const m =
      errText.match(/try again in\s+([\d.]+)s/i) ||
      errText.match(/Please try again in\s+([\d.]+)\s*s/i) ||
      errText.match(/retry.after[^\d]*([\d.]+)/i);
    if (m) {
      const sec = Math.ceil(parseFloat(m[1]));
      return Math.min(Math.max(sec, 2), 60);
    }
    return 8;
  };

  for (const model of modelsToTry) {
    for (const forceJson of [true, false]) {
      const sys = forceJson ? systemPrompt : fallbackSystem;
      let attempts = 0;
      const maxAttempts = 3;

      while (attempts < maxAttempts) {
        attempts++;
        const res = await doRequest(model, forceJson, sys);

        if (res.ok && res.content) {
          const parsed = safeParseJsonObject(res.content);
          if (Object.keys(parsed).length > 0) {
            if (model !== preferred) {
              console.log(`✅ نجح النموذج: ${model}`);
            }
            return parsed;
          }
          // رد فارغ/غير JSON → لا تعِد كثيراً على نفس الوضع
          if (!forceJson) {
            console.warn(`⚠️ [${model}] رد بدون JSON قابل للتحليل.`);
          }
          break;
        }

        if (!res.ok) {
          const isModelDead =
            res.status === 404 ||
            /decommissioned|not found|model_not_found|does not exist/i.test(
              res.errText,
            );
          const isRateLimit = res.status === 429 ||
            /rate limit|tokens per minute|TPM/i.test(res.errText);

          if (isModelDead) {
            console.warn(`⚠️ النموذج غير متاح: ${model}`);
            break; // النموذج التالي
          }

          if (isRateLimit) {
            const waitSec = parseRetryAfterSec(res.errText) * attempts;
            console.warn(
              `⏳ Rate limit على ${model} — انتظار ${waitSec}ث (محاولة ${attempts}/${maxAttempts})...`,
            );
            await sleep(waitSec * 1000);
            continue;
          }

          console.warn(
            `⚠️ Groq [${model}] فشل (${res.status}): ${
              res.errText.slice(0, 180)
            }`,
          );
          break;
        }

        break;
      }
    }
  }

  console.error("❌ فشلت كل نماذج Groq المتاحة.");
  return {};
}

/** هل النص عربي غالباً؟ */
function isMostlyArabic(text: string): boolean {
  const arabic = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const latin = (text.match(/[a-zA-Z]/g) || []).length;
  return arabic > 0 && arabic >= latin;
}

/**
 * ترجمة دفعة عبر Groq
 * الاتجاه الأساسي: العربية → الإنجليزية
 * الناتج: { [originalKey]: { en, ar } }
 */
async function translateBatchWithAI(
  texts: string[],
): Promise<Record<string, any>> {
  if (texts.length === 0) return {};
  if (!Deno.env.get("GROQ_API_KEY")) {
    console.warn("⚠️ لا يمكن الترجمة بدون GROQ_API_KEY");
    return {};
  }

  const systemPrompt = `You are an expert football (soccer) translator specializing in Arabic ↔ English sports names.

TASK: For each input name, produce English and Arabic standard sports names.

DIRECTION (CRITICAL):
- Input is often ARABIC (from WinWin). Translate Arabic → correct English sports name.
- If input is already English, keep/fix it and provide the standard Arabic name.
- Always fill BOTH "en" and "ar".

RULES:
1. Arabic must use standard Arabic only (no Persian پ/ڤ).
2. UAE / United Arab Emirates → countryAr = "الإمارات" (never "الإمارات العربية المتحدة").
3. Do NOT put FC/SC/CF/نادي/إف سي in Arabic club names. Exception: "St." → "سانت".
4. Commentary style: CSKA → "سيسكا", FCSB → "ستيوا بوخاريست".
5. League names: Serie A → ar "الممتاز", Serie B → "الدرجة 2", Primera/Liga 1 → "الممتاز"/"الدرجة 1".
6. Output MUST be valid JSON only, shape:
{"items":[{"id":0,"en":"English Name","ar":"الاسم العربي"},{"id":1,"en":"...","ar":"..."}]}
Use the same id numbers given in the user list. No extra keys, no markdown.`;

  console.log(`🤖 جاري الترجمة عبر Groq من العربية→الإنجليزية (${texts.length} عنصر)...`);
  const finalMap: Record<string, any> = {};

  const batchSize = 6; // صغير لتقليل استهلاك TPM وتفادي 429
  for (let i = 0; i < texts.length; i += batchSize) {
    if (i > 0) await sleep(1500); // فاصل بين الدفعات
    const batch = texts.slice(i, i + batchSize);
    const numbered = batch.map((t, idx) => ({
      id: idx,
      text: t,
      hint: isMostlyArabic(t) ? "ar_to_en" : "en_to_ar",
    }));

    const userContent =
      `Translate this list. Return JSON with "items" array matching each id.\n` +
      JSON.stringify({ list: numbered }, null, 2);

    const result = await callGroqJson(systemPrompt, userContent, 0.0);

    // أشكال محتملة للرد
    let items: any[] = [];
    if (Array.isArray(result.items)) {
      items = result.items;
    } else if (Array.isArray(result.translations)) {
      items = result.translations;
    } else if (Array.isArray(result)) {
      items = result;
    } else {
      // ربما أرجع خريطة id -> {en,ar} أو النص الأصلي كمفتاح
      for (const k of Object.keys(result)) {
        const v = result[k];
        if (v && typeof v === "object" && (v.en || v.ar)) {
          const idNum = parseInt(k, 10);
          if (!isNaN(idNum) && batch[idNum] !== undefined) {
            items.push({ id: idNum, en: v.en, ar: v.ar });
          } else {
            // مفتاح = النص الأصلي
            const src = batch.find((b) => b === k) || k;
            finalMap[src] = {
              en: cleanUnicodeTags(String(v.en || "")).trim(),
              ar: cleanArabicClubPrefixes(
                cleanUnicodeTags(String(v.ar || ""))
                  .replace(/پ/g, "ب")
                  .replace(/ڤ/g, "ف")
                  .replace(/[^\u0600-\u06FF\s0-9\/\-]/g, "")
                  .replace(/\s+/g, " ")
                  .trim(),
              ),
            };
          }
        }
      }
    }

    for (const item of items) {
      const id = typeof item.id === "number" ? item.id : parseInt(item.id, 10);
      const src = !isNaN(id) && batch[id] !== undefined
        ? batch[id]
        : (item.text || item.src || item.original || "");
      if (!src) continue;

      let en = cleanUnicodeTags(String(item.en || item.english || "")).trim();
      let ar = cleanUnicodeTags(String(item.ar || item.arabic || "")).trim()
        .replace(/پ/g, "ب")
        .replace(/ڤ/g, "ف")
        .replace(/[^\u0600-\u06FF\s0-9\/\-]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      ar = cleanArabicClubPrefixes(ar);

      // إن فشل أحد الحقلين: احتفظ بالأصل في الاتجاه المناسب
      if (!en && isMostlyArabic(src)) {
        // لم تُترجم — اترك en فارغاً مؤقتاً
        en = "";
      } else if (!en) {
        en = src;
      }
      if (!ar && isMostlyArabic(src)) {
        ar = cleanArabicClubPrefixes(src);
      }

      if (en || ar) {
        finalMap[src] = { en: en || src, ar: ar || en || src };
      }
    }

    // ضمان وجود مفتاح لكل عنصر في الدفعة حتى لو فشل الـ AI جزئياً
    for (const t of batch) {
      if (!finalMap[t]) {
        if (isMostlyArabic(t)) {
          finalMap[t] = { en: t, ar: cleanArabicClubPrefixes(t) };
        } else {
          finalMap[t] = { en: t, ar: t };
        }
      }
    }
  }

  const okCount = Object.values(finalMap).filter(
    (v: any) => v && v.en && v.ar && v.en !== v.ar,
  ).length;
  console.log(
    `✅ تمت الترجمة عبر Groq. عناصر: ${Object.keys(finalMap).length} | ترجمات مفيدة تقريباً: ${okCount}`,
  );
  return finalMap;
}

/**
 * استخراج دول الأندية عبر Groq مع الحماية من إرجاع القارات
 */
async function fetchTeamCountriesWithAI(
  clubMatches: {
    teamEn: string;
    teamAr: string;
    tournament: string;
    countryHint?: string;
  }[],
): Promise<Record<string, { countryEn: string; countryAr: string }>> {
  if (!clubMatches || clubMatches.length === 0) return {};
  if (!Deno.env.get("GROQ_API_KEY")) return {};

  const uniqueTeamsMap = new Map<
    string,
    { teamEn: string; teamAr: string; tournament: string; countryHint?: string }
  >();
  for (const item of clubMatches) {
    if (!uniqueTeamsMap.has(item.teamEn)) {
      uniqueTeamsMap.set(item.teamEn, item);
    }
  }
  const uniqueTeams = Array.from(uniqueTeamsMap.values());

  const systemPrompt =
    "You are a specialized sports database assistant. Extract correct team countries into valid JSON format. Never return continent or region names.";

  const cleanedResult: Record<
    string,
    { countryEn: string; countryAr: string }
  > = {};
  const invalidCountries = [
    "africa",
    "asia",
    "europe",
    "south america",
    "north america",
    "oceania",
    "middle east",
    "caf",
    "afc",
    "uefa",
    "conmebol",
    "concacaf",
    "ofc",
  ];

  const batchSize = 6;
  for (let i = 0; i < uniqueTeams.length; i += batchSize) {
    if (i > 0) await sleep(1500);
    const chunk = uniqueTeams.slice(i, i + batchSize);
    const prompt = `You are a professional football database expert.
Given the following list of teams with their English name, Arabic name, tournament context, and country hint, identify the correct home country for each team in both English and standard Arabic.

CRITICAL RULES (MUST FOLLOW STRICTLY):
1. COUNTRY ONLY — NEVER CONTINENTS OR REGIONS: You MUST return a specific sovereign country name only (e.g., "Egypt", "Libya", "Ethiopia", "Tanzania", "Rwanda"). 
   FORBIDDEN answers: "Africa", "Asia", "Europe", "South America", "North America", "Oceania", "Middle East", "CAF", "AFC", or any continent/region.
   If you cannot determine a specific country with high confidence, return empty strings "" for both countryEn and countryAr. Never guess a continent.
2. DISAMBIGUATION: Use BOTH the English name AND Arabic name + tournament context to identify the exact country.
   Examples: "ZED" / "زد" → Egypt, "Azam" / "عزام" → Tanzania, "APR" → Rwanda, "Zamalek" → Egypt, "Welwalo Adigrat" → Ethiopia, "Al-Ahli Tripoli" → Libya.
3. Ignore countryHint if it is a continent or region name. Always prefer the real home country of the club.
4. UAE RULE: For UAE / United Arab Emirates, ALWAYS use "الإمارات" as countryAr (NEVER "الإمارات العربية المتحدة").
5. OUTPUT FORMAT: Return ONLY a valid JSON object. Each key must be the exact "teamEn" value, mapped to { "countryEn": "...", "countryAr": "..." }.

Teams Input:
${JSON.stringify(chunk, null, 2)}
`;

    try {
      const parsed = await callGroqJson(systemPrompt, prompt, 0.2);
      for (const key in parsed) {
        if (parsed[key]) {
          let countryEn = cleanUnicodeTags(
            parsed[key].countryEn || parsed[key].countryen || "",
          ).trim();
          let countryAr = cleanUnicodeTags(
            parsed[key].countryAr || parsed[key].countryar || "",
          ).trim();

          if (
            invalidCountries.includes(countryEn.toLowerCase()) || !countryEn
          ) {
            countryEn = "";
            countryAr = "";
          }

          countryAr = countryAr
            .replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات")
            .trim();

          if (countryEn) {
            cleanedResult[key] = { countryEn, countryAr };
          }
        }
      }
    } catch (err: any) {
      console.warn(
        "⚠️ تعذر استخراج دول الأندية عبر Groq:",
        err?.message || err,
      );
    }
  }

  return cleanedResult;
}

async function uploadPlainDataToGitHub(
  filePath: string,
  data: any,
  token: string,
  repo: any,
) {
  const jsonString = JSON.stringify(data, null, 2);
  const base64Content = btoa(unescape(encodeURIComponent(jsonString)));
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
      const oldData = await getRes.json();
      sha = oldData.sha;
    }
  } catch (e) {}
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: "📄 تحديث تلقائي لملف المباريات غير المشفر",
      content: base64Content,
      sha: sha || undefined,
    }),
  });
  if (response.ok) {
    console.log(`📄 [GitHub] تم رفع الملف غير المشفر (${filePath}) بنجاح!`);
  } else {
    const errText = await response.text();
    console.error(`💥 [GitHub] فشل رفع الملف: ${errText}`);
  }
}

async function uploadMissingDictToGitHub(
  filePath: string,
  data: Record<string, any>,
  token: string,
  repo: any,
) {
  const jsonString = JSON.stringify(data, null, 2);
  const base64Content = btoa(unescape(encodeURIComponent(jsonString)));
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
      const oldData = await getRes.json();
      sha = oldData.sha;
    }
  } catch (e) {}
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: `📋 تحديث تلقائي لملف المفقودات (${filePath})`,
      content: base64Content,
      sha: sha || undefined,
    }),
  });
  if (response.ok) {
    console.log(
      `📋 [GitHub] تم تحديث ملف المفقودات (${filePath}) بنجاح!`,
    );
  } else {
    const errText = await response.text();
    console.error(
      `💥 [GitHub] فشل تحديث ملف المفقودات (${filePath}): ${errText}`,
    );
  }
}

/**
 * تحليل تاريخ يدوي من TARGET_DATE
 * يدعم: YYYYMMDD | YYYY-MM-DD | DD/MM/YYYY | DD-MM-YYYY
 */
function parseOverrideDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;

  // YYYYMMDD
  if (/^\d{8}$/.test(s)) {
    const y = Number(s.slice(0, 4));
    const m = Number(s.slice(4, 6)) - 1;
    const d = Number(s.slice(6, 8));
    const dt = new Date(Date.UTC(y, m, d, 0, 0, 0));
    return isNaN(dt.getTime()) ? null : dt;
  }

  // YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
    return isNaN(dt.getTime()) ? null : dt;
  }

  // DD/MM/YYYY أو DD-MM-YYYY
  const m1 = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m1) {
    const d = Number(m1[1]);
    const m = Number(m1[2]) - 1;
    const y = Number(m1[3]);
    const dt = new Date(Date.UTC(y, m, d, 0, 0, 0));
    return isNaN(dt.getTime()) ? null : dt;
  }

  console.warn(`⚠️ صيغة تاريخ غير معروفة: "${s}" — سيتم استخدام تاريخ اليوم UTC`);
  return null;
}

/** حساب تاريخ اليوم أو التاريخ اليدوي (TARGET_DATE) لبناء رابط الـ API */
function getTodayDateParams(): {
  dateParam: string; // YYYYMMDD
  fromIso: string; // YYYY-MM-DDT00:00:00Z
  toIso: string; // next day
  dateStr: string; // YYYY-MM-DD
} {
  const override = Deno.env.get("TARGET_DATE") || Deno.env.get("INPUT_DATE") ||
    "";
  const parsed = parseOverrideDate(override);

  let year: number;
  let month: string;
  let day: string;

  if (parsed) {
    year = parsed.getUTCFullYear();
    month = String(parsed.getUTCMonth() + 1).padStart(2, "0");
    day = String(parsed.getUTCDate()).padStart(2, "0");
    console.log(`📅 تم استخدام التاريخ اليدوي (TARGET_DATE): ${year}-${month}-${day}`);
  } else {
    const now = new Date();
    year = now.getUTCFullYear();
    month = String(now.getUTCMonth() + 1).padStart(2, "0");
    day = String(now.getUTCDate()).padStart(2, "0");
  }

  const dateStr = `${year}-${month}-${day}`;
  const dateParam = `${year}${month}${day}`;

  const start = new Date(Date.UTC(year, Number(month) - 1, Number(day)));
  const tomorrow = new Date(start);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tYear = tomorrow.getUTCFullYear();
  const tMonth = String(tomorrow.getUTCMonth() + 1).padStart(2, "0");
  const tDay = String(tomorrow.getUTCDate()).padStart(2, "0");
  const toDateStr = `${tYear}-${tMonth}-${tDay}`;

  return {
    dateParam,
    fromIso: `${dateStr}T00:00:00Z`,
    toIso: `${toDateStr}T00:00:00Z`,
    dateStr,
  };
}

// ====== البرنامج الرئيسي (GitHub Actions) ======
async function main() {
  console.log("🚀 انطلاق سكريبت جلب البيانات (WinWin API) عبر GitHub Actions...");
  const GITHUB_TOKEN = Deno.env.get("GITHUB_TOKEN") ||
    Deno.env.get("GH_TOKEN") ||
    Deno.env.get("GH_PAT");
  const REPO_OWNER = "joraciqadim-jpg";
  const REPO_NAME = "matchat";
  const SECRET_KEY = Deno.env.get("SECRET_KEY");

  const cfConfigs = [
    {
      ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID4"),
      NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID4"),
      API_TOKEN: Deno.env.get("CF_API_TOKEN4"),
    },
    {
      ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID5"),
      NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID5"),
      API_TOKEN: Deno.env.get("CF_API_TOKEN5"),
    },
    {
      ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID7"),
      NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID7"),
      API_TOKEN: Deno.env.get("CF_API_TOKEN7"),
    },
    {
      ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID8"),
      NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID8"),
      API_TOKEN: Deno.env.get("CF_API_TOKEN8"),
    },
  ];

  const canRun = await checkAndSetCooldown(cfConfigs[0], SECRET_KEY!, 2);
  if (!canRun) return;

  const repoConfig = { OWNER: REPO_OWNER, NAME: REPO_NAME };
  const KEY_NAME = "matches";
  const ENCRYPTED_FILE_PATH = "matches2.json";
  const PLAIN_FILE_PATH = "matches_plain.json";
  const MISSING_FILE_PATH = "armissing_translations.json";
  const COUNTRIES_FILE_PATH = "arcountries.json";

  // ===== جلب البيانات من WinWin API بتوقيت اليوم الديناميكي =====
  const { dateParam, fromIso, toIso, dateStr } = getTodayDateParams();
  const apiUrl =
    `https://www.winwin.com/api/component_data/match_landing_section/82053?path=/matches&v=01&date=${dateParam}&from=${fromIso}&to=${toIso}`;

  const targetEnv = Deno.env.get("TARGET_DATE") || "";
  console.log(
    `📅 التاريخ المستخدم (UTC): ${dateStr}` +
      (targetEnv.trim() ? ` [يدوي: ${targetEnv.trim()}]` : " [تلقائي: اليوم]"),
  );
  console.log(`🔗 رابط الـ API: ${apiUrl}`);

  let apiData: any[] = [];
  try {
    const response = await fetch(apiUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      console.error(
        `💥 فشل جلب البيانات من WinWin API - كود: ${response.status}`,
      );
      return;
    }

    apiData = await response.json();
    if (!Array.isArray(apiData)) {
      console.error("💥 الاستجابة ليست مصفوفة JSON صالحة.");
      return;
    }
    console.log(`✅ تم جلب البيانات بنجاح! عدد الدوريات: ${apiData.length}`);
  } catch (err: any) {
    console.error("💥 خطأ أثناء جلب البيانات من WinWin API:", err.message || err);
    return;
  }

  try {
    // جلب قاموس الترددات
    const freqDict = await getWinFrequencies(REPO_OWNER, REPO_NAME);

    const matchesData: any[] = [];
    const allMissingChannels: string[] = [];
    const missingSeen = new Set<string>();

    for (const leagueBlock of apiData) {
      const league = leagueBlock?.league;
      const matches = leagueBlock?.matches || [];
      if (!league || !Array.isArray(matches) || matches.length === 0) continue;

      const tournamentName = cleanUnicodeTags(league.name || "Unknown Tournament").trim();

      for (const m of matches) {
        if (!m) continue;

        // فلتر إسرائيل
        const team1Name = cleanUnicodeTags(
          m.team1?.name || m.team1?.shortName || "",
        );
        const team2Name = cleanUnicodeTags(
          m.team2?.name || m.team2?.shortName || "",
        );

        if (
          team1Name.toLowerCase().includes("israel") ||
          team2Name.toLowerCase().includes("israel") ||
          team1Name.includes("إسرائيل") ||
          team2Name.includes("إسرائيل")
        ) {
          continue;
        }

        const homeAr = cleanArabicClubPrefixes(
          m.team1?.name || m.team1?.shortName || "",
        );
        const awayAr = cleanArabicClubPrefixes(
          m.team2?.name || m.team2?.shortName || "",
        );

        if (!homeAr || !awayAr) continue;

        // الأسماء الإنجليزية مبدئياً نفس العربية (سيتم ترجمتها لاحقاً عبر القاموس/AI)
        const homeEn = homeAr;
        const awayEn = awayAr;
        const matchName = `${homeEn} v ${awayEn}`;

        // بدون نقص 3 ساعات — الوقت كما هو من الـ API
        const cleanTime = (m.kickoffTime || "").trim();

        // القنوات من الـ API
        const rawChannelNames: string[] = (m.matchChannels || [])
          .map((ch: any) => (ch?.name ? String(ch.name).trim() : ""))
          .filter(Boolean);

        const { channels: cleanChannels, missing } =
          processChannelsWithFrequencies(rawChannelNames, freqDict);

        // جمع القنوات المفقودة (بدون تكرار)
        for (const miss of missing) {
          if (!missingSeen.has(miss.toLowerCase())) {
            missingSeen.add(miss.toLowerCase());
            allMissingChannels.push(miss);
          }
        }

        // المباريات بدون قنوات بعد الفلترة → لا تُضاف (مثل stream)
        if (cleanChannels.length === 0) {
          continue;
        }

        matchesData.push({
          tournament: tournamentName,
          match: matchName,
          homeEn: homeEn,
          awayEn: awayEn,
          homeArRaw: homeAr,
          awayArRaw: awayAr,
          time: cleanTime,
          channels: cleanChannels,
          country1En: "",
          country2En: "",
        });
      }
    }

    console.log(`📊 عدد المباريات المستخرجة لليوم (بعد فلترة القنوات): ${matchesData.length}`);
    console.log(`📡 عدد القنوات بدون تردد: ${allMissingChannels.length}`);

    // رفع القنوات المفقودة إلى GitHub
    if (allMissingChannels.length > 0 && GITHUB_TOKEN) {
      await uploadMissingFrequenciesToGitHub(
        "winmissfrequencies.txt",
        allMissingChannels,
        GITHUB_TOKEN,
        repoConfig,
      );
    }

    // 1. تجهيز القواميس الأساسية (الترجمة والكلمات المفقودة)
    const teamsDict = await getTeamsDict(REPO_OWNER, REPO_NAME, SECRET_KEY!);
    const cleanDict: Record<string, any> = {};
    for (const key in teamsDict) {
      cleanDict[cleanKeyForDict(key)] = teamsDict[key];
    }

    const oldMissingDict = await getMissingDict(REPO_OWNER, REPO_NAME);
    const cleanMissingDict: Record<string, any> = {};
    for (const key in oldMissingDict) {
      cleanMissingDict[cleanKeyForDict(key)] = oldMissingDict[key];
    }

    const missingKeysSet = new Set<string>();
    for (const m of matchesData) {
      const processedTourn = processTournamentName(m.tournament);
      if (
        !findInDict(processedTourn, cleanDict, "ar") &&
        !findInDict(processedTourn, cleanMissingDict, "ar")
      ) {
        missingKeysSet.add(processedTourn);
      }
      let standardizedMatch = m.match.replace(/\s+vs\s+/gi, " v ").replace(
        /\s+v\s+/gi,
        " v ",
      );
      if (standardizedMatch.includes(" v ")) {
        const teamsArray = standardizedMatch.split(" v ");
        for (const t of teamsArray) {
          if (
            !findInDict(t, cleanDict, "ar") &&
            !findInDict(t, cleanMissingDict, "ar")
          ) {
            missingKeysSet.add(removeAgeSuffix(t.trim()));
          }
        }
      } else {
        if (
          !findInDict(standardizedMatch, cleanDict, "ar") &&
          !findInDict(standardizedMatch, cleanMissingDict, "ar")
        ) {
          missingKeysSet.add(removeAgeSuffix(standardizedMatch.trim()));
        }
      }
    }

    const missingTextsArray = Array.from(missingKeysSet);
    if (missingTextsArray.length > 0) {
      const aiResults = await translateBatchWithAI(missingTextsArray);
      const newlyAddedDict: Record<string, any> = {};
      let hasNewTranslations = false;
      for (const key in aiResults) {
        const item = aiResults[key];
        if (item && item.ar && item.en) {
          const cleanedKey = cleanKeyForDict(key);
          newlyAddedDict[cleanedKey] = {
            en: cleanUnicodeTags(item.en),
            ar: cleanUnicodeTags(item.ar),
          };
          hasNewTranslations = true;
        }
      }
      const mergedMissingDict = { ...newlyAddedDict, ...cleanMissingDict };
      Object.assign(cleanMissingDict, mergedMissingDict);
      if (hasNewTranslations && GITHUB_TOKEN) {
        await uploadMissingDictToGitHub(
          MISSING_FILE_PATH,
          mergedMissingDict,
          GITHUB_TOKEN,
          repoConfig,
        );
      }
    }

    // 2. تجهيز الأندية القارية للحصول على الاسم الإنجليزي القياسي
    const clubContinentalMatchesToFetch: {
      teamEn: string;
      teamAr: string;
      tournament: string;
      countryHint?: string;
    }[] = [];

    for (const m of matchesData) {
      const tournamentEn = processTournamentName(m.tournament);
      const isNational = isNationalTournament(tournamentEn);
      const tournamentLowerCheck = tournamentEn.toLowerCase();
      const isClubContinental = !isNational &&
        (tournamentLowerCheck.includes("champions league") ||
          tournamentLowerCheck.includes("europa") ||
          tournamentLowerCheck.includes("confederation cup") ||
          tournamentLowerCheck.includes("conference") ||
          tournamentLowerCheck.includes("caf") ||
          tournamentLowerCheck.includes("afc") ||
          tournamentLowerCheck.includes("club world cup") ||
          tournamentLowerCheck.includes("intercontinental") ||
          tournamentLowerCheck.includes("friendly club") ||
          tournamentLowerCheck.includes("sudamericana") ||
          tournamentLowerCheck.includes("libertadores") ||
          tournamentLowerCheck.includes("أبطال") ||
          tournamentLowerCheck.includes("كونفدرالية") ||
          tournamentLowerCheck.includes("دوري أبطال"));

      if (isClubContinental && m.match.includes(" v ")) {
        const teamsEn = m.match.split(" v ").map((t: string) =>
          removeAgeSuffix(t.trim())
        );
        const team1Raw = teamsEn[0];
        const team2Raw = teamsEn[1];

        const team1EnFixed = findInDict(team1Raw, cleanDict, "en") ||
          findInDict(team1Raw, cleanMissingDict, "en") ||
          team1Raw;

        const team2EnFixed = findInDict(team2Raw, cleanDict, "en") ||
          findInDict(team2Raw, cleanMissingDict, "en") ||
          team2Raw;

        const homeArClean = cleanArabicClubPrefixes(m.homeArRaw);
        const awayArClean = cleanArabicClubPrefixes(m.awayArRaw);

        clubContinentalMatchesToFetch.push({
          teamEn: team1EnFixed,
          teamAr: homeArClean,
          tournament: tournamentEn,
          countryHint: m.country1En || "",
        });
        clubContinentalMatchesToFetch.push({
          teamEn: team2EnFixed,
          teamAr: awayArClean,
          tournament: tournamentEn,
          countryHint: m.country2En || "",
        });
      }
    }

    // 3. جلب القاموس والبحث بالمفتاح فقط
    const countriesDict = await getCountriesDict(REPO_OWNER, REPO_NAME);

    const teamsToFetchFromAI: typeof clubContinentalMatchesToFetch = [];
    const resolvedTeamCountries: Record<
      string,
      { countryEn: string; countryAr: string }
    > = {};

    const findCountryEntry = (teamEn: string): any | null => {
      const baseKey = cleanKeyForDict(teamEn);
      if (!baseKey) return null;

      if (countriesDict[baseKey]) return countriesDict[baseKey];

      const withoutSuffix = baseKey
        .replace(/\s+(fc|sc|cf|ac|afc|caf)\b/g, "")
        .trim();
      if (withoutSuffix && countriesDict[withoutSuffix]) {
        return countriesDict[withoutSuffix];
      }

      const withFc = `${baseKey} fc`;
      if (countriesDict[withFc]) return countriesDict[withFc];

      if (baseKey.length <= 6) {
        for (const k of Object.keys(countriesDict)) {
          if (
            k === baseKey || k.startsWith(baseKey + " ") ||
            k.endsWith(" " + baseKey)
          ) {
            return countriesDict[k];
          }
        }
      }
      return null;
    };

    for (const item of clubContinentalMatchesToFetch) {
      const entry = findCountryEntry(item.teamEn);

      if (entry) {
        let countryEn =
          (entry.countryen || entry.countryEn || entry.COUNTRYEN || "").trim();
        let countryAr =
          (entry.countryar || entry.countryAr || entry.COUNTRYAR || "").trim();

        const invalid = [
          "africa",
          "asia",
          "europe",
          "south america",
          "north america",
          "oceania",
          "middle east",
          "caf",
          "afc",
        ];
        if (invalid.includes(countryEn.toLowerCase())) {
          countryEn = "";
          countryAr = "";
        }

        if (countryEn) {
          console.log(
            `✅ تم العثور على الفريق "${item.teamEn}" في arcountries.json بنجاح! → ${countryEn}`,
          );
          const countryObj = { countryEn, countryAr };
          resolvedTeamCountries[item.teamEn] = countryObj;
          const cleanEn = cleanKeyForDict(item.teamEn);
          if (cleanEn && cleanEn !== item.teamEn) {
            resolvedTeamCountries[cleanEn] = countryObj;
          }
          if (item.teamAr) {
            const cleanAr = cleanKeyForDict(item.teamAr);
            if (cleanAr) resolvedTeamCountries[cleanAr] = countryObj;
          }
        } else {
          console.log(
            `ℹ️ الفريق "${item.teamEn}" موجود لكن الدولة غير صالحة، سيتم إرساله للذكاء الاصطناعي.`,
          );
          teamsToFetchFromAI.push(item);
        }
      } else {
        console.log(
          `ℹ️ الفريق "${item.teamEn}" غير موجود في arcountries.json، سيتم إرساله للذكاء الاصطناعي.`,
        );
        teamsToFetchFromAI.push(item);
      }
    }

    let aiFetchedTeamCountries: Record<
      string,
      { countryEn: string; countryAr: string }
    > = {};

    if (teamsToFetchFromAI.length > 0) {
      aiFetchedTeamCountries = await fetchTeamCountriesWithAI(
        teamsToFetchFromAI,
      );

      let hasNewCountries = false;
      const newlyAddedCountries: Record<string, any> = {};

      for (const teamEnKey in aiFetchedTeamCountries) {
        const info = aiFetchedTeamCountries[teamEnKey];
        if (!info.countryEn || !info.countryEn.trim()) {
          console.log(
            `⚠️ تخطي إضافة "${teamEnKey}" لأن الدولة رجعت فارغة من الـ AI`,
          );
          continue;
        }
        const cleanKey = cleanKeyForDict(teamEnKey);
        const originalItem = teamsToFetchFromAI.find(
          (t) => t.teamEn === teamEnKey,
        );

        newlyAddedCountries[cleanKey] = {
          en: teamEnKey,
          ar: originalItem?.teamAr || teamEnKey,
          countryen: info.countryEn,
          countryar: info.countryAr,
        };
        hasNewCountries = true;

        const countryObj = {
          countryEn: info.countryEn,
          countryAr: info.countryAr,
        };
        aiFetchedTeamCountries[teamEnKey] = countryObj;
        if (cleanKey && cleanKey !== teamEnKey) {
          aiFetchedTeamCountries[cleanKey] = countryObj;
        }
        if (originalItem?.teamAr) {
          const cleanAr = cleanKeyForDict(originalItem.teamAr);
          if (cleanAr) aiFetchedTeamCountries[cleanAr] = countryObj;
        }
      }

      if (hasNewCountries && GITHUB_TOKEN) {
        const mergedCountries = { ...newlyAddedCountries, ...countriesDict };
        await uploadCountriesDictToGitHub(
          COUNTRIES_FILE_PATH,
          mergedCountries,
          GITHUB_TOKEN,
          repoConfig,
        );
        console.log(
          "🌍 تم تحديث ورفع ملف arcountries.json بالإضافات الجديدة في أعلى القاموس بنجاح.",
        );
      }

      const failedCountryTeams: Record<string, any> = {};
      for (const item of teamsToFetchFromAI) {
        const result = aiFetchedTeamCountries[item.teamEn] ||
          aiFetchedTeamCountries[cleanKeyForDict(item.teamEn)];

        const hasValidCountry = result && result.countryEn &&
          result.countryEn.trim() &&
          !["africa", "asia", "europe", "unknown", "غير معروف"].includes(
            result.countryEn.toLowerCase().trim(),
          );

        if (!hasValidCountry) {
          const key = cleanKeyForDict(item.teamEn) || item.teamEn.toLowerCase();
          failedCountryTeams[key] = {
            en: item.teamEn,
            ar: item.teamAr || "",
            countryEn: "",
            countryAr: "",
          };
        }
      }

      if (Object.keys(failedCountryTeams).length > 0 && GITHUB_TOKEN) {
        let oldFailed: Record<string, any> = {};
        try {
          const oldRes = await fetch(
            `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/main/missing_arcountries.json`,
          );
          if (oldRes.ok) {
            oldFailed = await oldRes.json() || {};
          }
        } catch (_) {}

        const cleanedOld: Record<string, any> = {};
        for (const k in oldFailed) {
          const entry = oldFailed[k];
          if (
            entry && typeof entry === "object" && (entry.en || entry.ar) &&
            !entry.teamEn && !entry.note
          ) {
            cleanedOld[k] = {
              en: entry.en || "",
              ar: entry.ar || "",
              countryEn: entry.countryEn || entry.countryen || "",
              countryAr: entry.countryAr || entry.countryar || "",
            };
          }
        }

        const mergedFailed = { ...failedCountryTeams, ...cleanedOld };
        await uploadMissingDictToGitHub(
          "missing_arcountries.json",
          mergedFailed,
          GITHUB_TOKEN,
          repoConfig,
        );
        console.log(
          `📋 تم رفع ${
            Object.keys(failedCountryTeams).length
          } فريق قاري بدون دولة إلى missing_arcountries.json`,
        );
      }
    }

    const aiFetchedTeamCountriesFinal = {
      ...resolvedTeamCountries,
      ...aiFetchedTeamCountries,
    };

    const optimizedMatches = [];
    for (const m of matchesData) {
      const rawMatchEn = m.match;
      const tournamentEn = processTournamentName(m.tournament);
      let standardizedMatch = rawMatchEn.replace(/\s+vs\s+/gi, " v ").replace(
        /\s+v\s+/gi,
        " v ",
      );
      let matchEn = "";
      let matchAr = "";

      if (/\bdraw\b/i.test(rawMatchEn)) {
        matchEn = "draw v draw";
        matchAr = "قرعة × قرعة";
      } else if (standardizedMatch.includes(" v ")) {
        const rawTeamsArray = standardizedMatch
          .split(" v ")
          .map((t: string) => removeAgeSuffix(t.trim()));
        const team1Raw = rawTeamsArray[0];
        const team2Raw = rawTeamsArray[1];
        const team1EnFixed = findInDict(team1Raw, cleanDict, "en") ||
          findInDict(team1Raw, cleanMissingDict, "en") ||
          team1Raw;
        const team2EnFixed = findInDict(team2Raw, cleanDict, "en") ||
          findInDict(team2Raw, cleanMissingDict, "en") ||
          team2Raw;
        let team1Ar = findInDict(team1Raw, cleanDict, "ar") ||
          findInDict(team1Raw, cleanMissingDict, "ar") ||
          cleanArabicClubPrefixes(m.homeArRaw) ||
          team1EnFixed;
        let team2Ar = findInDict(team2Raw, cleanDict, "ar") ||
          findInDict(team2Raw, cleanMissingDict, "ar") ||
          cleanArabicClubPrefixes(m.awayArRaw) ||
          team2EnFixed;

        team1Ar = team1Ar.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
        team2Ar = team2Ar.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");

        let isNational = isNationalTournament(tournamentEn);
        if (isNational) {
          matchEn = `${team1EnFixed} v ${team2EnFixed}`;
          matchAr = `${team1Ar} × ${team2Ar}`;
        } else {
          const tournamentLowerCheck = tournamentEn.toLowerCase();
          const isClubContinental =
            tournamentLowerCheck.includes("champions league") ||
            tournamentLowerCheck.includes("confederation cup") ||
            tournamentLowerCheck.includes("europa") ||
            tournamentLowerCheck.includes("conference") ||
            tournamentLowerCheck.includes("caf") ||
            tournamentLowerCheck.includes("afc") ||
            tournamentLowerCheck.includes("club world cup") ||
            tournamentLowerCheck.includes("intercontinental") ||
            tournamentLowerCheck.includes("friendly") ||
            tournamentLowerCheck.includes("sudamericana") ||
            tournamentLowerCheck.includes("libertadores") ||
            tournamentLowerCheck.includes("copa sudamericana") ||
            tournamentLowerCheck.includes("copa libertadores") ||
            tournamentLowerCheck.includes("أبطال") ||
            tournamentLowerCheck.includes("كونفدرالية");

          if (isClubContinental) {
            const lookupCountry = (
              enFixed: string,
              enRaw: string,
              arName: string,
            ) => {
              const keysToTry = [
                enFixed,
                enRaw,
                cleanKeyForDict(enFixed),
                cleanKeyForDict(enRaw),
                cleanKeyForDict(arName),
                arName,
              ].filter(Boolean);

              for (const k of keysToTry) {
                const found = aiFetchedTeamCountriesFinal[k];
                if (found && found.countryEn) return found;
              }
              return null;
            };

            const team1AiCountry = lookupCountry(
              team1EnFixed,
              team1Raw,
              team1Ar,
            );
            const team2AiCountry = lookupCountry(
              team2EnFixed,
              team2Raw,
              team2Ar,
            );

            const invalidCountryNames = [
              "africa",
              "asia",
              "europe",
              "south america",
              "north america",
              "oceania",
              "middle east",
              "caf",
              "afc",
              "uefa",
              "conmebol",
              "concacaf",
              "ofc",
            ];

            const sanitizeCountry = (
              en: string,
              ar: string,
            ): { en: string; ar: string } => {
              const enClean = (en || "").trim();
              const arClean = (ar || "").trim();
              if (
                !enClean || invalidCountryNames.includes(enClean.toLowerCase())
              ) {
                return { en: "", ar: "" };
              }
              return {
                en: enClean,
                ar: arClean.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات")
                  .trim(),
              };
            };

            let team1CountryEn = "";
            let team1CountryAr = "";
            let team2CountryEn = "";
            let team2CountryAr = "";

            if (team1AiCountry) {
              const cleaned = sanitizeCountry(
                team1AiCountry.countryEn,
                team1AiCountry.countryAr,
              );
              team1CountryEn = cleaned.en;
              team1CountryAr = cleaned.ar;
            }
            if (team2AiCountry) {
              const cleaned = sanitizeCountry(
                team2AiCountry.countryEn,
                team2AiCountry.countryAr,
              );
              team2CountryEn = cleaned.en;
              team2CountryAr = cleaned.ar;
            }

            const cleanStr = (str: string) => str.trim().toLowerCase();
            const team1EnClean = cleanStr(team1EnFixed);
            const team2EnClean = cleanStr(team2EnFixed);
            const country1EnClean = cleanStr(team1CountryEn);
            const country2EnClean = cleanStr(team2CountryEn);
            const team1ArClean = cleanStr(team1Ar);
            const team2ArClean = cleanStr(team2Ar);
            const country1ArClean = cleanStr(team1CountryAr);
            const country2ArClean = cleanStr(team2CountryAr);

            const isTeam1SameAsCountryEn = country1EnClean !== "" &&
              team1EnClean === country1EnClean;
            const isTeam2SameAsCountryEn = country2EnClean !== "" &&
              team2EnClean === country2EnClean;
            const isTeam1SameAsCountryAr = country1ArClean !== "" &&
              team1ArClean === country1ArClean;
            const isTeam2SameAsCountryAr = country2ArClean !== "" &&
              team2ArClean === country2ArClean;

            const p1En = isTeam1SameAsCountryEn || !team1CountryEn
              ? team1EnFixed
              : `${team1EnFixed} (${team1CountryEn})`;
            const p2En = isTeam2SameAsCountryEn || !team2CountryEn
              ? team2EnFixed
              : `${team2EnFixed} (${team2CountryEn})`;
            matchEn = `${p1En} v ${p2En}`;

            const p1Ar = isTeam1SameAsCountryAr || !team1CountryAr
              ? team1Ar
              : `${team1Ar} (${team1CountryAr})`;
            const p2Ar = isTeam2SameAsCountryAr || !team2CountryAr
              ? team2Ar
              : `${team2Ar} (${team2CountryAr})`;
            matchAr = `${p1Ar} × ${p2Ar}`;
          } else {
            matchEn = `${team1EnFixed} v ${team2EnFixed}`;
            matchAr = `${team1Ar} × ${team2Ar}`;
          }
        }
      } else {
        const rawSingle = removeAgeSuffix(standardizedMatch.trim());
        const singleEnFixed = findInDict(rawSingle, cleanDict, "en") ||
          findInDict(rawSingle, cleanMissingDict, "en") ||
          rawSingle;
        let teamAr = findInDict(rawSingle, cleanDict, "ar") ||
          findInDict(rawSingle, cleanMissingDict, "ar") ||
          singleEnFixed;
        teamAr = teamAr.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
        matchEn = singleEnFixed;
        matchAr = teamAr;
      }

      const tournamentEnFixed = findInDict(tournamentEn, cleanDict, "en") ||
        findInDict(tournamentEn, cleanMissingDict, "en") ||
        tournamentEn;
      let tournamentAr = findInDict(tournamentEn, cleanDict, "ar") ||
        findInDict(tournamentEn, cleanMissingDict, "ar") ||
        tournamentEnFixed;

      tournamentAr = tournamentAr.replace(
        /الإمارات\s+العربية\s+المتحدة/g,
        "الإمارات",
      );

      const pureTournamentEn = cleanUnicodeTags(tournamentEnFixed)
        .replace(/^[\p{Extended_Pictographic}\s]+/gu, "")
        .trim();
      const pureTournamentAr = cleanUnicodeTags(tournamentAr)
        .replace(/^[\p{Extended_Pictographic}\s]+/gu, "")
        .trim();
      const prefix = getTournamentPrefix(pureTournamentEn);

      optimizedMatches.push({
        tournamentEn: `${prefix}${pureTournamentEn}`,
        tournamentAr: `${prefix}${pureTournamentAr}`,
        matchEn: cleanUnicodeTags(removeAgeSuffix(matchEn.trim())),
        matchAr: cleanUnicodeTags(removeAgeSuffix(matchAr.trim())),
        time: m.time,
        channels: m.channels,
      });
    }

    const filteredMatches = [];
    for (let i = 0; i < optimizedMatches.length; i++) {
      const currentMatch = optimizedMatches[i];

      if (i > 0) {
        const prevMatch = optimizedMatches[i - 1];

        if (prevMatch.tournamentEn === currentMatch.tournamentEn) {
          const prevMins = timeToMinutes(prevMatch.time);
          const currMins = timeToMinutes(currentMatch.time);

          if (currMins !== -1 && prevMins !== -1 && currMins < prevMins - 30) {
            filteredMatches.pop();
          }
        }
      }

      filteredMatches.push(currentMatch);
    }

    filteredMatches.sort(
      (a, b) =>
        getTournamentPriority(a.tournamentEn) -
        getTournamentPriority(b.tournamentEn),
    );

    const data = { matches: filteredMatches };

    if (filteredMatches.length === 0) {
      console.log("ℹ️ لا توجد مباريات لليوم، تم تخطي عملية الرفع والتحديث.");
      return;
    }

    await uploadToMultipleCloudflare(KEY_NAME, data, SECRET_KEY!, cfConfigs);

    await uploadEncryptedToGitHub(
      ENCRYPTED_FILE_PATH,
      data,
      GITHUB_TOKEN!,
      SECRET_KEY!,
      repoConfig,
    );

    await uploadPlainDataToGitHub(
      PLAIN_FILE_PATH,
      data,
      GITHUB_TOKEN!,
      repoConfig,
    );

    const WORKERS_LIST = [
      Deno.env.get("MATCHAT4") || "",
      Deno.env.get("MATCHAT5") || "",
      Deno.env.get("MATCHAT7") || "",
      Deno.env.get("MATCHAT8") || "",
    ].filter(Boolean);

    const PURGE_SECRET = Deno.env.get("PURGE_SECRET") || "";

    await purgeAndWarmAllWorkers(WORKERS_LIST, PURGE_SECRET);

    console.log("🏆 اكتملت جميع العمليات وتم تسخين الكاش للجميع!");
  } catch (error) {
    console.error("❌ خطأ عام بالسيرفر:", error);
    // في GitHub Actions نخرج بكود خطأ واضح
    Deno.exit(1);
  }
}

// نقطة الدخول لـ GitHub Actions / Deno
if (import.meta.main) {
  await main();
}

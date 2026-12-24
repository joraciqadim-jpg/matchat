// scripts/natijat.ts

// ====== إعدادات والثوابت ======

const REPO_OWNER = "joraciqadim-jpg";
const REPO_NAME = "matchat";
const BRANCH = "main";

const WIN_FREQUENCIES_URL =
  `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${BRANCH}/winfrequencies.json`;
const WIN_MISSING_FREQ_PATH = "winmissfreqencies.json";

const GROQ_MODEL = Deno.env.get("GROQ_MODEL") || "llama-3.3-70b-versatile";

const allowedLeagueIds = new Set([
  7, 8, 9, 11, 13, 17, 20, 25, 28, 35, 37, 57, 59, 61, 63, 72, 73, 75, 78, 89,
  95, 98, 102, 111, 113, 117, 119, 122, 129, 131, 141, 147, 150, 153, 167, 171,
  389, 408, 549, 553, 554, 557, 558, 559, 560, 564, 565, 568, 570, 572, 573,
  618, 623, 624, 627, 639, 649, 5420, 5447, 5473, 5474, 5475, 5478, 5479, 5480,
  5501, 5502, 5505, 5524, 5558, 5599, 5635, 5651, 5828, 5831, 5832, 5836, 6005,
  6143, 6164, 6165, 6166, 6172, 6242, 6344, 6346, 6798, 6822, 6904, 7016, 7181,
  7184, 7203, 7270, 7600, 7653, 7685,
]);

// ====== التواريخ الديناميكية ======

function resolveTargetDate(overrideDate?: string): Date {
  if (overrideDate && overrideDate.trim()) {
    const raw = overrideDate.trim();
    const digits = raw.replaceAll("-", "").replaceAll("/", "");
    if (/^\d{8}$/.test(digits)) {
      if (raw.includes("/")) {
        const dd = Number(digits.slice(0, 2));
        const mm = Number(digits.slice(2, 4)) - 1;
        const yyyy = Number(digits.slice(4, 8));
        return new Date(Date.UTC(yyyy, mm, dd, 0, 0, 0));
      }
      const yyyy = Number(digits.slice(0, 4));
      const mm = Number(digits.slice(4, 6)) - 1;
      const dd = Number(digits.slice(6, 8));
      return new Date(Date.UTC(yyyy, mm, dd, 0, 0, 0));
    }
  }
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0),
  );
}

function formatDateDDMMYYYY(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = date.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function buildWinWinApiUrl(dateUtcStart: Date): string {
  const end = new Date(dateUtcStart.getTime() + 24 * 60 * 60 * 1000);
  const y = dateUtcStart.getUTCFullYear();
  const m = String(dateUtcStart.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dateUtcStart.getUTCDate()).padStart(2, "0");

  const params = new URLSearchParams({
    path: "/matches",
    v: "01",
    date: `${y}${m}${d}`,
    from: dateUtcStart.toISOString().replace(".000Z", "Z"),
    to: end.toISOString().replace(".000Z", "Z"),
  });
  return `https://www.winwin.com/api/component_data/match_landing_section/82053?${params.toString()}`;
}

// ====== تنظيف النصوص والأقواس ======

function cleanUnicodeTags(text: string): string {
  if (!text) return "";
  return text
    .replace(/U\+[0-9A-Fa-f]{4,5}/gi, "")
    .replace(/[\u{E0000}-\u{E007F}\u{1F1E6}-\u{1F1FF}\u{FE0F}]/gu, "")
    .replace(/[\uE000-\uF8FF]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDE4F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// إزالة رموز الأقواس فقط مع الإبقاء على ما بداخلها
function stripParentheses(name: string): string {
  if (!name) return "";
  return cleanUnicodeTags(name)
    .replace(/[()[\]{}（）【】〈〉《》]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeChannelKey(name: string): string {
  return stripParentheses(name).toLowerCase().replace(/\s+/g, " ").trim();
}

function normalizePairKey(a: string, b: string): string {
  const clean = (s: string) =>
    cleanUnicodeTags(s)
      .toLowerCase()
      .replace(/\([^)]*\)/g, "")
      .replace(/\b(fc|sc|cf|fk|as|ac|club)\b/gi, "")
      .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  const x = clean(a);
  const y = clean(b);
  if (!x || !y) return "";
  return [x, y].sort().join("::");
}

function containsIsrael(text: string | null | undefined): boolean {
  if (!text) return false;
  const lower = String(text).toLowerCase();
  return lower.includes("israel") || String(text).includes("إسرائيل");
}

function formatTimeToHHMM(input: any): string {
  if (!input) return "";
  if (typeof input === "string" && /^\d{2}:\d{2}$/.test(input.trim())) {
    return input.trim();
  }
  try {
    const date = new Date(input);
    if (isNaN(date.getTime())) return String(input).trim();
    const hh = date.getUTCHours().toString().padStart(2, "0");
    const mm = date.getUTCMinutes().toString().padStart(2, "0");
    return `${hh}:${mm}`;
  } catch {
    return String(input).trim();
  }
}

function removeAgeSuffix(text: string): string {
  if (!text) return "";
  const isTournament =
    /(كأس|دوري|تصفيات|بطولة|دوري أبطال|السوبر|كاس|الدوري|Cup|League|Championship)/i
      .test(text);
  if (isTournament) {
    return text.replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").trim();
  }
  return text
    .replace(/\s*(تحت|U)\s*\d+\s*(سنة|عاما)?/gi, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function removeTeamSuffix(text: string): string {
  if (!text) return "";
  return text
    .replace(/\b(FC|SC|CF|FK|AS|AC|Club|S\.C\.|F\.C\.)\b/gi, "")
    .replace(/[\u200B-\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatTournamentForAI(tournamentName: string): string {
  if (!tournamentName) return "";
  const countryToAdjective: Record<string, string> = {
    "England": "English", "Spain": "Spanish", "Italy": "Italian",
    "Germany": "German", "France": "French", "Morocco": "Moroccan",
    "Saudi Arabia": "Saudi", "Egypt": "Egyptian", "Brazil": "Brazilian",
    "Argentina": "Argentinean", "Portugal": "Portuguese", "Netherlands": "Dutch",
    "Belgium": "Belgian", "Turkey": "Turkish", "Algeria": "Algerian",
    "Tunisia": "Tunisian", "UAE": "Emirates", "Qatar": "Qatari",
    "Iraq": "Iraqi", "Jordan": "Jordanian", "Bahrain": "Bahraini",
    "Oman": "Omani", "Kuwait": "Kuwaiti", "Lebanon": "Lebanese",
    "Libya": "Libyan", "Syria": "Syrian", "China": "Chinese",
    "Japan": "Japanese", "South Korea": "South Korean",
  };

  let formatted = tournamentName;
  for (const [country, adj] of Object.entries(countryToAdjective)) {
    if (formatted.startsWith(country + " ")) {
      formatted = `${adj} ${formatted.slice(country.length).trim()}`;
      break;
    }
  }
  return formatted;
}

function cleanSourceText(text: string): string {
  return removeAgeSuffix(text);
}

function cleanKeyForDict(text: string): string {
  if (!text) return "";
  return removeAgeSuffix(cleanUnicodeTags(text))
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function getSmartStatusLabel(
  item: any,
): { statusLabel: string; isLive: boolean; isScheduled: boolean } {
  const statusText = String(item.statusText || "").toLowerCase();
  const shortStatusText = String(item.shortStatusText || "").toLowerCase();
  const gameTimeDisplay = String(item.gameTimeDisplay || "").trim();
  const gameTime = Number(item.gameTime || 0);
  const justEnded = item.justEnded === true;

  const isScheduled =
    statusText.includes("scheduled") ||
    statusText.includes("not started") ||
    statusText === "";

  if (isScheduled && gameTime === 0 && !gameTimeDisplay && !statusText.includes("half")) {
    return { statusLabel: "scheduled", isLive: false, isScheduled: true };
  }
  if (statusText === "ended" || statusText === "ft" || shortStatusText === "ft" || justEnded) {
    return { statusLabel: "done", isLive: false, isScheduled: false };
  }
  const isHalftime =
    statusText.includes("halftime") || statusText.includes("half-time") ||
    statusText.includes("بين الشوطين") || shortStatusText.includes("ht") ||
    gameTimeDisplay.toLowerCase() === "ht";
  if (isHalftime) {
    return { statusLabel: "Halftime", isLive: true, isScheduled: false };
  }
  const hasLiveIndicators =
    gameTime > 0 || Boolean(gameTimeDisplay) || statusText.includes("half") ||
    shortStatusText.includes("half") || shortStatusText.includes("ht") ||
    statusText.includes("1st") || statusText.includes("2nd") ||
    shortStatusText.includes("1st") || shortStatusText.includes("2nd");
  if (hasLiveIndicators) {
    if (gameTimeDisplay) return { statusLabel: gameTimeDisplay, isLive: true, isScheduled: false };
    if (gameTime > 0) return { statusLabel: `${gameTime}'`, isLive: true, isScheduled: false };
    return { statusLabel: statusText || "Live", isLive: true, isScheduled: false };
  }
  return { statusLabel: statusText || "upcoming", isLive: false, isScheduled: true };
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
  if (nC.includes("french super cup") || nC.includes("trophée des champions")) return 21;
  if (nC.includes("english league one")) return 22;
  return 100;
}

function getTournamentPrefix(inputName: string): string {
  if (!inputName) return "🏁 ";
  const name = cleanUnicodeTags(inputName).toLowerCase().trim();
  if (
    name.includes("world cup") || name.includes("champions league") ||
    name.includes("uefa youth league") || name.includes("uefa european") ||
    name.includes("uefa nations league") || name.includes("europa league") ||
    name.includes("conference league") || name.includes("intercontinental") ||
    name.includes("euro ") || name.includes("afcon") || name.includes("copa america") ||
    name.includes("sudamericana") || name.includes("libertadores") ||
    name.includes("caf") || name.includes("afc")
  ) return "🛡️ ";
  if (name.includes("cup") || name.includes("pokal") || name.includes("coppa") || name.includes("copa")) {
    return "🏆 ";
  }
  if (name.includes("friendly") || name.includes("friendlies")) return "✨ ";
  const flags: Record<string, string> = {
    "algerian ": "🇩🇿 ", "austrian ": "🇦🇹 ", "russian ": "🇷🇺 ", "argentinean ": "🇦🇷 ",
    "bahraini ": "🇧🇭 ", "belgian ": "🇧🇪 ", "brazilian ": "🇧🇷 ", "canadian ": "🇨🇦 ",
    "chinese ": "🇨🇳 ", "croatian ": "🇭🇷 ", "czech ": "🇨🇿 ", "danish ": "🇩🇰 ",
    "dutch ": "🇳🇱 ", "egyptian ": "🇪🇬 ", "emirates ": "🇦🇪 ", "english ": "🇬🇧 ",
    "finnish ": "🇫🇮 ", "french ": "🇫🇷 ", "german ": "🇩🇪 ", "greek ": "🇬🇷 ",
    "indian ": "🇮🇳 ", "iraqi ": "🇮🇶 ", "irish ": "🇮🇪 ", "italian ": "🇮🇹 ",
    "japanese ": "🇯🇵 ", "jordanian ": "🇯🇴 ", "kuwaiti ": "🇰🇼 ", "lebanese ": "🇱🇧 ",
    "libyan ": "🇱🇾 ", "major league soccer": "🇺🇸 ", "moroccan ": "🇲🇦 ",
    "mexican ": "🇲🇽 ", "norwegian ": "🇳🇴 ", "omani ": "🇴🇲 ", "polish ": "🇵🇱 ",
    "portuguese ": "🇵🇹 ", "qatari ": "🇶🇦 ", "romanian ": "🇷🇴 ", "saudi ": "🇸🇦 ",
    "scottish ": "🏴󠁧󠁢󠁳󠁣󠁴󠁿 ", "south korean ": "🇰🇷 ", "spanish ": "🇪🇸 ",
    "swiss ": "🇨🇭 ", "syrian ": "🇸🇾 ", "swedish ": "🇸🇪 ", "ukrainian ": "🇺🇦 ",
    "tunisian ": "🇹🇳 ", "turkish ": "🇹🇷 ",
  };
  for (const key in flags) {
    if (name.includes(key)) return flags[key];
  }
  return "🏁 ";
}

function findInDict(rawName: string, dict: Record<string, any>, field: "ar" | "en"): string | null {
  if (!rawName || !dict) return null;
  const targetKey = cleanKeyForDict(rawName);
  if (!targetKey) return null;
  const entry = dict[targetKey] || dict[targetKey.trim()] || dict[rawName];
  if (!entry) return null;
  if (typeof entry === "object") return entry[field] || entry.ar || entry.en || null;
  return typeof entry === "string" ? entry : null;
}

// ====== تشفير وفك تشفير ======

async function encryptData(text: string, secretKeyStr: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const keyHash = await crypto.subtle.digest("SHA-256", encoder.encode(secretKeyStr));
  const cryptoKey = await crypto.subtle.importKey("raw", keyHash, { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, data);
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(encrypted), iv.length);
  return btoa(String.fromCharCode(...combined));
}

async function decryptData(encryptedB64: string, secretKeyStr: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest("SHA-256", encoder.encode(secretKeyStr));
  const cryptoKey = await crypto.subtle.importKey("raw", keyHash, { name: "AES-GCM" }, false, ["decrypt"]);
  const binaryString = atob(encryptedB64);
  const combined = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) combined[i] = binaryString.charCodeAt(i);
  const iv = combined.slice(0, 12);
  const encrypted = combined.slice(12);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, cryptoKey, encrypted);
  return new TextDecoder().decode(decrypted);
}

// ====== دوال الرفع المأخوذة من السكريبت الثاني ======

async function purgeAndWarmAllWorkers(workerUrls: string[], purgeSecret: string) {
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
    } catch {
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
        console.log(`🚀 [Cloudflare #${index + 1}] تم تحديث المفتاح المشفر بنجاح!`);
      }
    } catch (err: any) {
      console.error(`💥 [Cloudflare #${index + 1}] خطأ أثناء الرفع:`, err.message);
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

  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  let sha = "";
  try {
    const getRes = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "Mozilla/5.0" },
    });
    if (getRes.ok) {
      const oldData = await getRes.json();
      sha = oldData.sha;
    }
  } catch {}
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
    console.error(`❌ فشل رفع GitHub: ${await response.text()}`);
  }
}

async function uploadPlainDataToGitHub(
  filePath: string,
  data: any,
  token: string,
  repo: any,
) {
  const jsonString = JSON.stringify(data, null, 2);
  const base64Content = btoa(unescape(encodeURIComponent(jsonString)));
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  let sha = "";
  try {
    const getRes = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "Mozilla/5.0" },
    });
    if (getRes.ok) {
      const oldData = await getRes.json();
      sha = oldData.sha;
    }
  } catch {}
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
    console.error(`💥 [GitHub] فشل رفع الملف: ${await response.text()}`);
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
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  let sha = "";
  try {
    const getRes = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "Mozilla/5.0" },
    });
    if (getRes.ok) {
      const oldData = await getRes.json();
      sha = oldData.sha;
    }
  } catch {}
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
    console.log(`📋 [GitHub] تم تحديث ملف المفقودات (${filePath}) بنجاح!`);
  } else {
    console.error(`💥 [GitHub] فشل تحديث ملف المفقودات (${filePath}): ${await response.text()}`);
  }
}

async function uploadCountriesDictToGitHub(
  filePath: string,
  data: Record<string, any>,
  token: string,
  repo: any,
) {
  const jsonString = JSON.stringify(data, null, 2);
  const base64Content = btoa(unescape(encodeURIComponent(jsonString)));
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  let sha = "";
  try {
    const getRes = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "Mozilla/5.0" },
    });
    if (getRes.ok) {
      const oldData = await getRes.json();
      sha = oldData.sha;
    }
  } catch {}
  const response = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: "🌍 تحديث وتوسيع قاموس الدول (countries365.json)",
      content: base64Content,
      sha: sha || undefined,
    }),
  });
  if (response.ok) {
    console.log(`🌍 [GitHub] تم تحديث ملف الدول (${filePath}) بنجاح!`);
  } else {
    console.error(`💥 [GitHub] فشل تحديث ملف الدول: ${await response.text()}`);
  }
}

// ====== القواميس ======

async function getTeamsDict(secretKey?: string): Promise<Record<string, any>> {
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${BRANCH}/teams_dict365.json`);
    if (res.ok) {
      const jsonData = JSON.parse(await res.text());
      if (jsonData?.data && secretKey) return JSON.parse(await decryptData(jsonData.data, secretKey));
      return jsonData || {};
    }
  } catch {}
  return {};
}

async function getMissingDict(): Promise<Record<string, any>> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${BRANCH}/missing_translations365.json?v=${Date.now()}`,
      { cache: "no-store" },
    );
    if (res.ok) return (await res.json()) || {};
  } catch {}
  return {};
}

async function getCountriesDict(): Promise<Record<string, any>> {
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${BRANCH}/countries365.json`);
    if (res.ok) return (await res.json()) || {};
  } catch {}
  return {};
}

// ====== WinWin القنوات والترددات ======

async function getWinFrequenciesDict(): Promise<Record<string, string>> {
  try {
    const res = await fetch(`${WIN_FREQUENCIES_URL}?v=${Date.now()}`, {
      cache: "no-store",
      headers: { "User-Agent": "GitHub-Actions-Script" },
    });
    if (!res.ok) return {};
    const raw = await res.json();
    const dict: Record<string, string> = {};
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      for (const [k, v] of Object.entries(raw)) {
        const key = normalizeChannelKey(k);
        if (!key) continue;
        if (typeof v === "string") {
          dict[key] = v.replace(/^\[|\]$/g, "").trim();
        } else if (v && typeof v === "object") {
          const freq = (v as any).freq || (v as any).frequency || (v as any).sat || "";
          if (freq) dict[key] = String(freq).replace(/^\[|\]$/g, "").trim();
        }
      }
    }
    return dict;
  } catch {
    return {};
  }
}

async function getWinMissingFreqDict(): Promise<Record<string, string>> {
  try {
    const res = await fetch(
      `https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/${BRANCH}/${WIN_MISSING_FREQ_PATH}?v=${Date.now()}`,
      { cache: "no-store" },
    );
    if (res.status === 404 || !res.ok) return {};
    const parsed = await res.json();
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function extractWinWinMatches(apiJson: any): any[] {
  if (Array.isArray(apiJson)) return apiJson;
  const direct =
    apiJson?.matches || apiJson?.games || apiJson?.data?.matches ||
    apiJson?.data?.games || apiJson?.component_data?.matches;
  if (Array.isArray(direct)) return direct;

  const groups =
    apiJson?.competitions || apiJson?.tournaments ||
    apiJson?.data?.competitions || apiJson?.data?.tournaments || [];
  if (Array.isArray(groups)) {
    const flat: any[] = [];
    for (const g of groups) {
      const items = g?.matches || g?.games || [];
      if (Array.isArray(items)) {
        for (const m of items) {
          flat.push({
            ...m,
            homeEn: m?.home_team_en || m?.homeTeamEn || m?.home?.name_en || "",
            awayEn: m?.away_team_en || m?.awayTeamEn || m?.away?.name_en || "",
            homeAr: m?.home_team_ar || m?.homeTeamAr || m?.home?.name_ar || "",
            awayAr: m?.away_team_ar || m?.awayTeamAr || m?.away?.name_ar || "",
            time: formatTimeToHHMM(
              m?.start_time || m?.startTime || m?.match_time || m?.date_utc || m?.kickoff || m?.time || "",
            ),
          });
        }
      }
    }
    return flat;
  }
  return [];
}

function extractRawChannels(match: any): string[] {
  const candidates =
    match?.channels || match?.tv_channels || match?.broadcasts ||
    match?.broadcasters || match?.tvChannels || [];
  if (!Array.isArray(candidates)) return [];
  const list: string[] = [];
  for (const ch of candidates) {
    if (typeof ch === "string") list.push(ch);
    else if (ch && typeof ch === "object") {
      const name = ch.name || ch.title || ch.channel_name || ch.channelName || "";
      if (name) list.push(String(name));
    }
  }
  return list;
}

async function fetchWinWinChannelsMap(
  dateUtcStart: Date,
  githubToken: string | undefined,
  repoConfig: { OWNER: string; NAME: string },
): Promise<{
  byPairKey: Map<string, { time: string; channels: string[] }>;
  missingAdded: number;
}> {
  const byPairKey = new Map<string, { time: string; channels: string[] }>();
  const apiUrl = buildWinWinApiUrl(dateUtcStart);

  const [apiRes, freqDict, missingDict] = await Promise.all([
    fetch(apiUrl, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } }),
    getWinFrequenciesDict(),
    getWinMissingFreqDict(),
  ]);

  if (!apiRes.ok) {
    console.warn(`⚠️ WinWin API failed: ${apiRes.status}`);
    return { byPairKey, missingAdded: 0 };
  }

  const apiJson = await apiRes.json();
  const rawMatches = extractWinWinMatches(apiJson);

  const updatedMissing: Record<string, string> = { ...missingDict };
  const existingNormKeys = new Set(Object.keys(updatedMissing).map((k) => normalizeChannelKey(k)));
  let missingAdded = 0;

  for (const m of rawMatches) {
    const seenInMatch = new Set<string>();
    const channels: string[] = [];

    for (const rawCh of extractRawChannels(m)) {
      const cleanName = stripParentheses(rawCh);
      const normKey = normalizeChannelKey(cleanName);
      if (!normKey || seenInMatch.has(normKey)) continue;
      seenInMatch.add(normKey);

      const freq = freqDict[normKey];
      if (freq) {
        channels.push(`📺 ${cleanName} [${freq}]`);
      } else {
        channels.push(`📺 ${cleanName}`);
        if (!existingNormKeys.has(normKey)) {
          existingNormKeys.add(normKey);
          updatedMissing[cleanName] = "";
          missingAdded++;
        }
      }
    }

    const pairEn = normalizePairKey(m.homeEn || "", m.awayEn || "");
    const pairAr = normalizePairKey(m.homeAr || "", m.awayAr || "");
    const entry = { time: m.time || "", channels };
    if (pairEn) byPairKey.set(pairEn, entry);
    if (pairAr) byPairKey.set(pairAr, entry);
  }

  if (missingAdded > 0 && githubToken) {
    await uploadMissingDictToGitHub(WIN_MISSING_FREQ_PATH, updatedMissing, githubToken, repoConfig);
  }

  return { byPairKey, missingAdded };
}

// ====== Groq الترجمة والدول ======

async function callGroqJson(systemPrompt: string, userContent: string): Promise<any> {
  const apiKey = Deno.env.get("GROQ_API_KEY");
  if (!apiKey) return {};

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      temperature: 0.0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!res.ok) {
    console.warn(`⚠️ Groq API error: ${res.status} ${await res.text()}`);
    return {};
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || "{}";
  try {
    return JSON.parse(content);
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    return match ? JSON.parse(match[0]) : {};
  }
}

async function translateBatchWithAI(wordsList: string[]): Promise<Record<string, string>> {
  if (wordsList.length === 0 || !Deno.env.get("GROQ_API_KEY")) return {};
  const allTranslations: Record<string, string> = {};
  const systemPrompt =
    `أنت نظام ذكاء اصطناعي متخصص حصرياً في ترجمة أسماء أندية كرة القدم والبطولات من الإنجليزية إلى العربية الفصحى بدقة واحترافية. أرجع النتيجة كـ JSON نقي فقط بالشكل التالي:\n{\n  "English Name": "الاسم بالعربية"\n}`;

  for (let i = 0; i < wordsList.length; i += 40) {
    const chunk = wordsList.slice(i, i + 40);
    const parsed = await callGroqJson(systemPrompt, chunk.join("\n"));
    for (const [k, v] of Object.entries(parsed)) {
      if (v) allTranslations[k.trim()] = String(v).trim();
    }
  }
  return allTranslations;
}

async function fetchTeamCountriesWithAI(clubMatches: any[]) {
  if (!clubMatches?.length || !Deno.env.get("GROQ_API_KEY")) return {};
  const uniqueTeams = Array.from(new Map(clubMatches.map((item) => [item.teamId, item])).values());
  const allResults: Record<string, { countryEn: string; countryAr: string }> = {};
  const systemPrompt =
    `You are a professional football database expert. Identify each team's home country in English and Arabic. Return ONLY valid JSON mapping each exact "teamId" to {"countryEn": "...", "countryAr": "..."}. Never return continents/regions.`;

  const promises = [];
  for (let i = 0; i < uniqueTeams.length; i += 15) {
    const chunk = uniqueTeams.slice(i, i + 15);
    const userContent = JSON.stringify(
      chunk.map((t) => ({ teamId: t.teamId, teamEn: t.teamEn })),
      null,
      2,
    );
    promises.push(
      (async () => {
        const parsed = await callGroqJson(systemPrompt, userContent);
        for (const key in parsed) {
          const val = parsed[key];
          if (val && typeof val === "object") {
            allResults[key] = {
              countryEn: val.countryEn || val.countryen || "",
              countryAr: val.countryAr || val.countryar || "",
            };
          }
        }
      })(),
    );
  }
  await Promise.all(promises);
  return allResults;
}

// ====== التنفيذ الرئيسي ======

async function main() {
  const scriptStartTime = Date.now();
  console.log("🚀 [بدء التنفيذ في GitHub Actions]...");

  const GITHUB_TOKEN = Deno.env.get("GITHUB_TOKEN");
  const REPO_CONFIG = { OWNER: REPO_OWNER, NAME: REPO_NAME };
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

  const targetDateUtc = resolveTargetDate(Deno.env.get("TARGET_DATE"));
  const dateStr365 = formatDateDDMMYYYY(targetDateUtc);
  const compsParam = Array.from(allowedLeagueIds).join(",");

  const apiUrl365 =
    `https://webws.365scores.com/web/games/allscores/?langId=1&timezoneName=UTC&sports=1&onlyMajorGames=false&competitions=${compsParam}&startDate=${dateStr365}&endDate=${dateStr365}`;

  const [res365, winWinData] = await Promise.all([
    fetch(apiUrl365, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } }),
    fetchWinWinChannelsMap(targetDateUtc, GITHUB_TOKEN, REPO_CONFIG),
  ]);

  if (!res365.ok) throw new Error(`365Scores API failed: ${res365.status}`);
  const apiJsonData = await res365.json();

  const competitionsMap = new Map();
  for (const comp of apiJsonData?.competitions || apiJsonData?.data?.competitions || []) {
    competitionsMap.set(comp.id, comp);
  }
  const countriesMap = new Map();
  for (const c of apiJsonData?.countries || apiJsonData?.data?.countries || []) {
    countriesMap.set(c.id, c.name);
  }
  const matchesList = apiJsonData?.games || apiJsonData?.data?.games ||
    (Array.isArray(apiJsonData) ? apiJsonData : []);

  const matchesData: any[] = [];
  for (const match of matchesList) {
    const leagueId = match.competitionId;
    const sportId = match.sportId || match.competition?.sportId;
    if (sportId !== 1 || !allowedLeagueIds.has(Number(leagueId))) continue;

    const compObj = competitionsMap.get(leagueId);
    const countryName = countriesMap.get(compObj?.countryId) || "";
    let rawCompName = match.competitionDisplayName || match.competition?.name || compObj?.name || "";
    if (rawCompName.includes("-")) rawCompName = rawCompName.split("-")[0].trim();

    const combinedTournamentName =
      countryName && !rawCompName.toLowerCase().includes(countryName.toLowerCase())
        ? `${countryName} ${rawCompName}`
        : rawCompName;

    const tournamentEnRaw = cleanSourceText(combinedTournamentName);
    if (!tournamentEnRaw) continue;

    const homeObj = match.homeCompetitor || {};
    const awayObj = match.awayCompetitor || {};
    const homeId = String(homeObj.id || "");
    const awayId = String(awayObj.id || "");
    const homeEnSrc = cleanSourceText(homeObj.name || "");
    const awayEnSrc = cleanSourceText(awayObj.name || "");
    if (!homeEnSrc || !awayEnSrc || !homeId || !awayId) continue;

    const startTimeIso = match.startTime || match.date || "";
    const hhmmTime = formatTimeToHHMM(startTimeIso);
    const { statusLabel, isLive, isScheduled } = getSmartStatusLabel(match);
    const finalHomeGoals = homeObj.score ?? homeObj.currentScore ?? "";
    const finalAwayGoals = awayObj.score ?? awayObj.currentScore ?? "";

    let formattedTimeOrStatus = hhmmTime;
    if (!isScheduled) {
      if (statusLabel === "done") {
        formattedTimeOrStatus = finalHomeGoals !== "" && finalAwayGoals !== ""
          ? `${finalHomeGoals} - ${finalAwayGoals} (done)`
          : "(done)";
      } else if (statusLabel === "Halftime") {
        formattedTimeOrStatus = `${finalHomeGoals} - ${finalAwayGoals} (Halftime)`;
      } else if (statusLabel === "cancelled") {
        formattedTimeOrStatus = `${hhmmTime} (cancelled)`;
      } else if (isLive) {
        formattedTimeOrStatus = finalHomeGoals !== "" && finalAwayGoals !== ""
          ? `${finalHomeGoals} - ${finalAwayGoals} (${statusLabel})`
          : `(${statusLabel})`;
      }
    }

    matchesData.push({
      matchId: match.id || `${homeEnSrc}-${awayEnSrc}`,
      homeId,
      awayId,
      tournamentEn: tournamentEnRaw,
      homeEn: homeEnSrc,
      awayEn: awayEnSrc,
      rawIsoTime: startTimeIso,
      time: formattedTimeOrStatus,
      kickoffTime: hhmmTime,
      rawMinute: parseInt(String(match.gameTime || "0").replace(/[^0-9]/g, ""), 10) || 0,
      homeGoals: finalHomeGoals,
      awayGoals: finalAwayGoals,
      isLive,
    });
  }

  const [teamsDict, oldMissingDict, countriesDictRaw] = await Promise.all([
    getTeamsDict(SECRET_KEY),
    getMissingDict(),
    getCountriesDict(),
  ]);
  const combinedDict = { ...oldMissingDict, ...teamsDict };

  const wordsToTranslateMap = new Map<string, string>();
  const tempMatches = matchesData.map((m) => {
    const homeEnClean = cleanUnicodeTags(m.homeEn);
    const awayEnClean = cleanUnicodeTags(m.awayEn);
    const tourEnClean = cleanUnicodeTags(m.tournamentEn);

    const homeDictKey = cleanKeyForDict(homeEnClean);
    const awayDictKey = cleanKeyForDict(awayEnClean);
    const tourDictKey = cleanKeyForDict(tourEnClean);

    if (homeDictKey && !findInDict(homeEnClean, combinedDict, "ar")) {
      wordsToTranslateMap.set(homeDictKey, removeTeamSuffix(homeEnClean) || homeEnClean);
    }
    if (awayDictKey && !findInDict(awayEnClean, combinedDict, "ar")) {
      wordsToTranslateMap.set(awayDictKey, removeTeamSuffix(awayEnClean) || awayEnClean);
    }
    if (tourDictKey && !findInDict(tourEnClean, combinedDict, "ar")) {
      wordsToTranslateMap.set(tourDictKey, formatTournamentForAI(tourEnClean) || tourEnClean);
    }
    return { ...m, homeEnClean, awayEnClean, tourEnClean };
  });

  const newTranslations: Record<string, string> = {};
  const newlyAddedEntries: Record<string, any> = {};

  if (wordsToTranslateMap.size > 0) {
    const wordsStillMissing: string[] = [];
    const dictKeyToPrompt = new Map<string, string>();

    for (const [dictKey, promptText] of wordsToTranslateMap.entries()) {
      wordsStillMissing.push(promptText);
      dictKeyToPrompt.set(dictKey, promptText);
    }

    if (wordsStillMissing.length > 0) {
      const aiResults = await translateBatchWithAI(Array.from(new Set(wordsStillMissing)));
      for (const [dictKey, promptText] of dictKeyToPrompt.entries()) {
        const arText = aiResults[promptText] || aiResults[promptText.trim()] || null;
        if (arText && !oldMissingDict[dictKey] && !teamsDict[dictKey]) {
          newlyAddedEntries[dictKey] = { en: promptText.trim(), ar: String(arText).trim() };
          newTranslations[dictKey] = String(arText).trim();
        }
      }
    }

    if (Object.keys(newlyAddedEntries).length > 0 && GITHUB_TOKEN) {
      await uploadMissingDictToGitHub(
        "missing_translations365.json",
        { ...newlyAddedEntries, ...oldMissingDict },
        GITHUB_TOKEN,
        REPO_CONFIG,
      );
    }
  }

  // دول الفرق القارية
  const clubContinentalMatchesToFetch: { teamId: string; teamEn: string }[] = [];
  for (const m of tempMatches) {
    const tCheck = cleanUnicodeTags(m.tourEnClean).toLowerCase();
    const isNational = tCheck.includes("world cup") || tCheck.includes("euro ") ||
      tCheck.includes("afcon") || tCheck.includes("copa america");
    const isContinental = !isNational && (
      tCheck.includes("champions league") || tCheck.includes("europa") ||
      tCheck.includes("conference") || tCheck.includes("confederation cup") ||
      tCheck.includes("afc challenge league") || tCheck.includes("club world cup") ||
      tCheck.includes("intercontinental") || tCheck.includes("sudamericana") ||
      tCheck.includes("libertadores")
    );
    if (isContinental) {
      if (m.homeId) clubContinentalMatchesToFetch.push({ teamId: m.homeId, teamEn: m.homeEnClean });
      if (m.awayId) clubContinentalMatchesToFetch.push({ teamId: m.awayId, teamEn: m.awayEnClean });
    }
  }

  const resolvedTeamCountries: Record<string, any> = {};
  const teamsToFetchFromAI: { teamId: string; teamEn: string }[] = [];
  for (const item of clubContinentalMatchesToFetch) {
    if (countriesDictRaw[item.teamId]) {
      const e = countriesDictRaw[item.teamId];
      resolvedTeamCountries[item.teamId] = { countryEn: e.countryEn || e.countryen || "", countryAr: e.countryAr || e.countryar || "" };
    } else {
      teamsToFetchFromAI.push(item);
    }
  }

  if (teamsToFetchFromAI.length > 0) {
    const aiFetched = await fetchTeamCountriesWithAI(teamsToFetchFromAI);
    const newlyAddedCountries: Record<string, any> = {};
    for (const item of teamsToFetchFromAI) {
      const info = aiFetched[item.teamId];
      if (info) {
        newlyAddedCountries[item.teamId] = { nameEn: item.teamEn, ...info };
        resolvedTeamCountries[item.teamId] = info;
      }
    }
    if (Object.keys(newlyAddedCountries).length > 0 && GITHUB_TOKEN) {
      await uploadCountriesDictToGitHub(
        "countries365.json",
        { ...newlyAddedCountries, ...countriesDictRaw },
        GITHUB_TOKEN,
        REPO_CONFIG,
      );
    }
  }

  // بناء الصيغ النهائية + دمج قنوات WinWin
  const optimizedMatches = [];
  for (const m of tempMatches) {
    const homeKey = cleanKeyForDict(m.homeEnClean);
    const awayKey = cleanKeyForDict(m.awayEnClean);
    const tourKey = cleanKeyForDict(m.tourEnClean);

    const homeAr = findInDict(m.homeEnClean, teamsDict, "ar") || findInDict(m.homeEnClean, oldMissingDict, "ar") || newTranslations[homeKey] || m.homeEn;
    const awayAr = findInDict(m.awayEnClean, teamsDict, "ar") || findInDict(m.awayEnClean, oldMissingDict, "ar") || newTranslations[awayKey] || m.awayEn;
    const tourAr = findInDict(m.tourEnClean, teamsDict, "ar") || findInDict(m.tourEnClean, oldMissingDict, "ar") || newTranslations[tourKey] || m.tournamentEn;

    const homeEnSource = findInDict(m.homeEnClean, teamsDict, "en") || findInDict(m.homeEnClean, oldMissingDict, "en") || removeTeamSuffix(m.homeEnClean) || m.homeEnClean;
    const awayEnSource = findInDict(m.awayEnClean, teamsDict, "en") || findInDict(m.awayEnClean, oldMissingDict, "en") || removeTeamSuffix(m.awayEnClean) || m.awayEnClean;
    const tourEnSource = findInDict(m.tourEnClean, teamsDict, "en") || findInDict(m.tourEnClean, oldMissingDict, "en") || formatTournamentForAI(m.tourEnClean) || m.tourEnClean;

    const tCheck = cleanUnicodeTags(tourEnSource).toLowerCase();
    const isNational = tCheck.includes("world cup") || tCheck.includes("euro ") ||
      tCheck.includes("afcon") || tCheck.includes("copa america");
    const isContinental = !isNational && (
      tCheck.includes("champions league") || tCheck.includes("europa") ||
      tCheck.includes("conference") || tCheck.includes("confederation cup") ||
      tCheck.includes("afc challenge league") || tCheck.includes("club world cup") ||
      tCheck.includes("intercontinental") || tCheck.includes("sudamericana") ||
      tCheck.includes("libertadores")
    );

    let finalHomeEn = removeAgeSuffix(homeEnSource);
    let finalAwayEn = removeAgeSuffix(awayEnSource);
    let finalHomeAr = removeAgeSuffix(homeAr);
    let finalAwayAr = removeAgeSuffix(awayAr);

    const homeCountryInfo = isContinental ? resolvedTeamCountries[m.homeId] || countriesDictRaw[m.homeId] : null;
    const awayCountryInfo = isContinental ? resolvedTeamCountries[m.awayId] || countriesDictRaw[m.awayId] : null;

    if (homeCountryInfo) {
      finalHomeEn = `${finalHomeEn} (${homeCountryInfo.countryEn || homeCountryInfo.countryen})`;
      finalHomeAr = `${finalHomeAr} (${homeCountryInfo.countryAr || homeCountryInfo.countryar})`;
    }
    if (awayCountryInfo) {
      finalAwayEn = `${finalAwayEn} (${awayCountryInfo.countryEn || awayCountryInfo.countryen})`;
      finalAwayAr = `${finalAwayAr} (${awayCountryInfo.countryAr || awayCountryInfo.countryar})`;
    }

    const shouldExclude =
      containsIsrael(m.homeEnClean) || containsIsrael(homeEnSource) || containsIsrael(homeAr) ||
      containsIsrael(homeCountryInfo?.countryEn) || containsIsrael(homeCountryInfo?.countryAr) ||
      containsIsrael(m.awayEnClean) || containsIsrael(awayEnSource) || containsIsrael(awayAr) ||
      containsIsrael(awayCountryInfo?.countryEn) || containsIsrael(awayCountryInfo?.countryAr);
    if (shouldExclude) continue;

    const pureTournamentEn = cleanUnicodeTags(tourEnSource).replace(/^[\p{Extended_Pictographic}\s]+/gu, "").trim();
    const pureTournamentAr = cleanUnicodeTags(tourAr).replace(/^[\p{Extended_Pictographic}\s]+/gu, "").trim();
    const prefix = getTournamentPrefix(pureTournamentEn);

    const pairKey = normalizePairKey(m.homeEnClean, m.awayEnClean) || normalizePairKey(homeAr, awayAr);
    const winMatch = pairKey ? winWinData.byPairKey.get(pairKey) : undefined;

    optimizedMatches.push({
      matchId: m.matchId,
      tournamentEn: `${prefix}${pureTournamentEn}`,
      tournamentAr: `${prefix}${pureTournamentAr}`,
      matchEn: `${finalHomeEn} v ${finalAwayEn}`,
      matchAr: `${finalHomeAr} × ${finalAwayAr}`,
      rawIsoTime: m.rawIsoTime,
      time: winMatch?.time || m.kickoffTime || m.time,
      rawMinute: m.rawMinute,
      homeGoals: m.homeGoals,
      awayGoals: m.awayGoals,
      isLive: m.isLive === true,
      channels: winMatch?.channels || [],
    });
  }

  optimizedMatches.sort((a, b) => getTournamentPriority(a.tournamentEn) - getTournamentPriority(b.tournamentEn));

  const data = {
    timestamp: Date.now(),
    matches: optimizedMatches,
  };

  if (data.matches.length === 0) {
    console.log("ℹ️ لا توجد مباريات لليوم، تم تخطي عملية الرفع والتحديث.");
    return;
  }

  const KEY_NAME = "matches";
  const ENCRYPTED_FILE_PATH = "matches2.json";
  const PLAIN_FILE_PATH = "matches_plain.json";

  await uploadToMultipleCloudflare(KEY_NAME, data, SECRET_KEY!, cfConfigs);

  if (GITHUB_TOKEN) {
    await uploadEncryptedToGitHub(ENCRYPTED_FILE_PATH, data, GITHUB_TOKEN, SECRET_KEY!, REPO_CONFIG);
    await uploadPlainDataToGitHub(PLAIN_FILE_PATH, data, GITHUB_TOKEN, REPO_CONFIG);
  }

  const WORKERS_LIST = [
    Deno.env.get("MATCHAT4") || "",
    Deno.env.get("MATCHAT5") || "",
    Deno.env.get("MATCHAT7") || "",
    Deno.env.get("MATCHAT8") || "",
  ].filter(Boolean);

  const PURGE_SECRET = Deno.env.get("PURGE_SECRET") || "";
  await purgeAndWarmAllWorkers(WORKERS_LIST, PURGE_SECRET);

  const totalSec = ((Date.now() - scriptStartTime) / 1000).toFixed(2);
  console.log(`🏆 اكتملت جميع العمليات في ${totalSec}s | Missing channels added: ${winWinData.missingAdded}`);
}

await main();

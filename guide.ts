// guide.ts
import { load } from "npm:cheerio";
import { chromium } from "npm:playwright@1.49.0";

// ==========================================
// ثوابت وقوائم التصفية
// ==========================================
const BLACKLIST = [
  "iptv",
  "web",
  "player",
  "app",
  "stream",
  "test",
  "adult",
  "stream_off",
];

const INVALID_COUNTRIES = new Set([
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
  "unknown",
  "غير معروف",
]);

interface CfConfig {
  ACCOUNT_ID?: string;
  NAMESPACE_ID?: string;
  API_TOKEN?: string;
}

interface RepoConfig {
  OWNER: string;
  NAME: string;
}

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function utf8ToBase64(text: string): string {
  return uint8ToBase64(new TextEncoder().encode(text));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ==========================================
// دوال مساعدة لتنظيف ومعالجة النصوص
// ==========================================
function convertArabicToEnglishDigits(str: string): string {
  if (!str) return "";
  return str.replace(/[٠-٩]/g, (d) => (d.charCodeAt(0) - 1632).toString());
}

function cleanUnicodeTags(text: string): string {
  if (!text) return "";
  return text
    .replace(/U\+[0-9A-Fa-f]{4,5}/gi, "")
    .replace(/[\u{E0000}-\u{E007F}\u{1F1E6}-\u{1F1FF}\u{FE0F}]/gu, "")
    .replace(/[\uE000-\uF8FF]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDE4F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function subtract3Hours(timeStr: string): string {
  if (!timeStr || !timeStr.includes(":")) return timeStr;
  try {
    const parts = timeStr.trim().split(":");
    const hours = parseInt(parts[0], 10);
    const minutes = parseInt(parts[1], 10);
    if (isNaN(hours) || isNaN(minutes)) return timeStr;
    const adjustedHours = (hours - 3 + 24) % 24;
    return `${adjustedHours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
  } catch {
    return timeStr;
  }
}

function timeToMinutes(timeStr: string): number {
  if (!timeStr || !timeStr.includes(":")) return -1;
  const cleanTime = timeStr.replace(/[^0-9:]/g, "").trim();
  const parts = cleanTime.split(":");
  if (parts.length < 2) return -1;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  return isNaN(h) || isNaN(m) ? -1 : h * 60 + m;
}

function isMatchToday($el: any): boolean {
  const serverDate = $el.attr("data-server-date");
  const serverTime = $el.attr("data-server-time");
  if (!serverDate || !serverTime) return false;
  const dt = new Date(`${serverDate}T${serverTime}:00Z`);
  if (isNaN(dt.getTime())) return false;
  dt.setTime(dt.getTime() - 3 * 60 * 60 * 1000);
  const adjustedYear = dt.getUTCFullYear();
  const adjustedMonth = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const adjustedDay = String(dt.getUTCDate()).padStart(2, "0");
  const adjustedDateStr = `${adjustedYear}-${adjustedMonth}-${adjustedDay}`;

  const now = new Date();
  const nowYear = now.getUTCFullYear();
  const nowMonth = String(now.getUTCMonth() + 1).padStart(2, "0");
  const nowDay = String(now.getUTCDate()).padStart(2, "0");
  const nowDateStr = `${nowYear}-${nowMonth}-${nowDay}`;
  return adjustedDateStr === nowDateStr;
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
  }
  if (name.includes("cup") || name.includes("pokal") || name.includes("coppa") || name.includes("copa")) {
    return "🏆 ";
  }
  if (name.includes("friendly") || name.includes("friendlies")) {
    return "✨ ";
  }
  const flags: Record<string, string> = {
    "albanian ": "🇦🇱 ", "algeria ": "🇩🇿 ", "argentine ": "🇦🇷 ", "argentinean ": "🇦🇷 ",
    "australian ": "🇦🇺 ", "austrian ": "🇦🇹 ", "azerbaijan ": "🇦🇿 ", belarus: "🇧🇾 ",
    "belgium ": "🇧🇪 ", "bosnia-herzegovina ": "🇧🇦 ", "brazilian ": "🇧🇷 ", "bulgarian ": "🇧🇬 ",
    "chinese ": "🇨🇳 ", "colombian ": "🇨🇴 ", "croatian ": "🇭🇷 ", "cypriot ": "🇨🇾 ",
    "czech ": "🇨🇿 ", "danish ": "🇩🇰 ", "dutch ": "🇳🇱 ", "egypt ": "🇪🇬 ",
    "egyptian ": "🇪🇬 ", "emirates ": "🇦🇪 ", "english ": "🇬🇧 ", "estonian ": "🇪🇪 ",
    "french ": "🇫🇷 ", "german ": "🇩🇪 ", "germany ": "🇩🇪 ", "greek ": "🇬🇷 ",
    "indian ": "🇮🇳 ", "iraq ": "🇮🇶 ", "irish ": "🇮🇪 ", "italian ": "🇮🇹 ",
    "japan ": "🇯🇵 ", "kazakhstan ": "🇰🇿 ", "lithuanian ": "🇱🇹 ",
    "major league soccer (mls)": "🇺🇸 ", "malaysian ": "🇲🇾 ", "mexico ": "🇲🇽 ",
    "montenegrin ": "🇲🇪 ", "moroccan ": "🇲🇦 ", "morocco ": "🇲🇦 ",
    "national women's soccer league": "🇺🇸 ", "north macedonian ": "🇲🇰 ", "norwegian ": "🇳🇴 ",
    "nwsl ": "🇺🇸 ", "usa ": "🇺🇸 ", "polish ": "🇵🇱 ", "portugal ": "🇵🇹 ",
    "portuguese ": "🇵🇹 ", "qatar ": "🇶🇦 ", "romanian ": "🇷🇴 ", "russian ": "🇷🇺 ",
    "saudi ": "🇸🇦 ", "scottish ": "🏴󠁧󠁢󠁳󠁣󠁴󠁿 ", "serbian ": "🇷🇸 ", "slovak ": "🇸🇰 ",
    "slovenian ": "🇸🇮 ", "south african ": "🇿🇦 ", "south korean ": "🇰🇷 ",
    "spanish ": "🇪🇸 ", "swedish ": "🇸🇪 ", "swiss ": "🇨🇭 ", "tunisia ": "🇹🇳 ",
    "turkey ": "🇹🇷 ", "uae ": "🇦🇪 ", "ukrainian ": "🇺🇦 ", "uruguay ": "🇺🇾 ",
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
    "world cup", "euro ", "africa cup of nations", "nations league",
    "afcon", "can", "copa america", "gold cup", "asian cup",
    "international friendly", "qualifier", "qualification", "تصفيات",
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
    for (const pat of patterns) result = result.replace(pat, "");
    for (const endPat of endPatterns) result = result.replace(endPat, "");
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
  if (!cleanKey) return null;
  if (dict[cleanKey]) {
    const val = dict[cleanKey];
    if (typeof val === "object" && val?.[field]) return val[field];
    if (typeof val === "string" && field === "ar") return val;
  }
  for (const key in dict) {
    if (cleanKeyForDict(key) === cleanKey) {
      const val = dict[key];
      if (typeof val === "object" && val?.[field]) return val[field];
      if (typeof val === "string" && field === "ar") return val;
    }
  }
  return null;
}

function processTournamentName(rawTournament: string): string {
  const parts = cleanUnicodeTags(rawTournament).split(/\s+-\s+/);
  if (parts.length > 2) return `${parts[0].trim()} - ${parts[1].trim()}`;
  if (parts.length === 2) return parts[0].trim();
  return parts[0].trim();
}

function extractChannelName($row: any): string {
  let name =
    $row.find(".sch-ch-name strong").text().trim() ||
    $row.find(".sch-ch-name a").text().trim() ||
    $row.find(".sch-ch-name").text().trim();
  name = convertArabicToEnglishDigits(name);
  if (/[a-zA-Z]/.test(name)) name = name.replace(/[\u0600-\u06FF]+/g, "");
  return cleanUnicodeTags(name.replace(/\s+/g, " ").trim());
}

function getSatLongitude(channelStr: string): number {
  const match = channelStr.match(/(\d+(?:\.\d+)?)\s*°?\s*([EW])/i);
  if (match) {
    const deg = parseFloat(match[1]);
    const dir = match[2].toUpperCase();
    return dir === "W" ? -deg : deg;
  }
  return 999;
}

function isBlacklistedChannel(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    BLACKLIST.some((w) => lower.includes(w)) ||
    lower.includes("_اونلاين") ||
    lower.includes("[online]") ||
    lower.includes("[local]") ||
    lower.includes("تطبيق") ||
    lower.includes(" app") ||
    lower.includes("live ($/geo/r)")
  );
}

function processAndFilterChannels(rawChannels: string[]): string[] {
  const finalChannels: string[] = [];
  for (let entry of rawChannels) {
    entry = convertArabicToEnglishDigits(entry);
    const bracketIndex = entry.indexOf("[");
    const channelNamePart = bracketIndex !== -1 ? entry.substring(0, bracketIndex) : entry;
    if (/[a-zA-Z]/.test(channelNamePart)) entry = entry.replace(/[\u0600-\u06FF]+/g, "");
    if (isBlacklistedChannel(entry)) continue;

    entry = entry.replace(/_عادية|_مجانية|_اونلاين/g, "").trim();
    const lastOpenBracket = entry.lastIndexOf("[");
    const lastCloseBracket = entry.lastIndexOf("]");
    if (lastOpenBracket !== -1 && lastCloseBracket > lastOpenBracket) {
      const baseChannel = entry
        .substring(0, lastOpenBracket)
        .replace(/\[.*?\]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      const satDetails = entry.substring(lastOpenBracket + 1, lastCloseBracket).trim();
      const satList = satDetails.split("|").map((s) => s.trim()).filter(Boolean);
      for (const sat of satList) {
        const satLower = sat.toLowerCase();
        if (
          satLower === "online" ||
          satLower === "local" ||
          satLower.includes("dtt") ||
          satLower.includes("terrestrial") ||
          satLower.includes("internet")
        ) {
          continue;
        }
        const formatted = `${baseChannel} [${sat}]`;
        if (!finalChannels.includes(formatted)) finalChannels.push(formatted);
      }
    } else {
      const cleanEntry = entry.replace(/\[.*?\]/g, "").replace(/\s+/g, " ").trim();
      if (cleanEntry && !finalChannels.includes(cleanEntry)) finalChannels.push(cleanEntry);
    }
  }
  finalChannels.sort((a, b) => getSatLongitude(a) - getSatLongitude(b));
  return finalChannels;
}

// ==========================================
// دوال التشفير والتخزين
// ==========================================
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
  return uint8ToBase64(combined);
}

async function decryptData(encryptedB64: string, secretKeyStr: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest("SHA-256", encoder.encode(secretKeyStr));
  const cryptoKey = await crypto.subtle.importKey("raw", keyHash, { name: "AES-GCM" }, false, ["decrypt"]);
  const combined = base64ToUint8(encryptedB64);
  const iv = combined.slice(0, 12);
  const encrypted = combined.slice(12);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, cryptoKey, encrypted);
  return new TextDecoder().decode(decrypted);
}

async function checkAndSetCooldown(
  cfConfig: CfConfig | undefined,
  secretKey: string,
  cooldownMinutes = 2,
): Promise<boolean> {
  if (!cfConfig?.ACCOUNT_ID || !cfConfig?.NAMESPACE_ID || !cfConfig?.API_TOKEN) return true;
  const keyName = "last_run_timestamp";
  const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${cfConfig.ACCOUNT_ID}/storage/kv/namespaces/${cfConfig.NAMESPACE_ID}/values/${keyName}`;
  try {
    const res = await fetch(cfUrl, { headers: { Authorization: `Bearer ${cfConfig.API_TOKEN}` } });
    if (res.ok) {
      const encryptedWrapper = await res.json();
      if (encryptedWrapper?.data) {
        const decryptedStr = await decryptData(encryptedWrapper.data, secretKey);
        const lastRunTime = parseInt(decryptedStr, 10);
        const diffMinutes = (Date.now() - lastRunTime) / (1000 * 60);
        if (!isNaN(lastRunTime) && diffMinutes < cooldownMinutes) {
          console.log(`🛡️ [صمام الأمان] تم التشغيل مؤخراً قبل ${diffMinutes.toFixed(1)} دقيقة.`);
          return false;
        }
      }
    }
  } catch (e) {
    console.warn("⚠️ تعذر القراءة من صمام الأمان:", getErrorMessage(e));
  }

  try {
    const payload = JSON.stringify({ data: await encryptData(Date.now().toString(), secretKey) });
    await fetch(cfUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${cfConfig.API_TOKEN}`, "Content-Type": "application/json" },
      body: payload,
    });
  } catch (e) {
    console.error("⚠️ فشل تحديث وقت صمام الأمان:", getErrorMessage(e));
  }
  return true;
}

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
      if (res.ok) console.log(`🔥 [نجاح] تم تسخين الكاش لـ Worker #${index + 1}`);
      else console.warn(`⚠️ [فشل] لم يتم تسخين الكاش لـ Worker #${index + 1}`);
    } catch (err) {
      console.error(`❌ [خطأ] تعذر الاتصال بـ Worker #${index + 1}:`, getErrorMessage(err));
    }
  });
  await Promise.all(requests);
}

async function uploadToMultipleCloudflare(
  keyName: string,
  data: unknown,
  secretKey: string,
  cfConfigs: CfConfig[],
) {
  const encryptedString = await encryptData(JSON.stringify(data), secretKey);
  const payload = JSON.stringify({ data: encryptedString });
  const uploadPromises = cfConfigs.map(async (cf, index) => {
    if (!cf.ACCOUNT_ID || !cf.NAMESPACE_ID || !cf.API_TOKEN) return;
    const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${cf.ACCOUNT_ID}/storage/kv/namespaces/${cf.NAMESPACE_ID}/values/${keyName}`;
    try {
      const response = await fetch(cfUrl, {
        method: "PUT",
        headers: { Authorization: `Bearer ${cf.API_TOKEN}`, "Content-Type": "application/json" },
        body: payload,
      });
      if (response.ok) console.log(`🚀 [Cloudflare #${index + 1}] تم التحديث بنجاح!`);
      else console.warn(`⚠️ [Cloudflare #${index + 1}] فشل التحديث: ${response.status}`);
    } catch (err) {
      console.error(`💥 [Cloudflare #${index + 1}] خطأ:`, getErrorMessage(err));
    }
  });
  await Promise.all(uploadPromises);
}

async function putGitHubFileWithRetry(
  filePath: string,
  base64Content: string,
  message: string,
  token: string,
  repo: RepoConfig,
  maxRetries = 3,
): Promise<boolean> {
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    let sha: string | undefined;
    try {
      const getRes = await fetch(url, {
        headers: { Authorization: `Bearer ${token}`, "User-Agent": "matchat-scraper" },
      });
      if (getRes.ok) {
        const oldData = await getRes.json();
        sha = oldData?.sha;
      }
    } catch {
      // تجاهل غياب الملف
    }

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": "matchat-scraper",
      },
      body: JSON.stringify({ message, content: base64Content, sha }),
    });

    if (response.ok) {
      console.log(`✅ [GitHub] تم تحديث (${filePath}) بنجاح!`);
      return true;
    }

    const errText = await response.text();
    if (response.status === 409 && attempt < maxRetries) {
      console.warn(`⚠️ [GitHub] تعارض SHA على (${filePath})، إعادة محاولة ${attempt}/${maxRetries}...`);
      await sleep(500 * attempt);
      continue;
    }
    console.error(`❌ [GitHub] فشل رفع (${filePath}): ${errText}`);
    return false;
  }
  return false;
}

async function uploadEncryptedToGitHub(
  filePath: string,
  data: unknown,
  token: string,
  secretKey: string,
  repo: RepoConfig,
) {
  const encryptedString = await encryptData(JSON.stringify(data), secretKey);
  const payload = JSON.stringify({ data: encryptedString });
  await putGitHubFileWithRetry(
    filePath,
    utf8ToBase64(payload),
    "🤖 تحديث تلقائي للماتشات المشفرة",
    token,
    repo,
  );
}

async function uploadPlainDataToGitHub(
  filePath: string,
  data: unknown,
  token: string,
  repo: RepoConfig,
) {
  await putGitHubFileWithRetry(
    filePath,
    utf8ToBase64(JSON.stringify(data, null, 2)),
    "📄 تحديث المباريات غير المشفر",
    token,
    repo,
  );
}

async function uploadJsonDictToGitHub(
  filePath: string,
  data: Record<string, unknown>,
  message: string,
  token: string,
  repo: RepoConfig,
) {
  await putGitHubFileWithRetry(
    filePath,
    utf8ToBase64(JSON.stringify(data, null, 2)),
    message,
    token,
    repo,
  );
}

async function getTeamsDict(owner: string, repo: string, secretKey?: string): Promise<Record<string, any>> {
  try {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/main/teams_dict.json`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data === "object" && data.data && secretKey) {
        try {
          const decryptedString = await decryptData(data.data, secretKey);
          return JSON.parse(decryptedString);
        } catch (e) {
          console.warn("⚠️ فشل فك تشفير القاموس:", getErrorMessage(e));
          return {};
        }
      }
      return data;
    }
  } catch (e) {
    console.error("⚠️ فشل جلب قاموس الفرق:", getErrorMessage(e));
  }
  return {};
}

async function getMissingDict(owner: string, repo: string): Promise<Record<string, any>> {
  try {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/main/missing_translations.json`;
    const res = await fetch(rawUrl);
    if (res.ok) return (await res.json()) || {};
  } catch {
    console.log("ℹ️ لم يتم العثور على ملف كلمات مفقودة.");
  }
  return {};
}

async function getCountriesDict(owner: string, repo: string): Promise<Record<string, any>> {
  try {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/main/countries.json`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const data = await res.json();
      const normalizedDict: Record<string, any> = {};
      for (const key in data) {
        const cleanK = cleanKeyForDict(key);
        if (cleanK) normalizedDict[cleanK] = data[key];
      }
      return normalizedDict;
    }
  } catch {
    console.log("ℹ️ لم يتم العثور على countries.json.");
  }
  return {};
}

// ==========================================
// دوال الذكاء الاصطناعي عبر Groq
// ==========================================
async function translateBatchWithAI(texts: string[], groqApiKey?: string): Promise<Record<string, any>> {
  if (texts.length === 0 || !groqApiKey) return {};
  const emptyStructure: Record<string, any> = {};
  texts.forEach((text) => {
    emptyStructure[text] = { en: "", ar: "" };
  });
  const systemPrompt =
    'You are an expert Arabic sports translator for football. Fill out the JSON object with corrected English ("en") and standard Arabic ("ar"). RULES: 1. Standard Arabic ONLY (No Persian chars). 2. UAE -> "الإمارات". 3. Clean Club Names (No FC, SC, نادي prefixes). EXCEPTION: "St." -> "سانت". 4. Commentary Names: "CSKA" -> "سيسكا". 5. League Divisions: "Serie A" -> "الممتاز", "Primera Division" -> "الممتاز". Return ONLY valid JSON.';
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(emptyStructure) },
        ],
        temperature: 0.0,
        response_format: { type: "json_object" },
      }),
    });
    if (!response.ok) throw new Error(`Groq HTTP ${response.status}: ${await response.text()}`);
    const result = await response.json();
    const parsed = JSON.parse(result.choices[0].message.content);
    for (const key in parsed) {
      if (parsed[key]?.ar) {
        const arClean = cleanUnicodeTags(parsed[key].ar)
          .replace(/پ/g, "ب")
          .replace(/ڤ/g, "ف")
          .replace(/[^\u0600-\u06FF\s0-9\/\-]/g, "")
          .replace(/\s+/g, " ")
          .trim();
        parsed[key].ar = cleanArabicClubPrefixes(arClean);
      }
    }
    return parsed;
  } catch (error) {
    console.error("❌ فشل Groq:", getErrorMessage(error));
    return {};
  }
}

async function fetchTeamCountriesWithAI(
  clubMatches: { teamEn: string; teamAr: string; tournament: string; countryHint?: string }[],
  groqApiKey?: string,
): Promise<Record<string, { countryEn: string; countryAr: string }>> {
  if (!clubMatches.length || !groqApiKey) return {};
  const uniqueTeamsMap = new Map<string, { teamEn: string; teamAr: string; tournament: string; countryHint?: string }>();
  for (const item of clubMatches) {
    if (!uniqueTeamsMap.has(item.teamEn)) uniqueTeamsMap.set(item.teamEn, item);
  }
  const prompt = `Identify the correct home COUNTRY (sovereign state only) for each team. FORBIDDEN: Continents/Regions (Africa, Asia, Europe, CAF, AFC, Middle East). If unsure, return empty strings. UAE -> "الإمارات". Input:\n${JSON.stringify(Array.from(uniqueTeamsMap.values()), null, 2)}`;
  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: "Extract correct team countries into valid JSON. Never return continents." },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
      }),
    });
    if (!response.ok) throw new Error(`Groq HTTP ${response.status}`);
    const result = await response.json();
    const parsed: Record<string, { countryEn: string; countryAr: string }> = JSON.parse(result.choices[0].message.content);
    const cleanedResult: Record<string, { countryEn: string; countryAr: string }> = {};
    for (const key in parsed) {
      if (!parsed[key]) continue;
      const countryEn = cleanUnicodeTags(parsed[key].countryEn || "").trim();
      const countryAr = cleanUnicodeTags(parsed[key].countryAr || "")
        .replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات")
        .trim();
      if (!countryEn || INVALID_COUNTRIES.has(countryEn.toLowerCase())) continue;
      cleanedResult[key] = { countryEn, countryAr };
    }
    return cleanedResult;
  } catch (err) {
    console.warn("⚠️ تعذر استخراج دول الأندية:", getErrorMessage(err));
    return {};
  }
}

// ==========================================
// الدالة الرئيسية
// ==========================================
export async function handler() {
  console.log("🚀 انطلاق سكريبت جلب البيانات عبر GitHub Actions...");

  const TARGET_URL = Deno.env.get("TARGET_URL");
  const GITHUB_TOKEN = Deno.env.get("GITHUB_TOKEN");
  const SECRET_KEY = Deno.env.get("SECRET_KEY");
  const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");
  const PURGE_SECRET = Deno.env.get("PURGE_SECRET") || "";
  const UPLOAD_PLAIN_DATA = Deno.env.get("UPLOAD_PLAIN_DATA") === "true";

  if (!TARGET_URL || !SECRET_KEY) {
    console.error("❌ متغيرات البيئة الإلزامية مفقودة: TARGET_URL أو SECRET_KEY");
    return;
  }

  const REPO_OWNER = Deno.env.get("REPO_OWNER") || "joraciqadim-jpg";
  const REPO_NAME = Deno.env.get("REPO_NAME") || "matchat";
  const repoConfig: RepoConfig = { OWNER: REPO_OWNER, NAME: REPO_NAME };

  const cfConfigs: CfConfig[] = [
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID4"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID4"), API_TOKEN: Deno.env.get("CF_API_TOKEN4") },
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID5"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID5"), API_TOKEN: Deno.env.get("CF_API_TOKEN5") },
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID7"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID7"), API_TOKEN: Deno.env.get("CF_API_TOKEN7") },
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID8"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID8"), API_TOKEN: Deno.env.get("CF_API_TOKEN8") },
  ];

  const canRun = await checkAndSetCooldown(cfConfigs[0], SECRET_KEY, 2);
  if (!canRun) return;

  let html = "";
  let successFetch = false;

  const browser = await chromium.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--disable-blink-features=AutomationControlled",
    ],
  });

  try {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      locale: "ar-SA",
      timezoneId: "Asia/Riyadh",
    });

    const page = await context.newPage();
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => false });
      (window as any).chrome = { runtime: {} };
      Object.defineProperty(navigator, "plugins", { get: () => [1, 2, 3, 4, 5] });
      Object.defineProperty(navigator, "languages", { get: () => ["ar-SA", "ar", "en-US", "en"] });
    });

    page.on("response", (res) => {
      if (res.url().includes("/api/key/session")) {
        console.log(`🔐 /api/key/session -> ${res.status()}`);
      }
    });

    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded", timeout: 30000 });

    const sessionState = await page.evaluate(async () => {
      const challenge =
        document.querySelector('meta[id="fk-challenge"]')?.getAttribute("content") || "";
      const sitekey =
        document.querySelector('meta[id="lf-turnstile-key"]')?.getAttribute("content") || "";
      let probeStatus = -1;
      try {
        const r = await fetch("/api/key/session", {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ challenge, token: "" }),
        });
        probeStatus = r.status;
      } catch {
        probeStatus = -2;
      }
      return { hasChallenge: Boolean(challenge), hasSitekey: Boolean(sitekey), probeStatus };
    });
    console.log("🧪 Session probe:", JSON.stringify(sessionState));

    try {
      await page.waitForSelector(".sch-match[data-match-card], [data-server-date]", {
        timeout: 12000,
      });
    } catch {
      console.warn("ℹ️ لم تظهر بطاقات المباريات (غالباً بانتظار جلسة/تحقق).");
    }

    await page.waitForTimeout(2000);
    html = await page.content();

    console.log("TITLE:", await page.title());
    console.log("URL:", page.url());
    console.log("BODY_SNIPPET:", html.replace(/\s+/g, " ").slice(0, 800));

    const $check = load(html);
    const detectedCards = $check("article.sch-match[data-match-card], .sch-match[data-match-card]").length;
    const datedElements = $check("[data-server-date]").length;
    console.log(`📦 حجم HTML: ${html.length} بايت | بطاقات: ${detectedCards} | data-server-date: ${datedElements}`);

    if (detectedCards > 0) {
      successFetch = true;
    } else {
      const SCRAPINGBEE_KEY = Deno.env.get("SCRAPINGBEE_KEY");
      if (!SCRAPINGBEE_KEY) {
        console.warn("⚠️ SCRAPINGBEE_KEY غير مضبوط؛ تعذر تجاوز تحدي الجلسة.");
      } else {
        console.log("🔄 استخدام ScrapingBee كبديل...");
        const sbUrl = `https://app.scrapingbee.com/api/v1/?api_key=${SCRAPINGBEE_KEY}&url=${encodeURIComponent(TARGET_URL)}&stealth_proxy=true&render_js=true&wait=5000`;
        const response = await fetch(sbUrl);
        console.log(`📡 ScrapingBee status: ${response.status}`);
        if (response.ok) {
          html = await response.text();
          const $sb = load(html);
          const $sb = load(html);
console.log("SB TITLE:", $sb("title").text().trim());
console.log("SB fk-challenge:", Boolean($sb("#fk-challenge").length));
console.log("SB lf-human-check:", Boolean($sb("#lf-human-check").length));
console.log(
  "SB classes sample:",
  [...new Set($sb("[class]").toArray().flatMap((el) => ($sb(el).attr("class") || "").split(/\s+/)))]
    .filter((c) => /match|sch|card|league|tv|event|row/i.test(c))
    .slice(0, 25),
);

          const sbCards = $sb("article.sch-match[data-match-card], .sch-match[data-match-card], [data-server-date]").length;
          console.log(`📦 ScrapingBee بطاقات: ${sbCards}`);
          successFetch = sbCards > 0;
        } else {
          console.warn("⚠️ ScrapingBee body:", (await response.text()).slice(0, 300));
        }
      }
    }

    if (!successFetch) {
      try {
        await page.screenshot({ path: "turnstile-debug.png", fullPage: true });
        console.log("📸 تم حفظ turnstile-debug.png للتشخيص.");
      } catch (shotErr) {
        console.warn("⚠️ تعذر حفظ لقطة الشاشة:", getErrorMessage(shotErr));
      }
    }
  } catch (err) {
    console.error("💥 فشل جلب الصفحة:", getErrorMessage(err));
  } finally {
    await browser.close();
  }

  if (!successFetch || !html) {
    console.error("💥 تعذر جلب بيانات مباريات صالحة. تم إيقاف التحديث لحماية الكاش.");
    return;
  }

  const $ = load(html);
  const matchCards = $("article.sch-match[data-match-card], .sch-match[data-match-card]");
  if (matchCards.length === 0) return;

  const parseSatDetailsFromFullChannels = (fullChannelsAttr: string): Map<string, string[]> => {
    const channelSatMap = new Map<string, string[]>();
    if (!fullChannelsAttr) return channelSatMap;
    let htmlContent = "";
    try {
      htmlContent = JSON.parse(fullChannelsAttr);
    } catch {
      try {
        htmlContent = fullChannelsAttr
          .replace(/^"+|"+$/g, "")
          .replace(/\\"/g, '"')
          .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
      } catch {
        return channelSatMap;
      }
    }
    const $full = load(htmlContent);
    const addSatEntry = (channelName: string, satDetails: string) => {
      if (!channelName || !satDetails) return;
      const existing = channelSatMap.get(channelName) || [];
      if (!existing.includes(satDetails)) {
        existing.push(satDetails);
        channelSatMap.set(channelName, existing);
      }
    };
    const formatSatAndTp = (satLabelInput: string, tpInput: string) => {
      let formattedSatLabel = satLabelInput.trim();
      let tp = tpInput.trim();
      const degreeMatch =
        formattedSatLabel.match(/(\d+(?:\.\d+)?\s*[EW])/i) || tp.match(/(\d+(?:\.\d+)?\s*[EW])/i);
      const degreeStr = degreeMatch ? degreeMatch[1].replace(/\s+/g, "").toUpperCase() : "";
      const satNameOnly = formattedSatLabel
        .replace(/\d+(?:\.\d+)?\s*[EW].*/i, "")
        .replace(/[^a-zA-Z\s-]/g, "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .join("-");
      if (satNameOnly && degreeStr) formattedSatLabel = `${satNameOnly} ${degreeStr}`;
      else if (satNameOnly) formattedSatLabel = satNameOnly;
      if (degreeStr) {
        const degRegex = new RegExp(`${degreeStr.replace(".", "\\.")}\\s*`, "gi");
        tp = tp.replace(degRegex, "").trim();
      }
      if (formattedSatLabel && formattedSatLabel.toLowerCase() !== "local") {
        return `${formattedSatLabel} ${tp}`.replace(/\s+/g, " ").trim();
      }
      return tp || "Local";
    };

    $full(".sch-ch-row").each((_, row) => {
      const $row = $full(row);
      if ($row.closest(".sch-sat-block").length) return;
      const channelName = extractChannelName($row);
      if (!channelName) return;
      $row.find(".sch-ch-coverage").each((__, cov) => {
        const satName = $full(cov).find(".sch-ch-sat-name").text().trim();
        const tp = $full(cov).find(".sch-ch-tp").text().trim();
        if (satName || tp) addSatEntry(channelName, formatSatAndTp(satName, tp));
      });
    });

    $full(".sch-sat-block").each((_, block) => {
      const $block = $full(block);
      const satLabel = $block.find(".sch-sat-group-label").first().text().trim();
      $block.find(".sch-ch-row").each((__, row) => {
        const $row = $full(row);
        const channelName = extractChannelName($row);
        if (!channelName) return;
        const tp = $row.find(".sch-ch-tp").first().text().trim();
        const beam = $row.find(".sch-beam-flag-text").text().trim();
        const checkText = `${satLabel} ${channelName} ${tp}`.toUpperCase();
        if (checkText.includes("DTT") || checkText.includes("TERRESTRIAL") || checkText.includes("INTERNET")) return;
        let satDetails = formatSatAndTp(satLabel, tp);
        if (beam && !/narrow|حزمة\s*ضيقة/i.test(beam)) satDetails += ` (${beam})`;
        addSatEntry(channelName, satDetails);
      });
    });
    return channelSatMap;
  };

  const matchesData: any[] = [];
  matchCards.each((_, el) => {
    const $el = $(el);
    if (!isMatchToday($el)) return;

    const $leagueHeader = $el.closest(".sch-league");
    const $compFlagImg = $leagueHeader.find(".sch-competition-flag img");
    const flagCountryOrComp = cleanUnicodeTags($compFlagImg.attr("title") || $compFlagImg.attr("alt") || "").trim();
    const rawLeagueTitle = cleanUnicodeTags(
      $el.attr("data-league-title") ||
        $leagueHeader.find(".sch-league-left .sch-i18n-name").attr("data-i18n-en") ||
        $leagueHeader.find(".sch-league-left .sch-i18n-name").text().trim() ||
        "Unknown Tournament",
    ).trim();

    let currentTournament = rawLeagueTitle;
    if (flagCountryOrComp && !rawLeagueTitle.toLowerCase().includes(flagCountryOrComp.toLowerCase())) {
      currentTournament = `${flagCountryOrComp} ${rawLeagueTitle}`;
    }

    const serverTime = $el.attr("data-server-time") || "";
    const displayTime = $el.find(".sch-time").first().text().trim();
    const cleanTime = subtract3Hours(serverTime || displayTime);

    const $home = $el.find(".sch-compact-team-home .sch-i18n-name").first();
    const $away = $el.find(".sch-compact-team-away .sch-i18n-name").first();
    const homeEn = cleanUnicodeTags($home.attr("data-i18n-en") || $home.text().trim() || "");
    const awayEn = cleanUnicodeTags($away.attr("data-i18n-en") || $away.text().trim() || "");
    const homeArRaw = cleanUnicodeTags($home.attr("data-i18n-ar") || $home.text().trim() || "");
    const awayArRaw = cleanUnicodeTags($away.attr("data-i18n-ar") || $away.text().trim() || "");

    if (!homeEn || !awayEn) return;
    if (
      flagCountryOrComp.toLowerCase().includes("israel") ||
      homeEn.toLowerCase().includes("israel") ||
      awayEn.toLowerCase().includes("israel")
    ) {
      return;
    }

    const channelSatMap = parseSatDetailsFromFullChannels($el.attr("data-full-channels") || "");
    const rawChannelsList: string[] = [];

    channelSatMap.forEach((satDetailsList, channelName) => {
      if (!channelName || isBlacklistedChannel(channelName)) return;
      for (let satDetails of satDetailsList) {
        if (/Sport\s*TV/i.test(channelName) && (satDetails.includes("30W") || /Hispasat/i.test(satDetails))) {
          satDetails = satDetails.replace(/\b12246\b/g, "12360");
        }
        if (/Eleven\s*Sports\s*[1-4]/i.test(channelName) && (satDetails.includes("13E") || /Hotbird/i.test(satDetails))) {
          satDetails = satDetails.replace(/\b11488\b/g, "10796").replace(/\bH\b/gi, "V");
        }
        const entry = `📺 ${channelName} [${satDetails}]`;
        if (!rawChannelsList.includes(entry)) rawChannelsList.push(entry);
      }
    });

    const cleanSatelliteChannels = processAndFilterChannels(rawChannelsList);
    if (cleanSatelliteChannels.length > 0) {
      matchesData.push({
        tournament: currentTournament,
        match: `${homeEn} v ${awayEn}`,
        homeEn,
        awayEn,
        homeArRaw,
        awayArRaw,
        time: cleanTime,
        channels: cleanSatelliteChannels,
        country1En: flagCountryOrComp,
        country2En: flagCountryOrComp,
      });
    }
  });

  if (matchesData.length === 0) {
    console.log("ℹ️ لا توجد مباريات لليوم بعد الفلترة.");
    return;
  }

  const teamsDict = await getTeamsDict(REPO_OWNER, REPO_NAME, SECRET_KEY);
  const cleanDict: Record<string, any> = {};
  for (const key in teamsDict) cleanDict[cleanKeyForDict(key)] = teamsDict[key];

  const oldMissingDict = await getMissingDict(REPO_OWNER, REPO_NAME);
  const cleanMissingDict: Record<string, any> = {};
  for (const key in oldMissingDict) cleanMissingDict[cleanKeyForDict(key)] = oldMissingDict[key];

  const missingKeysSet = new Set<string>();
  for (const m of matchesData) {
    const processedTourn = processTournamentName(m.tournament);
    if (!findInDict(processedTourn, cleanDict, "ar") && !findInDict(processedTourn, cleanMissingDict, "ar")) {
      missingKeysSet.add(processedTourn);
    }
    const teams = m.match.replace(/\s+vs\s+/gi, " v ").split(" v ");
    for (const t of teams) {
      const cleanT = removeAgeSuffix(t.trim());
      if (!findInDict(cleanT, cleanDict, "ar") && !findInDict(cleanT, cleanMissingDict, "ar")) {
        missingKeysSet.add(cleanT);
      }
    }
    for (const c of [m.country1En, m.country2En]) {
      if (c && !findInDict(c, cleanDict, "ar") && !findInDict(c, cleanMissingDict, "ar")) {
        missingKeysSet.add(removeAgeSuffix(c.trim()));
      }
    }
  }

  if (missingKeysSet.size > 0) {
    const aiResults = await translateBatchWithAI(Array.from(missingKeysSet), GROQ_API_KEY);
    let hasNewTranslations = false;
    for (const key in aiResults) {
      const item = aiResults[key];
      if (item?.ar && item?.en) {
        const cleanK = cleanKeyForDict(key);
        if (!cleanMissingDict[cleanK]) {
          cleanMissingDict[cleanK] = { en: cleanUnicodeTags(item.en), ar: cleanUnicodeTags(item.ar) };
          hasNewTranslations = true;
        }
      }
    }
    if (hasNewTranslations && GITHUB_TOKEN) {
      await uploadJsonDictToGitHub(
        "missing_translations.json",
        cleanMissingDict,
        "📋 تحديث المفقودات",
        GITHUB_TOKEN,
        repoConfig,
      );
    }
  }

  const clubContinentalMatchesToFetch: { teamEn: string; teamAr: string; tournament: string; countryHint?: string }[] = [];
  for (const m of matchesData) {
    const tournamentEn = processTournamentName(m.tournament);
    const tLower = tournamentEn.toLowerCase();
    const isClubContinental =
      !isNationalTournament(tournamentEn) &&
      (tLower.includes("champions league") ||
        tLower.includes("europa") ||
        tLower.includes("confederation cup") ||
        tLower.includes("conference") ||
        tLower.includes("caf") ||
        tLower.includes("afc") ||
        tLower.includes("club world cup") ||
        tLower.includes("intercontinental") ||
        tLower.includes("friendly club") ||
        tLower.includes("sudamericana") ||
        tLower.includes("libertadores"));

    if (isClubContinental && m.match.includes(" v ")) {
      const [t1, t2] = m.match.split(" v ").map((t: string) => removeAgeSuffix(t.trim()));
      clubContinentalMatchesToFetch.push({
        teamEn: findInDict(t1, cleanDict, "en") || findInDict(t1, cleanMissingDict, "en") || t1,
        teamAr: cleanArabicClubPrefixes(m.homeArRaw),
        tournament: tournamentEn,
        countryHint: m.country1En || "",
      });
      clubContinentalMatchesToFetch.push({
        teamEn: findInDict(t2, cleanDict, "en") || findInDict(t2, cleanMissingDict, "en") || t2,
        teamAr: cleanArabicClubPrefixes(m.awayArRaw),
        tournament: tournamentEn,
        countryHint: m.country2En || "",
      });
    }
  }

  const countriesDict = await getCountriesDict(REPO_OWNER, REPO_NAME);
  const resolvedTeamCountries: Record<string, { countryEn: string; countryAr: string }> = {};
  const teamsToFetchFromAI: typeof clubContinentalMatchesToFetch = [];

  for (const item of clubContinentalMatchesToFetch) {
    const baseKey = cleanKeyForDict(item.teamEn);
    const entry =
      countriesDict[baseKey] ||
      countriesDict[baseKey.replace(/\s+(fc|sc|cf|ac|afc|caf)\b/g, "").trim()] ||
      countriesDict[`${baseKey} fc`];

    const countryEn = (entry?.countryen || entry?.countryEn || "").trim();
    const countryAr = (entry?.countryar || entry?.countryAr || "").trim();
    if (countryEn && !INVALID_COUNTRIES.has(countryEn.toLowerCase())) {
      const obj = { countryEn, countryAr };
      resolvedTeamCountries[item.teamEn] = obj;
      if (baseKey) resolvedTeamCountries[baseKey] = obj;
    } else {
      teamsToFetchFromAI.push(item);
    }
  }

  const aiFetchedTeamCountries =
    teamsToFetchFromAI.length > 0 ? await fetchTeamCountriesWithAI(teamsToFetchFromAI, GROQ_API_KEY) : {};

  if (Object.keys(aiFetchedTeamCountries).length > 0 && GITHUB_TOKEN) {
    const updatedCountries = { ...countriesDict };
    let changed = false;
    for (const teamEnKey in aiFetchedTeamCountries) {
      const info = aiFetchedTeamCountries[teamEnKey];
      const cleanK = cleanKeyForDict(teamEnKey);
      const orig = teamsToFetchFromAI.find((t) => t.teamEn === teamEnKey);
      if (cleanK && info.countryEn) {
        updatedCountries[cleanK] = {
          en: teamEnKey,
          ar: orig?.teamAr || teamEnKey,
          countryen: info.countryEn,
          countryar: info.countryAr,
        };
        changed = true;
      }
    }
    if (changed) {
      await uploadJsonDictToGitHub("countries.json", updatedCountries, "🌍 تحديث قاموس الدول", GITHUB_TOKEN, repoConfig);
    }
  }

  const teamCountriesFinal = { ...resolvedTeamCountries, ...aiFetchedTeamCountries };
  const optimizedMatches = matchesData.map((m) => {
    const tournamentEn = processTournamentName(m.tournament);
    const standardized = m.match.replace(/\s+vs\s+/gi, " v ").replace(/\s+v\s+/gi, " v ");
    let matchEn = "";
    let matchAr = "";

    if (/\bdraw\b/i.test(m.match)) {
      matchEn = "draw v draw";
      matchAr = "قرعة × قرعة";
    } else if (standardized.includes(" v ")) {
      const [t1Raw, t2Raw] = standardized.split(" v ").map((t: string) => removeAgeSuffix(t.trim()));
      const t1En = findInDict(t1Raw, cleanDict, "en") || findInDict(t1Raw, cleanMissingDict, "en") || t1Raw;
      const t2En = findInDict(t2Raw, cleanDict, "en") || findInDict(t2Raw, cleanMissingDict, "en") || t2Raw;
      const t1Ar = (findInDict(t1Raw, cleanDict, "ar") || findInDict(t1Raw, cleanMissingDict, "ar") || cleanArabicClubPrefixes(m.homeArRaw) || t1En).replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
      const t2Ar = (findInDict(t2Raw, cleanDict, "ar") || findInDict(t2Raw, cleanMissingDict, "ar") || cleanArabicClubPrefixes(m.awayArRaw) || t2En).replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");

      if (isNationalTournament(tournamentEn)) {
        matchEn = `${t1En} v ${t2En}`;
        matchAr = `${t1Ar} × ${t2Ar}`;
      } else {
        const c1 = teamCountriesFinal[t1En] || teamCountriesFinal[cleanKeyForDict(t1En)];
        const c2 = teamCountriesFinal[t2En] || teamCountriesFinal[cleanKeyForDict(t2En)];
        const p1En = c1?.countryEn && c1.countryEn.toLowerCase() !== t1En.toLowerCase() ? `${t1En} (${c1.countryEn})` : t1En;
        const p2En = c2?.countryEn && c2.countryEn.toLowerCase() !== t2En.toLowerCase() ? `${t2En} (${c2.countryEn})` : t2En;
        const p1Ar = c1?.countryAr && c1.countryAr !== t1Ar ? `${t1Ar} (${c1.countryAr})` : t1Ar;
        const p2Ar = c2?.countryAr && c2.countryAr !== t2Ar ? `${t2Ar} (${c2.countryAr})` : t2Ar;
        matchEn = `${p1En} v ${p2En}`;
        matchAr = `${p1Ar} × ${p2Ar}`;
      }
    } else {
      const singleEn = findInDict(standardized, cleanDict, "en") || findInDict(standardized, cleanMissingDict, "en") || standardized;
      matchEn = singleEn;
      matchAr = findInDict(standardized, cleanDict, "ar") || findInDict(standardized, cleanMissingDict, "ar") || singleEn;
    }

    const tournamentEnFixed = findInDict(tournamentEn, cleanDict, "en") || findInDict(tournamentEn, cleanMissingDict, "en") || tournamentEn;
    const tournamentArFixed = (findInDict(tournamentEn, cleanDict, "ar") || findInDict(tournamentEn, cleanMissingDict, "ar") || tournamentEnFixed).replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
    const pureEn = cleanUnicodeTags(tournamentEnFixed).replace(/^[\p{Extended_Pictographic}\s]+/gu, "").trim();
    const pureAr = cleanUnicodeTags(tournamentArFixed).replace(/^[\p{Extended_Pictographic}\s]+/gu, "").trim();
    const prefix = getTournamentPrefix(pureEn);

    return {
      tournamentEn: `${prefix}${pureEn}`,
      tournamentAr: `${prefix}${pureAr}`,
      matchEn: cleanUnicodeTags(removeAgeSuffix(matchEn)),
      matchAr: cleanUnicodeTags(removeAgeSuffix(matchAr)),
      time: m.time,
      channels: m.channels,
    };
  });

  const grouped = new Map<string, typeof optimizedMatches>();
  for (const item of optimizedMatches) {
    const list = grouped.get(item.tournamentEn) || [];
    list.push(item);
    grouped.set(item.tournamentEn, list);
  }

  const filteredMatches: typeof optimizedMatches = [];
  for (const [, list] of grouped) {
    list.sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
    for (const current of list) {
      const prev = filteredMatches[filteredMatches.length - 1];
      if (prev && prev.tournamentEn === current.tournamentEn) {
        const prevMins = timeToMinutes(prev.time);
        const currMins = timeToMinutes(current.time);
        if (prevMins !== -1 && currMins !== -1 && currMins - prevMins < 30 && prev.matchEn === current.matchEn) {
          continue;
        }
      }
      filteredMatches.push(current);
    }
  }

  filteredMatches.sort((a, b) => getTournamentPriority(a.tournamentEn) - getTournamentPriority(b.tournamentEn));

  if (filteredMatches.length === 0) {
    console.log("ℹ️ لا توجد مباريات نهائية لليوم.");
    return;
  }

  const payload = { matches: filteredMatches };
  await uploadToMultipleCloudflare("matches", payload, SECRET_KEY, cfConfigs);

  if (GITHUB_TOKEN) {
    await uploadEncryptedToGitHub("matches2.json", payload, GITHUB_TOKEN, SECRET_KEY, repoConfig);
    if (UPLOAD_PLAIN_DATA) {
      await uploadPlainDataToGitHub("matches_plain.json", payload, GITHUB_TOKEN, repoConfig);
    }
  }

  const workersList = [
    Deno.env.get("MATCHAT4") || "",
    Deno.env.get("MATCHAT5") || "",
    Deno.env.get("MATCHAT7") || "",
    Deno.env.get("MATCHAT8") || "",
  ].filter(Boolean);

  await purgeAndWarmAllWorkers(workersList, PURGE_SECRET);
  console.log("🏆 اكتملت جميع العمليات!");
}

await handler();

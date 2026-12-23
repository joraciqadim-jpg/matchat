// scraper.ts
import { load } from "npm:cheerio";
import { chromium } from "npm:playwright@1.49.0";

// ==========================================
// ثوابت وقوائم التصفية
// ==========================================
const blacklist = [
  "iptv", "web", "player", "app", "stream", "test", "adult", "stream_off",
];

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
    let hours = parseInt(parts[0], 10);
    const minutes = parseInt(parts[1], 10);
    if (isNaN(hours) || isNaN(minutes)) return timeStr;
    hours = (hours - 3 + 24) % 24;
    return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}`;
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
  if (name.includes("world cup") || name.includes("champions league") || name.includes("uefa nations league") || name.includes("europa league") || name.includes("conference league") || name.includes("intercontinental") || name.includes("euro ") || name.includes("afcon") || name.includes("copa america") || name.includes("sudamericana") || name.includes("libertadores") || name.includes("caf") || name.includes("afc")) {
    return "🛡️ ";
  } else if (name.includes("cup") || name.includes("pokal") || name.includes("coppa") || name.includes("copa")) {
    return "🏆 ";
  } else if (name.includes("friendly") || name.includes("friendlies")) {
    return "✨ ";
  }
  const flags: Record<string, string> = {
    "albanian ": "🇦🇱 ", "algeria ": "🇩🇿 ", "argentine ": "🇦🇷 ", "argentinean ": "🇦🇷 ", "australian ": "🇦🇺 ", "austrian ": "🇦🇹 ", "azerbaijan ": "🇦🇿 ", belarus: "🇧🇾 ", "belgium ": "🇧🇪 ", "bosnia-herzegovina ": "🇧🇦 ", "brazilian ": "🇧🇷 ", "bulgarian ": "🇧🇬 ", "chinese ": "🇨🇳 ", "colombian ": "🇨🇴 ", "croatian ": "🇭🇷 ", "cypriot ": "🇨🇾 ", "czech ": "🇨🇿 ", "danish ": "🇩🇰 ", "dutch ": "🇳🇱 ", "egypt ": "🇪🇬 ", "egyptian ": "🇪🇬 ", "emirates ": "🇦🇪 ", "english ": "🇬🇧 ", "estonian ": "🇪🇪 ", "french ": "🇫🇷 ", "german ": "🇩🇪 ", "germany ": "🇩🇪 ", "greek ": "🇬🇷 ", "indian ": "🇮🇳 ", "iraq ": "🇮🇶 ", "irish ": "🇮🇪 ", "italian ": "🇮🇹 ", "japan ": "🇯🇵 ", "kazakhstan ": "🇰🇿 ", "lithuanian ": "🇱🇹 ", "major league soccer (mls)": "🇺🇸 ", "malaysian ": "🇲🇾 ", "mexico ": "🇲🇽 ", "montenegrin ": "🇲🇪 ", "moroccan ": "🇲🇦 ", "morocco ": "🇲🇦 ", "national women's soccer league": "🇺🇸 ", "north macedonian ": "🇲🇰 ", "norwegian ": "🇳🇴 ", "nwsl ": "🇺🇸 ", "usa ": "🇺🇸 ", "polish ": "🇵🇱 ", "portugal ": "🇵🇹 ", "portuguese ": "🇵🇹 ", "qatar ": "🇶🇦 ", "romanian ": "🇷🇴 ", "russian ": "🇷🇺 ", "saudi ": "🇸🇦 ", "scottish ": "🏴󠁧󠁢󠁳󠁣󠁴󠁿 ", "serbian ": "🇷🇸 ", "slovak ": "🇸🇰 ", "slovenian ": "🇸🇮 ", "south african ": "🇿🇦 ", "south korean ": "🇰🇷 ", "spanish ": "🇪🇸 ", "swedish ": "🇸🇪 ", "swiss ": "🇨🇭 ", "tunisia ": "🇹🇳 ", "turkey ": "🇹🇷 ", "uae ": "🇦🇪 ", "ukrainian ": "🇺🇦 ", "uruguay ": "🇺🇾 ", "uzbekistan ": "🇺🇿 ",
  };
  for (const key in flags) {
    if (name.includes(key)) return flags[key];
  }
  return "🏁 ";
}

function isNationalTournament(tournamentEn: string): boolean {
  const t = tournamentEn.toLowerCase();
  if (t.includes("champions league") || t.includes("europa league") || t.includes("conference league") || t.includes("confederation cup") || t.includes("libertadores") || t.includes("sudamericana") || t.includes("intercontinental")) return false;
  const nationalKeywords = ["world cup", "euro ", "africa cup of nations", "nations league", "afcon", "can", "copa america", "gold cup", "asian cup", "international friendly", "qualifier", "qualification", "تصفيات"];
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
  const patterns = [/^(إيه|ايه|إي|اي|أيه|أي)\s*(سي|سي\.)\s+/i, /^(إف|اف|أف|ف)\s*(سي|سي\.)\s+/i, /^(إس|اس|أس)\s*(سي|سي\.)\s+/i, /^(آر|ار|إر|أر)\s*(سي|سي\.)\s+/i, /^(بي)\s*(إس|اس|أس)\s*(في|في\.)\s+/i, /^(أز|از|إز)\s+/i, /^(سي)\s*(إف|اف|أف)\s+/i, /^(نادي|فريق)\s+/i];
  const endPatterns = [/\s+(إيه|ايه|إي|اي|أيه|أي)\s*(سي|سي\.)$/i, /\s+(إف|اف|أف|ف)\s*(سي|سي\.)$/i, /\s+(إس|اس|أس)\s*(سي|سي\.)$/i, /\s+(آر|ار|إر|أر)\s*(سي|سي\.)$/i, /\s+(بي)\s*(إس|اس|أس)\s*(في|في\.)$/i, /\s+(أز|از|إز)$/i, /\s+(سي)\s*(إف|اف|أف)$/i];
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

function findInDict(rawName: string, dict: Record<string, any>, field: "ar" | "en" = "ar"): string | null {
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
  if (parts.length > 2) return `${parts[0].trim()} - ${parts[1].trim()}`;
  else if (parts.length === 2) return parts[0].trim();
  return parts[0].trim();
}

function extractChannelName($row: any): string {
  let name = $row.find(".sch-ch-name strong").text().trim() || $row.find(".sch-ch-name a").text().trim() || $row.find(".sch-ch-name").text().trim();
  name = convertArabicToEnglishDigits(name);
  const hasEnglishLetters = /[a-zA-Z]/.test(name);
  if (hasEnglishLetters) name = name.replace(/[\u0600-\u06FF]+/g, "");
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

function processAndFilterChannels(rawChannels: string[]): string[] {
  const finalChannels: string[] = [];
  for (let entry of rawChannels) {
    entry = convertArabicToEnglishDigits(entry);
    const bracketIndex = entry.indexOf("[");
    const channelNamePart = bracketIndex !== -1 ? entry.substring(0, bracketIndex) : entry;
    if (/[a-zA-Z]/.test(channelNamePart)) entry = entry.replace(/[\u0600-\u06FF]+/g, "");
    const entryLower = entry.toLowerCase();
    if (entryLower.includes("_اونلاين") || entryLower.includes("[online]") || entryLower.includes("[local]") || entryLower.includes("تطبيق") || entryLower.includes(" app") || entryLower.includes("stream") || entryLower.includes("player") || entryLower.includes("web")) continue;
    entry = entry.replace(/_عادية|_مجانية|_اونلاين/g, "").trim();
    const lastOpenBracket = entry.lastIndexOf("[");
    const lastCloseBracket = entry.lastIndexOf("]");
    if (lastOpenBracket !== -1 && lastCloseBracket > lastOpenBracket) {
      let baseChannel = entry.substring(0, lastOpenBracket).trim();
      const satDetails = entry.substring(lastOpenBracket + 1, lastCloseBracket).trim();
      baseChannel = baseChannel.replace(/\[.*?\]/g, "").replace(/\s+/g, " ").trim();
      const satList = satDetails.split("|").map((s) => s.trim()).filter(Boolean);
      for (const sat of satList) {
        const satLower = sat.toLowerCase();
        if (satLower === "online" || satLower === "local" || satLower.includes("dtt") || satLower.includes("terrestrial") || satLower.includes("internet")) continue;
        const formatted = `${baseChannel} [${sat}]`;
        if (!finalChannels.includes(formatted)) finalChannels.push(formatted);
      }
    } else {
      let cleanEntry = entry.replace(/\[.*?\]/g, "").replace(/\s+/g, " ").trim();
      if (!finalChannels.includes(cleanEntry)) finalChannels.push(cleanEntry);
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
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, cryptoKey, data);
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(encrypted), iv.length);
  return btoa(String.fromCharCode(...combined));
}

async function decryptData(encryptedB64: string, secretKeyStr: string) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest("SHA-256", encoder.encode(secretKeyStr));
  const cryptoKey = await crypto.subtle.importKey("raw", keyHash, { name: "AES-GCM" }, false, ["decrypt"]);
  const binaryString = atob(encryptedB64);
  const combined = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) combined[i] = binaryString.charCodeAt(i);
  const iv = combined.slice(0, 12);
  const encrypted = combined.slice(12);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, cryptoKey, encrypted);
  return new TextDecoder().decode(decrypted);
}

async function checkAndSetCooldown(cfConfig: any, secretKey: string, cooldownMinutes: number = 2): Promise<boolean> {
  if (!cfConfig.ACCOUNT_ID || !cfConfig.NAMESPACE_ID || !cfConfig.API_TOKEN) return true;
  const keyName = "last_run_timestamp";
  const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${cfConfig.ACCOUNT_ID}/storage/kv/namespaces/${cfConfig.NAMESPACE_ID}/values/${keyName}`;
  try {
    const res = await fetch(cfUrl, { headers: { Authorization: `Bearer ${cfConfig.API_TOKEN}` } });
    if (res.ok) {
      const encryptedWrapper = await res.json();
      if (encryptedWrapper.data) {
        const decryptedStr = await decryptData(encryptedWrapper.data, secretKey);
        const lastRunTime = parseInt(decryptedStr, 10);
        const now = Date.now();
        const diffMinutes = (now - lastRunTime) / (1000 * 60);
        if (diffMinutes < cooldownMinutes) {
          console.log(`🛡️ [صمام الأمان] تم التشغيل مؤخراً قبل ${diffMinutes.toFixed(1)} دقيقة.`);
          return false;
        }
      }
    }
  } catch (e: any) {
    console.warn("⚠️ تعذر القراءة من صمام الأمان:", e.message);
  }
  try {
    const payload = JSON.stringify({ data: await encryptData(Date.now().toString(), secretKey) });
    await fetch(cfUrl, { method: "PUT", headers: { Authorization: `Bearer ${cfConfig.API_TOKEN}`, "Content-Type": "application/json" }, body: payload });
  } catch (e: any) {
    console.error("⚠️ فشل تحديث وقت صمام الأمان:", e.message);
  }
  return true;
}

async function purgeAndWarmAllWorkers(workerUrls: string[], purgeSecret: string) {
  console.log("🔄 جاري تفريغ وتسخين الكاش لجميع الـ Workers...");
  const requests = workerUrls.map(async (url, index) => {
    if (!url) return;
    const baseUrl = url.replace(/\/+$/, "");
    try {
      const res = await fetch(`${baseUrl}/purge`, { method: "POST", headers: { "X-Purge-Secret": purgeSecret } });
      if (res.ok) console.log(`🔥 [نجاح] تم تسخين الكاش لـ Worker #${index + 1}`);
      else console.warn(`⚠️ [فشل] لم يتم تسخين الكاش لـ Worker #${index + 1}`);
    } catch (err: any) {
      console.error(`❌ [خطأ] تعذر الاتصال بـ Worker #${index + 1}`);
    }
  });
  await Promise.all(requests);
}

async function uploadToMultipleCloudflare(keyName: string, data: any, secretKey: string, cfConfigs: any[]) {
  const jsonString = JSON.stringify(data);
  const encryptedString = await encryptData(jsonString, secretKey);
  const payload = JSON.stringify({ data: encryptedString });
  const uploadPromises = cfConfigs.map(async (cf, index) => {
    if (!cf.ACCOUNT_ID || !cf.NAMESPACE_ID || !cf.API_TOKEN) return;
    const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${cf.ACCOUNT_ID}/storage/kv/namespaces/${cf.NAMESPACE_ID}/values/${keyName}`;
    try {
      const response = await fetch(cfUrl, { method: "PUT", headers: { Authorization: `Bearer ${cf.API_TOKEN}`, "Content-Type": "application/json" }, body: payload });
      if (response.ok) console.log(`🚀 [Cloudflare #${index + 1}] تم التحديث بنجاح!`);
    } catch (err: any) {
      console.error(`💥 [Cloudflare #${index + 1}] خطأ:`, err.message);
    }
  });
  await Promise.all(uploadPromises);
}

async function uploadEncryptedToGitHub(filePath: string, data: any, token: string, secretKey: string, repo: any) {
  const jsonString = JSON.stringify(data);
  const encryptedString = await encryptData(jsonString, secretKey);
  const payload = JSON.stringify({ data: encryptedString });
  const base64Content = btoa(unescape(encodeURIComponent(payload)));
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  let sha = "";
  try {
    const getRes = await fetch(url, { headers: { Authorization: `Bearer ${token}`, "User-Agent": "Mozilla/5.0" } });
    if (getRes.ok) { const oldData = await getRes.json(); sha = oldData.sha; }
  } catch (e) {}
  const response = await fetch(url, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" }, body: JSON.stringify({ message: "🤖 تحديث تلقائي للماتشات المشفرة", content: base64Content, sha: sha || undefined }) });
  if (response.ok) console.log(`🚀 [GitHub] تم تحديث الملف المشفر (${filePath}) بنجاح!`);
  else console.error(`❌ فشل رفع GitHub: ${await response.text()}`);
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
          const parsedDict = JSON.parse(decryptedString);
          console.log(`✅ تم فك تشفير القاموس! عدد المفاتيح: ${Object.keys(parsedDict).length}`);
          return parsedDict;
        } catch (e: any) { console.warn("⚠️ فشل فك تشفير القاموس:", e.message); return {}; }
      }
      console.log("✅ تم جلب قاموس الترجمة (نص عادي).");
      return data;
    }
  } catch (e: any) { console.error("⚠️ فشل جلب قاموس الفرق:", e.message); }
  return {};
}

async function getMissingDict(owner: string, repo: string): Promise<Record<string, any>> {
  try {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/main/missing_translations.json`;
    const res = await fetch(rawUrl);
    if (res.ok) { console.log("📋 تم جلب الكلمات المفقودة."); return (await res.json()) || {}; }
  } catch (e) { console.log("ℹ️ لم يتم العثور على ملف كلمات مفقودة."); }
  return {};
}

async function getCountriesDict(owner: string, repo: string): Promise<Record<string, any>> {
  try {
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/main/countries.json`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const data = await res.json();
      console.log("🌍 تم جلب قاموس الدول.");
      const normalizedDict: Record<string, any> = {};
      for (const key in data) { const cleanK = cleanKeyForDict(key); if (cleanK) normalizedDict[cleanK] = data[key]; }
      return normalizedDict;
    }
  } catch (e) { console.log("ℹ️ لم يتم العثور على countries.json."); }
  return {};
}

async function uploadCountriesDictToGitHub(filePath: string, data: Record<string, any>, token: string, repo: any) {
  const jsonString = JSON.stringify(data, null, 2);
  const base64Content = btoa(unescape(encodeURIComponent(jsonString)));
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  let sha = "";
  try {
    const getRes = await fetch(url, { headers: { Authorization: `Bearer ${token}`, "User-Agent": "Mozilla/5.0" } });
    if (getRes.ok) { const oldData = await getRes.json(); sha = oldData.sha; }
  } catch (e) {}
  const response = await fetch(url, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" }, body: JSON.stringify({ message: "🌍 تحديث قاموس الدول", content: base64Content, sha: sha || undefined }) });
  if (response.ok) console.log(`🌍 [GitHub] تم تحديث ملف الدول (${filePath})!`);
  else console.error(`💥 [GitHub] فشل تحديث الدول: ${await response.text()}`);
}

async function uploadPlainDataToGitHub(filePath: string, data: any, token: string, repo: any) {
  const jsonString = JSON.stringify(data, null, 2);
  const base64Content = btoa(unescape(encodeURIComponent(jsonString)));
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  let sha = "";
  try {
    const getRes = await fetch(url, { headers: { Authorization: `Bearer ${token}`, "User-Agent": "Mozilla/5.0" } });
    if (getRes.ok) { const oldData = await getRes.json(); sha = oldData.sha; }
  } catch (e) {}
  const response = await fetch(url, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" }, body: JSON.stringify({ message: "📄 تحديث المباريات غير المشفر", content: base64Content, sha: sha || undefined }) });
  if (response.ok) console.log(`📄 [GitHub] تم رفع الملف غير المشفر (${filePath})!`);
  else console.error(`💥 [GitHub] فشل رفع الملف: ${await response.text()}`);
}

async function uploadMissingDictToGitHub(filePath: string, data: Record<string, any>, token: string, repo: any) {
  const jsonString = JSON.stringify(data, null, 2);
  const base64Content = btoa(unescape(encodeURIComponent(jsonString)));
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  let sha = "";
  try {
    const getRes = await fetch(url, { headers: { Authorization: `Bearer ${token}`, "User-Agent": "Mozilla/5.0" } });
    if (getRes.ok) { const oldData = await getRes.json(); sha = oldData.sha; }
  } catch (e) {}
  const response = await fetch(url, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" }, body: JSON.stringify({ message: `📋 تحديث المفقودات (${filePath})`, content: base64Content, sha: sha || undefined }) });
  if (response.ok) console.log(`📋 [GitHub] تم تحديث المفقودات (${filePath})!`);
  else console.error(`💥 [GitHub] فشل تحديث المفقودات: ${await response.text()}`);
}

// ==========================================
// دوال الذكاء الاصطناعي عبر Groq
// ==========================================
async function translateBatchWithAI(texts: string[], groqApiKey?: string): Promise<Record<string, any>> {
  if (texts.length === 0) return {};
  const emptyStructure: Record<string, any> = {};
  texts.forEach((text) => { emptyStructure[text] = { en: "", ar: "" }; });
  const systemPrompt = `You are an expert Arabic sports translator for football. Fill out the JSON object with corrected English ("en") and standard Arabic ("ar"). RULES: 1. Standard Arabic ONLY (No Persian chars). 2. UAE -> "الإمارات". 3. Clean Club Names (No FC, SC, نادي prefixes). EXCEPTION: "St." -> "سانت". 4. Commentary Names: "CSKA" -> "سيسكا". 5. League Divisions: "Serie A" -> "الممتاز", "Primera Division" -> "الممتاز". Return ONLY valid JSON.`;
  if (!groqApiKey) { console.warn("⚠️ لا يوجد GROQ_API_KEY، تخطي الترجمة."); return {}; }
  try {
    console.log("🤖 الترجمة عبر Groq مباشرة...");
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: JSON.stringify(emptyStructure) }],
        temperature: 0.0,
        response_format: { type: "json_object" },
      }),
    });
    if (!response.ok) throw new Error(`Groq HTTP ${response.status}: ${await response.text()}`);
    const result = await response.json();
    const parsed = JSON.parse(result.choices[0].message.content);
    console.log("✅ تمت الترجمة بنجاح عبر Groq.");
    for (const key in parsed) {
      if (parsed[key] && parsed[key].ar) {
        let arClean = cleanUnicodeTags(parsed[key].ar).replace(/پ/g, "ب").replace(/ڤ/g, "ف").replace(/[^\u0600-\u06FF\s0-9\/\-]/g, "").replace(/\s+/g, " ").trim();
        parsed[key].ar = cleanArabicClubPrefixes(arClean);
      }
    }
    return parsed;
  } catch (error: any) {
    console.error("❌ فشل Groq:", error?.message || error);
    return {};
  }
}

async function fetchTeamCountriesWithAI(
  clubMatches: { teamEn: string; teamAr: string; tournament: string; countryHint?: string }[],
  groqApiKey?: string,
): Promise<Record<string, { countryEn: string; countryAr: string }>> {
  if (!clubMatches || clubMatches.length === 0) return {};
  if (!groqApiKey) { console.warn("⚠️ لا يوجد GROQ_API_KEY، تخطي استخراج الدول."); return {}; }
  const uniqueTeamsMap = new Map<string, { teamEn: string; teamAr: string; tournament: string; countryHint?: string }>();
  for (const item of clubMatches) { if (!uniqueTeamsMap.has(item.teamEn)) uniqueTeamsMap.set(item.teamEn, item); }
  const uniqueTeams = Array.from(uniqueTeamsMap.values());
  const prompt = `Identify the correct home COUNTRY (sovereign state only) for each team. FORBIDDEN: Continents/Regions (Africa, Asia, Europe, CAF, AFC, Middle East). If unsure, return empty strings. UAE -> "الإمارات". Use both En/Ar names + tournament context. Input:\n${JSON.stringify(uniqueTeams, null, 2)}`;
  try {
    console.log("🌍 استخراج دول الأندية عبر Groq...");
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "system", content: "Extract correct team countries into valid JSON. Never return continents." }, { role: "user", content: prompt }],
        response_format: { type: "json_object" },
        temperature: 0.1,
      }),
    });
    if (!response.ok) throw new Error(`Groq HTTP ${response.status}`);
    const result = await response.json();
    const parsed: Record<string, { countryEn: string; countryAr: string }> = JSON.parse(result.choices[0].message.content);
    const cleanedResult: Record<string, { countryEn: string; countryAr: string }> = {};
    const invalidCountries = ["africa", "asia", "europe", "south america", "north america", "oceania", "middle east", "caf", "afc", "uefa", "conmebol", "concacaf", "ofc"];
    for (const key in parsed) {
      if (parsed[key]) {
        let countryEn = cleanUnicodeTags(parsed[key].countryEn || "").trim();
        let countryAr = cleanUnicodeTags(parsed[key].countryAr || "").trim();
        if (invalidCountries.includes(countryEn.toLowerCase()) || !countryEn) { countryEn = ""; countryAr = ""; }
        countryAr = countryAr.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات").trim();
        if (countryEn) cleanedResult[key] = { countryEn, countryAr };
      }
    }
    console.log(`✅ تم استخراج دول ${Object.keys(cleanedResult).length} نادي.`);
    return cleanedResult;
  } catch (err: any) {
    console.warn("⚠️ تعذر استخراج دول الأندية:", err?.message);
    return {};
  }
}

// ==========================================
// الدالة الرئيسية
// ==========================================
export async function handler() {
  console.log("🚀 انطلاق سكريبت جلب البيانات عبر GitHub Actions...");

  const TARGET_URL = Deno.env.get("TARGET_URL")!;
  const GITHUB_TOKEN = Deno.env.get("GITHUB_TOKEN")!;
  const REPO_OWNER = "joraciqadim-jpg";
  const REPO_NAME = "matchat";
  const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY");
  const SECRET_KEY = Deno.env.get("SECRET_KEY")!;
  const PURGE_SECRET = Deno.env.get("PURGE_SECRET") || "";

  const cfConfigs = [
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID4"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID4"), API_TOKEN: Deno.env.get("CF_API_TOKEN4") },
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID5"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID5"), API_TOKEN: Deno.env.get("CF_API_TOKEN5") },
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID7"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID7"), API_TOKEN: Deno.env.get("CF_API_TOKEN7") },
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID8"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID8"), API_TOKEN: Deno.env.get("CF_API_TOKEN8") },
  ];

  const canRun = await checkAndSetCooldown(cfConfigs[0], SECRET_KEY, 2);
  if (!canRun) return;

  const repoConfig = { OWNER: REPO_OWNER, NAME: REPO_NAME };
  const KEY_NAME = "matches";
  const ENCRYPTED_FILE_PATH = "matches2.json";
  const PLAIN_FILE_PATH = "matches_plain.json";
  const MISSING_FILE_PATH = "missing_translations.json";
  const COUNTRIES_FILE_PATH = "countries.json";

  // ============================================
  // 🌐 المرحلة 1: تجاوز Cloudflare Turnstile
  // ============================================
  let html = "";
  let successFetch = false;
  console.log("🌐 محاولة تجاوز Cloudflare Turnstile...");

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

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    locale: "ar-SA",
    timezoneId: "Asia/Riyadh",
  });

  const page = await context.newPage();

  await page.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
    window.chrome = { runtime: {} };
    Object.defineProperty(navigator, "plugins", { get: () => [1, 2, 3, 4, 5] });
    Object.defineProperty(navigator, "languages", { get: () => ["ar-SA", "ar", "en-US", "en"] });
  });

  try {
    console.log("📡 جاري الاتصال بالموقع...");
    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
    console.log("✅ تم تحميل DOM الأساسي.");

    console.log("⏳ انتظار ظهور Turnstile (حتى 20 ثانية)...");
    let turnstileAppeared = false;
    try {
      await page.waitForSelector("iframe[src*='challenges.cloudflare.com'], #lf-human-check, .lf-widget", { timeout: 20000 });
      turnstileAppeared = true;
      console.log("✅ ظهر Turnstile widget!");
    } catch {
      console.log("ℹ️ لم يظهر Turnstile خلال 20 ثانية - ربما تم تجاوزه تلقائياً.");
    }

    if (turnstileAppeared) {
      console.log("⏳ انتظار 3 ثوانٍ إضافية حتى يصبح Turnstile تفاعلياً...");
      await page.waitForTimeout(3000);

      const frames = page.frames();
      let clicked = false;
      for (const frame of frames) {
        if (frame.url().includes("challenges.cloudflare.com")) {
          console.log("🔍 تم العثور على iframe Cloudflare...");
          try {
            const checkbox = await frame.waitForSelector("input[type='checkbox'], .cf-turnstile-checkbox, [role='checkbox'], .t-ic", { timeout: 5000 });
            if (checkbox) {
              await checkbox.click();
              console.log("✅ تم النقر على checkbox Turnstile!");
              clicked = true;
              break;
            }
          } catch (err) {
            console.warn("⚠️ لم يتم العثور على checkbox داخل iframe:", err.message);
          }
        }
      }

      if (!clicked) {
        try {
          const iframe = await page.$("iframe[src*='challenges.cloudflare.com']");
          if (iframe) {
            const box = await iframe.boundingBox();
            if (box) {
              await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
              console.log("✅ تم النقر على iframe Turnstile مباشرة!");
              clicked = true;
            }
          }
        } catch (err) {
          console.warn("⚠️ فشل النقر البديل:", err.message);
        }
      }

      if (clicked) {
        console.log("⏳ انتظار حل التحدي (حتى 15 ثانية)...");
        try {
          await Promise.race([
            page.waitForSelector(".sch-match[data-match-card]", { timeout: 15000 }),
            page.waitForSelector("#lf-human-check", { state: "detached", timeout: 15000 }),
          ]);
          console.log("✅ تم حل التحدي!");
        } catch {
          console.warn("⚠️ انتهاء مهلة حل التحدي.");
        }
      }
    }

    console.log("⏳ انتظار ظهور بطاقات المباريات...");
    try {
      await page.waitForSelector(".sch-match[data-match-card]", { timeout: 15000 });
      console.log("✅ ظهرت بطاقات المباريات!");
    } catch {
      console.warn("⚠️ لم تظهر بطاقات المباريات خلال 15 ثانية.");
    }

    await page.waitForTimeout(3000);
    html = await page.content();
    console.log(`📦 حجم HTML: ${html.length} بايت`);

    const hasTurnstile = html.includes("lf-human-check") || html.includes("turnstile");
    const hasMatches = html.includes("sch-match") || html.includes("match-card");
    console.log(`🔍 Turnstile موجود: ${hasTurnstile ? "❌ (لم يُحل)" : "✅ (تم التجاوز)"}`);
    console.log(`🔍 مباريات موجودة: ${hasMatches ? "✅ نعم" : "❌ لا"}`);

    if (hasMatches && html.length > 100000) {
      successFetch = true;
      console.log("✅ تم جلب البيانات بنجاح!");
    } else {
      console.warn("⚠️ المحتوى غير كافٍ، محاولة fallback...");
      const SCRAPINGBEE_KEY = Deno.env.get("SCRAPINGBEE_KEY");
      if (SCRAPINGBEE_KEY) {
        console.log("🔄 استخدام ScrapingBee كبديل...");
        const response = await fetch(`https://app.scrapingbee.com/api/v1/?api_key=${SCRAPINGBEE_KEY}&url=${encodeURIComponent(TARGET_URL)}&stealth_proxy=true&js_render=true`);
        if (response.ok) {
          html = await response.text();
          successFetch = true;
          console.log(`✅ ScrapingBee: ${html.length} بايت`);
        }
      }
    }

    if (!successFetch) {
      await page.screenshot({ path: "turnstile-debug.png", fullPage: true });
      console.log("📸 تم حفظ screenshot للتشخيص");
    }
  } catch (err: any) {
    console.error("💥 فشل تجاوز Turnstile:", err.message);
  } finally {
    await browser.close();
  }

  if (!successFetch || !html) {
    console.error("💥 تعذر جلب البيانات.");
    return;
  }

  // ============================================
  // 🔍 المرحلة 2: تشخيص بنية HTML
  // ============================================
  try {
    const $ = load(html);
    const matchesData: any[] = [];

    console.log("\n========== 🔍 تشخيص بنية HTML ==========");
    console.log(`📊 حجم HTML: ${html.length} بايت`);

    const diagnosticSelectors = [
      "article.sch-match[data-match-card]",
      ".sch-match[data-match-card]",
      ".sch-match",
      "[data-match-card]",
      "[data-match-id]",
      ".match-card",
      "article.match",
      "div.match",
    ];

    for (const selector of diagnosticSelectors) {
      const count = $(selector).length;
      if (count > 0) {
        console.log(`✅ وجد ${count} عنصر بـ: ${selector}`);
        const firstEl = $(selector).first();
        console.log(`   └─ HTML: ${firstEl.html()?.substring(0, 300) || "empty"}`);
        console.log(`   └─ Attributes: ${JSON.stringify(firstEl[0]?.attribs || {})}`);
      }
    }

    const elementsWithDate = $("[data-server-date]").length;
    console.log(`\n📅 عناصر بـ data-server-date: ${elementsWithDate}`);
    if (elementsWithDate > 0) {
      $("[data-server-date]").slice(0, 3).each((i, el) => {
        const date = $(el).attr("data-server-date");
        const time = $(el).attr("data-server-time");
        console.log(`   └─ [${i}] date="${date}" time="${time}"`);
      });
    }

    const elementsWithLeague = $("[data-league-title]").length;
    console.log(`\n🏆 عناصر بـ data-league-title: ${elementsWithLeague}`);
    if (elementsWithLeague > 0) {
      $("[data-league-title]").slice(0, 3).each((i, el) => {
        const title = $(el).attr("data-league-title");
        console.log(`   └─ [${i}] league="${title}"`);
      });
    }

    const now = new Date();
    const todayUTC = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;
    const todayAdjusted = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    const todayAdjustedStr = `${todayAdjusted.getUTCFullYear()}-${String(todayAdjusted.getUTCMonth() + 1).padStart(2, "0")}-${String(todayAdjusted.getUTCDate()).padStart(2, "0")}`;
    console.log(`\n📅 تاريخ اليوم (UTC): ${todayUTC}`);
    console.log(`📅 تاريخ اليوم (بعد طرح 3 ساعات): ${todayAdjustedStr}`);

    console.log("\n🧪 اختبار isMatchToday على أول 5 عناصر:");
    $("[data-server-date]").slice(0, 5).each((i, el) => {
      const $el = $(el);
      const serverDate = $el.attr("data-server-date");
      const serverTime = $el.attr("data-server-time");
      const result = isMatchToday($el);
      console.log(`   └─ [${i}] date="${serverDate}" time="${serverTime}" → isMatchToday: ${result}`);
    });

    console.log("==========================================\n");

    // ============================================
    // 🎯 المرحلة 3: معالجة المباريات
    // ============================================
    const matchCards = $("article.sch-match[data-match-card], .sch-match[data-match-card]");
    console.log(`📦 إجمالي بطاقات المباريات: ${matchCards.length}`);

    if (matchCards.length === 0) {
      console.error("❌ لم يتم العثور على أي بطاقات مباريات بالمحددات الأصلية!");
      return;
    }

    const parseSatDetailsFromFullChannels = (fullChannelsAttr: string): Map<string, string[]> => {
      const channelSatMap = new Map<string, string[]>();
      if (!fullChannelsAttr) return channelSatMap;
      let htmlContent = "";
      try { htmlContent = JSON.parse(fullChannelsAttr); }
      catch {
        try { htmlContent = fullChannelsAttr.replace(/^"+|"+$/g, "").replace(/\\"/g, '"').replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))); }
        catch { return channelSatMap; }
      }
      const $full = load(htmlContent);
      const addSatEntry = (channelName: string, satDetails: string) => {
        if (!channelName || !satDetails) return;
        const existing = channelSatMap.get(channelName) || [];
        if (!existing.includes(satDetails)) { existing.push(satDetails); channelSatMap.set(channelName, existing); }
      };
      const formatSatAndTp = (satLabelInput: string, tpInput: string) => {
        let formattedSatLabel = satLabelInput.trim();
        let tp = tpInput.trim();
        const degreeMatch = formattedSatLabel.match(/(\d+(?:\.\d+)?\s*[E|W])/i) || tp.match(/(\d+(?:\.\d+)?\s*[E|W])/i);
        let degreeStr = degreeMatch ? degreeMatch[1].replace(/\s+/g, "").toUpperCase() : "";
        let satNameOnly = formattedSatLabel.replace(/\d+(?:\.\d+)?\s*[E|W].*/i, "").replace(/[^a-zA-Z\s-]/g, "").trim();
        satNameOnly = satNameOnly.split(/\s+/).filter(Boolean).join("-");
        if (satNameOnly && degreeStr) formattedSatLabel = `${satNameOnly} ${degreeStr}`;
        else if (satNameOnly) formattedSatLabel = satNameOnly;
        if (degreeStr) { const degRegex = new RegExp(`${degreeStr.replace(".", "\\.")}\\s*`, "gi"); tp = tp.replace(degRegex, "").trim(); }
        if (formattedSatLabel && formattedSatLabel.toLowerCase() !== "local") return `${formattedSatLabel} ${tp}`.replace(/\s+/g, " ").trim();
        else if (tp) return tp;
        return "Local";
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
          let tp = $row.find(".sch-ch-tp").first().text().trim();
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

    matchCards.each((_, el) => {
      const $el = $(el);
      if (!isMatchToday($el)) return;

      const $leagueHeader = $el.closest(".sch-league");
      const $compFlagImg = $leagueHeader.find(".sch-competition-flag img");
      const flagCountryOrComp = cleanUnicodeTags($compFlagImg.attr("title") || $compFlagImg.attr("alt") || "").trim();
      const rawLeagueTitle = cleanUnicodeTags($el.attr("data-league-title") || $leagueHeader.find(".sch-league-left .sch-i18n-name").attr("data-i18n-en") || $leagueHeader.find(".sch-league-left .sch-i18n-name").text().trim() || "Unknown Tournament").trim();
      let currentTournament = rawLeagueTitle;
      if (flagCountryOrComp && !rawLeagueTitle.toLowerCase().includes(flagCountryOrComp.toLowerCase())) currentTournament = `${flagCountryOrComp} ${rawLeagueTitle}`;

      const serverTime = $el.attr("data-server-time") || "";
      const displayTime = $el.find(".sch-time").first().text().trim();
      const rawTime = serverTime || displayTime;
      const cleanTime = subtract3Hours(rawTime);

      const $home = $el.find(".sch-compact-team-home .sch-i18n-name").first();
      const $away = $el.find(".sch-compact-team-away .sch-i18n-name").first();
      const homeEn = cleanUnicodeTags($home.attr("data-i18n-en") || $home.text().trim() || "");
      const awayEn = cleanUnicodeTags($away.attr("data-i18n-en") || $away.text().trim() || "");
      const homeArRaw = cleanUnicodeTags($home.attr("data-i18n-ar") || $home.text().trim() || "");
      const awayArRaw = cleanUnicodeTags($away.attr("data-i18n-ar") || $away.text().trim() || "");

      if (!homeEn || !awayEn) return;
      const matchName = `${homeEn} v ${awayEn}`;
      let country1En = flagCountryOrComp;
      let country2En = flagCountryOrComp;

      if (country1En.toLowerCase().includes("israel") || country2En.toLowerCase().includes("israel") || homeEn.toLowerCase().includes("israel") || awayEn.toLowerCase().includes("israel")) return;

      const fullChannelsAttr = $el.attr("data-full-channels") || "";
      const channelSatMap = parseSatDetailsFromFullChannels(fullChannelsAttr);
      const rawChannelsList: string[] = [];

      channelSatMap.forEach((satDetailsList, channelName) => {
        if (!channelName || channelName.length < 1 || channelName.toLowerCase().includes("live ($/geo/r)") || blacklist.some((badWord) => channelName.toLowerCase().includes(badWord))) return;
        for (let satDetails of satDetailsList) {
          if (/Sport\s*TV/i.test(channelName) && (satDetails.includes("30W") || /Hispasat/i.test(satDetails))) satDetails = satDetails.replace(/\b12246\b/g, "12360");
          if (/Eleven\s*Sports\s*[1-4]/i.test(channelName) && (satDetails.includes("13E") || satDetails.includes("13.0E") || /Hotbird/i.test(satDetails))) satDetails = satDetails.replace(/\b11488\b/g, "10796").replace(/\bH\b/gi, "V");
          const entry = `📺 ${channelName} [${satDetails}]`;
          if (!rawChannelsList.includes(entry)) rawChannelsList.push(entry);
        }
      });

      const cleanSatelliteChannels = processAndFilterChannels(rawChannelsList);
      if (cleanSatelliteChannels.length > 0) {
        matchesData.push({ tournament: currentTournament, match: matchName, homeEn, awayEn, homeArRaw, awayArRaw, time: cleanTime, channels: cleanSatelliteChannels, country1En, country2En });
        console.log(`✅ تمت إضافة مباراة: ${matchName} - ${currentTournament}`);
      }
    });

    console.log(`\n📊 إجمالي المباريات المعالجة: ${matchesData.length}`);
    if (matchesData.length === 0) {
      console.log("ℹ️ لا توجد مباريات لليوم بعد الفلترة.");
      return;
    }

    // ============================================
    // 📚 المرحلة 4: الترجمة والتخزين
    // ============================================
    const teamsDict = await getTeamsDict(REPO_OWNER, REPO_NAME, SECRET_KEY!);
    const cleanDict: Record<string, any> = {};
    for (const key in teamsDict) cleanDict[cleanKeyForDict(key)] = teamsDict[key];
    const oldMissingDict = await getMissingDict(REPO_OWNER, REPO_NAME);
    const cleanMissingDict: Record<string, any> = {};
    for (const key in oldMissingDict) cleanMissingDict[cleanKeyForDict(key)] = oldMissingDict[key];

    const missingKeysSet = new Set<string>();
    for (const m of matchesData) {
      const processedTourn = processTournamentName(m.tournament);
      if (!findInDict(processedTourn, cleanDict, "ar") && !findInDict(processedTourn, cleanMissingDict, "ar")) missingKeysSet.add(processedTourn);
      let standardizedMatch = m.match.replace(/\s+vs\s+/gi, " v ").replace(/\s+v\s+/gi, " v ");
      if (standardizedMatch.includes(" v ")) {
        const teamsArray = standardizedMatch.split(" v ");
        for (const t of teamsArray) { if (!findInDict(t, cleanDict, "ar") && !findInDict(t, cleanMissingDict, "ar")) missingKeysSet.add(removeAgeSuffix(t.trim())); }
      } else { if (!findInDict(standardizedMatch, cleanDict, "ar") && !findInDict(standardizedMatch, cleanMissingDict, "ar")) missingKeysSet.add(removeAgeSuffix(standardizedMatch.trim())); }
      if (m.country1En && !findInDict(m.country1En, cleanDict, "ar") && !findInDict(m.country1En, cleanMissingDict, "ar")) missingKeysSet.add(removeAgeSuffix(m.country1En.trim()));
      if (m.country2En && !findInDict(m.country2En, cleanDict, "ar") && !findInDict(m.country2En, cleanMissingDict, "ar")) missingKeysSet.add(removeAgeSuffix(m.country2En.trim()));
    }

    const missingTextsArray = Array.from(missingKeysSet);
    if (missingTextsArray.length > 0) {
      const aiResults = await translateBatchWithAI(missingTextsArray, GROQ_API_KEY);
      const newlyAddedDict: Record<string, any> = {};
      let hasNewTranslations = false;
      for (const key in aiResults) {
        const item = aiResults[key];
        if (item && item.ar && item.en) {
          newlyAddedDict[cleanKeyForDict(key)] = { en: cleanUnicodeTags(item.en), ar: cleanUnicodeTags(item.ar) };
          hasNewTranslations = true;
        }
      }
      Object.assign(cleanMissingDict, { ...newlyAddedDict, ...cleanMissingDict });
      if (hasNewTranslations && GITHUB_TOKEN) await uploadMissingDictToGitHub(MISSING_FILE_PATH, cleanMissingDict, GITHUB_TOKEN, repoConfig);
    }

    const clubContinentalMatchesToFetch: { teamEn: string; teamAr: string; tournament: string; countryHint?: string }[] = [];
    for (const m of matchesData) {
      const tournamentEn = processTournamentName(m.tournament);
      const isNational = isNationalTournament(tournamentEn);
      const tournamentLowerCheck = tournamentEn.toLowerCase();
      const isClubContinental = !isNational && (tournamentLowerCheck.includes("champions league") || tournamentLowerCheck.includes("europa") || tournamentLowerCheck.includes("confederation cup") || tournamentLowerCheck.includes("conference") || tournamentLowerCheck.includes("caf") || tournamentLowerCheck.includes("afc") || tournamentLowerCheck.includes("club world cup") || tournamentLowerCheck.includes("intercontinental") || tournamentLowerCheck.includes("friendly club") || tournamentLowerCheck.includes("sudamericana") || tournamentLowerCheck.includes("libertadores"));
      if (isClubContinental && m.match.includes(" v ")) {
        const teamsEn = m.match.split(" v ").map((t: string) => removeAgeSuffix(t.trim()));
        const team1EnFixed = findInDict(teamsEn[0], cleanDict, "en") || findInDict(teamsEn[0], cleanMissingDict, "en") || teamsEn[0];
        const team2EnFixed = findInDict(teamsEn[1], cleanDict, "en") || findInDict(teamsEn[1], cleanMissingDict, "en") || teamsEn[1];
        clubContinentalMatchesToFetch.push({ teamEn: team1EnFixed, teamAr: cleanArabicClubPrefixes(m.homeArRaw), tournament: tournamentEn, countryHint: m.country1En || "" });
        clubContinentalMatchesToFetch.push({ teamEn: team2EnFixed, teamAr: cleanArabicClubPrefixes(m.awayArRaw), tournament: tournamentEn, countryHint: m.country2En || "" });
      }
    }

    const countriesDict = await getCountriesDict(REPO_OWNER, REPO_NAME);
    const teamsToFetchFromAI: typeof clubContinentalMatchesToFetch = [];
    const resolvedTeamCountries: Record<string, { countryEn: string; countryAr: string }> = {};

    const findCountryEntry = (teamEn: string): any | null => {
      const baseKey = cleanKeyForDict(teamEn);
      if (!baseKey) return null;
      if (countriesDict[baseKey]) return countriesDict[baseKey];
      const withoutSuffix = baseKey.replace(/\s+(fc|sc|cf|ac|afc|caf)\b/g, "").trim();
      if (withoutSuffix && countriesDict[withoutSuffix]) return countriesDict[withoutSuffix];
      const withFc = `${baseKey} fc`;
      if (countriesDict[withFc]) return countriesDict[withFc];
      if (baseKey.length <= 6) { for (const k of Object.keys(countriesDict)) { if (k === baseKey || k.startsWith(baseKey + " ") || k.endsWith(" " + baseKey)) return countriesDict[k]; } }
      return null;
    };

    for (const item of clubContinentalMatchesToFetch) {
      const entry = findCountryEntry(item.teamEn);
      if (entry) {
        let countryEn = (entry.countryen || entry.countryEn || entry.COUNTRYEN || "").trim();
        let countryAr = (entry.countryar || entry.countryAr || entry.COUNTRYAR || "").trim();
        const invalid = ["africa", "asia", "europe", "south america", "north america", "oceania", "middle east", "caf", "afc"];
        if (invalid.includes(countryEn.toLowerCase())) { countryEn = ""; countryAr = ""; }
        if (countryEn) {
          console.log(`✅ "${item.teamEn}" → ${countryEn}`);
          const countryObj = { countryEn, countryAr };
          resolvedTeamCountries[item.teamEn] = countryObj;
          const cleanEn = cleanKeyForDict(item.teamEn);
          if (cleanEn && cleanEn !== item.teamEn) resolvedTeamCountries[cleanEn] = countryObj;
          if (item.teamAr) { const cleanAr = cleanKeyForDict(item.teamAr); if (cleanAr) resolvedTeamCountries[cleanAr] = countryObj; }
        } else { teamsToFetchFromAI.push(item); }
      } else { teamsToFetchFromAI.push(item); }
    }

    let aiFetchedTeamCountries: Record<string, { countryEn: string; countryAr: string }> = {};
    if (teamsToFetchFromAI.length > 0) {
      aiFetchedTeamCountries = await fetchTeamCountriesWithAI(teamsToFetchFromAI, GROQ_API_KEY);
      let hasNewCountries = false;
      const newlyAddedCountries: Record<string, any> = {};
      for (const teamEnKey in aiFetchedTeamCountries) {
        const info = aiFetchedTeamCountries[teamEnKey];
        if (!info.countryEn || !info.countryEn.trim()) continue;
        const cleanKey = cleanKeyForDict(teamEnKey);
        const originalItem = teamsToFetchFromAI.find((t) => t.teamEn === teamEnKey);
        newlyAddedCountries[cleanKey] = { en: teamEnKey, ar: originalItem?.teamAr || teamEnKey, countryen: info.countryEn, countryar: info.countryAr };
        hasNewCountries = true;
        const countryObj = { countryEn: info.countryEn, countryAr: info.countryAr };
        aiFetchedTeamCountries[teamEnKey] = countryObj;
        if (cleanKey && cleanKey !== teamEnKey) aiFetchedTeamCountries[cleanKey] = countryObj;
        if (originalItem?.teamAr) { const cleanAr = cleanKeyForDict(originalItem.teamAr); if (cleanAr) aiFetchedTeamCountries[cleanAr] = countryObj; }
      }
      if (hasNewCountries && GITHUB_TOKEN) {
        await uploadCountriesDictToGitHub(COUNTRIES_FILE_PATH, { ...newlyAddedCountries, ...countriesDict }, GITHUB_TOKEN, repoConfig);
        console.log("🌍 تم تحديث countries.json.");
      }
      const failedCountryTeams: Record<string, any> = {};
      for (const item of teamsToFetchFromAI) {
        const result = aiFetchedTeamCountries[item.teamEn] || aiFetchedTeamCountries[cleanKeyForDict(item.teamEn)];
        const hasValidCountry = result && result.countryEn && result.countryEn.trim() && !["africa", "asia", "europe", "unknown", "غير معروف"].includes(result.countryEn.toLowerCase().trim());
        if (!hasValidCountry) {
          const key = cleanKeyForDict(item.teamEn) || item.teamEn.toLowerCase();
          failedCountryTeams[key] = { en: item.teamEn, ar: item.teamAr || "", countryEn: "", countryAr: "" };
        }
      }
      if (Object.keys(failedCountryTeams).length > 0 && GITHUB_TOKEN) {
        let oldFailed: Record<string, any> = {};
        try { const oldRes = await fetch(`https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/main/missing_countries.json`); if (oldRes.ok) oldFailed = await oldRes.json() || {}; } catch (_) {}
        const cleanedOld: Record<string, any> = {};
        for (const k in oldFailed) { const entry = oldFailed[k]; if (entry && typeof entry === "object" && (entry.en || entry.ar) && !entry.teamEn && !entry.note) cleanedOld[k] = { en: entry.en || "", ar: entry.ar || "", countryEn: entry.countryEn || entry.countryen || "", countryAr: entry.countryAr || entry.countryar || "" }; }
        await uploadMissingDictToGitHub("missing_countries.json", { ...failedCountryTeams, ...cleanedOld }, GITHUB_TOKEN, repoConfig);
        console.log(`📋 تم رفع ${Object.keys(failedCountryTeams).length} فريق بدون دولة.`);
      }
    }

    const aiFetchedTeamCountriesFinal = { ...resolvedTeamCountries, ...aiFetchedTeamCountries };
    const optimizedMatches = [];
    for (const m of matchesData) {
      const rawMatchEn = m.match;
      const tournamentEn = processTournamentName(m.tournament);
      let standardizedMatch = rawMatchEn.replace(/\s+vs\s+/gi, " v ").replace(/\s+v\s+/gi, " v ");
      let matchEn = "";
      let matchAr = "";
      const country1EnFixed = findInDict(m.country1En, cleanDict, "en") || findInDict(m.country1En, cleanMissingDict, "en") || removeAgeSuffix(m.country1En || "");
      const country2EnFixed = findInDict(m.country2En, cleanDict, "en") || findInDict(m.country2En, cleanMissingDict, "en") || removeAgeSuffix(m.country2En || "");
      let country1Ar = findInDict(m.country1En, cleanDict, "ar") || findInDict(m.country1En, cleanMissingDict, "ar") || country1EnFixed;
      let country2Ar = findInDict(m.country2En, cleanDict, "ar") || findInDict(m.country2En, cleanMissingDict, "ar") || country2EnFixed;
      country1Ar = country1Ar.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
      country2Ar = country2Ar.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");

      if (/\bdraw\b/i.test(rawMatchEn)) { matchEn = "draw v draw"; matchAr = "قرعة × قرعة"; }
      else if (standardizedMatch.includes(" v ")) {
        const rawTeamsArray = standardizedMatch.split(" v ").map((t: string) => removeAgeSuffix(t.trim()));
        const team1Raw = rawTeamsArray[0]; const team2Raw = rawTeamsArray[1];
        const team1EnFixed = findInDict(team1Raw, cleanDict, "en") || findInDict(team1Raw, cleanMissingDict, "en") || team1Raw;
        const team2EnFixed = findInDict(team2Raw, cleanDict, "en") || findInDict(team2Raw, cleanMissingDict, "en") || team2Raw;
        let team1Ar = findInDict(team1Raw, cleanDict, "ar") || findInDict(team1Raw, cleanMissingDict, "ar") || cleanArabicClubPrefixes(m.homeArRaw) || team1EnFixed;
        let team2Ar = findInDict(team2Raw, cleanDict, "ar") || findInDict(team2Raw, cleanMissingDict, "ar") || cleanArabicClubPrefixes(m.awayArRaw) || team2EnFixed;
        team1Ar = team1Ar.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
        team2Ar = team2Ar.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");

        const isNational = isNationalTournament(tournamentEn);
        if (isNational) { matchEn = `${team1EnFixed} v ${team2EnFixed}`; matchAr = `${team1Ar} × ${team2Ar}`; }
        else {
          const tournamentLowerCheck = tournamentEn.toLowerCase();
          const isClubContinental = tournamentLowerCheck.includes("champions league") || tournamentLowerCheck.includes("confederation cup") || tournamentLowerCheck.includes("europa") || tournamentLowerCheck.includes("conference") || tournamentLowerCheck.includes("caf") || tournamentLowerCheck.includes("afc") || tournamentLowerCheck.includes("club world cup") || tournamentLowerCheck.includes("intercontinental") || tournamentLowerCheck.includes("friendly") || tournamentLowerCheck.includes("sudamericana") || tournamentLowerCheck.includes("libertadores") || tournamentLowerCheck.includes("copa sudamericana") || tournamentLowerCheck.includes("copa libertadores");
          if (isClubContinental) {
            const lookupCountry = (enFixed: string, enRaw: string, arName: string) => {
              const keysToTry = [enFixed, enRaw, cleanKeyForDict(enFixed), cleanKeyForDict(enRaw), cleanKeyForDict(arName), arName].filter(Boolean);
              for (const k of keysToTry) { const found = aiFetchedTeamCountriesFinal[k]; if (found && found.countryEn) return found; }
              return null;
            };
            const team1AiCountry = lookupCountry(team1EnFixed, team1Raw, team1Ar);
            const team2AiCountry = lookupCountry(team2EnFixed, team2Raw, team2Ar);
            const invalidCountryNames = ["africa", "asia", "europe", "south america", "north america", "oceania", "middle east", "caf", "afc", "uefa", "conmebol", "concacaf", "ofc"];
            const sanitizeCountry = (en: string, ar: string): { en: string; ar: string } => { const enClean = (en || "").trim(); const arClean = (ar || "").trim(); if (!enClean || invalidCountryNames.includes(enClean.toLowerCase())) return { en: "", ar: "" }; return { en: enClean, ar: arClean.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات").trim() }; };
            let team1CountryEn = ""; let team1CountryAr = ""; let team2CountryEn = ""; let team2CountryAr = "";
            if (team1AiCountry) { const c = sanitizeCountry(team1AiCountry.countryEn, team1AiCountry.countryAr); team1CountryEn = c.en; team1CountryAr = c.ar; }
            if (team2AiCountry) { const c = sanitizeCountry(team2AiCountry.countryEn, team2AiCountry.countryAr); team2CountryEn = c.en; team2CountryAr = c.ar; }
            const cleanStr = (str: string) => str.trim().toLowerCase();
            const isSameEn1 = cleanStr(team1CountryEn) !== "" && cleanStr(team1EnFixed) === cleanStr(team1CountryEn);
            const isSameEn2 = cleanStr(team2CountryEn) !== "" && cleanStr(team2EnFixed) === cleanStr(team2CountryEn);
            const isSameAr1 = cleanStr(team1CountryAr) !== "" && cleanStr(team1Ar) === cleanStr(team1CountryAr);
            const isSameAr2 = cleanStr(team2CountryAr) !== "" && cleanStr(team2Ar) === cleanStr(team2CountryAr);
            const p1En = isSameEn1 || !team1CountryEn ? team1EnFixed : `${team1EnFixed} (${team1CountryEn})`;
            const p2En = isSameEn2 || !team2CountryEn ? team2EnFixed : `${team2EnFixed} (${team2CountryEn})`;
            matchEn = `${p1En} v ${p2En}`;
            const p1Ar = isSameAr1 || !team1CountryAr ? team1Ar : `${team1Ar} (${team1CountryAr})`;
            const p2Ar = isSameAr2 || !team2CountryAr ? team2Ar : `${team2Ar} (${team2CountryAr})`;
            matchAr = `${p1Ar} × ${p2Ar}`;
          } else { matchEn = `${team1EnFixed} v ${team2EnFixed}`; matchAr = `${team1Ar} × ${team2Ar}`; }
        }
      } else {
        const rawSingle = removeAgeSuffix(standardizedMatch.trim());
        const singleEnFixed = findInDict(rawSingle, cleanDict, "en") || findInDict(rawSingle, cleanMissingDict, "en") || rawSingle;
        let teamAr = findInDict(rawSingle, cleanDict, "ar") || findInDict(rawSingle, cleanMissingDict, "ar") || singleEnFixed;
        teamAr = teamAr.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
        matchEn = singleEnFixed; matchAr = teamAr;
      }

      const tournamentEnFixed = findInDict(tournamentEn, cleanDict, "en") || findInDict(tournamentEn, cleanMissingDict, "en") || tournamentEn;
      let tournamentAr = findInDict(tournamentEn, cleanDict, "ar") || findInDict(tournamentEn, cleanMissingDict, "ar") || tournamentEnFixed;
      tournamentAr = tournamentAr.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
      const pureTournamentEn = cleanUnicodeTags(tournamentEnFixed).replace(/^[\p{Extended_Pictographic}\s]+/gu, "").trim();
      const pureTournamentAr = cleanUnicodeTags(tournamentAr).replace(/^[\p{Extended_Pictographic}\s]+/gu, "").trim();
      const prefix = getTournamentPrefix(pureTournamentEn);

      optimizedMatches.push({ tournamentEn: `${prefix}${pureTournamentEn}`, tournamentAr: `${prefix}${pureTournamentAr}`, matchEn: cleanUnicodeTags(removeAgeSuffix(matchEn.trim())), matchAr: cleanUnicodeTags(removeAgeSuffix(matchAr.trim())), time: m.time, channels: m.channels });
    }

    const filteredMatches = [];
    for (let i = 0; i < optimizedMatches.length; i++) {
      const currentMatch = optimizedMatches[i];
      if (i > 0) {
        const prevMatch = optimizedMatches[i - 1];
        if (prevMatch.tournamentEn === currentMatch.tournamentEn) {
          const prevMins = timeToMinutes(prevMatch.time);
          const currMins = timeToMinutes(currentMatch.time);
          if (currMins !== -1 && prevMins !== -1 && currMins < prevMins - 30) filteredMatches.pop();
        }
      }
      filteredMatches.push(currentMatch);
    }
    filteredMatches.sort((a, b) => getTournamentPriority(a.tournamentEn) - getTournamentPriority(b.tournamentEn));

    const data = { matches: filteredMatches };
    if (filteredMatches.length === 0) { console.log("ℹ️ لا توجد مباريات لليوم."); return; }

    await uploadToMultipleCloudflare(KEY_NAME, data, SECRET_KEY!, cfConfigs);
    await uploadEncryptedToGitHub(ENCRYPTED_FILE_PATH, data, GITHUB_TOKEN!, SECRET_KEY!, repoConfig);
    await uploadPlainDataToGitHub(PLAIN_FILE_PATH, data, GITHUB_TOKEN!, repoConfig);

    const WORKERS_LIST = [Deno.env.get("MATCHAT4") || "", Deno.env.get("MATCHAT5") || "", Deno.env.get("MATCHAT7") || "", Deno.env.get("MATCHAT8") || ""].filter(Boolean);
    await purgeAndWarmAllWorkers(WORKERS_LIST, PURGE_SECRET);
    console.log("🏆 اكتملت جميع العمليات!");
  } catch (error) {
    console.error("❌ خطأ عام بالسيرفر:", error);
  }
}

await handler();

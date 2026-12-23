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
  const adjustedDateStr = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;

  const now = new Date();
  const nowDateStr = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(now.getUTCDate()).padStart(2, "0")}`;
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
    name.includes("world cup") || name.includes("champions league") ||
    name.includes("uefa nations league") || name.includes("europa league") ||
    name.includes("conference league") || name.includes("intercontinental") ||
    name.includes("euro ") || name.includes("afcon") || name.includes("copa america") ||
    name.includes("sudamericana") || name.includes("libertadores") ||
    name.includes("caf") || name.includes("afc")
  ) return "🛡️ ";
  if (name.includes("cup") || name.includes("pokal") || name.includes("coppa") || name.includes("copa")) return "🏆 ";
  if (name.includes("friendly") || name.includes("friendlies")) return "✨ ";
  return "🏁 ";
}

function isNationalTournament(tournamentEn: string): boolean {
  const t = tournamentEn.toLowerCase();
  if (
    t.includes("champions league") || t.includes("europa league") ||
    t.includes("conference league") || t.includes("confederation cup") ||
    t.includes("libertadores") || t.includes("sudamericana") || t.includes("intercontinental")
  ) return false;
  return ["world cup", "euro ", "africa cup of nations", "nations league", "afcon", "can", "copa america", "gold cup", "asian cup", "international friendly", "qualifier", "qualification", "تصفيات"].some((k) => t.includes(k));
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
  return cleanUnicodeTags(arText)
    .replace(/^(نادي|فريق)\s+/i, "")
    .replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات")
    .replace(/\s+/g, " ")
    .trim();
}

function findInDict(rawName: string, dict: Record<string, any>, field: "ar" | "en" = "ar"): string | null {
  if (!rawName) return null;
  const cleanKey = cleanKeyForDict(rawName);
  if (!cleanKey) return null;
  const val = dict[cleanKey];
  if (typeof val === "object" && val?.[field]) return val[field];
  if (typeof val === "string" && field === "ar") return val;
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
  if (!match) return 999;
  const deg = parseFloat(match[1]);
  return match[2].toUpperCase() === "W" ? -deg : deg;
}

function isBlacklistedChannel(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    BLACKLIST.some((w) => lower.includes(w)) ||
    lower.includes("_اونلاين") || lower.includes("[online]") ||
    lower.includes("[local]") || lower.includes("تطبيق") ||
    lower.includes(" app") || lower.includes("live ($/geo/r)")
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
    const lastOpen = entry.lastIndexOf("[");
    const lastClose = entry.lastIndexOf("]");
    if (lastOpen !== -1 && lastClose > lastOpen) {
      const baseChannel = entry.substring(0, lastOpen).replace(/\[.*?\]/g, "").replace(/\s+/g, " ").trim();
      const satList = entry.substring(lastOpen + 1, lastClose).split("|").map((s) => s.trim()).filter(Boolean);
      for (const sat of satList) {
        const satLower = sat.toLowerCase();
        if (satLower === "online" || satLower === "local" || satLower.includes("dtt") || satLower.includes("terrestrial") || satLower.includes("internet")) continue;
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
// التشفير والتخزين
// ==========================================
async function encryptData(text: string, secretKeyStr: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest("SHA-256", encoder.encode(secretKeyStr));
  const cryptoKey = await crypto.subtle.importKey("raw", keyHash, { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, encoder.encode(text));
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
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: combined.slice(0, 12) }, cryptoKey, combined.slice(12));
  return new TextDecoder().decode(decrypted);
}

async function checkAndSetCooldown(cfConfig: CfConfig | undefined, secretKey: string, cooldownMinutes = 2): Promise<boolean> {
  if (!cfConfig?.ACCOUNT_ID || !cfConfig?.NAMESPACE_ID || !cfConfig?.API_TOKEN) return true;
  const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${cfConfig.ACCOUNT_ID}/storage/kv/namespaces/${cfConfig.NAMESPACE_ID}/values/last_run_timestamp`;
  try {
    const res = await fetch(cfUrl, { headers: { Authorization: `Bearer ${cfConfig.API_TOKEN}` } });
    if (res.ok) {
      const wrapper = await res.json();
      if (wrapper?.data) {
        const lastRun = parseInt(await decryptData(wrapper.data, secretKey), 10);
        if (!isNaN(lastRun) && (Date.now() - lastRun) / 60000 < cooldownMinutes) {
          console.log("🛡️ [صمام الأمان] تم التشغيل مؤخراً.");
          return false;
        }
      }
    }
  } catch (e) {
    console.warn("⚠️ صمام الأمان:", getErrorMessage(e));
  }
  try {
    await fetch(cfUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${cfConfig.API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ data: await encryptData(Date.now().toString(), secretKey) }),
    });
  } catch {}
  return true;
}

async function putGitHubFileWithRetry(filePath: string, base64Content: string, message: string, token: string, repo: RepoConfig, maxRetries = 3): Promise<boolean> {
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    let sha: string | undefined;
    try {
      const getRes = await fetch(url, { headers: { Authorization: `Bearer ${token}`, "User-Agent": "matchat-scraper" } });
      if (getRes.ok) sha = (await getRes.json())?.sha;
    } catch {}
    const response = await fetch(url, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "matchat-scraper" },
      body: JSON.stringify({ message, content: base64Content, sha }),
    });
    if (response.ok) return true;
    if (response.status === 409 && attempt < maxRetries) {
      await sleep(500 * attempt);
      continue;
    }
    console.error(`❌ GitHub (${filePath}): ${await response.text()}`);
    return false;
  }
  return false;
}

async function uploadToMultipleCloudflare(keyName: string, data: unknown, secretKey: string, cfConfigs: CfConfig[]) {
  const payload = JSON.stringify({ data: await encryptData(JSON.stringify(data), secretKey) });
  await Promise.all(cfConfigs.map(async (cf, i) => {
    if (!cf.ACCOUNT_ID || !cf.NAMESPACE_ID || !cf.API_TOKEN) return;
    const cfUrl = `https://api.cloudflare.com/client/v4/accounts/${cf.ACCOUNT_ID}/storage/kv/namespaces/${cf.NAMESPACE_ID}/values/${keyName}`;
    try {
      const r = await fetch(cfUrl, { method: "PUT", headers: { Authorization: `Bearer ${cf.API_TOKEN}`, "Content-Type": "application/json" }, body: payload });
      if (r.ok) console.log(`🚀 [CF #${i + 1}] تم التحديث.`);
    } catch (e) {
      console.error(`💥 [CF #${i + 1}]`, getErrorMessage(e));
    }
  }));
}

async function purgeAndWarmAllWorkers(workerUrls: string[], purgeSecret: string) {
  await Promise.all(workerUrls.map(async (url, i) => {
    if (!url) return;
    try {
      const r = await fetch(`${url.replace(/\/+$/, "")}/purge`, { method: "POST", headers: { "X-Purge-Secret": purgeSecret } });
      if (r.ok) console.log(`🔥 [Worker #${i + 1}] تم التسخين.`);
    } catch (e) {
      console.error(`❌ [Worker #${i + 1}]`, getErrorMessage(e));
    }
  }));
}

function parseLegacyMatches($: any): any[] {
  const out: any[] = [];
  const cards = $("article.sch-match[data-match-card], .sch-match[data-match-card]");
  cards.each((_: number, el: any) => {
    const $el = $(el);
    if (!isMatchToday($el)) return;
    const $leagueHeader = $el.closest(".sch-league");
    const flagCountry = cleanUnicodeTags($leagueHeader.find(".sch-competition-flag img").attr("title") || "").trim();
    const rawLeague = cleanUnicodeTags($el.attr("data-league-title") || "Unknown Tournament").trim();
    const tournament = flagCountry && !rawLeague.toLowerCase().includes(flagCountry.toLowerCase()) ? `${flagCountry} ${rawLeague}` : rawLeague;
    const cleanTime = subtract3Hours($el.attr("data-server-time") || $el.find(".sch-time").first().text().trim());
    const $home = $el.find(".sch-compact-team-home .sch-i18n-name").first();
    const $away = $el.find(".sch-compact-team-away .sch-i18n-name").first();
    const homeEn = cleanUnicodeTags($home.attr("data-i18n-en") || $home.text().trim() || "");
    const awayEn = cleanUnicodeTags($away.attr("data-i18n-en") || $away.text().trim() || "");
    if (!homeEn || !awayEn || /israel/i.test(`${flagCountry} ${homeEn} ${awayEn}`)) return;

    const fullChannelsAttr = $el.attr("data-full-channels") || "";
    const rawChannels: string[] = [];
    if (fullChannelsAttr) {
      try {
        const $full = load(JSON.parse(fullChannelsAttr));
        $full(".sch-ch-row").each((__: number, row: any) => {
          const chName = extractChannelName($full(row));
          if (chName && !isBlacklistedChannel(chName)) rawChannels.push(`📺 ${chName}`);
        });
      } catch {}
    }
    const channels = processAndFilterChannels(rawChannels);
    if (channels.length > 0) {
      out.push({
        tournament,
        match: `${homeEn} v ${awayEn}`,
        homeEn,
        awayEn,
        homeArRaw: cleanUnicodeTags($home.attr("data-i18n-ar") || ""),
        awayArRaw: cleanUnicodeTags($away.attr("data-i18n-ar") || ""),
        time: cleanTime,
        channels,
        country1En: flagCountry,
        country2En: flagCountry,
      });
    }
  });
  return out;
}

function parseNewTvGuideMatches($: any): any[] {
  const out: any[] = [];
  $(".competition-matches .match-pair").each((_: number, el: any) => {
    const $row = $(el);
    const teams = $row.find("a, span, div").toArray()
      .map((n: any) => cleanUnicodeTags($(n).text()))
      .filter((t: string) => t.length > 1 && !/^\d{1,2}:\d{2}$/.test(t) && !/channel/i.test(t));
    const timeMatch = $row.text().match(/\b\d{1,2}:\d{2}\b/);
    if (teams.length >= 2 && timeMatch) {
      const homeEn = teams[0];
      const awayEn = teams[1];
      if (/israel/i.test(`${homeEn} ${awayEn}`)) return;
      out.push({
        tournament: "TV Guide",
        match: `${homeEn} v ${awayEn}`,
        homeEn,
        awayEn,
        homeArRaw: "",
        awayArRaw: "",
        time: subtract3Hours(timeMatch[0]),
        channels: [],
        country1En: "",
        country2En: "",
      });
    }
  });
  return out;
}

export async function handler() {
  const TARGET_URL = Deno.env.get("TARGET_URL");
  const GITHUB_TOKEN = Deno.env.get("GITHUB_TOKEN");
  const SECRET_KEY = Deno.env.get("SECRET_KEY");
  const PURGE_SECRET = Deno.env.get("PURGE_SECRET") || "";
  if (!TARGET_URL || !SECRET_KEY) return;

  const repoConfig: RepoConfig = {
    OWNER: Deno.env.get("REPO_OWNER") || "joraciqadim-jpg",
    NAME: Deno.env.get("REPO_NAME") || "matchat",
  };

  const cfConfigs: CfConfig[] = [
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID4"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID4"), API_TOKEN: Deno.env.get("CF_API_TOKEN4") },
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID5"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID5"), API_TOKEN: Deno.env.get("CF_API_TOKEN5") },
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID7"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID7"), API_TOKEN: Deno.env.get("CF_API_TOKEN7") },
    { ACCOUNT_ID: Deno.env.get("CF_ACCOUNT_ID8"), NAMESPACE_ID: Deno.env.get("CF_NAMESPACE_ID8"), API_TOKEN: Deno.env.get("CF_API_TOKEN8") },
  ];

  if (!(await checkAndSetCooldown(cfConfigs[0], SECRET_KEY, 2))) return;

  let html = "";
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--disable-blink-features=AutomationControlled"],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on("response", (res) => {
      if (res.url().includes("/api/key/session")) console.log(`🔐 /api/key/session -> ${res.status()}`);
    });
    await page.goto(TARGET_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(4000);
    html = await page.content();

    let $ = load(html);
    let matchesData = parseLegacyMatches($);

    if (matchesData.length === 0) {
      const SCRAPINGBEE_KEY = Deno.env.get("SCRAPINGBEE_KEY");
      if (SCRAPINGBEE_KEY) {
        const sbUrl = `https://app.scrapingbee.com/api/v1/?api_key=${SCRAPINGBEE_KEY}&url=${encodeURIComponent(TARGET_URL)}&stealth_proxy=true&render_js=true&wait=5000`;
        const response = await fetch(sbUrl);
        console.log(`📡 ScrapingBee status: ${response.status}`);
        if (response.ok) {
          html = await response.text();
          $ = load(html);
          console.log("SB fk-challenge:", Boolean($("#fk-challenge").length), "SB lf-human-check:", Boolean($("#lf-human-check").length));
          const sampleHtml = $(".competition-matches, .match-pair").first().parent().html() || "";
          console.log("SB SAMPLE HTML:", sampleHtml.replace(/\s+/g, " ").slice(0, 800));
          matchesData = parseLegacyMatches($);
          if (matchesData.length === 0) {
            const previewMatches = parseNewTvGuideMatches($);
            console.log(`ℹ️ معاينة بدون قنوات (.match-pair): ${previewMatches.length}`);
          }
        }
      }
    }

    if (matchesData.length === 0) {
      try {
        await page.screenshot({ path: "turnstile-debug.png", fullPage: true });
      } catch {}
      console.error("💥 تعذر جلب مباريات صالحة بالقنوات. تم إيقاف التحديث لحماية الكاش.");
      return;
    }

    const filteredMatches = matchesData
      .map((m) => {
        const pureEn = cleanUnicodeTags(processTournamentName(m.tournament));
        const prefix = getTournamentPrefix(pureEn);
        return {
          tournamentEn: `${prefix}${pureEn}`,
          tournamentAr: `${prefix}${findInDict(pureEn, {}, "ar") || pureEn}`,
          matchEn: cleanUnicodeTags(removeAgeSuffix(m.match)),
          matchAr: cleanUnicodeTags(removeAgeSuffix(m.match)),
          time: m.time,
          channels: m.channels,
        };
      })
      .sort((a, b) => getTournamentPriority(a.tournamentEn) - getTournamentPriority(b.tournamentEn));

    const payload = { matches: filteredMatches };
    await uploadToMultipleCloudflare("matches", payload, SECRET_KEY, cfConfigs);

    if (GITHUB_TOKEN) {
      const encPayload = JSON.stringify({ data: await encryptData(JSON.stringify(payload), SECRET_KEY) });
      await putGitHubFileWithRetry("matches2.json", utf8ToBase64(encPayload), "🤖 تحديث تلقائي للماتشات المشفرة", GITHUB_TOKEN, repoConfig);
    }

    const workers = [Deno.env.get("MATCHAT4"), Deno.env.get("MATCHAT5"), Deno.env.get("MATCHAT7"), Deno.env.get("MATCHAT8")].filter(Boolean) as string[];
    await purgeAndWarmAllWorkers(workers, PURGE_SECRET);
    console.log("🏆 اكتملت جميع العمليات!");
  } catch (err) {
    console.error("💥 خطأ:", getErrorMessage(err));
  } finally {
    await browser.close();
  }
}

await handler();

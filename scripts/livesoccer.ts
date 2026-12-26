/**
 * سكريبت مدمج: LiveSoccerTV → معالجة Matchat الكاملة
 * - مصدر البيانات: livesoccertv.com (بدل WinWin)
 * - باقي المعالجة: ترجمة Groq، ترددات، أولوية، تشفير، Cloudflare، GitHub، Workers
 */

// ===================== إعدادات LiveSoccerTV =====================
interface ScheduleMatch {
  tournament: string;
  matchId: string;
  koUtc: string;
  time: string;
  match: string;
  url: string;
  team1Id: string;
  team2Id: string;
}

interface MatchResult extends ScheduleMatch {
  channels: string[];
}

interface TournamentLink {
  name: string;
  url: string;
}

const DEFAULT_SCHEDULE_URL = "https://www.livesoccertv.com/schedules/";
const BASE_ORIGIN = "https://www.livesoccertv.com";
const OUTPUT_FILE = "livesoccertv_test.json";
const REPO_OWNER = "joraciqadim-jpg";
const REPO_NAME = "matchat";

const ALLOW_ALL_TOURNAMENTS =
  (Deno.env.get("ALLOW_ALL_TOURNAMENTS") || "false").toLowerCase() === "true";
const FILTER_BY_DATE =
  (Deno.env.get("FILTER_BY_DATE") || "true").toLowerCase() === "true";
const MAX_MATCHES = Number(Deno.env.get("MAX_MATCHES") || "100");
const TIME_OFFSET_HOURS = Number(Deno.env.get("TIME_OFFSET_HOURS") ?? "5");

const ALLOWED_TOURNAMENTS = [
  // leagues & friendlies
  "england - premier league",
  "portugal - primeira liga",
  "belgium - pro league",
  "italy - serie b",
  "scotland - scottish premiership",
  "united states - major arena soccer league",
  "bahrain - bahraini premier league",
  "egypt - egyptian premier league",
  "morocco - botola pro",
  "iraq - iraqi premier league",
  "portugal - segunda liga",
  "qatar - qsl cup",
  "sudan - sudan premier league",
  "syria - syrian premier league",
  "tunisia - ligue professionnelle 1",
  "world - friendly",
  "england - championship",
  "algeria - ligue 1 algérie",
  "jordan - jordan league",
  "saudi arabia - division 1",
  "united arab emirates - uae pro league",
  // europe
  "europe - uefa champions league",
  "europe - uefa europa league",
  "europe - uefa conference league",
  "europe - uefa super cup",
  "europe - uefa euro",
  "europe - uefa euro qualifying",
  "europe - uefa nations league",
  // africa
  "africa - caf champions league",
  "africa - caf confederation cup",
  "africa - caf super cup",
  "africa - africa cup of nations",
  "africa - africa cup of nations qualification",
  "africa - african nations championship",
  "africa - african nations championship qualification",
  // asia
  "asia - afc champions league elite",
  "asia - afc champions league two",
  "asia - afc challenge league",
  "asia - afc asian cup",
  "asia - asian cup qualification",
  "asia - afc challenge cup",
  "asia - asean championship",
  "asia - asean club championship",
  "asia - arab club champions cup",
  "asia - arabian gulf cup",
  // north america
  "north america - concacaf champions cup",
  "north america - concacaf central american cup",
  "north america - concacaf caribbean cup",
  "north america - concacaf caribbean shield",
  "north america - leagues cup",
  "north america - campeones cup",
  "north america - cfu club championship",
  "north america - concacaf gold cup",
  "north america - concacaf gold cup qualification",
  "north america - concacaf nations league",
  "north america - concacaf nations league qualifying",
  "north america - concacaf league",
  "north america - copa centroamericana",
  // south america
  "south america - copa libertadores",
  "south america - copa sudamericana",
  "south america - recopa sudamericana",
  "south america - copa america",
  // domestic cups
  "belgium - belgian cup",
  "england - fa cup",
  "england - league cup",
  "england - national league cup",
  "england - fa trophy",
  "england - fa vase",
  "england - efl trophy",
  "france - coupe de france",
  "italy - coppa italia",
  "portugal - taca de portugal",
  "portugal - taca da liga",
  "scotland - scottish cup",
  "scotland - scottish league cup",
  "scotland - scottish challenge cup",
  "scotland - scottish junior cup",
  "spain - copa del rey",
  "spain - copa catalunya",
  "switzerland - schweizer cup",
  "turkey - turkish cup",
  "algeria - algeria cup",
  "egypt - egypt cup",
  "morocco - moroccan cup",
  "tunisia - tunisian cup",
  "bahrain - bahraini king's cup",
  "bahrain - federation cup",
  "jordan - jordan cup",
  "qatar - qatar cup",
  "qatar - emir of qatar cup",
  "saudi arabia - king cup",
  "saudi arabia - prince faisal bin fahad cup",
  "united arab emirates - president's cup",
  "united arab emirates - uae league cup",
  "argentina - copa argentina",
  "brazil - copa do brasil",
];

const NOISE_CHANNELS = new Set([
  "apple tv",
  "peacock",
  "paramount+",
  "espn+",
  "bein sports",
  "nbc",
  "cbs sports network",
  "fox soccer plus",
  "espn deportes",
  "fox sports 2",
  "bein sports en espanol",
  "bein sports en español",
  "fubotv",
  "usa network",
  "dazn usa",
  "nbcsn",
  "telemundo",
  "universo",
  "fox deportes",
  "cbs sports golazo",
  "city+",
  "dctv",
  "fandango",
  "fox one",
  "si tv",
  "triller tv+",
  "unbeaten",
  "vix",
  "yahoo sports usa",
  "all channels",
  "channels",
]);

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept":
    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache, no-store, max-age=0",
  "Pragma": "no-cache",
  "Referer": `${BASE_ORIGIN}/`,
};

// ===================== قائمة الكلمات المحظورة للقنوات =====================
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
 * الترتيب حسب الجودة للترجمة العربية (الأفضل أولاً)
 */
const GROQ_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
];
const GROQ_MODEL = Deno.env.get("GROQ_MODEL") || GROQ_MODELS[0];

// ===================== دوال مساعدة عامة =====================
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

function shiftTimeHours(timeStr: string, hoursToAdd: number): string {
  if (!timeStr || !timeStr.includes(":")) return timeStr;
  try {
    const cleanTime = timeStr.replace(/[^0-9:]/g, "").trim();
    const parts = cleanTime.split(":");
    const hours = parseInt(parts[0], 10);
    const minutes = parseInt(parts[1], 10);
    if (isNaN(hours) || isNaN(minutes)) return timeStr;

    const dayMinutes = 24 * 60;
    const total = hours * 60 + minutes + hoursToAdd * 60;
    const normalized = ((total % dayMinutes) + dayMinutes) % dayMinutes;
    const h = Math.floor(normalized / 60);
    const m = normalized % 60;
    return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
  } catch {
    return timeStr;
  }
}

function normalizeMatchSeparator(text: string, lang: "en" | "ar"): string {
  const sep = lang === "en" ? "v" : "×";
  const cleaned = (text || "")
    .replace(/\s*\d+\s*[-–—:]\s*\d+\s*/g, ` ${sep} `)
    .replace(/\s+(?:vs\.?|v|x|×)\s+/gi, ` ${sep} `)
    .replace(/\s+/g, " ")
    .trim();

  return lang === "en" ? cleaned.replace(/\bV\b/g, "v") : cleaned;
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
    "algerian ": "🇩🇿 ",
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
    "turkish ": "🇹🇷 ",
    "uae ": "🇦🇪 ",
    "jordanian ": "🇯🇴 ",
    "syrian ": "🇸🇾 ",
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
  const cleaned = cleanUnicodeTags(rawTournament).trim();
  const parts = cleaned.split(/\s+-\s+/).map((p) => p.trim()).filter(Boolean);

  if (parts.length > 2) {
    return `${parts[0]} - ${parts[1]}`;
  }

  return cleaned;
}

function stripParenthesesChars(text: string): string {
  if (!text) return "";
  return text.replace(/[()（）]/g, " ").replace(/\s+/g, " ").trim();
}

function toTitleCaseChannel(name: string): string {
  if (!name) return "";
  return name
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return word;
      if (/^[\d+\-./]+$/.test(word)) return word;
      if (/^(hd|uhd|sd|4k|fhd|hdr)$/i.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

function normalizeChannelKey(name: string): string {
  return stripParenthesesChars(
    convertArabicToEnglishDigits(cleanUnicodeTags(name)),
  )
    .toLowerCase()
    .replace(/[''`]/g, "")
    .replace(/[^a-z0-9\u0600-\u06FF\s+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ===================== دوال LiveSoccerTV =====================
function toAbsoluteUrl(href: string): string {
  const clean = (href || "").trim();
  if (!clean) return "";
  try {
    return new URL(clean, BASE_ORIGIN).toString();
  } catch {
    return clean.startsWith("http")
      ? clean
      : `${BASE_ORIGIN}/${clean.replace(/^\/+/, "")}`;
  }
}

function stripHash(url: string): string {
  return (url || "").split("#")[0].trim();
}

function toLowerClean(str: string): string {
  return (str || "")
    .replace(/&hellip;/gi, "…")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeTournamentKey(name: string): string {
  return toLowerClean(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b20\d{2}(\/20\d{2})?\b/g, "")
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .replace(/\s*-\s*/g, " - ")
    .replace(/\s+/g, " ")
    .trim();
}

const ALLOWED_KEYS = new Set(
  ALLOWED_TOURNAMENTS.map((t) => normalizeTournamentKey(t)),
);

function isAllowedTournament(tournamentName: string): boolean {
  if (ALLOW_ALL_TOURNAMENTS) return true;
  const key = normalizeTournamentKey(tournamentName);
  if (!key) return false;
  if (ALLOWED_KEYS.has(key)) return true;

  for (const allowed of ALLOWED_KEYS) {
    const parts = allowed.split(" - ");
    const compOnly = parts.length > 1 ? parts.slice(1).join(" ") : allowed;
    if (compOnly.length >= 6 && key === compOnly) return true;
  }
  return false;
}

function getTargetDateYmd(overrideDate?: string): string {
  const s = (overrideDate || Deno.env.get("TARGET_DATE") || "").trim();
  if (/^\d{8}$/.test(s)) {
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }
  const slash = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (slash) return `${slash[3]}-${slash[2]}-${slash[1]}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Date().toISOString().slice(0, 10);
}

function buildScheduleUrl(targetDateYmd: string): string {
  return `${BASE_ORIGIN}/schedules/${targetDateYmd}/`;
}

function extractKoDateYmd(koAttr: string, dvAttr?: string): string {
  const ko = (koAttr || "").trim();
  const m = ko.match(/^(\d{4}-\d{2}-\d{2})/);
  if (m) return m[1];
  const dv = Number(dvAttr);
  if (Number.isFinite(dv) && dv > 0) {
    return new Date(dv).toISOString().slice(0, 10);
  }
  return "";
}

async function fetchHtml(url: string, retries = 4): Promise<string> {
  const cleanUrl = stripHash(url);
  for (let i = 0; i < retries; i++) {
    const res = await fetch(cleanUrl, { headers: HEADERS });
    if (res.ok) return await res.text();
    if (res.status === 429 || res.status === 403 || res.status >= 500) {
      const backoff = 3500 * (i + 1) + Math.floor(Math.random() * 1000);
      await sleep(backoff);
      continue;
    }
    throw new Error(`HTTP ${res.status} for ${cleanUrl}`);
  }
  throw new Error(`Failed after ${retries} retries: ${cleanUrl}`);
}

async function fetchScheduleHtmlWithFallback(targetDateYmd: string): Promise<{
  html: string;
  usedUrl: string;
  usedFallback: boolean;
}> {
  const datedUrl = buildScheduleUrl(targetDateYmd);
  console.log(`🌐 Fetching dated schedule: ${datedUrl}`);
  try {
    const html = await fetchHtml(datedUrl);
    return { html, usedUrl: datedUrl, usedFallback: false };
  } catch (err: any) {
    console.warn(
      `⚠️ Dated schedule failed (${err?.message || err}); falling back to ${DEFAULT_SCHEDULE_URL}`,
    );
    const html = await fetchHtml(DEFAULT_SCHEDULE_URL);
    return { html, usedUrl: DEFAULT_SCHEDULE_URL, usedFallback: true };
  }
}

async function loadPreviousChannelsMap(
  token?: string,
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  const ingest = (rawText: string) => {
    try {
      const parsed = JSON.parse(rawText);
      const list = Array.isArray(parsed?.matches) ? parsed.matches : [];
      for (const item of list) {
        const cleanUrl = stripHash(item?.url || "");
        const channels = Array.isArray(item?.channels)
          ? item.channels
            .map((c: unknown) => toLowerClean(String(c)))
            .filter(Boolean)
          : [];
        if (cleanUrl && channels.length > 0 && !map.has(cleanUrl)) {
          map.set(cleanUrl, channels);
        }
      }
    } catch (_) {}
  };

  try {
    const localText = await Deno.readTextFile(OUTPUT_FILE);
    ingest(localText);
  } catch (_) {}

  const apiUrl =
    `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${OUTPUT_FILE}?ref=main`;
  try {
    const headers: Record<string, string> = { "User-Agent": "Mozilla/5.0" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl, { headers });
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.content === "string") {
        const decoded = decodeURIComponent(
          escape(atob(data.content.replace(/\n/g, ""))),
        );
        ingest(decoded);
      }
    }
  } catch (_) {}

  return map;
}

function extractTournamentLinks(html: string): TournamentLink[] {
  const byKey = new Map<string, TournamentLink>();

  const divRegex =
    /<div[^>]*class="[^"]*competition_row[^"]*"[^>]*>[\s\S]*?<\/div>\s*<\/div>/gi;

  for (const m of html.matchAll(divRegex)) {
    const block = m[0];

    const compNameMatch =
      block.match(/class="[^"]*r_compname[^"]*"[^>]*>([^<]+)</i) ||
      block.match(/class="[^"]*r_complink[^"]*"[^>]*>[\s\S]*?>([^<]+)</i);
    const name = toLowerClean(compNameMatch?.[1] || "");
    if (!name || !isAllowedTournament(name)) continue;

    const hrefMatch = block.match(
      /<a[^>]*href=["']([^"']*\/competitions\/[^"']*)["']/i,
    );
    if (!hrefMatch) continue;

    const url = toAbsoluteUrl(hrefMatch[1]);
    if (!url) continue;

    const key = normalizeTournamentKey(name);
    if (!byKey.has(key)) {
      byKey.set(key, { name, url });
    }
  }

  return Array.from(byKey.values());
}

function parseMatchesFromHtml(
  html: string,
  targetDate: string,
  filterByDate: boolean,
  forcedTournament = "",
): ScheduleMatch[] {
  const results: ScheduleMatch[] = [];
  const compCounts = new Map<string, number>();

  const rowRegex = /<tr\b[^>]*>[\s\S]*?(?=<tr\b|<\/tbody>|<\/table>)/gi;

  const isCompetitionPage = Boolean(forcedTournament);
  let currentTournament = toLowerClean(forcedTournament) || "unknown";
  let currentAllowed = ALLOW_ALL_TOURNAMENTS
    ? true
    : forcedTournament
    ? isAllowedTournament(currentTournament)
    : false;

  for (const m of html.matchAll(rowRegex)) {
    const rowHtml = m[0];

    if (
      !isCompetitionPage &&
      /sortable_comp|comp_row|competition_row|competition/i.test(rowHtml)
    ) {
      const compMatch =
        rowHtml.match(/class="[^"]*r_compname[^"]*"[^>]*>([^<]+)</i) ||
        rowHtml.match(/class="flag[^"]*"[^>]*>([^<]+)</i) ||
        rowHtml.match(/class="r_complink"[^>]*>[\s\S]*?>([^<]+)</i) ||
        rowHtml.match(/<a[^>]*>([^<]{3,80})<\/a>/i);
      const rawName = toLowerClean(compMatch?.[1] || "");
      if (rawName) {
        currentTournament = rawName;
        currentAllowed = isAllowedTournament(currentTournament);
      }
      continue;
    }

    if (!currentAllowed) continue;

    const linkMatch = rowHtml.match(
      /<a[^>]*href=["']([^"']*\/match\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/i,
    );
    if (!linkMatch) continue;

    const koAttr = rowHtml.match(/data-ko="([^"]*)"/i)?.[1] || "";
    const dvAttr = rowHtml.match(/class="ts"[^>]*dv="([^"]*)"/i)?.[1] || "";
    const matchDate = extractKoDateYmd(koAttr, dvAttr);

    compCounts.set(
      currentTournament,
      (compCounts.get(currentTournament) || 0) + 1,
    );

    if (filterByDate && matchDate && matchDate !== targetDate) continue;

    const url = toAbsoluteUrl(linkMatch[1]);
    if (!url) continue;

    const rawMatchText = toLowerClean(linkMatch[2].replace(/<[^>]+>/g, ""));
    const matchName = normalizeMatchSeparator(rawMatchText, "en");

    const displayedTs =
      rowHtml.match(/class="ts"[^>]*>([^<]+)</i)?.[1]?.trim() || "";
    const timeFromKo = koAttr.length >= 16 ? koAttr.slice(11, 16) : "";
    const isValidTime = /^\d{1,2}:\d{2}$/.test(displayedTs);

    const rawTime = isValidTime
      ? displayedTs
      : (timeFromKo || displayedTs || "");
    const time = rawTime ? shiftTimeHours(rawTime, TIME_OFFSET_HOURS) : "";

    results.push({
      tournament: currentTournament,
      matchId: rowHtml.match(/<tr[^>]*id="([^"]*)"/i)?.[1] || "",
      koUtc: koAttr || `${targetDate} ${rawTime || "00:00"}:00`,
      time,
      match: matchName,
      url,
      team1Id: rowHtml.match(/data-t1="([^"]*)"/i)?.[1] || "",
      team2Id: rowHtml.match(/data-t2="([^"]*)"/i)?.[1] || "",
    });
  }

  console.log(
    "📋 competitions before date filter:",
    Object.fromEntries(Array.from(compCounts.entries()).slice(0, 25)),
  );
  return results;
}

function sliceBroadcastSection(html: string): string {
  const tableMatch = html.match(
    /<table[^>]*(?:id|class)=["'][^"']*channel[^"']*["'][^>]*>[\s\S]*?<\/table>/i,
  );
  if (tableMatch) return tableMatch[0];

  const startIdx = html.search(
    /all\s+channels|tv\s+listings|broadcast\s+channels/i,
  );
  const endIdx = html.search(
    /<footer|id=["']footer["']|class=["'][^"']*footer/i,
  );
  if (startIdx >= 0) {
    return html.slice(startIdx, endIdx > startIdx ? endIdx : undefined);
  }
  return html;
}

function extractChannelsFromJsonLd(html: string): string[] {
  const channels: string[] = [];
  const scriptRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  let m: RegExpExecArray | null;
  while ((m = scriptRegex.exec(html)) !== null) {
    const raw = m[1].trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      for (const obj of list) {
        if (toLowerClean(obj?.["@type"] || "") === "broadcastevent") {
          const name = toLowerClean(obj?.publishedOn?.name || "");
          if (name) channels.push(name);
        }
      }
    } catch {
      for (const match of raw.matchAll(
        /"publishedOn"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"/g,
      )) {
        const name = toLowerClean(match[1] || "");
        if (name) channels.push(name);
      }
    }
  }
  return channels;
}

function extractChannelsFallbackHtml(html: string): string[] {
  const section = sliceBroadcastSection(html);
  const channels: string[] = [];
  for (const match of section.matchAll(
    /<a[^>]*href=["'][^"']*\/channels\/[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const name = toLowerClean(match[1].replace(/<[^>]+>/g, ""));
    if (!name || name.length > 80) continue;
    if (NOISE_CHANNELS.has(name)) continue;
    channels.push(name);
  }
  return channels;
}

function cleanChannelsAfterAllChannels(rawChannels: string[]): string[] {
  const decoded = rawChannels.map((c) => toLowerClean(c)).filter(Boolean);

  let markerIndex = -1;
  for (let i = 0; i < decoded.length; i++) {
    if (decoded[i] === "all channels") markerIndex = i;
  }

  const sliced = markerIndex >= 0 ? decoded.slice(markerIndex + 1) : decoded;
  const seen = new Set<string>();
  const result: string[] = [];

  for (const ch of sliced) {
    if (ch.includes("…") || /\.\.\.$/.test(ch)) continue;
    if (NOISE_CHANNELS.has(ch)) continue;
    if (ch === "country" || ch === "tv" || ch === "live stream") continue;
    if (seen.has(ch)) continue;
    seen.add(ch);
    result.push(ch);
  }

  return result;
}

async function fetchMatchChannels(url: string): Promise<string[]> {
  const cleanUrl = stripHash(url);
  const html = await fetchHtml(cleanUrl);
  const fallbackChannels = extractChannelsFallbackHtml(html);
  const cleanedFallback = cleanChannelsAfterAllChannels(fallbackChannels);
  if (cleanedFallback.length > 0) return cleanedFallback;

  const jsonLdChannels = extractChannelsFromJsonLd(html);
  return cleanChannelsAfterAllChannels(jsonLdChannels);
}

// ===================== دوال الترددات والترجمة =====================
async function getWinFrequencies(
  owner: string,
  repo: string,
): Promise<Record<string, any>> {
  try {
    const rawUrl =
      `https://raw.githubusercontent.com/${owner}/${repo}/main/livefrequencies.json`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const data = await res.json();
      console.log(
        `📡 تم جلب livefrequencies.json بنجاح! عدد القنوات: ${
          Object.keys(data || {}).length
        }`,
      );
      return data || {};
    }
  } catch (e: any) {
    console.warn("⚠️ فشل جلب livefrequencies.json:", e.message || e);
  }
  return {};
}

const GENERIC_CHANNEL_KEYS = new Set([
  "canal+",
  "canal",
  "bein",
  "bein sports",
  "sky",
  "sky sports",
  "dazn",
  "espn",
  "fox",
  "fox sports",
  "tnt",
  "tnt sports",
  "arena",
  "arena sport",
  "sport",
  "tv",
]);

const QUALITY_SUFFIX_TOKENS = new Set([
  "hd",
  "uhd",
  "fhd",
  "sd",
  "4k",
  "hdr",
  "live",
]);

function stripQualitySuffix(normalizedKey: string): string {
  const parts = normalizedKey.split(" ").filter(Boolean);
  while (
    parts.length > 1 &&
    QUALITY_SUFFIX_TOKENS.has(parts[parts.length - 1])
  ) {
    parts.pop();
  }
  return parts.join(" ");
}

function lookupChannelFrequency(
  channelName: string,
  freqDict: Record<string, any>,
): {
  found: boolean;
  isStream: boolean;
  formatted: string[];
  displayName: string;
} {
  const cleanedDisplay = toTitleCaseChannel(
    stripParenthesesChars(
      convertArabicToEnglishDigits(cleanUnicodeTags(channelName)),
    )
      .replace(/\s+/g, " ")
      .trim(),
  );

  const searchKey = normalizeChannelKey(channelName);
  if (!searchKey) {
    return {
      found: false,
      isStream: false,
      formatted: [],
      displayName: cleanedDisplay,
    };
  }

  let matchedEntry: any = null;
  const entries = Object.entries(freqDict || {});

  // 1) تطابق تام بعد التطبيع (حتى لو كان الاسم عاماً مثل canal+ إذا كان موجوداً فعلاً كمدخل مستقل)
  for (const [, entry] of entries) {
    const [key] = [entry ? "" : ""];
    void key;
  }
  for (const [key, entry] of entries) {
    if (normalizeChannelKey(key) === searchKey) {
      matchedEntry = entry;
      break;
    }
  }

  // 2) تطابق بعد إزالة لواحق الجودة فقط (مثال: "canal+ sport 1 hd" <-> "canal+ sport 1")
  if (!matchedEntry) {
    const searchBase = stripQualitySuffix(searchKey);
    if (searchBase && !GENERIC_CHANNEL_KEYS.has(searchBase)) {
      for (const [key, entry] of entries) {
        const nk = normalizeChannelKey(key);
        const nkBase = stripQualitySuffix(nk);
        if (nkBase && nkBase === searchBase && !GENERIC_CHANNEL_KEYS.has(nkBase)) {
          matchedEntry = entry;
          break;
        }
      }
    }
  }

  // 3) تطابق جزئي مضبوط (يمنع التقاط الشبكات العامة ويختار الأقرب طولاً)
  if (
    !matchedEntry &&
    searchKey.length >= 4 &&
    !GENERIC_CHANNEL_KEYS.has(searchKey)
  ) {
    let bestScore = Infinity;
    for (const [key, entry] of entries) {
      const nk = normalizeChannelKey(key);
      if (!nk || GENERIC_CHANNEL_KEYS.has(nk)) continue;

      const sameWordPrefix =
        nk.startsWith(searchKey + " ") || searchKey.startsWith(nk + " ");
      if (!sameWordPrefix) continue;

      const diff = Math.abs(nk.length - searchKey.length);
      if (diff <= 4 && diff < bestScore) {
        bestScore = diff;
        matchedEntry = entry;
      }
    }
  }

  if (!matchedEntry) {
    return {
      found: false,
      isStream: false,
      formatted: [],
      displayName: cleanedDisplay,
    };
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
    entry = stripParenthesesChars(entry);

    if (!entry || entry.length < 2) continue;

    const entryLower = entry.toLowerCase();

    if (
      blacklist.some((bad) => entryLower.includes(bad)) ||
      entryLower.includes("تطبيق")
    ) {
      continue;
    }

    const result = lookupChannelFrequency(entry, freqDict);

    if (!result.found) {
      const missKey = result.displayName || entry;
      if (!seenMissing.has(missKey.toLowerCase())) {
        seenMissing.add(missKey.toLowerCase());
        missing.push(missKey);
      }
      continue;
    }

    if (result.isStream) {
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

async function uploadMissingFrequenciesToGitHub(
  filePath: string,
  missingNames: string[],
  token: string,
  repo: any,
) {
  if (!missingNames.length) return;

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

// ===================== التشفير =====================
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
      message: "🤖 تحديث تلقائي للماتشات المشفرة من LiveSoccerTV",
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
      `https://raw.githubusercontent.com/${owner}/${repo}/main/liveteams_dict.json`;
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
      `https://raw.githubusercontent.com/${owner}/${repo}/main/livemissing_translations.json`;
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

async function getCountriesDict(
  owner: string,
  repo: string,
): Promise<Record<string, any>> {
  try {
    const rawUrl =
      `https://raw.githubusercontent.com/${owner}/${repo}/main/livecountries.json`;
    const res = await fetch(rawUrl);
    if (res.ok) {
      const data = await res.json();
      console.log("🌍 تم جلب قاموس الدول (livecountries.json) بنجاح.");
      return data || {};
    }
  } catch (e) {
    console.log("ℹ️ لم يتم العثور على ملف livecountries.json أو أنه فارغ.");
  }
  return {};
}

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
      message: "🌍 تحديث وتوسيع قاموس الدول (livecountries.json)",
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

function safeParseJsonObject(content: string): Record<string, any> {
  if (!content) return {};
  const cleaned = content
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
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

  const preferred = Deno.env.get("GROQ_MODEL") || GROQ_MODEL;
  const modelsToTry = [
    preferred,
    ...GROQ_MODELS.filter((m) => m !== preferred),
  ];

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
      max_tokens: 2048,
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

    const rawText = await response.text();
    if (!response.ok) {
      return {
        ok: false as const,
        status: response.status,
        errText: rawText,
        content: "",
      };
    }

    try {
      const result = JSON.parse(rawText);
      const content = result?.choices?.[0]?.message?.content || "";
      return { ok: true as const, status: 200, errText: "", content };
    } catch {
      return {
        ok: false as const,
        status: 500,
        errText: "Failed to parse Groq response body",
        content: "",
      };
    }
  };

  const parseRetryAfterSec = (errText: string): number => {
    const m =
      errText.match(/try again in\s+([\d.]+)s/i) ||
      errText.match(/Please try again in\s+([\d.]+)\s*s/i) ||
      errText.match(/retry.after[^\d]*([\d.]+)/i);
    if (m) {
      const sec = Math.ceil(parseFloat(m[1]));
      return Math.min(Math.max(sec, 2), 45);
    }
    return 6;
  };

  for (const model of modelsToTry) {
    for (const forceJson of [false, true]) {
      const sys = forceJson
        ? systemPrompt
        : systemPrompt +
          "\n\nCRITICAL: Reply with ONLY a valid JSON object. No markdown, no explanation, no code fences, no extra text.";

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
          console.warn(
            `⚠️ [${model}] رد بدون JSON صالح (forceJson=${forceJson})`,
          );
        }

        if (!res.ok) {
          const isModelDead =
            res.status === 404 ||
            /decommissioned|not found|model_not_found|does not exist/i.test(
              res.errText,
            );
          const isRateLimit =
            res.status === 429 ||
            /rate limit|tokens per minute|TPM/i.test(res.errText);
          const isJsonFail =
            res.status === 400 &&
            /json_validate_failed|Failed to validate JSON/i.test(res.errText);

          if (isModelDead) {
            console.warn(`⚠️ النموذج غير متاح: ${model}`);
            break;
          }

          if (isJsonFail) {
            console.warn(
              `⚠️ [${model}] فشل التحقق من JSON (forceJson=${forceJson}) — نجرب الطريقة الأخرى...`,
            );
            break;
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
              res.errText.slice(0, 200)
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

function isMostlyArabic(text: string): boolean {
  const arabic = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const latin = (text.match(/[a-zA-Z]/g) || []).length;
  return arabic > 0 && arabic >= latin;
}

async function translateBatchWithAI(
  texts: string[],
): Promise<Record<string, any>> {
  if (texts.length === 0) return {};
  if (!Deno.env.get("GROQ_API_KEY")) {
    console.warn("⚠️ لا يمكن الترجمة بدون GROQ_API_KEY");
    return {};
  }

  const systemPrompt = `You are a professional football (soccer) translator specialized in Arabic ↔ English club and competition names.

TASK: Translate each name accurately into BOTH English and Arabic sports standard names.

STRICT RULES:
1. Always return BOTH "en" and "ar" fields for every item.
2. Arabic must be Modern Standard Arabic only (never use Persian letters پ or ڤ).
3. Never put FC / SC / CF / نادي / إف سي / إس سي in the Arabic club name (exception: "St." → "سانت").
4. UAE / United Arab Emirates → always use "الإمارات" only (never "الإمارات العربية المتحدة").
5. Use common Arabic football commentary names:
   - CSKA → سيسكا
   - FCSB → ستيوا بوخاريست
   - Real Madrid → ريال مدريد
   - Manchester United → مانشستر يونايتد
   - Bayern Munich → بايرن ميونخ
6. League names examples:
   - Serie A → الدوري الإيطالي الممتاز
   - Serie B → الدوري الإيطالي الدرجة الثانية
   - Premier League → الدوري الإنجليزي الممتاز
   - La Liga → الدوري الإسباني
7. Output MUST be valid JSON only in this exact shape:
{"items":[{"id":0,"en":"...","ar":"..."},{"id":1,"en":"...","ar":"..."}]}
Use the same id numbers given in the user list. No markdown, no explanation, no extra keys.`;

  console.log(
    `🤖 جاري الترجمة عبر Groq من الإنجليزية→العربية (${texts.length} عنصر)...`,
  );
  const finalMap: Record<string, any> = {};

  const batchSize = 5;
  for (let i = 0; i < texts.length; i += batchSize) {
    if (i > 0) await sleep(1500);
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

    let items: any[] = [];
    if (Array.isArray(result.items)) {
      items = result.items;
    } else if (Array.isArray(result.translations)) {
      items = result.translations;
    } else if (Array.isArray(result)) {
      items = result;
    } else {
      for (const k of Object.keys(result)) {
        const v = result[k];
        if (v && typeof v === "object" && (v.en || v.ar)) {
          const idNum = parseInt(k, 10);
          if (!isNaN(idNum) && batch[idNum] !== undefined) {
            items.push({ id: idNum, en: v.en, ar: v.ar });
          } else {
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

      if (!en && isMostlyArabic(src)) {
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

async function fetchTeamCountriesWithAI(
  clubMatches: {
    teamId?: string;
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
    {
      teamId: string;
      teamEn: string;
      teamAr: string;
      tournament: string;
      countryHint?: string;
    }
  >();
  for (const item of clubMatches) {
    const idKey = (item.teamId || "").trim() || cleanKeyForDict(item.teamEn);
    if (!idKey) continue;
    if (!uniqueTeamsMap.has(idKey)) {
      uniqueTeamsMap.set(idKey, { ...item, teamId: idKey });
    }
  }
  const uniqueTeams = Array.from(uniqueTeamsMap.values());
  if (uniqueTeams.length === 0) return {};

  const systemPrompt =
    "You are a specialized sports database assistant. Extract correct team countries into valid JSON format keyed by each team's exact id. Never return continent or region names.";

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
Given the following list of teams with their id, English name, Arabic name, tournament context, and country hint, identify the correct home country for each team in both English and standard Arabic.

CRITICAL RULES (MUST FOLLOW STRICTLY):
1. COUNTRY ONLY — NEVER CONTINENTS OR REGIONS: You MUST return a specific sovereign country name only.
   FORBIDDEN answers: "Africa", "Asia", "Europe", "South America", "North America", "Oceania", "Middle East", "CAF", "AFC", or any continent/region.
   If you cannot determine a specific country with high confidence, return empty strings "" for both countryEn and countryAr.
2. DISAMBIGUATION: Use BOTH the English name AND Arabic name + tournament context.
3. Ignore countryHint if it is a continent or region name.
4. UAE RULE: For UAE / United Arab Emirates, ALWAYS use "الإمارات" as countryAr.
5. OUTPUT FORMAT: Return ONLY a valid JSON object. Each key MUST be the exact "teamId" string value, mapped to { "countryEn": "...", "countryAr": "..." }.

Teams Input:
${JSON.stringify(chunk, null, 2)}
`;

    try {
      const parsed = await callGroqJson(systemPrompt, prompt, 0.2);
      for (const item of chunk) {
        const idKey = item.teamId;
        const entry = parsed[idKey];
        if (entry && typeof entry === "object") {
          let countryEn = cleanUnicodeTags(
            entry.countryEn || entry.countryen || "",
          ).trim();
          let countryAr = cleanUnicodeTags(
            entry.countryAr || entry.countryar || "",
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
            cleanedResult[idKey] = { countryEn, countryAr };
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
      message: "📄 تحديث تلقائي لملف المباريات غير المشفر (LiveSoccerTV)",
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

// ===================== البرنامج الرئيسي =====================
async function main() {
  console.log(
    "🚀 انطلاق السكريبت المدمج (LiveSoccerTV → Matchat Pipeline)...",
  );
  const GITHUB_TOKEN = Deno.env.get("GITHUB_TOKEN") ||
    Deno.env.get("GH_TOKEN") ||
    Deno.env.get("GH_PAT");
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
  const MISSING_FILE_PATH = "livemissing_translations.json";
  const COUNTRIES_FILE_PATH = "livecountries.json";

  // ===== 1. جلب البيانات من LiveSoccerTV =====
  const targetDate = getTargetDateYmd();
  console.log(
    `🕒 targetDate=${targetDate} | TIME_OFFSET_HOURS=${TIME_OFFSET_HOURS} | ALLOW_ALL=${ALLOW_ALL_TOURNAMENTS} | FILTER_BY_DATE=${FILTER_BY_DATE} | MAX_MATCHES=${MAX_MATCHES}`,
  );

  const prevChannelsMap = await loadPreviousChannelsMap(GITHUB_TOKEN);
  console.log(
    `💾 previous cached matches with channels: ${prevChannelsMap.size}`,
  );

  const { html: scheduleHtml, usedUrl, usedFallback } =
    await fetchScheduleHtmlWithFallback(targetDate);

  const matchMap = new Map<string, ScheduleMatch>();
  for (
    const m of parseMatchesFromHtml(scheduleHtml, targetDate, FILTER_BY_DATE)
  ) {
    matchMap.set(stripHash(m.url), m);
  }

  const tournamentLinks = extractTournamentLinks(scheduleHtml);
  console.log(`🏆 allowed tournament links found: ${tournamentLinks.length}`);

  for (const comp of tournamentLinks) {
    try {
      await sleep(800);
      const compHtml = await fetchHtml(comp.url);
      const compMatches = parseMatchesFromHtml(
        compHtml,
        targetDate,
        FILTER_BY_DATE,
        comp.name,
      );
      for (const m of compMatches) {
        const key = stripHash(m.url);
        if (!matchMap.has(key)) matchMap.set(key, m);
      }
      console.log(`📂 ${comp.name}: ${compMatches.length} matches`);
    } catch (err: any) {
      console.warn(
        `⚠️ competition fetch failed ${comp.name}: ${err?.message || err}`,
      );
    }
  }

  let matches = Array.from(matchMap.values());
  console.log(`🎯 total matches before limit: ${matches.length}`);

  if (MAX_MATCHES > 0 && matches.length > MAX_MATCHES) {
    matches = matches.slice(0, MAX_MATCHES);
  }

  // جلب القنوات
  const concurrency = 2;
  const delayMs = 1500;
  const results: MatchResult[] = [];

  for (let i = 0; i < matches.length; i += concurrency) {
    const batch = matches.slice(i, i + concurrency);
    const batchRes = await Promise.all(
      batch.map(async (m) => {
        const cleanUrl = stripHash(m.url);
        try {
          await sleep(delayMs);
          const channels = await fetchMatchChannels(cleanUrl);
          if (channels.length > 0) {
            console.log(`📺 ${m.match}: ${channels.length}`);
            return { ...m, url: cleanUrl, channels };
          }
          const cached = prevChannelsMap.get(cleanUrl) || [];
          console.log(`💾 ${m.match}: 0 live -> fallback ${cached.length}`);
          return { ...m, url: cleanUrl, channels: cached };
        } catch (err: any) {
          const cached = prevChannelsMap.get(cleanUrl) || [];
          console.warn(
            `⚠️ ${m.match}: ${err?.message || err} -> fallback ${cached.length}`,
          );
          return { ...m, url: cleanUrl, channels: cached };
        }
      }),
    );
    results.push(...batchRes);
  }

  // حفظ نسخة خام اختيارية
  const rawOutput = JSON.stringify(
    {
      dateUtc: targetDate,
      scheduleUrl: usedUrl,
      usedFallback,
      totalMatches: results.length,
      matches: results,
    },
    null,
    2,
  );
  try {
    await Deno.writeTextFile(OUTPUT_FILE, rawOutput);
    console.log(`✅ saved local raw: ${OUTPUT_FILE}`);
  } catch (_) {}

  // ===== 2. معالجة القنوات بالترددات =====
  const freqDict = await getWinFrequencies(REPO_OWNER, REPO_NAME);

  const matchesData: any[] = [];
  const allMissingChannels: string[] = [];
  const missingSeen = new Set<string>();

  for (const m of results) {
    if (!m.channels || m.channels.length === 0) continue;

    // فلتر إسرائيل
    if (
      m.match.toLowerCase().includes("israel") ||
      m.match.includes("إسرائيل")
    ) {
      continue;
    }

    const { channels: cleanChannels, missing } =
      processChannelsWithFrequencies(m.channels, freqDict);

    for (const miss of missing) {
      if (!missingSeen.has(miss.toLowerCase())) {
        missingSeen.add(miss.toLowerCase());
        allMissingChannels.push(miss);
      }
    }

    if (cleanChannels.length === 0) continue;

    let homeEn = "";
    let awayEn = "";
    const matchClean = normalizeMatchSeparator(m.match, "en");
    if (matchClean.includes(" v ")) {
      const parts = matchClean.split(" v ").map((t) => t.trim());
      homeEn = parts[0] || "";
      awayEn = parts[1] || "";
    } else {
      homeEn = matchClean;
    }

    matchesData.push({
      tournament: m.tournament,
      match: matchClean,
      homeId: m.team1Id || "",
      awayId: m.team2Id || "",
      homeEn,
      awayEn,
      homeArRaw: homeEn,
      awayArRaw: awayEn,
      time: m.time || "",
      channels: cleanChannels,
      country1En: "",
      country2En: "",
    });
  }

  console.log(
    `📊 عدد المباريات بعد فلترة القنوات والترددات: ${matchesData.length}`,
  );
  console.log(`📡 عدد القنوات بدون تردد: ${allMissingChannels.length}`);

  if (allMissingChannels.length > 0 && GITHUB_TOKEN) {
    await uploadMissingFrequenciesToGitHub(
      "livemissfrequencies.txt",
      allMissingChannels,
      GITHUB_TOKEN,
      repoConfig,
    );
  }

  // ===== 3. الترجمة والقواميس =====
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
    if (m.homeEn) {
      if (
        !findInDict(m.homeEn, cleanDict, "ar") &&
        !findInDict(m.homeEn, cleanMissingDict, "ar")
      ) {
        missingKeysSet.add(removeAgeSuffix(m.homeEn));
      }
    }
    if (m.awayEn) {
      if (
        !findInDict(m.awayEn, cleanDict, "ar") &&
        !findInDict(m.awayEn, cleanMissingDict, "ar")
      ) {
        missingKeysSet.add(removeAgeSuffix(m.awayEn));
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

  // ===== 4. دول الأندية القارية =====
  const clubContinentalMatchesToFetch: {
    teamId?: string;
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
        tournamentLowerCheck.includes("libertadores"));

    if (isClubContinental && m.match.includes(" v ")) {
      const team1EnFixed = findInDict(m.homeEn, cleanDict, "en") ||
        findInDict(m.homeEn, cleanMissingDict, "en") ||
        m.homeEn;
      const team2EnFixed = findInDict(m.awayEn, cleanDict, "en") ||
        findInDict(m.awayEn, cleanMissingDict, "en") ||
        m.awayEn;

      clubContinentalMatchesToFetch.push({
        teamId: m.homeId || cleanKeyForDict(m.homeEn),
        teamEn: team1EnFixed,
        teamAr: m.homeArRaw,
        tournament: tournamentEn,
      });
      clubContinentalMatchesToFetch.push({
        teamId: m.awayId || cleanKeyForDict(m.awayEn),
        teamEn: team2EnFixed,
        teamAr: m.awayArRaw,
        tournament: tournamentEn,
      });
    }
  }

  const countriesDict = await getCountriesDict(REPO_OWNER, REPO_NAME);
  const teamsToFetchFromAI: typeof clubContinentalMatchesToFetch = [];
  const resolvedTeamCountries: Record<
    string,
    { countryEn: string; countryAr: string }
  > = {};

  for (const item of clubContinentalMatchesToFetch) {
    const idKey = (item.teamId || "").trim();
    const entry = idKey ? countriesDict[idKey] : null;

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
        resolvedTeamCountries[idKey] = { countryEn, countryAr };
      } else {
        teamsToFetchFromAI.push(item);
      }
    } else {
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

    for (const item of teamsToFetchFromAI) {
      const idKey = (item.teamId || "").trim();
      if (!idKey) continue;

      const info = aiFetchedTeamCountries[idKey];
      if (!info || !info.countryEn || !info.countryEn.trim()) continue;

      newlyAddedCountries[idKey] = {
        ar: item.teamAr || item.teamEn,
        countryen: info.countryEn,
        countryar: info.countryAr,
      };
      hasNewCountries = true;
    }

    if (hasNewCountries && GITHUB_TOKEN) {
      const mergedCountries = { ...newlyAddedCountries, ...countriesDict };
      await uploadCountriesDictToGitHub(
        COUNTRIES_FILE_PATH,
        mergedCountries,
        GITHUB_TOKEN,
        repoConfig,
      );
    }
  }

  const aiFetchedTeamCountriesFinal = {
    ...resolvedTeamCountries,
    ...aiFetchedTeamCountries,
  };

  // ===== 5. بناء النتيجة النهائية =====
  const optimizedMatches = [];
  for (const m of matchesData) {
    const tournamentEn = processTournamentName(m.tournament);
    let matchEn = "";
    let matchAr = "";

    if (m.match.includes(" v ")) {
      const team1EnFixed = findInDict(m.homeEn, cleanDict, "en") ||
        findInDict(m.homeEn, cleanMissingDict, "en") ||
        m.homeEn;
      const team2EnFixed = findInDict(m.awayEn, cleanDict, "en") ||
        findInDict(m.awayEn, cleanMissingDict, "en") ||
        m.awayEn;
      let team1Ar = findInDict(m.homeEn, cleanDict, "ar") ||
        findInDict(m.homeEn, cleanMissingDict, "ar") ||
        team1EnFixed;
      let team2Ar = findInDict(m.awayEn, cleanDict, "ar") ||
        findInDict(m.awayEn, cleanMissingDict, "ar") ||
        team2EnFixed;

      team1Ar = team1Ar.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
      team2Ar = team2Ar.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");

      const isNational = isNationalTournament(tournamentEn);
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
        tournamentLowerCheck.includes("libertadores");

      if (!isNational && isClubContinental) {
        const lookupCountry = (teamId: string) => {
          const idKey = (teamId || "").trim();
          if (!idKey) return null;
          const found = aiFetchedTeamCountriesFinal[idKey];
          return found && found.countryEn ? found : null;
        };

        const team1AiCountry = lookupCountry(
          m.homeId || cleanKeyForDict(m.homeEn),
        );
        const team2AiCountry = lookupCountry(
          m.awayId || cleanKeyForDict(m.awayEn),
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

        const p1En = !team1CountryEn ||
            team1EnFixed.toLowerCase() === team1CountryEn.toLowerCase()
          ? team1EnFixed
          : `${team1EnFixed} (${team1CountryEn})`;
        const p2En = !team2CountryEn ||
            team2EnFixed.toLowerCase() === team2CountryEn.toLowerCase()
          ? team2EnFixed
          : `${team2EnFixed} (${team2CountryEn})`;
        matchEn = `${p1En} v ${p2En}`;

        const p1Ar = !team1CountryAr ||
            team1Ar.toLowerCase() === team1CountryAr.toLowerCase()
          ? team1Ar
          : `${team1Ar} (${team1CountryAr})`;
        const p2Ar = !team2CountryAr ||
            team2Ar.toLowerCase() === team2CountryAr.toLowerCase()
          ? team2Ar
          : `${team2Ar} (${team2CountryAr})`;
        matchAr = `${p1Ar} × ${p2Ar}`;
      } else {
        matchEn = `${team1EnFixed} v ${team2EnFixed}`;
        matchAr = `${team1Ar} × ${team2Ar}`;
      }
    } else {
      const singleEn = findInDict(m.homeEn, cleanDict, "en") ||
        findInDict(m.homeEn, cleanMissingDict, "en") ||
        m.homeEn;
      let singleAr = findInDict(m.homeEn, cleanDict, "ar") ||
        findInDict(m.homeEn, cleanMissingDict, "ar") ||
        singleEn;
      singleAr = singleAr.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
      matchEn = singleEn;
      matchAr = singleAr;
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

    const finalMatchEn = normalizeMatchSeparator(
      cleanUnicodeTags(removeAgeSuffix(matchEn.trim())),
      "en",
    );
    const finalMatchAr = normalizeMatchSeparator(
      cleanUnicodeTags(removeAgeSuffix(matchAr.trim())),
      "ar",
    );

    optimizedMatches.push({
      tournamentEn: `${prefix}${pureTournamentEn}`,
      tournamentAr: `${prefix}${pureTournamentAr}`,
      matchEn: finalMatchEn,
      matchAr: finalMatchAr,
      time: m.time,
      channels: m.channels,
    });
  }

  // فلترة زمنية بسيطة + ترتيب حسب الأولوية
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
    console.log("ℹ️ لا توجد مباريات لليوم بعد المعالجة، تم تخطي الرفع.");
    return;
  }

  console.log(`🏆 عدد المباريات النهائية: ${filteredMatches.length}`);

  // ===== 6. الرفع =====
  if (SECRET_KEY) {
    await uploadToMultipleCloudflare(KEY_NAME, data, SECRET_KEY, cfConfigs);

    if (GITHUB_TOKEN) {
      await uploadEncryptedToGitHub(
        ENCRYPTED_FILE_PATH,
        data,
        GITHUB_TOKEN,
        SECRET_KEY,
        repoConfig,
      );
    }
  }

  if (GITHUB_TOKEN) {
    await uploadPlainDataToGitHub(
      PLAIN_FILE_PATH,
      data,
      GITHUB_TOKEN,
      repoConfig,
    );
  }

  const WORKERS_LIST = [
    Deno.env.get("MATCHAT4") || "",
    Deno.env.get("MATCHAT5") || "",
    Deno.env.get("MATCHAT7") || "",
    Deno.env.get("MATCHAT8") || "",
  ].filter(Boolean);

  const PURGE_SECRET = Deno.env.get("PURGE_SECRET") || "";
  if (WORKERS_LIST.length > 0 && PURGE_SECRET) {
    await purgeAndWarmAllWorkers(WORKERS_LIST, PURGE_SECRET);
  }

  console.log("🏆 اكتملت جميع العمليات بنجاح!");
}

if (import.meta.main) {
  await main();
} 

/**
 * سكريبت مدمج: LiveSoccerTV → معالجة Matchat الكاملة
 * - مصدر البيانات: livesoccertv.com (بدل WinWin)
 * - جلب اسم الدولة من روابط الفرق في صفحة المباراة (بدل livecountries.json + AI)
 * - باقي المعالجة: ترجمة Gemini، ترددات، أولوية، تشفير، Cloudflare، GitHub، Workers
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
  homeCountryEn?: string;
  awayCountryEn?: string;
}

interface TournamentLink {
  name: string;
  url: string;
  pageId?: string;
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
const MAX_MATCHES = Number(Deno.env.get("MAX_MATCHES") || "150");
const TIME_OFFSET_HOURS = Number(Deno.env.get("TIME_OFFSET_HOURS") ?? "5");
/** عدد الطلبات المتوازية لصفحات المباريات (افتراضي 2 — أقل 429) */
const FETCH_CONCURRENCY = Math.max(
  1,
  Number(Deno.env.get("FETCH_CONCURRENCY") || "1"),
);
/** تأخير بين بدء كل مهمة مباراة بالميلي ثانية (افتراضي 900) */
const FETCH_DELAY_MS = Math.max(
  0,
  Number(Deno.env.get("FETCH_DELAY_MS") || "2000"),
);
/** عدد الطلبات المتوازية لصفحات البطولات (افتراضي 2) */
const COMP_CONCURRENCY = Math.max(
  1,
  Number(Deno.env.get("COMP_CONCURRENCY") || "1"),
);
/** تخطي إعادة جلب الصفحة إن وُجدت قنوات في الكاش (أسرع؛ الدول قد تبقى فارغة للكاش) */
const SKIP_CACHED_MATCH_FETCH =
  (Deno.env.get("SKIP_CACHED_MATCH_FETCH") || "false").toLowerCase() ===
    "true";

const ALLOWED_TOURNAMENTS = [
  // leagues & friendlies
  "world - club friendly",
  "oman - omani league",
  "saudi arabia - pro League",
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
 * Gemini فقط: نماذج Lite الأسرع، ثم gemini-3.6-flash كخيار توافق أخير.
 * لا يوجد Groq أو أي مزود ترجمة احتياطي في هذا السكريبت.
 */
const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
];
const GEMINI_MODEL = Deno.env.get("GEMINI_MODEL") || GEMINI_MODELS[0];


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

/** تحويل slug الموقع إلى اسم دولة إنجليزي (Title Case) */
function countrySlugToEn(slug: string): string {
  if (!slug) return "";
  return slug
    .toLowerCase()
    .trim()
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** ترجمة أسماء الدول الشائعة للعربية (بدون AI / بدون ملف) */
function countryEnToAr(countryEn: string): string {
  if (!countryEn) return "";
  const key = countryEn.toLowerCase().trim()
    .replace(/-/g, " ")
    .replace(/\s+/g, " ");

  const map: Record<string, string> = {
      
      "albania": "ألبانيا",
"algeria": "الجزائر",
"american samoa": "ساموا الأمريكية",
"andorra": "أندورا",
"angola": "أنغولا",
"argentina": "الأرجنتين",
"armenia": "أرمينيا",
"australia": "أستراليا",
"austria": "النمسا",
"azerbaijan": "أذربيجان",
"bahrain": "البحرين",
"bangladesh": "بنغلاديش",
"belgium": "بلجيكا",
"belize": "بليز",
"bhutan": "بوتان",
"bolivia": "بوليفيا",
"bosnia and herzegovina": "البوسنة والهرسك",
"brazil": "البرازيل",
"brunei darussalam": "بروناي دار السلام",
"bulgaria": "بلغاريا",
"cambodia": "كمبوديا",
"cameroon": "الكاميرون",
"canada": "كندا",
"chile": "تشيلي",
"china": "الصين",
"chinese taipei": "تايبيه الصينية",
"colombia": "كولومبيا",
"congo dr": "جمهورية الكونغو",
"cook islands": "جزر كوك",
"costa rica": "كوستاريكا",
"croatia": "كرواتيا",
"cyprus": "قبرص",
"czech republic": "التشيك",
"denmark": "الدنمارك",
"dominican republic": "جمهورية الدومينيكان",
"ecuador": "الإكوادور",
"egypt": "مصر",
"el salvador": "السلفادور",
"england": "إنجلترا",
"fiji": "فيجي",
"finland": "فنلندا",
"france": "فرنسا",
"georgia": "جورجيا",
"germany": "ألمانيا",
"gibraltar": "جبل طارق",
"greece": "اليونان",
"guatemala": "غواتيمالا",
"guinea": "غينيا",
"haiti": "هايتي",
"honduras": "هندوراس",
"hong kong": "هونغ كونغ",
"hungary": "المجر",
"india": "الهند",
"indonesia": "إندونيسيا",
"iran": "إيران",
"iraq": "العراق",
"italy": "إيطاليا",
"jamaica": "جامايكا",
"japan": "اليابان",
"jordan": "الأردن",
"kazakhstan": "كازاخستان",
"korea republic": "كوريا الجنوبية",
"kuwait": "الكويت",
"latvia": "لاتفيا",
"lebanon": "لبنان",
"libya": "ليبيا",
"lithuania": "ليتوانيا",
"malaysia": "ماليزيا",
"mali": "مالي",
"mauritania": "موريتانيا",
"mexico": "المكسيك",
"morocco": "المغرب",
"mozambique": "موزمبيق",
"myanmar": "ميانمار",
"netherlands": "هولندا",
"new caledonia": "كاليدونيا الجديدة",
"new zealand": "نيوزيلندا",
"nicaragua": "نيكاراغوا",
"norway": "النرويج",
"oman": "عُمان",
"panama": "بنما",
"papua new guinea": "بابوا غينيا الجديدة",
"paraguay": "باراغواي",
"peru": "بيرو",
"philippines": "الفلبين",
"poland": "بولندا",
"portugal": "البرتغال",
"qatar": "قطر",
"romania": "رومانيا",
"samoa": "ساموا",
"saudi arabia": "السعودية",
"scotland": "اسكتلندا",
"serbia": "صربيا",
"singapore": "سنغافورة",
"slovakia": "سلوفاكيا",
"slovenia": "سلوفينيا",
"solomon islands": "جزر سليمان",
"south africa": "جنوب أفريقيا",
"spain": "إسبانيا",
"sudan": "السودان",
"suriname": "سورينام",
"sweden": "السويد",
"switzerland": "سويسرا",
"syria": "سوريا",
"tahiti": "تاهيتي",
"tajikistan": "طاجيكستان",
"tanzania": "تنزانيا",
"thailand": "تايلاند",
"togo": "توغو",
"tonga": "تونغا",
"trinidad and tobago": "ترينيداد وتوباغو",
"tunisia": "تونس",
"turkey": "تركيا",
"turkmenistan": "تركمانستان",
"ukraine": "أوكرانيا",
"united arab emirates": "الإمارات",
"uruguay": "الأوروغواي",
"usa": "أمريكا",
"uzbekistan": "أوزبكستان",
"vanuatu": "فانواتو",
"venezuela": "فنزويلا",
"vietnam": "فيتنام",
    "wales":"ويلز",
"zambia": "زامبيا",
  };

  if (map[key]) return map[key];

  // إن لم تُعرف: أبقِ الإنجليزي (أفضل من ترجمة حرفية خاطئة)
  return countryEn;
}

/**
 * تطبيع اسم فريق للمقارنة (إزالة FC/SC وعلامات الترقيم)
 */
function normalizeTeamNameForMatch(name: string): string {
  return toLowerClean(name)
    .replace(/\b(fc|sc|cf|afc|ssc|ac|as|fk|sk|nk|bk)\b/g, "")
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * يستخرج دولتي الفريقين من روابط /teams/{country}/{team}/
 * يطابق أسماء الفريقين في عنوان المباراة مع روابطهما الحقيقية
 * (يتجنب روابط القائمة الجانبية مثل Arsenal → England)
 */
function extractTeamCountriesFromMatchHtml(
  html: string,
  matchNameHint = "",
): {
  homeCountryEn: string;
  awayCountryEn: string;
} {
  // 1) محاولة استخراج اسمي الفريقين من العنوان / الـ h1
  let homeHint = "";
  let awayHint = "";

  const titleMatch =
    html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ||
    html.match(/property=["']og:title["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);

  let titleText = "";
  if (titleMatch) {
    titleText = toLowerClean(titleMatch[1].replace(/<[^>]+>/g, ""));
  }
  if (!titleText && matchNameHint) {
    titleText = toLowerClean(matchNameHint);
  }

  // أنماط شائعة: "Al Nassr vs Al Wasl" أو "Al Nassr v Al Wasl stream"
  const vsSplit = titleText
    .replace(/\s+(?:stream|tv|schedule|live|watch).*$/i, "")
    .split(/\s+(?:vs\.?|v|×|x)\s+/i);
  if (vsSplit.length >= 2) {
    homeHint = normalizeTeamNameForMatch(vsSplit[0]);
    awayHint = normalizeTeamNameForMatch(vsSplit[1]);
  }

  // 2) جمع كل روابط الفرق من الصفحة
  type TeamLink = { countrySlug: string; teamText: string; teamNorm: string; pos: number };
  const links: TeamLink[] = [];
  const re =
    /<a[^>]*href=["']([^"']*\/teams\/([^\/"']+)\/([^\/"']*)\/?)["'][^>]*>([\s\S]*?)<\/a>/gi;

  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const countrySlug = (m[2] || "").toLowerCase().trim();
    const teamSlug = (m[3] || "").toLowerCase().trim();
    const teamText = toLowerClean(m[4].replace(/<[^>]+>/g, ""));
    if (!countrySlug || countrySlug.length < 2) continue;
    if (!teamText || teamText.length > 50) continue;

    links.push({
      countrySlug,
      teamText,
      teamNorm: normalizeTeamNameForMatch(teamText || teamSlug.replace(/-/g, " ")),
      pos: m.index,
    });
  }

  if (links.length === 0) {
    return { homeCountryEn: "", awayCountryEn: "" };
  }

  // 3) مطابقة اسم الفريق مع الرابط
  const findCountryForTeam = (hint: string): string => {
    if (!hint) return "";
    // تطابق تام أو احتواء
    let best: TeamLink | null = null;
    let bestScore = -1;

    for (const link of links) {
      if (!link.teamNorm) continue;
      let score = 0;
      if (link.teamNorm === hint) score = 100;
      else if (link.teamNorm.includes(hint) || hint.includes(link.teamNorm)) {
        score = 60 + Math.min(link.teamNorm.length, hint.length);
      } else {
        // كلمات مشتركة
        const hWords = new Set(hint.split(" ").filter((w) => w.length > 2));
        const lWords = link.teamNorm.split(" ").filter((w) => w.length > 2);
        const common = lWords.filter((w) => hWords.has(w)).length;
        if (common > 0) score = 20 + common * 15;
      }
      if (score > bestScore) {
        bestScore = score;
        best = link;
      }
    }
    return best && bestScore >= 20 ? best.countrySlug : "";
  };

  let homeSlug = findCountryForTeam(homeHint);
  let awaySlug = findCountryForTeam(awayHint);

  // 4) إن فشلت المطابقة بالاسم: خذ أول رابطين بعد عنوان المباراة (منطقة المحتوى)
  //    وتجاهل روابط القائمة الجانبية الشائعة (england للفرق الإنجليزية الكبيرة)
  if (!homeSlug || !awaySlug) {
    // قصّ HTML حول منطقة المباراة (بعد h1 أو og:title تقريباً)
    const h1Idx = html.search(/<h1[\s>]/i);
    const contentHtml = h1Idx >= 0 ? html.slice(h1Idx, h1Idx + 8000) : html;
    const contentLinks: TeamLink[] = [];
    const re2 =
      /<a[^>]*href=["']([^"']*\/teams\/([^\/"']+)\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let m2: RegExpExecArray | null;
    while ((m2 = re2.exec(contentHtml)) !== null) {
      const countrySlug = (m2[2] || "").toLowerCase().trim();
      const teamText = toLowerClean(m2[3].replace(/<[^>]+>/g, ""));
      if (!countrySlug || !teamText || teamText.length > 50) continue;
      contentLinks.push({
        countrySlug,
        teamText,
        teamNorm: normalizeTeamNameForMatch(teamText),
        pos: m2.index,
      });
    }

    const uniqueSlugs: string[] = [];
    const usedTeams = new Set<string>();
    for (const link of contentLinks) {
      if (usedTeams.has(link.teamNorm)) continue;
      usedTeams.add(link.teamNorm);
      if (!uniqueSlugs.includes(link.countrySlug) || uniqueSlugs.length < 2) {
        // نسمح بنفس الدولة لفريقين (نادر) لكن نحتاج فريقين
        if (uniqueSlugs.length === 0) {
          uniqueSlugs.push(link.countrySlug);
        } else if (uniqueSlugs.length === 1) {
          uniqueSlugs.push(link.countrySlug);
          break;
        }
      }
    }

    // منطق أدق: أول فريقين مختلفين بالاسم
    const pair: string[] = [];
    const seenTeam = new Set<string>();
    for (const link of contentLinks) {
      if (seenTeam.has(link.teamNorm)) continue;
      seenTeam.add(link.teamNorm);
      pair.push(link.countrySlug);
      if (pair.length >= 2) break;
    }

    if (!homeSlug && pair[0]) homeSlug = pair[0];
    if (!awaySlug && pair[1]) awaySlug = pair[1];
  }

  return {
    homeCountryEn: countrySlugToEn(homeSlug),
    awayCountryEn: countrySlugToEn(awaySlug),
  };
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

/** حالة تهدئة عامة عند تكرار 429 */
let rateLimitStrikes = 0;
let globalCooldownUntil = 0;

async function waitGlobalCooldown() {
  const now = Date.now();
  if (globalCooldownUntil > now) {
    const wait = globalCooldownUntil - now;
    console.warn(`🛡️ تبريد عام: انتظار ${wait}ms بسبب 429 متكرر`);
    await sleep(4000);
  }
}

async function fetchHtml(url: string, retries = 4): Promise<string> {
  const cleanUrl = stripHash(url);
  for (let i = 0; i < retries; i++) {
    await waitGlobalCooldown();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch(cleanUrl, {
        headers: HEADERS,
        signal: controller.signal,
      });
      if (res.ok) {
        // نجاح → تخفيف تدريجي للضربات
        if (rateLimitStrikes > 0) rateLimitStrikes = Math.max(0, rateLimitStrikes - 1);
        return await res.text();
      }

      if (res.status === 429 || res.status === 403 || res.status >= 500) {
        rateLimitStrikes++;
        // احترم Retry-After إن وُجد
        const retryAfterHdr = res.headers.get("retry-after");
        let retryAfterMs = 0;
        if (retryAfterHdr) {
          const sec = Number(retryAfterHdr);
          if (Number.isFinite(sec) && sec > 0) {
            retryAfterMs = Math.min(sec * 1000, 60000);
          }
        }

        // backoff أسي قوي عند 429
        const base = res.status === 429 ? 5000 : 2000;
        const exp = base * Math.pow(2, i) + Math.floor(Math.random() * 1500);
        const backoff = Math.max(retryAfterMs, exp);

        // تبريد عام يزداد مع تكرار 429
        if (res.status === 429) {
          const extra = Math.min(15000 * rateLimitStrikes, 45000);
          globalCooldownUntil = Date.now() + Math.max(backoff, extra);
        }

        console.warn(
          `⏳ HTTP ${res.status} — انتظار ${backoff}ms (محاولة ${i + 1}/${retries}, strikes=${rateLimitStrikes})`,
        );
        await sleep(backoff);
        continue;
      }
      throw new Error(`HTTP ${res.status} for ${cleanUrl}`);
    } catch (err: any) {
      if (err?.name === "AbortError") {
        console.warn(`⏳ timeout 25s لـ ${cleanUrl} — إعادة (${i + 1}/${retries})`);
        await sleep(1200 * (i + 1));
        continue;
      }
      if (i === retries - 1) throw err;
      await sleep(1000 * (i + 1));
    } finally {
      clearTimeout(timeoutId);
    }
  }
  throw new Error(`Failed after ${retries} retries: ${cleanUrl}`);
}

/** تنفيذ مهام متوازية بعدد محدود (pool) */
async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i], i);
      }
    },
  );
  await Promise.all(workers);
  return results;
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

  const addTournament = (nameRaw: string, urlRaw: string, pageId = "") => {
    const name = toLowerClean(nameRaw.replace(/<[^>]+>/g, " "));
    if (!name || !isAllowedTournament(name)) return;
    const url = urlRaw ? toAbsoluteUrl(urlRaw) : `${BASE_ORIGIN}/`;
    const key = normalizeTournamentKey(name);
    const existing = byKey.get(key);
    if (existing) {
      if (pageId && !existing.pageId) existing.pageId = pageId;
      if (urlRaw && (!existing.url || existing.url === `${BASE_ORIGIN}/`)) {
        existing.url = url;
      }
    } else {
      byKey.set(key, { name, url, pageId });
    }
  };

  // 1) الطريقة القديمة: competition_row.
  const divRegex =
    /<div\b[^>]*class=["'][^"']*competition_row[^"']*["'][^>]*>[\s\S]*?<\/div>\s*<\/div>/gi;
  for (const m of html.matchAll(divRegex)) {
    const block = m[0];
    const nameMatch =
      block.match(/class=["'][^"']*r_compname[^"'][^>]*>([\s\S]*?)<\//i) ||
      block.match(/class=["'][^"']*r_complink[^"'][^>]*>([\s\S]*?)<\//i);
    const href = block.match(/<a\b[^>]*href=["']([^"']*\/competitions\/[^"']*)["']/i)?.[1] || "";
    const pageId = block.match(/(?:data-pageid|pageid)=["']?(\d+)/i)?.[1] || "";
    if (nameMatch) addTournament(nameMatch[1], href, pageId);
  }

  // 2) كل صفوف sortable_comp. لا نعتمد على ترتيب attributes أو على وجود href.
  // نقرأ opening tag أولاً ثم نأخذ محتوى الصف حتى إغلاقه.
  const openingRegex = /<tr\b[^>]*\bclass\s*=\s*(["'])[^"']*\bsortable_comp\b[^"']*\1[^>]*>/gi;
  for (const m of html.matchAll(openingRegex)) {
    const opening = m[0];
    const start = m.index ?? 0;
    const closeIndex = html.indexOf("</tr>", start + opening.length);
    const row = closeIndex >= 0
      ? html.slice(start, closeIndex + 5)
      : opening;
    const pageId =
      opening.match(/\bid\s*=\s*["']?(\d+)["']?/i)?.[1] ||
      row.match(/\bdata-pageid\s*=\s*["']?(\d+)["']?/i)?.[1] ||
      row.match(/\bpageid\s*=\s*["']?(\d+)["']?/i)?.[1] || "";

    const href = row.match(/<a\b[^>]*href=["']([^"']*\/competitions\/[^"']*)["']/i)?.[1] || "";
    const candidates = [
      row.match(/class=["'][^"']*\br_compname\b[^"']*["'][^>]*>([\s\S]*?)<\//i)?.[1],
      row.match(/class=["'][^"']*\br_complink\b[^"']*["'][^>]*>([\s\S]*?)<\//i)?.[1],
      row.match(/class=["'][^"']*\bflag\b[^"']*["'][^>]*>([\s\S]*?)<\//i)?.[1],
      ...Array.from(row.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi), x => x[1]),
    ].filter((x): x is string => Boolean(x));

    const accepted = candidates.find(candidate => {
      const clean = toLowerClean(candidate.replace(/<[^>]+>/g, " "));
      return clean && isAllowedTournament(clean);
    });
    if (accepted) {
      addTournament(accepted, href, pageId);
    } else if (pageId) {
      // بعض الصفوف تضع الاسم في title أو data-label بدلاً من النص المرئي.
      const fallbackName =
        row.match(/\b(?:title|data-title|data-name)=["']([^"']+)["']/i)?.[1] || "";
      if (fallbackName) addTournament(fallbackName, href, pageId);
    }
  }

  // 3) روابط البطولات المباشرة: احتفاظ بالتوافق مع تنسيقات الصفحة القديمة.
  const linkRegex =
    /<a\b[^>]*href=["']([^"']*\/competitions\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of html.matchAll(linkRegex)) {
    const rawName = toLowerClean(m[2].replace(/<[^>]+>/g, " "));
    if (!rawName || !isAllowedTournament(rawName)) continue;
    const url = toAbsoluteUrl(m[1]);
    if (!url || !/\/competitions\/[^/]+\/[^/]+/i.test(url)) continue;
    addTournament(rawName, m[1]);
  }

  return Array.from(byKey.values());
}

async function fetchCompetitionSchedule(pageId: string, targetDate: string): Promise<string> {
  const params = new URLSearchParams({
    pagetype: "scompetition",
    pageid: pageId,
    date: targetDate,
    tab: "Live",
  });
  return await fetchHtml(`${BASE_ORIGIN}/xschedule.php?${params.toString()}`);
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

async function fetchMatchChannels(
  url: string,
  matchNameHint = "",
): Promise<{
  channels: string[];
  homeCountryEn: string;
  awayCountryEn: string;
}> {
  const cleanUrl = stripHash(url);
  const html = await fetchHtml(cleanUrl);

  // استخراج الدول بمطابقة أسماء الفريقين (يتجنب روابط القائمة الجانبية)
  const { homeCountryEn, awayCountryEn } =
    extractTeamCountriesFromMatchHtml(html, matchNameHint);

  const fallbackChannels = extractChannelsFallbackHtml(html);
  const cleanedFallback = cleanChannelsAfterAllChannels(fallbackChannels);
  if (cleanedFallback.length > 0) {
    return { channels: cleanedFallback, homeCountryEn, awayCountryEn };
  }

  const jsonLdChannels = extractChannelsFromJsonLd(html);
  return {
    channels: cleanChannelsAfterAllChannels(jsonLdChannels),
    homeCountryEn,
    awayCountryEn,
  };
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

  for (const [key, entry] of entries) {
    if (normalizeChannelKey(key) === searchKey) {
      matchedEntry = entry;
      break;
    }
  }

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

async function callGeminiJson(
  systemPrompt: string,
  userContent: string,
  temperature = 0.0,
): Promise<Record<string, any>> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return {};

  const preferred = Deno.env.get("GEMINI_MODEL") || GEMINI_MODEL;
  const modelsToTry = [preferred, ...GEMINI_MODELS.filter((m) => m !== preferred)];

  for (const model of modelsToTry) {
    for (const forceJson of [true, false]) {
      const system = forceJson
        ? systemPrompt
        : systemPrompt + "\n\nReturn ONLY one valid JSON object. No markdown or explanation.";

      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey,
              },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: system }] },
                contents: [{ role: "user", parts: [{ text: userContent }] }],
                generationConfig: {
                  temperature,
                  maxOutputTokens: 2048,
                  ...(forceJson ? { responseMimeType: "application/json" } : {}),
                },
              }),
            },
          );

          const raw = await response.text();
          if (!response.ok) {
            console.warn(`⚠️ Gemini [${model}] فشل (${response.status}): ${raw.slice(0, 220)}`);
            if (response.status === 429 && attempt === 1) {
              await sleep(1200);
              continue;
            }
            break;
          }

          const data = JSON.parse(raw);
          const content = (data?.candidates?.[0]?.content?.parts || [])
            .map((part: any) => part.text || "")
            .join("\n");
          const parsed = safeParseJsonObject(content);
          if (Object.keys(parsed).length) {
            console.log(`✅ تمت الاستجابة عبر Gemini: ${model}`);
            return parsed;
          }
          console.warn(`⚠️ Gemini [${model}] أعاد نصاً لا يحتوي JSON صالحاً.`);
          break;
        } catch (error) {
          console.warn(`⚠️ خطأ اتصال Gemini [${model}]: ${String(error).slice(0, 180)}`);
          break;
        }
      }
    }
  }
  return {};
}

/** الترجمة عبر Gemini فقط؛ لا يوجد أي انتقال إلى مزود آخر. */
async function callAIJson(
  systemPrompt: string,
  userContent: string,
  temperature = 0.0,
): Promise<Record<string, any>> {
  if (!Deno.env.get("GEMINI_API_KEY")) {
    console.warn("⚠️ لا يمكن الترجمة: GEMINI_API_KEY غير مضبوط.");
    return {};
  }
  const result = await callGeminiJson(systemPrompt, userContent, temperature);
  if (!Object.keys(result).length) {
    console.error("❌ فشلت جميع محاولات Gemini؛ لن يتم استخدام أي مزود بديل.");
  }
  return result;
}

function isMostlyArabic(text: string): boolean {
  const arabic = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const latin = (text.match(/[a-zA-Z]/g) || []).length;
  return arabic > 0 && arabic >= latin;
}

/** تصنيف بسيط للنص: فريق / بطولة / دولة / عام */
function classifyTranslationKind(text: string): "team" | "competition" | "country" | "generic" {
  const t = (text || "").toLowerCase().trim();
  if (!t) return "generic";

  const countryHints = [
    "saudi arabia", "united arab emirates", "uae", "egypt", "morocco", "tunisia",
    "algeria", "iraq", "jordan", "syria", "qatar", "bahrain", "kuwait", "oman",
    "iran", "uzbekistan", "england", "spain", "italy", "germany", "france",
    "portugal", "netherlands", "brazil", "argentina", "turkey", "japan",
    "south korea", "china", "australia", "united states", "mexico",
  ];
  if (countryHints.some((c) => t === c || t === c.replace(/\s+/g, "-"))) {
    return "country";
  }

  const competitionHints = [
    "league", "cup", "liga", "serie", "bundesliga", "ligue", "championship",
    "premier", "primera", "division", "división", "taca", "taça", "copa",
    "coppa", "pokal", "super cup", "nations", "champions", "europa",
    "conference", "confederation", "friendly", "qualif", "afc", "caf",
    "uefa", "concacaf", "conmebol", "world cup", "asian cup", "gold cup",
    "botola", "pro league", "stars league",
  ];
  if (competitionHints.some((h) => t.includes(h)) || /\s+-\s+/.test(t)) {
    return "competition";
  }

  return "team";
}

/** تنظيف وتحسين الناتج العربي بعد الترجمة */
function polishArabicTranslation(ar: string, kind: "team" | "competition" | "country" | "generic"): string {
  if (!ar) return "";
  let result = cleanUnicodeTags(ar)
    .replace(/پ/g, "ب")
    .replace(/ڤ/g, "ف")
    .replace(/گ/g, "ج")
    .replace(/چ/g, "ج")
    .replace(/[^\u0600-\u06FF\s0-9\/\-×]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  result = result.replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات");
  result = result.replace(/\bU\.?A\.?E\.?\b/gi, "الإمارات");

  if (kind === "team") {
    result = cleanArabicClubPrefixes(result);
  }

  // إزالة بادئات شائعة غير مرغوبة في أسماء الدوريات عند تكرارها
  if (kind === "competition") {
    result = result
      .replace(/^(بطولة|دوري|كأس)\s+بطولة\s+/g, "$1 ")
      .replace(/\s+/g, " ")
      .trim();
  }

  return result;
}

/** هل الترجمة العربية ضعيفة (لاتينية غالباً أو مطابقة للمصدر الإنجليزي)؟ */
function isWeakArabicTranslation(src: string, ar: string): boolean {
  if (!ar) return true;
  if (isMostlyArabic(src)) return false;
  const arabicChars = (ar.match(/[\u0600-\u06FF]/g) || []).length;
  const latinChars = (ar.match(/[a-zA-Z]/g) || []).length;
  if (arabicChars === 0) return true;
  if (latinChars > arabicChars) return true;
  // إذا بقيت مطابقة تقريباً للمصدر الإنجليزي
  const normSrc = cleanKeyForDict(src);
  const normAr = cleanKeyForDict(ar);
  if (normSrc && normSrc === normAr) return true;
  return false;
}

async function translateBatchWithAI(
  texts: string[],
): Promise<Record<string, any>> {
  if (texts.length === 0) return {};
  if (!Deno.env.get("GEMINI_API_KEY")) {
    console.warn("⚠️ لا يمكن الترجمة: اضبط GEMINI_API_KEY");
    return {};
  }

  const systemPrompt = `You are an expert football (soccer) translator for Arabic sports media (beIN, SSC, Abu Dhabi Sports style).

TASK: For each input name, return the STANDARD English name AND the STANDARD Arabic sports-commentary name used on Arab TV.

OUTPUT FORMAT (JSON only):
{"items":[{"id":0,"en":"...","ar":"...","kind":"team|competition|country"}, ...]}

GLOBAL RULES:
1. Always fill BOTH "en" and "ar". Never leave "ar" in Latin letters.
2. Arabic = Modern Standard Arabic used in football commentary. NEVER use Persian letters: پ ڤ گ چ.
3. For club names: strip FC / SC / CF / AFC / Club / نادي / إف سي / إس سي / سي إف from Arabic (exception: "St." → "سانت", "Sporting" may stay as "سبورتينغ").
4. UAE / United Arab Emirates → Arabic MUST be "الإمارات" only (never "الإمارات العربية المتحدة").
5. Keep official short forms when that is the common Arabic name (e.g. PSG → باريس سان جيرمان, not "باريس").
6. Do NOT transliterate letter-by-letter when a well-known Arabic form exists.
7. Competitions: prefer the form used in Arab broadcasts (الدوري الإنجليزي الممتاز, دوري أبطال أوروبا, ...).
8. Countries: use the common Arabic country name (Saudi Arabia → السعودية, Egypt → مصر, ...).
9. Match the same "id" from the input list. No markdown, no extra keys, no explanations.

CANONICAL CLUB EXAMPLES (follow these exactly when they appear):
- Real Madrid → ريال مدريد
- Barcelona / FC Barcelona → برشلونة
- Manchester United → مانشستر يونايتد
- Manchester City → مانشستر سيتي
- Liverpool → ليفربول
- Arsenal → أرسنال
- Chelsea → تشيلسي
- Tottenham Hotspur / Tottenham → توتنهام
- Bayern Munich / Bayern München → بايرن ميونخ
- Borussia Dortmund → بوروسيا دورتموند
- Juventus → يوفنتوس
- Inter Milan / Internazionale → إنتر ميلان
- AC Milan / Milan → ميلان
- Napoli → نابولي
- Roma / AS Roma → روما
- Paris Saint-Germain / PSG → باريس سان جيرمان
- Ajax → أياكس
- Benfica → بنفيكا
- Porto / FC Porto → بورتو
- Sporting CP / Sporting Lisbon → سبورتينغ لشبونة
- Al Hilal → الهلال
- Al Nassr / Al Nasr → النصر
- Al Ittihad → الاتحاد
- Al Ahli (Saudi) → الأهلي
- Al Ahly (Egypt) → الأهلي
- Zamalek → الزمالك
- Pyramids → بيراميدز
- Al Wasl → الوصل
- Al Ain → العين
- Shabab Al Ahli → شباب الأهلي
- Al Sadd → السد
- Al Duhail → الدحيل
- Al Rayyan → الريان
- Persepolis → برسبوليس
- Esteghlal → استقلال
- Al Quwa Al Jawiya → القوة الجوية
- Al Shorta → الشرطة
- Raja Casablanca / Raja → الرجاء
- Wydad → الوداد
- Esperance / Espérance de Tunis → الترجي
- CSKA → سيسكا
- FCSB / Steaua → ستيوا بوخاريست
- Galatasaray → غلطة سراي
- Fenerbahçe / Fenerbahce → فنربخشة
- Beşiktaş / Besiktas → بشكتاش

COMPETITION EXAMPLES:
- Premier League / England - Premier League → الدوري الإنجليزي الممتاز
- Championship / England - Championship → دوري البطولة الإنجليزية
- La Liga / Spain - Primera Division → الدوري الإسباني
- Serie A → الدوري الإيطالي الممتاز
- Serie B → الدوري الإيطالي الدرجة الثانية
- Bundesliga → الدوري الألماني
- Ligue 1 → الدوري الفرنسي
- Primeira Liga / Liga Portugal → الدوري البرتغالي
- Eredivisie → الدوري الهولندي
- Saudi Pro League → دوري روشن السعودي
- UAE Pro League → دوري أدنوك للمحترفين
- Egyptian Premier League → الدوري المصري الممتاز
- Botola Pro → البطولة الاحترافية المغربية
- UEFA Champions League → دوري أبطال أوروبا
- UEFA Europa League → الدوري الأوروبي
- UEFA Conference League → دوري المؤتمر الأوروبي
- AFC Champions League Elite → دوري أبطال آسيا للنخبة
- AFC Champions League Two → دوري أبطال آسيا 2
- CAF Champions League → دوري أبطال أفريقيا
- CAF Confederation Cup → كأس الكونفدرالية الأفريقية
- Copa Libertadores → كوبا ليبرتادوريس
- Copa Sudamericana → كوبا سوداميريكانا
- FIFA Club World Cup → كأس العالم للأندية
- FA Cup → كأس الاتحاد الإنجليزي
- EFL Cup / League Cup → كأس الرابطة الإنجليزية
- Copa del Rey → كأس الملك الإسباني
- Coppa Italia → كأس إيطاليا
- King Cup (Saudi) → كأس الملك
- President's Cup (UAE) → كأس رئيس الدولة

COUNTRY EXAMPLES:
- Saudi Arabia → السعودية
- United Arab Emirates / UAE → الإمارات
- Egypt → مصر
- Morocco → المغرب
- Tunisia → تونس
- Algeria → الجزائر
- Iraq → العراق
- Jordan → الأردن
- Syria → سوريا
- Qatar → قطر
- Bahrain → البحرين
- Kuwait → الكويت
- Iran → إيران
- England → إنجلترا
- Spain → إسبانيا
- Italy → إيطاليا
- Germany → ألمانيا
- France → فرنسا
- Portugal → البرتغال
- Brazil → البرازيل
- Argentina → الأرجنتين
- Turkey → تركيا
- Japan → اليابان
- South Korea → كوريا الجنوبية`;

  console.log(
    `🤖 جاري الترجمة عبر Gemini فقط (${texts.length} عنصر) — prompt محسّن...`,
  );
  const finalMap: Record<string, any> = {};

  const batchSize = 30;
  for (let i = 0; i < texts.length; i += batchSize) {
    if (i > 0) await sleep(1600);
    const batch = texts.slice(i, i + batchSize);
    const numbered = batch.map((t, idx) => ({
      id: idx,
      text: t,
      kind: classifyTranslationKind(t),
      direction: isMostlyArabic(t) ? "ar_to_en" : "en_to_ar",
    }));

    const userContent =
      `Translate each item to BOTH standard English and standard Arabic sports names.\n` +
      `Respect the "kind" field (team / competition / country).\n` +
      `Return JSON with "items" array matching each id exactly.\n` +
      JSON.stringify({ list: numbered }, null, 2);

    const result = await callAIJson(systemPrompt, userContent, 0.0);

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
            items.push({ id: idNum, en: v.en, ar: v.ar, kind: v.kind });
          } else {
            const src = batch.find((b) => b === k) || k;
            const kind = classifyTranslationKind(src);
            finalMap[src] = {
              en: cleanUnicodeTags(String(v.en || "")).trim() || src,
              ar: polishArabicTranslation(String(v.ar || ""), kind),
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

      const kind = (item.kind as any) || classifyTranslationKind(src);

      let en = cleanUnicodeTags(String(item.en || item.english || "")).trim();
      let ar = polishArabicTranslation(
        String(item.ar || item.arabic || ""),
        kind,
      );

      if (!en && isMostlyArabic(src)) {
        en = src;
      } else if (!en) {
        en = src;
      }
      if (!ar && isMostlyArabic(src)) {
        ar = polishArabicTranslation(src, kind);
      }

      // إعادة محاولة سريعة إذا كانت الترجمة العربية ضعيفة
      if (isWeakArabicTranslation(src, ar) && !isMostlyArabic(src)) {
        try {
          const retryPrompt =
            `Translate this single football name to Arabic sports commentary style. ` +
            `Return JSON: {"en":"...","ar":"..."}. ` +
            `Source kind: ${kind}. Source text: ${JSON.stringify(src)}`;
          const retry = await callAIJson(
            "You are a precise Arabic football name translator. Reply with JSON only.",
            retryPrompt,
            0.0,
          );
          const retryEn = cleanUnicodeTags(String(retry.en || en)).trim();
          const retryAr = polishArabicTranslation(
            String(retry.ar || ""),
            kind,
          );
          if (retryAr && !isWeakArabicTranslation(src, retryAr)) {
            en = retryEn || en;
            ar = retryAr;
          }
        } catch (_) {
          /* keep original */
        }
      }

      if (en || ar) {
        finalMap[src] = { en: en || src, ar: ar || en || src };
      }
    }

    for (const t of batch) {
      if (!finalMap[t]) {
        const kind = classifyTranslationKind(t);
        if (isMostlyArabic(t)) {
          finalMap[t] = {
            en: t,
            ar: polishArabicTranslation(t, kind),
          };
        } else {
          finalMap[t] = { en: t, ar: t };
        }
      }
    }
  }

  const okCount = Object.values(finalMap).filter(
    (v: any) => v && v.en && v.ar && v.en !== v.ar && !isWeakArabicTranslation(v.en, v.ar),
  ).length;
  console.log(
    `✅ اكتملت الترجمة عبر Gemini فقط. عناصر: ${Object.keys(finalMap).length} | ترجمات قوية تقريباً: ${okCount}`,
  );
  return finalMap;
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

  // ===== 1. جلب البيانات من LiveSoccerTV =====
  const targetDate = getTargetDateYmd();
  console.log(
    `🕒 targetDate=${targetDate} | TIME_OFFSET_HOURS=${TIME_OFFSET_HOURS} | ALLOW_ALL=${ALLOW_ALL_TOURNAMENTS} | FILTER_BY_DATE=${FILTER_BY_DATE} | MAX_MATCHES=${MAX_MATCHES} | FETCH_CONCURRENCY=${FETCH_CONCURRENCY} | COMP_CONCURRENCY=${COMP_CONCURRENCY}`,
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
  console.log(
    `🏆 allowed tournament links found: ${tournamentLinks.length} | COMP_CONCURRENCY=${COMP_CONCURRENCY}`,
  );

  // جلب صفحات البطولات القديمة وxschedule بشكل مستقل؛ ففشل أحدهما لا يمنع الآخر.
  await mapPool(tournamentLinks, COMP_CONCURRENCY, async (comp) => {
    let compMatchesCount = 0;
    let ajaxParsedCount = 0;
    let addedFromAjax = 0;

    // الجلب القديم للبطولة يبقى كما هو.
    try {
      const compHtml = await fetchHtml(comp.url);
      const compMatches = parseMatchesFromHtml(
        compHtml,
        targetDate,
        FILTER_BY_DATE,
        comp.name,
      );
      compMatchesCount = compMatches.length;
      for (const match of compMatches) {
        const key = stripHash(match.url);
        if (!matchMap.has(key)) matchMap.set(key, match);
      }
    } catch (err: any) {
      console.warn(`⚠️ competition page failed ${comp.name}: ${err?.message || err}`);
    }

    // AJAX لا يعتمد على نجاح صفحة البطولة العادية.
    if (comp.pageId) {
      try {
        const ajaxHtml = await fetchCompetitionSchedule(comp.pageId, targetDate);
        const ajaxMatches = parseMatchesFromHtml(
          ajaxHtml,
          targetDate,
          FILTER_BY_DATE,
          comp.name,
        );
        ajaxParsedCount = ajaxMatches.length;
        for (const match of ajaxMatches) {
          const key = stripHash(match.url);
          if (!matchMap.has(key)) {
            matchMap.set(key, match);
            addedFromAjax++;
          }
        }
      } catch (ajaxErr: any) {
        console.warn(`⚠️ xschedule failed ${comp.name} [pageid=${comp.pageId}]: ${ajaxErr?.message || ajaxErr}`);
      }
    } else {
      console.warn(`⚠️ no pageId for ${comp.name}; xschedule skipped`);
    }

    console.log(
      `📂 ${comp.name} [pageid=${comp.pageId || "MISSING"}]: ${compMatchesCount} page matches | AJAX parsed=${ajaxParsedCount} | AJAX new=+${addedFromAjax}`,
    );
  });

  let matches = Array.from(matchMap.values());
  console.log(`🎯 total matches before limit: ${matches.length}`);

  if (MAX_MATCHES > 0 && matches.length > MAX_MATCHES) {
    matches = matches.slice(0, MAX_MATCHES);
  }

  // جلب القنوات + الدول — متوازٍ أسرع
  console.log(
    `⚡ FETCH_CONCURRENCY=${FETCH_CONCURRENCY} | FETCH_DELAY_MS=${FETCH_DELAY_MS} | SKIP_CACHED=${SKIP_CACHED_MATCH_FETCH}`,
  );

  const results: MatchResult[] = await mapPool(
    matches,
    FETCH_CONCURRENCY,
    async (m, index) => {
      const cleanUrl = stripHash(m.url);

      // تخطي الشبكة إن طُلب ذلك ووُجد كاش
      if (SKIP_CACHED_MATCH_FETCH) {
        const cached = prevChannelsMap.get(cleanUrl) || [];
        if (cached.length > 0) {
          console.log(`💾 ${m.match}: skip fetch (cache ${cached.length})`);
          return {
            ...m,
            url: cleanUrl,
            channels: cached,
            homeCountryEn: "",
            awayCountryEn: "",
          };
        }
      }

      try {
        // تأخير خفيف متدرج لتقليل ضغط الـ burst
        if (FETCH_DELAY_MS > 0) {
          await sleep(FETCH_DELAY_MS * (index % FETCH_CONCURRENCY));
        }
        const { channels, homeCountryEn, awayCountryEn } =
          await fetchMatchChannels(cleanUrl, m.match);

        if (channels.length > 0) {
          console.log(
            `📺 ${m.match}: ${channels.length} | 🌍 ${homeCountryEn} vs ${awayCountryEn}`,
          );
          return {
            ...m,
            url: cleanUrl,
            channels,
            homeCountryEn,
            awayCountryEn,
          };
        }

        const cached = prevChannelsMap.get(cleanUrl) || [];
        console.log(`💾 ${m.match}: 0 live -> fallback ${cached.length}`);
        return {
          ...m,
          url: cleanUrl,
          channels: cached,
          homeCountryEn: homeCountryEn || "",
          awayCountryEn: awayCountryEn || "",
        };
      } catch (err: any) {
        const cached = prevChannelsMap.get(cleanUrl) || [];
        console.warn(
          `⚠️ ${m.match}: ${err?.message || err} -> fallback ${cached.length}`,
        );
        return {
          ...m,
          url: cleanUrl,
          channels: cached,
          homeCountryEn: "",
          awayCountryEn: "",
        };
      }
    },
  );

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
      country1En: m.homeCountryEn || "",
      country2En: m.awayCountryEn || "",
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

  // ===== 4. بناء النتيجة النهائية (الدول من الموقع مباشرة) =====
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
        const team1CountryEn = (m.country1En || "").trim();
        const team2CountryEn = (m.country2En || "").trim();

        // ترجمة الدولة: قاموس ثابت أولاً، ثم قواميس الترجمة، ثم الإنجليزي
        let team1CountryAr =
          countryEnToAr(team1CountryEn) ||
          findInDict(team1CountryEn, cleanDict, "ar") ||
          findInDict(team1CountryEn, cleanMissingDict, "ar") ||
          team1CountryEn;
        let team2CountryAr =
          countryEnToAr(team2CountryEn) ||
          findInDict(team2CountryEn, cleanDict, "ar") ||
          findInDict(team2CountryEn, cleanMissingDict, "ar") ||
          team2CountryEn;

        // إذا countryEnToAr أعاد نفس الإنجليزي ولم توجد ترجمة عربية حقيقية
        if (team1CountryAr === team1CountryEn) {
          const fromDict =
            findInDict(team1CountryEn, cleanDict, "ar") ||
            findInDict(team1CountryEn, cleanMissingDict, "ar");
          if (fromDict) team1CountryAr = fromDict;
        }
        if (team2CountryAr === team2CountryEn) {
          const fromDict =
            findInDict(team2CountryEn, cleanDict, "ar") ||
            findInDict(team2CountryEn, cleanMissingDict, "ar");
          if (fromDict) team2CountryAr = fromDict;
        }

        team1CountryAr = team1CountryAr
          .replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات")
          .trim();
        team2CountryAr = team2CountryAr
          .replace(/الإمارات\s+العربية\s+المتحدة/g, "الإمارات")
          .trim();

        const p1En =
          !team1CountryEn ||
          team1EnFixed.toLowerCase() === team1CountryEn.toLowerCase()
            ? team1EnFixed
            : `${team1EnFixed} (${team1CountryEn})`;
        const p2En =
          !team2CountryEn ||
          team2EnFixed.toLowerCase() === team2CountryEn.toLowerCase()
            ? team2EnFixed
            : `${team2EnFixed} (${team2CountryEn})`;
        matchEn = `${p1En} v ${p2En}`;

        const p1Ar =
          !team1CountryAr ||
          team1Ar.toLowerCase() === team1CountryAr.toLowerCase()
            ? team1Ar
            : `${team1Ar} (${team1CountryAr})`;
        const p2Ar =
          !team2CountryAr ||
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

  // ===== 5. الرفع =====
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

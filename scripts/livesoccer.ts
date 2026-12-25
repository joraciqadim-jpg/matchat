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

const SCHEDULE_URL = "https://www.livesoccertv.com/schedules/";
const OUTPUT_FILE = "livesoccertv_test.json";
const REPO_OWNER = "joraciqadim-jpg";
const REPO_NAME = "matchat";

const ALLOW_ALL_TOURNAMENTS = false;
const FILTER_BY_DATE =
  (Deno.env.get("FILTER_BY_DATE") || "false").toLowerCase() === "true";
const MAX_MATCHES = Number(Deno.env.get("MAX_MATCHES") || "10");

const ALLOWED_TOURNAMENTS = [
  // Leagues & Friendlies
  "England - Premier League",
  "Portugal - Primeira Liga",
  "Belgium - Pro League",
  "Italy - Serie B",
  "Scotland - Scottish Premiership",
  "United States - Major Arena Soccer League",
  "Bahrain - Bahraini Premier League",
  "Egypt - Egyptian Premier League",
  "Morocco - Botola Pro",
  "Portugal - Segunda liga",
  "Qatar - QSL Cup",
  "Sudan - Sudan Premier League",
  "Syria - Syrian Premier League",
  "Tunisia - Ligue Professionnelle 1",
  "United Arab Emirates - UAE First Division League",
  "World - Friendly",
  "England - Championship",
  "Algeria - Ligue 1 Algérie",
  "Jordan - Jordan League",
  "Saudi Arabia - Division 1",
  "United Arab Emirates - UAE Pro League",
  // Europe
  "Europe - UEFA Champions League",
  "Europe - UEFA Europa League",
  "Europe - UEFA Conference League",
  "Europe - UEFA Super Cup",
  "Europe - UEFA Euro",
  "Europe - UEFA Euro Qualifying",
  "Europe - UEFA Nations League",
  // Africa
  "Africa - CAF Champions League",
  "Africa - CAF Confederation Cup",
  "Africa - CAF Super Cup",
  "Africa - Africa Cup of Nations",
  "Africa - Africa Cup of Nations Qualification",
  "Africa - African Nations Championship",
  "Africa - African Nations Championship Qualification",
  // Asia
  "Asia - AFC Champions League Elite",
  "Asia - AFC Champions League Two",
  "Asia - AFC Challenge League",
  "Asia - AFC Asian Cup",
  "Asia - Asian Cup Qualification",
  "Asia - AFC Challenge Cup",
  "Asia - ASEAN Championship",
  "Asia - ASEAN Club Championship",
  "Asia - Arab Club Champions Cup",
  "Asia - Arabian Gulf Cup",
  // North America
  "North America - CONCACAF Champions Cup",
  "North America - CONCACAF Central American Cup",
  "North America - CONCACAF Caribbean Cup",
  "North America - CONCACAF Caribbean Shield",
  "North America - Leagues Cup",
  "North America - Campeones Cup",
  "North America - CFU Club Championship",
  "North America - CONCACAF Gold Cup",
  "North America - CONCACAF Gold Cup Qualification",
  "North America - CONCACAF Nations League",
  "North America - CONCACAF Nations League Qualifying",
  "North America - CONCACAF League",
  "North America - Copa Centroamericana",
  // South America
  "South America - Copa Libertadores",
  "South America - Copa Sudamericana",
  "South America - Recopa Sudamericana",
  "South America - Copa América",
  // Domestic Cups
  "Belgium - Belgian Cup",
  "England - FA Cup",
  "England - League Cup",
  "England - National League Cup",
  "England - FA Trophy",
  "England - FA Vase",
  "England - EFL Trophy",
  "France - Coupe de France",
  "Italy - Coppa Italia",
  "Portugal - Taça de Portugal",
  "Portugal - Taça da Liga",
  "Scotland - Scottish Cup",
  "Scotland - Scottish League Cup",
  "Scotland - Scottish Challenge Cup",
  "Scotland - Scottish Junior Cup",
  "Spain - Copa del Rey",
  "Spain - Copa Catalunya",
  "Switzerland - Schweizer Cup",
  "Turkey - Turkish Cup",
  "Algeria - Algeria Cup",
  "Egypt - Egypt Cup",
  "Morocco - Moroccan Cup",
  "Tunisia - Tunisian Cup",
  "Bahrain - Bahraini King's Cup",
  "Bahrain - Federation Cup",
  "Jordan - Jordan Cup",
  "Qatar - Qatar Cup",
  "Qatar - Emir of Qatar Cup",
  "Saudi Arabia - King Cup",
  "Saudi Arabia - Prince Faisal Bin Fahad Cup",
  "United Arab Emirates - President's Cup",
  "United Arab Emirates - UAE League Cup",
  "Argentina - Copa Argentina",
  "Brazil - Copa do Brasil",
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
  "Referer": "https://www.livesoccertv.com/",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&hellip;/gi, "…")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTournamentKey(name: string): string {
  return decodeHtmlEntities(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b20\d{2}(\/20\d{2})?\b/g, "")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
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

  // Match without strict country prefix if LiveSoccerTV omits it in some rows.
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
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Date().toISOString().slice(0, 10);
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

async function fetchHtml(url: string, retries = 3): Promise<string> {
  for (let i = 0; i < retries; i++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) return await res.text();
    if (res.status === 429 || res.status === 403 || res.status >= 500) {
      await sleep(2000 * (i + 1));
      continue;
    }
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  throw new Error(`Failed after ${retries} retries: ${url}`);
}

function logScheduleDiagnostics(html: string): void {
  const koMatches = [...html.matchAll(/data-ko="([^"]+)"/g)];
  const tables = [...html.matchAll(/<table[^>]*class="([^"]*)"[^>]*>/gi)];
  console.log("📊 tables:", tables.map((t) => t[1]).slice(0, 12));
  console.log(
    "📊 data-ko count:",
    koMatches.length,
    koMatches.slice(0, 5).map((m) => m[1]),
  );
}

function parseSchedule(
  html: string,
  targetDate: string,
  filterByDate: boolean,
): ScheduleMatch[] {
  const results: ScheduleMatch[] = [];
  const seenDates = new Set<string>();
  const tokenRegex =
    /<tr[^>]*class="[^"]*sortable_comp[^"]*"[^>]*>[\s\S]*?<\/tr>|<tr[^>]*data-ko="[^"]*"[^>]*>[\s\S]*?<\/tr>/gi;

  let currentTournament = "";
  let currentAllowed = false;

  for (const m of html.matchAll(tokenRegex)) {
    const rowHtml = m[0];
    if (/sortable_comp/i.test(rowHtml)) {
      const compMatch = rowHtml.match(/class="flag[^"]*"[^>]*>([^<]+)</i) ||
        rowHtml.match(/class="r_complink"[^>]*>[\s\S]*?>([^<]+)</i);
      currentTournament = decodeHtmlEntities(compMatch?.[1] || "");
      currentAllowed = isAllowedTournament(currentTournament);
      continue;
    }
    if (!currentAllowed) continue;

    const koAttr = rowHtml.match(/data-ko="([^"]*)"/i)?.[1] || "";
    const dvAttr = rowHtml.match(/class="ts"[^>]*dv="([^"]*)"/i)?.[1] || "";
    const matchDate = extractKoDateYmd(koAttr, dvAttr);
    if (matchDate) seenDates.add(matchDate);
    if (filterByDate && matchDate !== targetDate) continue;

    const linkMatch = rowHtml.match(
      /<a[^>]*href="([^"]*\/match\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/i,
    );
    if (!linkMatch) continue;

    const href = linkMatch[1].trim();
    const url = href.startsWith("http")
      ? href
      : `https://www.livesoccertv.com${href}`;
    const matchName = decodeHtmlEntities(linkMatch[2].replace(/<[^>]+>/g, ""));
    const time = rowHtml.match(/class="ts"[^>]*>([^<]+)</i)?.[1]?.trim() ||
      koAttr.slice(11, 16) ||
      "";

    results.push({
      tournament: currentTournament,
      matchId: rowHtml.match(/<tr[^>]*id="([^"]*)"/i)?.[1] || "",
      koUtc: koAttr,
      time,
      match: matchName,
      url,
      team1Id: rowHtml.match(/data-t1="([^"]*)"/i)?.[1] || "",
      team2Id: rowHtml.match(/data-t2="([^"]*)"/i)?.[1] || "",
    });
  }

  console.log("🗓️ التواريخ الظاهرة في الجدول:", Array.from(seenDates).slice(0, 8));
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
        if (obj?.["@type"] === "BroadcastEvent") {
          const name = obj?.publishedOn?.name;
          if (typeof name === "string" && name.trim()) {
            channels.push(name.trim());
          }
        }
      }
    } catch {
      for (const match of raw.matchAll(
        /"publishedOn"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"/g,
      )) {
        if (match[1]?.trim()) channels.push(match[1].trim());
      }
    }
  }
  return channels;
}

function extractChannelsFallbackHtml(html: string): string[] {
  const section = sliceBroadcastSection(html);
  const channels: string[] = [];
  for (const match of section.matchAll(
    /<a[^>]*href="[^"]*\/channels\/[^"]*"[^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const name = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, ""));
    if (!name || name.length > 80) continue;
    if (NOISE_CHANNELS.has(name.toLowerCase())) continue;
    channels.push(name);
  }
  return channels;
}

function cleanChannelsAfterAllChannels(rawChannels: string[]): string[] {
  const decoded = rawChannels
    .map((c) => decodeHtmlEntities(c))
    .filter(Boolean);

  let markerIndex = -1;
  for (let i = 0; i < decoded.length; i++) {
    if (/^all channels$/i.test(decoded[i])) {
      markerIndex = i;
    }
  }

  const sliced = markerIndex >= 0 ? decoded.slice(markerIndex + 1) : decoded;

  const seen = new Set<string>();
  const result: string[] = [];

  for (const ch of sliced) {
    if (ch.includes("…") || /\.\.\.$/.test(ch)) continue;
    const key = ch.toLowerCase();
    if (NOISE_CHANNELS.has(key)) continue;
    if (/^(channels|all channels|country|tv|live stream)$/i.test(ch)) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(ch);
  }

  return result;
}

async function fetchMatchChannels(url: string): Promise<string[]> {
  const html = await fetchHtml(url);
  const fallbackChannels = extractChannelsFallbackHtml(html);
  const cleanedFallback = cleanChannelsAfterAllChannels(fallbackChannels);
  if (cleanedFallback.length > 0) return cleanedFallback;

  const jsonLdChannels = extractChannelsFromJsonLd(html);
  return cleanChannelsAfterAllChannels(jsonLdChannels);
}

async function uploadJsonToGitHubMain(
  filePath: string,
  jsonContent: string,
  token: string,
) {
  const url =
    `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${filePath}`;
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
      sha = oldData.sha || "";
    }
  } catch (_) {}

  const base64Content = btoa(unescape(encodeURIComponent(jsonContent)));
  const putRes = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      message: `test: update ${filePath} from LiveSoccerTV`,
      content: base64Content,
      sha: sha || undefined,
    }),
  });

  if (putRes.ok) {
    console.log(`🚀 تم رفع ${filePath} إلى main بنجاح.`);
  } else {
    console.error(`❌ فشل رفع ${filePath}:`, await putRes.text());
  }
}

async function main() {
  const targetDate = getTargetDateYmd();
  console.log(
    `📅 UTC: ${targetDate} | FILTER_BY_DATE=${FILTER_BY_DATE} | MAX_MATCHES=${MAX_MATCHES}`,
  );

  const scheduleHtml = await fetchHtml(SCHEDULE_URL);
  console.log(`📄 HTML length: ${scheduleHtml.length}`);
  logScheduleDiagnostics(scheduleHtml);

  let matches = parseSchedule(scheduleHtml, targetDate, FILTER_BY_DATE);
  console.log(`🎯 Matches found: ${matches.length}`);

  if (MAX_MATCHES > 0 && matches.length > MAX_MATCHES) {
    matches = matches.slice(0, MAX_MATCHES);
  }

  const concurrency = 3;
  const delayMs = 700;
  const results: MatchResult[] = [];

  for (let i = 0; i < matches.length; i += concurrency) {
    const batch = matches.slice(i, i + concurrency);
    const batchRes = await Promise.all(
      batch.map(async (m) => {
        try {
          await sleep(delayMs);
          const channels = await fetchMatchChannels(m.url);
          console.log(`📺 ${m.match}: ${channels.length}`);
          return { ...m, channels };
        } catch (err: any) {
          console.warn(`⚠️ ${m.match}: ${err?.message || err}`);
          return { ...m, channels: [] };
        }
      }),
    );
    results.push(...batchRes);
  }

  const outputJson = JSON.stringify(
    {
      dateUtc: targetDate,
      filterByDate: FILTER_BY_DATE,
      totalMatches: results.length,
      matches: results,
    },
    null,
    2,
  );

  await Deno.writeTextFile(OUTPUT_FILE, outputJson);
  console.log(`✅ Saved locally: ${OUTPUT_FILE} (${results.length})`);

  const ghToken = Deno.env.get("GITHUB_TOKEN") ||
    Deno.env.get("GH_TOKEN") ||
    Deno.env.get("GH_PAT") ||
    "";

  if (ghToken) {
    await uploadJsonToGitHubMain(OUTPUT_FILE, outputJson, ghToken);
  } else {
    console.warn("⚠️ GITHUB_TOKEN missing; skipped main upload.");
  }
}

if (import.meta.main) {
  await main();
}

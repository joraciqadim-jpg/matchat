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
  "united arab emirates - uae first division league",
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
          ? item.channels.map((c: unknown) => toLowerClean(String(c))).filter(Boolean)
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
    : (forcedTournament ? isAllowedTournament(currentTournament) : false);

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

    const matchName = toLowerClean(linkMatch[2].replace(/<[^>]+>/g, ""));
    const time = rowHtml.match(/class="ts"[^>]*>([^<]+)</i)?.[1]?.trim() ||
      koAttr.slice(11, 16) ||
      "";

    results.push({
      tournament: currentTournament,
      matchId: rowHtml.match(/<tr[^>]*id="([^"]*)"/i)?.[1] || "",
      koUtc: koAttr || `${targetDate} ${time || "00:00"}:00`,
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
    console.log(`🚀 uploaded ${filePath} to main.`);
  } else {
    console.error(`❌ failed uploading ${filePath}:`, await putRes.text());
  }
}

async function main() {
  const ghToken = Deno.env.get("GITHUB_TOKEN") ||
    Deno.env.get("GH_TOKEN") ||
    Deno.env.get("GH_PAT") ||
    "";

  const now = new Date();
  const targetDate = getTargetDateYmd();
  console.log(
    `🕒 now=${now.toISOString()} | targetDate=${targetDate} | ALLOW_ALL_TOURNAMENTS=${ALLOW_ALL_TOURNAMENTS} | FILTER_BY_DATE=${FILTER_BY_DATE} | MAX_MATCHES=${MAX_MATCHES}`,
  );

  const prevChannelsMap = await loadPreviousChannelsMap(ghToken);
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
  console.log(`🎯 total matches: ${matches.length}`);

  if (MAX_MATCHES > 0 && matches.length > MAX_MATCHES) {
    matches = matches.slice(0, MAX_MATCHES);
  }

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

  const outputJson = JSON.stringify(
    {
      dateUtc: targetDate,
      scheduleUrl: usedUrl,
      usedFallback,
      allowAllTournaments: ALLOW_ALL_TOURNAMENTS,
      filterByDate: FILTER_BY_DATE,
      totalMatches: results.length,
      matches: results,
    },
    null,
    2,
  );

  await Deno.writeTextFile(OUTPUT_FILE, outputJson);
  console.log(`✅ saved locally: ${OUTPUT_FILE} (${results.length})`);

  if (ghToken) {
    await uploadJsonToGitHubMain(OUTPUT_FILE, outputJson, ghToken);
  } else {
    console.warn("⚠️ GITHUB_TOKEN missing; skipped main upload.");
  }
}

if (import.meta.main) {
  await main();
}

/**
 * LiveSoccerTV scraper (Deno + Playwright)
 *
 * - Uses date-specific schedule URL
 * - Opens page with Playwright and expands ALL collapsed tournaments
 * - Then parses matches (including previously closed ones)
 *
 * Run:
 *   deno run -A --node-modules-dir npm:playwright livesoccertv.ts
 *
 * First time (install browsers):
 *   deno run -A npm:playwright install chromium
 *
 * Env:
 *   FILTER_BY_DATE=true|false   (default true)
 *   MAX_MATCHES=10
 *   TARGET_DATE=2026-12-25
 *   GITHUB_TOKEN / GH_TOKEN / GH_PAT
 *   HEADLESS=true|false         (default true)
 *   ALLOW_ALL_TOURNAMENTS=true  (optional override via code)
 */

import { chromium, type Browser, type Page } from "npm:playwright";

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

const OUTPUT_FILE = "livesoccertv_test.json";
const REPO_OWNER = "joraciqadim-jpg";
const REPO_NAME = "matchat";

const ALLOW_ALL_TOURNAMENTS = false;
const FILTER_BY_DATE =
  (Deno.env.get("FILTER_BY_DATE") || "true").toLowerCase() === "true";
const MAX_MATCHES = Number(Deno.env.get("MAX_MATCHES") || "10");
const HEADLESS =
  (Deno.env.get("HEADLESS") || "true").toLowerCase() !== "false";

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
  "portugal - segunda liga",
  "qatar - qsl cup",
  "sudan - sudan premier league",
  "syria - syrian premier league",
  "tunisia - ligue professionnelle 1",
  "united arab emirates - uae first division league",
  "world - friendly",
  "england - championship",
  "algeria - ligue 1 algerie",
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
  "Referer": "https://www.livesoccertv.com/",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

/**
 * Open schedule page with Playwright, expand all collapsed tournaments,
 * then return the full HTML (so closed leagues become visible in the DOM).
 */
async function fetchScheduleHtmlExpanded(url: string): Promise<string> {
  let browser: Browser | null = null;
  try {
    console.log("🌐 Launching Playwright Chromium...");
    browser = await chromium.launch({
      headless: HEADLESS,
      args: [
        "--disable-blink-features=AutomationControlled",
        "--no-sandbox",
        "--disable-dev-shm-usage",
      ],
    });

    const context = await browser.newContext({
      userAgent: HEADERS["User-Agent"],
      locale: "en-US",
      viewport: { width: 1400, height: 900 },
      extraHTTPHeaders: {
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    // Reduce obvious automation fingerprints a bit
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "webdriver", { get: () => undefined });
    });

    const page = await context.newPage();
    console.log(`🔗 Opening: ${url}`);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });

    // Wait for schedule table / match rows to appear (or Cloudflare challenge to settle)
    try {
      await page.waitForSelector(
        'tr[data-ko], tr.sortable_comp, table, .matches',
        { timeout: 25000 },
      );
    } catch {
      console.warn(
        "⚠️ Schedule selectors not found quickly — page may still be on Cloudflare or empty.",
      );
    }

    // Give any initial JS a moment
    await sleep(1500);

    // Expand all collapsed competition sections
    const expandedCount = await expandAllTournaments(page);
    console.log(`📂 Expanded tournament sections: ${expandedCount}`);

    // Extra wait so lazily-loaded match rows can appear
    await sleep(1200);

    const html = await page.content();
    console.log(`📄 Expanded HTML length: ${html.length}`);
    return html;
  } finally {
    if (browser) await browser.close();
  }
}

/**
 * Click every collapsed tournament header so match rows are injected into the DOM.
 * Multiple strategies because the site markup can vary.
 */
async function expandAllTournaments(page: Page): Promise<number> {
  // Strategy 1: click competition header rows that look collapsible
  let clicked = await page.evaluate(() => {
    let count = 0;
    const headers = Array.from(
      document.querySelectorAll(
        "tr.sortable_comp, tr.comp, tr[class*='comp'], .competition-header, .league-header",
      ),
    );

    for (const el of headers) {
      const htmlEl = el as HTMLElement;
      // Prefer clicking the toggle / arrow area if present
      const toggle =
        (htmlEl.querySelector(
          ".arrow, .toggle, .expand, [class*='arrow'], [class*='chevron'], i, span",
        ) as HTMLElement | null) || htmlEl;

      try {
        toggle.click();
        count++;
      } catch {
        try {
          htmlEl.click();
          count++;
        } catch {
          /* ignore */
        }
      }
    }
    return count;
  });

  await sleep(800);

  // Strategy 2: any element marked aria-expanded=false
  const ariaClicked = await page.evaluate(() => {
    let count = 0;
    const nodes = Array.from(
      document.querySelectorAll('[aria-expanded="false"]'),
    );
    for (const n of nodes) {
      try {
        (n as HTMLElement).click();
        count++;
      } catch {
        /* ignore */
      }
    }
    return count;
  });
  clicked += ariaClicked;

  await sleep(600);

  // Strategy 3: force-show any rows that are display:none under competition blocks
  // (helps if content was in DOM but hidden by CSS rather than missing)
  await page.evaluate(() => {
    document.querySelectorAll("tr[data-ko], tr.matchrow, tr[class*='match']")
      .forEach((tr) => {
        const el = tr as HTMLElement;
        if (el.style.display === "none") el.style.display = "";
        if (el.hasAttribute("hidden")) el.removeAttribute("hidden");
      });
  });

  return clicked;
}

function logScheduleDiagnostics(html: string): void {
  const koMatches = [...html.matchAll(/data-ko="([^"]+)"/g)];
  const tables = [...html.matchAll(/<table[^>]*class="([^"]*)"[^>]*>/gi)];
  console.log("📊 tables:", tables.map((t) => toLowerClean(t[1])).slice(0, 12));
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
      currentTournament = toLowerClean(compMatch?.[1] || "");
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
    const matchName = toLowerClean(linkMatch[2].replace(/<[^>]+>/g, ""));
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

  console.log(
    "🗓️ التواريخ الظاهرة في الجدول:",
    Array.from(seenDates).slice(0, 8),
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
      for (
        const match of raw.matchAll(
          /"publishedOn"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"/g,
        )
      ) {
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
  for (
    const match of section.matchAll(
      /<a[^>]*href="[^"]*\/channels\/[^"]*"[^>]*>([\s\S]*?)<\/a>/gi,
    )
  ) {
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
    if (decoded[i] === "all channels") {
      markerIndex = i;
    }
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
  } catch (_) {
    /* ignore */
  }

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
  const scheduleUrl = `https://www.livesoccertv.com/schedules/${targetDate}/`;

  console.log(
    `📅 UTC: ${targetDate} | FILTER_BY_DATE=${FILTER_BY_DATE} | MAX_MATCHES=${MAX_MATCHES} | HEADLESS=${HEADLESS}`,
  );
  console.log(`🔗 Schedule URL: ${scheduleUrl}`);

  // Playwright: open page + expand collapsed tournaments
  const scheduleHtml = await fetchScheduleHtmlExpanded(scheduleUrl);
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
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(`⚠️ ${m.match}: ${msg}`);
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

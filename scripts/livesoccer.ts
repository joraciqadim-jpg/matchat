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

const ALLOW_ALL_TOURNAMENTS = true;
const FILTER_BY_DATE =
  (Deno.env.get("FILTER_BY_DATE") || "false").toLowerCase() === "true";
const MAX_MATCHES = Number(Deno.env.get("MAX_MATCHES") || "10");

const ALLOWED_TOURNAMENTS = [
  "premier league",
  "la liga",
  "serie a",
  "bundesliga",
  "ligue 1",
  "champions league",
  "europa league",
  "conference league",
  "africa cup of nations",
  "world cup",
  "botola pro",
];

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept":
    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Referer": "https://www.livesoccertv.com/",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function normalizeTournamentKey(name: string): string {
  return (name || "")
    .toLowerCase()
    .replace(/\b20\d{2}(\/20\d{2})?\b/g, "")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isAllowedTournament(tournamentName: string): boolean {
  if (ALLOW_ALL_TOURNAMENTS) return true;
  const key = normalizeTournamentKey(tournamentName);
  if (!key) return false;
  if (key.includes("la liga 2") || key.includes("segunda")) return false;
  return ALLOWED_TOURNAMENTS.some((allowed) =>
    key.includes(normalizeTournamentKey(allowed))
  );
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
  let currentAllowed = true;

  for (const m of html.matchAll(tokenRegex)) {
    const rowHtml = m[0];
    if (/sortable_comp/i.test(rowHtml)) {
      const compMatch = rowHtml.match(/class="flag[^"]*"[^>]*>([^<]+)</i) ||
        rowHtml.match(/class="r_complink"[^>]*>[\s\S]*?>([^<]+)</i);
      currentTournament = (compMatch?.[1] || "").replace(/\s+/g, " ").trim();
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
    const matchName = linkMatch[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ")
      .trim();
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

function extractChannelsFromJsonLd(html: string): string[] {
  const channels = new Set<string>();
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
            channels.add(name.trim());
          }
        }
      }
    } catch {
      for (const match of raw.matchAll(
        /"publishedOn"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"/g,
      )) {
        if (match[1]?.trim()) channels.add(match[1].trim());
      }
    }
  }
  return Array.from(channels);
}

function extractChannelsFallbackHtml(html: string): string[] {
  const channels = new Set<string>();
  for (const match of html.matchAll(
    /<a[^>]*href="[^"]*\/channels\/[^"]*"[^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const name = match[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (name && name.length <= 80 && !/^(channel|country|tv)$/i.test(name)) {
      channels.add(name);
    }
  }
  return Array.from(channels);
}

async function fetchMatchChannels(url: string): Promise<string[]> {
  const html = await fetchHtml(url);
  const jsonLdChannels = extractChannelsFromJsonLd(html);
  return jsonLdChannels.length > 0
    ? jsonLdChannels
    : extractChannelsFallbackHtml(html);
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

import { parse } from "npm:node-html-parser@6";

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

// معطّل للتجربة: السماح بكل البطولات
const ALLOW_ALL_TOURNAMENTS = true;

// معطّل للتجربة: فعّله بـ FILTER_BY_DATE=true إذا أردت حصر اليوم فقط
const FILTER_BY_DATE = (Deno.env.get("FILTER_BY_DATE") || "false").toLowerCase() === "true";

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
  return new Date().toISOString().slice(0, 10); // UTC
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

function parseSchedule(
  html: string,
  targetDate: string,
  filterByDate: boolean,
): ScheduleMatch[] {
  const root = parse(html);
  const results: ScheduleMatch[] = [];
  const seenDates = new Set<string>();

  let currentTournament = "";
  let currentAllowed = true;

  for (const row of root.querySelectorAll("table.schedules tr")) {
    if (row.classList.contains("sortable_comp")) {
      currentTournament =
        row.querySelector(".r_complink")?.text.replace(/\s+/g, " ").trim() ||
        "";
      currentAllowed = isAllowedTournament(currentTournament);
      continue;
    }

    if (!currentAllowed) continue;

    const koAttr = row.getAttribute("data-ko") || "";
    const dvAttr = row.querySelector("span.ts")?.getAttribute("dv") || "";
    const matchDate = extractKoDateYmd(koAttr, dvAttr);
    if (matchDate) seenDates.add(matchDate);

    if (filterByDate && matchDate !== targetDate) continue;

    const linkEl = row.querySelector("td.matchcol a[href*='/match/']");
    if (!linkEl) continue;

    const href = linkEl.getAttribute("href") || "";
    const url = href.startsWith("http")
      ? href
      : `https://www.livesoccertv.com${href}`;

    const time = row.querySelector("span.ts")?.text.trim() ||
      koAttr.slice(11, 16) ||
      "";

    results.push({
      tournament: currentTournament,
      matchId: row.getAttribute("id") || "",
      koUtc: koAttr,
      time,
      match: linkEl.text.replace(/\s+/g, " ").trim(),
      url,
      team1Id: row.getAttribute("data-t1") || "",
      team2Id: row.getAttribute("data-t2") || "",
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
  const root = parse(html);
  const channels = new Set<string>();
  for (const el of root.querySelectorAll(
    "#channels_table td:first-child, table.channels tr td:first-child, .mchannels a",
  )) {
    const name = el.text.replace(/\s+/g, " ").trim();
    if (name && name.length <= 80 && !/^(channel|country|tv)$/i.test(name)) {
      channels.add(name);
    }
  }
  return Array.from(channels);
}

async function fetchMatchChannels(url: string): Promise<string[]> {
  const html = await fetchHtml(url);
  const jsonLdChannels = extractChannelsFromJsonLd(html);
  if (jsonLdChannels.length > 0) return jsonLdChannels;
  return extractChannelsFallbackHtml(html);
}

async function main() {
  const targetDate = getTargetDateYmd();
  console.log(`📅 التاريخ المستهدف (UTC): ${targetDate} | FILTER_BY_DATE=${FILTER_BY_DATE}`);

  const scheduleHtml = await fetchHtml(SCHEDULE_URL);
  console.log(`📄 طول HTML المجلوب: ${scheduleHtml.length}`);

  const matches = parseSchedule(scheduleHtml, targetDate, FILTER_BY_DATE);
  console.log(`🎯 عدد المباريات للتجربة: ${matches.length}`);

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
          return { ...m, channels };
        } catch (err: any) {
          console.warn(`⚠️ فشل (${m.matchId}) ${m.match}: ${err?.message || err}`);
          return { ...m, channels: [] };
        }
      }),
    );
    results.push(...batchRes);
  }

  await Deno.writeTextFile(
    OUTPUT_FILE,
    JSON.stringify(
      {
        dateUtc: targetDate,
        filterByDate: FILTER_BY_DATE,
        totalMatches: results.length,
        matches: results,
      },
      null,
      2,
    ),
  );

  console.log(`✅ تم حفظ ${results.length} مباراة في ${OUTPUT_FILE}`);
}

if (import.meta.main) {
  await main();
}

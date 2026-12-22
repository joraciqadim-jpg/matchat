// ====== إعدادات والثوابت ======

const allowedLeagueIds = new Set([
  66, 5582, 143, 202, 862144, 871249, 892406, 886330, 852142, 7, 8, 9, 11, 13,
  17, 20, 25, 28, 35, 37, 57, 59, 61, 63, 72, 73, 75, 78, 89, 95, 98, 102, 111,
  113, 117, 119, 122, 129, 131, 141, 147, 150, 153, 167, 171, 389, 408, 549,
  553, 554, 557, 558, 559, 560, 564, 565, 568, 570, 572, 573, 588, 618, 623,
  624, 627, 639, 649, 5420, 5447, 5473, 5474, 5475, 5478, 5479, 5480, 5501,
  5502, 5505, 5524, 5558, 5599, 5635, 5651, 5828, 5831, 5832, 5836, 6005, 6143,
  6164, 6165, 6166, 6172, 6242, 6344, 6346, 6798, 6822, 6904, 7016, 7165, 7181,
  7184, 7203, 7270, 7600, 7653, 7685,
]);

function cleanUnicodeTags(text) {
  if (!text) return "";
  return text
    .replace(/U\+[0-9A-Fa-f]{4,5}/gi, "")
    .replace(/[\u{E0000}-\u{E007F}\u{1F1E6}-\u{1F1FF}\u{FE0F}]/gu, "")
    .replace(/[\uE000-\uF8FF]|\uD83C[\uDF00-\uDFFF]|\uD83D[\uDC00-\uDE4F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function containsIsrael(text) {
  if (!text) return false;
  const lower = String(text).toLowerCase();
  return lower.includes("israel") || String(text).includes("إسرائيل");
}

function formatTimeToHHMM(isoString) {
  if (!isoString) return "";
  try {
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return isoString;
    const hh = date.getUTCHours().toString().padStart(2, "0");
    const mm = date.getUTCMinutes().toString().padStart(2, "0");
    return `${hh}:${mm}`;
  } catch {
    return isoString;
  }
}

function removeAgeSuffix(text) {
  if (!text) return "";
  const isTournament =
    /(كأس|دوري|تصفيات|بطولة|دوري أبطال|السوبر|كاس|الدوري|Cup|League|Championship)/i.test(text);
  if (isTournament) {
    return text.replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").trim();
  }
  return text
    .replace(/\s*(تحت|U)\s*\d+\s*(سنة|عاما)?/gi, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function removeTeamSuffix(text) {
  if (!text) return "";
  return text
    .replace(/\b(FC|SC|CF|FK|AS|AC|Club|S\.C\.|F\.C\.)\b/gi, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function formatTournamentForAI(tournamentName) {
  if (!tournamentName) return "";
  const countryToAdjective = {
    England: "English", Spain: "Spanish", Italy: "Italian", Germany: "German",
    France: "French", Morocco: "Moroccan", "Saudi Arabia": "Saudi", Egypt: "Egyptian",
    Brazil: "Brazilian", Argentina: "Argentinean", Portugal: "Portuguese", Netherlands: "Dutch",
    Belgium: "Belgian", Turkey: "Turkish", Algeria: "Algerian", Tunisia: "Tunisian",
    UAE: "Emirates", Qatar: "Qatari", Iraq: "Iraqi", Jordan: "Jordanian",
    Bahrain: "Bahraini", Oman: "Omani", Kuwait: "Kuwaiti", Lebanon: "Lebanese",
    Libya: "Libyan", Syria: "Syrian", China: "Chinese", Japan: "Japanese",
    "South Korea": "South Korean",
  };
  let formatted = tournamentName;
  for (const [country, adj] of Object.entries(countryToAdjective)) {
    if (formatted.startsWith(country + " ")) {
      formatted = `${adj} ${formatted.slice(country.length).trim()}`;
      break;
    }
  }
  return formatted;
}

function cleanSourceText(text) {
  return removeAgeSuffix(text);
}

function cleanKeyForDict(text) {
  if (!text) return "";
  return removeAgeSuffix(cleanUnicodeTags(text)).replace(/\s+/g, " ").trim().toLowerCase();
}

function getSmartStatusLabel(item) {
  const statusText = String(item.statusText || "").toLowerCase();
  const shortStatusText = String(item.shortStatusText || "").toLowerCase();
  const gameTimeDisplay = String(item.gameTimeDisplay || "").trim();
  const gameTime = Number(item.gameTime || 0);
  const justEnded = item.justEnded === true;

  if (statusText.includes("cancelled") || statusText.includes("postponed") || statusText.includes("canceled")) {
    return { statusLabel: "cancelled", isLive: false, isScheduled: false };
  }
  const isScheduled = statusText.includes("scheduled") || statusText.includes("not started") || statusText === "";
  if (isScheduled && gameTime === 0 && !gameTimeDisplay && !statusText.includes("half")) {
    return { statusLabel: "scheduled", isLive: false, isScheduled: true };
  }
  if (["ended", "ft", "after et", "after penalties", "pwn365"].includes(statusText) || justEnded) {
    return { statusLabel: "done", isLive: false, isScheduled: false };
  }
  if (statusText.includes("halftime") || statusText.includes("half-time") || statusText.includes("بين الشوطين") || shortStatusText.includes("ht") || gameTimeDisplay.toLowerCase() === "ht") {
    return { statusLabel: "Halftime", isLive: true, isScheduled: false };
  }
  const hasLiveIndicators = gameTime > 0 || Boolean(gameTimeDisplay) || statusText.includes("half") || shortStatusText.includes("half") || shortStatusText.includes("ht") || statusText.includes("1st") || statusText.includes("2nd") || shortStatusText.includes("1st") || shortStatusText.includes("2nd");
  if (hasLiveIndicators) {
    if (gameTimeDisplay) return { statusLabel: gameTimeDisplay, isLive: true, isScheduled: false };
    if (gameTime > 0) return { statusLabel: `${gameTime}'`, isLive: true, isScheduled: false };
    return { statusLabel: statusText || "Live", isLive: true, isScheduled: false };
  }
  return { statusLabel: statusText || "upcoming", isLive: false, isScheduled: true };
}

function getTournamentPriority(tournamentEn) {
  if (!tournamentEn) return 100;
  const nC = tournamentEn.toLowerCase().replace(/\s+\d{4}$/, "").trim();
  if (nC.includes("uefa super cup") || nC.includes("uefa nations league")) return 0;
  if (nC.includes("africa cup of nations") || nC.includes("champions league") || nC.includes("intercontinental cup")) return 1;
  if (nC.includes("confederation cup") || nC.includes("europa league")) return 2;
  if (nC.includes("conference league") || nC.includes("french super cup")) return 3;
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
  if (nC.includes("trophée des champions")) return 21;
  if (nC.includes("english league one")) return 22;
  return 100;
}

function getTournamentPrefix(inputName) {
  if (!inputName) return "🏁 ";
  const name = cleanUnicodeTags(inputName).toLowerCase().trim();
  if (["world cup", "champions league", "uefa youth league", "uefa european", "uefa nations league", "europa league", "conference league", "intercontinental", "euro ", "afcon", "copa america", "sudamericana", "libertadores", "caf", "afc"].some((k) => name.includes(k))) {
    return "🛡️ ";
  }
  if (["cup", "pokal", "coppa", "copa"].some((k) => name.includes(k))) return "🏆 ";
  if (name.includes("friendly") || name.includes("friendlies")) return "✨ ";

  const flags = {
    "algerian ": "🇩🇿 ", "austrian ": "🇦🇹 ", "russian ": "🇷🇺 ", "argentinean ": "🇦🇷 ",
    "bahraini ": "🇧🇭 ", "belgian ": "🇧🇪 ", "brazilian ": "🇧🇷 ", "canadian ": "🇨🇦 ",
    "chinese ": "🇨🇳 ", "croatian ": "🇭🇷 ", "czech ": "🇨🇿 ", "danish ": "🇩🇰 ",
    "dutch ": "🇳🇱 ", "egyptian ": "🇪🇬 ", "emirati ": "🇦🇪 ", "english ": "🇬🇧 ",
    "finnish ": "🇫🇮 ", "french ": "🇫🇷 ", "german ": "🇩🇪 ", "greek ": "🇬🇷 ",
    "indian ": "🇮🇳 ", "iraqi ": "🇮🇶 ", "irish ": "🇮🇪 ", "italian ": "🇮🇹 ",
    "japanese ": "🇯🇵 ", "jordanian ": "🇯🇴 ", "kuwaiti ": "🇰🇼 ", "lebanese ": "🇱🇧 ",
    "libyan ": "🇱🇾 ", "major league soccer": "🇺🇸 ", "moroccan ": "🇲🇦 ", "mexican ": "🇲🇽 ",
    "norwegian ": "🇳🇴 ", "omani ": "🇴🇲 ", "polish ": "🇵🇱 ", "portuguese ": "🇵🇹 ",
    "qatari ": "🇶🇦 ", "romanian ": "🇷🇴 ", "saudi ": "🇸🇦 ", "scottish ": "🏴󠁧󠁢󠁳󠁣󠁴󠁿 ",
    "south korean ": "🇰🇷 ", "spanish ": "🇪🇸 ", "swiss ": "🇨🇭 ", "syrian ": "🇸🇾 ",
    "swedish ": "🇸🇪 ", "ukrainian ": "🇺🇦 ", "tunisian ": "🇹🇳 ", "turkish ": "🇹🇷 ",
  };
  for (const key in flags) {
    if (name.includes(key)) return flags[key];
  }
  return "🏁 ";
}

function findInDict(rawName, dict, field) {
  if (!rawName || !dict) return null;
  const targetKey = cleanKeyForDict(rawName);
  if (!targetKey) return null;
  const entry = dict[targetKey] || dict[targetKey.trim()] || dict[rawName];
  if (!entry) return null;
  if (typeof entry === "object") return entry[field] || entry.ar || entry.en || null;
  return typeof entry === "string" ? entry : null;
}

function stringToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  const chunkSize = 8192;
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function encryptData(text, secretKeyStr) {
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest("SHA-256", encoder.encode(secretKeyStr));
  const cryptoKey = await crypto.subtle.importKey("raw", keyHash, { name: "AES-GCM" }, false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, encoder.encode(text));
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(encrypted), iv.length);
  return stringToBase64(String.fromCharCode(...combined));
}

async function decryptData(encryptedBase64, secretKeyStr) {
  const binary = atob(encryptedBase64);
  const combined = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) combined[i] = binary.charCodeAt(i);
  const iv = combined.subarray(0, 12);
  const data = combined.subarray(12);
  const encoder = new TextEncoder();
  const keyHash = await crypto.subtle.digest("SHA-256", encoder.encode(secretKeyStr));
  const cryptoKey = await crypto.subtle.importKey("raw", keyHash, { name: "AES-GCM" }, false, ["decrypt"]);
  const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, cryptoKey, data);
  return new TextDecoder().decode(decrypted);
}

// ====== KV Helpers (قراءة فقط عند الدخول، وبدون كتابة أثناء المباشر) ======
async function kvGetJSON(kv, key) {
  if (!kv) return null;
  try {
    return await kv.get(key, { type: "json" });
  } catch {
    return null;
  }
}

async function kvSetJSON(kv, key, value) {
  if (!kv) return false;
  try {
    await kv.put(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

async function checkCooldown(kv, force = false) {
  const blobKey = "matches_cooldown_v59";
  const state = await kvGetJSON(kv, blobKey);
  if (force) return { allowed: true, state };

  const now = Date.now();
  const nowDate = new Date(now);
  const currentDateStr = nowDate.toISOString().split("T")[0];

  if (nowDate.getUTCHours() === 0 && nowDate.getUTCMinutes() < 5) {
    return { allowed: true, state };
  }

  if (state && typeof state === "object" && state.timestamp) {
    if (state.dateStr && state.dateStr !== currentDateStr) return { allowed: true, state };
    const diffSeconds = (now - state.timestamp) / 1000;
    if (diffSeconds < (state.cooldownSeconds || 0)) return { allowed: false, state };
  }

  return { allowed: true, state };
}

async function updateCooldownState(kv, prevState, cooldownSeconds) {
  const currentDateStr = new Date().toISOString().split("T")[0];

  // في المباشر: لا كتابة في KV أصلًا، إلا لتصفير حجز قديم في نفس اليوم مرة واحدة
  if (cooldownSeconds === 0) {
    if (
      prevState &&
      Number(prevState.cooldownSeconds || 0) > 0 &&
      prevState.dateStr === currentDateStr
    ) {
      await kvSetJSON(kv, "matches_cooldown_v59", {
        timestamp: Date.now(),
        cooldownSeconds: 0,
        dateStr: currentDateStr,
      });
    }
    return;
  }

  const prevCooldown = prevState ? Number(prevState.cooldownSeconds || 0) : null;
  if (
    prevState?.dateStr === currentDateStr &&
    prevCooldown !== null &&
    Math.abs(prevCooldown - cooldownSeconds) < 30
  ) {
    return;
  }

  await kvSetJSON(kv, "matches_cooldown_v59", {
    timestamp: Date.now(),
    cooldownSeconds,
    dateStr: currentDateStr,
  });
}

function getNextToggleFile(now = Date.now()) {
  const index = Math.floor(now / 60000) % 3;
  if (index === 0) return "today.json";
  if (index === 1) return "today2.json";
  return "today3.json";
}

// ====== GitHub Helpers ======
async function getFileSha(url, token) {
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "Cloudflare-Worker" },
    });
    if (res.ok) return (await res.json()).sha;
  } catch {}
  return undefined;
}

async function putGitHubFile(filePath, contentBase64, message, token, repo) {
  if (!token) return;
  const url = `https://api.github.com/repos/${repo.OWNER}/${repo.NAME}/contents/${filePath}`;
  const sha = await getFileSha(url, token);
  await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "Cloudflare-Worker",
    },
    body: JSON.stringify({ message, content: contentBase64, sha }),
  });
}

async function getTeamsDict(owner, repo, secretKey) {
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/main/teams_dict365.json`);
    if (res.ok) {
      const jsonData = await res.json();
      if (jsonData?.data && secretKey) return JSON.parse(await decryptData(jsonData.data, secretKey));
      return jsonData || {};
    }
  } catch {}
  return {};
}

async function getMissingDict(owner, repo) {
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/main/missing_translations365.json?v=${Date.now()}`, { cache: "no-store" });
    if (res.ok) return (await res.json()) || {};
  } catch {}
  return {};
}

async function getCountriesDict(owner, repo) {
  try {
    const res = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/main/countries365.json`);
    if (res.ok) return (await res.json()) || {};
  } catch {}
  return {};
}

// ====== OpenAI Helpers (REST) ======
async function translateBatchWithAI(wordsList, apiKey) {
  if (!wordsList.length || !apiKey) return {};
  const allTranslations = {};
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: 'أنت نظام ذكاء اصطناعي متخصص حصرياً في ترجمة أسماء أندية كرة القدم والبطولات من الإنجليزية إلى العربية الفصحى بدقة واحترافية. أرجع النتيجة كـ JSON نقي فقط بالشكل التالي:\n{\n  "English Name": "الاسم بالعربية"\n}',
          },
          { role: "user", content: wordsList.join("\n") },
        ],
      }),
    });
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content || "{}";
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      for (const [k, v] of Object.entries(parsed)) {
        allTranslations[k.trim()] = String(v).trim();
      }
    }
  } catch {}
  return allTranslations;
}

async function fetchTeamCountriesWithAI(clubMatches, apiKey) {
  if (!clubMatches?.length || !apiKey) return {};
  const uniqueTeams = Array.from(new Map(clubMatches.map((item) => [item.teamId, item])).values());
  const allResults = {};
  const chunkSize = 15;
  const tasks = [];

  for (let i = 0; i < uniqueTeams.length; i += chunkSize) {
    const chunk = uniqueTeams.slice(i, i + chunkSize);
    const prompt = `You are a professional football database expert. For each team in the list, identify its home country in English and Arabic. Return ONLY a valid JSON object mapping each team's exact "teamId" to {"countryEn": "...", "countryAr": "..."}. Teams: ${JSON.stringify(
      chunk.map((t) => ({ teamId: t.teamId, teamEn: t.teamEn }))
    )}`;

    tasks.push((async () => {
      try {
        const response = await fetch("https://api.openai.com/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "gpt-4o-mini",
            response_format: { type: "json_object" },
            messages: [{ role: "user", content: prompt }],
          }),
        });
        const data = await response.json();
        const parsed = JSON.parse(data?.choices?.[0]?.message?.content || "{}");
        for (const key in parsed) {
          const val = parsed[key];
          if (val && typeof val === "object") {
            allResults[key] = {
              countryEn: val.countryEn || val.countryen || "",
              countryAr: val.countryAr || val.countryar || "",
            };
          }
        }
      } catch {}
    })());
  }
  await Promise.all(tasks);
  return allResults;
}

// ====== Core Pipeline ======
async function runPipeline(env, options = {}) {
  const { force = false } = options;
  const scriptStartTime = Date.now();
  const kv = env.result_store;

  const { allowed: canRun, state: prevCooldownState } = await checkCooldown(kv, force);
  if (!canRun) {
    return { status: 200, body: "Cooldown active - Skipped safely" };
  }

  const GITHUB_TOKEN = env.GITHUB_TOKEN;
  const REPO_OWNER = "joraciqadim-jpg";
  const REPO_NAME = "matchat";
  const SECRET_KEY = env.SECRET_KEY;
  const OPENAI_API_KEY = env.OPENAI_API_KEY;
  const repoConfig = { OWNER: REPO_OWNER, NAME: REPO_NAME };

  const apiUrl = "https://webws.365scores.com/web/games/allscores/?langId=1&timezoneName=UTC&sports=1";
  const apiRes = await fetch(apiUrl, {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
  });
  if (!apiRes.ok) {
    return { status: 502, body: "API fetch failed" };
  }
  const apiJsonData = await apiRes.json();

  const competitionsMap = new Map();
  for (const comp of apiJsonData?.competitions || apiJsonData?.data?.competitions || []) {
    competitionsMap.set(comp.id, comp);
  }
  const countriesMap = new Map();
  for (const country of apiJsonData?.countries || apiJsonData?.data?.countries || []) {
    countriesMap.set(country.id, country.name);
  }

  const matchesList = apiJsonData?.games || apiJsonData?.data?.games || (Array.isArray(apiJsonData) ? apiJsonData : []);
  const matchesData = [];

  for (const match of matchesList) {
    const leagueId = match.competitionId;
    const sportId = match.sportId || match.competition?.sportId;
    if (sportId !== 1 || !allowedLeagueIds.has(Number(leagueId))) continue;

    const compObj = competitionsMap.get(leagueId);
    const countryName = countriesMap.get(compObj?.countryId) || "";
    let rawCompName = match.competitionDisplayName || match.competition?.name || compObj?.name || "";
    if (rawCompName.includes("-")) rawCompName = rawCompName.split("-")[0].trim();

    const combinedTournamentName = countryName && !rawCompName.toLowerCase().includes(countryName.toLowerCase())
      ? `${countryName} ${rawCompName}`
      : rawCompName;
    const tournamentEnRaw = cleanSourceText(combinedTournamentName);
    if (!tournamentEnRaw) continue;

    const homeObj = match.homeCompetitor || {};
    const awayObj = match.awayCompetitor || {};
    const homeId = String(homeObj.id || "");
    const awayId = String(awayObj.id || "");
    const homeEnSrc = cleanSourceText(homeObj.name || "");
    const awayEnSrc = cleanSourceText(awayObj.name || "");
    if (!homeEnSrc || !awayEnSrc || !homeId || !awayId) continue;

    const newMinute = parseInt(String(match.gameTime || "0").replace(/[^0-9]/g, ""), 10) || 0;
    const { statusLabel: smartStatusLabel, isLive } = getSmartStatusLabel(match);
    const finalHomeGoals = homeObj.score ?? homeObj.currentScore ?? "";
    const finalAwayGoals = awayObj.score ?? awayObj.currentScore ?? "";
    const startTimeIso = match.startTime || match.date || "";
    const hhmmTime = formatTimeToHHMM(startTimeIso);

    let formattedTimeOrStatus = hhmmTime;
    if (smartStatusLabel === "done") {
      formattedTimeOrStatus = finalHomeGoals !== "" && finalAwayGoals !== "" ? `${finalHomeGoals} - ${finalAwayGoals} (done)` : "(done)";
    } else if (smartStatusLabel === "Halftime") {
      formattedTimeOrStatus = `${finalHomeGoals} - ${finalAwayGoals} (Halftime)`;
    } else if (smartStatusLabel === "cancelled") {
      formattedTimeOrStatus = `${hhmmTime} (cancelled)`;
    } else if (isLive) {
      formattedTimeOrStatus = finalHomeGoals !== "" && finalAwayGoals !== "" ? `${finalHomeGoals} - ${finalAwayGoals} (${smartStatusLabel})` : `(${smartStatusLabel})`;
    }

    matchesData.push({
      matchId: match.id || `${homeEnSrc}-${awayEnSrc}`,
      competitionId: String(leagueId),
      homeId,
      awayId,
      tournamentEn: tournamentEnRaw,
      homeEn: homeEnSrc,
      awayEn: awayEnSrc,
      rawIsoTime: startTimeIso,
      time: formattedTimeOrStatus,
      rawMinute: newMinute,
      homeGoals: finalHomeGoals,
      awayGoals: finalAwayGoals,
      isLive,
    });
  }

  const teamsDict = await getTeamsDict(REPO_OWNER, REPO_NAME, SECRET_KEY);
  const oldMissingDict = await getMissingDict(REPO_OWNER, REPO_NAME);
  const combinedDict = { ...oldMissingDict, ...teamsDict };
  const countriesDictRaw = await getCountriesDict(REPO_OWNER, REPO_NAME);

  const wordsToTranslateMap = new Map();
  const tempMatches = matchesData.map((m) => {
    const homeEnClean = cleanUnicodeTags(m.homeEn);
    const awayEnClean = cleanUnicodeTags(m.awayEn);
    const tourEnClean = cleanUnicodeTags(m.tournamentEn);

    const homeDictKey = cleanKeyForDict(homeEnClean);
    const awayDictKey = cleanKeyForDict(awayEnClean);
    const tourDictKey = cleanKeyForDict(tourEnClean);

    if (homeDictKey && !findInDict(homeEnClean, combinedDict, "ar")) {
      wordsToTranslateMap.set(homeDictKey, removeTeamSuffix(homeEnClean) || homeEnClean);
    }
    if (awayDictKey && !findInDict(awayEnClean, combinedDict, "ar")) {
      wordsToTranslateMap.set(awayDictKey, removeTeamSuffix(awayEnClean) || awayEnClean);
    }
    if (tourDictKey && !findInDict(tourEnClean, combinedDict, "ar")) {
      wordsToTranslateMap.set(tourDictKey, formatTournamentForAI(tourEnClean) || tourEnClean);
    }
    return { ...m, homeEnClean, awayEnClean, tourEnClean };
  });

  const newTranslations = {};
  const newlyAddedEntries = {};

  if (wordsToTranslateMap.size > 0) {
    const kvCache = (await kvGetJSON(kv, "missing_translations_cache_365")) || {};
    const wordsStillMissing = [];
    const dictKeyToAIPrompt = new Map();

    for (const [dictKey, aiPromptText] of wordsToTranslateMap.entries()) {
      const foundInKV = kvCache[dictKey]?.ar || kvCache[dictKey] || kvCache[aiPromptText]?.ar || kvCache[aiPromptText];
      if (foundInKV) {
        newTranslations[dictKey] = String(foundInKV).trim();
      } else {
        wordsStillMissing.push(aiPromptText);
        dictKeyToAIPrompt.set(dictKey, aiPromptText);
      }
    }

    if (wordsStillMissing.length > 0) {
      const aiRawResults = await translateBatchWithAI(Array.from(new Set(wordsStillMissing)), OPENAI_API_KEY);
      for (const [dictKey, aiPromptText] of dictKeyToAIPrompt.entries()) {
        const arText = aiRawResults[aiPromptText] || aiRawResults[aiPromptText.trim()] || null;
        if (arText && !oldMissingDict[dictKey] && !teamsDict[dictKey]) {
          newlyAddedEntries[dictKey] = { en: aiPromptText.trim(), ar: String(arText).trim() };
          newTranslations[dictKey] = String(arText).trim();
        }
      }
    }

    if (Object.keys(newlyAddedEntries).length > 0) {
      // استبدال الكاش في KV بالدفعة الجديدة فقط (بدون كتابة إذا لم يضف AI شيئًا)
      await kvSetJSON(kv, "missing_translations_cache_365", newlyAddedEntries);
      const finalMissingDict = { ...newlyAddedEntries, ...oldMissingDict };
      await putGitHubFile(
        "missing_translations365.json",
        stringToBase64(JSON.stringify(finalMissingDict, null, 2)),
        "📋 تحديث المفقودات",
        GITHUB_TOKEN,
        repoConfig
      );
    }
  }

  const clubContinentalMatchesToFetch = [];
  for (const m of tempMatches) {
    const t = m.tourEnClean.toLowerCase();
    const isNational = t.includes("world cup") || t.includes("euro ") || t.includes("afcon") || t.includes("copa america");
    const isClubContinental = !isNational && ["champions league", "europa", "conference", "confederation cup", "afc challenge league", "club world cup", "intercontinental", "sudamericana", "libertadores"].some((k) => t.includes(k));
    if (isClubContinental) {
      if (m.homeId) clubContinentalMatchesToFetch.push({ teamId: m.homeId, teamEn: m.homeEnClean });
      if (m.awayId) clubContinentalMatchesToFetch.push({ teamId: m.awayId, teamEn: m.awayEnClean });
    }
  }

  const resolvedTeamCountries = {};
  const teamsToFetchFromAI = [];
  for (const item of clubContinentalMatchesToFetch) {
    if (countriesDictRaw[item.teamId]) {
      const entry = countriesDictRaw[item.teamId];
      resolvedTeamCountries[item.teamId] = { countryEn: entry.countryEn || entry.countryen || "", countryAr: entry.countryAr || entry.countryar || "" };
    } else {
      teamsToFetchFromAI.push(item);
    }
  }

  if (teamsToFetchFromAI.length > 0) {
    const aiFetched = await fetchTeamCountriesWithAI(teamsToFetchFromAI, OPENAI_API_KEY);
    const newlyAddedCountries = {};
    for (const item of teamsToFetchFromAI) {
      const info = aiFetched[item.teamId];
      if (info) {
        newlyAddedCountries[item.teamId] = { nameEn: item.teamEn, countryEn: info.countryEn || "", countryAr: info.countryAr || "" };
        resolvedTeamCountries[item.teamId] = { countryEn: info.countryEn || "", countryAr: info.countryAr || "" };
      }
    }
    if (Object.keys(newlyAddedCountries).length > 0) {
      await putGitHubFile(
        "countries365.json",
        stringToBase64(JSON.stringify({ ...newlyAddedCountries, ...countriesDictRaw }, null, 2)),
        "🌍 تحديث الدول",
        GITHUB_TOKEN,
        repoConfig
      );
    }
  }

  const optimizedMatches = [];
  for (const m of tempMatches) {
    const homeKey = cleanKeyForDict(m.homeEnClean);
    const awayKey = cleanKeyForDict(m.awayEnClean);
    const tourKey = cleanKeyForDict(m.tourEnClean);

    const homeAr = findInDict(m.homeEnClean, teamsDict, "ar") || findInDict(m.homeEnClean, oldMissingDict, "ar") || newTranslations[homeKey] || m.homeEn;
    const awayAr = findInDict(m.awayEnClean, teamsDict, "ar") || findInDict(m.awayEnClean, oldMissingDict, "ar") || newTranslations[awayKey] || m.awayEn;
    const tourAr = findInDict(m.tourEnClean, teamsDict, "ar") || findInDict(m.tourEnClean, oldMissingDict, "ar") || newTranslations[tourKey] || m.tournamentEn;

    const homeEnSource = findInDict(m.homeEnClean, teamsDict, "en") || findInDict(m.homeEnClean, oldMissingDict, "en") || removeTeamSuffix(m.homeEnClean) || m.homeEnClean;
    const awayEnSource = findInDict(m.awayEnClean, teamsDict, "en") || findInDict(m.awayEnClean, oldMissingDict, "en") || removeTeamSuffix(m.awayEnClean) || m.awayEnClean;
    const tourEnSource = findInDict(m.tourEnClean, teamsDict, "en") || findInDict(m.tourEnClean, oldMissingDict, "en") || formatTournamentForAI(m.tourEnClean) || m.tourEnClean;

    const tCheck = tourEnSource.toLowerCase();
    const isNational = tCheck.includes("world cup") || tCheck.includes("euro ") || tCheck.includes("afcon") || tCheck.includes("copa america");
    const isClubContinental = !isNational && ["champions league", "europa", "conference", "confederation cup", "afc challenge league", "club world cup", "intercontinental", "sudamericana", "libertadores"].some((k) => tCheck.includes(k));

    let finalHomeEn = removeAgeSuffix(homeEnSource);
    let finalAwayEn = removeAgeSuffix(awayEnSource);
    let finalHomeAr = removeAgeSuffix(homeAr);
    let finalAwayAr = removeAgeSuffix(awayAr);

    const homeCountryInfo = isClubContinental ? (resolvedTeamCountries[m.homeId] || countriesDictRaw[m.homeId]) : null;
    const awayCountryInfo = isClubContinental ? (resolvedTeamCountries[m.awayId] || countriesDictRaw[m.awayId]) : null;

    if (homeCountryInfo) {
      finalHomeEn = `${finalHomeEn} (${homeCountryInfo.countryEn || homeCountryInfo.countryen || ""})`;
      finalHomeAr = `${finalHomeAr} (${homeCountryInfo.countryAr || homeCountryInfo.countryar || ""})`;
    }
    if (awayCountryInfo) {
      finalAwayEn = `${finalAwayEn} (${awayCountryInfo.countryEn || awayCountryInfo.countryen || ""})`;
      finalAwayAr = `${finalAwayAr} (${awayCountryInfo.countryAr || awayCountryInfo.countryar || ""})`;
    }

    const shouldExclude = [
      m.homeEnClean, homeEnSource, homeAr, homeCountryInfo?.countryEn, homeCountryInfo?.countryAr,
      m.awayEnClean, awayEnSource, awayAr, awayCountryInfo?.countryEn, awayCountryInfo?.countryAr,
    ].some(containsIsrael);
    if (shouldExclude) continue;

    const pureTournamentEn = cleanUnicodeTags(tourEnSource).replace(/^[\p{Extended_Pictographic}\s]+/gu, "").trim();
    const pureTournamentAr = cleanUnicodeTags(tourAr).replace(/^[\p{Extended_Pictographic}\s]+/gu, "").trim();
    const prefix = getTournamentPrefix(pureTournamentEn);

    optimizedMatches.push({
      matchId: m.matchId,
      competitionId: m.competitionId,
      tournamentEn: `${prefix}${pureTournamentEn}`,
      tournamentAr: `${prefix}${pureTournamentAr}`,
      matchEn: `${finalHomeEn} v ${finalAwayEn}`,
      matchAr: `${finalHomeAr} × ${finalAwayAr}`,
      rawIsoTime: m.rawIsoTime,
      time: m.time,
      rawMinute: m.rawMinute,
      homeGoals: m.homeGoals,
      awayGoals: m.awayGoals,
      isLive: m.isLive === true,
    });
  }

  optimizedMatches.sort((a, b) => getTournamentPriority(a.tournamentEn) - getTournamentPriority(b.tournamentEn));
  const matchesPayload = { timestamp: Date.now(), matches: optimizedMatches };

  const targetFileName = getNextToggleFile(Date.now());
  if (GITHUB_TOKEN && SECRET_KEY) {
    const encryptedString = await encryptData(JSON.stringify(matchesPayload), SECRET_KEY);
    const encPayload = JSON.stringify({ data: encryptedString });
    await putGitHubFile(targetFileName, stringToBase64(encPayload), "🔒 تحديث اليوم", GITHUB_TOKEN, repoConfig);
  }
  await putGitHubFile(
    "365plainResult.json",
    stringToBase64(JSON.stringify(matchesPayload, null, 2)),
    "📄 تحديث تلقائي لملف المباريات غير المشفر",
    GITHUB_TOKEN,
    repoConfig
  );

  const currentTime = Date.now();
  const hasAnyLiveMatches = optimizedMatches.some((m) => m.isLive === true);
  let nextCooldown = 1500;
  if (hasAnyLiveMatches) {
    nextCooldown = 0;
  } else {
    const upcoming = optimizedMatches
      .filter((m) => m.rawIsoTime)
      .map((m) => new Date(m.rawIsoTime).getTime())
      .filter((t) => !isNaN(t) && t > currentTime);
    if (upcoming.length > 0) {
      nextCooldown = Math.max(Math.floor((Math.min(...upcoming) - currentTime) / 1000), 0);
    }
  }

  await updateCooldownState(kv, prevCooldownState, nextCooldown);
  const totalSec = ((Date.now() - scriptStartTime) / 1000).toFixed(2);
  return { status: 200, body: `✅ Done in ${totalSec}s. Cooldown: ${nextCooldown}s.` };
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runPipeline(env, { force: false }));
  },
  async fetch(req, env) {
    const url = new URL(req.url);
    const secret = url.searchParams.get("secret");
    const force = url.searchParams.get("force") === "1";
    const authHeader = req.headers.get("Authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const expected = env.CRON_SECRET || "mySuperSecret123";

    if (secret !== expected && bearer !== expected) {
      return new Response("Unauthorized", { status: 401 });
    }
    try {
      const res = await runPipeline(env, { force });
      return new Response(res.body, { status: res.status });
    } catch (err) {
      return new Response("❌ Error: " + (err?.message || err), { status: 500 });
    }
  },
};

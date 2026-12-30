export interface IptvCountry {
  code: string;
  name: string;
  flag: string;
  channelCount: number;
}

export interface IptvCategory {
  id: string;
  name: string;
  channelCount: number;
}

export interface IptvChannel {
  id: string;
  name: string;
  country: string;
  countryName: string;
  countryFlag: string;
  categories: string[];
  logo: string | null;
  streamUrl: string;
  backupStreams: string[];
  quality: string | null;
  isHttps: boolean;
  requiresHeaders: boolean;
  website: string | null;
  network: string | null;
}

interface RawCountry {
  name: string;
  code: string;
  flag?: string;
}

interface RawCategory {
  id: string;
  name: string;
}

interface RawChannel {
  id: string;
  name: string;
  country: string;
  categories?: string[];
  is_nsfw?: boolean;
  closed?: string | null;
  website?: string | null;
  network?: string | null;
}

interface RawStream {
  channel: string | null;
  title?: string | null;
  url: string;
  quality?: string | null;
  user_agent?: string | null;
  referrer?: string | null;
}

interface RawLogo {
  channel: string;
  in_use?: boolean;
  url: string;
}

interface CachedDirectory {
  channels: IptvChannel[];
  countries: IptvCountry[];
  categories: IptvCategory[];
  fetchedAt: number;
  source: "iptv-org" | "fallback";
}

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

const globalForIptv = globalThis as typeof globalThis & {
  __buenoIptvCache?: CachedDirectory;
  __buenoIptvPromise?: Promise<CachedDirectory>;
};

const FALLBACK_CHANNELS: IptvChannel[] = [
  {
    id: "France24English.fr",
    name: "France 24 English",
    country: "FR",
    countryName: "France",
    countryFlag: "🇫🇷",
    categories: ["news"],
    logo: "https://i.imgur.com/1sC9l2J.png",
    streamUrl: "https://cdn.klowdtv.net/803B48A/n1.klowdtv.net/live1/france24_720p/playlist.m3u8",
    backupStreams: [],
    quality: "720p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://www.france24.com/en/",
    network: "France Médias Monde",
  },
  {
    id: "DWEnglish.de",
    name: "DW English",
    country: "DE",
    countryName: "Germany",
    countryFlag: "🇩🇪",
    categories: ["news"],
    logo: "https://i.imgur.com/3r4j5V3.png",
    streamUrl: "https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8",
    backupStreams: [],
    quality: "1080p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://www.dw.com/",
    network: "Deutsche Welle",
  },
  {
    id: "NHKWorldJapan.jp",
    name: "NHK World Japan",
    country: "JP",
    countryName: "Japan",
    countryFlag: "🇯🇵",
    categories: ["news", "culture"],
    logo: "https://i.imgur.com/7W8g0T4.png",
    streamUrl: "https://nhkwlive-ojp.akamaized.net/hls/live/2003459/nhkwlive-ojp-en/index.m3u8",
    backupStreams: [],
    quality: "1080p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://www3.nhk.or.jp/nhkworld/",
    network: "NHK",
  },
  {
    id: "NASATVPublic.us",
    name: "NASA TV Public",
    country: "US",
    countryName: "United States",
    countryFlag: "🇺🇸",
    categories: ["science", "documentary"],
    logo: "https://i.imgur.com/q5n5r6V.png",
    streamUrl: "https://ntv1.akamaized.net/hls/live/2014075/NASA-NTV1-HLS/master.m3u8",
    backupStreams: [],
    quality: "1080p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://www.nasa.gov/",
    network: "NASA",
  },
  {
    id: "CBSNews.us",
    name: "CBS News 24/7",
    country: "US",
    countryName: "United States",
    countryFlag: "🇺🇸",
    categories: ["news"],
    logo: "https://i.imgur.com/X1k6h1T.png",
    streamUrl: "https://cbsn-us.cbsnstream.cbsnews.com/out/v1/55a8648e8f134e82a470f83d562deeca/master.m3u8",
    backupStreams: [],
    quality: "1080p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://www.cbsnews.com/",
    network: "CBS",
  },
  {
    id: "Telesur.ve",
    name: "teleSUR",
    country: "AR",
    countryName: "Argentina",
    countryFlag: "🇦🇷",
    categories: ["news"],
    logo: null,
    streamUrl: "https://cdnesmain.telesur.ultrabase.net/mbliveMain/hd/playlist.m3u8",
    backupStreams: [],
    quality: "720p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://www.telesurtv.net/",
    network: "teleSUR",
  },
  {
    id: "RTVCSeñalColombia.co",
    name: "Señal Colombia",
    country: "CO",
    countryName: "Colombia",
    countryFlag: "🇨🇴",
    categories: ["general", "culture"],
    logo: null,
    streamUrl: "https://streaming.rtvc.gov.co/TV_Senal_Colombia_live/smil:live.smil/playlist.m3u8",
    backupStreams: [],
    quality: "720p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://www.senalcolombia.tv/",
    network: "RTVC",
  },
  {
    id: "CanalOnce.mx",
    name: "Canal Once",
    country: "MX",
    countryName: "Mexico",
    countryFlag: "🇲🇽",
    categories: ["education", "culture"],
    logo: null,
    streamUrl: "https://vivo.canaloce.ipn.mx/hls/live.m3u8",
    backupStreams: [],
    quality: "720p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://canalonce.mx/",
    network: "IPN",
  },
  {
    id: "RTVE24h.es",
    name: "RTVE 24h",
    country: "ES",
    countryName: "Spain",
    countryFlag: "🇪🇸",
    categories: ["news"],
    logo: null,
    streamUrl: "https://rtvelivestream.akamaized.net/rtvesec/24h/24h_main.m3u8",
    backupStreams: [],
    quality: "1080p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://www.rtve.es/",
    network: "RTVE",
  },
  {
    id: "ArirangTV.kr",
    name: "Arirang TV",
    country: "KR",
    countryName: "South Korea",
    countryFlag: "🇰🇷",
    categories: ["general", "culture"],
    logo: null,
    streamUrl: "https://amdlive-ch01-ctnd-com.akamaized.net/arirang_1ch/smil:arirang_1ch.smil/playlist.m3u8",
    backupStreams: [],
    quality: "1080p",
    isHttps: true,
    requiresHeaders: false,
    website: "https://www.arirang.com/",
    network: "Arirang",
  },
];

function qualityRank(q?: string | null): number {
  if (!q) return 0;
  const num = parseInt(q.replace(/[^\d]/g, ""), 10);
  return Number.isFinite(num) ? num : 0;
}

function buildFallbackDirectory(): CachedDirectory {
  const countryMap = new Map<string, IptvCountry>();
  const categoryMap = new Map<string, IptvCategory>();

  for (const ch of FALLBACK_CHANNELS) {
    const existingCountry = countryMap.get(ch.country);
    if (existingCountry) {
      existingCountry.channelCount += 1;
    } else {
      countryMap.set(ch.country, {
        code: ch.country,
        name: ch.countryName,
        flag: ch.countryFlag,
        channelCount: 1,
      });
    }

    for (const cat of ch.categories) {
      const existingCat = categoryMap.get(cat);
      if (existingCat) {
        existingCat.channelCount += 1;
      } else {
        categoryMap.set(cat, {
          id: cat,
          name: cat.charAt(0).toUpperCase() + cat.slice(1),
          channelCount: 1,
        });
      }
    }
  }

  return {
    channels: FALLBACK_CHANNELS,
    countries: Array.from(countryMap.values()).sort((a, b) => b.channelCount - a.channelCount),
    categories: Array.from(categoryMap.values()).sort((a, b) => b.channelCount - a.channelCount),
    fetchedAt: Date.now(),
    source: "fallback",
  };
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: {
      Accept: "application/json",
      "User-Agent": "BuenoStream/1.0 (+https://buenostream.tv)",
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status}`);
  }
  return (await res.json()) as T;
}

async function loadDirectoryFromIptvOrg(): Promise<CachedDirectory> {
  try {
    const [rawCountries, rawCategories, rawChannels, rawStreams, rawLogos] =
      await Promise.all([
        fetchJson<RawCountry[]>("https://iptv-org.github.io/api/countries.json"),
        fetchJson<RawCategory[]>("https://iptv-org.github.io/api/categories.json"),
        fetchJson<RawChannel[]>("https://iptv-org.github.io/api/channels.json"),
        fetchJson<RawStream[]>("https://iptv-org.github.io/api/streams.json"),
        fetchJson<RawLogo[]>("https://iptv-org.github.io/api/logos.json").catch(
          () => [] as RawLogo[]
        ),
      ]);

    const countryLookup = new Map<string, RawCountry>();
    for (const c of rawCountries) {
      if (c.code) countryLookup.set(c.code.toUpperCase(), c);
    }

    const categoryLookup = new Map<string, string>();
    for (const cat of rawCategories) {
      if (cat.id) categoryLookup.set(cat.id.toLowerCase(), cat.name);
    }

    const logoLookup = new Map<string, string>();
    for (const l of rawLogos) {
      if (!l.channel || !l.url) continue;
      const existing = logoLookup.get(l.channel);
      const isHttps = l.url.startsWith("https://");
      if (!existing || (l.in_use && isHttps)) {
        logoLookup.set(l.channel, l.url);
      }
    }

    const channelLookup = new Map<string, RawChannel>();
    for (const ch of rawChannels) {
      if (!ch.id || !ch.name || ch.is_nsfw || ch.closed) continue;
      channelLookup.set(ch.id, ch);
    }

    // Group streams by channel id
    const streamsByChannel = new Map<string, RawStream[]>();
    for (const s of rawStreams) {
      if (!s.channel || !s.url) continue;
      if (!s.url.startsWith("http://") && !s.url.startsWith("https://")) continue;
      if (!channelLookup.has(s.channel)) continue;

      const list = streamsByChannel.get(s.channel);
      if (list) {
        list.push(s);
      } else {
        streamsByChannel.set(s.channel, [s]);
      }
    }

    const channels: IptvChannel[] = [];
    const countryCounts = new Map<string, number>();
    const categoryCounts = new Map<string, number>();

    for (const [channelId, streams] of streamsByChannel.entries()) {
      const ch = channelLookup.get(channelId);
      if (!ch) continue;

      // Sort streams: HTTPS first, no special header requirements first, higher quality first
      const sortedStreams = [...streams].sort((a, b) => {
        const aHttps = a.url.startsWith("https://") ? 1 : 0;
        const bHttps = b.url.startsWith("https://") ? 1 : 0;
        if (aHttps !== bHttps) return bHttps - aHttps;

        const aNoHeaders = !a.user_agent && !a.referrer ? 1 : 0;
        const bNoHeaders = !b.user_agent && !b.referrer ? 1 : 0;
        if (aNoHeaders !== bNoHeaders) return bNoHeaders - aNoHeaders;

        const aHls = a.url.toLowerCase().includes(".m3u8") ? 1 : 0;
        const bHls = b.url.toLowerCase().includes(".m3u8") ? 1 : 0;
        if (aHls !== bHls) return bHls - aHls;

        return qualityRank(b.quality) - qualityRank(a.quality);
      });

      const primary = sortedStreams[0];
      if (!primary) continue;

      const countryCode = (ch.country || "XX").toUpperCase();
      const countryMeta = countryLookup.get(countryCode);
      const cats = (ch.categories ?? ["general"]).map((c) => c.toLowerCase());

      channels.push({
        id: ch.id,
        name: ch.name,
        country: countryCode,
        countryName: countryMeta?.name ?? countryCode,
        countryFlag: countryMeta?.flag ?? "🌐",
        categories: cats.length > 0 ? cats : ["general"],
        logo: logoLookup.get(ch.id) ?? null,
        streamUrl: primary.url,
        backupStreams: sortedStreams.slice(1, 3).map((s) => s.url),
        quality: primary.quality ?? null,
        isHttps: primary.url.startsWith("https://"),
        requiresHeaders: Boolean(primary.user_agent || primary.referrer),
        website: ch.website ?? null,
        network: ch.network ?? null,
      });

      countryCounts.set(countryCode, (countryCounts.get(countryCode) ?? 0) + 1);
      for (const cat of cats) {
        categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
      }
    }

    // Sort channels: ones with logos + HTTPS first, then alphabetically
    channels.sort((a, b) => {
      if (a.isHttps !== b.isHttps) return a.isHttps ? -1 : 1;
      if (Boolean(a.logo) !== Boolean(b.logo)) return a.logo ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const countries: IptvCountry[] = Array.from(countryCounts.entries())
      .map(([code, channelCount]) => {
        const meta = countryLookup.get(code);
        return {
          code,
          name: meta?.name ?? code,
          flag: meta?.flag ?? "🌐",
          channelCount,
        };
      })
      .sort((a, b) => b.channelCount - a.channelCount);

    const categories: IptvCategory[] = Array.from(categoryCounts.entries())
      .map(([id, channelCount]) => ({
        id,
        name: categoryLookup.get(id) ?? id.charAt(0).toUpperCase() + id.slice(1),
        channelCount,
      }))
      .sort((a, b) => b.channelCount - a.channelCount);

    if (channels.length === 0) {
      return buildFallbackDirectory();
    }

    return {
      channels,
      countries,
      categories,
      fetchedAt: Date.now(),
      source: "iptv-org",
    };
  } catch (error) {
    console.error("[buenostream] iptv-org fetch failed, using fallback directory:", error);
    return globalForIptv.__buenoIptvCache ?? buildFallbackDirectory();
  }
}

export async function getIptvDirectory(): Promise<CachedDirectory> {
  const existing = globalForIptv.__buenoIptvCache;
  const now = Date.now();

  if (existing && now - existing.fetchedAt < CACHE_TTL_MS) {
    return existing;
  }

  if (!globalForIptv.__buenoIptvPromise) {
    globalForIptv.__buenoIptvPromise = loadDirectoryFromIptvOrg()
      .then((dir) => {
        globalForIptv.__buenoIptvCache = dir;
        return dir;
      })
      .finally(() => {
        globalForIptv.__buenoIptvPromise = undefined;
      });
  }

  // If stale cache exists, return stale immediately while background refresh runs
  if (existing) {
    return existing;
  }

  return globalForIptv.__buenoIptvPromise;
}

export async function queryChannels(params: {
  country?: string;
  category?: string;
  q?: string;
  httpsOnly?: boolean;
  page?: number;
  limit?: number;
}) {
  const dir = await getIptvDirectory();
  const country = params.country?.trim().toUpperCase();
  const category = params.category?.trim().toLowerCase();
  const q = params.q?.trim().toLowerCase();
  const httpsOnly = params.httpsOnly ?? false;
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(60, Math.max(6, params.limit ?? 24));

  let filtered = dir.channels;

  if (country && country !== "ALL") {
    filtered = filtered.filter((c) => c.country === country);
  }

  if (category && category !== "all") {
    filtered = filtered.filter((c) => c.categories.includes(category));
  }

  if (httpsOnly) {
    filtered = filtered.filter((c) => c.isHttps);
  }

  if (q) {
    filtered = filtered.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.countryName.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.categories.some((cat) => cat.includes(q)) ||
        (c.network?.toLowerCase().includes(q) ?? false)
    );
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;

  return {
    channels: filtered.slice(start, start + limit),
    total,
    page: safePage,
    limit,
    totalPages,
    source: dir.source,
    fetchedAt: dir.fetchedAt,
  };
}

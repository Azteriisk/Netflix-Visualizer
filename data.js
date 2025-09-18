const DEFAULT_SOURCE_URL = 'https://www.netflix.com/tudum/top10/data/all-weeks-global.csv';
const FALLBACK_URL = new URL('./data/sample-all-weeks-global.csv', import.meta.url).href;
const EMBEDDED_SAMPLE = `week,category,show_title,season_title,country,weekly_rank,weekly_hours_viewed,release_date
2024-03-24,TV (English),Avatar: The Last Airbender,Avatar: The Last Airbender: Season 1,United States,1,33400456,2024-02-22
2024-03-24,TV (English),3 Body Problem,3 Body Problem: Season 1,United States,2,28300450,2024-03-21
2024-03-24,TV (English),The Gentlemen,The Gentlemen: Season 1,United States,3,23214567,2024-03-07
2024-03-24,Films (English),Damsel,,United States,4,18943289,2024-03-08
2024-03-24,Films (English),Irish Wish,,United States,5,13250000,2024-03-15
2024-03-24,TV (Non-English),Queen of Tears,Queen of Tears: Season 1,South Korea,1,11800000,2024-03-09
2024-03-24,Films (Non-English),The Parades,,Japan,1,8600000,2024-03-01
2024-03-24,TV (English),One Day,One Day: Limited Series,United Kingdom,6,7450000,2024-02-08
2024-03-24,TV (Non-English),Money Heist,Money Heist: Season 1,Spain,2,6900000,2017-05-02
2024-03-24,Films (English),Lift,,Canada,6,6550000,2024-01-12
2024-03-24,Films (English),Damsel,,Canada,1,6230098,2024-03-08
2024-03-24,TV (English),3 Body Problem,3 Body Problem: Season 1,Canada,2,4123456,2024-03-21
2024-03-24,Films (English),Damsel,,Mexico,1,5123456,2024-03-08
2024-03-24,TV (English),Avatar: The Last Airbender,Avatar: The Last Airbender: Season 1,Mexico,2,3987654,2024-02-22
`;

export class DataManager {
  constructor(options = {}) {
    this.sourceUrl = options.sourceUrl ?? DEFAULT_SOURCE_URL;
    this.fallbackUrl = options.fallbackUrl ?? FALLBACK_URL;
    this.averageHoursPerViewer = options.averageHoursPerViewer ?? 6; // baseline assumption
    this.rows = [];
    this.countries = new Set();
    this.dateExtent = [null, null];
    this.usingFallback = false;
    this.usingEmbedded = false;
  }

  async load() {
    this.usingFallback = false;
    this.usingEmbedded = true;
    this._ingest(EMBEDDED_SAMPLE);
    this._hydrateMetadata();

    const isFileProtocol = typeof window !== 'undefined' && window.location?.protocol === 'file:';
    const attempts = [{ url: this.sourceUrl, onSuccess: () => {
      this.usingEmbedded = false;
      this.usingFallback = false;
    } }];

    if (!isFileProtocol) {
      attempts.push({ url: this.fallbackUrl, onSuccess: () => {
        this.usingEmbedded = false;
        this.usingFallback = true;
      } });
    }

    for (const attempt of attempts) {
      try {
        const csvText = await this._fetchCsv(attempt.url);
        this._ingest(csvText);
        attempt.onSuccess();
        this._hydrateMetadata();
        return this.rows;
      } catch (error) {
        console.warn(`[DataManager] Dataset fetch failed for ${attempt.url}`, error);
      }
    }

    // Fall back to embedded sample (already ingested)
    this._hydrateMetadata();
    return this.rows;
  }

  async _fetchCsv(url) {
    const response = await fetch(url, { credentials: 'omit' });
    if (!response.ok) {
      throw new Error(`Failed to fetch dataset: ${response.status} ${response.statusText}`);
    }
    const text = await response.text();
    if (!text || text.trim() === 'null') {
      throw new Error('Dataset returned empty payload');
    }
    return text;
  }

  _ingest(csvText) {
    let rows = [];
    if (typeof Papa !== 'undefined' && Papa?.parse) {
      const parsed = Papa.parse(csvText, { header: true, dynamicTyping: true, skipEmptyLines: true });
      if (parsed.errors?.length) {
        console.warn('[DataManager] CSV parse errors', parsed.errors.slice(0, 5));
      }
      rows = parsed.data ?? [];
    } else {
      console.warn('[DataManager] Papa Parse unavailable. Using fallback CSV parser.');
      rows = basicCsvParse(csvText);
    }

    this.rows = rows.map((row) => this._normalizeRow(row)).filter((row) => row.title);
  }

  _normalizeRow(raw) {
    const title = raw.season_title || raw.show_title || raw.title || null;
    const category = raw.category || raw.show_type || raw.type || null;
    const week = raw.week || raw.week_end || raw.week_start_date || null;
    const releaseDate = raw.release_date || raw.premiere_date || null;
    const weeklyHours = raw.weekly_hours_viewed || raw.hours_viewed || raw.hours_watched || raw.viewing_hours;
    const weeklyRank = raw.weekly_rank || raw.rank || null;
    const country = raw.country || raw.country_iso2 || '';

    const weeklyRankNumber = Number.isFinite(raw.weekly_rank)
      ? raw.weekly_rank
      : Number.isFinite(raw.rank)
        ? raw.rank
        : Number.isFinite(Number(raw.weekly_rank))
          ? Number(raw.weekly_rank)
          : Number.isFinite(Number(raw.rank))
            ? Number(raw.rank)
            : null;

    return {
      title,
      category,
      week,
      release_date: releaseDate,
      weekly_hours_viewed: Number(weeklyHours) || 0,
      weekly_rank: weeklyRankNumber ?? (Number(weeklyRank) || null),
      country,
    };
  }

  _hydrateMetadata() {
    const dates = [];
    this.countries.clear();
    for (const row of this.rows) {
      if (row.country) {
        for (const code of String(row.country).split(',')) {
          const trimmed = code.trim();
          if (trimmed) this.countries.add(trimmed);
        }
      }
      if (row.week) {
        const date = new Date(row.week);
        if (!Number.isNaN(date.getTime())) {
          dates.push(date);
        }
      }
    }
    if (dates.length) {
      dates.sort((a, b) => a - b);
      this.dateExtent = [dates[0], dates[dates.length - 1]];
    }
  }

  getAvailableCountries() {
    return Array.from(this.countries).sort();
  }

  getDateExtent() {
    return this.dateExtent;
  }

  query({ countries = [], startDate, endDate } = {}) {
    const countrySet = new Set(countries?.filter(Boolean) ?? []);
    const filterAllCountries = countrySet.size === 0;
    const start = startDate ? new Date(startDate) : null;
    const end = endDate ? new Date(endDate) : null;

    const shows = new Map();

    for (const row of this.rows) {
      const weekDate = row.week ? new Date(row.week) : null;
      if (start && weekDate && weekDate < start) continue;
      if (end && weekDate && weekDate > end) continue;

      const rowCountries = String(row.country || '')
        .split(',')
        .map((code) => code.trim())
        .filter(Boolean);

      if (!filterAllCountries) {
        const hasCountry = rowCountries.some((code) => countrySet.has(code));
        if (!hasCountry) continue;
      }

      const key = row.title;
      if (!key) continue;

      const viewerEst = this._estimateViewers(row.weekly_hours_viewed);
      const entry = shows.get(key) ?? {
        title: key,
        showType: row.category,
        releaseDate: row.release_date ? new Date(row.release_date) : null,
        totalHours: 0,
        weeklyHours: [],
        countries: new Set(),
        bestRank: Number.isFinite(row.weekly_rank) ? row.weekly_rank : null,
      };
      entry.totalHours += Number(row.weekly_hours_viewed) || 0;
      entry.weeklyHours.push({
        week: weekDate,
        hours: Number(row.weekly_hours_viewed) || 0,
        viewers: viewerEst,
        rank: Number.isFinite(row.weekly_rank) ? row.weekly_rank : null,
      });
      for (const code of rowCountries) {
        entry.countries.add(code);
      }
      if (Number.isFinite(row.weekly_rank)) {
        entry.bestRank = Number.isFinite(entry.bestRank)
          ? Math.min(entry.bestRank, row.weekly_rank)
          : row.weekly_rank;
      }
      entry.latestWeek = !entry.latestWeek || (weekDate && weekDate > entry.latestWeek)
        ? weekDate
        : entry.latestWeek;
      shows.set(key, entry);
    }

    const showArray = Array.from(shows.values()).map((show) => {
      show.weeklyHours.sort((a, b) => {
        if (!a.week) return 1;
        if (!b.week) return -1;
        return a.week - b.week;
      });

      return {
        ...show,
        countries: Array.from(show.countries),
        viewerCount: show.weeklyHours.reduce((acc, cur) => acc + cur.viewers, 0),
        latestViewers: show.weeklyHours.length
          ? show.weeklyHours[show.weeklyHours.length - 1].viewers
          : 0,
      };
    });

    showArray.sort((a, b) => {
      const rankA = Number.isFinite(a.bestRank) ? a.bestRank : Number.POSITIVE_INFINITY;
      const rankB = Number.isFinite(b.bestRank) ? b.bestRank : Number.POSITIVE_INFINITY;
      if (rankA !== rankB) return rankA - rankB;
      if (b.viewerCount !== a.viewerCount) return b.viewerCount - a.viewerCount;
      return a.title.localeCompare(b.title);
    });

    const limited = showArray.slice(0, 10);
    return limited;
  }

  _estimateViewers(weeklyHoursViewed) {
    const hours = Number(weeklyHoursViewed) || 0;
    if (hours <= 0) return 0;
    return Math.round(hours / this.averageHoursPerViewer);
  }
}

function basicCsvParse(csvText) {
  if (!csvText) return [];
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return [];
  const headers = lines[0].split(',').map((header) => header.trim());
  const records = [];
  for (let i = 1; i < lines.length; i += 1) {
    const values = lines[i].split(',').map((value) => value.trim());
    const record = {};
    headers.forEach((header, index) => {
      const cell = values[index] ?? '';
      const numeric = Number(cell);
      record[header] = cell === '' ? '' : Number.isFinite(numeric) ? numeric : cell;
    });
    records.push(record);
  }
  return records;
}

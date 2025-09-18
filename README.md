# Netflix Viewer Constellation

A cinematic p5.js visualization where every particle represents a Netflix viewer. Particles cluster around the title they are currently watching, letting you explore popularity, activity, and regional viewing patterns inspired by Netflix's on-platform UI.

## Features
- **Top 10 particle clusters** sized by estimated viewers and gently pulsing to suggest live activity.
- **Color spectrum** that shifts from soft white to Netflix red based on release age and aggregate popularity.
- **Multi-select filters** for countries or regions (with a one-click Worldwide reset), plus an adjustable date range and quick title search.
- **Interactive insights** with hover/click tooltips, highlighted clusters, and an always-on stats overlay.
- **Data pipeline** built around the public Netflix Top 10 dataset, with an offline-friendly sample bundled for rapid demos.

## Getting Started

### 1. Install dependencies
No build tooling is required. The project ships with local copies of p5.js and Papa Parse under `vendor/`, so it works even when served from `file://`.

### 2. Serve the files
Use any static file server. For example, with Node.js installed:

```bash
npx http-server .
```

Then open `http://localhost:8080` (or whichever port your server reports).

### 3. Data source options
- **Live dataset (default):** The app attempts to fetch `https://www.netflix.com/tudum/top10/data/all-weeks-global.csv`. If CORS or network rules block that request, the UI will fall back automatically.
- **Bundled sample:** `data/sample-all-weeks-global.csv` is included to keep the visualization functional offline. Replace this file with a fresh export for custom demos.
- **Embedded fallback:** If both requests fail (for example, when you open `index.html` directly via `file://`), the app loads a small in-memory sample so the UI still renders.
- **Manual override:** Update `sourceUrl` or `fallbackUrl` in `data.js` if you need to point at a proxy, cached copy, or a filtered dataset.

### 4. Estimating viewers
Netflix reports **weekly hours viewed**. The app divides that value by an average watch time of six hours per viewer to approximate headcount. Adjust `averageHoursPerViewer` in `data.js` as needed to better fit your assumptions.

## Project Structure

```
index.html              # Layout, font loading, script includes
style.css               # Netflix-inspired theme and UI styling
data.js                # DataManager: fetch, parse, and query the CSV
data/sample-*.csv      # Small offline-friendly dataset
visualization.js        # p5.js particle engine and cluster layout
viz_utils.js            # Color helpers (white-to-red spectrum)
ui.js                   # Controls, stats overlay, tooltip coordination
main.js                 # Bootstrap logic tying everything together
```

## Notes & Ideas
- Run a scheduled job (GitHub Action, Netlify Edge function, etc.) to cache the CSV weekly and serve it from the same origin.
- Experiment with true force-directed placement (d3-force) or GPU powered particles (regl) if you expand to tens of thousands of viewers.
- Add timeline playback: pre-compute weekly snapshots and animate transitions to spotlight trending titles or regional swings.
- Layer in additional metrics such as completion rate or genre for richer cluster coloring.

## License
MIT

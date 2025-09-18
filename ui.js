export class UIController {
  constructor({ dataManager, visualization }) {
    this.dataManager = dataManager;
    this.visualization = visualization;
    this.currentFilters = {
      countries: [],
      startDate: null,
      endDate: null,
    };
    this.tooltip = document.getElementById('tooltip');
    this.statsPanel = document.getElementById('stats-panel');
    this.countrySelect = document.getElementById('country-select');
    this.startDateInput = document.getElementById('start-date');
    this.endDateInput = document.getElementById('end-date');
    this.p5Container = document.getElementById('p5-container');
    this.worldwideButton = document.getElementById('worldwide-button');
    this.stickyShow = null;
  }

  initialize() {
    this._populateCountries();
    this._seedDateInputs();
    this._bindEvents();
    this.refreshShows();
    this._syncWorldwideButton();
  }

  _populateCountries() {
    this.countrySelect.innerHTML = '';
    const fragment = document.createDocumentFragment();
    const countries = this.dataManager.getAvailableCountries();
    if (!countries.length) {
      const option = document.createElement('option');
      option.textContent = 'No country data';
      option.disabled = true;
      fragment.appendChild(option);
      this.countrySelect.disabled = true;
      this.countrySelect.appendChild(fragment);
      return;
    }

    this.countrySelect.disabled = false;
    for (const code of countries) {
      const option = document.createElement('option');
      option.value = code;
      option.textContent = code;
      fragment.appendChild(option);
    }
    this.countrySelect.appendChild(fragment);
  }

  _seedDateInputs() {
    const [minDate, maxDate] = this.dataManager.getDateExtent();
    if (minDate) {
      const isoMin = minDate.toISOString().slice(0, 10);
      this.startDateInput.min = isoMin;
      this.endDateInput.min = isoMin;
      this.currentFilters.startDate = null;
    }
    if (maxDate) {
      const latest = new Date(maxDate.getTime());
      const earliest = minDate ? new Date(minDate.getTime()) : null;
      const startCandidate = new Date(latest.getTime());
      startCandidate.setDate(startCandidate.getDate() - 6);
      const startDate = earliest && startCandidate < earliest ? earliest : startCandidate;

      this.startDateInput.max = formatDateInput(latest);
      this.endDateInput.max = formatDateInput(latest);

      this.startDateInput.value = formatDateInput(startDate);
      this.endDateInput.value = formatDateInput(latest);

      this.currentFilters.startDate = formatDateInput(startDate);
      this.currentFilters.endDate = formatDateInput(latest);
    }
  }

  _bindEvents() {
    this.countrySelect.addEventListener('change', () => {
      const selected = Array.from(this.countrySelect.selectedOptions).map((opt) => opt.value);
      this.currentFilters.countries = selected;
      this.refreshShows();
    });

    this.startDateInput.addEventListener('change', () => {
      const startValue = this.startDateInput.value || null;
      if (startValue && this.endDateInput.value && startValue > this.endDateInput.value) {
        this.endDateInput.value = startValue;
        this.currentFilters.endDate = startValue;
      }
      this.currentFilters.startDate = startValue;
      this.refreshShows();
    });

    this.endDateInput.addEventListener('change', () => {
      const endValue = this.endDateInput.value || null;
      if (endValue && this.startDateInput.value && endValue < this.startDateInput.value) {
        this.startDateInput.value = endValue;
        this.currentFilters.startDate = endValue;
      }
      this.currentFilters.endDate = endValue;
      this.refreshShows();
    });

    this.worldwideButton?.addEventListener('click', () => {
      for (const option of this.countrySelect.options) {
        option.selected = false;
      }
      this.currentFilters.countries = [];
      this.refreshShows();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.stickyShow = null;
        if (this.visualization?.highlightShow) {
          this.visualization.highlightShow(null);
        }
        this.tooltip.classList.add('hidden');
      }
    });
  }

  refreshShows() {
    const shows = this.dataManager.query(this.currentFilters);
    this.visualization.setShows(shows);
    this.renderStats(shows);
    this.stickyShow = null;
    if (this.visualization?.highlightShow) {
      this.visualization.highlightShow(null);
    }
    this.tooltip.classList.add('hidden');
    this._syncWorldwideButton();
  }

  renderStats(shows) {
    const totalViewers = shows.reduce((sum, show) => sum + (show.viewerCount ?? 0), 0);
    const totalShows = shows.length;
    let dataNotice = '';
    if (this.dataManager.usingEmbedded) {
      dataNotice = '<div class="stat notice">Using embedded sample dataset</div>';
    } else if (this.dataManager.usingFallback) {
      dataNotice = '<div class="stat notice">Using bundled sample dataset</div>';
    }

    if (!shows.length) {
      this.statsPanel.innerHTML = `
        <h2>Now Streaming</h2>
        <div class="stat"><span>No titles found</span><span>Adjust filters</span></div>
        ${dataNotice || ''}
      `;
      return;
    }

    const topShow = truncate(shows[0].title, 28);
    this.statsPanel.innerHTML = `
      <h2>Now Streaming</h2>
      <div class="stat"><span>Estimated viewers</span><span>${formatNumber(totalViewers)}</span></div>
      <div class="stat"><span>Active titles</span><span>${totalShows}</span></div>
      <div class="stat"><span>Top title</span><span>${topShow}</span></div>
      ${dataNotice}
    `;
  }

  handleHover(show, position, options = {}) {
    if (options.sticky) {
      this.stickyShow = show;
    } else if (this.stickyShow && show) {
      // ignore hover updates if sticky is active
      return;
    } else if (!show) {
      this.stickyShow = null;
    }

    const payload = options.sticky ? show : this.stickyShow ?? show;
    if (this.visualization?.highlightShow) {
      this.visualization.highlightShow(payload?.title ?? null);
    }
    if (!payload || !position) {
      this.tooltip.classList.add('hidden');
      return;
    }

    const { x, y } = position;
    this.tooltip.innerHTML = renderTooltip(payload);
    this.tooltip.classList.remove('hidden');
    const tooltipWidth = this.tooltip.offsetWidth || 240;
    const tooltipHeight = this.tooltip.offsetHeight || 160;
    const containerWidth = this.p5Container.clientWidth;
    const containerHeight = this.p5Container.clientHeight;

    const left = clamp(x - tooltipWidth / 2, 12, containerWidth - tooltipWidth - 12);
    const top = clamp(y - tooltipHeight - 16, 12, containerHeight - tooltipHeight - 12);

    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = `${top}px`;
  }
}

function renderTooltip(show) {
  const latest = show.weeklyHours?.at(-1);
  const releaseYear = show.releaseDate instanceof Date && !Number.isNaN(show.releaseDate)
    ? show.releaseDate.getUTCFullYear()
    : 'Unknown';

  return `
    <h3>${show.title}</h3>
    <div class="meta">${show.showType ?? 'Title'} | ${releaseYear}</div>
    <div class="metric"><span>Weekly hours</span><strong>${formatNumber(latest?.hours ?? 0)}</strong></div>
    <div class="metric"><span>Est. viewers</span><strong>${formatNumber(latest?.viewers ?? 0)}</strong></div>
    <div class="metric"><span>Countries</span><strong>${show.countries.length}</strong></div>
  `;
}

function formatNumber(value) {
  if (value === 0) return '0';
  if (!value || Number.isNaN(Number(value))) return '--';
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(Math.round(value));
}

function truncate(value, limit) {
  if (!value) return '';
  if (value.length <= limit) return value;
  return `${value.slice(0, limit - 3)}...`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

UIController.prototype._syncWorldwideButton = function syncWorldwideButton() {
  if (!this.worldwideButton) return;
  const isWorldwide = this.currentFilters.countries.length === 0;
  this.worldwideButton.classList.toggle('control-button--active', isWorldwide);
};

function formatDateInput(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

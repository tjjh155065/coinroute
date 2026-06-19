// Define supported foreign currencies and metadata
const CURRENCIES = [
  { code: 'USD', name: '美元', flag: '🇺🇸', defaultRate: 0.031 },
  { code: 'JPY', name: '日圓', flag: '🇯🇵', defaultRate: 4.88 },
  { code: 'EUR', name: '歐元', flag: '🇪🇺', defaultRate: 0.029 },
  { code: 'GBP', name: '英鎊', flag: '🇬🇧', defaultRate: 0.024 },
  { code: 'AUD', name: '澳幣', flag: '🇦🇺', defaultRate: 0.046 },
  { code: 'CAD', name: '加幣', flag: '🇨🇦', defaultRate: 0.042 },
  { code: 'CNY', name: '人民幣', flag: '🇨🇳', defaultRate: 0.222 },
  { code: 'KRW', name: '韓元', flag: '🇰🇷', defaultRate: 42.4 },
  { code: 'SGD', name: '新加坡幣', flag: '🇸🇬', defaultRate: 0.041 },
  { code: 'HKD', name: '港幣', flag: '🇭🇰', defaultRate: 0.242 },
  { code: 'NZD', name: '紐元', flag: '🇳🇿', defaultRate: 0.05 },
  { code: 'THB', name: '泰銖', flag: '🇹🇭', defaultRate: 1.12 },
  { code: 'MYR:馬來西亞林吉特', code: 'MYR', name: '馬來西亞林吉特', flag: '🇲🇾', defaultRate: 0.145 },
  { code: 'VND', name: '越南盾', flag: '🇻🇳', defaultRate: 780.0 },
  { code: 'PHP', name: '菲律賓披索', flag: '🇵🇭', defaultRate: 1.81 },
  { code: 'IDR', name: '印尼盾', flag: '🇮🇩', defaultRate: 508.0 },
  { code: 'CHF', name: '瑞士法郎', flag: '🇨🇭', defaultRate: 0.028 },
  { code: 'ZAR', name: '南非蘭特', flag: '🇿🇦', defaultRate: 0.56 },
  { code: 'INR', name: '印度盧比', flag: '🇮🇳', defaultRate: 2.58 }
];

// Deduplicate currencies if any (MYR was double declared in typing)
const UNIQUE_CURRENCIES = CURRENCIES.filter((v, i, a) => a.findIndex(t => t.code === v.code) === i);

// App State
let state = {
  rates: {},
  sourceAmount: 1000,
  targetCurrency: 'USD',
  isTwdToForeign: true, // true: TWD -> Foreign; false: Foreign -> TWD
  handlingFee: 0.0 // Percentage (0.0 to 5.0)
};

// Global trend data cache for chart hover logic
let trendDataCache = [];

// DOM References
const inputPrimary = document.getElementById('input-primary');
const inputSecondary = document.getElementById('input-secondary');
const labelPrimary = document.getElementById('label-primary');
const labelSecondary = document.getElementById('label-secondary');
const swapBtn = document.getElementById('swap-btn');
const selectPrimaryTrigger = document.getElementById('select-primary-trigger');
const selectSecondaryTrigger = document.getElementById('select-secondary-trigger');
const optionsDropdown = document.getElementById('options-dropdown');
const currencySearch = document.getElementById('currency-search');
const currencyOptionsList = document.getElementById('currency-options-list');
const feeSlider = document.getElementById('fee-slider');
const feeValueDisplay = document.getElementById('fee-value-display');
const statusDot = document.getElementById('status-dot');
const statusText = document.getElementById('status-text');
const quickGrid = document.getElementById('quick-convert-grid');

// Details Panel DOM
const detailBaseRate = document.getElementById('detail-base-rate');
const detailInverseRate = document.getElementById('detail-inverse-rate');
const detailPremiumFee = document.getElementById('detail-premium-fee');
const detailTotalSettlement = document.getElementById('detail-total-settlement');

// Sparkline Canvas DOM
const trendCanvas = document.getElementById('trendChart');
const chartTooltip = document.getElementById('chart-tooltip');

// Initialize App
document.addEventListener('DOMContentLoaded', async () => {
  // Load State from LocalStorage
  loadStateFromStorage();
  
  // Set initial slider & inputs UI
  feeSlider.value = state.handlingFee;
  feeValueDisplay.textContent = `${state.handlingFee.toFixed(1)}%`;
  inputPrimary.value = state.sourceAmount;
  
  // Setup standard dropdown list
  renderDropdownOptions();
  
  // Register Event Listeners
  setupEventListeners();
  
  // Fetch rates
  await fetchRates();
  
  // Initial Calculation & Render Chart
  updateCalculations('input-primary');
  renderQuickShortcuts();
  renderTrendChart();
});

// Setup Event Listeners
function setupEventListeners() {
  // Inputs input triggers
  inputPrimary.addEventListener('input', () => {
    state.sourceAmount = parseFloat(inputPrimary.value) || 0;
    updateCalculations('input-primary');
    saveStateToStorage();
  });
  
  inputSecondary.addEventListener('input', () => {
    updateCalculations('input-secondary');
  });

  // Swap direction trigger
  swapBtn.addEventListener('click', () => {
    state.isTwdToForeign = !state.isTwdToForeign;
    
    // Smooth transition rotation logic triggers automatically in CSS via rotate hover,
    // let's do a quick rotation burst on click
    swapBtn.style.transform = 'scale(0.9) rotate(360deg)';
    setTimeout(() => {
      swapBtn.style.transform = '';
    }, 300);

    // Swap input values
    const primaryVal = inputPrimary.value;
    const secondaryVal = inputSecondary.value;
    inputPrimary.value = secondaryVal;
    inputSecondary.value = primaryVal;
    
    state.sourceAmount = parseFloat(inputPrimary.value) || 0;
    
    // Toggle label structures
    updateUIFields();
    updateCalculations('input-primary');
    saveStateToStorage();
  });

  // Helper to get active container holding the search dropdown
  function getActiveForeignContainer() {
    return state.isTwdToForeign
      ? document.getElementById('select-secondary-container')
      : document.getElementById('select-primary-container');
  }

  // Common dropdown toggler
  function toggleDropdown(e) {
    e.stopPropagation();
    const activeContainer = getActiveForeignContainer();
    
    // Close other container's open state if any
    document.getElementById('select-primary-container').classList.remove('open');
    document.getElementById('select-secondary-container').classList.remove('open');
    
    activeContainer.classList.toggle('open');
    if (activeContainer.classList.contains('open')) {
      currencySearch.focus();
      currencySearch.value = '';
      filterDropdownOptions('');
    }
  }

  // Trigger bindings
  selectPrimaryTrigger.addEventListener('click', (e) => {
    if (!state.isTwdToForeign) toggleDropdown(e);
  });

  selectSecondaryTrigger.addEventListener('click', (e) => {
    if (state.isTwdToForeign) toggleDropdown(e);
  });

  // Search input filtering
  currencySearch.addEventListener('input', () => {
    filterDropdownOptions(currencySearch.value);
  });

  // Close dropdown on click outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#select-primary-container') && !e.target.closest('#select-secondary-container')) {
      document.getElementById('select-primary-container').classList.remove('open');
      document.getElementById('select-secondary-container').classList.remove('open');
    }
  });

  // Esc key closes dropdown
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.getElementById('select-primary-container').classList.remove('open');
      document.getElementById('select-secondary-container').classList.remove('open');
    }
  });

  // Fee slider input
  feeSlider.addEventListener('input', () => {
    state.handlingFee = parseFloat(feeSlider.value) || 0.0;
    feeValueDisplay.textContent = `${state.handlingFee.toFixed(1)}%`;
    updateCalculations('input-primary');
    saveStateToStorage();
  });
}

// Save & Load state in LocalStorage
function saveStateToStorage() {
  localStorage.setItem('coinroute_state', JSON.stringify({
    targetCurrency: state.targetCurrency,
    isTwdToForeign: state.isTwdToForeign,
    handlingFee: state.handlingFee,
    sourceAmount: state.sourceAmount
  }));
}

function loadStateFromStorage() {
  const saved = localStorage.getItem('coinroute_state');
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      state.targetCurrency = parsed.targetCurrency || 'USD';
      state.isTwdToForeign = parsed.isTwdToForeign !== undefined ? parsed.isTwdToForeign : true;
      state.handlingFee = parsed.handlingFee || 0.0;
      state.sourceAmount = parsed.sourceAmount !== undefined ? parsed.sourceAmount : 1000;
    } catch (e) {
      console.warn('Failed parsing state', e);
    }
  }
}

// Fetch rates from public API
async function fetchRates() {
  statusDot.className = 'status-dot';
  statusText.textContent = '讀取匯率中...';
  
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/TWD');
    if (!response.ok) throw new Error('Network error fetching rates');
    
    const data = await response.json();
    if (data && data.result === 'success') {
      // Rates are base TWD (e.g. TWD -> USD rate is like 0.031)
      state.rates = data.rates;
      
      // Cache values
      localStorage.setItem('coinroute_cached_rates', JSON.stringify(data.rates));
      localStorage.setItem('coinroute_cached_time', data.time_last_update_utc || new Date().toUTCString());
      
      statusDot.className = 'status-dot online';
      statusText.textContent = '即時匯率已連線';
    } else {
      throw new Error('API returned unsuccessful response');
    }
  } catch (error) {
    console.error('Rate fetch failed, loading cache/fallbacks', error);
    
    // Load from cache if possible
    const cachedRates = localStorage.getItem('coinroute_cached_rates');
    const cachedTime = localStorage.getItem('coinroute_cached_time');
    
    if (cachedRates) {
      state.rates = JSON.parse(cachedRates);
      statusDot.className = 'status-dot';
      statusDot.style.backgroundColor = 'var(--warning-color)';
      statusDot.style.boxShadow = '0 0 8px var(--warning-color)';
      statusText.textContent = `快取匯率 (更新於 ${formatShortDate(cachedTime)})`;
    } else {
      // Fall back to default hardcoded rates relative to TWD
      const fallbacks = { TWD: 1 };
      UNIQUE_CURRENCIES.forEach(curr => {
        fallbacks[curr.code] = curr.defaultRate;
      });
      state.rates = fallbacks;
      statusDot.className = 'status-dot offline';
      statusText.textContent = '預設匯率 (離線模式)';
    }
  }
  
  // Ensure primary active targets are loaded
  updateUIFields();
}

function formatShortDate(dateStr) {
  try {
    const d = new Date(dateStr);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  } catch (e) {
    return dateStr;
  }
}

// Generate customizable Dropdown
function renderDropdownOptions() {
  currencyOptionsList.innerHTML = '';
  
  // Populate dropdown list with currency items
  UNIQUE_CURRENCIES.forEach(curr => {
    const item = document.createElement('div');
    item.className = `option-item ${curr.code === state.targetCurrency ? 'selected' : ''}`;
    item.dataset.code = curr.code;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', curr.code === state.targetCurrency);
    
    item.innerHTML = `
      <div class="option-info">
        <span class="option-flag">${curr.flag}</span>
        <div>
          <span class="option-code">${curr.code}</span>
          <span class="option-name"> - ${curr.name}</span>
        </div>
      </div>
      <span class="option-check" style="${curr.code === state.targetCurrency ? '' : 'display:none;'}">✓</span>
    `;
    
    item.addEventListener('click', () => {
      selectTargetCurrency(curr.code);
      document.getElementById('select-primary-container').classList.remove('open');
      document.getElementById('select-secondary-container').classList.remove('open');
    });
    
    currencyOptionsList.appendChild(item);
  });
}

// Select specific Currency
function selectTargetCurrency(code) {
  state.targetCurrency = code;
  
  // Update Selected Item Class
  const items = currencyOptionsList.querySelectorAll('.option-item');
  items.forEach(item => {
    if (item.dataset.code === code) {
      item.classList.add('selected');
      item.querySelector('.option-check').style.display = '';
      item.setAttribute('aria-selected', 'true');
    } else {
      item.classList.remove('selected');
      item.querySelector('.option-check').style.display = 'none';
      item.setAttribute('aria-selected', 'false');
    }
  });
  
  updateUIFields();
  updateCalculations('input-primary');
  renderTrendChart();
  saveStateToStorage();
}

// Filter Options list via search input
function filterDropdownOptions(query) {
  const cleanQuery = query.toLowerCase().trim();
  const items = currencyOptionsList.querySelectorAll('.option-item');
  
  items.forEach(item => {
    const code = item.dataset.code.toLowerCase();
    const currMeta = UNIQUE_CURRENCIES.find(c => c.code === item.dataset.code);
    const name = currMeta ? currMeta.name.toLowerCase() : '';
    
    if (code.includes(cleanQuery) || name.includes(cleanQuery)) {
      item.style.display = 'flex';
    } else {
      item.style.display = 'none';
    }
  });
}

// Toggle Labels based on Conversion Direction
function updateUIFields() {
  const targetMeta = UNIQUE_CURRENCIES.find(c => c.code === state.targetCurrency) || { flag: '💵', name: '外幣' };
  
  const primaryFlag = document.getElementById('primary-flag');
  const primaryCode = document.getElementById('primary-code');
  const secondaryFlag = document.getElementById('secondary-flag');
  const secondaryCode = document.getElementById('secondary-code');
  
  const primaryArrow = document.getElementById('select-primary-trigger').querySelector('.select-arrow');
  const secondaryArrow = document.getElementById('select-secondary-trigger').querySelector('.select-arrow');
  
  const primaryContainer = document.getElementById('select-primary-container');
  const secondaryContainer = document.getElementById('select-secondary-container');
  
  // Close any open dropdowns
  primaryContainer.classList.remove('open');
  secondaryContainer.classList.remove('open');
  
  if (state.isTwdToForeign) {
    // Source (Primary): TWD (Static)
    // Target (Secondary): Foreign (Interactive)
    labelPrimary.textContent = '來源金額 (新台幣 TWD)';
    labelSecondary.textContent = `換算金額 (${targetMeta.name} ${state.targetCurrency})`;
    
    // Set Flags & Codes
    primaryFlag.textContent = '🇹🇼';
    primaryCode.textContent = 'TWD';
    secondaryFlag.textContent = targetMeta.flag;
    secondaryCode.textContent = state.targetCurrency;
    
    // Adjust Arrow Visibility
    primaryArrow.style.display = 'none';
    secondaryArrow.style.display = '';
    
    // Adjust pointer events and cursor styling
    primaryContainer.style.pointerEvents = 'none';
    primaryContainer.style.cursor = 'default';
    secondaryContainer.style.pointerEvents = 'auto';
    secondaryContainer.style.cursor = 'pointer';
    
    // Move the dropdown overlay into the secondary container
    secondaryContainer.appendChild(optionsDropdown);
  } else {
    // Source (Primary): Foreign (Interactive)
    // Target (Secondary): TWD (Static)
    labelPrimary.textContent = `來源金額 (${targetMeta.name} ${state.targetCurrency})`;
    labelSecondary.textContent = '換算金額 (新台幣 TWD)';
    
    // Set Flags & Codes
    primaryFlag.textContent = targetMeta.flag;
    primaryCode.textContent = state.targetCurrency;
    secondaryFlag.textContent = '🇹🇼';
    secondaryCode.textContent = 'TWD';
    
    // Adjust Arrow Visibility
    primaryArrow.style.display = '';
    secondaryArrow.style.display = 'none';
    
    // Adjust pointer events and cursor styling
    primaryContainer.style.pointerEvents = 'auto';
    primaryContainer.style.cursor = 'pointer';
    secondaryContainer.style.pointerEvents = 'none';
    secondaryContainer.style.cursor = 'default';
    
    // Move the dropdown overlay into the primary container
    primaryContainer.appendChild(optionsDropdown);
  }
}

// Double way calculation algorithm
function updateCalculations(triggeredByInputId) {
  const foreignCode = state.targetCurrency;
  // rate represents: 1 TWD = X foreignCode
  const rate = state.rates[foreignCode] || 1;
  const feePct = state.handlingFee;
  
  if (state.isTwdToForeign) {
    // Primary Input = TWD, Secondary Input = Foreign Currency
    if (triggeredByInputId === 'input-primary') {
      const twdVal = parseFloat(inputPrimary.value) || 0;
      // Foreign amount = twdVal * rate
      const foreignVal = twdVal * rate;
      inputSecondary.value = formatDecimals(foreignVal, foreignCode);
    } else {
      const foreignVal = parseFloat(inputSecondary.value) || 0;
      // TWD amount = foreignVal / rate
      const twdVal = foreignVal / rate;
      inputPrimary.value = formatDecimals(twdVal, 'TWD');
    }
  } else {
    // Primary Input = Foreign Currency, Secondary Input = TWD
    if (triggeredByInputId === 'input-primary') {
      const foreignVal = parseFloat(inputPrimary.value) || 0;
      // TWD amount = foreignVal / rate
      const twdVal = foreignVal / rate;
      inputSecondary.value = formatDecimals(twdVal, 'TWD');
    } else {
      const twdVal = parseFloat(inputSecondary.value) || 0;
      // Foreign amount = twdVal * rate
      const foreignVal = twdVal * rate;
      inputPrimary.value = formatDecimals(foreignVal, foreignCode);
    }
  }

  // Update receipt details based on active values
  updateReceiptDetails(rate, feePct);
}

// Formatting decimals beautifully per currency standards
function formatDecimals(value, currencyCode) {
  if (value === 0) return '';
  
  // Keep integers for JPY, KRW, IDR, VND (low unit values)
  const integerCurrencies = ['JPY', 'KRW', 'IDR', 'VND', 'PHP'];
  if (integerCurrencies.includes(currencyCode)) {
    return value.toFixed(0);
  }
  
  // Use 4 decimals for extremely high unit rates, 2 otherwise
  if (value < 0.01) {
    return value.toFixed(5);
  }
  return value.toFixed(2);
}

// Dynamic Receipt calculations
function updateReceiptDetails(rate, feePct) {
  const foreignCode = state.targetCurrency;
  const currencyMeta = UNIQUE_CURRENCIES.find(c => c.code === foreignCode) || { flag: '', name: '' };
  
  // Rate reference strings
  // 1 TWD = rate foreign
  // 1 foreign = 1/rate TWD
  const inverseRate = 1 / rate;
  
  detailBaseRate.textContent = `1 TWD = ${formatDecimals(rate, foreignCode)} ${foreignCode}`;
  detailInverseRate.textContent = `1 ${foreignCode} = ${formatDecimals(inverseRate, 'TWD')} TWD`;
  
  // Calculate active twd value to show premium fees
  let activeTwdValue = 0;
  if (state.isTwdToForeign) {
    activeTwdValue = parseFloat(inputPrimary.value) || 0;
  } else {
    activeTwdValue = parseFloat(inputSecondary.value) || 0;
  }
  
  const feeAmount = activeTwdValue * (feePct / 100);
  const finalTwdSettlement = activeTwdValue + feeAmount;
  
  detailPremiumFee.textContent = `+${feePct.toFixed(1)}% (+${feeAmount.toFixed(2)} TWD)`;
  detailTotalSettlement.textContent = `${finalTwdSettlement.toLocaleString('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TWD`;
}

// Generate popular shortcut grid items dynamically
function renderQuickShortcuts() {
  quickGrid.innerHTML = '';
  // Top 6 popular trading foreign currencies
  const shortcuts = ['USD', 'JPY', 'EUR', 'CNY', 'KRW', 'GBP'];
  
  shortcuts.forEach(code => {
    const meta = UNIQUE_CURRENCIES.find(c => c.code === code);
    if (!meta) return;
    
    // Get live exchange rate in terms of: 1 unit foreign = X TWD
    const rawRate = state.rates[code] || meta.defaultRate;
    const twdRateVal = 1 / rawRate;
    
    const card = document.createElement('div');
    card.className = 'quick-card';
    card.id = `quick-${code.toLowerCase()}`;
    card.innerHTML = `
      <div class="quick-info">
        <span class="quick-flag">${meta.flag}</span>
        <span class="quick-code">${code}</span>
      </div>
      <span class="quick-rate">1 ${code} ≈ ${formatDecimals(twdRateVal, 'TWD')} NT$</span>
    `;
    
    card.addEventListener('click', () => {
      selectTargetCurrency(code);
    });
    
    quickGrid.appendChild(card);
  });
}

// Pseudo-random deterministic historical generator
function getHistoricalRates(currencyCode, currentRate) {
  let seed = 0;
  for (let i = 0; i < currencyCode.length; i++) {
    seed += currencyCode.charCodeAt(i);
  }
  
  const points = [];
  const days = 7;
  
  for (let i = 0; i < days; i++) {
    // Generate wave trends based on index and seed
    const phase = seed + i * 2.1;
    const wave = Math.sin(phase) * 0.015 + Math.cos(phase * 0.7) * 0.01;
    // Calculate rate relative to inverse TWD rate (e.g. 1 Foreign = X TWD)
    const baseValue = 1 / currentRate;
    const historicalTwdRate = baseValue * (1 + wave);
    points.push({
      dayOffset: days - 1 - i,
      rate: historicalTwdRate
    });
  }
  
  // Sort from oldest (6 days ago) to newest (0 days ago / today)
  return points.reverse();
}

// HTML5 Canvas chart renderer
function renderTrendChart() {
  const ctx = trendCanvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  
  // Set dimensions properly for high resolution screen rendering
  const width = trendCanvas.parentElement.clientWidth;
  const height = 140;
  
  trendCanvas.width = width * dpr;
  trendCanvas.height = height * dpr;
  trendCanvas.style.width = `${width}px`;
  trendCanvas.style.height = `${height}px`;
  ctx.scale(dpr, dpr);
  
  const foreignCode = state.targetCurrency;
  const currentRate = state.rates[foreignCode] || 1;
  
  // Retrieve 7 days trend data
  const data = getHistoricalRates(foreignCode, currentRate);
  trendDataCache = data; // cache locally
  
  // Identify ranges
  const ratesOnly = data.map(d => d.rate);
  const minRate = Math.min(...ratesOnly) * 0.998;
  const maxRate = Math.max(...ratesOnly) * 1.002;
  const rateRange = maxRate - minRate;
  
  // Calculate date labels
  const dateLabels = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    dateLabels.push(`${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`);
  }
  
  // Drawing coordinates builder
  const paddingX = 40;
  const paddingY = 20;
  const chartWidth = width - paddingX * 2;
  const chartHeight = height - paddingY * 2;
  
  const points = data.map((d, index) => {
    const x = paddingX + (index / 6) * chartWidth;
    const y = paddingY + chartHeight - ((d.rate - minRate) / rateRange) * chartHeight;
    return { x, y, val: d.rate, date: dateLabels[index] };
  });

  // Render Grid lines & labels
  ctx.clearRect(0, 0, width, height);
  
  // Render grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const y = paddingY + (i / 3) * chartHeight;
    ctx.beginPath();
    ctx.moveTo(paddingX, y);
    ctx.lineTo(width - paddingX, y);
    ctx.stroke();
  }
  
  // Draw labels
  ctx.fillStyle = 'var(--text-muted)';
  ctx.font = '10px Outfit';
  ctx.textAlign = 'center';
  points.forEach((p, idx) => {
    if (idx === 0 || idx === 3 || idx === 6) {
      ctx.fillText(p.date, p.x, height - 4);
    }
  });
  
  // Draw min / max indicators at side
  ctx.textAlign = 'right';
  ctx.fillText(formatDecimals(maxRate, 'TWD'), paddingX - 8, paddingY + 3);
  ctx.fillText(formatDecimals(minRate, 'TWD'), paddingX - 8, height - paddingY + 3);
  
  // Draw primary trend line
  const lineGrad = ctx.createLinearGradient(0, 0, width, 0);
  lineGrad.addColorStop(0, '#6366f1');
  lineGrad.addColorStop(0.5, '#a855f7');
  lineGrad.addColorStop(1, '#ec4899');
  
  ctx.beginPath();
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  
  // Smooth Bezier Curve logic
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 0; i < points.length - 1; i++) {
    const xc = (points[i].x + points[i + 1].x) / 2;
    const yc = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
  }
  ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
  ctx.stroke();
  
  // Fill gradient underneath curve
  const areaGrad = ctx.createLinearGradient(0, paddingY, 0, height - paddingY);
  areaGrad.addColorStop(0, 'rgba(139, 92, 246, 0.2)');
  areaGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
  
  ctx.beginPath();
  ctx.fillStyle = areaGrad;
  ctx.moveTo(points[0].x, height - paddingY);
  ctx.lineTo(points[0].x, points[0].y);
  for (let i = 0; i < points.length - 1; i++) {
    const xc = (points[i].x + points[i + 1].x) / 2;
    const yc = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, xc, yc);
  }
  ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
  ctx.lineTo(points[points.length - 1].x, height - paddingY);
  ctx.closePath();
  ctx.fill();
  
  // Canvas Mouse Move Hover Event Listener logic
  let activeHoverPoint = null;
  
  function handleMouseMove(e) {
    const rect = trendCanvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    // Find closest horizontal point
    let closestPt = null;
    let minDist = 35; // hover trigger radius
    
    points.forEach((p, idx) => {
      const dist = Math.abs(p.x - mouseX);
      if (dist < minDist) {
        minDist = dist;
        closestPt = { ...p, index: idx };
      }
    });
    
    if (closestPt !== activeHoverPoint) {
      activeHoverPoint = closestPt;
      drawChartHoverState(points, activeHoverPoint);
    }
  }
  
  function drawChartHoverState(allPts, hoverPt) {
    // Redraw graph baseline
    ctx.clearRect(0, 0, width, height);
    
    // 1. Grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const y = paddingY + (i / 3) * chartHeight;
      ctx.beginPath();
      ctx.moveTo(paddingX, y);
      ctx.lineTo(width - paddingX, y);
      ctx.stroke();
    }
    
    // 2. Date Labels & boundaries text
    ctx.fillStyle = 'var(--text-muted)';
    ctx.font = '10px Outfit';
    ctx.textAlign = 'center';
    allPts.forEach((p, idx) => {
      if (idx === 0 || idx === 3 || idx === 6) {
        ctx.fillText(p.date, p.x, height - 4);
      }
    });
    ctx.textAlign = 'right';
    ctx.fillText(formatDecimals(maxRate, 'TWD'), paddingX - 8, paddingY + 3);
    ctx.fillText(formatDecimals(minRate, 'TWD'), paddingX - 8, height - paddingY + 3);
    
    // 3. Under-curve shading
    ctx.beginPath();
    ctx.fillStyle = areaGrad;
    ctx.moveTo(allPts[0].x, height - paddingY);
    ctx.lineTo(allPts[0].x, allPts[0].y);
    for (let i = 0; i < allPts.length - 1; i++) {
      const xc = (allPts[i].x + allPts[i + 1].x) / 2;
      const yc = (allPts[i].y + allPts[i + 1].y) / 2;
      ctx.quadraticCurveTo(allPts[i].x, allPts[i].y, xc, yc);
    }
    ctx.lineTo(allPts[allPts.length - 1].x, allPts[allPts.length - 1].y);
    ctx.lineTo(allPts[allPts.length - 1].x, height - paddingY);
    ctx.closePath();
    ctx.fill();
    
    // 4. Line graph
    ctx.beginPath();
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 3;
    ctx.moveTo(allPts[0].x, allPts[0].y);
    for (let i = 0; i < allPts.length - 1; i++) {
      const xc = (allPts[i].x + allPts[i + 1].x) / 2;
      const yc = (allPts[i].y + allPts[i + 1].y) / 2;
      ctx.quadraticCurveTo(allPts[i].x, allPts[i].y, xc, yc);
    }
    ctx.lineTo(allPts[allPts.length - 1].x, allPts[allPts.length - 1].y);
    ctx.stroke();
    
    if (hoverPt) {
      // Draw vertical alignment guide
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.setLineDash([4, 4]);
      ctx.moveTo(hoverPt.x, paddingY);
      ctx.lineTo(hoverPt.x, height - paddingY);
      ctx.stroke();
      ctx.setLineDash([]); // clear
      
      // Draw outer glowing bubble on vertex
      ctx.beginPath();
      ctx.arc(hoverPt.x, hoverPt.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(139, 92, 246, 0.35)';
      ctx.fill();
      
      // Draw inner core white dot
      ctx.beginPath();
      ctx.arc(hoverPt.x, hoverPt.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      
      // Update HTML absolute Tooltip Overlay
      chartTooltip.style.opacity = '1';
      chartTooltip.textContent = `${hoverPt.date}: 1 ${foreignCode} = ${formatDecimals(hoverPt.val, 'TWD')} TWD`;
    } else {
      chartTooltip.style.opacity = '0';
    }
  }
  
  // Bind listeners
  trendCanvas.removeEventListener('mousemove', handleMouseMove);
  trendCanvas.addEventListener('mousemove', handleMouseMove);
  trendCanvas.addEventListener('mouseleave', () => {
    drawChartHoverState(points, null);
  });
}

// Bind resize handler to keep Canvas responsive
window.addEventListener('resize', () => {
  renderTrendChart();
});

// Register Service Worker for PWA (offline and installation capabilities)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js')
      .then(reg => console.log('ServiceWorker registered successfully', reg.scope))
      .catch(err => console.warn('ServiceWorker registration failed', err));
  });
}

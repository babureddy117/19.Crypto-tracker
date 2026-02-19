// State Management
const state = {
    coins: [],
    filteredCoins: [],
    favorites: JSON.parse(localStorage.getItem('cryptoFavorites')) || [],
    currency: 'usd',
    currentFilter: 'all',
    searchQuery: '',
    sortBy: 'market_cap_desc',
    refreshInterval: null,
    countdownInterval: null,
    countdown: 30,
    previousPrices: {}
};

// Currency Symbols
const currencySymbols = {
    usd: '$',
    eur: '€',
    inr: '₹'
};

// DOM Elements
const elements = {
    cryptoGrid: document.getElementById('cryptoGrid'),
    loadingSpinner: document.getElementById('loadingSpinner'),
    errorMessage: document.getElementById('errorMessage'),
    errorText: document.getElementById('errorText'),
    retryBtn: document.getElementById('retryBtn'),
    searchInput: document.getElementById('searchInput'),
    currencySelect: document.getElementById('currencySelect'),
    sortSelect: document.getElementById('sortSelect'),
    themeToggle: document.getElementById('themeToggle'),
    filterBtns: document.querySelectorAll('.filter-btn'),
    totalMarketCap: document.getElementById('totalMarketCap'),
    totalVolume: document.getElementById('totalVolume'),
    btcDominance: document.getElementById('btcDominance'),
    lastUpdated: document.getElementById('lastUpdated'),
    countdown: document.getElementById('countdown'),
    refreshIndicator: document.getElementById('refreshIndicator')
};

// Initialize App
async function init() {
    loadTheme();
    setupEventListeners();
    await fetchCryptoData();
    startAutoRefresh();
}

// Fetch Crypto Data
async function fetchCryptoData() {
    try {
        showLoading();
        hideError();

        const response = await fetch(
            `https://api.coingecko.com/api/v3/coins/markets?vs_currency=${state.currency}&order=market_cap_desc&per_page=50&page=1&sparkline=true&price_change_percentage=24h`
        );

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const data = await response.json();
        
        // Store previous prices for animation
        state.coins.forEach(coin => {
            state.previousPrices[coin.id] = coin.current_price;
        });

        state.coins = data;
        updateStats();
        applyFiltersAndSort();
        hideLoading();
        updateLastUpdated();
        
    } catch (error) {
        console.error('Error fetching crypto data:', error);
        showError(error.message);
        hideLoading();
    }
}

// Update Stats Bar
function updateStats() {
    const totalMarketCap = state.coins.reduce((sum, coin) => sum + (coin.market_cap || 0), 0);
    const totalVolume = state.coins.reduce((sum, coin) => sum + (coin.total_volume || 0), 0);
    const btcCoin = state.coins.find(coin => coin.id === 'bitcoin');
    const btcDominance = btcCoin ? (btcCoin.market_cap / totalMarketCap * 100).toFixed(2) : 0;

    elements.totalMarketCap.textContent = formatCurrency(totalMarketCap);
    elements.totalVolume.textContent = formatCurrency(totalVolume);
    elements.btcDominance.textContent = `${btcDominance}%`;
}

// Apply Filters and Sort
function applyFiltersAndSort() {
    let filtered = [...state.coins];

    // Apply search filter
    if (state.searchQuery) {
        filtered = filtered.filter(coin =>
            coin.name.toLowerCase().includes(state.searchQuery.toLowerCase()) ||
            coin.symbol.toLowerCase().includes(state.searchQuery.toLowerCase())
        );
    }

    // Apply favorites filter
    if (state.currentFilter === 'favorites') {
        filtered = filtered.filter(coin => state.favorites.includes(coin.id));
    }

    // Apply sorting
    filtered.sort((a, b) => {
        switch (state.sortBy) {
            case 'market_cap_desc':
                return b.market_cap - a.market_cap;
            case 'market_cap_asc':
                return a.market_cap - b.market_cap;
            case 'price_desc':
                return b.current_price - a.current_price;
            case 'price_asc':
                return a.current_price - b.current_price;
            case 'change_desc':
                return b.price_change_percentage_24h - a.price_change_percentage_24h;
            case 'change_asc':
                return a.price_change_percentage_24h - b.price_change_percentage_24h;
            default:
                return 0;
        }
    });

    state.filteredCoins = filtered;
    renderCryptoCards();
}

// Render Crypto Cards
function renderCryptoCards() {
    if (state.filteredCoins.length === 0) {
        elements.cryptoGrid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 3rem; color: var(--text-secondary);">
                <p style="font-size: 1.2rem;">No cryptocurrencies found</p>
            </div>
        `;
        return;
    }

    elements.cryptoGrid.innerHTML = state.filteredCoins.map(coin => {
        const isFavorite = state.favorites.includes(coin.id);
        const priceChange = coin.price_change_percentage_24h || 0;
        const isPositive = priceChange >= 0;
        const hasChanged = state.previousPrices[coin.id] && state.previousPrices[coin.id] !== coin.current_price;

        return `
            <div class="crypto-card" data-coin-id="${coin.id}">
                <div class="crypto-header">
                    <div class="crypto-info">
                        <img src="${coin.image}" alt="${coin.name}" class="crypto-logo">
                        <div class="crypto-name">
                            <h3>${coin.name}</h3>
                            <span class="crypto-symbol">${coin.symbol}</span>
                        </div>
                    </div>
                    <button class="favorite-btn" data-coin-id="${coin.id}">
                        ${isFavorite ? '⭐' : '☆'}
                    </button>
                </div>
                
                <div class="crypto-price ${hasChanged ? 'price-animate' : ''}">
                    ${formatCurrency(coin.current_price)}
                </div>
                
                <div class="price-change ${isPositive ? 'positive' : 'negative'}">
                    <span>${isPositive ? '▲' : '▼'}</span>
                    <span>${Math.abs(priceChange).toFixed(2)}%</span>
                </div>
                
                <div class="crypto-details">
                    <div class="detail-item">
                        <span class="detail-label">Market Cap</span>
                        <span class="detail-value">${formatCurrency(coin.market_cap)}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">24h Volume</span>
                        <span class="detail-value">${formatCurrency(coin.total_volume)}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">Circulating Supply</span>
                        <span class="detail-value">${formatNumber(coin.circulating_supply)}</span>
                    </div>
                    <div class="detail-item">
                        <span class="detail-label">24h High</span>
                        <span class="detail-value">${formatCurrency(coin.high_24h)}</span>
                    </div>
                </div>
                
                ${coin.sparkline_in_7d ? renderSparkline(coin.sparkline_in_7d.price, isPositive) : ''}
            </div>
        `;
    }).join('');

    // Add event listeners to favorite buttons
    document.querySelectorAll('.favorite-btn').forEach(btn => {
        btn.addEventListener('click', toggleFavorite);
    });
}

// Render Sparkline
function renderSparkline(prices, isPositive) {
    const max = Math.max(...prices);
    const min = Math.min(...prices);
    const range = max - min;
    const width = 100;
    const height = 50;
    
    const points = prices.map((price, index) => {
        const x = (index / (prices.length - 1)) * width;
        const y = height - ((price - min) / range) * height;
        return `${x},${y}`;
    }).join(' ');

    const color = isPositive ? '#10b981' : '#ef4444';
    
    return `
        <div class="sparkline">
            <svg width="100%" height="50" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
                <polyline
                    fill="none"
                    stroke="${color}"
                    stroke-width="2"
                    points="${points}"
                />
            </svg>
        </div>
    `;
}

// Toggle Favorite
function toggleFavorite(e) {
    const coinId = e.target.dataset.coinId;
    const index = state.favorites.indexOf(coinId);
    
    if (index > -1) {
        state.favorites.splice(index, 1);
    } else {
        state.favorites.push(coinId);
    }
    
    localStorage.setItem('cryptoFavorites', JSON.stringify(state.favorites));
    applyFiltersAndSort();
}

// Format Currency
function formatCurrency(value) {
    if (!value) return `${currencySymbols[state.currency]}0`;
    
    const symbol = currencySymbols[state.currency];
    
    if (value >= 1e12) {
        return `${symbol}${(value / 1e12).toFixed(2)}T`;
    } else if (value >= 1e9) {
        return `${symbol}${(value / 1e9).toFixed(2)}B`;
    } else if (value >= 1e6) {
        return `${symbol}${(value / 1e6).toFixed(2)}M`;
    } else if (value >= 1000) {
        return `${symbol}${(value / 1000).toFixed(2)}K`;
    } else if (value >= 1) {
        return `${symbol}${value.toFixed(2)}`;
    } else {
        return `${symbol}${value.toFixed(6)}`;
    }
}

// Format Number
function formatNumber(value) {
    if (!value) return '0';
    
    if (value >= 1e9) {
        return `${(value / 1e9).toFixed(2)}B`;
    } else if (value >= 1e6) {
        return `${(value / 1e6).toFixed(2)}M`;
    } else if (value >= 1000) {
        return `${(value / 1000).toFixed(2)}K`;
    } else {
        return value.toFixed(0);
    }
}

// Auto Refresh
function startAutoRefresh() {
    // Clear existing intervals
    if (state.refreshInterval) clearInterval(state.refreshInterval);
    if (state.countdownInterval) clearInterval(state.countdownInterval);
    
    // Reset countdown
    state.countdown = 30;
    elements.countdown.textContent = state.countdown;
    
    // Countdown timer
    state.countdownInterval = setInterval(() => {
        state.countdown--;
        elements.countdown.textContent = state.countdown;
        
        if (state.countdown <= 0) {
            state.countdown = 30;
        }
    }, 1000);
    
    // Refresh data every 30 seconds
    state.refreshInterval = setInterval(() => {
        fetchCryptoData();
    }, 30000);
}

// Update Last Updated Time
function updateLastUpdated() {
    const now = new Date();
    const timeString = now.toLocaleTimeString();
    elements.lastUpdated.textContent = timeString;
}

// Theme Toggle
function toggleTheme() {
    document.body.classList.toggle('light-mode');
    const isLight = document.body.classList.contains('light-mode');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    elements.themeToggle.querySelector('.theme-icon').textContent = isLight ? '☀️' : '🌙';
}

function loadTheme() {
    const theme = localStorage.getItem('theme');
    if (theme === 'light') {
        document.body.classList.add('light-mode');
        elements.themeToggle.querySelector('.theme-icon').textContent = '☀️';
    }
}

// Show/Hide Loading
function showLoading() {
    elements.loadingSpinner.classList.add('active');
    elements.cryptoGrid.style.display = 'none';
}

function hideLoading() {
    elements.loadingSpinner.classList.remove('active');
    elements.cryptoGrid.style.display = 'grid';
}

// Show/Hide Error
function showError(message) {
    elements.errorMessage.classList.add('active');
    elements.errorText.textContent = message || 'Failed to fetch cryptocurrency data. Please try again.';
    elements.cryptoGrid.style.display = 'none';
    elements.refreshIndicator.style.display = 'none';
}

function hideError() {
    elements.errorMessage.classList.remove('active');
    elements.refreshIndicator.style.display = 'flex';
}

// Event Listeners
function setupEventListeners() {
    // Search
    elements.searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        applyFiltersAndSort();
    });

    // Currency Change
    elements.currencySelect.addEventListener('change', (e) => {
        state.currency = e.target.value;
        fetchCryptoData();
    });

    // Sort Change
    elements.sortSelect.addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        applyFiltersAndSort();
    });

    // Filter Buttons
    elements.filterBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            elements.filterBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            state.currentFilter = e.target.dataset.filter;
            applyFiltersAndSort();
        });
    });

    // Theme Toggle
    elements.themeToggle.addEventListener('click', toggleTheme);

    // Retry Button
    elements.retryBtn.addEventListener('click', () => {
        fetchCryptoData();
        startAutoRefresh();
    });
}

// Initialize on page load
init();

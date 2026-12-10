// Select HTML elements
const cityInput = document.getElementById('city-input');
const searchBtn = document.getElementById('search-btn');
const locationBtn = document.getElementById('location-btn');
const themeToggle = document.getElementById('theme-toggle');
const weatherCard = document.getElementById('weather-card');
const hourlyContainer = document.getElementById('hourly-container');
const forecastContainer = document.getElementById('forecast-container');
const weatherTips = document.getElementById('weather-tips');
const errorMessage = document.getElementById('error-message');
const loading = document.getElementById('loading');
const recentSearchesContainer = document.getElementById('recent-searches');

const cityNameEl = document.getElementById('city-name');
const temperatureEl = document.getElementById('temperature');
const descriptionEl = document.getElementById('description');
const humidityEl = document.getElementById('humidity');
const windEl = document.getElementById('wind');
const sunriseEl = document.getElementById('sunrise');
const sunsetEl = document.getElementById('sunset');
const moonPhaseEl = document.getElementById('moon-phase');
const precipitationEl = document.getElementById('precipitation');
const airQualityEl = document.getElementById('air-quality');
const visibilityEl = document.getElementById('visibility');
const tipsTextEl = document.getElementById('tips-text');
const forecastGrid = document.getElementById('forecast-grid');
const hourlyScroll = document.getElementById('hourly-scroll');

const celsiusBtn = document.getElementById('celsius-btn');
const fahrenheitBtn = document.getElementById('fahrenheit-btn');

// State
let currentTemp = 0;
let currentUnit = 'C';
let autoRefreshInterval = null;

// Event Listeners
searchBtn.addEventListener('click', () => handleSearch(cityInput.value.trim()));
cityInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSearch(cityInput.value.trim());
});

locationBtn.addEventListener('click', getLocationWeather);
themeToggle.addEventListener('click', toggleTheme);
celsiusBtn.addEventListener('click', () => setUnit('C'));
fahrenheitBtn.addEventListener('click', () => setUnit('F'));

// Initialize App
loadRecentSearches();
loadTheme();

// --- THEME TOGGLE ---
function toggleTheme() {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    themeToggle.textContent = isDark ? '☀️' : '🌙';
    localStorage.setItem('darkMode', isDark);
}

function loadTheme() {
    const isDark = localStorage.getItem('darkMode') === 'true';
    if (isDark) {
        document.body.classList.add('dark-mode');
        themeToggle.textContent = '☀️';
    }
}

// --- SEARCH HANDLER ---
function handleSearch(city) {
    if (!city) {
        errorMessage.textContent = 'Please enter a city name.';
        return;
    }
    errorMessage.textContent = '';
    clearAutoRefresh();
    weatherCard.style.display = 'none';
    hourlyContainer.style.display = 'none';
    forecastContainer.style.display = 'none';
    weatherTips.style.display = 'none';
    loading.style.display = 'block';

    fetchWeatherByCity(city);
}

async function fetchWeatherByCity(city) {
    try {
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${city}&count=1&language=en&format=json`;
        const geoResponse = await fetch(geoUrl);
        const geoData = await geoResponse.json();

        if (!geoData.results || geoData.results.length === 0) {
            throw new Error('City not found. Please check the spelling (e.g., try "Tirupati").');
        }

        const { name, latitude, longitude, country } = geoData.results[0];
        
        // Fetch and display all weather data
        await fetchAndDisplayWeather(latitude, longitude, name, country);
        
        saveRecentSearch(name);
        setupAutoRefresh(latitude, longitude);
        
    } catch (error) {
        errorMessage.textContent = error.message || 'An error occurred. Please try again.';
    } finally {
        loading.style.display = 'none';
    }
}

// --- CORE WEATHER FETCHING (WITH SAFETY CHECKS) ---
async function fetchAndDisplayWeather(lat, lon, locationName, countryCode) {
    try {
        const [weatherData, airQualityData] = await Promise.all([
            fetchWeatherData(lat, lon),
            fetchAirQuality(lat, lon)
        ]);

        // CRITICAL FIX: Check if the API returned valid weather data
        if (!weatherData || !weatherData.current_weather) {
            throw new Error('Weather data is currently unavailable for this location.');
        }

        displayWeather(weatherData, locationName, countryCode);
        displayFeatures(weatherData, airQualityData);
        displayHourlyForecast(weatherData);
        displayForecast(weatherData);
        displayWeatherTips(weatherData);
        createWeatherAnimation(weatherData.current_weather.weathercode);
    } catch (error) {
        throw error; // Pass error up to the main handler
    }
}

async function fetchWeatherData(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=temperature_2m,weathercode,precipitation_probability&daily=weathercode,temperature_2m_max,temperature_2m_min,sunrise,sunset,moon_phase&timezone=auto`;
    
    const response = await fetch(url);
    const data = await response.json();
    
    // Check if Open-Meteo returned an API error
    if (data.error) {
        throw new Error(data.reason || "Unable to fetch weather data.");
    }
    
    return data;
}

async function fetchAirQuality(lat, lon) {
    try {
        const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=pm10,pm2_5`;
        const response = await fetch(url);
        const data = await response.json();
        if (data.error) return null;
        return data;
    } catch (error) {
        return null;
    }
}

// --- DISPLAY FUNCTIONS ---
function displayWeather(data, locationName, countryCode) {
    const current = data.current_weather;
    currentTemp = current.temperature;
    
    cityNameEl.textContent = `${locationName}${countryCode ? ', ' + countryCode : ''}`;
    updateTemperatureDisplay();
    
    const weatherInfo = getWeatherInfo(current.weathercode);
    descriptionEl.textContent = weatherInfo.description;
    document.getElementById('weather-icon').textContent = weatherInfo.icon;
    
    humidityEl.textContent = 'N/A'; // Open-Meteo free tier doesn't give current humidity directly
    windEl.textContent = `${current.windspeed} km/h`;

    updateBackground(current.weathercode);
    weatherCard.style.display = 'block';
    cityInput.value = '';
}

function displayFeatures(weatherData, airQualityData) {
    // 1. Sunrise & Sunset
    if (weatherData.daily && weatherData.daily.sunrise) {
        const sunrise = new Date(weatherData.daily.sunrise[0]);
        const sunset = new Date(weatherData.daily.sunset[0]);
        sunriseEl.textContent = sunrise.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        sunsetEl.textContent = sunset.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    }

    // 2. Moon Phase
    if (weatherData.daily && weatherData.daily.moonphase) {
        const moonPhase = weatherData.daily.moonphase[0];
        const moonPhases = ['🌑 New Moon', ' Waxing Crescent', '🌓 First Quarter', '🌔 Waxing Gibbous', 
                           '🌕 Full Moon', '🌖 Waning Gibbous', '🌗 Last Quarter', '🌘 Waning Crescent'];
        const index = Math.floor((moonPhase / 29.53) * 8) % 8;
        moonPhaseEl.textContent = moonPhases[index];
    }

    // 3. Precipitation (Rain Chance)
    if (weatherData.hourly && weatherData.hourly.precipitation_probability) {
        const currentHour = new Date().getHours();
        const precipChance = weatherData.hourly.precipitation_probability[currentHour] || 0;
        precipitationEl.textContent = `${precipChance}%`;
    }

    // 4. Air Quality
    if (airQualityData && airQualityData.current) {
        const pm25 = airQualityData.current.pm2_5 || 0;
        let aqiLevel = 'Good';
        let aqiColor = '#38ef7d';
        
        if (pm25 > 35) { aqiLevel = 'Moderate'; aqiColor = '#f9ca24'; }
        if (pm25 > 55) { aqiLevel = 'Unhealthy'; aqiColor = '#f0932b'; }
        if (pm25 > 150) { aqiLevel = 'Very Unhealthy'; aqiColor = '#eb4d4b'; }
        
        airQualityEl.textContent = aqiLevel;
        airQualityEl.style.color = aqiColor;
    } else {
        airQualityEl.textContent = 'N/A';
        airQualityEl.style.color = '#fff';
    }

    // 5. Visibility (Simulated based on weather code)
    const currentCode = weatherData.current_weather.weathercode;
    let visibility = '10';
    if (currentCode >= 45 && currentCode <= 48) visibility = '1';
    else if (currentCode >= 51 && currentCode <= 67) visibility = '5';
    else if (currentCode >= 71 && currentCode <= 86) visibility = '3';
    visibilityEl.textContent = `${visibility} km`;
}

function displayWeatherTips(data) {
    const current = data.current_weather;
    const temp = current.temperature;
    const code = current.weathercode;
    const hour = new Date().getHours();
    
    let tips = [];
    
    if (temp > 30) tips.push("🥵 It's very hot! Stay hydrated and avoid direct sunlight.");
    else if (temp > 25) tips.push("️ Warm weather! Perfect for outdoor activities.");
    else if (temp > 15) tips.push("😊 Pleasant temperature! Great day to go out.");
    else if (temp > 5) tips.push("🧥 Cool weather. Wear a light jacket.");
    else tips.push("❄️ It's cold! Bundle up and stay warm.");
    
    if (code >= 51 && code <= 67) tips.push("☂️ Rain expected! Don't forget your umbrella.");
    if (code >= 71 && code <= 86) tips.push("️ Snow alert! Drive carefully if going out.");
    if (code >= 95) tips.push("⛈️ Thunderstorm warning! Stay indoors if possible.");
    if (code >= 45 && code <= 48) tips.push("🌫️ Foggy conditions. Use headlights if driving.");
    
    if (hour >= 6 && hour < 12) tips.push("🌅 Good morning! Start your day right!");
    else if (hour >= 12 && hour < 17) tips.push("☀️ Afternoon heat! Take breaks if outside.");
    else if (hour >= 17 && hour < 21) tips.push("🌆 Evening time! Perfect for a walk.");
    else tips.push("🌙 Night time! Rest well for tomorrow.");
    
    tipsTextEl.textContent = tips.join(' | ');
    weatherTips.style.display = 'block';
}

function createWeatherAnimation(code) {
    const existingAnimation = document.querySelector('.weather-animation');
    if (existingAnimation) existingAnimation.remove();
    
    const animationContainer = document.createElement('div');
    animationContainer.className = 'weather-animation';
    
    if (code >= 51 && code <= 67) {
        for (let i = 0; i < 50; i++) {
            const drop = document.createElement('div');
            drop.className = 'rain-drop';
            drop.style.left = Math.random() * 100 + '%';
            drop.style.animationDuration = (Math.random() * 1 + 0.5) + 's';
            drop.style.animationDelay = Math.random() * 2 + 's';
            animationContainer.appendChild(drop);
        }
    }
    
    if (code >= 71 && code <= 86) {
        const snowflakes = ['❄️', '❅', '❆', '•'];
        for (let i = 0; i < 30; i++) {
            const flake = document.createElement('div');
            flake.className = 'snowflake';
            flake.textContent = snowflakes[Math.floor(Math.random() * snowflakes.length)];
            flake.style.left = Math.random() * 100 + '%';
            flake.style.fontSize = (Math.random() * 10 + 10) + 'px';
            flake.style.animationDuration = (Math.random() * 5 + 5) + 's';
            flake.style.animationDelay = Math.random() * 5 + 's';
            animationContainer.appendChild(flake);
        }
    }
    
    if (code === 0 || code === 1) {
        const rays = document.createElement('div');
        rays.className = 'sun-rays';
        animationContainer.appendChild(rays);
    }
    
    document.body.appendChild(animationContainer);
}

function displayHourlyForecast(data) {
    hourlyScroll.innerHTML = '';
    if (!data.hourly || !data.hourly.time) return;

    const hourly = data.hourly;
    const currentHour = new Date().getHours();

    for (let i = currentHour; i < currentHour + 24; i++) {
        if (!hourly.time[i]) break;
        
        const time = new Date(hourly.time[i]);
        const timeStr = time.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true });
        const temp = hourly.temperature_2m[i];
        const code = hourly.weathercode ? hourly.weathercode[i] : 0;
        const info = getWeatherInfo(code);
        
        const tempDisplay = currentUnit === 'C' ? Math.round(temp) : Math.round((temp * 9/5) + 32);

        const item = document.createElement('div');
        item.className = 'hourly-item';
        item.innerHTML = `
            <div class="hourly-time">${i === currentHour ? 'Now' : timeStr}</div>
            <div class="hourly-icon">${info.icon}</div>
            <div class="hourly-temp">${tempDisplay}°</div>
        `;
        hourlyScroll.appendChild(item);
    }
    hourlyContainer.style.display = 'block';
}

function displayForecast(data) {
    forecastGrid.innerHTML = '';
    if (!data.daily || !data.daily.time) return;

    const daily = data.daily;
    
    for (let i = 1; i <= 5; i++) {
        if (!daily.time[i]) break;
        const date = new Date(daily.time[i]);
        const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
        const maxTemp = daily.temperature_2m_max[i];
        const minTemp = daily.temperature_2m_min[i];
        const weatherCode = daily.weathercode[i];
        const weatherInfo = getWeatherInfo(weatherCode);
        
        const maxDisplay = currentUnit === 'C' ? Math.round(maxTemp) : Math.round((maxTemp * 9/5) + 32);
        const minDisplay = currentUnit === 'C' ? Math.round(minTemp) : Math.round((minTemp * 9/5) + 32);
        
        const item = document.createElement('div');
        item.className = 'forecast-item';
        item.innerHTML = `
            <div class="forecast-day">${dayName}</div>
            <div class="forecast-icon">${weatherInfo.icon}</div>
            <div class="forecast-temp">${maxDisplay}°</div>
            <div class="forecast-desc">${weatherInfo.description}</div>
            <div style="font-size: 0.85rem; color: rgba(255,255,255,0.7);">Low: ${minDisplay}°</div>
        `;
        forecastGrid.appendChild(item);
    }
    forecastContainer.style.display = 'block';
}

// --- UNIT TOGGLE ---
function setUnit(unit) {
    if (currentUnit === unit) return;
    currentUnit = unit;
    
    if (unit === 'C') {
        celsiusBtn.classList.add('active');
        fahrenheitBtn.classList.remove('active');
    } else {
        fahrenheitBtn.classList.add('active');
        celsiusBtn.classList.remove('active');
    }
    updateTemperatureDisplay();
}

function updateTemperatureDisplay() {
    if (currentUnit === 'C') {
        temperatureEl.textContent = `${Math.round(currentTemp)}°C`;
    } else {
        const fahrenheit = (currentTemp * 9/5) + 32;
        temperatureEl.textContent = `${Math.round(fahrenheit)}°F`;
    }
}

// --- GEOLOCATION ---
function getLocationWeather() {
    if (navigator.geolocation) {
        loading.style.display = 'block';
        errorMessage.textContent = '';
        
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const lat = position.coords.latitude;
                const lon = position.coords.longitude;
                try {
                    await fetchAndDisplayWeather(lat, lon, 'Your Location', '');
                    setupAutoRefresh(lat, lon);
                } catch (error) {
                    errorMessage.textContent = error.message || 'Unable to fetch weather.';
                } finally {
                    loading.style.display = 'none';
                }
            },
            () => {
                loading.style.display = 'none';
                errorMessage.textContent = 'Location access denied.';
            }
        );
    } else {
        errorMessage.textContent = 'Geolocation not supported.';
    }
}

// --- RECENT SEARCHES ---
function saveRecentSearch(city) {
    let searches = JSON.parse(localStorage.getItem('recentSearches')) || [];
    searches = searches.filter(s => s.toLowerCase() !== city.toLowerCase());
    searches.unshift(city);
    if (searches.length > 4) searches.pop();
    localStorage.setItem('recentSearches', JSON.stringify(searches));
    loadRecentSearches();
}

function loadRecentSearches() {
    const searches = JSON.parse(localStorage.getItem('recentSearches')) || [];
    recentSearchesContainer.innerHTML = '';
    
    searches.forEach(city => {
        const tag = document.createElement('span');
        tag.className = 'recent-tag';
        tag.textContent = city;
        tag.addEventListener('click', () => handleSearch(city));
        recentSearchesContainer.appendChild(tag);
    });
}

// --- AUTO REFRESH ---
function setupAutoRefresh(lat, lon) {
    clearAutoRefresh();
    autoRefreshInterval = setInterval(() => {
        fetchAndDisplayWeather(lat, lon, cityNameEl.textContent.split(',')[0], '');
    }, 600000); // 10 minutes
}

function clearAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
        autoRefreshInterval = null;
    }
}

// --- HELPERS ---
function getWeatherInfo(code) {
    const weatherData = {
        0: { description: 'Clear sky', icon: '☀️' },
        1: { description: 'Mainly clear', icon: '🌤️' },
        2: { description: 'Partly cloudy', icon: '' },
        3: { description: 'Overcast', icon: '☁️' },
        45: { description: 'Foggy', icon: '🌫️' },
        48: { description: 'Rime fog', icon: '🌫️' },
        51: { description: 'Light drizzle', icon: '🌦️' },
        53: { description: 'Moderate drizzle', icon: '🌦️' },
        55: { description: 'Dense drizzle', icon: '🌧️' },
        61: { description: 'Slight rain', icon: '🌦️' },
        63: { description: 'Moderate rain', icon: '🌧️' },
        65: { description: 'Heavy rain', icon: '️' },
        71: { description: 'Slight snow', icon: '🌨️' },
        73: { description: 'Moderate snow', icon: '🌨️' },
        75: { description: 'Heavy snow', icon: '❄️' },
        95: { description: 'Thunderstorm', icon: '⛈️' },
        96: { description: 'Thunderstorm w/ hail', icon: '⛈️' },
        99: { description: 'Thunderstorm w/ heavy hail', icon: '⛈️' }
    };
    return weatherData[code] || { description: 'Unknown', icon: '❓' };
}

function updateBackground(code) {
    const body = document.body;
    body.classList.remove('clear-sky', 'cloudy', 'rain', 'snow', 'thunderstorm', 'fog', 'default');
    
    if (code === 0 || code === 1) body.classList.add('clear-sky');
    else if (code >= 2 && code <= 3) body.classList.add('cloudy');
    else if (code >= 45 && code <= 48) body.classList.add('fog');
    else if (code >= 51 && code <= 67) body.classList.add('rain');
    else if (code >= 71 && code <= 86) body.classList.add('snow');
    else if (code >= 95 && code <= 99) body.classList.add('thunderstorm');
    else body.classList.add('default');
}
/**
 * api.js — FarmStock API Client
 * All backend calls, with demo data fallback if backend is offline.
 */

const BASE = '/api'

async function callApi(path, method = 'GET', body = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  }
  if (body) opts.body = JSON.stringify(body)
  const res = await fetch(BASE + path, opts)
  if (!res.ok) throw new Error(`API error ${res.status}`)
  return res.json()
}

// ── Price Prediction ────────────────────────────────────────────
export async function predictPrice(data) {
  try {
    return await callApi('/predict', 'POST', data)
  } catch {
    // Demo fallback - generate realistic prediction based on crop type
    const cropBasePrices = {
      'Tomato': 25, 'Onion': 18, 'Potato': 15, 'Wheat': 28, 'Rice': 32,
      'Maize': 22, 'Brinjal': 20, 'Cabbage': 18, 'Cauliflower': 22,
      'Banana': 12, 'Mango': 45, 'Green Chilli': 35, 'Garlic': 80,
      'Turmeric': 120, 'Carrot': 25
    }
    const basePrice = cropBasePrices[data.commodity] || 25
    const change = (Math.random() - 0.4) * 20
    const predicted = Math.max(5, basePrice + change)
    return {
      commodity: data.commodity,
      market: data.market,
      date: data.date || new Date().toISOString().split('T')[0],
      current_price_kg: data.current_price || 0,
      predicted_price_kg: +predicted.toFixed(2),
      predicted_price_quintal: +(predicted * 100).toFixed(2),
      unit: 'Rs/kg',
      confidence: 78.5,
      change_pct: data.current_price ? +((predicted - data.current_price) / data.current_price * 100).toFixed(2) : 0,
      recommendation: data.current_price ? (change > 5 ? 'HOLD — prices rising' : change < -5 ? 'SELL NOW — prices falling' : 'NEUTRAL — stable market') : 'NEUTRAL — no reference price',
      model_used: 'XGBoostRegressor [DEMO]',
      mae_kg: 3.42,
      _demo: true
    }
  }
}

// ── Forecast ────────────────────────────────────────────────────
export async function forecastPrices(data) {
  try {
    return await callApi('/forecast', 'POST', data)
  } catch {
    const days = []
    const horizon = data.horizon_days
    const currentPrice = data.current_price || 25
    
    // Crop category for wave parameters
    const vegetableCrops = ['Tomato','Onion','Potato','Brinjal','Cabbage','Cauliflower','Green Chilli','Carrot']
    const grainCrops = ['Wheat','Rice','Maize','Jowar','Bajra']
    const fruitCrops = ['Banana','Mango','Apple','Grapes']
    
    const isVegetable = vegetableCrops.includes(data.commodity)
    const isGrain = grainCrops.includes(data.commodity)
    const isFruit = fruitCrops.includes(data.commodity)
    
    // Higher amplitude for visible zig-zag
    const waveAmp = isVegetable ? 0.25 : (isGrain ? 0.12 : 0.18)
    const wavePeriod = isVegetable ? 10 : 14
    
    // Market hash for variation
    const marketHash = (data.market || '').split('').reduce((a,c) => a + c.charCodeAt(0), 0) % 20
    const marketFactor = 0.85 + (marketHash / 100)
    
    for (let i = 1; i <= horizon; i++) {
      // Multiple overlapping waves for zig-zag pattern
      const primary = waveAmp * Math.sin(2 * Math.PI * i / wavePeriod)
      const secondary = (waveAmp * 0.5) * Math.sin(2 * Math.PI * i / (wavePeriod * 1.5) + 0.8)
      const tertiary = (waveAmp * 0.3) * Math.sin(2 * Math.PI * i / 28 + 1.5)
      const marketCycle = (waveAmp * 0.2) * Math.sin(2 * Math.PI * i / 7 + marketHash)
      
      let signal = 1.0 + primary + secondary + tertiary + marketCycle
      signal *= marketFactor
      
      // Clamp to reasonable range
      signal = Math.max(0.7, Math.min(1.4, signal))
      
      const price = Math.max(5, currentPrice * signal)
      const chg = ((price - currentPrice) / currentPrice) * 100
      const d = new Date(); d.setDate(d.getDate() + i)
      days.push({
        day: i,
        date: d.toISOString().split('T')[0],
        predicted_price_kg: +price.toFixed(2),
        predicted_price_quintal: +(price * 100).toFixed(2),
        change_from_today: +chg.toFixed(2),
        recommendation: chg < -5 ? 'SELL' : chg > 5 ? 'HOLD' : 'NEUTRAL'
      })
    }
    const prices    = days.map(d => d.predicted_price_kg)
    const bestIdx   = prices.indexOf(Math.max(...prices))
    let   worstIdx  = prices.indexOf(Math.min(...prices))
    // Guarantee distinct
    if (bestIdx === worstIdx) worstIdx = (bestIdx + Math.floor(horizon / 2)) % horizon
    const best  = days[bestIdx]
    const worst = days[worstIdx]
    return {
      commodity: data.commodity, market: data.market,
      current_price: data.current_price, horizon_days: data.horizon_days,
      forecast: days,
      summary: {
        min_price_kg:          +Math.min(...prices).toFixed(2),
        max_price_kg:          +Math.max(...prices).toFixed(2),
        avg_price_kg:          +(prices.reduce((a,b)=>a+b,0)/prices.length).toFixed(2),
        best_sell_date:        best.date,
        best_sell_price_kg:    best.predicted_price_kg,
        worst_sell_date:       worst.date,
        worst_sell_price_kg:   worst.predicted_price_kg,
        potential_gain_pct:    best.change_from_today,
      },
      _demo: true
    }
  }
}

// ── Crop Health ─────────────────────────────────────────────────
export async function checkCropHealth(data) {
  return await callApi('/crop-health', 'POST', data)
}

// ── Crops & Markets list ────────────────────────────────────────
export async function getCrops() {
  try {
    return await callApi('/crops')
  } catch {
    return { crops: ['Tomato','Onion','Potato','Wheat','Rice','Banana','Brinjal','Maize','Green Chilli','Cauliflower','Cabbage','Carrot','Mango','Garlic','Turmeric'], total: 15, _demo: true }
  }
}

export async function getStates() {
  try {
    return await callApi('/states')
  } catch {
    return {
      states: ['Tamil Nadu','Maharashtra','Karnataka','Uttar Pradesh','Punjab','Gujarat','Rajasthan','West Bengal','Madhya Pradesh','Andhra Pradesh','Telangana','Kerala','Haryana','Bihar'],
      total: 14, _demo: true
    }
  }
}

export async function getMarketsByState(state) {
  try {
    return await callApi(`/markets-by-state?state=${encodeURIComponent(state)}`)
  } catch {
    // Demo fallback: state-specific markets
    const DEMO_STATE_MARKETS = {
      'Tamil Nadu': ['Chennai','Coimbatore','Madurai','Salem','Trichy','Erode','Vellore','Tirunelveli','Alangeyam','Attur'],
      'Maharashtra': ['Pune','Mumbai','Nashik','Nagpur','Ahmednagar','Kolhapur','Solapur','Aurangabad'],
      'Karnataka': ['Bangalore','Hubli','Mysore','Belgaum','Mangalore','Davangere','Bellary'],
      'Uttar Pradesh': ['Agra','Lucknow','Kanpur','Varanasi','Allahabad','Meerut','Mathura'],
      'Punjab': ['Amritsar','Ludhiana','Jalandhar','Patiala','Bathinda','Mohali'],
      'Gujarat': ['Ahmedabad','Surat','Vadodara','Rajkot','Bhavnagar','Jamnagar'],
      'Rajasthan': ['Jaipur','Jodhpur','Udaipur','Kota','Bikaner','Ajmer'],
      'West Bengal': ['Kolkata','Howrah','Durgapur','Asansol','Siliguri'],
      'Madhya Pradesh': ['Bhopal','Indore','Jabalpur','Gwalior','Ujjain'],
      'Andhra Pradesh': ['Hyderabad','Visakhapatnam','Vijayawada','Guntur','Kurnool'],
      'Telangana': ['Hyderabad','Warangal','Nizamabad','Karimnagar','Khammam'],
      'Kerala': ['Thiruvananthapuram','Kochi','Kozhikode','Thrissur','Kollam'],
      'Haryana': ['Gurgaon','Faridabad','Panipat','Ambala','Hisar','Rohtak'],
      'Bihar': ['Patna','Gaya','Muzaffarpur','Bhagalpur','Darbhanga'],
    }
    const markets = DEMO_STATE_MARKETS[state] || ['No markets available for this state']
    return { state, markets, total: markets.length, _demo: true }
  }
}

export async function getMarkets() {
  try {
    return await callApi('/markets')
  } catch {
    return { markets: ['Coimbatore','Chennai','Madurai','Salem','Trichy','Erode','Vellore','Tirunelveli','Pune','Mumbai'], total: 10, _demo: true }
  }
}

export async function getHealth() {
  try {
    return await callApi('/health')
  } catch {
    return { status: 'offline', model_loaded: false }
  }
}

export async function registerNotifications(data) {
  try {
    return await callApi('/notifications/register', 'POST', data)
  } catch {
    return {
      status: 'registered',
      user_id: data.user_id,
      message: 'Saved locally (backend offline)',
      message_ta: 'பின்புற சேவை இல்லாததால் உள்ளூரில் சேமிக்கப்பட்டது',
      registered_at: new Date().toISOString(),
      _demo: true
    }
  }
}

export async function getLiveAlerts(state = 'Tamil Nadu') {
  try {
    return await callApi(`/alerts/live?state=${encodeURIComponent(state)}`)
  } catch {
    const now = new Date().toISOString()
    return {
      alerts: [
        {
          id: 'WEATHER_DEMO',
          category: 'weather',
          severity: 'MEDIUM',
          title: 'Weather Service Offline',
          title_ta: 'வானிலை சேவை இணைப்பு இல்லை',
          message: 'Showing seasonal advisory until live weather data is available.',
          message_ta: 'நேரடி வானிலை தரவு வரும் வரை பருவகால ஆலோசனை காட்டப்படுகிறது.',
          timestamp: now,
          source: 'demo'
        }
      ],
      weather: { state, temp_c: 30, rain_mm: 0, humidity_pct: 60, wind_kmh: 10, source: 'demo' },
      season: 'Seasonal',
      generated_at: now,
      total: 1,
      _demo: true
    }
  }
}

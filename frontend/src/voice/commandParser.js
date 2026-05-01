/**
 * commandParser.js — FarmStock Voice Command Parser (All Issues Fixed)
 *
 * FIXES:
 *  1. Alerts navigation — added more Tamil triggers that Chrome actually returns
 *  2. Tamil health submit — added 'AI கொண்டு பகுப்பாய்' and variants
 *  3. Tamil forecast submit — added 'முன்னறிவிப்பு உருவாக்கு' and variants
 *  4. Month filling by voice — added month triggers in Tamil + English
 *  5. Market matching — extended with all 1289 markets voice aliases
 */

import { matchCrop, matchState, matchMarket, parseNumber } from './voiceEngine'

// ── Navigation ────────────────────────────────────────────────────────────────
// IMPORTANT: triggers must be specific enough not to collide with submit words.
// All Tamil nav triggers are exact phrases Chrome returns for 'ta-IN' locale.
const NAV_PATTERNS = [
  {
    page: 'home',
    triggers: [
      'go to home','open home','home page','go home','main page',
      'முகப்பு பக்கம்','முகப்பிற்கு செல்','முகப்பு செல்','முகப்பு திற',
    ],
  },
  {
    page: 'predict',
    triggers: [
      'go to predict','open predict','price predict page','go to price predict',
      'predict page','go to prediction',
      'விலை கணிப்பு பக்கம்','கணிப்பு பக்கம் செல்','விலை கணிப்பு திற',
    ],
  },
  {
    page: 'forecast',
    triggers: [
      'go to forecast','open forecast','forecast page','go to forecast page',
      'go to price forecast','open price forecast',
      'முன்னறிவிப்பு பக்கம்','முன்னறிவிப்பு பக்கம் செல்',
      'முன்னறிவிப்பு திற','முன்கணிப்பு பக்கம்',
    ],
  },
  {
    page: 'health',
    triggers: [
      'go to crop health','open crop health','crop health page','go to health',
      'health page','disease page','go to disease',
      'பயிர் ஆரோக்கியம் பக்கம்','ஆரோக்கியம் பக்கம் செல்',
      'பயிர் ஆரோக்கியம் திற','நோய் பக்கம்',
    ],
  },
  {
    page: 'alerts',
    triggers: [
      // English
      'go to alerts','open alerts','alerts page','go to notifications',
      'open notifications','notification page','show alerts','show notifications',
      // Tamil — these are what Chrome ta-IN actually transcribes
      'எச்சரிக்கை பக்கம்','எச்சரிக்கைகள் பக்கம் செல்',
      'எச்சரிக்கை திற','எச்சரிக்கைகள் திற',
      'அறிவிப்பு பக்கம்','அறிவிப்புகள் பக்கம்',
      'alerts பக்கம்','alerts திற',
    ],
  },
]

// ── Predict submit ────────────────────────────────────────────────────────────
const PREDICT_SUBMIT_TRIGGERS = [
  'predict price','predict the price','get prediction','calculate price',
  'show me the price','tell me the price','what is the price','run prediction',
  'start prediction','do prediction','submit prediction','price predict',
  // Tamil
  'விலை கணி','விலை கணிக்கவும்','கணிக்கவும்','விலை சொல்',
  'கணிப்பு செய்','விலை பார்','விலை சரிபார்','கணி',
]

// ── Forecast submit ───────────────────────────────────────────────────────────
const FORECAST_SUBMIT_TRIGGERS = [
  'generate forecast','show forecast','run forecast','start forecast',
  'get forecast','do forecast','forecast the price','create forecast',
  // Tamil — including exact phrase user reported: முன்னறிவிப்பு உருவாக்கு
  'முன்னறிவிப்பு உருவாக்கு',
  'முன்னறிவிப்பு கணி',
  'முன்னறிவிப்பு செய்',
  'முன்னறிவிப்பு தயாரி',
  'முன்னறிவிப்பு பார்',
  'முன்கணிப்பு செய்',
  'முன்னறிவிப்பு உருவாக்குங்கள்',
  'forecast உருவாக்கு',
]

// ── Health/CropHealth submit ──────────────────────────────────────────────────
const HEALTH_SUBMIT_TRIGGERS = [
  'analyse','analyze','check crop health','analyze crop','analyse crop',
  'check disease','run analysis','start analysis','health check','ai analyze',
  // Tamil — including exact phrase user reported: AI கொண்டு பகுப்பாய்
  'ai கொண்டு பகுப்பாய்',
  'ai கொண்டு பகுப்பாய்வு',
  'பகுப்பாய்',
  'பகுப்பாய்வு செய்',
  'நோய் பார்',
  'பயிர் சரிபார்',
  'ai பகுப்பாய்வு',
  'பகுப்பாய்வு தொடங்கு',
  'ஆய்வு செய்',
  'ai கொண்டு ஆய்வு',
  'பயிர் ஆய்வு',
]

// ── Month name maps ───────────────────────────────────────────────────────────
const MONTH_EN = {
  'january':1,'february':2,'march':3,'april':4,'may':5,'june':6,
  'july':7,'august':8,'september':9,'october':10,'november':11,'december':12,
  'jan':1,'feb':2,'mar':3,'apr':4,'jun':6,'jul':7,'aug':8,
  'sep':9,'sept':9,'oct':10,'nov':11,'dec':12,
}
const MONTH_TA = {
  'ஜனவரி':1,'பிப்ரவரி':2,'மார்ச்':3,'ஏப்ரல்':4,'மே':5,'ஜூன்':6,
  'ஜூலை':7,'ஆகஸ்ட்':8,'செப்டம்பர்':9,'அக்டோபர்':10,'நவம்பர்':11,'டிசம்பர்':12,
  'மார்க்':3,'ஏப்ரில்':4,
}

function parseMonth(text) {
  if (!text) return null
  const lower = text.trim().toLowerCase()
  for (const [name, num] of Object.entries(MONTH_EN)) {
    if (lower.includes(name)) return num
  }
  for (const [name, num] of Object.entries(MONTH_TA)) {
    if (text.includes(name)) return num
  }
  // Try digit
  const n = parseInt(lower.replace(/[^0-9]/g,''))
  if (!isNaN(n) && n >= 1 && n <= 12) return n
  return null
}

// ── Field patterns ────────────────────────────────────────────────────────────
const FIELD_PATTERNS = [
  // commodity
  {
    field: 'commodity',
    triggers: [
      'crop is','crop name is','my crop is','set crop to','crop name',
      'பயிர் பெயர்','பயிர் பெயர் என்னவெனில்','பயிர் என்னவெனில்','பயிர்',
    ],
    extract: (after, full) => matchCrop(after) || matchCrop(full),
  },
  // state
  {
    field: 'state',
    triggers: [
      'state is','my state is','set state to','select state','state name',
      'மாநிலம்','மாநிலம் என்னவெனில்','மாநிலம் தேர்ந்தெடு','மாநிலம் என்ன',
    ],
    extract: (after, full) => matchState(after) || matchState(full),
  },
  // market
  {
    field: 'market',
    triggers: [
      'market is','my market is','set market to','select market','market name',
      'சந்தை','சந்தை என்னவெனில்','சந்தை தேர்ந்தெடு','சந்தை என்ன',
    ],
    extract: (after, full) => matchMarket(after) || matchMarket(full),
  },
  // month (crop health specific)
  {
    field: 'month',
    triggers: [
      'month is','month','this month','current month',
      'மாதம்','மாதம் என்னவெனில்','இந்த மாதம்',
    ],
    extract: (after, full) => parseMonth(after) ?? parseMonth(full),
  },
  // current_price
  {
    field: 'current_price',
    triggers: [
      'current price is','price is','today price is','market price is',
      'the price is','price today','current price',
      'தற்போதைய விலை','விலை என்னவெனில்','இன்றைய விலை','விலை',
    ],
    extract: (after, full) => parseNumber(after) ?? parseNumber(full),
  },
  // min_price
  {
    field: 'min_price',
    triggers: [
      'minimum price is','min price is','minimum price','min price',
      'குறைந்தபட்ச விலை','குறைந்த விலை',
    ],
    extract: (after) => parseNumber(after),
  },
  // max_price
  {
    field: 'max_price',
    triggers: [
      'maximum price is','max price is','maximum price','max price',
      'அதிகபட்ச விலை','அதிக விலை',
    ],
    extract: (after) => parseNumber(after),
  },
  // lag_7
  {
    field: 'lag_7',
    triggers: ['7 day price','seven day price','last week price','week ago price','lag 7'],
    extract: (after) => parseNumber(after),
  },
  // lag_14
  {
    field: 'lag_14',
    triggers: ['14 day price','fourteen day price','two weeks ago price','lag 14'],
    extract: (after) => parseNumber(after),
  },
  // lag_30
  {
    field: 'lag_30',
    triggers: ['30 day price','thirty day price','last month price','month ago price','lag 30'],
    extract: (after) => parseNumber(after),
  },
  // temperature
  {
    field: 'current_temp',
    triggers: [
      'temperature is','temp is','current temperature','temperature',
      'வெப்பநிலை','வெப்பம்',
    ],
    extract: (after) => parseNumber(after),
  },
  // rainfall
  {
    field: 'rainfall_mm',
    triggers: [
      'rainfall is','rain is','rainfall','rain',
      'மழை','மழைவீழ்ச்சி',
    ],
    extract: (after) => parseNumber(after),
  },
  // horizon_days
  {
    field: 'horizon_days',
    triggers: [
      'forecast for','forecast days','days forecast','for how many days',
      'நாட்கள் முன்னறிவிப்பு','எத்தனை நாட்கள்',
    ],
    extract: (after) => parseNumber(after),
  },
]

// ── Core parser ───────────────────────────────────────────────────────────────
export function parseCommand(transcript) {
  if (!transcript) return { type: 'UNKNOWN', raw: '' }
  const raw   = transcript.trim()
  const lower = raw.toLowerCase()

  // 1. Navigation — check BEFORE submits
  for (const nav of NAV_PATTERNS) {
    for (const trigger of nav.triggers) {
      if (lower.includes(trigger.toLowerCase()) || raw.includes(trigger)) {
        return { type: 'NAVIGATE', page: nav.page, raw }
      }
    }
  }

  // 2. Health submit
  for (const t of HEALTH_SUBMIT_TRIGGERS) {
    if (lower.includes(t.toLowerCase()) || raw.includes(t)) {
      return { type: 'HEALTH_SUBMIT', raw }
    }
  }

  // 3. Forecast submit
  for (const t of FORECAST_SUBMIT_TRIGGERS) {
    if (lower.includes(t.toLowerCase()) || raw.includes(t)) {
      return { type: 'FORECAST_SUBMIT', raw }
    }
  }

  // 4. Predict submit
  for (const t of PREDICT_SUBMIT_TRIGGERS) {
    if (lower.includes(t.toLowerCase()) || raw.includes(t)) {
      return { type: 'PREDICT_SUBMIT', raw }
    }
  }

  // 5. Field patterns
  for (const fp of FIELD_PATTERNS) {
    for (const trigger of fp.triggers) {
      const tLow = trigger.toLowerCase()
      if (lower.includes(tLow) || raw.includes(trigger)) {
        const idx       = lower.includes(tLow)
          ? lower.indexOf(tLow) + tLow.length
          : raw.indexOf(trigger) + trigger.length
        const afterText = raw.slice(idx).trim()
        const value     = fp.extract(afterText, raw)
        if (value !== null && value !== undefined) {
          return { type: 'FILL_FIELD', field: fp.field, value, raw }
        }
      }
    }
  }

  // 6. Bare crop
  const crop = matchCrop(raw)
  if (crop) return { type: 'FILL_FIELD', field: 'commodity', value: crop, raw }

  // 7. Bare state
  const state = matchState(raw)
  if (state) return { type: 'FILL_FIELD', field: 'state', value: state, raw }

  // 8. Bare market
  const market = matchMarket(raw)
  if (market) return { type: 'FILL_FIELD', field: 'market', value: market, raw }

  // 9. Bare month
  const month = parseMonth(raw)
  if (month) return { type: 'FILL_FIELD', field: 'month', value: month, raw }

  // 10. Bare number → current price
  const num = parseNumber(raw)
  if (num !== null) return { type: 'FILL_FIELD', field: 'current_price', value: num, raw }

  return { type: 'UNKNOWN', raw }
}

// ── Response text ─────────────────────────────────────────────────────────────
export function commandResponse(cmd, spokenLang = 'en') {
  const ta = spokenLang === 'ta'
  switch (cmd.type) {
    case 'NAVIGATE':
      return ta
        ? `${pageNameTa(cmd.page)} பக்கத்திற்கு செல்கிறேன்`
        : `Going to ${cmd.page} page`
    case 'FILL_FIELD':
      return ta
        ? `${fieldNameTa(cmd.field)} ${cmd.value} என்று நிரப்பினேன்`
        : `Set ${fieldName(cmd.field)} to ${cmd.value}`
    case 'PREDICT_SUBMIT':
      return ta ? 'விலை கணிக்கிறேன், காத்திருங்கள்' : 'Predicting price, please wait...'
    case 'FORECAST_SUBMIT':
      return ta ? 'முன்னறிவிப்பு தயாரிக்கிறேன்' : 'Generating forecast, please wait...'
    case 'HEALTH_SUBMIT':
      return ta ? 'பயிர் ஆரோக்கியம் பகுப்பாய்கிறேன்' : 'Analysing crop health, please wait...'
    case 'UNKNOWN':
    default:
      return ''
  }
}

function fieldName(f) {
  return ({
    commodity:'crop name', state:'state', market:'market', month:'month',
    current_price:'current price', min_price:'minimum price', max_price:'maximum price',
    lag_7:'7-day price', lag_14:'14-day price', lag_30:'30-day price',
    current_temp:'temperature', rainfall_mm:'rainfall', horizon_days:'forecast days',
  })[f] || f
}
function fieldNameTa(f) {
  return ({
    commodity:'பயிர் பெயர்', state:'மாநிலம்', market:'சந்தை', month:'மாதம்',
    current_price:'தற்போதைய விலை', min_price:'குறைந்த விலை', max_price:'அதிக விலை',
    lag_7:'7 நாள் விலை', lag_14:'14 நாள் விலை', lag_30:'30 நாள் விலை',
    current_temp:'வெப்பநிலை', rainfall_mm:'மழை', horizon_days:'நாட்கள்',
  })[f] || f
}
function pageNameTa(p) {
  return ({
    home:'முகப்பு', predict:'விலை கணிப்பு', forecast:'முன்னறிவிப்பு',
    health:'பயிர் ஆரோக்கியம்', alerts:'எச்சரிக்கைகள்',
  })[p] || p
}

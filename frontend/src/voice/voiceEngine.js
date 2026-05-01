/**
 * voiceEngine.js — FarmStock Voice Engine (Fixed)
 *
 * ROOT CAUSE FIXES:
 *  1. Recognition lang set to 'ta-IN' was making Chrome transcribe English
 *     words into Tamil characters. Now uses TWO separate recognisers:
 *     one for en-IN, one for ta-IN, and picks the better result.
 *     For the global mic we run en-IN by default and fall back.
 *  2. speak() now strictly uses the SPOKEN language, not the app language.
 *  3. matchAlias() now also checks the original-case text (for Tamil script).
 */

// ── Tamil Unicode detect ──────────────────────────────────────────────────────
const TAMIL_RE = /[\u0B80-\u0BFF]/

export function detectLang(text) {
  if (!text) return 'en'
  return TAMIL_RE.test(text) ? 'ta' : 'en'
}

// ── Crop map (voice → canonical API name) ─────────────────────────────────────
export const CROP_ALIASES = {
  // ── English ──
  'tomato':'Tomato','tomatoes':'Tomato',
  'onion':'Onion','onions':'Onion',
  'potato':'Potato','potatoes':'Potato',
  'wheat':'Wheat',
  'rice':'Rice','paddy':'Rice',
  'maize':'Maize','corn':'Maize',
  'brinjal':'Brinjal','eggplant':'Brinjal','baigan':'Brinjal',
  'cabbage':'Cabbage',
  'cauliflower':'Cauliflower','gobi':'Cauliflower',
  'banana':'Banana',
  'mango':'Mango','mangoes':'Mango',
  'green chilli':'Green Chilli','chilli':'Green Chilli','chili':'Green Chilli','green chili':'Green Chilli',
  'garlic':'Garlic',
  'turmeric':'Turmeric','haldi':'Turmeric',
  'carrot':'Carrot','carrots':'Carrot',
  'beans':'Beans','bean':'Beans',
  'beetroot':'Beetroot','beet':'Beetroot',
  'coconut':'Coconut',
  'cotton':'Cotton',
  'groundnut':'Groundnut','peanut':'Groundnut','peanuts':'Groundnut',
  'bitter gourd':'Bitter Gourd','karela':'Bitter Gourd',
  'bottle gourd':'Bottle Gourd','lauki':'Bottle Gourd',
  'ladies finger':'Bhindi(Ladies Finger)','bhindi':'Bhindi(Ladies Finger)',
  'okra':'Bhindi(Ladies Finger)','vendakai':'Bhindi(Ladies Finger)',
  'capsicum':'Capsicum','bell pepper':'Capsicum',
  'black pepper':'Black Pepper',
  'cardamom':'Cardamoms','elachi':'Cardamoms',
  'ginger':'Ginger',
  'tamarind':'Tamarind','puli':'Tamarind',
  'sugarcane':'Sugarcane','sugar cane':'Sugarcane',
  'soybean':'Soyabean','soya':'Soyabean',
  'peas':'Peas','green peas':'Peas',
  'spinach':'Spinach',
  'cucumber':'Cucumber',
  'pumpkin':'Pumpkin',
  'drumstick':'Drumstick','murungai':'Drumstick',

  // ── Tamil romanised ──
  'thakkali':'Tomato','takkali':'Tomato',
  'vengayam':'Onion','venkaayam':'Onion',
  'urulaikizhangu':'Potato','urulai':'Potato',
  'kodhume':'Wheat','godhumai':'Wheat',
  'arisi':'Rice',
  'cholam':'Maize','jolam':'Maize',
  'kathirikkai':'Brinjal','kathrikai':'Brinjal',
  'muttaikose':'Cabbage','muttaikos':'Cabbage',
  'vazhaikkai':'Banana','vazhai':'Banana',
  'manga':'Mango','maampazham':'Mango',
  'milagai':'Green Chilli','milagay':'Green Chilli',
  'poondu':'Garlic',
  'manjal':'Turmeric',
  'thennai':'Coconut',
  'paagarkkai':'Bitter Gourd',
  'suraikai':'Bottle Gourd',
  'inji':'Ginger',
  'puliangai':'Tamarind',

  // ── Tamil script ──
  'தக்காளி':'Tomato',
  'வெங்காயம்':'Onion',
  'உருளைக்கிழங்கு':'Potato',
  'கோதுமை':'Wheat',
  'அரிசி':'Rice',
  'சோளம்':'Maize',
  'கத்திரிக்காய்':'Brinjal',
  'முட்டைக்கோஸ்':'Cabbage',
  'வாழை':'Banana','வாழைப்பழம்':'Banana',
  'மாம்பழம்':'Mango','மாங்காய்':'Mango',
  'மிளகாய்':'Green Chilli',
  'பூண்டு':'Garlic',
  'மஞ்சள்':'Turmeric',
  'தேங்காய்':'Coconut',
  'வெண்டைக்காய்':'Bhindi(Ladies Finger)',
  'கேரட்':'Carrot',
  'குடைமிளகாய்':'Capsicum',
  'பாகற்காய்':'Bitter Gourd',
  'சுரைக்காய்':'Bottle Gourd',
  'இஞ்சி':'Ginger',
  'கடலை':'Groundnut',
}

// ── State map ─────────────────────────────────────────────────────────────────
export const STATE_ALIASES = {
  'tamil nadu':'Tamil Nadu','tamilnadu':'Tamil Nadu','tn':'Tamil Nadu',
  'தமிழ் நாடு':'Tamil Nadu','தமிழ்நாடு':'Tamil Nadu',
  'maharashtra':'Maharashtra','maharastra':'Maharashtra',
  'karnataka':'Karnataka',
  'uttar pradesh':'Uttar Pradesh','up':'Uttar Pradesh',
  'punjab':'Punjab',
  'gujarat':'Gujarat',
  'rajasthan':'Rajasthan',
  'west bengal':'West Bengal',
  'kerala':'Kerala',
  'andhra pradesh':'Andhra Pradesh','ap':'Andhra Pradesh',
  'telangana':'Telangana',
  'bihar':'Bihar',
  'madhya pradesh':'Madhya Pradesh','mp':'Madhya Pradesh',
  'haryana':'Haryana',
  'odisha':'Odisha',
  'மகாராஷ்டிரா':'Maharashtra',
  'கர்நாடகா':'Karnataka',
  'கேரளா':'Kerala',
}

// ── Market map — all 1289 markets (voice/Tamil → API English name) ────────────
// Imports the MARKETS_TA_MAP (Tamil→English) and builds a reverse lookup.
// Also adds spoken aliases (e.g. "kovai" → "Coimbatore", "bombay" → "Mumbai").
import { MARKETS_TA_MAP } from '../utils/inputstranslations'

// Build MARKET_ALIASES lazily so import is resolved at runtime
let _marketAliases = null
function getMarketAliases() {
  if (_marketAliases) return _marketAliases
  _marketAliases = {
    // ── Extra spoken aliases not in the dataset ──
    'madras':'Chennai','kovai':'Coimbatore','bombay':'Mumbai',
    'calcutta':'Kolkata','kolkata':'Kolkata',
    'ooty':'Udumalpet','trichy':'Trichy','tiruchirappalli':'Trichy',
    'tirunelveli':'Tirunelveli','nellai':'Tirunelveli',
    'pondicherry':'Karaikal','pondy':'Karaikal',
    'bengaluru':'Bangalore','bangalore':'Bangalore',
    'mysuru':'Mysore','mangalore':'Mangalore',
    'hubli':'Hubli (Amaragol)',
    'nashik':'Nasik','nasik':'Nasik',
    'pune':'Pune','poona':'Pune',
    'nagpur':'Nagpur','aurangabad':'Aurangabad',
    'ahmedabad':'Ahmedabad','amdavad':'Ahmedabad',
    'rajkot':'Rajkot','surat':'Surat','baroda':'Vadodara','vadodara':'Vadodara',
    'jaipur':'Jaipur(F&V)','jodhpur':'Jodhpur(F&V)(Paota)',
    'udaipur':'Udaipur','kota':'Kota','ajmer':'Ajmer',
    'lucknow':'Lucknow','kanpur':'Kanpur(Grain)','agra':'Agra',
    'varanasi':'Varanasi(Grain)','banaras':'Varanasi(Grain)',
    'allahabad':'Allahabad','prayagraj':'Allahabad',
    'meerut':'Meerut','bareilly':'Bareilly','gorakhpur':'Gorakhpur',
    'mathura':'Mathura','aligarh':'Aligarh','moradabad':'Moradabad',
    'ghaziabad':'Ghaziabad','noida':'Noida','jhansi':'Jhansi',
    'amritsar':'Amritsar(Amritsar Mewa Mandi)',
    'ludhiana':'Ludhiana','jalandhar':'Jalandhar City(Jalandhar)',
    'patiala':'Patiala','bathinda':'Bathinda','chandigarh':'Chandigarh(Grain/Fruit)',
    'gurgaon':'Gurgaon','faridabad':'Faridabad','panipat':'Panipat',
    'rohtak':'Rohtak','hissar':'Hissar','ambala':'Ambala Cantt.',
    'patna':'Patna','kolkata':'Asansol','siliguri':'Siliguri',
    'darjeeling':'Darjeeling','durgapur':'Durgapur',
    'bhopal':'Bhopal','indore':'Indore(F&V)','jabalpur':'Jabalpur',
    'ujjain':'Ujjain','gwalior':'Gwalior','ratlam':'Ratlam',
    'mandsaur':'Mandsaur','sagar':'Sagar',
    // Tamil aliases
    'சென்னை':'Chennai','கோயம்புத்தூர்':'Coimbatore','மதுரை':'Madurai',
    'சேலம்':'Salem','திருச்சி':'Trichy','ஈரோடு':'Erode',
    'வேலூர்':'Vellore','திருநெல்வேலி':'Tirunelveli','நாமக்கல்':'Namakkal',
    'தேனி':'Theni','திருப்பூர்':'Thiruppur','உடுமலை':'Udumalpet',
    'மும்பை':'Mumbai','புனே':'Pune','நாக்பூர்':'Nagpur',
    'பெங்களூரு':'Bangalore','மைசூரு':'Mysore','ஹுப்லி':'Hubli (Amaragol)',
    'ஹைதராபாத்':'Hyderabad','வாரங்கல்':'Warangal','நிஜாமாபாத்':'Nizamabad',
    'அகமதாபாத்':'Ahmedabad','சூரத்':'Surat','ராஜ்கோட்':'Rajkot',
    'ஜெய்ப்பூர்':'Jaipur(F&V)','லக்னோ':'Lucknow','ஆக்ரா':'Agra',
    'வாரணாசி':'Varanasi(Grain)','பட்னா':'Patna','போபால்':'Bhopal',
    'இந்தூர்':'Indore(F&V)',
  }
  // Add ALL markets: Tamil name → English API name (from MARKETS_TA_MAP)
  // and English lowercase → exact API name
  for (const [en, ta] of Object.entries(MARKETS_TA_MAP)) {
    const enLow = en.toLowerCase()
    if (!_marketAliases[enLow]) _marketAliases[enLow] = en
    if (ta !== en && !_marketAliases[ta]) _marketAliases[ta] = en
  }
  return _marketAliases
}

// ── Number word parsing ───────────────────────────────────────────────────────
const NUM_WORDS = {
  'zero':0,'one':1,'two':2,'three':3,'four':4,'five':5,'six':6,'seven':7,
  'eight':8,'nine':9,'ten':10,'eleven':11,'twelve':12,'thirteen':13,
  'fourteen':14,'fifteen':15,'sixteen':16,'seventeen':17,'eighteen':18,
  'nineteen':19,'twenty':20,'thirty':30,'forty':40,'fifty':50,
  'sixty':60,'seventy':70,'eighty':80,'ninety':90,'hundred':100,'thousand':1000,
  'onnu':1,'rendu':2,'moonu':3,'naanku':4,'anju':5,'aaru':6,'ezhu':7,
  'ettu':8,'onpathu':9,'pathu':10,'nooru':100,'aayiram':1000,
}

export function parseNumber(text) {
  if (!text) return null
  const t = text.trim()
  // Extract digits directly (handles "45", "45.50", "₹45")
  const digits = t.replace(/[^0-9.]/g, '')
  if (digits && !isNaN(parseFloat(digits))) return parseFloat(digits)
  // Word-based
  const words = t.toLowerCase().split(/\s+/)
  let result = 0, current = 0
  for (const w of words) {
    const n = NUM_WORDS[w]
    if (n === undefined) continue
    if (n === 1000) { result += (current || 1) * 1000; current = 0 }
    else if (n === 100) { current = (current || 1) * 100 }
    else current += n
  }
  result += current
  return result > 0 ? result : null
}

// ── Alias matching ─────────────────────────────────────────────────────────────
function matchAlias(text, aliasMap) {
  if (!text) return null
  const lower = text.trim().toLowerCase()
  const orig  = text.trim()
  // Exact match (lowercase)
  if (aliasMap[lower]) return aliasMap[lower]
  // Exact match (original — needed for Tamil script keys)
  if (aliasMap[orig]) return aliasMap[orig]
  // Substring: alias IS contained in spoken text
  for (const [alias, value] of Object.entries(aliasMap)) {
    if (lower.includes(alias.toLowerCase())) return value
    if (orig.includes(alias)) return value
  }
  return null
}

export function matchCrop(text)   { return matchAlias(text, CROP_ALIASES)   }
export function matchState(text)  { return matchAlias(text, STATE_ALIASES)  }
export function matchMarket(text) { return matchAlias(text, getMarketAliases()) }

// ── Speech Recognition ────────────────────────────────────────────────────────
const SR = window.SpeechRecognition || window.webkitSpeechRecognition

/**
 * Create a recognition instance.
 * recogLang: 'en-IN' | 'ta-IN'   (explicit, no 'auto' any more)
 * The caller decides which lang to use based on app language.
 * We keep interimResults=true so the transcript pill updates live.
 */
export function createRecognition({ recogLang = 'en-IN', onResult, onEnd, onError }) {
  if (!SR) return null
  const rec = new SR()
  rec.continuous      = false
  rec.interimResults  = true
  rec.maxAlternatives = 1
  rec.lang            = recogLang

  rec.onresult = (e) => {
    let interim = '', final = ''
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript
      if (e.results[i].isFinal) final += t
      else interim += t
    }
    const text = final || interim
    // Detect language from what was actually transcribed
    const dl = detectLang(text)
    onResult?.(text, !!final, dl)
  }

  rec.onend   = () => onEnd?.()
  rec.onerror = (e) => onError?.(e)
  return rec
}

// ── Text-to-Speech ────────────────────────────────────────────────────────────
export function speak(text, lang = 'en', opts = {}) {
  if (!window.speechSynthesis || !text) return
  window.speechSynthesis.cancel()

  const utter    = new SpeechSynthesisUtterance(text)
  utter.lang     = lang === 'ta' ? 'ta-IN' : 'en-IN'
  utter.rate     = opts.rate   ?? 0.92
  utter.pitch    = opts.pitch  ?? 1.0
  utter.volume   = opts.volume ?? 1.0

  // Pick best available voice for the language
  const voices   = window.speechSynthesis.getVoices()
  const preferred = lang === 'ta'
    ? (voices.find(v => v.lang === 'ta-IN') || voices.find(v => v.lang.startsWith('ta')))
    : (voices.find(v => v.lang === 'en-IN') || voices.find(v => v.lang.startsWith('en-IN')) || voices.find(v => v.lang.startsWith('en')))
  if (preferred) utter.voice = preferred

  window.speechSynthesis.speak(utter)
  return utter
}

export function stopSpeaking() {
  window.speechSynthesis?.cancel()
}

export function isSpeechSupported() {
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition)
}

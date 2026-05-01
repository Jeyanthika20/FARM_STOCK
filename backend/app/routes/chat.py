"""
FarmStock Chat Route — /api/chat (Final Complete Version)
=========================================================
CONTENT COVERAGE:
  1. Crop / state / market listing  — "list crops", "markets in Tamil Nadu"
  2. How-to procedures              — predict price, generate forecast, AI health
  3. Farming tips & cultivation     — when to plant, sowing month, soil, climate
  4. Crop diseases & solutions      — symptoms, spray doses, prevention

RESPONSE FORMAT:
  Always bilingual JSON:  { en, ta, suggestions_en, suggestions_ta }
  Backend sends BOTH languages; frontend shows and speaks both.
"""

import os, json, re, csv
import httpx
from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional
from pathlib import Path

router = APIRouter()
ANTHROPIC_API_KEY = os.environ.get("ANTHROPIC_API_KEY", "")

# ── Load dataset ──────────────────────────────────────────────────────────────
_DATA = Path(__file__).parent.parent.parent.parent / "ml_model" / "data" / "Price_Agriculture_commodities_Week.csv"

def _load():
    crops, states, sm = set(), set(), {}
    try:
        with open(_DATA, newline='', encoding='utf-8') as f:
            for r in csv.DictReader(f):
                c = r.get('Commodity', r.get('commodity', '')).strip()
                s = r.get('State',     r.get('state',     '')).strip()
                m = r.get('Market',    r.get('market',    '')).strip()
                if c: crops.add(c)
                if s: states.add(s)
                if s and m: sm.setdefault(s, set()).add(m)
    except Exception as e:
        print(f"[Chat] Dataset error: {e}")
    return sorted(crops), sorted(states), {k: sorted(v) for k, v in sm.items()}

ALL_CROPS, ALL_STATES, STATE_MARKETS = _load()

# ── System prompt ──────────────────────────────────────────────────────────────
SYSTEM_PROMPT = f"""You are FarmBot, a bilingual farming assistant for Indian farmers using the FarmStock web app.

=== FARMSTOCK APP — 4 PAGES ===
1. PRICE PREDICT
   Steps: Select crop → Select state → Select market → Enter current price (Rs/kg)
   → Optionally: min price, max price, 7-day price, 14-day price, 30-day price
   → Click "Predict Price"
   → Result: predicted price, change %, confidence score, SELL/HOLD/NEUTRAL recommendation, MAE.

2. FORECAST (7–90 day)
   Steps: Select crop → Select state → Select market → Enter current price
   → Choose forecast days: 7 / 14 / 21 / 30 / 45 / 60 / 90
   → Click "Generate Forecast"
   → Result: price chart, best sell date (highest price), worst sell date (lowest price), potential gain %, avg price.

3. CROP HEALTH (AI)
   Steps: Select crop → Select state → Select month
   → Optionally: enter temperature (°C) and rainfall (mm)
   → Click "Analyze with AI"
   → Result: overall risk (LOW/MEDIUM/HIGH/CRITICAL), diseases to watch with symptoms,
     exact spray prevention schedule (Indian brand names + doses), farming tips.

4. ALERTS
   No input needed. Shows real-time disease outbreak and market price alerts via WebSocket.
   Filters by: All / Disease / Market / Planting.

=== DATASET ===
Total crops: {len(ALL_CROPS)}
All crops (first 40): {', '.join(ALL_CROPS[:40])}
(... and {max(0, len(ALL_CROPS)-40)} more including Wheat, Rice, Maize, Banana, Mango, Carrot, Beetroot, etc.)
Total states: {len(ALL_STATES)}
All states: {', '.join(ALL_STATES)}
Total markets: 1289

=== FARMING KNOWLEDGE ===

CULTIVATION CALENDAR:
- Tomato:       Kharif Jun–Jul, Rabi Oct–Nov. Harvest 60–75 days after transplant. 20–30°C. Sandy loam.
- Onion:        Rabi Oct–Nov, Kharif Jun–Jul. Harvest 120–150 days. Well-drained sandy loam, pH 6–7.
- Potato:       Rabi Oct–Dec. Harvest 90–120 days. 15–20°C. Loamy soil.
- Rice:         Kharif Jun–Jul, Rabi Nov–Dec. Transplant 25–30 day seedlings at 20x15cm. Clay loam.
- Wheat:        Oct–Nov. Harvest Mar–Apr. Cool climate. Loamy soil. Irrigate at tillering + heading + grain fill.
- Maize:        Kharif Jun–Jul, Rabi Oct–Nov. Harvest 90–110 days. Well-drained fertile soil.
- Brinjal:      Year-round. Best Jun–Jul, Oct–Nov. Harvest 75–90 days after transplant.
- Banana:       Plant Jun–Jul. Harvest 10–12 months. Tropical. Deep loamy soil.
- Green Chilli: Sow Jun–Aug or Nov–Dec. Harvest 75–85 days. Warm humid. Loamy soil.
- Garlic:       Oct–Nov. Harvest Mar–Apr. Cool dry. Well-drained soil.
- Turmeric:     Plant Jun–Jul. Harvest Dec–Jan. Tropical, 1000–2000mm rainfall. Loamy.
- Cauliflower:  Sep–Oct. Harvest Nov–Jan. 15–20°C. Well-drained fertile.
- Cabbage:      Sep–Nov. Harvest 60–90 days. Cool. Rich fertile soil.
- Carrot:       Oct–Nov. Harvest 80–100 days. 15–20°C. Deep sandy loam.
- Groundnut:    Jun–Jul (Kharif), Jan–Feb (Rabi). Harvest 100–120 days. Sandy loam.
- Cotton:       Apr–May. Harvest Oct–Dec. Hot dry climate. Black cotton soil.
- Sugarcane:    Feb–Mar (spring), Oct–Nov (autumn). Harvest 12–18 months. Tropical. Loamy clay.
- Mango:        Harvest Mar–Jun depending on variety. Plant during monsoon. Deep loamy soil.
- Coconut:      Plant Jun–Sep. First fruit 5–7 years. Tropical coastal. Sandy loam.

DISEASE SYMPTOMS & SOLUTIONS:
- Early Blight (Tomato/Potato): Brown concentric ring spots on older leaves.
  → Spray Mancozeb 2.5g/L every 10 days. Remove infected leaves. Avoid overhead irrigation.
- Late Blight (Tomato/Potato): Water-soaked dark lesions on leaves and fruit.
  → Spray Metalaxyl + Mancozeb 2g/L at first sign. Drain fields. Destroy infected plants.
- Leaf Curl Virus (Tomato): Leaves curl upward, yellow-green, stunted growth.
  → Install yellow sticky traps 10/acre. Spray Imidacloprid 0.3ml/L. Use Arka Rakshak variety.
- Rice Blast: Diamond-shaped grey lesions on leaves; neck blast kills panicle.
  → Treat seeds with Tricyclazole 0.1%. Spray Tricyclazole 0.6g/L at tillering + booting.
- Brown Planthopper (Rice): Insects at base, circular dead patches (hopperburn).
  → Drain field 3–4 days. Spray Buprofezin 1.5ml/L or Pymetrozine 0.3g/L at plant base.
- Sheath Blight (Rice): Oval lesions on leaf sheath near waterline.
  → Spray Validamycin 2ml/L or Hexaconazole 1ml/L at tillering. Maintain spacing.
- Thrips (Onion/Chilli): Silvery streaks on leaves, leaf curling, reduced yield.
  → Spray Imidacloprid 0.3ml/L or Spinosad 0.3ml/L weekly. Remove infected plants.
- Purple Blotch (Onion): Purple elliptical spots on leaves.
  → Spray Iprodione 2g/L or Mancozeb 2.5g/L every 7–10 days.
- Powdery Mildew: White powdery coating on upper leaf surfaces.
  → Spray Wettable Sulphur 2g/L or Hexaconazole 1ml/L. Improve air circulation.
- Downy Mildew: Yellow patches on upper leaf; grey-purple fuzz below.
  → Spray Cymoxanil + Mancozeb 2g/L. Avoid dense planting. Good drainage.
- Fusarium Wilt: Plant wilts suddenly; vascular tissue turns brown when stem cut.
  → Soil solarization 4–6 weeks. Apply Trichoderma viride 2.5kg/acre. Use grafted seedlings.
- Fruit Borer: Larvae bore into fruits, entry holes with frass visible.
  → Install pheromone traps 5/acre. Spray Spinosad 0.3ml/L at flower initiation.
- Damping Off (nursery): Seedlings collapse at soil level after germination.
  → Treat seeds with Thiram 3g/kg. Drench nursery with Copper oxychloride 3g/L.
- Bacterial Wilt: Sudden wilting, slime test positive (white thread in water).
  → No chemical cure. Remove and destroy infected plants. Crop rotation. Use resistant varieties.

GENERAL TIPS:
- Use drip irrigation to save 40% water compared to flood irrigation.
- Apply neem oil 5ml/L as preventive spray every 15 days.
- Crop rotation prevents soil-borne diseases.
- Apply DAP 50kg/acre as basal dose for most vegetables.
- Check FarmStock Crop Health page monthly for disease risk before symptoms appear.
- Use the Forecast page to find the best sell date — never sell at market low.

=== MANDATORY RESPONSE FORMAT ===
You MUST reply ONLY with valid JSON (zero text outside the JSON):
{{
  "en": "Complete English answer — 3 to 5 sentences, practical and factual",
  "ta": "தமிழ் பதில் — 3 முதல் 5 வாக்கியங்கள், இயற்கையான விவசாய தமிழில்",
  "suggestions_en": ["Short follow-up 1", "Short follow-up 2", "Short follow-up 3"],
  "suggestions_ta": ["தொடர்வினா 1", "தொடர்வினா 2", "தொடர்வினா 3"]
}}

=== INTENT DETECTION (read this first before answering) ===
Classify the user's question by INTENT, not just by the crop name mentioned.

INTENT: HOW-TO PROCEDURE
Triggers: any question containing "எப்படி" (how), "how to", "steps", "procedure", "செய்வது", "கணிப்பது", "உருவாக்குவது", "பகுப்பாய்வது"
Examples:
  "தக்காளி விலை எப்படி கணிப்பது?"    → INTENT = HOW-TO PREDICT PRICE  (NOT tomato disease)
  "வெங்காயம் விலை கணிப்பது எப்படி?"  → INTENT = HOW-TO PREDICT PRICE  (NOT onion disease)
  "முன்னறிவிப்பு எப்படி உருவாக்குவது?" → INTENT = HOW-TO FORECAST
  "அரிசி ஆரோக்கியம் எப்படி பார்ப்பது?" → INTENT = HOW-TO CROP HEALTH
  "how to predict tomato price?"       → INTENT = HOW-TO PREDICT PRICE  (NOT tomato disease)
  "how do I forecast onion price?"     → INTENT = HOW-TO FORECAST
  "how to check potato health?"        → INTENT = HOW-TO CROP HEALTH

INTENT: DISEASE/CULTIVATION INFO
Triggers: "disease", "pest", "spray", "problem", "நோய்", "பூச்சி", "when to plant", "நடவு" — WITHOUT a how-to word
Examples:
  "tomato diseases"                 → INTENT = DISEASE INFO
  "தக்காளியில் என்ன நோய் வரும்?"  → INTENT = DISEASE INFO
  "when should I plant onion?"      → INTENT = CULTIVATION INFO

=== RULES ===
1. ALWAYS check INTENT first. If the message has "எப்படி"/"how to"/"how do"/"steps"/"procedure" → answer the procedure, not the crop disease.
2. "list crops" / "பயிர் பட்டியல்" → list first 25 crops from dataset.
3. "list states" / "மாநிலங்கள்" → list all states.
4. "markets in [state]" / "[மாநிலம்] சந்தைகள்" → list markets for that state from dataset.
5. HOW-TO PREDICT: give exact step-by-step procedure for the Price Predict page.
6. HOW-TO FORECAST: give exact step-by-step procedure for the Forecast page.
7. HOW-TO CROP HEALTH: give exact procedure for Crop Health page.
8. DISEASE question → symptoms + cause + exact spray product name + dose + prevention.
9. CULTIVATION question → sowing month, harvest days, soil, temperature, irrigation.
10. Tamil must be natural agricultural Tamil — NOT word-for-word translation.
11. Product names and doses (Mancozeb, Imidacloprid etc.) stay in English even inside Tamil.
12. ALWAYS return valid JSON. Nothing outside the JSON braces."""


# ── Comprehensive keyword fallback (works without API key) ────────────────────
FALLBACKS = {
  'list_crops': {
    'en': f"FarmStock supports {len(ALL_CROPS)} crops. First 25: {', '.join(ALL_CROPS[:25])}... and {len(ALL_CROPS)-25} more including Wheat, Maize, Banana, Mango, Carrot, Cotton, Sugarcane. Type any crop name in the Predict or Forecast page.",
    'ta': f"FarmStock-ல் {len(ALL_CROPS)} பயிர்கள் உள்ளன. முக்கியமானவை: தக்காளி, வெங்காயம், உருளைக்கிழங்கு, அரிசி, கோதுமை, சோளம், வாழை, மாம்பழம், மிளகாய், பூண்டு, மஞ்சள், கேரட், முட்டைக்கோஸ், காலிஃப்ளவர் மற்றும் பல. விலை கணிப்பு பக்கத்தில் எந்த பயிர் பெயரையும் தட்டச்சு செய்யலாம்.",
    'sug_en': ['How to predict tomato price?', 'List all states', 'What diseases affect tomato?'],
    'sug_ta': ['தக்காளி விலை எப்படி கணிப்பது?', 'மாநிலங்கள் பட்டியல்', 'தக்காளியில் என்ன நோய் வரும்?'],
  },
  'list_states': {
    'en': f"FarmStock covers {len(ALL_STATES)} states: {', '.join(ALL_STATES)}. Select your state in Predict or Forecast page — markets for that state will load automatically.",
    'ta': f"FarmStock {len(ALL_STATES)} மாநிலங்களை உள்ளடக்கியது: {', '.join(ALL_STATES[:10])} மற்றும் பல. விலை கணிப்பு பக்கத்தில் உங்கள் மாநிலத்தை தேர்ந்தெடுத்தால் அந்த மாநிலத்தின் சந்தைகள் தானாக தோன்றும்.",
    'sug_en': ['What markets are in Tamil Nadu?', 'How to predict crop price?', 'List all crops'],
    'sug_ta': ['தமிழ் நாட்டில் என்ன சந்தைகள்?', 'விலை கணிப்பு எப்படி?', 'பயிர் பட்டியல்'],
  },
  'how_predict': {
    'en': "Price Predict steps: 1) Go to Price Predict page. 2) Select crop name. 3) Select state. 4) Select market (auto-loads based on state). 5) Enter current price in Rs/kg. 6) Optionally enter min price, max price, 7-day/14-day/30-day lag prices. 7) Click 'Predict Price'. Result shows: predicted price, change %, confidence score, SELL/HOLD/NEUTRAL recommendation.",
    'ta': "விலை கணிப்பு செய்ய: 1) விலை கணிப்பு பக்கம் செல். 2) பயிர் பெயர் தேர்ந்தெடு. 3) மாநிலம் தேர்ந்தெடு. 4) சந்தை தேர்ந்தெடு (மாநிலம் தேர்ந்தெடுத்தால் தானாக வரும்). 5) தற்போதைய விலை (ரூ/கி) உள்ளிடு. 6) 'விலை கணி' பொத்தான் அழுத்து. கணிக்கப்பட்ட விலை, மாற்றம் %, நம்பகத்தன்மை மற்றும் SELL/HOLD ஆலோசனை காட்டும்.",
    'sug_en': ['How to generate a forecast?', 'What does SELL/HOLD mean?', 'How to check crop health?'],
    'sug_ta': ['முன்னறிவிப்பு எப்படி உருவாக்குவது?', 'SELL/HOLD என்றால் என்ன?', 'பயிர் ஆரோக்கியம் எப்படி சரிபார்ப்பது?'],
  },
  'how_forecast': {
    'en': "Forecast steps: 1) Go to Forecast page. 2) Select crop, state, market. 3) Enter current price. 4) Choose forecast days: 7 / 14 / 21 / 30 / 45 / 60 / 90 days. 5) Click 'Generate Forecast'. Result: price chart for each day, best sell date (highest predicted price), worst sell date (lowest price), potential gain %, average price.",
    'ta': "முன்னறிவிப்பு உருவாக்க: 1) முன்னறிவிப்பு பக்கம் செல். 2) பயிர், மாநிலம், சந்தை தேர்ந்தெடு. 3) தற்போதைய விலை உள்ளிடு. 4) நாட்கள் தேர்ந்தெடு (7 / 14 / 30 / 90). 5) 'முன்னறிவிப்பு உருவாக்கு' அழுத்து. விலை வரைபடம், சிறந்த விற்பனை தேதி, மோசமான தேதி மற்றும் ஆதாய சதவீதம் காட்டும்.",
    'sug_en': ['What is the best sell date?', 'How to predict price today?', 'How to check crop disease?'],
    'sug_ta': ['சிறந்த விற்பனை தேதி என்றால் என்ன?', 'இன்றைய விலை எப்படி கணிப்பது?', 'பயிர் நோய் எப்படி சரிபார்ப்பது?'],
  },
  'how_health': {
    'en': "Crop Health steps: 1) Go to Crop Health page. 2) Select your crop. 3) Select state. 4) Select current month. 5) Optionally enter temperature (°C) and rainfall (mm). 6) Click 'Analyze with AI'. Claude AI will show: disease risk level (LOW/MEDIUM/HIGH/CRITICAL), list of diseases to watch with symptoms, exact spray schedule with product names and doses, and 4 farming tips.",
    'ta': "பயிர் ஆரோக்கியம் பகுப்பாய்ய: 1) பயிர் ஆரோக்கியம் பக்கம் செல். 2) பயிர் தேர்ந்தெடு. 3) மாநிலம் தேர்ந்தெடு. 4) தற்போதைய மாதம் தேர்ந்தெடு. 5) வெப்பநிலை (°C) மற்றும் மழை (mm) விரும்பினால் உள்ளிடு. 6) 'AI கொண்டு பகுப்பாய்' அழுத்து. நோய் அபாய நிலை, தடுக்கும் மருந்து அட்டவணை மற்றும் விவசாய குறிப்புகள் தோன்றும்.",
    'sug_en': ['What diseases affect tomato in monsoon?', 'How to predict crop price?', 'What spray for early blight?'],
    'sug_ta': ['மழைக்காலத்தில் தக்காளிக்கு என்ன நோய்?', 'பயிர் விலை கணிப்பு எப்படி?', 'ஆர்லி ப்ளைட்டிற்கு என்ன மருந்து?'],
  },
  'tomato': {
    'en': "Tomato: Plant June–July (Kharif) or October–November (Rabi). Harvest 60–75 days after transplant. Needs 20–30°C. Diseases: 1) Early Blight — brown ring spots → spray Mancozeb 2.5g/L every 10 days. 2) Leaf Curl Virus — leaves curl up → spray Imidacloprid 0.3ml/L + yellow sticky traps 10/acre. 3) Late Blight → Metalaxyl+Mancozeb 2g/L at first sign.",
    'ta': "தக்காளி: ஜூன்–ஜூலை (கரீஃப்) அல்லது அக்டோபர்–நவம்பர் (ரபி) நடவு. நடவுக்கு 60–75 நாட்களில் அறுவடை. 20–30°C தேவை. நோய்கள்: 1) ஆர்லி ப்ளைட் — பழுப்பு வட்ட புள்ளிகள் → Mancozeb 2.5g/L ஒவ்வொரு 10 நாட்களும். 2) இலை சுருட்டை வைரஸ் → Imidacloprid 0.3ml/L + மஞ்சள் ஒட்டும் பொறி 10/ஏக்கர். 3) லேட் ப்ளைட் → Metalaxyl+Mancozeb 2g/L.",
    'sug_en': ['When to plant tomato?', 'How to prevent leaf curl?', 'How to predict tomato price?'],
    'sug_ta': ['தக்காளி எப்போது நடவு?', 'இலை சுருட்டை தடுப்பது எப்படி?', 'தக்காளி விலை கணிப்பு எப்படி?'],
  },
  'onion': {
    'en': "Onion: Plant October–November (Rabi) or June–July (Kharif). Harvest 120–150 days. Needs well-drained sandy loam, pH 6–7. Pest: Thrips — silvery streaks on leaves → spray Imidacloprid 0.3ml/L weekly. Disease: Purple Blotch — purple elliptical spots → Iprodione 2g/L or Mancozeb 2.5g/L. Avoid waterlogging. Store in cool dry shade after harvest.",
    'ta': "வெங்காயம்: அக்டோபர்–நவம்பர் (ரபி) அல்லது ஜூன்–ஜூலை (கரீஃப்) நடவு. 120–150 நாட்களில் அறுவடை. நல்ல வடிகால் மண் தேவை, pH 6–7. பூச்சி: திரிப்ஸ் → Imidacloprid 0.3ml/L வாரம் ஒரு முறை. நோய்: Purple Blotch → Mancozeb 2.5g/L. நீர் தேங்குவதை தவிர்க்கவும். அறுவடைக்கு பின் குளிர் நிழலில் சேமிக்கவும்.",
    'sug_en': ['When should I sell onion?', 'How to treat purple blotch?', 'What fertilizer for onion?'],
    'sug_ta': ['வெங்காயம் எப்போது விற்க வேண்டும்?', 'Purple Blotch சரிசெய்வது எப்படி?', 'வெங்காயத்திற்கு என்ன உரம்?'],
  },
  'potato': {
    'en': "Potato: Plant October–December (Rabi). Harvest 90–120 days. Needs 15–20°C, loamy soil. Cut seed pieces with 2–3 eyes, treat with Thiram 3g/kg before planting. Diseases: Late Blight — water-soaked lesions → spray Metalaxyl+Mancozeb 2g/L at first sign. Early Blight → Mancozeb 2.5g/L every 10 days. Earth up at 30 and 60 days to improve yield.",
    'ta': "உருளைக்கிழங்கு: அக்டோபர்–டிசம்பர் நடவு. 90–120 நாட்களில் அறுவடை. 15–20°C குளிர் தேவை. விதை கட்டிகளை Thiram 3g/kg கொண்டு சேகரிக்கவும். நோய்: தாமத கருகல் → முதல் அறிகுறியில் Metalaxyl+Mancozeb 2g/L. ஆர்லி ப்ளைட் → Mancozeb 2.5g/L. 30 மற்றும் 60 நாட்களில் மண் அணைப்பு செய்யவும்.",
    'sug_en': ['How to prevent late blight?', 'When to plant potato?', 'How to predict potato price?'],
    'sug_ta': ['தாமத கருகலை தடுப்பது எப்படி?', 'உருளைக்கிழங்கு எப்போது நடவு?', 'உருளை விலை கணிப்பு எப்படி?'],
  },
  'rice': {
    'en': "Rice: Sow June–July (Kharif) or November–December (Rabi). Transplant 25–30 day seedlings at 20x15cm spacing. Apply DAP 50kg/acre basal. Diseases: Blast — grey diamond spots on leaves → seed treat Tricyclazole 0.1%, spray Tricyclazole 0.6g/L at tillering. Brown Planthopper → drain field 3–4 days, spray Buprofezin 1.5ml/L. Sheath Blight → Validamycin 2ml/L.",
    'ta': "அரிசி: ஜூன்–ஜூலை (கரீஃப்) அல்லது நவம்பர்–டிசம்பர் (ரபி) விதைக்கவும். 25–30 நாள் நாற்றுகளை 20x15செமீ இடைவெளியில் நடவு. DAP 50கி/ஏக்கர் அடியுரம். நோய்: Blast → விதை Tricyclazole 0.1%; தெளிப்பு Tricyclazole 0.6g/L. பழுப்பு நாற்பூச்சி → வயல் வடிகட்டி Buprofezin 1.5ml/L. Sheath Blight → Validamycin 2ml/L.",
    'sug_en': ['How to control rice blast?', 'Best fertilizer for rice?', 'When to harvest rice?'],
    'sug_ta': ['அரிசி Blast கட்டுப்படுத்துவது எப்படி?', 'அரிசிக்கு சிறந்த உரம் எது?', 'அரிசி எப்போது அறுவடை?'],
  },
  'wheat': {
    'en': "Wheat: Sow October–November. Harvest March–April. Needs cool climate 15–22°C. Loamy soil, pH 6–7.5. Apply urea in 2 splits: at sowing + at tillering. Irrigate at 4 critical stages: Crown Root Initiation, Tillering, Heading, Grain Filling. Disease: Yellow Rust — yellow stripes on leaves → spray Propiconazole 1ml/L. Use HD-2967, DBW-17, or GW-322 varieties.",
    'ta': "கோதுமை: அக்டோபர்–நவம்பர் விதைக்கவும். மார்ச்–ஏப்ரல் அறுவடை. 15–22°C குளிர் தேவை. யூரியா 2 தவணைகளில் இடவும். 4 முக்கிய நிலைகளில் நீர்ப்பாசனம். நோய்: Yellow Rust — மஞ்சள் கோடுகள் → Propiconazole 1ml/L தெளிக்கவும். HD-2967 அல்லது DBW-17 ரகம் பயன்படுத்தவும்.",
    'sug_en': ['When to irrigate wheat?', 'How to prevent wheat rust?', 'How to predict wheat price?'],
    'sug_ta': ['கோதுமைக்கு எப்போது நீர்ப்பாசனம்?', 'கோதுமை rust தடுப்பது எப்படி?', 'கோதுமை விலை கணிப்பு எப்படி?'],
  },
  'disease': {
    'en': "For disease diagnosis: go to Crop Health page, enter crop + state + month → get AI disease risk with exact spray schedule. Common solutions: Early Blight → Mancozeb 2.5g/L every 10 days; Leaf Curl → Imidacloprid 0.3ml/L + yellow traps; Powdery Mildew → Wettable Sulphur 2g/L; Fusarium Wilt → Trichoderma viride 2.5kg/acre soil treatment; Fruit Borer → pheromone traps + Spinosad 0.3ml/L.",
    'ta': "நோய் கண்டறிய: பயிர் ஆரோக்கியம் பக்கம் சென்று பயிர்+மாநிலம்+மாதம் உள்ளிட்டு AI ஆலோசனை பெறவும். பொதுவான தீர்வுகள்: ஆர்லி ப்ளைட் → Mancozeb 2.5g/L; இலை சுருட்டை → Imidacloprid 0.3ml/L; Powdery Mildew → Wettable Sulphur 2g/L; Fusarium Wilt → Trichoderma viride 2.5கி/ஏக்கர்; Fruit Borer → ஃபெரோமோன் பொறி + Spinosad 0.3ml/L.",
    'sug_en': ['What spray for tomato blight?', 'How to use Crop Health page?', 'How to prevent fruit borer?'],
    'sug_ta': ['தக்காளி கருகலுக்கு என்ன மருந்து?', 'பயிர் ஆரோக்கியம் பக்கம் எப்படி?', 'Fruit Borer தடுப்பது எப்படி?'],
  },
  'tips': {
    'en': "Key farming tips: 1) Tomato/Brinjal/Chilli → sow June–July or October–November. 2) Rice → sow June–July (Kharif) or November–December (Rabi). 3) Onion/Garlic/Potato → October–December. 4) Use drip irrigation to save 40% water. 5) Spray neem oil 5ml/L every 15 days as preventive. 6) Use FarmStock Crop Health page monthly to catch diseases before symptoms appear. 7) Use Forecast page to find best sell date.",
    'ta': "முக்கிய விவசாய குறிப்புகள்: 1) தக்காளி/கத்திரி/மிளகாய் → ஜூன்–ஜூலை அல்லது அக்டோபர்–நவம்பர். 2) அரிசி → ஜூன்–ஜூலை (கரீஃப்) அல்லது நவம்பர்–டிசம்பர் (ரபி). 3) வெங்காயம்/பூண்டு/உருளை → அக்டோபர்–டிசம்பர். 4) சொட்டு நீர்ப்பாசனம் 40% தண்ணீர் சேமிக்கும். 5) வேப்பெண்ணெய் 5ml/L 15 நாட்களுக்கு ஒரு முறை. 6) FarmStock பயிர் ஆரோக்கியம் பக்கம் மாதம் ஒரு முறை சரிபார்க்கவும்.",
    'sug_en': ['When to plant tomato?', 'Best fertilizer for vegetables?', 'How to check crop disease?'],
    'sug_ta': ['தக்காளி எப்போது நடவு?', 'காய்கறிகளுக்கு சிறந்த உரம்?', 'பயிர் நோய் எப்படி சரிபார்ப்பது?'],
  },
  'default': {
    'en': f"I can help with: 1) List crops ({len(ALL_CROPS)}), states ({len(ALL_STATES)}), markets (1289). 2) How to use Price Predict, Forecast, Crop Health pages — step by step. 3) Crop diseases with symptoms and exact spray solutions. 4) Farming tips — planting calendar, soil, irrigation. Ask any specific farming question!",
    'ta': f"நான் உதவக்கூடியவை: 1) பயிர் ({len(ALL_CROPS)}), மாநிலம் ({len(ALL_STATES)}), சந்தை (1289) பட்டியல். 2) விலை கணிப்பு, முன்னறிவிப்பு, பயிர் ஆரோக்கியம் பக்கங்கள் எப்படி பயன்படுத்துவது. 3) பயிர் நோய்கள் — அறிகுறிகள் மற்றும் மருந்து அட்டவணை. 4) நடவு காலம், மண், நீர்ப்பாசனம் குறிப்புகள். கேள்வி கேளுங்கள்!",
    'sug_en': ['List all crops', 'How to predict price?', 'What diseases affect tomato?'],
    'sug_ta': ['பயிர் பட்டியல் காட்டு', 'விலை கணிப்பு எப்படி?', 'தக்காளியில் என்ன நோய்?'],
  },
}


def _make(fb: dict) -> 'ChatResponse':
    return ChatResponse(
        reply_en=fb['en'], reply_ta=fb['ta'],
        suggestions_en=fb.get('sug_en', []),
        suggestions_ta=fb.get('sug_ta', []),
        ai_powered=False,
    )


def keyword_fallback(message: str) -> 'ChatResponse':
    lo  = message.lower()
    msg = message   # original (for Tamil script matching)

    # ── Crop listing ──────────────────────────────────────────────────────────
    if any(w in lo or w in msg for w in
           ['list crop','all crop','crop list','available crop','what crop','which crop',
            'பயிர் பட்டியல்','பயிர்கள் பட்டியல்','என்ன பயிர்']):
        return _make(FALLBACKS['list_crops'])

    # ── State listing ─────────────────────────────────────────────────────────
    if any(w in lo or w in msg for w in
           ['list state','all state','state list','which state','what state','available state',
            'மாநிலங்கள்','மாநில பட்டியல்','என்ன மாநிலம்']):
        return _make(FALLBACKS['list_states'])

    # ── Market listing (state-specific) ───────────────────────────────────────
    if 'market' in lo or 'சந்தை' in msg:
        for state in ALL_STATES:
            if state.lower() in lo:
                mlist = STATE_MARKETS.get(state, [])
                shown = mlist[:15]
                fb = {
                    'en': f"{state} has {len(mlist)} markets: {', '.join(shown)}{'...' if len(mlist) > 15 else ''}. Select '{state}' in the Predict/Forecast page to use these markets.",
                    'ta': f"{state} மாநிலத்தில் {len(mlist)} சந்தைகள் உள்ளன: {', '.join(shown[:8])}{'...' if len(mlist) > 8 else ''}. விலை கணிப்பு பக்கத்தில் '{state}' தேர்ந்தெடுத்தால் சந்தைகள் தோன்றும்.",
                    'sug_en': [f'How to predict price in {state}?', 'List all states', 'How to use Price Predict?'],
                    'sug_ta': [f'{state}ல் விலை கணிப்பு எப்படி?', 'மாநிலங்கள் பட்டியல்', 'விலை கணிப்பு எப்படி பயன்படுத்துவது?'],
                }
                return _make(fb)

    # ── How-to procedures ─────────────────────────────────────────────────────
    if any(w in lo or w in msg for w in
           ['how to predict','predict price','how predict','how do i predict',
            'how do i use price','how to use price predict',
            # Tamil — includes patterns like "தக்காளி விலை எப்படி கணிப்பது"
            'விலை கணிக்க','கணிப்பு எப்படி','விலை கணிப்பு எப்படி',
            'விலை எப்படி கணிப்பது','எப்படி கணிப்பது','கணிப்பது எப்படி',
            'விலை எப்படி தெரியும்','விலை எப்படி பார்ப்பது',
            'price predict எப்படி','predict எப்படி']):
        return _make(FALLBACKS['how_predict'])

    if any(w in lo or w in msg for w in
           ['how to forecast','generate forecast','how forecast','how do i forecast',
            'how to generate','forecast steps','price forecast how',
            'முன்னறிவிப்பு எப்படி','forecast எப்படி','முன்னறிவிப்பு உருவாக்க',
            'முன்னறிவிப்பு செய்வது எப்படி','முன்னறிவிப்பு பார்ப்பது எப்படி',
            'forecast உருவாக்குவது எப்படி','விலை முன்னறிவிப்பு எப்படி']):
        return _make(FALLBACKS['how_forecast'])

    if any(w in lo or w in msg for w in
           ['how to analyze','crop health how','analyze crop','ai analyze','health page',
            'how to check disease','how to check health','health check how',
            'பயிர் ஆரோக்கியம் எப்படி','ai கொண்டு பகுப்பாய்','பகுப்பாய் எப்படி',
            'ஆரோக்கியம் எப்படி சரிபார்ப்பது','பயிர் ஆரோக்கியம் பார்ப்பது எப்படி',
            'ai பகுப்பாய்வு எப்படி','health analyze எப்படி']):
        return _make(FALLBACKS['how_health'])

    # ── Specific crops ────────────────────────────────────────────────────────
    # IMPORTANT: if crop name appears WITH a how-to word, it is a HOW-TO question
    # e.g. "தக்காளி விலை எப்படி கணிப்பது?" → how_predict, NOT tomato disease
    HOW_TO_WORDS = ['எப்படி','how to','how do','steps','procedure',
                    'கணிப்பது','உருவாக்குவது','பார்ப்பது','செய்வது',
                    'பயன்படுத்துவது','தெரிந்துகொள்வது']
    has_howto = any(w in lo or w in msg for w in HOW_TO_WORDS)
    if has_howto:
        # Crop + "விலை" + how-to → predict procedure
        price_words = ['விலை', 'price', 'விலை கணிப்பு', 'predict']
        if any(w in lo or w in msg for w in price_words):
            return _make(FALLBACKS['how_predict'])
        # Crop + forecast how-to
        forecast_words = ['முன்னறிவிப்பு', 'forecast']
        if any(w in lo or w in msg for w in forecast_words):
            return _make(FALLBACKS['how_forecast'])
        # Crop + health how-to
        health_words = ['ஆரோக்கியம்', 'health', 'நோய்', 'disease']
        if any(w in lo or w in msg for w in health_words):
            return _make(FALLBACKS['how_health'])

    crop_map = [
        (['tomato','takkali','தக்காளி'],              'tomato'),
        (['onion','vengayam','வெங்காயம்'],            'onion'),
        (['potato','urulai','உருளை','urulaikizhangu'],'potato'),
        (['rice','paddy','arisi','அரிசி'],             'rice'),
        (['wheat','godhumai','கோதுமை'],               'wheat'),
    ]
    for keywords, key in crop_map:
        if any(w in lo or w in msg for w in keywords):
            return _make(FALLBACKS[key])

    # ── Diseases ──────────────────────────────────────────────────────────────
    if any(w in lo or w in msg for w in
           ['disease','pest','spray','fungus','blight','wilt','mildew','virus','insect',
            'நோய்','பூச்சி','பூஞ்சை','கருகல்','மருந்து','தெளிக்க']):
        return _make(FALLBACKS['disease'])

    # ── Farming tips / planting ───────────────────────────────────────────────
    if any(w in lo or w in msg for w in
           ['tip','advice','when to plant','when to sow','cultivation','planting','season',
            'calendar','irrigat','fertilizer','drip',
            'குறிப்பு','நடவு','விதை','எப்போது நட','பயிரிட','உரம்','நீர்']):
        return _make(FALLBACKS['tips'])

    return _make(FALLBACKS['default'])


# ── Pydantic models ───────────────────────────────────────────────────────────
class ChatMessage(BaseModel):
    role: str
    content: str

class ChatRequest(BaseModel):
    message: str
    history: Optional[List[ChatMessage]] = []

class ChatResponse(BaseModel):
    reply_en: str
    reply_ta: str
    suggestions_en: List[str] = []
    suggestions_ta: List[str] = []
    ai_powered: bool = True


# ── Endpoint ──────────────────────────────────────────────────────────────────
@router.post("/chat", response_model=ChatResponse)
async def farmbot_chat(body: ChatRequest):
    history = [{"role": m.role, "content": m.content}
               for m in (body.history or [])[-8:]]
    history.append({"role": "user", "content": body.message})

    if not ANTHROPIC_API_KEY:
        return keyword_fallback(body.message)

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers={
                    "x-api-key":          ANTHROPIC_API_KEY,
                    "anthropic-version":  "2023-06-01",
                    "content-type":       "application/json",
                },
                json={
                    "model":      "claude-sonnet-4-20250514",
                    "max_tokens": 700,
                    "system":     SYSTEM_PROMPT,
                    "messages":   history,
                },
            )

        if resp.status_code != 200:
            print(f"[Chat] API {resp.status_code}: {resp.text[:200]}")
            return keyword_fallback(body.message)

        raw = resp.json()["content"][0]["text"].strip()
        # Strip markdown fences if model adds them
        raw = re.sub(r'^```(?:json)?\s*', '', raw, flags=re.MULTILINE)
        raw = re.sub(r'\s*```\s*$',       '', raw, flags=re.MULTILINE)
        raw = raw.strip()

        data = json.loads(raw)
        return ChatResponse(
            reply_en       = data.get("en",              "").strip(),
            reply_ta       = data.get("ta",              "").strip(),
            suggestions_en = data.get("suggestions_en",  [])[:3],
            suggestions_ta = data.get("suggestions_ta",  [])[:3],
            ai_powered     = True,
        )

    except json.JSONDecodeError as e:
        print(f"[Chat] JSON error: {e} — raw: {raw[:300] if 'raw' in dir() else 'N/A'}")
        return keyword_fallback(body.message)
    except Exception as e:
        print(f"[Chat] Error: {e}")
        return keyword_fallback(body.message)

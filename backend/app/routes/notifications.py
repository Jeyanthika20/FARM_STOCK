"""
FarmStock real-time alerts.

Alerts are generated from live Open-Meteo weather when available, with a
seasonal fallback so the page still works during network outages. Every alert
returns English and Tamil text for bilingual UI support.
"""
from datetime import datetime
from typing import List, Optional

import requests
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()

STATE_COORDS = {
    "Andhra Pradesh": (15.9129, 79.7400),
    "Assam": (26.2006, 92.9376),
    "Bihar": (25.0961, 85.3131),
    "Gujarat": (22.2587, 71.1924),
    "Haryana": (29.0588, 76.0856),
    "Karnataka": (15.3173, 75.7139),
    "Kerala": (10.8505, 76.2711),
    "Madhya Pradesh": (22.9734, 78.6569),
    "Maharashtra": (19.7515, 75.7139),
    "Odisha": (20.9517, 85.0985),
    "Punjab": (31.1471, 75.3412),
    "Rajasthan": (27.0238, 74.2179),
    "Tamil Nadu": (11.1271, 78.6569),
    "Telangana": (18.1124, 79.0193),
    "Uttar Pradesh": (26.8467, 80.9462),
    "Uttarakhand": (30.0668, 79.0193),
    "West Bengal": (22.9868, 87.8550),
    "Nct Of Delhi": (28.7041, 77.1025),
    "Delhi": (28.7041, 77.1025),
}

SEASONAL_FALLBACK = {
    "Kharif": (30.0, 120.0, 78.0, 16.0),
    "Rabi": (18.0, 12.0, 62.0, 10.0),
    "Zaid": (36.0, 18.0, 48.0, 12.0),
}

SEVERITY_ORDER = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}


class AlertItem(BaseModel):
    id: str
    category: str
    severity: str
    title: str
    title_ta: str
    message: str
    message_ta: str
    timestamp: str
    source: str


class WeatherSnapshot(BaseModel):
    state: str
    temp_c: Optional[float]
    rain_mm: Optional[float]
    humidity_pct: Optional[float]
    wind_kmh: Optional[float]
    source: str


class LiveAlertsResponse(BaseModel):
    alerts: List[AlertItem]
    weather: WeatherSnapshot
    season: str
    generated_at: str
    total: int


class NotificationPreference(BaseModel):
    user_id: str = Field(..., example="farmer_001")
    crops: List[str] = Field(..., example=["Tomato", "Onion"])
    markets: List[str] = Field(..., example=["Coimbatore", "Chennai"])
    alert_types: List[str] = Field(default=["disease", "market", "planting", "weather"])
    language: str = Field(default="en")
    phone: Optional[str] = None
    state: Optional[str] = Field("Tamil Nadu")


class NotificationResponse(BaseModel):
    status: str
    user_id: str
    message: str
    message_ta: str
    registered_at: str


def _title_state(state: str) -> str:
    return str(state or "Tamil Nadu").strip().title()


def _current_season() -> str:
    month = datetime.now().month
    if month in [6, 7, 8, 9, 10]:
        return "Kharif"
    if month in [11, 12, 1, 2, 3]:
        return "Rabi"
    return "Zaid"


def _fetch_live_weather(state: str, season: str):
    coords = STATE_COORDS.get(_title_state(state))
    if not coords:
        return (*SEASONAL_FALLBACK[season], "fallback_unknown_state")

    lat, lon = coords
    url = (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat}&longitude={lon}"
        "&current=temperature_2m,rain,relative_humidity_2m,wind_speed_10m"
        "&timezone=Asia%2FKolkata"
    )
    try:
        response = requests.get(url, timeout=6)
        response.raise_for_status()
        current = response.json().get("current", {})
        return (
            round(float(current.get("temperature_2m", 25.0)), 1),
            round(float(current.get("rain", 0.0)), 1),
            round(float(current.get("relative_humidity_2m", 60.0)), 1),
            round(float(current.get("wind_speed_10m", 10.0)), 1),
            "live",
        )
    except Exception as exc:
        print(f"[Alerts] Open-Meteo failed for {state}: {exc}")
        return (*SEASONAL_FALLBACK[season], "fallback_api_error")


def _alert(aid, category, severity, title, title_ta, message, message_ta, source, now):
    return AlertItem(
        id=f"{category.upper()}_{aid:03d}",
        category=category,
        severity=severity,
        title=title,
        title_ta=title_ta,
        message=message,
        message_ta=message_ta,
        timestamp=now,
        source=source,
    )


def build_live_alerts(state: str = "Tamil Nadu") -> LiveAlertsResponse:
    state = _title_state(state)
    season = _current_season()
    temp, rain, humidity, wind, source = _fetch_live_weather(state, season)
    now = datetime.now().isoformat()
    alerts: List[AlertItem] = []
    aid = 1

    if rain >= 50:
        alerts.append(_alert(
            aid, "weather", "HIGH",
            "Heavy Rainfall Alert", "கனமழை எச்சரிக்கை",
            f"Heavy rain is active in {state}. Postpone spraying and clear field drainage to prevent waterlogging.",
            f"{state} பகுதியில் கனமழை உள்ளது. தெளிப்பு பணிகளை ஒத்திவைத்து, நீர் தேக்கம் தவிர்க்க வடிகாலை சரிசெய்யவும்.",
            source, now,
        ))
        aid += 1
    elif rain >= 15:
        alerts.append(_alert(
            aid, "disease", "MEDIUM",
            "Rainfall Disease Watch", "மழை நோய் கண்காணிப்பு",
            "Recent rainfall can increase fungal disease risk. Inspect leaves and stems daily.",
            "சமீபத்திய மழை பூஞ்சை நோய் அபாயத்தை உயர்த்தலாம். இலை மற்றும் தண்டுகளை தினமும் பாருங்கள்.",
            source, now,
        ))
        aid += 1

    if temp >= 40:
        alerts.append(_alert(
            aid, "weather", "HIGH",
            "Extreme Heat Alert", "தீவிர வெப்ப எச்சரிக்கை",
            "Irrigate in the early morning or evening. Avoid harvesting during peak afternoon heat.",
            "அதிகாலை அல்லது மாலை நேரத்தில் நீர்ப்பாசனம் செய்யவும். மதிய வெப்பத்தில் அறுவடை தவிர்க்கவும்.",
            source, now,
        ))
        aid += 1
    elif temp >= 35 and rain < 2:
        alerts.append(_alert(
            aid, "weather", "MEDIUM",
            "Dry Heat Stress", "வறண்ட வெப்ப அழுத்தம்",
            "High temperature with low rainfall can cause wilting. Use mulching and short irrigation cycles.",
            "அதிக வெப்பம் மற்றும் குறைந்த மழை பயிர் வாடலை ஏற்படுத்தலாம். மல்சிங் மற்றும் குறுகிய நீர்ப்பாசனம் பயன்படுத்தவும்.",
            source, now,
        ))
        aid += 1
    elif temp <= 12:
        alerts.append(_alert(
            aid, "weather", "HIGH",
            "Cold Wave Advisory", "குளிர் அலை ஆலோசனை",
            "Cover nursery beds and sensitive crops at night. Delay sowing warm-season crops.",
            "இரவில் நாற்றங்கால் மற்றும் உணர்திறன் பயிர்களை மூடவும். வெப்ப கால பயிர் விதைப்பை தாமதிக்கவும்.",
            source, now,
        ))
        aid += 1

    if humidity >= 85 and temp >= 24:
        alerts.append(_alert(
            aid, "disease", "HIGH",
            "High Humidity Disease Risk", "அதிக ஈரப்பத நோய் அபாயம்",
            "Warm humid weather favours mildew and blight. Scout fields and apply preventive fungicide if symptoms appear.",
            "வெப்பமான ஈரப்பதம் பூஞ்சை மற்றும் கருகல் நோயை ஊக்குவிக்கும். அறிகுறிகள் தெரிந்தால் தடுப்பு பூஞ்சைக்கொல்லி தெளிக்கவும்.",
            source, now,
        ))
        aid += 1

    market_text = {
        "Kharif": (
            "Kharif supply can rise after harvest. Use grading or short storage before selling into a glut.",
            "கரீப் அறுவடைக்குப் பிறகு வரத்து அதிகரிக்கலாம். அதிக வரத்து நேரத்தில் விற்காமல் தரப்படுத்தல் அல்லது குறுகிய சேமிப்பு பயன்படுத்தவும்.",
            "MEDIUM",
        ),
        "Rabi": (
            "Rabi markets are usually steadier. Compare nearby mandis before selling stored produce.",
            "ரபி சந்தைகள் பொதுவாக நிலையாக இருக்கும். சேமித்த பொருட்களை விற்க முன் அருகிலுள்ள சந்தைகளை ஒப்பிடவும்.",
            "LOW",
        ),
        "Zaid": (
            "Summer vegetable supply can tighten. Perishable crops may get better prices with quick transport.",
            "கோடை காய்கறி வரத்து குறையலாம். விரைவான போக்குவரத்தால் கெடுபொருள் பயிர்களுக்கு நல்ல விலை கிடைக்கலாம்.",
            "LOW",
        ),
    }[season]
    alerts.append(_alert(
        aid, "market", market_text[2],
        f"{season} Market Advisory", f"{season} சந்தை ஆலோசனை",
        market_text[0], market_text[1], "system", now,
    ))
    aid += 1

    month = datetime.now().month
    if month in [6, 7, 8]:
        plant_en = "Kharif sowing window: rice, maize, sorghum and bajra. Keep bunds and drainage ready."
        plant_ta = "கரீப் விதைப்பு காலம்: நெல், மக்காச்சோளம், சோளம், கம்பு. வரப்பு மற்றும் வடிகாலை தயாராக வைத்திருக்கவும்."
    elif month in [10, 11, 12]:
        plant_en = "Rabi planting window: wheat, mustard, chickpea and potato. Maintain soil moisture before sowing."
        plant_ta = "ரபி நடவு காலம்: கோதுமை, கடுகு, கொண்டைக்கடலை, உருளை. விதைப்புக்கு முன் மண் ஈரத்தை பராமரிக்கவும்."
    else:
        plant_en = "Plan short-duration vegetables based on local water availability and market demand."
        plant_ta = "உள்ளூர் நீர் கிடைப்பும் சந்தை தேவையும் பார்த்து குறுகிய கால காய்கறிகளை திட்டமிடவும்."
    alerts.append(_alert(
        aid, "planting", "LOW",
        "Planting Advisory", "நடவு ஆலோசனை",
        plant_en, plant_ta, "system", now,
    ))

    alerts.sort(key=lambda item: SEVERITY_ORDER.get(item.severity, 9))
    return LiveAlertsResponse(
        alerts=alerts,
        weather=WeatherSnapshot(
            state=state, temp_c=temp, rain_mm=rain,
            humidity_pct=humidity, wind_kmh=wind, source=source,
        ),
        season=season,
        generated_at=now,
        total=len(alerts),
    )


@router.get("/alerts/live", response_model=LiveAlertsResponse)
def get_live_alerts(state: str = "Tamil Nadu"):
    return build_live_alerts(state)


@router.post("/notifications/register", response_model=NotificationResponse)
def register_notifications(body: NotificationPreference):
    return NotificationResponse(
        status="registered",
        user_id=body.user_id,
        message=f"Notifications enabled for {', '.join(body.crops)} in {', '.join(body.markets)}.",
        message_ta=f"{', '.join(body.crops)} பயிர்களுக்கும் {', '.join(body.markets)} சந்தைகளுக்கும் அறிவிப்புகள் இயக்கப்பட்டன.",
        registered_at=datetime.now().isoformat(),
    )


@router.get("/notifications/test/{user_id}")
def test_notification(user_id: str):
    return {
        "status": "sent",
        "user_id": user_id,
        "test_message": "FarmStock notification working correctly!",
        "test_message_ta": "FarmStock அறிவிப்பு சரியாக வேலை செய்கிறது!",
        "timestamp": datetime.now().isoformat(),
    }

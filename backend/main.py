"""
FarmStock Backend v3 — FastAPI Entry Point
==========================================
NEW in v3:
  - WebSocket /ws/prices  → real-time price ticker
  - WebSocket /ws/alerts  → real-time crop health alerts
  - POST /api/notifications → push notification preferences
"""
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import uvicorn, asyncio, random
from datetime import datetime

from app.routes import predict, forecast, info, crop_health, notifications, chat
from app.routes.notifications import build_live_alerts
from app.services.model_service import ModelService
from app.services.websocket_manager import ConnectionManager
from dotenv import load_dotenv
from pathlib import Path
load_dotenv(dotenv_path=Path(r"D:\FARMSTOCK\backend\.env"))

manager = ConnectionManager()

@asynccontextmanager
async def lifespan(app: FastAPI):
    print(" FarmStock API v3 starting...")
    app.state.model_service = ModelService()
    app.state.model_service.load()
    app.state.ws_manager = manager
    print(" Ready — Swagger UI: http://localhost:8000/docs")
    yield
    print(" Shutting down.")

app = FastAPI(
    title="FarmStock Crop Price Prediction API",
    description="ML-powered API for Indian agricultural commodity price prediction. v3 with WebSocket real-time support.",
    version="3.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(predict.router,       prefix="/api", tags=["Prediction"])
app.include_router(forecast.router,      prefix="/api", tags=["Forecast"])
app.include_router(crop_health.router,   prefix="/api", tags=["Crop Health"])
app.include_router(info.router,          prefix="/api", tags=["Info"])
app.include_router(notifications.router, prefix="/api", tags=["Notifications"])
app.include_router(chat.router,          prefix="/api", tags=["Chat"])


@app.websocket("/ws/prices")
async def websocket_prices(websocket: WebSocket):
    await manager.connect(websocket, channel="prices")
    try:
        TRACKED = [
            ("Tomato", "Coimbatore", 45.0),
            ("Onion", "Chennai", 32.0),
            ("Potato", "Salem", 28.0),
            ("Rice", "Madurai", 55.0),
            ("Wheat", "Trichy", 38.0),
            ("Banana", "Erode", 25.0),
            ("Green Chilli", "Coimbatore", 60.0),
            ("Brinjal", "Salem", 22.0),
        ]
        prices = {c[0]: c[2] for c in TRACKED}
        while True:
            updates = []
            for crop, market, base in TRACKED:
                change = random.uniform(-2.5, 2.5)
                prices[crop] = max(5.0, prices[crop] + change)
                chg_pct = round((prices[crop] - base) / base * 100, 2)
                updates.append({
                    "crop": crop,
                    "market": market,
                    "price_kg": round(prices[crop], 2),
                    "price_quintal": round(prices[crop] * 100, 2),
                    "change_pct": chg_pct,
                    "trend": "up" if change > 0 else "down",
                    "timestamp": datetime.now().isoformat()
                })
            await websocket.send_json({"type": "price_update", "data": updates, "timestamp": datetime.now().isoformat()})
            await asyncio.sleep(3)
    except WebSocketDisconnect:
        manager.disconnect(websocket, channel="prices")


@app.websocket("/ws/alerts")
async def websocket_alerts(websocket: WebSocket):
    await manager.connect(websocket, channel="alerts")
    try:
        while True:
            response = build_live_alerts("Tamil Nadu")
            await websocket.send_json({
                "type": "alert_batch",
                "data": response.model_dump(),
                "timestamp": datetime.now().isoformat(),
            })
            for alert in response.alerts:
                await websocket.send_json({
                    "type": "alert",
                    "data": alert.model_dump(),
                    "timestamp": datetime.now().isoformat(),
                })
            await asyncio.sleep(60)
    except WebSocketDisconnect:
        manager.disconnect(websocket, channel="alerts")


@app.get("/", tags=["Root"])
def root():
    return {"app": "FarmStock API", "version": "3.0.0", "docs": "/docs", "websockets": {"prices": "ws://localhost:8000/ws/prices", "alerts": "ws://localhost:8000/ws/alerts"}}


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)

"""
predict.py — FarmStock Crop Price Prediction Route
MODIFICATION (Change 1):
  - Prediction is now PURELY from the trained ML model (crop/state/market/date features).
  - current_price is OPTIONAL: if supplied it is used only to compute change_pct and
    recommendation label. It does NOT drive the predicted value.
  - If current_price is absent, change_pct = 0.0 and recommendation = NEUTRAL.
"""
from fastapi import APIRouter, Request, HTTPException
from app.models.schemas import PredictRequest, PredictResponse
from datetime import datetime

router = APIRouter()


@router.post("/predict", response_model=PredictResponse)
def predict_price(body: PredictRequest, request: Request):
    """
    Predict the crop modal price for a given future date using the saved ensemble model.

    Required inputs: commodity, state, market, date
    Optional input : current_price (Rs/kg) — used only for computing % change vs prediction.
                     If omitted the prediction is still returned; change_pct will be 0.
    """
    svc = request.app.state.model_service
    if not svc._loaded:
        raise HTTPException(503, "Model not loaded. Run train_model.py first.")

    target_date = body.date or datetime.today().strftime('%Y-%m-%d')

    # Build model inputs from crop/place/date only. A supplied current_price is
    # kept out of the feature vector and used only for comparison below.
    inputs = {
        'commodity':     body.commodity,
        'market':        body.market,
        'state':         body.state,
        'district':      body.district or '',
        'variety':       body.variety or 'Other',
        'grade':         body.grade or 'FAQ',
        'date':          target_date,
        'ignore_current_price': True,
    }

    # ── ML model prediction (purely feature-driven, not delta on current_price) ──
    result = svc.predict(inputs)
    predicted_kg = result['predicted_price_kg']

    # ── Compute change & recommendation only when a reference price is available ──
    ref = body.current_price
    if ref and ref > 0:
        chg = ((predicted_kg - ref) / ref) * 100
        rec = ("HOLD — prices rising"      if chg > 5  else
               "SELL NOW — prices falling" if chg < -5 else
               "NEUTRAL — stable market")
    else:
        chg = 0.0
        rec = "NEUTRAL — no reference price supplied"

    return PredictResponse(
        commodity               = body.commodity,
        market                  = body.market,
        date                    = target_date,
        current_price_kg        = ref or 0.0,
        predicted_price_kg      = predicted_kg,
        predicted_price_quintal = result['predicted_price_quintal'],
        unit                    = result['unit'],
        confidence              = result['confidence'],
        change_pct              = round(chg, 2),
        recommendation          = rec,
        model_used              = result['model_used'],
        mae_kg                  = result['mae_kg'],
    )

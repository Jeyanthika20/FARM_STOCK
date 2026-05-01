/**
 * VoiceMic.jsx — Global Floating Voice Assistant Button (Bottom-Right) Fixed
 *
 * FIXES:
 *  1. Passes `currentPage` to useVoiceAssistant so it knows which submit to trigger.
 *  2. Callback names updated to match new hook API:
 *     onPredictSubmit / onForecastSubmit / onHealthSubmit
 *  3. Hint panel updated with correct, working Tamil + English commands.
 *  4. Flash notification shows field + value clearly.
 */

import { useState } from 'react'
import { Mic, MicOff, X, Volume2 } from 'lucide-react'
import { useVoiceAssistant } from './useVoiceAssistant'

const STATUS_CONFIG = {
  idle:       { color: 'bg-farm-deep',    ring: '',                                                      label: { en: 'Tap to speak',    ta: 'பேசுங்கள்'      } },
  listening:  { color: 'bg-red-500',      ring: 'ring-4 ring-red-300 ring-opacity-70 animate-pulse',     label: { en: 'Listening...',     ta: 'கேட்கிறேன்...'  } },
  processing: { color: 'bg-amber-500',    ring: '',                                                      label: { en: 'Processing...',    ta: 'செயல்படுகிறது...' } },
  speaking:   { color: 'bg-emerald-600',  ring: 'ring-4 ring-emerald-300 ring-opacity-50',               label: { en: 'Speaking...',      ta: 'பேசுகிறேன்...'  } },
}

const HINTS = {
  en: [
    '"Tomato" — fill crop name',
    '"Price is 45" — fill current price',
    '"Tamil Nadu" — fill state',
    '"Chennai" — fill market',
    '"Predict price" — run prediction',
    '"Generate forecast" — run forecast',
    '"Analyse" — run crop health check',
    '"Go to forecast" — navigate page',
    '"Go to crop health" — navigate page',
    '"Go to alerts" — navigate page',
  ],
  ta: [
    '"தக்காளி" — பயிர் நிரப்பு',
    '"விலை 45" — விலை நிரப்பு',
    '"தமிழ் நாடு" — மாநிலம் நிரப்பு',
    '"சென்னை" — சந்தை நிரப்பு',
    '"விலை கணிக்கவும்" — கணிப்பு தொடங்கு',
    '"முன்னறிவிப்பு கணி" — முன்னறிவிப்பு',
    '"பகுப்பாய்" — பயிர் ஆரோக்கியம்',
    '"முன்னறிவிப்பு பக்கம் செல்" — பக்கம் மாறு',
    '"முகப்பு பக்கம் செல்" — முகப்பிற்கு செல்',
  ],
}

export default function VoiceMic({
  lang = 'en',
  currentPage = 'home',
  onNavigate,
  onFillField,
  onPredictSubmit,
  onForecastSubmit,
  onHealthSubmit,
}) {
  const [showHints, setShowHints] = useState(false)
  const [notification, setNotification] = useState(null)

  const flash = (msg) => {
    setNotification(msg)
    setTimeout(() => setNotification(null), 2800)
  }

  const voice = useVoiceAssistant({
    lang,
    currentPage,
    onNavigate: (page) => {
      onNavigate?.(page)
      const pageNames = { home:'Home', predict:'Price Predict', forecast:'Forecast', health:'Crop Health', alerts:'Alerts' }
      const pageNamesTa = { home:'முகப்பு', predict:'விலை கணிப்பு', forecast:'முன்னறிவிப்பு', health:'பயிர் ஆரோக்கியம்', alerts:'எச்சரிக்கை' }
      flash(lang === 'ta' ? `➜ ${pageNamesTa[page] || page}` : `➜ ${pageNames[page] || page}`)
    },
    onFillField: (field, value) => {
      onFillField?.(field, value)
      const labels = { commodity:'Crop', state:'State', market:'Market', current_price:'Price',
        min_price:'Min Price', max_price:'Max Price', lag_7:'7d Price', lag_14:'14d Price',
        lag_30:'30d Price', current_temp:'Temp', rainfall_mm:'Rainfall', horizon_days:'Days' }
      const labelsTa = { commodity:'பயிர்', state:'மாநிலம்', market:'சந்தை', current_price:'விலை',
        min_price:'குறைந்த விலை', max_price:'அதிக விலை', lag_7:'7 நாள் விலை',
        current_temp:'வெப்பநிலை', rainfall_mm:'மழை', horizon_days:'நாட்கள்' }
      flash(lang === 'ta'
        ? `✓ ${labelsTa[field] || field}: ${value}`
        : `✓ ${labels[field] || field}: ${value}`)
    },
    onPredictSubmit: () => {
      onPredictSubmit?.()
      flash(lang === 'ta' ? '🔄 விலை கணிக்கிறேன்...' : '🔄 Predicting price...')
    },
    onForecastSubmit: () => {
      onForecastSubmit?.()
      flash(lang === 'ta' ? '🔄 முன்னறிவிப்பு...' : '🔄 Generating forecast...')
    },
    onHealthSubmit: () => {
      onHealthSubmit?.()
      flash(lang === 'ta' ? '🔄 பகுப்பாய்கிறேன்...' : '🔄 Analysing crop health...')
    },
  })

  const cfg = STATUS_CONFIG[voice.status] || STATUS_CONFIG.idle

  if (!voice.supported) return null

  return (
    <>
      {/* Notification toast */}
      {notification && (
        <div className="fixed bottom-32 right-4 z-50 bg-farm-deep text-white text-xs
                        font-mono px-4 py-2.5 rounded-xl shadow-2xl max-w-xs"
             style={{ animation: 'fadeUp 0.2s ease' }}>
          {notification}
        </div>
      )}

      {/* Live transcript pill */}
      {voice.transcript && voice.status === 'listening' && (
        <div className="fixed bottom-32 right-4 z-50 bg-white border border-gray-200
                        text-gray-700 text-xs font-mono px-3 py-2 rounded-xl shadow-lg
                        max-w-xs text-right">
          <span className="text-red-500 mr-1 animate-pulse">●</span>
          {voice.transcript}
        </div>
      )}

      {/* Hints panel */}
      {showHints && (
        <div className="fixed bottom-32 right-4 z-50 bg-farm-deep text-white
                        rounded-2xl shadow-2xl p-4 w-72">
          <div className="flex justify-between items-center mb-3">
            <span className="font-syne font-bold text-sm">
              {lang === 'ta' ? '🎤 குரல் கட்டளைகள்' : '🎤 Voice Commands'}
            </span>
            <button onClick={() => setShowHints(false)}
                    className="text-white/50 hover:text-white">
              <X size={14} />
            </button>
          </div>
          <ul className="space-y-2">
            {(HINTS[lang] || HINTS.en).map((hint, i) => (
              <li key={i} className="font-mono text-xs text-white/75 leading-relaxed">
                {hint}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-white/40 font-mono border-t border-white/10 pt-2">
            {lang === 'ta' ? 'தமிழ் & ஆங்கிலம் ஆதரிக்கப்படுகிறது' : 'Tamil & English supported'}
          </p>
        </div>
      )}

      {/* Error */}
      {voice.error && (
        <div className="fixed bottom-32 right-4 z-50 bg-red-50 border border-red-200
                        text-red-700 text-xs font-mono px-4 py-2 rounded-xl max-w-xs shadow">
          ⚠ {voice.error}
        </div>
      )}

      {/* Main button group */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2">

        {/* Status label */}
        {voice.status !== 'idle' && (
          <div className="bg-white border border-gray-100 shadow text-farm-deep
                          text-xs font-mono px-3 py-1 rounded-full whitespace-nowrap">
            {cfg.label[lang] || cfg.label.en}
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* Hints toggle */}
          <button
            onClick={() => setShowHints(v => !v)}
            className="w-9 h-9 bg-white border border-gray-200 rounded-full shadow-md
                       flex items-center justify-center text-gray-400
                       hover:text-farm-deep hover:border-farm-deep transition-colors
                       font-mono text-xs font-bold"
            title={lang === 'ta' ? 'கட்டளைகள்' : 'Commands help'}
          >
            ?
          </button>

          {/* Mic button */}
          <button
            onClick={voice.toggle}
            className={`w-16 h-16 rounded-full shadow-2xl flex items-center justify-center
                        transition-all duration-200 select-none
                        ${cfg.color} ${cfg.ring}
                        ${voice.status === 'idle' ? 'hover:scale-110 active:scale-95' : ''}`}
            title={lang === 'ta' ? 'குரல் உதவி' : 'Voice Assistant'}
          >
            {voice.status === 'speaking'
              ? <Volume2 size={28} className="text-white" />
              : voice.status === 'listening'
              ? <MicOff  size={28} className="text-white" />
              : <Mic     size={28} className="text-white" />
            }
          </button>
        </div>

        {/* Label */}
        <span className="font-mono text-xs text-gray-400">
          {lang === 'ta' ? '🎤 குரல் உதவி' : '🎤 Voice'}
        </span>
      </div>

      <style>{`
        @keyframes fadeUp {
          from { opacity:0; transform:translateY(6px); }
          to   { opacity:1; transform:translateY(0);   }
        }
      `}</style>
    </>
  )
}

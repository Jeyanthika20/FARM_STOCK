/**
 * App.jsx — FarmStock Root (Voice-Enhanced, Fixed)
 *
 * CHANGES vs previous version:
 *  - Pass `currentPage` to VoiceMic so assistant knows active page context
 *  - Renamed callbacks: onPredictSubmit / onForecastSubmit / onHealthSubmit
 *  - voiceState is keyed by page so cross-page filling works correctly
 */
import { useState, useCallback } from 'react'
import Navbar      from './components/Navbar'
import AlertBanner from './components/AlertBanner'
import Home        from './pages/Home'
import Predict     from './pages/Predict'
import Forecast    from './pages/Forecast'
import CropHealth  from './pages/CropHealth'
import Alerts      from './pages/Alerts'
import { useLang } from './hooks/useLang'
import { Leaf, TrendingUp, Shield, Bell, BarChart3, Mail, Phone } from 'lucide-react'
import VoiceMic      from './voice/VoiceMic'
import VoiceHelpChat from './voice/VoiceHelpChat'

export default function App() {
  const [page, setPage] = useState('home')
  const { lang, toggleLang, tr } = useLang()

  // Per-page voice form state
  const [predictVoice,  setPredictVoice]  = useState({})
  const [forecastVoice, setForecastVoice] = useState({})
  const [healthVoice,   setHealthVoice]   = useState({})

  // Submit triggers (increment = trigger submit)
  const [predictTrigger,  setPredictTrigger]  = useState(0)
  const [forecastTrigger, setForecastTrigger] = useState(0)
  const [healthTrigger,   setHealthTrigger]   = useState(0)

  // Which fields belong to which page
  const FORECAST_ONLY = ['horizon_days']
  const HEALTH_ONLY   = ['current_temp', 'rainfall_mm', 'month']

  const handleNavigate = useCallback((pg) => setPage(pg), [])

  const handleFillField = useCallback((field, value) => {
    // Route to the right page's state based on current page + field type
    if (HEALTH_ONLY.includes(field)) {
      setHealthVoice(p => ({ ...p, [field]: value }))
      setPage('health')
    } else if (FORECAST_ONLY.includes(field)) {
      setForecastVoice(p => ({ ...p, [field]: value }))
      setPage('forecast')
    } else {
      // shared fields (commodity, state, market, current_price, etc.)
      // fill the active page, or default to predict
      if (page === 'forecast') {
        setForecastVoice(p => ({ ...p, [field]: value }))
      } else if (page === 'health') {
        setHealthVoice(p => ({ ...p, [field]: value }))
      } else {
        setPredictVoice(p => ({ ...p, [field]: value }))
        if (page !== 'predict') setPage('predict')
      }
    }
  }, [page])

  const handlePredictSubmit  = useCallback(() => {
    setPage('predict')
    setPredictTrigger(n => n + 1)
  }, [])
  const handleForecastSubmit = useCallback(() => {
    setPage('forecast')
    setForecastTrigger(n => n + 1)
  }, [])
  const handleHealthSubmit   = useCallback(() => {
    setPage('health')
    setHealthTrigger(n => n + 1)
  }, [])

  const handleLangChange = useCallback((nl) => { if (nl !== lang) toggleLang() }, [lang, toggleLang])

  const pages = {
    home:     <Home      tr={tr} lang={lang} setPage={setPage} />,
    predict:  <Predict   tr={tr} lang={lang} voiceState={predictVoice}  submitTrigger={predictTrigger} />,
    forecast: <Forecast  tr={tr} lang={lang} voiceState={forecastVoice} submitTrigger={forecastTrigger} />,
    health:   <CropHealth tr={tr} lang={lang} voiceState={healthVoice}  submitTrigger={healthTrigger} />,
    alerts:   <Alerts    tr={tr} lang={lang} />,
  }

  const footerFeatureLinks = [
    { icon: TrendingUp, labelKey: 'nav_predict',  page: 'predict' },
    { icon: BarChart3,  labelKey: 'nav_forecast', page: 'forecast' },
    { icon: Shield,     labelKey: 'nav_health',   page: 'health' },
    { icon: Bell,       labelKey: 'nav_alerts',   page: 'alerts' },
  ]

  const platformFeatures = lang === 'ta' ? [
    '224 பயிர்கள் மற்றும் 1,289 சந்தைகள்',
    'RandomForest ML விலை கணிப்பு',
    'AI நோய் ஆலோசனை',
    '90 நாள் விலை முன்னறிவிப்பு',
    'இருமொழி (ஆங்கிலம் + தமிழ்)',
    'நேரடி WebSocket எச்சரிக்கைகள்',
    '🎤 குரல் உதவி (தமிழ் + EN)',
  ] : [
    '224 crops across 1,289 markets',
    'RandomForest ML price prediction',
    'AI-powered disease advisory',
    '90-day price forecasting',
    'Bilingual (English + Tamil)',
    'Real-time WebSocket alerts',
    '🎤 Voice Assistant (Tamil + EN)',
  ]

  return (
    <div className="min-h-screen bg-farm-cream flex flex-col">
      <Navbar page={page} setPage={setPage} lang={lang} toggleLang={toggleLang} tr={tr} />
      <AlertBanner lang={lang} />
      <main className="flex-1">{pages[page] || pages.home}</main>

      <footer className="bg-farm-deep text-white mt-16">
        <div className="max-w-6xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-3 gap-10">
          <div className="md:col-span-1">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 bg-farm-bright rounded-lg flex items-center justify-center">
                <Leaf size={16} className="text-white" />
              </div>
              <span className="font-syne font-extrabold text-xl text-white">
                {lang === 'ta' ? 'விவசாய பங்கு' : 'FarmStock'}
              </span>
            </div>
            <p className="font-mono text-xs text-white/60 leading-relaxed mb-2">{tr('footer_brand_desc')}</p>
            <div className="mt-5 pt-4 border-t border-white/10 space-y-2">
              <a href="mailto:farmstock@example.com" className="flex items-center gap-2 font-mono text-xs text-white/50 hover:text-farm-light transition-colors">
                <Mail size={11} /> farmstock@example.com
              </a>
              <a href="tel:+911800000000" className="flex items-center gap-2 font-mono text-xs text-white/50 hover:text-farm-light transition-colors">
                <Phone size={11} /> 1800-000-0000 ({lang === 'ta' ? 'உதவி மையம்' : 'Helpline'})
              </a>
            </div>
          </div>

          <div>
            <p className="font-syne font-bold text-white/90 mb-4 text-sm tracking-wide uppercase">{tr('footer_features')}</p>
            <ul className="space-y-2.5">
              {footerFeatureLinks.map(({ icon: Icon, labelKey, page: pg }) => (
                <li key={pg}>
                  <button onClick={() => setPage(pg)}
                    className="flex items-center gap-2 font-mono text-xs text-white/60 hover:text-farm-light transition-colors group">
                    <Icon size={12} className="group-hover:text-farm-bright transition-colors" />
                    {tr(labelKey)}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="font-syne font-bold text-white/90 mb-4 text-sm tracking-wide uppercase">{tr('footer_platform')}</p>
            <ul className="space-y-2">
              {platformFeatures.map(f => (
                <li key={f} className="flex items-start gap-2 font-mono text-xs text-white/60">
                  <span className="text-farm-bright mt-0.5">›</span>{f}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10" />
        <div className="max-w-6xl mx-auto px-4 py-5 flex flex-col md:flex-row items-center justify-between gap-3">
          <p className="font-mono text-xs text-white/30">{tr('footer_copyright')}</p>
          <p className="font-mono text-xs text-white/20">{tr('footer_disclaimer')}</p>
        </div>
      </footer>

      {/* ── Global Voice Mic (bottom-right) ── */}
      <VoiceMic
        lang={lang}
        currentPage={page}
        onNavigate={handleNavigate}
        onFillField={handleFillField}
        onPredictSubmit={handlePredictSubmit}
        onForecastSubmit={handleForecastSubmit}
        onHealthSubmit={handleHealthSubmit}
      />

      {/* ── Help Chat (bottom-left) ── */}
      <VoiceHelpChat lang={lang} />
    </div>
  )
}

/**
 * useVoiceChat.js — FarmStock Help Chat Hook (Final Complete Version)
 *
 * 6 FEATURES:
 *  1. Bilingual reply  — every bot message has content_en + content_ta
 *  2. Reads BOTH aloud — preferred language first, then the other (500ms gap)
 *  3. Replay button    — replayMessage(msg) re-speaks any message on demand
 *  4. Clear chat       — clearChat() resets everything
 *  5. Voice-first mode — mic auto-restarts after every bot reply
 *  6. Smart chips      — 3 follow-up suggestions after every answer
 *
 * KNOWLEDGE COVERAGE (handled by backend /api/chat):
 *  • Crop list / state list / market list queries
 *  • How-to: Price Predict, Forecast, Crop Health step-by-step
 *  • Farming tips — planting season, cultivation calendar
 *  • Crop diseases — symptoms, causes, spray solutions
 */

import { useState, useRef, useCallback, useEffect } from 'react'
import { createRecognition, speak, stopSpeaking } from './voiceEngine'

export function useVoiceChat({ lang = 'en', open = false } = {}) {
  const [messages,    setMessages]    = useState([])
  const [inputText,   setInputText]   = useState('')
  const [loading,     setLoading]     = useState(false)
  const [listening,   setListening]   = useState(false)
  const [error,       setError]       = useState(null)
  const [voiceMode,   setVoiceMode]   = useState(false)
  const [suggestions, setSuggestions] = useState([])

  const recRef       = useRef(null)
  const historyRef   = useRef([])
  const langRef      = useRef(lang)
  const voiceModeRef = useRef(false)

  useEffect(() => { langRef.current   = lang      }, [lang])
  useEffect(() => { voiceModeRef.current = voiceMode }, [voiceMode])

  // ── Feature 2: speak EN then TA (or TA then EN) sequentially ──────────────
  const speakBilingual = useCallback((en, ta) => {
    if (!en && !ta) return
    stopSpeaking()
    const first     = langRef.current === 'ta' ? ta  : en
    const second    = langRef.current === 'ta' ? en  : ta
    const langFirst = langRef.current === 'ta' ? 'ta' : 'en'
    const langSecond= langRef.current === 'ta' ? 'en' : 'ta'

    if (!first && second) { speak(second, langSecond, { rate: 0.88 }); return }
    const utt = speak(first, langFirst, { rate: 0.88 })
    if (utt && second) {
      utt.onend = () => setTimeout(() => speak(second, langSecond, { rate: 0.88 }), 500)
    }
  }, [])

  // ── Push message into UI state + API history ───────────────────────────────
  const pushMessage = useCallback((role, content_en, content_ta) => {
    const msg = { role, content_en, content_ta, id: Date.now() + Math.random() }
    setMessages(prev => [...prev, msg])
    historyRef.current = [...historyRef.current,
      { role, content: content_en || content_ta || '' }]
    return msg
  }, [])

  // ── Feature 3: replay any message on demand ────────────────────────────────
  const replayMessage = useCallback((msg) => {
    speakBilingual(msg.content_en, msg.content_ta)
  }, [speakBilingual])

  // ── Send message to /api/chat backend ─────────────────────────────────────
  const sendMessage = useCallback(async (text) => {
    if (!text?.trim()) return
    pushMessage('user', text, text)
    setInputText('')
    setLoading(true)
    setError(null)
    setSuggestions([])

    try {
      const res = await fetch('/api/chat', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyRef.current.slice(-10).map(h => ({
            role: h.role, content: h.content,
          })),
        }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)

      const data   = await res.json()
      const en     = (data.reply_en || '').trim()
      const ta     = (data.reply_ta || '').trim()
      const sug_en = data.suggestions_en || []
      const sug_ta = data.suggestions_ta || []

      pushMessage('assistant', en, ta)
      speakBilingual(en, ta)

      // Feature 6: build suggestion chips (both languages on each chip)
      const chips = sug_en.map((e, i) => ({ en: e, ta: sug_ta[i] || e }))
      setSuggestions(chips.slice(0, 3))

    } catch (err) {
      console.error('[VoiceChat]', err)
      const en = 'Sorry, could not connect. Please check that the backend server is running.'
      const ta = 'மன்னிக்கவும், இணைப்பு சரிபார்க்கவும். Backend சேவையகம் இயங்குகிறதா என சரிபார்க்கவும்.'
      setError(langRef.current === 'ta' ? ta : en)
      pushMessage('assistant', en, ta)
      speakBilingual(en, ta)
    } finally {
      setLoading(false)
    }
  }, [pushMessage, speakBilingual])

  // ── Voice input ────────────────────────────────────────────────────────────
  const startListening = useCallback(() => {
    if (listening) return
    const recogLang = langRef.current === 'ta' ? 'ta-IN' : 'en-IN'
    const rec = createRecognition({
      recogLang,
      onResult: (text, isFinal) => {
        setInputText(text)
        if (isFinal) { setListening(false); sendMessage(text) }
      },
      onEnd:   () => setListening(false),
      onError: () => setListening(false),
    })
    if (!rec) return
    recRef.current = rec
    setListening(true)
    rec.start()
  }, [listening, sendMessage])

  const stopListening = useCallback(() => {
    recRef.current?.stop()
    setListening(false)
  }, [])

  // ── Feature 4: clear chat ─────────────────────────────────────────────────
  const clearChat = useCallback(() => {
    stopSpeaking()
    setMessages([])
    historyRef.current = []
    setSuggestions([])
    setError(null)
    setInputText('')
  }, [])

  // ── Feature 5: voice mode — auto-restart mic after each bot reply ──────────
  useEffect(() => {
    if (!voiceMode || loading || listening) return
    const last = messages[messages.length - 1]
    if (!last || last.role !== 'assistant') return
    const t = setTimeout(() => {
      if (voiceModeRef.current) startListening()
    }, 3500)
    return () => clearTimeout(t)
  }, [messages, voiceMode, loading]) // eslint-disable-line

  // ── Welcome message on first open ─────────────────────────────────────────
  useEffect(() => {
    if (!open || messages.length > 0) return
    const en = "Hello! I'm FarmBot. I reply in both Tamil and English. You can ask me: list crops, states or markets — how to use Price Predict, Forecast or Crop Health — farming tips and planting seasons — or crop diseases with solutions!"
    const ta = 'வணக்கம்! நான் FarmBot. தமிழ் மற்றும் ஆங்கிலம் இரண்டிலும் பதில் சொல்வேன். கேளுங்கள்: பயிர்/மாநிலம்/சந்தை பட்டியல் — விலை கணிப்பு/முன்னறிவிப்பு/பயிர் ஆரோக்கியம் எப்படி — நடவு குறிப்புகள் — பயிர் நோய் தீர்வுகள்!'
    pushMessage('assistant', en, ta)
    historyRef.current = [{ role: 'assistant', content: en }]
    setSuggestions([
      { en: 'List all crops',              ta: 'பயிர்கள் பட்டியல் காட்டு'      },
      { en: 'How to predict price?',       ta: 'விலை கணிப்பு எப்படி செய்வது?' },
      { en: 'Tomato disease & solution',   ta: 'தக்காளி நோய் தீர்வு என்ன?'    },
    ])
    setTimeout(() => speakBilingual(en, ta), 500)
  }, [open]) // eslint-disable-line

  useEffect(() => {
    if (!open) { stopSpeaking(); if (listening) stopListening() }
  }, [open]) // eslint-disable-line

  useEffect(() => () => { recRef.current?.stop(); stopSpeaking() }, [])

  return {
    messages, inputText, setInputText,
    loading, listening, error,
    voiceMode, setVoiceMode,
    suggestions, setSuggestions,
    sendMessage, startListening, stopListening,
    replayMessage, clearChat, speakBilingual,
  }
}

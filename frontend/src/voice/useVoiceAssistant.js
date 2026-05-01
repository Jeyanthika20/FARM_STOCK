/**
 * useVoiceAssistant.js — FarmStock Global Voice Assistant Hook (Fixed)
 *
 * ROOT CAUSE FIXES:
 *  1. Recognition lang: we now pick en-IN when app lang is 'en',
 *     ta-IN when app lang is 'ta'. This stops Chrome from transliterating
 *     English words into Tamil script when rec.lang was 'ta-IN'.
 *  2. speak() is called with the SPOKEN language (what the farmer said),
 *     not the app UI language. So if a farmer speaks Tamil, they hear Tamil back.
 *     If they speak English, they hear English back.
 *  3. UNKNOWN commands are silently ignored (no "I did not understand" spam).
 *  4. New command types PREDICT_SUBMIT / FORECAST_SUBMIT / HEALTH_SUBMIT
 *     correctly routed to the right callback.
 *  5. Page-aware submit: if farmer says "predict price" on forecast page,
 *     we still go to predict and submit there.
 */

import { useState, useRef, useCallback, useEffect } from 'react'
import { createRecognition, speak, stopSpeaking, isSpeechSupported } from './voiceEngine'
import { parseCommand, commandResponse } from './commandParser'

export function useVoiceAssistant({
  lang = 'en',           // app UI language — determines recognition locale
  currentPage = 'home',  // which page is active — for context-aware submit
  onNavigate,
  onFillField,
  onPredictSubmit,
  onForecastSubmit,
  onHealthSubmit,
} = {}) {
  const [status, setStatus]       = useState('idle')   // idle|listening|processing|speaking
  const [transcript, setTranscript] = useState('')
  const [lastCommand, setLastCommand] = useState(null)
  const [error, setError]         = useState(null)
  const supported = isSpeechSupported()

  const recRef    = useRef(null)
  const langRef   = useRef(lang)
  const pageRef   = useRef(currentPage)

  useEffect(() => { langRef.current = lang },        [lang])
  useEffect(() => { pageRef.current = currentPage }, [currentPage])

  // Speak feedback in the SPOKEN language (not necessarily app lang)
  const respond = useCallback((text, spokenLang) => {
    if (!text) return
    setStatus('speaking')
    speak(text, spokenLang, { rate: 0.92 })
    const duration = Math.max(1200, text.length * 60)
    setTimeout(() => setStatus('idle'), duration)
  }, [])

  const handleResult = useCallback((rawText, isFinal, spokenLang) => {
    setTranscript(rawText)
    if (!isFinal) return   // only act on final results

    setStatus('processing')
    const cmd = parseCommand(rawText)
    setLastCommand(cmd)

    const reply = commandResponse(cmd, spokenLang)

    switch (cmd.type) {
      case 'NAVIGATE':
        onNavigate?.(cmd.page)
        break

      case 'FILL_FIELD':
        onFillField?.(cmd.field, cmd.value)
        break

      case 'PREDICT_SUBMIT':
        // If not on predict page, navigate there first, then submit
        if (pageRef.current !== 'predict') onNavigate?.('predict')
        setTimeout(() => onPredictSubmit?.(), 400)
        break

      case 'FORECAST_SUBMIT':
        if (pageRef.current !== 'forecast') onNavigate?.('forecast')
        setTimeout(() => onForecastSubmit?.(), 400)
        break

      case 'HEALTH_SUBMIT':
        if (pageRef.current !== 'health') onNavigate?.('health')
        setTimeout(() => onHealthSubmit?.(), 400)
        break

      case 'UNKNOWN':
      default:
        // Don't respond verbally to unknown — avoid noise
        setStatus('idle')
        return
    }

    if (reply) respond(reply, spokenLang)
    else setStatus('idle')
  }, [onNavigate, onFillField, onPredictSubmit, onForecastSubmit, onHealthSubmit, respond])

  const start = useCallback(() => {
    if (!supported) {
      setError('Voice not supported. Please use Google Chrome.')
      return
    }
    setError(null)
    setTranscript('')

    // CRITICAL FIX: pick recognition locale from the app language.
    // en → en-IN, ta → ta-IN
    // This prevents Chrome from transliterating English → Tamil script.
    const recogLang = langRef.current === 'ta' ? 'ta-IN' : 'en-IN'

    const rec = createRecognition({
      recogLang,
      onResult: handleResult,
      onEnd: () => {
        // Don't override speaking/processing status
        setStatus(s => (s === 'listening' ? 'idle' : s))
      },
      onError: (e) => {
        if (e.error === 'no-speech') { setStatus('idle'); return }
        setStatus('idle')
        setError(`Mic error: ${e.error}. Please try again.`)
      },
    })

    if (!rec) return
    recRef.current = rec
    setStatus('listening')
    rec.start()
  }, [supported, handleResult])

  const stop = useCallback(() => {
    recRef.current?.stop()
    stopSpeaking()
    setStatus('idle')
  }, [])

  const toggle = useCallback(() => {
    if (status === 'listening') stop()
    else start()
  }, [status, start, stop])

  useEffect(() => () => { recRef.current?.stop(); stopSpeaking() }, [])

  return { status, transcript, lastCommand, error, supported, toggle, start, stop }
}

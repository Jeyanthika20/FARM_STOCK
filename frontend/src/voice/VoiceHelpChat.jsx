/**
 * VoiceHelpChat.jsx — "Need Help?" Chat Panel (Final Complete Version)
 *
 * 6 FEATURES:
 *  1. Bilingual reply    — every bot message shows English block + Tamil block
 *  2. Reads both aloud  — preferred language first then second (auto)
 *  3. Replay button     — 🔊 on every bot message to hear it again anytime
 *  4. Clear chat        — 🗑 button in header to reset conversation
 *  5. Voice-first mode  — 📻 toggle: mic auto-reopens after every answer
 *  6. Smart chips       — 3 contextual follow-up chips after every answer
 *
 * CONTENT COVERAGE:
 *  • "list crops / states / markets in Tamil Nadu" → shows full list
 *  • "how to predict price" → step-by-step procedure
 *  • "how to generate forecast" → step-by-step procedure
 *  • "how to analyze with AI" → step-by-step procedure
 *  • "tomato diseases" → symptoms + spray solutions
 *  • "when to plant onion" → cultivation calendar
 *  • All answered in BOTH Tamil and English
 */

import { useState, useRef, useEffect } from 'react'
import {
  MessageCircle, X, Mic, MicOff, Send,
  Loader2, Volume2, Trash2, Radio,
} from 'lucide-react'
import { useVoiceChat } from './useVoiceChat'

// ─── Bot message — shows EN block + TA block + replay ─────────────────────────
function BotMessage({ msg, lang, onReplay }) {
  const en = msg.content_en?.trim()
  const ta = msg.content_ta?.trim()
  const same = en === ta   // welcome / error sometimes identical

  return (
    <div className="flex justify-start">
      <div className="max-w-[92%] space-y-1.5">

        {/* English block */}
        {en && (
          <div className="bg-white border border-gray-100 shadow-sm rounded-2xl rounded-bl-sm px-3 py-2">
            <div className="flex items-center gap-1 mb-1">
              <span className="text-farm-bright text-xs">🌿</span>
              <span className="font-mono text-[9px] text-gray-300 uppercase tracking-widest">EN</span>
            </div>
            <p className="font-mono text-[11px] text-gray-700 leading-relaxed">{en}</p>
          </div>
        )}

        {/* Tamil block — only if different from EN */}
        {ta && !same && (
          <div className="bg-farm-pale/60 border border-farm-bright/15 rounded-2xl rounded-bl-sm px-3 py-2">
            <div className="flex items-center gap-1 mb-1">
              <span className="text-farm-bright text-xs">🌿</span>
              <span className="font-mono text-[9px] text-farm-bright uppercase tracking-widest">தமிழ்</span>
            </div>
            <p className="text-[11px] text-gray-700 leading-relaxed">{ta}</p>
          </div>
        )}

        {/* Replay button — Feature 3 */}
        <button
          onClick={() => onReplay(msg)}
          className="flex items-center gap-1 ml-1 text-gray-300 hover:text-farm-bright
                     transition-colors"
          title={lang === 'ta' ? 'மீண்டும் கேட்க' : 'Replay'}
        >
          <Volume2 size={10} />
          <span className="font-mono text-[9px]">
            {lang === 'ta' ? 'மீண்டும் கேட்க' : 'replay'}
          </span>
        </button>
      </div>
    </div>
  )
}

// ─── User message bubble ───────────────────────────────────────────────────────
function UserMessage({ msg }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] bg-farm-deep text-white rounded-2xl rounded-br-sm
                      px-3 py-2 font-mono text-[11px] leading-relaxed">
        {msg.content_en}
      </div>
    </div>
  )
}

// ─── Suggestion chip — Feature 6 ──────────────────────────────────────────────
function Chip({ label, onClick }) {
  return (
    <button
      onClick={onClick}
      className="font-mono text-[10px] bg-farm-pale border border-farm-bright/25
                 text-farm-deep px-2.5 py-1.5 rounded-full whitespace-nowrap leading-tight
                 hover:bg-farm-bright hover:text-white hover:border-farm-bright
                 transition-all duration-150 active:scale-95"
    >
      {label}
    </button>
  )
}

// ─── Main component ────────────────────────────────────────────────────────────
export default function VoiceHelpChat({ lang = 'en' }) {
  const [open, setOpen] = useState(false)
  const bottomRef = useRef(null)

  const chat = useVoiceChat({ lang, open })

  // Auto-scroll on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chat.messages, chat.loading, chat.suggestions])

  const handleSend = () => {
    if (chat.inputText.trim()) chat.sendMessage(chat.inputText)
  }

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend() }
  }

  // Chip click sends the language-appropriate chip text
  const handleChip = (chip) => {
    chat.sendMessage(lang === 'ta' ? chip.ta : chip.en)
  }

  return (
    <>
      {/* ════════════════════════════════════════════════════════════════
          CHAT PANEL
      ════════════════════════════════════════════════════════════════ */}
      {open && (
        <div
          className="fixed bottom-24 left-4 z-50 bg-white rounded-2xl shadow-2xl
                     border border-gray-100 flex flex-col overflow-hidden"
          style={{ width: '348px', maxHeight: '540px', minHeight: '400px' }}
        >

          {/* ── Header ──────────────────────────────────────────────── */}
          <div className="bg-farm-deep px-4 py-3 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              {/* Live dot */}
              <span className="w-2 h-2 bg-farm-light rounded-full animate-pulse" />
              <span className="font-syne font-bold text-white text-sm">
                {lang === 'ta' ? 'FarmBot உதவி' : 'FarmBot Help'}
              </span>
              {/* Bilingual badge */}
              <span className="font-mono text-[9px] bg-white/10 text-white/60
                               px-1.5 py-0.5 rounded-full">
                EN + தமிழ்
              </span>
            </div>

            <div className="flex items-center gap-1">
              {/* Feature 5: voice-mode toggle */}
              <button
                onClick={() => chat.setVoiceMode(v => !v)}
                title={lang === 'ta' ? 'குரல் முறை' : 'Voice-first mode'}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg font-mono
                            text-[10px] transition-colors
                            ${chat.voiceMode
                              ? 'bg-red-500 text-white'
                              : 'bg-white/10 text-white/55 hover:bg-white/20 hover:text-white'}`}
              >
                <Radio size={10} />
                {lang === 'ta' ? 'குரல்' : 'Voice'}
              </button>

              {/* Feature 4: clear chat */}
              <button
                onClick={chat.clearChat}
                title={lang === 'ta' ? 'அழி' : 'Clear chat'}
                className="text-white/40 hover:text-white/80 transition-colors p-1.5 rounded-lg
                           hover:bg-white/10"
              >
                <Trash2 size={12} />
              </button>

              {/* Close */}
              <button
                onClick={() => setOpen(false)}
                className="text-white/55 hover:text-white transition-colors p-1.5 rounded-lg
                           hover:bg-white/10"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Voice-mode banner */}
          {chat.voiceMode && (
            <div className="bg-red-50 border-b border-red-100 px-4 py-1.5
                            flex items-center gap-2 shrink-0">
              <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
              <span className="font-mono text-[10px] text-red-600">
                {lang === 'ta'
                  ? 'குரல் முறை இயக்கத்தில் — பேசி கேளுங்கள்'
                  : 'Voice-first mode ON — speak your question'}
              </span>
            </div>
          )}

          {/* ── Topic hints strip (always visible, non-intrusive) ──── */}
          <div className="bg-gray-50 border-b border-gray-100 px-3 py-2 shrink-0">
            <p className="font-mono text-[9px] text-gray-300 uppercase tracking-widest mb-1.5">
              {lang === 'ta' ? 'இதைப் பற்றி கேளுங்கள்' : 'You can ask about'}
            </p>
            <div className="flex flex-wrap gap-1">
              {[
                { en: 'List crops',           ta: 'பயிர் பட்டியல்'          },
                { en: 'How to predict price', ta: 'விலை கணிப்பு எப்படி'    },
                { en: 'How to forecast',      ta: 'முன்னறிவிப்பு எப்படி'   },
                { en: 'Crop diseases',        ta: 'பயிர் நோய்கள்'           },
                { en: 'Farming tips',         ta: 'விவசாய குறிப்புகள்'      },
                { en: 'States & markets',     ta: 'மாநிலங்கள் & சந்தைகள்'  },
              ].map((chip, i) => (
                <Chip
                  key={i}
                  label={lang === 'ta' ? chip.ta : chip.en}
                  onClick={() => handleChip(chip)}
                />
              ))}
            </div>
          </div>

          {/* ── Messages area ────────────────────────────────────────── */}
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3 bg-gray-50/50">

            {chat.messages.map((msg) =>
              msg.role === 'user'
                ? <UserMessage key={msg.id} msg={msg} />
                : <BotMessage  key={msg.id} msg={msg} lang={lang}
                               onReplay={chat.replayMessage} />
            )}

            {/* Loading dots */}
            {chat.loading && (
              <div className="flex justify-start">
                <div className="bg-white border border-gray-100 shadow-sm rounded-2xl
                                rounded-bl-sm px-4 py-2.5 flex items-center gap-2">
                  <Loader2 size={11} className="animate-spin text-farm-bright" />
                  <span className="font-mono text-[11px] text-gray-400">
                    {lang === 'ta' ? 'யோசிக்கிறேன்...' : 'Thinking...'}
                  </span>
                </div>
              </div>
            )}

            {/* Feature 6: smart suggestion chips */}
            {!chat.loading && chat.suggestions.length > 0 && (
              <div>
                <p className="font-mono text-[9px] text-gray-300 uppercase tracking-widest mb-1.5 ml-1">
                  {lang === 'ta' ? 'தொடர்ந்து கேளுங்கள்' : 'Ask next'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {chat.suggestions.map((chip, i) => (
                    <Chip
                      key={i}
                      label={lang === 'ta' ? chip.ta : chip.en}
                      onClick={() => handleChip(chip)}
                    />
                  ))}
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* ── Input area ───────────────────────────────────────────── */}
          <div className="border-t border-gray-100 px-3 py-2.5 bg-white shrink-0">

            {/* Listening pill */}
            {chat.listening && (
              <div className="flex items-center gap-2 mb-2 px-2.5 py-1.5 bg-red-50
                              border border-red-100 rounded-xl">
                <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse shrink-0" />
                <span className="font-mono text-[10px] text-red-600 shrink-0">
                  {lang === 'ta' ? 'கேட்கிறேன்...' : 'Listening...'}
                </span>
                {chat.inputText && (
                  <span className="font-mono text-[10px] text-gray-500 truncate">
                    {chat.inputText}
                  </span>
                )}
              </div>
            )}

            <div className="flex gap-1.5">
              {/* Text input */}
              <input
                type="text"
                value={chat.inputText}
                onChange={e => chat.setInputText(e.target.value)}
                onKeyDown={handleKey}
                placeholder={
                  lang === 'ta'
                    ? 'கேளுங்கள் அல்லது மேலே தட்டுங்கள்...'
                    : 'Type or tap a chip above...'
                }
                disabled={chat.loading || chat.listening}
                className="flex-1 border border-gray-200 rounded-xl px-3 py-2
                           font-mono text-[11px] focus:outline-none
                           focus:ring-2 focus:ring-farm-bright bg-white
                           disabled:opacity-60"
              />

              {/* Mic button */}
              <button
                onClick={chat.listening ? chat.stopListening : chat.startListening}
                disabled={chat.loading}
                title={lang === 'ta' ? 'பேசவும்' : 'Speak'}
                className={`w-9 h-9 rounded-xl flex items-center justify-center
                            transition-all disabled:opacity-50
                            ${chat.listening
                              ? 'bg-red-500 text-white ring-2 ring-red-300 animate-pulse'
                              : 'bg-gray-100 text-gray-500 hover:bg-farm-pale hover:text-farm-deep'}`}
              >
                {chat.listening ? <MicOff size={14} /> : <Mic size={14} />}
              </button>

              {/* Send button */}
              <button
                onClick={handleSend}
                disabled={!chat.inputText.trim() || chat.loading || chat.listening}
                className="w-9 h-9 bg-farm-deep text-white rounded-xl flex items-center
                           justify-center hover:bg-farm-mid transition-colors
                           disabled:opacity-40"
              >
                {chat.loading
                  ? <Loader2 size={13} className="animate-spin" />
                  : <Send size={13} />}
              </button>
            </div>

            {/* Footer label */}
            <p className="mt-1.5 font-mono text-[9px] text-gray-300 text-center">
              {lang === 'ta'
                ? 'தமிழ் & ஆங்கிலம் — இரண்டிலும் கேட்கலாம் & கேட்கலாம்'
                : 'Ask in Tamil or English — replies read aloud in both'}
            </p>
          </div>

        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════
          FLOATING TRIGGER BUTTON
      ════════════════════════════════════════════════════════════════ */}
      <button
        onClick={() => setOpen(v => !v)}
        className={`fixed bottom-6 left-4 z-50 flex items-center gap-2 shadow-xl
                    rounded-full font-mono font-bold text-sm transition-all duration-200
                    px-4 py-3
                    ${open
                      ? 'bg-farm-mid text-white'
                      : 'bg-white border-2 border-farm-deep text-farm-deep hover:bg-farm-deep hover:text-white'}`}
        title={lang === 'ta' ? 'உதவி தேவையா?' : 'Need Help?'}
      >
        {open
          ? <><X size={15} /><span>{lang === 'ta' ? 'மூடு' : 'Close'}</span></>
          : <><MessageCircle size={15} /><span>{lang === 'ta' ? 'உதவி வேண்டுமா?' : 'Need Help?'}</span></>
        }
      </button>
    </>
  )
}

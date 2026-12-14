/**
 * CyberSaathiUI — Pure visual sub-components for CyberSaathi.
 *
 * No business logic. No API calls. No voice logic.
 */

import { useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bot, X, Send, Mic, Square, Volume2, VolumeX,
  AlertTriangle, Loader2, ShieldCheck, ChevronRight, RefreshCw, PhoneCall, ExternalLink,
} from 'lucide-react';
import { resolveSafeChatAction } from '../lib/veyronFeatures';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface QuickAction {
  type: string;
  target: string;
  label: string;
  featureId?: string;
  category?: string;
}

export interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  quickActions?: QuickAction[];
  incidentStage?: string;
}

// ─── Chat Header ────────────────────────────────────────────────────────────

interface ChatHeaderProps {
  isEmergency: boolean;
  ttsEnabled: boolean;
  isSpeaking: boolean;
  ttsSupported: boolean;
  activeVoiceName?: string;
  onToggleTts: () => void;
  onStopSpeaking: () => void;
  onClose: () => void;
  t: (en: string, hi: string) => string;
}

export function ChatHeader({
  isEmergency, ttsEnabled, isSpeaking, ttsSupported, activeVoiceName,
  onToggleTts, onStopSpeaking, onClose, t,
}: ChatHeaderProps) {
  return (
    <div className="cs-header">
      <div className="flex items-center gap-3">
        <div className="cs-avatar">
          <ShieldCheck className="w-4 h-4 text-veyron-brand" strokeWidth={1.75} />
        </div>
        <div>
          <p className="text-veyron-ink font-medium text-sm tracking-tight">CyberSaathi</p>
          <div className="flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${
              isEmergency ? 'bg-red-400' : 'bg-emerald-400'
            }`} />
            <p className={`text-[11px] font-medium ${
              isEmergency ? 'text-red-700' : 'text-veyron-secondary'
            }`}>
              {isEmergency
                ? t('Emergency guidance', 'आपातकालीन सहायता')
                : t('Safety assistant', 'सुरक्षा सहायक')}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1">
        {ttsSupported && (
          <button
            type="button"
            onClick={() => {
              if (isSpeaking) {
                onStopSpeaking();
              }
              onToggleTts();
            }}
            className={`p-1.5 rounded-[7px] transition-colors ${
              ttsEnabled
                ? 'text-veyron-brand bg-blue-50'
                : 'text-veyron-muted hover:text-veyron-ink'
            }`}
            aria-label={t('Toggle voice output', 'आवाज़ आउटपुट टॉगल')}
            title={
              ttsEnabled
                ? (activeVoiceName
                    ? `${t('Voice responses: ON', 'आवाज़ जवाब: चालू')} (${activeVoiceName})`
                    : t('Voice responses: ON', 'आवाज़ जवाब: चालू'))
                : t('Voice responses: OFF', 'आवाज़ जवाब: बंद')
            }
          >
            {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        )}

        {isSpeaking && (
          <button
            type="button"
            onClick={onStopSpeaking}
            className="p-1.5 rounded-[7px] text-veyron-brand bg-blue-50"
            title={t('Stop speaking', 'बोलना बंद करें')}
            aria-label={t('Stop speaking', 'बोलना बंद करें')}
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-[7px] text-veyron-muted hover:text-veyron-ink transition-colors"
          aria-label={t('Close chat', 'चैट बंद करें')}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

// ─── Message Bubble ─────────────────────────────────────────────────────────

function formatContent(text: string) {
  return text.split('\n').map((line, i, lines) => {
    if (line.startsWith('**') && line.endsWith('**')) {
      return <strong key={i} className="text-veyron-ink font-semibold">{line.slice(2, -2)}</strong>;
    }
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <span key={i}>
        {parts.map((part, j) =>
          part.startsWith('**') && part.endsWith('**')
            ? <strong key={j} className="text-veyron-ink font-semibold">{part.slice(2, -2)}</strong>
            : part
        )}
        {i < lines.length - 1 && <br />}
      </span>
    );
  });
}

interface MessageBubbleProps {
  msg: Message;
  index: number;
  onSpeakMessage?: (text: string) => void;
}

export function MessageBubble({ msg, onSpeakMessage }: MessageBubbleProps) {
  const isUser = msg.role === 'user';
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      className={`cs-msg-row ${isUser ? 'cs-msg-row-user' : 'cs-msg-row-bot'}`}
    >
      {!isUser && (
        <div className="cs-bot-avatar">
          <Bot className="w-3.5 h-3.5 text-veyron-brand" />
        </div>
      )}
      <div
        className={`cs-bubble ${isUser ? 'cs-bubble-user' : 'cs-bubble-bot'}`}
      >
        {formatContent(msg.content)}
        {msg.quickActions && msg.quickActions.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="chat-actions">
            {msg.quickActions.map((rawAction, idx) => {
              const action = resolveSafeChatAction(rawAction);
              if (!action) return null;

              if (action.type === 'navigate') {
                return (
                  <button
                    key={`${action.target}-${idx}`}
                    type="button"
                    data-testid={`chat-action-${action.target}`}
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent('cybersaathi:navigate', {
                          detail: { page: action.target },
                        })
                      )
                    }
                    className="cs-chip cs-chip-action"
                  >
                    {action.label}
                    <ChevronRight className="w-3 h-3 ml-1" />
                  </button>
                );
              }

              const isCall = action.type === 'call';
              return (
                <a
                  key={`${action.target}-${idx}`}
                  href={isCall ? `tel:${action.target}` : action.target}
                  target={isCall ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  className={`cs-chip ${isCall ? 'cs-chip-emergency' : 'cs-chip-external'}`}
                >
                  {isCall ? (
                    <PhoneCall className="w-3 h-3 mr-1" />
                  ) : (
                    <ExternalLink className="w-3 h-3 mr-1" />
                  )}
                  {action.label}
                </a>
              );
            })}
          </div>
        )}
        {!isUser && onSpeakMessage && (
          <div className="mt-2 pt-1.5 border-t border-veyron-line flex items-center justify-between">
            <button
              type="button"
              onClick={() => onSpeakMessage(msg.content)}
              className="text-[11px] text-veyron-muted hover:text-veyron-ink transition-colors inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] bg-veyron-raised hover:bg-veyron-elevated"
              title="Listen to this response"
              aria-label="Listen to this response"
            >
              <Volume2 className="w-3 h-3 text-veyron-brand" />
              <span>Listen</span>
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ─── Typing Indicator ───────────────────────────────────────────────────────

export function TypingIndicator() {
  return (
    <div className="cs-msg-row cs-msg-row-bot">
      <div className="cs-bot-avatar">
        <Bot className="w-3.5 h-3.5 text-veyron-brand" />
      </div>
      <div className="cs-bubble cs-bubble-bot cs-typing-bubble">
        <span className="cs-typing-label">Reviewing</span>
        <span className="cs-typing-dot" style={{ animationDelay: '0ms' }} />
        <span className="cs-typing-dot" style={{ animationDelay: '150ms' }} />
        <span className="cs-typing-dot" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  );
}

// ─── Waveform Display ───────────────────────────────────────────────────────

export function WaveformDisplay() {
  return (
    <div className="flex items-end justify-center gap-[3px] h-5">
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="cs-wave-bar"
          style={{ animationDelay: `${i * 120}ms` }}
        />
      ))}
    </div>
  );
}

// ─── Emergency Banner ───────────────────────────────────────────────────────

interface EmergencyBannerProps {
  t: (en: string, hi: string) => string;
}

export function EmergencyBanner({ t }: EmergencyBannerProps) {
  return (
    <div className="px-4 py-2 bg-red-50 border-t border-red-200 flex items-center gap-2 flex-shrink-0">
      <AlertTriangle className="w-3.5 h-3.5 text-red-700 flex-shrink-0" />
      <p className="text-red-800 text-[11px] font-medium">
        {t('Crisis? Call 1930 or iCall 9152987821', 'संकट? 1930 या iCall 9152987821 पर कॉल करें')}
      </p>
    </div>
  );
}

// ─── Mic Button ─────────────────────────────────────────────────────────────

interface MicButtonProps {
  isListening: boolean;
  voiceSupported: boolean;
  onToggle: () => void;
  t: (en: string, hi: string) => string;
}

export function MicButton({ isListening, voiceSupported, onToggle, t }: MicButtonProps) {
  if (!voiceSupported) return null;

  return (
    <button
      type="button"
      onClick={onToggle}
      className={`cs-mic-btn ${isListening ? 'cs-mic-active' : 'cs-mic-idle'}`}
      aria-label={
        isListening
          ? t('Stop listening', 'सुनना बंद करें')
          : t('Start voice input', 'आवाज़ इनपुट शुरू करें')
      }
      title={
        isListening
          ? t('Tap to stop', 'रोकने के लिए दबाएं')
          : t('Tap to speak', 'बोलने के लिए दबाएं')
      }
    >
      {isListening ? (
        <Square className="w-4 h-4 fill-current" />
      ) : (
        <Mic className="w-4 h-4" />
      )}
      {isListening && <span className="cs-mic-pulse" />}
    </button>
  );
}

// ─── Chat Input Bar ─────────────────────────────────────────────────────────

interface ChatInputProps {
  input: string;
  isListening: boolean;
  isLoading: boolean;
  voiceSupported: boolean;
  onInputChange: (val: string) => void;
  onSend: () => void;
  onToggleMic: () => void;
  t: (en: string, hi: string) => string;
}

export function ChatInput({
  input, isListening, isLoading, voiceSupported,
  onInputChange, onSend, onToggleMic, t,
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      const nextHeight = Math.min(el.scrollHeight, 96);
      el.style.height = `${Math.max(40, nextHeight)}px`;
      el.style.overflowY = el.scrollHeight > 96 ? 'auto' : 'hidden';
    }
  }, [input]);

  return (
    <div className="cs-input-area">
      <AnimatePresence>
        {isListening && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            className="absolute -top-10 left-0 right-0 flex justify-center pointer-events-none z-10"
          >
            <div className="cs-listening-badge">
              <WaveformDisplay />
              <span className="text-[11px] font-medium ml-1.5">
                {t('Listening — speak now', 'सुन रही हूँ — बोलें')}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="cs-input-row">
        <textarea
          ref={textareaRef}
          id="cybersaathi-input"
          aria-label={t('Message CyberSaathi', 'CyberSaathi को संदेश लिखें')}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={
            isListening
              ? t('Listening... edit or speak', 'सुन रही हूँ... बोलें या लिखें')
              : t('Ask CyberSaathi anything...', 'CyberSaathi से कुछ भी पूछें...')
          }
          className={`cs-text-input ${isListening ? 'cs-text-input-listening' : ''}`}
          autoComplete="off"
          rows={1}
        />

        <MicButton
          isListening={isListening}
          voiceSupported={voiceSupported}
          onToggle={onToggleMic}
          t={t}
        />

        <button
          type="button"
          onClick={onSend}
          disabled={isLoading || !input.trim()}
          className="cs-send-btn"
          aria-label={t('Send message', 'संदेश भेजें')}
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );
}

// ─── Error Display ──────────────────────────────────────────────────────────

interface ErrorDisplayProps {
  error: string;
  onRetry?: () => void;
}

export function ErrorDisplay({ error, onRetry }: ErrorDisplayProps) {
  if (!error) return null;
  return (
    <div className="cs-error-bar" role="alert">
      <span className="cs-error-text">{error}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="cs-retry-btn" aria-label="Retry">
          <RefreshCw className="w-3 h-3" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}

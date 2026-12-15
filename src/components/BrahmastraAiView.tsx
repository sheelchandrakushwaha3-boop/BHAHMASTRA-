import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Send, Sparkles } from 'lucide-react';
import { FII_DII_HISTORY, INDICES_DATA, STOCKS_DATA } from '../data/marketData';
import type { IndexQuote, InstitutionalFlowDay, StockItem } from '../types/market';
import { buildMarketContextSummary } from '../utils/marketLogic';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
}

interface BrahmastraAiViewProps {
  indices?: IndexQuote[];
  stocks?: StockItem[];
  latestFlow?: InstitutionalFlowDay;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
}

const SUGGESTED_PROMPTS = [
  'Analyze today’s NIFTY 50 movement vs live FII/DII cash flow trend',
  'Which stocks look oversold on RSI (< 40) for contrarian study?',
  'Compare TCS vs Infosys fundamentals and delivery strength',
  'Summarize top institutional buying trends in Defence & Retail',
];

export const BrahmastraAiView: React.FC<BrahmastraAiViewProps> = ({
  indices = INDICES_DATA,
  stocks = STOCKS_DATA,
  latestFlow = FII_DII_HISTORY[FII_DII_HISTORY.length - 1],
  initialPrompt,
  onClearInitialPrompt,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to Brahmastra AI. Ask any question about NSE/BSE indices, FII/DII institutional flows, quarterly earnings, or individual stocks in your market snapshot.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const lastTriggeredRef = useRef<string | null>(null);

  const runAnalysis = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const marketContext = buildMarketContextSummary(indices, latestFlow, stocks);

      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed, marketContext }),
      });

      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'error',
            text:
              data.error ??
              'Unable to get an AI response right now. Please try again.',
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.answer!,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: 'Network error connecting to Brahmastra AI server.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && initialPrompt !== lastTriggeredRef.current) {
      lastTriggeredRef.current = initialPrompt;
      runAnalysis(initialPrompt);
      onClearInitialPrompt?.();
    }
  }, [initialPrompt]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    const text = input;
    setInput('');
    runAnalysis(text);
  };

function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-950">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return (
    <div className="space-y-2 text-sm text-slate-800 leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line === '---') return <hr key={idx} className="border-slate-100 my-2" />;
        if (line.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-sm font-bold text-[#0F3D8A] pt-1">
              {renderInlineBold(line.slice(4).replace(/\*\*/g, ''))}
            </h4>
          );
        }
        if (line.startsWith('* ') || line.startsWith('- ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-[#155EEF] font-bold mt-0.5" aria-hidden="true">•</span>
              <span className="flex-1">{renderInlineBold(line.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="rounded-2xl bg-gradient-to-r from-[#081F4D] via-[#13469E] to-[#1D6CE0] text-white p-5 flex items-center justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-amber-300">BRAHMASTRA AI ANALYST</div>
          <h2 className="text-xl font-bold mt-0.5">Market & Equity Intelligence</h2>
          <p className="text-xs sm:text-sm text-blue-100 mt-1">
            Context-aware insights grounded in live NIFTY 50, SENSEX, FII/DII flows, and stock metrics.
          </p>
        </div>
        <div className="w-14 h-14 rounded-xl overflow-hidden border border-amber-400/50 bg-[#07142B] shrink-0">
          <img
            src="/assets/aistudio/10_ba6263f1.jpeg"
            alt="BRAHMASTRA Crest"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Suggested Prompts */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTED_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => runAnalysis(prompt)}
            className="text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:border-[#155EEF] hover:text-[#155EEF] px-3 py-2 rounded-xl transition-colors text-left disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Transcript */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-4 min-h-[340px] max-h-[520px] overflow-y-auto">
        {messages.map((msg) => {
          if (msg.role === 'user') {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#155EEF] text-white px-4 py-2.5 text-sm leading-relaxed">
                  {msg.text}
                </div>
              </div>
            );
          }

          if (msg.role === 'error') {
            return (
              <div
                key={msg.id}
                className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 text-sm"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{msg.text}</span>
              </div>
            );
          }

          return (
            <div key={msg.id} className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-[#0F3D8A] text-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                {renderFormattedText(msg.text)}
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="flex items-center gap-3 text-sm text-slate-500">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-[#155EEF]" />
            </div>
            <span>Analyzing Indian market snapshot...</span>
          </div>
        )}
      </div>

      {/* Prompt Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 bg-white rounded-2xl border border-slate-200 p-2 shadow-xs"
      >
        <label htmlFor="brahmastra-ai-input" className="sr-only">
          Ask Brahmastra AI
        </label>
        <input
          id="brahmastra-ai-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a stock, sector, FII/DII trend, or valuation..."
          className="flex-1 min-w-0 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#155EEF] hover:bg-[#1049BE] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <Send className="w-4 h-4" />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
};

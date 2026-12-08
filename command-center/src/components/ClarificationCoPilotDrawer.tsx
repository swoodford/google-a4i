import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Database,
  GitBranch,
  MapPin,
  Send,
  X,
} from 'lucide-react';
import {
  AgentToolCallBadge,
  CanonicalIntakeCase,
  ChatMessage,
  ManualWhatIfResponse,
  RoutingRecommendationResponse,
  StateCode,
} from '../types/domain';
import { sendClarificationChat } from '../services/api';

interface ClarificationCoPilotDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeState: StateCode;
  activeCoordinatorId: string;
  activeCase: CanonicalIntakeCase;
  routingSummary: RoutingRecommendationResponse;
  whatIfSummary?: ManualWhatIfResponse;
  inspectedHistoricalChainId?: string;
}

const QUICK_PROMPTS = [
  'Why did you skip closer Eval Hubs for this toddler?',
  "Why didn't you use ACS limited_english_rate?",
  'Why does Coordinator 012 look healthy in SQL yet trigger so many breaches?',
  'Summarize the counterfactual risk if sent by paper fax.',
];

function ToolCallExpandable({ badge }: { badge: AgentToolCallBadge }) {
  const [expanded, setExpanded] = useState(false);

  const Icon =
    badge.tool_name.includes('GQL')
      ? GitBranch
      : badge.tool_name.includes('Spatial')
      ? MapPin
      : Database;

  return (
    <div className="rounded border border-slate-200 bg-slate-50 text-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-indigo-800 truncate">
          <Icon className="w-3.5 h-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
          <span className="truncate">{badge.tool_name}</span>
        </span>
        {expanded ? (
          <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
        )}
      </button>
      <div className="px-2.5 pb-1.5 text-[11px] text-slate-600">
        {badge.summary}
      </div>
      {expanded && (
        <pre className="px-2.5 py-2 bg-slate-900 text-slate-100 font-mono text-[10px] overflow-x-auto leading-relaxed border-t border-slate-800">
          {badge.gql_or_sql_preview}
        </pre>
      )}
    </div>
  );
}

function renderInlineCode(text: string) {
  return text.split(/(`[^`]+`)/g).map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="font-mono text-[11px] bg-slate-100 text-indigo-900 px-1 py-0.5 rounded"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderSimpleMarkdown(md: string) {
  return md.split('\n').map((line, i) => {
    if (!line.trim()) {
      return <div key={i} className="h-2" />;
    }
    const tokens = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <p key={i} className="text-xs text-slate-800 leading-relaxed">
        {tokens.map((tok, j) => {
          if (tok.startsWith('**') && tok.endsWith('**')) {
            return (
              <strong key={j} className="font-semibold text-slate-950">
                {renderInlineCode(tok.slice(2, -2))}
              </strong>
            );
          }
          return <React.Fragment key={j}>{renderInlineCode(tok)}</React.Fragment>;
        })}
      </p>
    );
  });
}

export const ClarificationCoPilotDrawer: React.FC<
  ClarificationCoPilotDrawerProps
> = ({
  isOpen,
  onClose,
  activeState,
  activeCoordinatorId,
  activeCase,
  routingSummary,
  whatIfSummary,
  inspectedHistoricalChainId,
}) => {
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome-1',
      role: 'assistant',
      timestamp: '09:34',
      content: `Ready to assist **${activeCoordinatorId}** on **${activeCase.case_id}** (${activeCase.child_age_months}m, ${activeCase.primary_home_language}, GEOID \`"${activeCase.child_home_tract_geoid}"\`). Ask why specific Evaluation Hubs were skipped, how ISO GQL uncovers hidden bounce hubs, or inspect the SQL/GQL tool calls below.`,
      tool_calls: [
        {
          tool_name: 'ISO GQL ReferralGraph -{2,4}->',
          summary: `Loaded ${activeState} ReferralGraph (2-to-4 hop candidate paths <=45d)`,
          gql_or_sql_preview: `GRAPH a4i_early_intervention.ReferralGraph
MATCH (c:CareNode {state_code: '${activeState}'})-[h:ReferralHandoff]->{2,4}(v:CareNode)
RETURN COUNT(*) AS candidate_multi_hop_chains;`,
        },
      ],
    },
  ]);

  if (!isOpen) return null;

  const handleAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toTimeString().slice(0, 5),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsSending(true);

    try {
      const response = await sendClarificationChat({
        message: trimmed,
        active_state: activeState,
        active_coordinator_id: activeCoordinatorId,
        active_case: activeCase,
        routing_summary: routingSummary,
        what_if_summary: whatIfSummary,
        inspected_historical_chain_id: inspectedHistoricalChainId,
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: response.reply_markdown,
        timestamp: new Date().toTimeString().slice(0, 5),
        tool_calls: response.tool_calls_executed,
        source: response.source,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `Unable to reach ADK endpoint: ${
            err instanceof Error ? err.message : String(err)
          }. Switch back to Mock Mode in Tab 6 if Cloud Run is offline.`,
          timestamp: new Date().toTimeString().slice(0, 5),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <aside
      aria-label="Coordinator Clarification Co-Pilot"
      className="w-full lg:w-96 shrink-0 bg-white border-l border-slate-200 flex flex-col h-[calc(100vh-6.25rem)] sticky top-[6.25rem]"
    >
      {/* Drawer Header */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-display font-bold text-slate-900">
            Coordinator Clarification Co-Pilot
          </h2>
          <p className="text-[11px] text-slate-500">
            Context: {activeCase.case_id} · {activeState} · {activeCoordinatorId}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Clarification Co-Pilot drawer"
          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* 1-Click Quick Prompt Chips */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 space-y-1.5">
        <div className="text-[11px] font-semibold text-slate-600">
          Quick Graph Reasoning Prompts:
        </div>
        <div className="flex flex-col gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isSending}
              onClick={() => handleAsk(prompt)}
              className="text-left text-[11px] font-medium text-indigo-800 bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-md px-2.5 py-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`space-y-2 ${
              m.role === 'user' ? ' flex flex-col items-end' : ''
            }`}
          >
            <div className="text-[10px] text-slate-400 font-mono">
              {m.role === 'user' ? 'Coordinator' : 'Part C Graph Co-Pilot'} · {m.timestamp}
            </div>
            <div
              className={`rounded-lg p-3 space-y-1.5 max-w-full ${
                m.role === 'user'
                  ? 'bg-indigo-700 text-white text-xs'
                  : 'bg-white border border-slate-200'
              }`}
            >
              {m.role === 'user' ? (
                <p className="text-xs leading-relaxed">{m.content}</p>
              ) : (
                renderSimpleMarkdown(m.content)
              )}
            </div>

            {m.role === 'assistant' && m.source && (
              <div className="text-[10px] font-semibold text-slate-500">
                {m.source === 'adk' ? 'Answered by the ADK agent · Gemini + live ReferralGraph tools' : 'Answered by the built-in engine'}
              </div>
            )}

            {/* Expandable Agent Tool-Call Execution Blocks */}
            {m.tool_calls && m.tool_calls.length > 0 && (
              <div className="space-y-1.5 w-full">
                {m.tool_calls.map((tc, idx) => (
                  <ToolCallExpandable key={`${m.id}-tc-${idx}`} badge={tc} />
                ))}
              </div>
            )}
          </div>
        ))}
        {isSending && (
          <div className="text-xs text-slate-500 font-mono">
            Asking the ADK agent: Gemini is running ReferralGraph ISO GQL tools (usually 15–30 s)...
          </div>
        )}
      </div>

      {/* Chat Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk(input);
        }}
        className="p-3 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <label htmlFor="copilot-chat-input" className="sr-only">
          Ask Coordinator Co-Pilot a routing or bottleneck question
        </label>
        <input
          id="copilot-chat-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about hops, bounces, or SQL/GQL..."
          className="flex-1 h-9 rounded-lg border border-slate-300 px-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          aria-label="Send question to Co-Pilot"
          className="h-9 px-3 rounded-lg bg-indigo-700 text-white text-xs font-semibold hover:bg-indigo-800 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Ask</span>
        </button>
      </form>
    </aside>
  );
};

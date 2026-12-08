"""First Milestones: IDEA Part C 45-day triage agent (ADK).

Pipeline: analyst (tools + BigQuery MCP) -> formatter (structured `Brief` for the frontend).
ADK cannot combine tools with output_schema on one agent, hence two stages.
All provider/referral data is 100% synthetic.
"""
import os

import google.auth
import google.auth.transport.requests
from google.adk.agents import LlmAgent, SequentialAgent
from google.genai import types
from google.adk.tools.mcp_tool.mcp_session_manager import StreamableHTTPConnectionParams
from google.adk.tools.mcp_tool.mcp_toolset import McpToolset

from .brief_schema import Brief
from .tools import (analyze_state, equity_audit, find_bounce_hubs, find_breached_chains,
                    get_chain_hops, recommend_pathway)

MODEL = os.environ.get("MODEL", "gemini-2.5-flash")
# The tools do the analysis; skip model "thinking" to cut latency.
FAST = types.GenerateContentConfig(thinking_config=types.ThinkingConfig(thinking_budget=0))
BQ_MCP_URL = os.environ.get("BQ_MCP_URL", "https://bigquery.googleapis.com/mcp")  # unverified default


def _bq_headers(_ctx=None) -> dict:
    creds, project = google.auth.default(scopes=["https://www.googleapis.com/auth/bigquery"])
    creds.refresh(google.auth.transport.requests.Request())
    return {"Authorization": f"Bearer {creds.token}", "x-goog-user-project": project or ""}


tools = [analyze_state, find_breached_chains, get_chain_hops, find_bounce_hubs, recommend_pathway,
         equity_audit]
if BQ_MCP_URL:  # Google-managed BigQuery MCP server (connects lazily on first use)
    tools.append(McpToolset(connection_params=StreamableHTTPConnectionParams(url=BQ_MCP_URL),
                            header_provider=_bq_headers))

analyst = LlmAgent(
    name="analyst",
    model=MODEL,
    generate_content_config=FAST,
    tools=tools,
    output_key="analysis",
    instruction="""You support an internal IDEA Part C intake coordinator. The 45-day IFSP limit is 45
days total. You do not diagnose; all data is synthetic. NEVER ask the user questions: assume defaults
(state MS, Medicaid and bilingual required) and say what you assumed.
Read the user's request and extract: the two-letter state (MS, AL, GA, TX, CA or NY; convert state
names; default MS); an 11-digit census tract GEOID if present (keep leading zeros,
pass as tract_geoid); needs_medicaid (false only if they say no Medicaid / private insurance); and
needs_bilingual (true for Spanish/bilingual/another language, false if they say English only).
Then call analyze_state ONCE with those arguments (state_code included) (leave tract empty if none given). It returns the
observed breached path, the bounce hub, the recommended path with its total, and the equity audit.
Use the other tools only if the user asks something analyze_state does not cover.
Write your answer as: the observed path and total; the bounce hub and one sentence on why a flat
waitlist sort misses it (its own wait looks healthy, but paper_fax handoffs cause re-referrals); the
recommended path and whether the total is <= 45 (say honestly if not); the equity audit; and a
plain-language caregiver note (about 6th-grade reading level, no jargon) with the next step.
Report every number exactly as returned; never invent data.""",
)

formatter = LlmAgent(
    name="formatter",
    model=MODEL,
    generate_content_config=FAST,
    output_schema=Brief,
    instruction=(
        "Convert this analysis into the Brief schema. Copy names and numbers unchanged. Fill every "
        "field from the analysis: hops as separate entries, why_flat_sort_missed_it as a sentence, "
        "one equity_audit entry per tract, assumptions copied verbatim. Never leave a list empty if the analysis has the data.\n{analysis}"
    ),
)

root_agent = SequentialAgent(name="first_milestones", sub_agents=[analyst, formatter])

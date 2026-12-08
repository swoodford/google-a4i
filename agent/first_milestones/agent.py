"""First Milestones: IDEA Part C 45-day triage agent (ADK).

Pipeline: analyst (tools + BigQuery MCP) -> formatter (structured `Brief` for the frontend).
ADK cannot combine tools with output_schema on one agent, hence two stages.
All provider/referral data is 100% synthetic.
"""
import os

import google.auth
import google.auth.transport.requests
from google.adk.agents import LlmAgent, SequentialAgent
from google.adk.tools.mcp_tool.mcp_session_manager import StreamableHTTPConnectionParams
from google.adk.tools.mcp_tool.mcp_toolset import McpToolset

from .brief_schema import Brief
from .tools import (equity_audit, find_bounce_hubs, find_breached_chains, get_chain_hops,
                    recommend_pathway)

MODEL = os.environ.get("MODEL", "gemini-2.5-flash")
BQ_MCP_URL = os.environ.get("BQ_MCP_URL", "https://bigquery.googleapis.com/mcp")  # unverified default


def _bq_headers(_ctx=None) -> dict:
    creds, project = google.auth.default(scopes=["https://www.googleapis.com/auth/bigquery"])
    creds.refresh(google.auth.transport.requests.Request())
    return {"Authorization": f"Bearer {creds.token}", "x-goog-user-project": project or ""}


tools = [find_breached_chains, get_chain_hops, find_bounce_hubs, recommend_pathway, equity_audit]
if BQ_MCP_URL:  # Google-managed BigQuery MCP server (connects lazily on first use)
    tools.append(McpToolset(connection_params=StreamableHTTPConnectionParams(url=BQ_MCP_URL),
                            header_provider=_bq_headers))

analyst = LlmAgent(
    name="analyst",
    model=MODEL,
    tools=tools,
    output_key="analysis",
    instruction="""You support an internal IDEA Part C intake coordinator. The 45-day IFSP limit is 45
days total. You do not diagnose; all data is synthetic. NEVER ask the user questions: assume defaults
(state MS, Medicaid and bilingual required) and say what you assumed. Always do ALL of these steps:
1. find_breached_chains, then get_chain_hops on the worst chain -> the observed path (every hop with
   from, to, channel, wait_days, and total).
2. find_bounce_hubs -> the top bounce hub: its internal wait, breached episodes, fax hops, and why a
   flat waitlist sort misses it (own wait looks healthy; paper_fax handoffs cause downstream re-referrals).
3. recommend_pathway (leave tract empty if the user gave none) -> choose the nearest eligible evaluation
   hub. Build the recommended path: the chain's origin clinic -> an intake coordinator with an
   electronic route -> that hub, using the electronic average waits returned. Sum the waits and state
   whether the total is <= 45; if not, say so honestly.
4. equity_audit -> neighborhoods hit hardest by >45-day breaches.
Report every number exactly from tool results; never invent data. End with a plain-language caregiver
note (about 6th-grade reading level, no jargon) naming the next step and who will contact them.""",
)

formatter = LlmAgent(
    name="formatter",
    model=MODEL,
    output_schema=Brief,
    instruction=(
        "Convert this analysis into the Brief schema. Copy names and numbers unchanged. Fill every "
        "field from the analysis: hops as separate entries, why_flat_sort_missed_it as a sentence, "
        "one equity_audit entry per tract. Never leave a list empty if the analysis has the data.\n{analysis}"
    ),
)

root_agent = SequentialAgent(name="first_milestones", sub_agents=[analyst, formatter])

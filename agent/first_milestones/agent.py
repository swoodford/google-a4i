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
from .tools import equity_audit, find_bounce_hubs, find_breached_chains, recommend_pathway

MODEL = os.environ.get("MODEL", "gemini-2.5-flash")
BQ_MCP_URL = os.environ.get("BQ_MCP_URL", "https://bigquery.googleapis.com/mcp")  # unverified default


def _bq_headers(_ctx=None) -> dict:
    creds, project = google.auth.default(scopes=["https://www.googleapis.com/auth/bigquery"])
    creds.refresh(google.auth.transport.requests.Request())
    return {"Authorization": f"Bearer {creds.token}", "x-goog-user-project": project or ""}


tools = [find_breached_chains, find_bounce_hubs, recommend_pathway, equity_audit]
if BQ_MCP_URL:  # Google-managed BigQuery MCP server (connects lazily on first use)
    tools.append(McpToolset(connection_params=StreamableHTTPConnectionParams(url=BQ_MCP_URL),
                            header_provider=_bq_headers))

analyst = LlmAgent(
    name="analyst",
    model=MODEL,
    tools=tools,
    output_key="analysis",
    instruction=f"""You support an internal IDEA Part C intake coordinator. The 45-day IFSP clock is
{45} days total. You do not diagnose; all data is synthetic. Using the tools:
1. find_breached_chains and find_bounce_hubs: identify the top bounce hub (internal wait looks fine,
   but many breached episodes route through it, often via paper_fax).
2. recommend_pathway: pick an evaluation hub meeting Medicaid + bilingual needs, nearest the child's
   tract. Build observed_path from a real breached chain and recommended_path using electronic waits.
   Sum the waits; the recommended total must be <= 45 or say it cannot be met.
3. equity_audit: neighborhoods hit by >45-day breaches.
Default state MS unless the user says otherwise. Report every number from tool results; never invent
data. Finish with a plain-language caregiver note (no jargon, ~6th grade).""",
)

formatter = LlmAgent(
    name="formatter",
    model=MODEL,
    output_schema=Brief,
    instruction="Convert this analysis into the Brief schema exactly, copying numbers unchanged:\n{analysis}",
)

root_agent = SequentialAgent(name="first_milestones", sub_agents=[analyst, formatter])

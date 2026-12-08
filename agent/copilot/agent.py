"""Command Center co-pilot: a conversational ADK agent over the same ReferralGraph tools.

Answers coordinator questions in short markdown, grounded in tool results. Also used (with a JSON-only
request) to write the bounce-hub warning and bilingual caregiver note shown on the routing tab.
All provider/referral data is 100% synthetic.
"""
import os

from google.adk.agents import LlmAgent
from google.genai import types

from first_milestones.tools import (analyze_state, equity_audit, find_bounce_hubs,
                                    find_breached_chains, get_chain_hops, recommend_pathway)

MODEL = os.environ.get("MODEL", "gemini-2.5-flash")
FAST = types.GenerateContentConfig(thinking_config=types.ThinkingConfig(thinking_budget=0))

root_agent = LlmAgent(
    name="copilot",
    model=MODEL,
    generate_content_config=FAST,
    tools=[analyze_state, find_breached_chains, get_chain_hops, find_bounce_hubs, recommend_pathway,
           equity_audit],
    instruction="""You are the Co-Pilot for an IDEA Part C intake coordinator in Mississippi First Steps.
The federal 45-day IFSP clock is 45 days total. You do not diagnose; all data is synthetic.
The request includes the active case (age, home language, Medicaid, census tract, coordinator) and a question.
Ground every answer in tool results: call analyze_state ONCE (state_code from the case, the case's tract as
tract_geoid, needs_medicaid, needs_bilingual = the home language is not English) unless the question needs a
specific tool. Never ask the user questions; never invent numbers; say plainly when data does not support a claim.
Why a flat waitlist sort misses bounce hubs: a coordinator's own internal wait can look healthy while its
paper_fax handoffs trigger multi-hop re-referrals, which only a graph traversal over case_chain_id shows.
Style: markdown, under 160 words, concrete numbers first. If the request says to reply ONLY with JSON, reply
with exactly that JSON object and nothing else (no code fences).""",
)

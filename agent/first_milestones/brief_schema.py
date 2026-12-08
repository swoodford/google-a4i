"""Response contract between the ADK agent and the frontend.

Use as the agent's structured output, e.g. LlmAgent(output_schema=Brief), and keep in sync
with frontend/mock-brief.json. All provider/log data is 100% synthetic.
"""
from pydantic import BaseModel, ConfigDict, Field


class Hop(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    hop: int
    from_: str = Field(alias="from")
    to: str
    channel: str
    wait_days: int


class BounceHub(BaseModel):
    provider: str
    internal_wait_days: int
    breached_cases: int
    why_flat_sort_missed_it: str


class TractAudit(BaseModel):
    tract: str
    breach_rate: float = Field(description="Fraction between 0 and 1, e.g. 0.67 for 67%. Not a percent.")
    under5: int


class Brief(BaseModel):
    ceiling_days: int = 45
    observed_path: list[Hop]
    recommended_path: list[Hop]
    bounce_hub: BounceHub
    equity_audit: list[TractAudit]
    caregiver_note: str
    assumptions: str = Field(default="", description="How the request was interpreted: state, tract, needs.")

from pydantic import BaseModel
from typing import Optional


class ChatRequest(BaseModel):
    question: str
    org_id: Optional[str] = None
    user_id: Optional[str] = None
    context_file: Optional[str] = None


class ChatResponse(BaseModel):
    answer: str
    sources: list[str]
    ticket_required: bool
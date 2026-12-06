from fastapi import APIRouter
from api.schemas import ChatRequest, ChatResponse
from rag.rag_service import ask_ai

router = APIRouter()


@router.get("/")
def health():
    return {
        "status": "healthy"
    }


@router.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    return ask_ai(request.question)
from rag.prompt import build_prompt
from rag.llm import get_llm

llm = get_llm()


def ask_ai(question: str):

    prompt, sources = build_prompt(question)

    response = llm.invoke(prompt)

    answer = response.content

    ticket_required = (
        "i don't know" in answer.lower()
        or "not found" in answer.lower()
        or "not available" in answer.lower()
        or "based on the provided documents" in answer.lower()
    )

    return {
        "answer": answer,
        "sources": sorted(list(sources)),
        "ticket_required": ticket_required
    }
from rag.retriever import retrieve


def build_prompt(question):
    matches = retrieve(question)

    context = ""
    sources = set()

    for match in matches:
        source = match.metadata.get("source", "Unknown")
        sources.add(source)

        context += f"""
Source: {source}

Content:
{match.metadata['text']}

----------------------------------------
"""

    prompt = f"""
You are an AI assistant for a company.

Use ONLY the provided context.

If the answer is not present in the context, reply exactly:
"I don't know based on the provided documents."

When you answer, also mention which source document(s) you used.

Context:
{context}

Question:
{question}

Answer:
"""

    return prompt, list(sources)
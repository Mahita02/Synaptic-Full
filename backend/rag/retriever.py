from rag.embedder import get_embeddings
from rag.pineconedb import get_index


def retrieve(query, top_k=5):
    embeddings = get_embeddings()
    index = get_index()

    query_embedding = embeddings.embed_query(query)

    results = index.query(
        vector=query_embedding,
        top_k=top_k,
        include_metadata=True
    )

    return results.matches


if __name__ == "__main__":
    question = "What is the employee leave policy?"

    matches = retrieve(question)

    for i, match in enumerate(matches, start=1):
        print("=" * 80)
        print(f"Result {i}")
        print(f"Score: {match.score}")
        print(f"Source: {match.metadata.get('source')}")
        print(match.metadata.get("text"))
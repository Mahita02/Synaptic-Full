from langchain_huggingface import HuggingFaceEmbeddings


def get_embeddings():
    embeddings = HuggingFaceEmbeddings(
        model_name="sentence-transformers/all-MiniLM-L6-v2"
    )
    return embeddings


if __name__ == "__main__":
    embeddings = get_embeddings()

    vector = embeddings.embed_query("Hello World")

    print(f"Embedding Dimension: {len(vector)}")
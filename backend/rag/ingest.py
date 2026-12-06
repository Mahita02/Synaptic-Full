from rag.loader import load_documents
from rag.chunker import chunk_documents
from rag.embedder import get_embeddings
from rag.pineconedb import get_index
import uuid


def ingest_documents():
    print("Loading documents...")
    docs = load_documents()

    print(f"Loaded {len(docs)} pages")

    print("Splitting documents...")
    chunks = chunk_documents(docs)

    print(f"Created {len(chunks)} chunks")

    embeddings = get_embeddings()
    index = get_index()

    vectors = []

    print("Creating embeddings...")

    for chunk in chunks:
        embedding = embeddings.embed_query(chunk.page_content)

        vectors.append({
            "id": str(uuid.uuid4()),
            "values": embedding,
            "metadata": {
                "text": chunk.page_content,
                "source" : chunk.metadata.get("source","Unknown")
            }
        })

    print("Uploading to Pinecone...")

    index.upsert(vectors=vectors)

    print("✅ Upload Complete!")


if __name__ == "__main__":
    ingest_documents()
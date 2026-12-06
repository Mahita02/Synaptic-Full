import os
from langchain_community.document_loaders import PyPDFLoader


def load_documents(data_folder="data"):
    """
    Loads all PDF files from the data folder.
    """

    documents = []

    for file in os.listdir(data_folder):
        if file.endswith(".pdf"):
            path = os.path.join(data_folder, file)

            print(f"Loading {file}...")

            loader = PyPDFLoader(path)
            documents.extend(loader.load())

    return documents


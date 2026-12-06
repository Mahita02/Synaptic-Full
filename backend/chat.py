from rag.rag_service import ask_ai


def main():
    print("=" * 60)
    print("🤖 Synaptic")
    print("Type 'exit' to quit")
    print("=" * 60)

    while True:
        question = input("\nYou: ")

        if question.lower() in ["exit", "quit"]:
            print("\nGoodbye! 👋")
            break

        try:
            # Ask the AI
            result = ask_ai(question)

            # Print answer
            print("\nSynaptic:")
            print(result["answer"])

            # Print sources
            print("\n📄 Sources Used:")
            for source in sorted(result["sources"]):
                print(f"• {source}")

        except Exception as e:
            print(f"\n❌ Error: {e}")


if __name__ == "__main__":
    main()
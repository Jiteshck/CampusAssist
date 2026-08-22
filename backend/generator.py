import google.generativeai as genai
from .config import get_settings

settings = get_settings()

# Initialize Gemini if the key is available
if settings.gemini_api_key:
    genai.configure(api_key=settings.gemini_api_key)

def generate_answer(query: str, retrieved_chunks: list[dict]) -> str:
    if not settings.gemini_api_key:
        return "Error: GEMINI_API_KEY is missing from your environment variables."

    # 1. Format the database chunks into readable text for the LLM
    context_text = "\n\n".join(
        [f"Source: {chunk['document_title']} (Page {chunk['page_number']})\nContent: {chunk['text']}" 
         for chunk in retrieved_chunks]
    )

    # 2. Build the strict prompt
    prompt = f"""You are CampusAssist, an AI Student Service Assistant for MIT-WPU.
    Answer the student's question based ONLY on the following official university context. 

    RULES:
    1. If the answer cannot be found in the context, say exactly: "I couldn't find sufficient information in the CampusAssist knowledge base to answer this reliably." Do not invent or guess information.
    2. If a procedure requires a physical visit, clearly state the location (e.g., SSW - Maitreyi Building).
    3. Keep your answer clear, polite, and formatted with bullet points if explaining a multi-step procedure.

    CONTEXT:
    {context_text}

    STUDENT QUESTION: {query}
    
    ANSWER:"""

    # 3. Request the answer from Gemini
    try:
        model = genai.GenerativeModel(settings.gemini_model)
        response = model.generate_content(prompt)
        return response.text
    except Exception as e:
        return f"Sorry, I encountered an error while generating the response: {str(e)}"
import os
from google import genai
from google.genai import types

from .config import SYSTEM_INSTRUCTION, MODEL_NAME
from .tools import TOOLS_LIST

API_KEY = os.environ.get("API_KEY") or os.environ.get("GEMINI_API_KEY")
client = genai.Client(api_key=API_KEY) if API_KEY else None

def ask_synapse(prompt: str) -> str:
    if client is None:
        raise RuntimeError("Gemini client not configured. Set API_KEY or GEMINI_API_KEY.")

    response = client.models.generate_content(
        model=MODEL_NAME,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            tools=TOOLS_LIST,
        ),
    )
    return response.text or "(No response from model.)"
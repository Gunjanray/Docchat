import os
from pathlib import Path

from dotenv import load_dotenv
from sarvamai import SarvamAI
from sarvamai.core.api_error import ApiError


load_dotenv(Path(__file__).with_name(".env"))
client = SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"])
try:
    response = client.chat.completions_v2(
        model="sarvam-105b",
        messages=[{"role": "user", "content": "What is the capital of India? Reply in one sentence."}],
        reasoning_effort="none",
        max_tokens=64,
    )
except ApiError as error:
    raise SystemExit(f"Sarvam API call failed (HTTP {error.status_code}).") from None
print(response.choices[0].message.content)

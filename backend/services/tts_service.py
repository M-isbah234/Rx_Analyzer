import io
from typing import Literal

from gtts import gTTS


def synthesize_speech_mp3(text: str, language: Literal["en", "ur"]) -> io.BytesIO:
    """Generate MP3 audio completely in memory using gTTS (zero temp files on disk)."""
    cleaned = text.strip()
    if not cleaned:
        raise ValueError("Text for TTS must not be empty.")

    buffer = io.BytesIO()
    tts = gTTS(text=cleaned, lang=language, slow=False)
    tts.write_to_fp(buffer)
    buffer.seek(0)
    return buffer

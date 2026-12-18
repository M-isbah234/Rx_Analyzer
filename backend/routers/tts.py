from fastapi import APIRouter, HTTPException, status
from fastapi.responses import StreamingResponse

from schemas import TTSRequest
from services.tts_service import synthesize_speech_mp3

router = APIRouter()


@router.post(
    "/tts",
    response_class=StreamingResponse,
    summary="Generate dual-language (English / Urdu) MP3 speech in memory",
)
async def text_to_speech(payload: TTSRequest) -> StreamingResponse:
    """Generate MP3 audio with gTTS in memory (no temporary files written to disk)."""
    try:
        audio_buffer = synthesize_speech_mp3(
            text=payload.text,
            language=payload.language,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Text-to-speech generation failed: {exc}",
        ) from exc

    return StreamingResponse(
        audio_buffer,
        media_type="audio/mpeg",
        headers={
            "Content-Disposition": f'inline; filename="rx-reader-{payload.language}.mp3"',
            "Cache-Control": "no-store",
        },
    )

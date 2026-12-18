from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config import get_settings
from routers import allergies, analyze, history, safety, tts

settings = get_settings()

app = FastAPI(
    title="Rx Reader API",
    description=(
        "AI Prescription Reader & History Portal backend. "
        "A reading aid, not medical advice. Always confirm with your pharmacist or doctor."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["Health"])
async def health_check() -> dict[str, str]:
    """Liveness endpoint."""
    return {"status": "ok"}


@app.get("/api/config-status", tags=["Health"])
async def config_status() -> dict[str, bool]:
    """Non-sensitive readiness flags showing which external integrations are configured."""
    current = get_settings()
    return {
        "gemini_configured": current.gemini_configured,
        "supabase_configured": current.supabase_configured,
    }


app.include_router(analyze.router, prefix="/api", tags=["Analyze"])
app.include_router(history.router, prefix="/api", tags=["Prescriptions"])
app.include_router(tts.router, prefix="/api", tags=["TTS"])
app.include_router(safety.router, prefix="/api", tags=["Safety"])
app.include_router(allergies.router, prefix="/api", tags=["Allergies"])

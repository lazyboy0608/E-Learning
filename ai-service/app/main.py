from functools import lru_cache
from typing import Optional

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.schemas import PdfExtractionResponse
from app.services.gemini_extractor import (
    GeminiConfigError,
    GeminiRateLimitError,
    GeminiServiceUnavailableError,
    extract_questions_from_pdf,
)


class Settings(BaseSettings):
    gemini_api_key: str = ""
    gemini_model_fast: str = "gemini-3.5-flash"
    gemini_model_fallbacks: str = "gemini-3.5-flash-lite,gemini-3.8-flash,gemini-3.6-flash,gemini-3.1-flash-lite,gemini-2.5-flash-lite"
    internal_api_token: str = "smartedu-ai-internal-secret"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()


app = FastAPI(title="SmartEdu AI PDF Extractor", version="1.0.0")


def verify_internal_token(
    x_internal_token: Optional[str] = Header(default=None),
    settings: Settings = Depends(get_settings),
):
    if not x_internal_token or x_internal_token != settings.internal_api_token:
        raise HTTPException(status_code=401, detail="Unauthorized internal token")


@app.get("/health")
def health(settings: Settings = Depends(get_settings)):
    return {
        "status": "ok",
        "model": settings.gemini_model_fast,
        "api_key_configured": bool(settings.gemini_api_key and settings.gemini_api_key != "your_gemini_api_key_here"),
    }


@app.post("/api/parse-pdf", response_model=PdfExtractionResponse, dependencies=[Depends(verify_internal_token)])
async def parse_pdf(
    file: UploadFile = File(...),
    subject_name: Optional[str] = Form(default=None),
    use_ocr_markdown: bool = Form(default=False),
    settings: Settings = Depends(get_settings),
):
    if file.content_type not in ("application/pdf", "application/octet-stream") and not (
        file.filename and file.filename.lower().endswith(".pdf")
    ):
        raise HTTPException(status_code=422, detail="Chỉ hỗ trợ tệp định dạng PDF.")

    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(status_code=422, detail="Tệp PDF rỗng.")
    if len(pdf_bytes) > 20 * 1024 * 1024:
        raise HTTPException(status_code=422, detail="Dung lượng PDF vượt quá 20MB.")

    try:
        fallback_list = [m.strip() for m in settings.gemini_model_fallbacks.split(",") if m.strip()]
        return extract_questions_from_pdf(
            pdf_bytes=pdf_bytes,
            subject_name=subject_name,
            api_key=settings.gemini_api_key,
            model_name=settings.gemini_model_fast,
            fallback_models=fallback_list,
            use_ocr_markdown=use_ocr_markdown,
        )
    except GeminiRateLimitError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
    except GeminiServiceUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except GeminiConfigError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Lỗi xử lý PDF bằng Gemini AI: {exc}") from exc

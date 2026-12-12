from fastapi.testclient import TestClient

from app.main import app, get_settings
from app.schemas import ExtractedQuestion, MatchingPair, PdfExtractionResponse, ReadingPassage
from app.services.gemini_extractor import (
    GeminiRateLimitError,
    balance_latex_dollars,
    post_process_response,
)

client = TestClient(app)


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["model"] == "gemini-3.5-flash"


def test_parse_pdf_requires_internal_token():
    res = client.post(
        "/api/parse-pdf",
        files={"file": ("exam.pdf", b"%PDF-1.4 fake", "application/pdf")},
    )
    assert res.status_code == 401


def test_post_process_normalizes_all_question_types():
    raw = PdfExtractionResponse(
        detected_subject="Toán học",
        questions=[
            ExtractedQuestion(
                type="mcq",
                content="Tính $\\frac{1}{2} + \\frac{1}{3}$ = ?",
                options=["A. $\\frac{5}{6}$", "B. $\\frac{2}{5}$"],
                correct_answers=["A"],
                needs_media_review=False,
            ),
            ExtractedQuestion(
                type="fill_blank",
                content="Giá trị của $\\sqrt{16}$ là ____.",
                correct_answers=["4"],
            ),
            ExtractedQuestion(
                type="matching",
                content="Nối biểu thức tương ứng",
                matching_left=["$2^3$", "$3^2$"],
                matching_right=["9", "8"],
                matching_pairs=[MatchingPair(left_index=0, right_index=1), MatchingPair(left_index=1, right_index=0)],
            ),
            ExtractedQuestion(
                type="table_fill",
                content="Điền bảng",
                table_headers=["x", "x^2"],
                table_rows=[["2", "4"]],
            ),
        ],
    )
    processed = post_process_response(raw)
    assert processed.questions[0].options == ["$\\frac{5}{6}$", "$\\frac{2}{5}$"]
    assert processed.questions[0].correct_answers == ["a"]
    assert "__BLANK_1__" in processed.questions[1].content
    assert processed.questions[1].correct_answers == ["4"]
    assert processed.questions[2].matching_pairs == [
        MatchingPair(left_index=0, right_index=1),
        MatchingPair(left_index=1, right_index=0),
    ]
    assert processed.questions[3].table_rows == [["2", "4"]]


def test_balance_latex_dollars():
    assert balance_latex_dollars("Tính $x^2 + 1") == "Tính x^2 + 1"
    assert balance_latex_dollars("Tính $x^2 + 1$") == "Tính $x^2 + 1$"


def test_parse_pdf_returns_429_on_rate_limit(monkeypatch):
    def fake_extract(*args, **kwargs):
        raise GeminiRateLimitError("Rate limit 429")

    monkeypatch.setattr("app.main.extract_questions_from_pdf", fake_extract)
    token = get_settings().internal_api_token
    res = client.post(
        "/api/parse-pdf",
        headers={"X-Internal-Token": token},
        files={"file": ("exam.pdf", b"%PDF-1.4 fake", "application/pdf")},
    )
    assert res.status_code == 429
    assert "429" in res.json()["detail"]


def test_parse_pdf_passes_use_ocr_markdown_flag(monkeypatch):
    captured = {}

    def fake_extract(*args, **kwargs):
        captured["use_ocr_markdown"] = kwargs.get("use_ocr_markdown")
        return PdfExtractionResponse(
            questions=[
                ExtractedQuestion(
                    type="mcq",
                    content="[Đoạn văn tham khảo]\nText...\n\n[Câu hỏi]\nChoose A",
                    options=["on", "in"],
                    correct_answers=["a"],
                )
            ],
            ocr_markdown="# Question 1\n...",
        )

    monkeypatch.setattr("app.main.extract_questions_from_pdf", fake_extract)
    token = get_settings().internal_api_token
    res = client.post(
        "/api/parse-pdf",
        headers={"X-Internal-Token": token},
        data={"use_ocr_markdown": "true"},
        files={"file": ("scan.pdf", b"%PDF-1.4 fake", "application/pdf")},
    )
    assert res.status_code == 200
    assert captured["use_ocr_markdown"] is True
    assert res.json()["ocr_markdown"] == "# Question 1\n..."


def test_post_process_attaches_shared_reading_passage():
    raw = PdfExtractionResponse(
        passages=[ReadingPassage(passage_id="P1", text="Vietnam Art Exhibition 2025...")],
        questions=[
            ExtractedQuestion(
                type="mcq",
                passage_id="P1",
                content="Question 1. (1) ____",
                options=["whom", "which"],
                correct_answers=["b"],
            )
        ],
    )
    processed = post_process_response(raw)
    assert "[Đoạn văn tham khảo]" in processed.questions[0].content
    assert "Vietnam Art Exhibition 2025..." in processed.questions[0].content
    assert "Question 1. (1) ____" in processed.questions[0].content


def test_model_fallback_on_503(monkeypatch):
    from app.services.gemini_extractor import extract_questions_from_pdf

    calls = []

    class FakeModels:
        def generate_content(self, model, contents, config):
            calls.append(model)
            if model == "gemini-3.5-flash":
                raise RuntimeError("503 UNAVAILABLE")

            class FakeResp:
                text = PdfExtractionResponse(
                    questions=[
                        ExtractedQuestion(
                            type="mcq",
                            content="Question 1: Choose correct option",
                            options=["whom", "which"],
                            correct_answers=["b"],
                        )
                    ]
                ).model_dump_json()

            return FakeResp()

    class FakeClient:
        def __init__(self, api_key):
            self.models = FakeModels()

    monkeypatch.setattr("app.services.gemini_extractor.genai.Client", FakeClient)
    monkeypatch.setattr("app.services.gemini_extractor.time.sleep", lambda *_: None)

    res = extract_questions_from_pdf(
        pdf_bytes=b"%PDF-1.4 fake",
        api_key="fake-key",
        model_name="gemini-3.5-flash",
        fallback_models=["gemini-3.8-flash"],
    )
    assert calls == ["gemini-3.5-flash", "gemini-3.8-flash"]
    assert len(res.questions) == 1
    assert res.used_model == "gemini-3.8-flash"


def test_auto_retry_ocr_when_single_pass_empty(monkeypatch):
    from app.services.gemini_extractor import extract_questions_from_pdf

    call_count = {"n": 0}

    class FakeModels:
        def generate_content(self, model, contents, config):
            call_count["n"] += 1

            class FakeResp:
                pass

            resp = FakeResp()
            if call_count["n"] == 1:
                resp.text = PdfExtractionResponse(questions=[]).model_dump_json()
            elif call_count["n"] == 2:
                resp.text = "Question 1. A. whom B. which C. who D. whose"
            else:
                resp.text = PdfExtractionResponse(
                    questions=[
                        ExtractedQuestion(
                            type="mcq",
                            content="Question 1: Blank (1)",
                            options=["whom", "which", "who", "whose"],
                            correct_answers=["b"],
                        )
                    ]
                ).model_dump_json()
            return resp

    class FakeClient:
        def __init__(self, api_key):
            self.models = FakeModels()

    monkeypatch.setattr("app.services.gemini_extractor.genai.Client", FakeClient)
    res = extract_questions_from_pdf(pdf_bytes=b"%PDF-1.4 fake", api_key="fake-key")
    assert call_count["n"] == 3
    assert len(res.questions) == 1


def test_local_text_fallback_when_all_models_503(monkeypatch):
    from app.services.gemini_extractor import extract_questions_from_pdf

    sample_text = (
        "Question 1. A. whom B. which C. who D. whose\n"
        "Question 2. A. heading B. reading C. flying D. rating\n"
    )

    class FakeModels:
        def generate_content(self, model, contents, config):
            raise RuntimeError("503 UNAVAILABLE")

    class FakeClient:
        def __init__(self, api_key):
            self.models = FakeModels()

    monkeypatch.setattr("app.services.gemini_extractor.genai.Client", FakeClient)
    monkeypatch.setattr("app.services.gemini_extractor.time.sleep", lambda *_: None)
    monkeypatch.setattr("app.services.gemini_extractor.prepare_pdf_content", lambda _: (None, sample_text))

    res = extract_questions_from_pdf(
        pdf_bytes=b"%PDF-1.4 fake",
        api_key="fake-key",
        model_name="gemini-3.5-flash",
        fallback_models=["gemini-3.8-flash"],
    )
    assert res.used_model == "local-text-fallback"
    assert len(res.questions) == 2
    assert res.questions[0].options == ["whom", "which", "who", "whose"]
    assert len(res.warnings) > 0


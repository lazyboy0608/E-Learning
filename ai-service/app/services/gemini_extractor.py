import logging
import os
import re
import tempfile
import time
from typing import List, Optional, Tuple

import pymupdf
from google import genai
from google.genai import types

from app.schemas import ExtractedQuestion, MatchingPair, PdfExtractionResponse

logger = logging.getLogger("uvicorn.error")


class GeminiRateLimitError(Exception):
    pass


class GeminiServiceUnavailableError(Exception):
    pass


class GeminiConfigError(Exception):
    pass


SYSTEM_PROMPT = """Bạn là chuyên gia số hóa đề thi giáo dục phổ thông (K-12) Việt Nam.
Nhiệm vụ của bạn là đọc thật chính xác toàn bộ tệp PDF (hoặc ảnh trang đề thi / bản OCR Markdown) được cung cấp và trích xuất thành danh sách câu hỏi có cấu trúc JSON chuẩn.

QUY TẮC BẮT BUỘC:
1. Bỏ qua phần hành chính / tiêu đề đầu và cuối đề thi:
   - TUYỆT ĐỐI KHÔNG trích xuất các thông tin hành chính ở đầu/cuối trang như: `BỘ GIÁO DỤC VÀ ĐÀO TẠO`, `SỞ GD&ĐT`, `KỲ THI...`, `ĐỀ THI CHÍNH THỨC`, `(Đề thi có ... trang)`, `Môn thi`, `Thời gian làm bài`, `Họ, tên thí sinh`, `Số báo danh`, `Mã đề`, `Trang 1/4...`, `THE END`, `Thí sinh không được sử dụng tài liệu`, `Giám thị không giải thích gì thêm`.
   - Không bao giờ biến các dòng hành chính này thành câu hỏi hay chèn vào nội dung câu hỏi.
2. Xử lý đề thi PDF scan & Vết viết tay:
   - BỎ QUA HOÀN TOÀN mọi nét khoanh tròn, gạch chéo, gạch chân viết tay, dấu sao hay ghi chú bằng bút mực/bút chì của học sinh trên đề. Chỉ đọc phần văn bản in gốc.
   - TUYỆT ĐỐI KHÔNG coi nét khoanh tròn bằng bút mực/bút chì của thí sinh là đáp án đúng! Chỉ lấy đáp án đúng từ bảng đáp án in sẵn ở cuối đề (nếu có) hoặc từ suy luận chuyên môn chắc chắn.
3. Đoạn văn đọc hiểu & Cloze Test dùng chung (Đặc biệt quan trọng với Tiếng Anh & Ngữ Văn):
   - Khi nhiều câu hỏi cùng tham chiếu một đoạn văn/tờ rơi/thông báo chung (ví dụ "Questions 1 to 6", "Questions 7 to 12", "Questions 13 to 20"...):
     + Đưa đoạn văn đó vào mảng `passages` MỘT LẦN DUY NHẤT với `passage_id` (như `"P1"`, `"P2"`, ...).
     + Gắn `passage_id` tương ứng vào từng câu hỏi thuộc cụm đó (KHÔNG cần lặp lại toàn bộ đoạn văn vào từng câu trong JSON, hệ thống sẽ tự ghép).
4. Bảo toàn nhấn mạnh & Công thức Toán/Lý/Hóa:
   - Giữ nguyên các từ/cụm từ được in đậm hoặc gạch chân trong câu hỏi (ví dụ tìm từ đồng nghĩa/trái nghĩa/paraphrase) bằng cú pháp `**từ**`.
   - MỌI biểu thức toán học, phân số, căn bậc, số mũ, giai thừa, giá trị tuyệt đối, tích phân, nguyên hàm, đạo hàm, ký hiệu Hy Lạp, phương trình hóa học phải được viết bằng LaTeX chuẩn KaTeX và BỌC TRONG CẶP DẤU `$...$` (inline) hoặc `$$...$$` (block).
   - Ví dụ đúng: `$\\frac{1}{2}$`, `$\\sqrt[3]{x^2 + 1}$`, `$\\int_{0}^{1} f(x)\\,dx$`, `$H_2SO_4$`, `$\\xrightarrow{t^\\circ}$`, `$|x - 2| = 5$`.
5. Phân loại đúng 4 dạng câu hỏi & nhận diện mọi tiền tố đánh số câu:
   - Câu hỏi trong đề có thể bắt đầu bằng `Câu 1.`, `Câu 1:`, `Question 1.`, `Question 1:`, `Q1.`, `Bài 1.`, hoặc chỉ số `1.`, `2.`... Tuyệt đối nhận diện ĐẦY ĐỦ, không bỏ sót câu chỉ vì khác từ khóa `Câu`/`Question`.
   - Đặc biệt với dạng Cloze Test (ví dụ đề Tiếng Anh có đoạn văn/ảnh đoạn văn chứa chỗ trống `(1) ____`, `(2) ____` ở trên, còn bên dưới chỉ ghi `Question 1. A. whom B. which C. who D. whose` mà không có lời dẫn riêng): mỗi `Question N.` vẫn là MỘT câu hỏi `mcq` hợp lệ! Hãy đưa đoạn văn vào `passages` (`P1`), gắn `passage_id = "P1"`, và đặt `content` rõ ràng như `"Question 1: Chọn phương án đúng cho chỗ trống (1)."` (không được bỏ qua câu hỏi).
   - `mcq`: Trắc nghiệm 1 hoặc nhiều đáp án đúng. Đưa nội dung từng phương án vào `options` (BỎ các tiền tố `A.`, `B.`, `C.`, `D.`) và đưa đáp án đúng vào `correct_answers` theo ID chữ cái thường (`["a"]`, `["b"]`, hoặc `["a", "c"]`).
   - `fill_blank`: Điền vào chỗ trống (KHÔNG có các lựa chọn A/B/C/D). Trong `content`, thay mỗi chỗ trống (`...`, `____`) bằng `__BLANK_1__`, `__BLANK_2__`... và điền đáp án tương ứng vào `correct_answers`.
   - `matching`: Nối cột A - B. Điền `matching_left`, `matching_right`, và `matching_pairs` (danh sách `{"left_index": 0, "right_index": 1}`, index bắt đầu từ 0).
   - `table_fill`: Điền bảng. Điền `table_headers` và `table_rows`.
6. Media / Hình vẽ / Nghe hiểu:
   - Nếu câu hỏi có nhắc tới hình vẽ, đồ thị, tranh minh họa, đoạn nghe (`như hình vẽ bên`, `hình dưới đây`, `Look at the picture`, `Listen...`), đặt `needs_media_review = true` để giáo viên bổ sung ảnh/audio sau.
7. Trích xuất ĐẦY ĐỦ tất cả các câu hỏi có trong đề (ví dụ đề có 6 câu thì trả đủ 6 câu, đề có 40 câu thì trả đủ 40 câu), không bỏ sót."""

OCR_TO_MARKDOWN_PROMPT = """Hãy thực hiện OCR chất lượng cao toàn bộ nội dung câu hỏi và đoạn văn đề thi trong các trang PDF/ảnh đính kèm sang định dạng Markdown sạch:
- BỎ QUA HOÀN TOÀN phần tiêu đề/thủ tục hành chính đầu và cuối trang: `BỘ GIÁO DỤC VÀ ĐÀO TẠO`, `SỞ GD&ĐT`, `KỲ THI...`, `ĐỀ THI CHÍNH THỨC`, `Họ, tên thí sinh`, `Số báo danh`, `Mã đề`, `Thời gian làm bài`, `Trang x/y`, `THE END`, `Thí sinh không được sử dụng tài liệu`, `Giám thị không giải thích gì thêm`.
- BỎ QUA HOÀN TOÀN mọi nét khoanh tròn, gạch chéo, ghi chú viết tay bằng bút mực/bút chì của thí sinh; chỉ chép lại văn bản in gốc.
- Giữ nguyên đầy đủ các đoạn văn đọc hiểu, hướng dẫn cụm câu hỏi, số thứ tự câu hỏi (Question 1, Câu 1...) và các lựa chọn A, B, C, D.
- Giữ nguyên từ in đậm hoặc gạch chân bằng `**từ**`.
- Chuyển mọi công thức Toán, Vật lý, Hóa học sang LaTeX chuẩn KaTeX bọc trong `$...$` (hoặc `$$...$$`).
- Chỉ xuất ra nội dung Markdown sạch của đề thi, không thêm lời bình luận thừa."""


def balance_latex_dollars(text: Optional[str]) -> Optional[str]:
    if not text or not isinstance(text, str):
        return text
    cleaned = text.strip()
    stripped = cleaned.replace("\\$", "")
    stripped_no_block = stripped.replace("$$", "")
    if stripped_no_block.count("$") % 2 != 0:
        last_idx = cleaned.rfind("$")
        if last_idx != -1:
            cleaned = cleaned[:last_idx] + cleaned[last_idx + 1 :]
    return cleaned


def normalize_fill_blank_tokens(content: str) -> str:
    if "__BLANK_" in content:
        return content
    counter = 0

    def _repl(_match):
        nonlocal counter
        counter += 1
        return f"__BLANK_{counter}__"

    return re.sub(r"_{3,}|\.{4,}", _repl, content)


def post_process_question(q: ExtractedQuestion, passages_map: Optional[dict] = None) -> ExtractedQuestion:
    q.content = balance_latex_dollars(q.content) or ""
    if passages_map and q.passage_id and q.passage_id in passages_map:
        passage_text = balance_latex_dollars(passages_map[q.passage_id]) or ""
        if passage_text and passage_text not in q.content:
            q.content = f"[Đoạn văn tham khảo]\n{passage_text}\n\n[Câu hỏi]\n{q.content}"

    if q.explanation:
        q.explanation = balance_latex_dollars(q.explanation)

    if q.type == "mcq":
        opts = [balance_latex_dollars(o) or "" for o in (q.options or []) if (o or "").strip()]
        cleaned_opts = [re.sub(r"^[A-Ha-h][.)]\s+", "", o).strip() for o in opts]
        q.options = cleaned_opts if len(cleaned_opts) >= 2 else (cleaned_opts + ["Phương án khác"])[:2]

        valid_ids = {chr(97 + i) for i in range(len(q.options))}
        answers = []
        for ans in q.correct_answers or []:
            norm = str(ans).strip().lower()
            if norm in valid_ids and norm not in answers:
                answers.append(norm)
            elif norm.isdigit() and 0 <= int(norm) < len(q.options):
                letter = chr(97 + int(norm))
                if letter not in answers:
                    answers.append(letter)
        q.correct_answers = answers or ["a"]

    elif q.type == "fill_blank":
        q.content = normalize_fill_blank_tokens(q.content)
        blank_count = len(re.findall(r"__BLANK_\d+__", q.content))
        if blank_count == 0:
            q.content = f"{q.content} __BLANK_1__".strip()
            blank_count = 1
        raw_ans = [balance_latex_dollars(str(a)) or "" for a in (q.correct_answers or [])]
        while len(raw_ans) < blank_count:
            raw_ans.append("")
        q.correct_answers = raw_ans[:blank_count]

    elif q.type == "matching":
        q.matching_left = [balance_latex_dollars(x) or "" for x in (q.matching_left or ["Mục 1", "Mục 2"])]
        q.matching_right = [balance_latex_dollars(x) or "" for x in (q.matching_right or ["Đáp án 1", "Đáp án 2"])]
        if q.matching_pairs is None:
            q.matching_pairs = [
                MatchingPair(left_index=i, right_index=i)
                for i in range(min(len(q.matching_left), len(q.matching_right)))
            ]

    elif q.type == "table_fill":
        q.table_headers = [balance_latex_dollars(h) or "" for h in (q.table_headers or ["Cột 1", "Đáp án"])]
        q.table_rows = [
            [balance_latex_dollars(c) or "" for c in row]
            for row in (q.table_rows or [["", ""]])
        ]

    return q


def post_process_response(resp: PdfExtractionResponse) -> PdfExtractionResponse:
    passages_map = {p.passage_id: p.text for p in (resp.passages or []) if p.passage_id and p.text}
    resp.questions = [post_process_question(q, passages_map) for q in resp.questions]
    return resp


def prepare_pdf_content(pdf_bytes: bytes) -> Tuple[Optional[List[types.Part]], str]:
    """
    Dùng PyMuPDF trích xuất đồng thời:
    1. Danh sách PNG 180 DPI (nếu PDF scan hoặc có ảnh nhúng và <= 12 trang).
    2. Toàn bộ lớp text (nếu có) để truyền kèm cho Gemini nhằm tránh bỏ sót câu hỏi.
    """
    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
        try:
            page_count = len(doc)
            if page_count == 0:
                return None, ""

            page_texts: List[str] = []
            has_embedded_images = False
            for idx, page in enumerate(doc, start=1):
                txt = page.get_text("text").strip()
                if txt:
                    page_texts.append(f"--- Trang {idx} ---\n{txt}")
                if len(page.get_images(full=False)) > 0:
                    has_embedded_images = True

            extracted_text = "\n\n".join(page_texts)
            total_text_len = sum(len(t) for t in page_texts)
            is_scanned = total_text_len < (150 * page_count)

            parts: Optional[List[types.Part]] = None
            if page_count <= 12 and (is_scanned or has_embedded_images):
                parts = []
                matrix = pymupdf.Matrix(180 / 72, 180 / 72)
                for page in doc:
                    pix = page.get_pixmap(matrix=matrix, alpha=False)
                    parts.append(types.Part.from_bytes(data=pix.tobytes("png"), mime_type="image/png"))

            return parts, extracted_text
        finally:
            doc.close()
    except Exception:
        return None, ""


def fallback_parse_text_questions(extracted_text: str) -> List[ExtractedQuestion]:
    """
    Bộ phân tích dự phòng cục bộ khi toàn bộ model Gemini gặp 503/429 mà PDF vẫn có lớp text chuẩn.
    """
    if not extracted_text or not extracted_text.strip():
        return []

    # Tách theo đầu câu: Question N. / Question N: / Câu N. / Câu N: / QN.
    pattern = re.compile(r"(?im)^(?:Question|Câu|Q)\s*(\d+)\s*[.:]\s*")
    matches = list(pattern.finditer(extracted_text))
    if not matches:
        return []

    questions: List[ExtractedQuestion] = []
    for idx, m in enumerate(matches):
        start = m.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(extracted_text)
        block = extracted_text[start:end].strip()
        q_num = m.group(1)

        # Tìm các phương án A. B. C. D.
        opt_matches = list(re.finditer(r"(?m)(?:^|\s)([A-D])\s*[.)]\s+", block))
        if len(opt_matches) >= 2:
            stem = block[: opt_matches[0].start()].strip()
            options: List[str] = []
            for i, om in enumerate(opt_matches):
                o_start = om.end()
                o_end = opt_matches[i + 1].start() if i + 1 < len(opt_matches) else len(block)
                opt_text = re.sub(r"\s+", " ", block[o_start:o_end]).strip()
                if opt_text:
                    options.append(opt_text)

            content = stem if stem else f"Question {q_num}: Chọn phương án đúng cho chỗ trống ({q_num})."
            questions.append(
                ExtractedQuestion(
                    type="mcq",
                    content=content,
                    options=options,
                    correct_answers=["a"],
                    needs_media_review=False,
                )
            )
    return questions


def _is_retryable_model_error(exc: Exception) -> bool:
    msg = str(exc)
    return any(
        token in msg.upper()
        for token in ("503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "404", "NOT_FOUND")
    ) or "quota" in msg.lower()


def _raise_mapped_gemini_error(exc: Exception) -> None:
    msg = str(exc)
    if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower():
        raise GeminiRateLimitError(
            "Gemini API Free Tier đang tạm giới hạn lượt gọi (429). Vui lòng đợi khoảng 30-60 giây rồi thử lại."
        ) from exc
    if "503" in msg or "UNAVAILABLE" in msg:
        raise GeminiServiceUnavailableError(
            "Máy chủ Gemini API đang quá tải tạm thời (503) trên tất cả các model dự phòng. Vui lòng thử lại sau ít phút."
        ) from exc
    raise exc


def _generate_with_fallback(
    client: genai.Client,
    model_candidates: List[str],
    contents: list,
    config: types.GenerateContentConfig,
):
    last_exc: Optional[Exception] = None
    for idx, model in enumerate(model_candidates):
        try:
            resp = client.models.generate_content(
                model=model,
                contents=contents,
                config=config,
            )
            return resp, model
        except Exception as exc:
            last_exc = exc
            if _is_retryable_model_error(exc) and idx + 1 < len(model_candidates):
                logger.warning("Model %s failed (%s), falling back to next model...", model, str(exc)[:120])
                time.sleep(0.8)
                continue
            raise
    if last_exc:
        raise last_exc
    raise RuntimeError("Không có model Gemini khả dụng.")


def extract_questions_from_pdf(
    pdf_bytes: bytes,
    subject_name: Optional[str] = None,
    api_key: Optional[str] = None,
    model_name: str = "gemini-3.5-flash",
    fallback_models: Optional[List[str]] = None,
    use_ocr_markdown: bool = False,
) -> PdfExtractionResponse:
    resolved_key = (api_key or os.getenv("GEMINI_API_KEY", "")).strip()
    if not resolved_key or resolved_key == "your_gemini_api_key_here":
        raise GeminiConfigError("Chưa cấu hình GEMINI_API_KEY hợp lệ trong ai-service/.env")

    candidates: List[str] = []
    for m in [model_name, *(fallback_models or [])]:
        m_clean = (m or "").strip()
        if m_clean and m_clean not in candidates:
            candidates.append(m_clean)

    client = genai.Client(api_key=resolved_key)

    visual_parts, extracted_text = prepare_pdf_content(pdf_bytes)
    user_instruction = "Hãy trích xuất toàn bộ câu hỏi trong tài liệu đính kèm theo đúng JSON schema."
    if subject_name:
        user_instruction += f" Môn học gợi ý: {subject_name}."
    if extracted_text:
        user_instruction += f"\n\nLớp văn bản trích xuất sẵn từ PDF (tham khảo để đọc chính xác câu hỏi & phương án):\n{extracted_text[:12000]}"

    uploaded_file = None
    ocr_markdown: Optional[str] = None
    used_model: Optional[str] = None

    try:
        if visual_parts:
            media_contents = list(visual_parts)
            logger.info("AI PDF: rendered %d PNG pages (text_len=%d)", len(visual_parts), len(extracted_text))
        elif len(pdf_bytes) <= 15 * 1024 * 1024:
            media_contents = [types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf")]
            logger.info("AI PDF: using native PDF bytes (%d bytes, text_len=%d)", len(pdf_bytes), len(extracted_text))
        else:
            with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
                tmp.write(pdf_bytes)
                tmp_path = tmp.name
            try:
                uploaded_file = client.files.upload(file=tmp_path)
                media_contents = [uploaded_file]
            finally:
                if os.path.exists(tmp_path):
                    os.remove(tmp_path)

        def _run_ocr_step() -> Tuple[str, str]:
            ocr_resp, ocr_model = _generate_with_fallback(
                client,
                candidates,
                [*media_contents, OCR_TO_MARKDOWN_PROMPT],
                types.GenerateContentConfig(temperature=0.0, max_output_tokens=65536),
            )
            return (ocr_resp.text or "").strip(), ocr_model

        def _run_struct_step(contents_input: list) -> Tuple[PdfExtractionResponse, str]:
            resp, struct_model = _generate_with_fallback(
                client,
                candidates,
                contents_input,
                types.GenerateContentConfig(
                    system_instruction=SYSTEM_PROMPT,
                    response_mime_type="application/json",
                    response_schema=PdfExtractionResponse,
                    temperature=0.0,
                    max_output_tokens=65536,
                ),
            )
            raw_text = resp.text or ""
            if not raw_text:
                return PdfExtractionResponse(questions=[], warnings=["Gemini trả về nội dung rỗng."]), struct_model
            return PdfExtractionResponse.model_validate_json(raw_text), struct_model

        if use_ocr_markdown:
            ocr_markdown, used_model = _run_ocr_step()
            logger.info("AI PDF OCR Markdown length: %d chars (model=%s)", len(ocr_markdown), used_model)
            struct_contents = (
                [f"{user_instruction}\n\nDưới đây là bản OCR Markdown của đề thi:\n\n{ocr_markdown}"]
                if ocr_markdown
                else [*media_contents, user_instruction]
            )
            parsed, used_model = _run_struct_step(struct_contents)
        else:
            parsed, used_model = _run_struct_step([*media_contents, user_instruction])
            # Tự động retry 1 lần sang OCR -> Markdown nếu 1-pass trả về 0 câu hỏi
            if len(parsed.questions) == 0:
                logger.warning("AI PDF 1-pass returned 0 questions (model=%s), auto-retrying via OCR->Markdown...", used_model)
                ocr_markdown, _ = _run_ocr_step()
                if ocr_markdown:
                    parsed, used_model = _run_struct_step(
                        [f"{user_instruction}\n\nDưới đây là bản OCR Markdown của đề thi:\n\n{ocr_markdown}"]
                    )

        logger.info("AI PDF extracted %d questions, %d passages (model=%s)", len(parsed.questions), len(parsed.passages), used_model)
        if ocr_markdown:
            parsed.ocr_markdown = ocr_markdown
        parsed.used_model = used_model
        return post_process_response(parsed)

    except Exception as exc:
        if _is_retryable_model_error(exc):
            fallback_questions = fallback_parse_text_questions(extracted_text)
            if fallback_questions:
                logger.warning("All Gemini models failed (%s); returning %d questions via local-text-fallback", str(exc)[:100], len(fallback_questions))
                return post_process_response(
                    PdfExtractionResponse(
                        questions=fallback_questions,
                        warnings=[
                            "Máy chủ Gemini API đang quá tải tạm thời (503). Hệ thống đã tự động trích xuất câu hỏi từ lớp văn bản PDF — vui lòng rà soát lại đoạn văn và đáp án đúng trước khi lưu."
                        ],
                        used_model="local-text-fallback",
                    )
                )
        _raise_mapped_gemini_error(exc)
    finally:
        if uploaded_file is not None:
            try:
                client.files.delete(name=uploaded_file.name)
            except Exception:
                pass

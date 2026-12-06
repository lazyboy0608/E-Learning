import logging
import os
import re
import tempfile
from typing import List, Optional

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
   - TUYỆT ĐỐI KHÔNG trích xuất các thông tin hành chính ở đầu/cuối trang như: `BỘ GIÁO DỤC VÀ ĐÀO TẠO`, `SỞ GD&ĐT`, `KỲ THI TỐT NGHIỆP...`, `ĐỀ THI CHÍNH THỨC`, `(Đề thi có ... trang)`, `Môn thi`, `Thời gian làm bài`, `Họ, tên thí sinh`, `Số báo danh`, `Mã đề`, `Trang 1/4...`, `THE END`, `Thí sinh không được sử dụng tài liệu`, `Giám thị không giải thích gì thêm`.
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
5. Phân loại đúng 4 dạng câu hỏi của hệ thống:
   - `mcq`: Trắc nghiệm 1 hoặc nhiều đáp án đúng. Đưa nội dung từng phương án vào `options` (BỎ các tiền tố `A.`, `B.`, `C.`, `D.`) và đưa đáp án đúng vào `correct_answers` theo ID chữ cái thường (`["a"]`, `["b"]`, hoặc `["a", "c"]`).
   - `fill_blank`: Điền vào chỗ trống (KHÔNG có các lựa chọn A/B/C/D). Trong `content`, thay mỗi chỗ trống (`...`, `____`) bằng `__BLANK_1__`, `__BLANK_2__`... và điền đáp án tương ứng vào `correct_answers`.
   - `matching`: Nối cột A - B. Điền `matching_left`, `matching_right`, và `matching_pairs` (danh sách `{"left_index": 0, "right_index": 1}`, index bắt đầu từ 0).
   - `table_fill`: Điền bảng. Điền `table_headers` và `table_rows`.
6. Media / Hình vẽ / Nghe hiểu:
   - Nếu câu hỏi có nhắc tới hình vẽ, đồ thị, tranh minh họa, đoạn nghe (`như hình vẽ bên`, `hình dưới đây`, `Look at the picture`, `Listen...`), đặt `needs_media_review = true` để giáo viên bổ sung ảnh/audio sau.
7. Trích xuất ĐẦY ĐỦ tất cả các câu hỏi có trong đề (ví dụ đề có 40 câu thì trả đủ 40 câu), không bỏ sót."""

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


def prepare_pdf_parts(pdf_bytes: bytes) -> Optional[List[types.Part]]:
    """
    Kiểm tra bằng PyMuPDF: nếu PDF là dạng ảnh scan (không có text layer) và <= 12 trang,
    render từng trang thành PNG 180 DPI để Gemini Vision đọc rõ chữ nhỏ hơn.
    Trả về None nếu dùng PDF bytes trực tiếp.
    """
    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
        try:
            page_count = len(doc)
            if page_count == 0 or page_count > 12:
                return None

            total_text_len = sum(len(page.get_text("text").strip()) for page in doc)
            is_scanned = total_text_len < (150 * page_count)
            if not is_scanned:
                return None

            parts: List[types.Part] = []
            matrix = pymupdf.Matrix(180 / 72, 180 / 72)
            for page in doc:
                pix = page.get_pixmap(matrix=matrix, alpha=False)
                parts.append(types.Part.from_bytes(data=pix.tobytes("png"), mime_type="image/png"))
            return parts
        finally:
            doc.close()
    except Exception:
        return None


def _handle_gemini_exception(exc: Exception) -> None:
    msg = str(exc)
    if "429" in msg or "RESOURCE_EXHAUSTED" in msg or "quota" in msg.lower():
        raise GeminiRateLimitError(
            "Gemini API Free Tier đang tạm giới hạn lượt gọi (429). Vui lòng đợi khoảng 30-60 giây rồi thử lại."
        ) from exc
    if "503" in msg or "UNAVAILABLE" in msg:
        raise GeminiServiceUnavailableError(
            "Máy chủ Gemini API đang quá tải tạm thời (503). Vui lòng bấm thử lại sau vài giây."
        ) from exc
    raise exc


def extract_questions_from_pdf(
    pdf_bytes: bytes,
    subject_name: Optional[str] = None,
    api_key: Optional[str] = None,
    model_name: str = "gemini-3.5-flash-lite",
    use_ocr_markdown: bool = False,
) -> PdfExtractionResponse:
    resolved_key = (api_key or os.getenv("GEMINI_API_KEY", "")).strip()
    if not resolved_key or resolved_key == "your_gemini_api_key_here":
        raise GeminiConfigError("Chưa cấu hình GEMINI_API_KEY hợp lệ trong ai-service/.env")

    client = genai.Client(api_key=resolved_key)

    user_instruction = (
        "Hãy trích xuất toàn bộ câu hỏi trong tài liệu đính kèm theo đúng JSON schema."
    )
    if subject_name:
        user_instruction += f" Môn học gợi ý: {subject_name}."

    uploaded_file = None
    ocr_markdown: Optional[str] = None

    try:
        visual_parts = prepare_pdf_parts(pdf_bytes)
        if visual_parts:
            media_contents = list(visual_parts)
            logger.info("AI PDF: detected scanned PDF, rendered %d PNG pages", len(visual_parts))
        elif len(pdf_bytes) <= 15 * 1024 * 1024:
            media_contents = [types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf")]
            logger.info("AI PDF: using native PDF bytes (%d bytes)", len(pdf_bytes))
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

        if use_ocr_markdown:
            ocr_resp = client.models.generate_content(
                model=model_name,
                contents=[*media_contents, OCR_TO_MARKDOWN_PROMPT],
                config=types.GenerateContentConfig(
                    temperature=0.0,
                    max_output_tokens=65536,
                ),
            )
            ocr_markdown = (ocr_resp.text or "").strip()
            logger.info("AI PDF OCR Markdown length: %d chars", len(ocr_markdown))
            if ocr_markdown:
                struct_contents = [
                    f"{user_instruction}\n\nDưới đây là bản OCR Markdown của đề thi:\n\n{ocr_markdown}"
                ]
            else:
                logger.warning("AI PDF OCR Markdown empty, falling back to direct visual extraction")
                struct_contents = [*media_contents, user_instruction]
        else:
            struct_contents = [*media_contents, user_instruction]

        response = client.models.generate_content(
            model=model_name,
            contents=struct_contents,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                response_mime_type="application/json",
                response_schema=PdfExtractionResponse,
                temperature=0.0,
                max_output_tokens=65536,
            ),
        )
    except Exception as exc:
        _handle_gemini_exception(exc)
    finally:
        if uploaded_file is not None:
            try:
                client.files.delete(name=uploaded_file.name)
            except Exception:
                pass

    raw_text = response.text or ""
    if not raw_text:
        logger.warning("AI PDF structured response.text is empty! candidates=%s", getattr(response, "candidates", None))
        return PdfExtractionResponse(
            questions=[],
            warnings=["Gemini trả về nội dung rỗng. Vui lòng thử lại hoặc tắt/bật chế độ OCR Markdown."],
            ocr_markdown=ocr_markdown,
        )

    parsed = PdfExtractionResponse.model_validate_json(raw_text)
    logger.info("AI PDF extracted %d questions, %d passages", len(parsed.questions), len(parsed.passages))
    if ocr_markdown:
        parsed.ocr_markdown = ocr_markdown
    return post_process_response(parsed)

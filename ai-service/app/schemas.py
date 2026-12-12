from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class MatchingPair(BaseModel):
    left_index: int = Field(description="Chỉ số mục ở cột trái (bắt đầu từ 0).")
    right_index: int = Field(description="Chỉ số mục ở cột phải tương ứng (bắt đầu từ 0).")


class ReadingPassage(BaseModel):
    passage_id: str = Field(description="Mã định danh ngắn của đoạn văn dùng chung, ví dụ 'P1', 'P2'.")
    text: str = Field(description="Toàn bộ nội dung đoạn văn đọc hiểu / thông báo / tờ rơi dùng chung.")


class ExtractedQuestion(BaseModel):
    type: Literal["mcq", "fill_blank", "matching", "table_fill"] = Field(
        description="Loại câu hỏi: mcq (trắc nghiệm), fill_blank (điền khuyết), matching (nối cột), table_fill (điền bảng)."
    )
    passage_id: Optional[str] = Field(
        default=None,
        description="Nếu câu hỏi thuộc một đoạn văn đọc hiểu / điền từ dùng chung trong `passages`, điền đúng `passage_id` tương ứng (ví dụ 'P1').",
    )
    content: str = Field(
        description=(
            "Nội dung đề bài câu hỏi. BẮT BUỘC bọc mọi công thức Toán/Lý/Hóa trong cặp dấu $...$ (LaTeX chuẩn KaTeX). "
            "Nếu là fill_blank, đặt __BLANK_1__, __BLANK_2__... tại vị trí ô trống."
        )
    )
    options: Optional[List[str]] = Field(
        default=None,
        description="Danh sách các phương án trả lời cho câu hỏi mcq (bỏ các tiền tố A., B., C., D.).",
    )
    correct_answers: Optional[List[str]] = Field(
        default=None,
        description=(
            "Với mcq: danh sách id chữ cái thường của đáp án đúng, ví dụ ['a'] hoặc ['a', 'c']. "
            "Với fill_blank: danh sách đáp án đúng theo đúng thứ tự các __BLANK_N__."
        ),
    )
    matching_left: Optional[List[str]] = Field(
        default=None,
        description="Danh sách các mục cột trái cho câu hỏi matching.",
    )
    matching_right: Optional[List[str]] = Field(
        default=None,
        description="Danh sách các mục cột phải cho câu hỏi matching.",
    )
    matching_pairs: Optional[List[MatchingPair]] = Field(
        default=None,
        description="Danh sách các cặp ghép đúng giữa cột trái và cột phải (chỉ số bắt đầu từ 0).",
    )
    table_headers: Optional[List[str]] = Field(
        default=None,
        description="Tiêu đề các cột cho câu hỏi table_fill.",
    )
    table_rows: Optional[List[List[str]]] = Field(
        default=None,
        description="Các hàng dữ liệu cho câu hỏi table_fill (mỗi hàng là mảng chuỗi, cột cuối thường là đáp án cần điền).",
    )
    explanation: Optional[str] = Field(
        default=None,
        description="Lời giải thích chi tiết (nếu có trong PDF hoặc suy luận ngắn gọn). Công thức bọc trong $...$.",
    )
    needs_media_review: bool = Field(
        default=False,
        description="Đặt true nếu câu hỏi có nhắc tới hình vẽ, biểu đồ, tranh minh họa, âm thanh hoặc video mà giáo viên cần đính kèm thêm.",
    )
    source_page: Optional[int] = Field(
        default=None,
        description="Số trang trong PDF chứa câu hỏi này (bắt đầu từ 1).",
    )


class PdfExtractionResponse(BaseModel):
    passages: List[ReadingPassage] = Field(
        default_factory=list,
        description="Danh sách các đoạn văn đọc hiểu / Cloze test dùng chung cho nhiều câu hỏi (mỗi đoạn chỉ liệt kê 1 lần).",
    )
    questions: List[ExtractedQuestion] = Field(
        default_factory=list,
        description="Danh sách toàn bộ câu hỏi trích xuất được từ PDF.",
    )
    detected_subject: Optional[str] = Field(
        default=None,
        description="Tên môn học nhận diện được từ đề thi (nếu có).",
    )
    warnings: List[str] = Field(
        default_factory=list,
        description="Các cảnh báo hoặc lưu ý khi trích xuất (ví dụ trang mờ, câu thiếu đáp án).",
    )
    ocr_markdown: Optional[str] = Field(
        default=None,
        description="Bản Markdown OCR trung gian (nếu bật chế độ OCR -> Markdown 2 bước).",
    )
    used_model: Optional[str] = Field(
        default=None,
        description="Tên model AI hoặc bộ phân tích đã xử lý thành công.",
    )

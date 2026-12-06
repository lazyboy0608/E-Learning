<?php

namespace App\Http\Controllers;

use App\Http\Requests\Ai\CommitAiQuestionsRequest;
use App\Http\Requests\Ai\ParsePdfQuestionsRequest;
use App\Models\Subject;
use App\Services\AiPdfImportService;
use Illuminate\Http\JsonResponse;

class AiQuestionImportController extends Controller
{
    public function __construct(
        private readonly AiPdfImportService $aiPdfImportService
    ) {}

    public function parsePdf(ParsePdfQuestionsRequest $request): JsonResponse
    {
        try {
            $subjectName = null;
            if ($request->filled('subject_id')) {
                $subjectName = Subject::find($request->integer('subject_id'))?->name;
            }

            $result = $this->aiPdfImportService->parsePdf(
                $request->file('file'),
                $subjectName,
                $request->boolean('use_ocr_markdown', false)
            );

            return $this->successResponse($result, 'Phân tích đề thi PDF bằng AI thành công');
        } catch (\RuntimeException $e) {
            $status = in_array($e->getCode(), [422, 429, 502, 503], true) ? $e->getCode() : 500;
            return $this->errorResponse($e->getMessage(), $status);
        } catch (\Throwable $e) {
            return $this->errorResponse('Không thể kết nối tới dịch vụ AI: ' . $e->getMessage(), 502);
        }
    }

    public function bulkCommit(CommitAiQuestionsRequest $request): JsonResponse
    {
        try {
            $result = $this->aiPdfImportService->bulkCommitQuestions(
                $request->validated('questions'),
                $request->integer('subject_id'),
                $request->user()->id
            );

            return $this->successResponse($result, 'Lưu câu hỏi vào ngân hàng thành công', 201);
        } catch (\InvalidArgumentException $e) {
            return $this->errorResponse($e->getMessage(), 422);
        } catch (\Throwable $e) {
            return $this->errorResponse('Lỗi khi lưu hàng loạt câu hỏi: ' . $e->getMessage(), 500);
        }
    }
}

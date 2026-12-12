<?php

namespace App\Services;

use App\Http\Resources\QuestionResource;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class AiPdfImportService
{
    public function __construct(
        private readonly QuestionService $questionService
    ) {}

    public function parsePdf(UploadedFile $pdf, ?string $subjectName = null, bool $useOcrMarkdown = false): array
    {
        $baseUrl = rtrim((string) config('services.ai_service.url', 'http://127.0.0.1:8001'), '/');
        $token = (string) config('services.ai_service.token', 'smartedu-ai-internal-secret');
        $timeout = (int) config('services.ai_service.timeout', 120);

        $stream = fopen($pdf->getRealPath(), 'r');
        $request = Http::timeout($timeout)
            ->withHeaders(['X-Internal-Token' => $token])
            ->attach(
                'file',
                $stream,
                $pdf->getClientOriginalName() ?: 'exam.pdf'
            );

        if (!empty($subjectName)) {
            $request = $request->attach('subject_name', $subjectName);
        }
        if ($useOcrMarkdown) {
            $request = $request->attach('use_ocr_markdown', 'true');
        }

        try {
            $response = $request->post("{$baseUrl}/api/parse-pdf");
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
        }

        if ($response->status() === 429) {
            $detail = $response->json('detail') ?: 'Gemini API Free Tier đang tạm giới hạn lượt gọi. Vui lòng thử lại sau ít phút.';
            throw new \RuntimeException($detail, 429);
        }

        if (!$response->successful()) {
            $detail = $response->json('detail') ?: $response->body();
            throw new \RuntimeException("Không thể phân tích PDF qua AI Service: {$detail}", $response->status() ?: 500);
        }

        $body = $response->json();
        $rawQuestions = $body['questions'] ?? [];

        return [
            'questions' => array_map(fn (array $q) => $this->normalizeExtractedQuestion($q), $rawQuestions),
            'detected_subject' => $body['detected_subject'] ?? null,
            'warnings' => $body['warnings'] ?? [],
            'ocr_markdown' => $body['ocr_markdown'] ?? null,
            'used_model' => $body['used_model'] ?? null,
        ];
    }

    public function bulkCommitQuestions(array $questions, int $subjectId, int $userId): array
    {
        $created = DB::transaction(function () use ($questions, $subjectId, $userId) {
            $items = [];
            foreach ($questions as $q) {
                $payload = [
                    'subject_id' => $subjectId,
                    'type' => $q['type'],
                    'content' => $q['content'],
                    'data' => $q['data'],
                    'explanation' => $q['explanation'] ?? null,
                    'media_image' => $q['media_image'] ?? null,
                    'media_audio' => $q['media_audio'] ?? null,
                    'media_video' => $q['media_video'] ?? null,
                ];
                $items[] = $this->questionService->createQuestion($payload, $userId);
            }
            return $items;
        });

        return [
            'questions' => QuestionResource::collection(collect($created))->resolve(),
            'question_ids' => array_map(fn ($q) => $q->id, $created),
            'count' => count($created),
        ];
    }

    private function normalizeExtractedQuestion(array $q): array
    {
        $type = $q['type'] ?? 'mcq';
        $data = [];

        if ($type === 'mcq') {
            $rawOptions = $q['options'] ?? [];
            $options = [];
            foreach (array_values($rawOptions) as $idx => $optText) {
                $options[] = [
                    'id' => chr(97 + $idx),
                    'text' => is_array($optText) ? (string) ($optText['text'] ?? '') : (string) $optText,
                ];
            }
            $correctAnswers = array_values(array_filter(array_map('strval', $q['correct_answers'] ?? ['a'])));
            if (empty($correctAnswers)) {
                $correctAnswers = ['a'];
            }
            $data = [
                'options' => $options,
                'correct_answers' => $correctAnswers,
            ];
        } elseif ($type === 'fill_blank') {
            $data = [
                'correct_answers' => array_values(array_map('strval', $q['correct_answers'] ?? [''])),
            ];
        } elseif ($type === 'matching') {
            $left = array_values(array_map('strval', $q['matching_left'] ?? []));
            $right = array_values(array_map('strval', $q['matching_right'] ?? []));
            $pairs = $q['matching_pairs'] ?? [];
            $normalizedPairs = [];
            foreach ($pairs as $k => $v) {
                if (is_array($v) && array_key_exists('left_index', $v) && array_key_exists('right_index', $v)) {
                    $normalizedPairs[(string) $v['left_index']] = (int) $v['right_index'];
                } else {
                    $normalizedPairs[(string) $k] = (int) $v;
                }
            }
            $data = [
                'left' => $left,
                'right' => $right,
                'correct_matches' => $normalizedPairs,
            ];
        } elseif ($type === 'table_fill') {
            $headers = array_values(array_map('strval', $q['table_headers'] ?? ['Cột 1', 'Đáp án']));
            $rows = array_map(
                fn ($row) => array_values(array_map('strval', is_array($row) ? $row : [])),
                $q['table_rows'] ?? []
            );
            $data = [
                'headers' => $headers,
                'rows' => $rows,
                'cols' => count($headers),
            ];
        }

        return [
            'type' => $type,
            'content' => (string) ($q['content'] ?? ''),
            'data' => $data,
            'explanation' => $q['explanation'] ?? null,
            'needs_media_review' => (bool) ($q['needs_media_review'] ?? false),
            'source_page' => $q['source_page'] ?? null,
        ];
    }
}

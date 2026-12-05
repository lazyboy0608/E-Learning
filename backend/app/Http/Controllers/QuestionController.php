<?php

namespace App\Http\Controllers;

use App\Http\Requests\Question\CreateQuestionRequest;
use App\Http\Requests\Question\UpdateQuestionRequest;
use App\Http\Requests\Question\UploadQuestionMediaRequest;
use App\Services\QuestionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QuestionController extends Controller
{
    public function __construct(
        private readonly QuestionService $questionService
    ) {}

    // System Questions (Admin)
    public function indexSystem(Request $request): JsonResponse
    {
        $filters = $request->only(['subject_id', 'type', 'per_page']);
        $filters['scope'] = 'system';
        $questions = $this->questionService->getAllQuestions($filters);

        return response()->json([
            'success' => true,
            'message' => 'Lấy danh sách câu hỏi hệ thống thành công',
            'data' => \App\Http\Resources\QuestionResource::collection($questions->items()),
            'meta' => [
                'current_page' => $questions->currentPage(),
                'last_page' => $questions->lastPage(),
                'per_page' => $questions->perPage(),
                'total' => $questions->total(),
            ],
        ]);
    }

    public function storeSystem(CreateQuestionRequest $request): JsonResponse
    {
        try {
            $data = $request->validated();
            $data['scope'] = 'system';
            $question = $this->questionService->createQuestion($data, $request->user()->id);
            return $this->successResponse(
                new \App\Http\Resources\QuestionResource($question),
                'Tạo câu hỏi hệ thống thành công',
                201
            );
        } catch (\InvalidArgumentException $e) {
            return $this->errorResponse($e->getMessage(), 422);
        }
    }

    public function updateSystem(UpdateQuestionRequest $request, int $id): JsonResponse
    {
        try {
            $question = $this->questionService->getQuestion($id);
            if ($question->scope !== 'system') {
                return $this->errorResponse('Không thể cập nhật câu hỏi không thuộc hệ thống', 403);
            }
            $updatedQuestion = $this->questionService->updateQuestion($id, $request->validated());
            return $this->successResponse(
                new \App\Http\Resources\QuestionResource($updatedQuestion),
                'Cập nhật câu hỏi hệ thống thành công'
            );
        } catch (\Exception $e) {
            return $this->errorResponse($e->getMessage(), 400);
        }
    }

    public function destroySystem(int $id): JsonResponse
    {
        \Log::info('DELETE SYSTEM QUESTION', [
            'question_id' => $id,
            'user' => auth()->user()?->toArray()
        ]);

        $question = $this->questionService->getQuestion($id);

        \Log::info('QUESTION DATA', [
            'scope' => $question->scope
        ]);
        
        if ($question->scope !== 'system') {
            return $this->errorResponse('Không thể xóa câu hỏi không thuộc hệ thống', 403);
        }
        $this->questionService->deleteQuestion($id);
        return $this->successResponse(null, 'Xoá câu hỏi hệ thống thành công');
    }

    // Class Questions (Teacher + Admin)
    public function indexClass(Request $request): JsonResponse
    {
        $filters = $request->only(['subject_id', 'type', 'per_page']);
        $filters['scope'] = 'class';
        $filters['created_by'] = $request->user()->id;
        $questions = $this->questionService->getAllQuestions($filters);

        return response()->json([
            'success' => true,
            'message' => 'Lấy danh sách câu hỏi lớp học thành công',
            'data' => \App\Http\Resources\QuestionResource::collection($questions->items()),
            'meta' => [
                'current_page' => $questions->currentPage(),
                'last_page' => $questions->lastPage(),
                'per_page' => $questions->perPage(),
                'total' => $questions->total(),
            ],
        ]);
    }

    public function storeClass(CreateQuestionRequest $request): JsonResponse
    {
        try {
            $data = $request->validated();
            $data['scope'] = 'class';
            $question = $this->questionService->createQuestion($data, $request->user()->id);
            return $this->successResponse(
                new \App\Http\Resources\QuestionResource($question),
                'Tạo câu hỏi lớp học thành công',
                201
            );
        } catch (\InvalidArgumentException $e) {
            return $this->errorResponse($e->getMessage(), 422);
        }
    }

    public function updateClass(UpdateQuestionRequest $request, int $id): JsonResponse
    {
        try {
            $question = $this->questionService->getQuestion($id);
            // Teacher can only update their own class questions
            if ($question->scope === 'class' && $question->created_by !== $request->user()->id && $request->user()->role !== 'admin') {
                return $this->errorResponse('Không có quyền cập nhật câu hỏi này', 403);
            }
            $updatedQuestion = $this->questionService->updateQuestion($id, $request->validated());
            return $this->successResponse(
                new \App\Http\Resources\QuestionResource($updatedQuestion),
                'Cập nhật câu hỏi thành công'
            );
        } catch (\Exception $e) {
            return $this->errorResponse($e->getMessage(), 400);
        }
    }

    public function destroyClass(int $id): JsonResponse
    {
        $question = $this->questionService->getQuestion($id);
        // Teacher can only delete their own class questions
        if ($question->scope === 'class' && $question->created_by !== auth()->id() && auth()->user()->role !== 'admin') {
            return $this->errorResponse('Không có quyền xóa câu hỏi này', 403);
        }
        $this->questionService->deleteQuestion($id);
        return $this->successResponse(null, 'Xoá câu hỏi thành công');
    }

    public function show(int $id): JsonResponse
    {
        try {
            $question = $this->questionService->getQuestion($id);
            return $this->successResponse(
                new \App\Http\Resources\QuestionResource($question),
                'Lấy chi tiết câu hỏi thành công'
            );
        } catch (\Exception $e) {
            return $this->errorResponse('Không tìm thấy câu hỏi', 404);
        }
    }

    public function checkAnswer(Request $request, int $id): JsonResponse
    {
        $result = $this->questionService->checkAnswer($id, $request->input('answer'));
        return response()->json([
            'success' => true,
            'data' => $result,
        ]);
    }

    public function uploadMedia(UploadQuestionMediaRequest $request): JsonResponse
    {
        try {
            $type = $request->validated('type');
            $file = $request->file('file');
            $result = $this->questionService->uploadQuestionMedia($file, $type, $request->getSchemeAndHttpHost());

            return $this->successResponse($result, 'Tải lên tệp đa phương tiện thành công', 201);
        } catch (\Throwable $e) {
            return $this->errorResponse('Lỗi tải lên tệp đa phương tiện: ' . $e->getMessage(), 500);
        }
    }

    public function serveMedia(Request $request, string $type, string $filename): mixed
    {
        if (!in_array($type, ['image', 'audio', 'video'], true)) {
            abort(404);
        }

        $safeFilename = basename($filename);
        if ($safeFilename !== $filename || str_contains($safeFilename, '..')) {
            abort(404);
        }

        $path = "questions/{$type}s/{$safeFilename}";
        $disk = null;

        if (!empty(config('filesystems.disks.s3.bucket')) && !empty(config('filesystems.disks.s3.key'))) {
            try {
                if (\Illuminate\Support\Facades\Storage::disk('s3')->exists($path)) {
                    $disk = 's3';
                }
            } catch (\Throwable $e) {
                // Fallback to public disk
            }
        }

        if (!$disk && \Illuminate\Support\Facades\Storage::disk('public')->exists($path)) {
            $disk = 'public';
        }

        if (!$disk) {
            abort(404, 'Không tìm thấy tệp media');
        }

        $ext = strtolower(pathinfo($safeFilename, PATHINFO_EXTENSION));
        $mimeType = match ($ext) {
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            'mp3' => 'audio/mpeg',
            'wav' => 'audio/wav',
            'ogg' => $type === 'video' ? 'video/ogg' : 'audio/ogg',
            'm4a' => 'audio/mp4',
            'aac' => 'audio/aac',
            'mp4' => 'video/mp4',
            'webm' => 'video/webm',
            'ogv' => 'video/ogg',
            default => \Illuminate\Support\Facades\Storage::disk($disk)->mimeType($path) ?: 'application/octet-stream',
        };

        $size = (int) \Illuminate\Support\Facades\Storage::disk($disk)->size($path);
        $headers = [
            'Content-Type' => $mimeType,
            'Accept-Ranges' => 'bytes',
            'Cache-Control' => 'private, max-age=86400',
            'Cross-Origin-Resource-Policy' => 'cross-origin',
        ];

        $rangeHeader = $request->header('Range');
        if ($rangeHeader && preg_match('/bytes=(\d*)-(\d*)/i', $rangeHeader, $matches)) {
            $start = $matches[1] !== '' ? (int) $matches[1] : 0;
            $end = $matches[2] !== '' ? (int) $matches[2] : ($size - 1);

            if ($matches[1] === '' && $matches[2] !== '') {
                $suffixLength = (int) $matches[2];
                $start = max(0, $size - $suffixLength);
                $end = $size - 1;
            }

            if ($start >= $size || $end >= $size || $start > $end) {
                return response('', 416, [
                    'Content-Range' => "bytes */{$size}",
                    'Cross-Origin-Resource-Policy' => 'cross-origin',
                ]);
            }

            $length = $end - $start + 1;
            $headers['Content-Range'] = "bytes {$start}-{$end}/{$size}";
            $headers['Content-Length'] = (string) $length;

            return response()->stream(function () use ($disk, $path, $start, $length) {
                $stream = \Illuminate\Support\Facades\Storage::disk($disk)->readStream($path);
                if (!$stream) {
                    return;
                }
                if ($start > 0) {
                    fseek($stream, $start);
                }
                $remaining = $length;
                while ($remaining > 0 && !feof($stream)) {
                    $chunk = fread($stream, min(8192, $remaining));
                    if ($chunk === false || $chunk === '') {
                        break;
                    }
                    echo $chunk;
                    $remaining -= strlen($chunk);
                }
                fclose($stream);
            }, 206, $headers);
        }

        $headers['Content-Length'] = (string) $size;

        return response()->stream(function () use ($disk, $path) {
            $stream = \Illuminate\Support\Facades\Storage::disk($disk)->readStream($path);
            if ($stream) {
                fpassthru($stream);
                fclose($stream);
            }
        }, 200, $headers);
    }
}

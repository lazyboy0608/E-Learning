<?php

namespace App\Services;

use App\Models\Question;
use App\Repositories\QuestionRepository;
use App\Strategies\Scoring\ScoringStrategyFactory;
use Illuminate\Pagination\LengthAwarePaginator;
use App\Models\User;
use App\Builders\Question\QuestionBuilderFactory;

class QuestionService
{
    public function __construct(
        private readonly QuestionRepository $questionRepository,
        private readonly ScoringStrategyFactory $scoringFactory,
        private readonly QuestionBuilderFactory $builderFactory,
    ) {}

    public function getAllQuestions(array $filters = []): LengthAwarePaginator
    {
        return $this->questionRepository->getAll($filters);
    }

    public function getQuestion(int $id): Question
    {
        return $this->questionRepository->getById($id);
    }

    public function createQuestion(array $data, int $creatorId): Question
    {
        $user = User::findOrFail(
            $creatorId
        );

        $data['created_by'] = $creatorId;

        $data['scope'] =
            $user->role === 'admin'
                ? 'system'
                : 'class';

        $builder = $this->builderFactory ->make($data['type']);

        $questionData = $builder->build($data);

        $question = $this->questionRepository ->create($questionData);

        app(\App\Services\ActivityLogService::class)->log(
            'create',
            \App\Models\Question::class,
            $question->id,
            "Created question (ID: {$question->id}, Type: {$question->type})"
        );

        return $question;
    }

    public function updateQuestion(int $id, array $data): Question
    {
        $question = $this->getQuestion($id);

        $mergedData = [
            'subject_id' => $data['subject_id']
                ?? $question->subject_id,

            'type' => $data['type']
                ?? $question->type,

            'content' => $data['content']
                ?? $question->content,

            'media_image' => array_key_exists('media_image', $data)
                ? $data['media_image']
                : $question->media_image,

            'media_audio' => array_key_exists('media_audio', $data)
                ? $data['media_audio']
                : $question->media_audio,

            'media_video' => array_key_exists('media_video', $data)
                ? $data['media_video']
                : $question->media_video,

            'explanation' => $data['explanation']
                ?? $question->explanation,

            'scope' => $question->scope,

            'created_by' => $question->created_by,

            'data' => $data['data']
                ?? $question->data,
        ];

        $builder = $this->builderFactory ->make($mergedData['type']);

        $questionData = $builder->build($mergedData);

        $question = $this->questionRepository->update(
            $id,
            $questionData
        );

        app(\App\Services\ActivityLogService::class)->log(
            'update',
            \App\Models\Question::class,
            $id,
            "Updated question (ID: {$id})"
        );

        $this->invalidateRelatedTestCaches($id);

        return $question;
    }

    public function deleteQuestion(int $id): bool
    {
        $this->invalidateRelatedTestCaches($id);
        $deleted = $this->questionRepository->delete($id);

        if ($deleted) {
            app(\App\Services\ActivityLogService::class)->log(
                'delete',
                \App\Models\Question::class,
                $id,
                "Deleted question (ID: {$id})"
            );
        }

        return $deleted;
    }

    private function invalidateRelatedTestCaches(int $questionId): void
    {
        $testIds = \App\Models\TestQuestion::where('question_id', $questionId)->pluck('test_id');
        foreach ($testIds as $testId) {
            \Illuminate\Support\Facades\Cache::forget("test_with_questions_{$testId}");
        }
    }

    public function getQuestionsBySubject(int $subjectId): \Illuminate\Database\Eloquent\Collection
    {
        return $this->questionRepository->getBySubject($subjectId);
    }

    public function getQuestionsByCreator(int $userId): \Illuminate\Database\Eloquent\Collection
    {
        return $this->questionRepository->getByCreator($userId);
    }

    public function checkAnswer(int $questionId, mixed $answer): array
    {
        $question = $this->getQuestion($questionId);
        $questionArray = $question->toArray();

        $isCorrect = $this->scoringFactory->isCorrect(
            $question->type,
            $questionArray,
            $answer
        );

        $score = $this->scoringFactory->calculateScore(
            $question->type,
            $questionArray,
            $answer
        );

        return [
            'is_correct' => $isCorrect,
            'score' => $score,
            'correct_answer' => $this->scoringFactory->getCorrectAnswer($question->type, $questionArray),
        ];
    }

    public function calculateScore(string $type, array $questionData, mixed $answer): float
    {
        return $this->scoringFactory->calculateScore($type, $questionData, $answer);
    }

    public function uploadQuestionMedia(\Illuminate\Http\UploadedFile $file, string $type, string $baseUrl = ''): array
    {
        $extension = strtolower($file->getClientOriginalExtension() ?: match ($type) {
            'image' => 'png',
            'audio' => 'mp3',
            'video' => 'mp4',
            default => 'bin',
        });

        $filename = \Illuminate\Support\Str::uuid() . '.' . $extension;
        $subPath = "questions/{$type}s";
        $storedOnS3 = false;

        if (!empty(config('filesystems.disks.s3.bucket')) && !empty(config('filesystems.disks.s3.key'))) {
            try {
                $stored = \Illuminate\Support\Facades\Storage::disk('s3')->putFileAs($subPath, $file, $filename);
                if ($stored) {
                    $storedOnS3 = true;
                }
            } catch (\Throwable $e) {
                \Illuminate\Support\Facades\Log::warning("MinIO S3 question media upload failed, falling back to public disk: " . $e->getMessage());
            }
        }

        if (!$storedOnS3) {
            \Illuminate\Support\Facades\Storage::disk('public')->putFileAs($subPath, $file, $filename);
        }

        $origin = rtrim($baseUrl ?: config('app.url'), '/');

        return [
            'url' => "{$origin}/api/questions/media/{$type}/{$filename}",
            'type' => $type,
            'original_name' => $file->getClientOriginalName(),
            'size' => $file->getSize(),
        ];
    }
}

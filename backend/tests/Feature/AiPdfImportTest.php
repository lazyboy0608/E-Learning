<?php

namespace Tests\Feature;

use App\Models\Question;
use App\Models\Subject;
use App\Models\User;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AiPdfImportTest extends TestCase
{
    use RefreshDatabase;

    private function authHeader(User $user): array
    {
        $token = app(JwtService::class)->generateAccessToken($user);
        return ['Authorization' => 'Bearer ' . $token];
    }

    public function test_teacher_can_parse_pdf_and_commit_class_questions(): void
    {
        $teacher = User::factory()->create(['role' => 'teacher']);
        $subject = Subject::create(['name' => 'Toán', 'class_level' => '10']);

        Http::fake([
            '*/api/parse-pdf' => Http::response([
                'detected_subject' => 'Toán',
                'warnings' => [],
                'ocr_markdown' => '# Câu 1\nTính $\\frac{1}{2} + \\frac{1}{2}$:',
                'used_model' => 'gemini-3.5-flash',
                'questions' => [
                    [
                        'type' => 'mcq',
                        'content' => 'Tính $\\frac{1}{2} + \\frac{1}{2}$:',
                        'options' => ['$1$', '$2$'],
                        'correct_answers' => ['a'],
                        'explanation' => 'Tổng hai nửa là $1$.',
                        'needs_media_review' => false,
                        'source_page' => 1,
                    ],
                ],
            ], 200),
        ]);

        $pdf = UploadedFile::fake()->create('de_toan.pdf', 120, 'application/pdf');
        $parseRes = $this->withHeaders($this->authHeader($teacher))
            ->post('/api/ai/parse-pdf', [
                'file' => $pdf,
                'subject_id' => $subject->id,
            ]);

        $parseRes->assertStatus(200);
        $this->assertSame('# Câu 1\nTính $\\frac{1}{2} + \\frac{1}{2}$:', $parseRes->json('data.ocr_markdown'));
        $this->assertSame('gemini-3.5-flash', $parseRes->json('data.used_model'));
        $questions = $parseRes->json('data.questions');
        $this->assertCount(1, $questions);
        $this->assertSame('mcq', $questions[0]['type']);
        $this->assertSame('a', $questions[0]['data']['options'][0]['id']);

        $commitRes = $this->withHeaders($this->authHeader($teacher))
            ->postJson('/api/ai/questions/bulk-commit', [
                'subject_id' => $subject->id,
                'questions' => $questions,
            ]);

        $commitRes->assertStatus(201);
        $this->assertSame(1, $commitRes->json('data.count'));
        $createdId = $commitRes->json('data.question_ids.0');

        $saved = Question::findOrFail($createdId);
        $this->assertSame('class', $saved->scope);
        $this->assertSame($teacher->id, $saved->created_by);

        // Verify updating a reading-passage question with >1000 chars content succeeds (max:5000)
        $longPassageContent = str_repeat('Reading passage sentence. ', 60);
        $this->withHeaders($this->authHeader($teacher))
            ->putJson("/api/teacher/questions/{$createdId}", [
                'content' => $longPassageContent,
            ])
            ->assertStatus(200);
    }

    public function test_admin_commit_assigns_system_scope_and_student_is_forbidden(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $student = User::factory()->create(['role' => 'student']);
        $subject = Subject::create(['name' => 'Tiếng Anh', 'class_level' => '8']);

        $pdf = UploadedFile::fake()->create('eng.pdf', 80, 'application/pdf');
        $this->withHeaders($this->authHeader($student))
            ->post('/api/ai/parse-pdf', ['file' => $pdf])
            ->assertStatus(403);

        $commitRes = $this->withHeaders($this->authHeader($admin))
            ->postJson('/api/ai/questions/bulk-commit', [
                'subject_id' => $subject->id,
                'questions' => [
                    [
                        'type' => 'fill_blank',
                        'content' => 'She __BLANK_1__ to school every day.',
                        'data' => ['correct_answers' => ['goes']],
                    ],
                ],
            ]);

        $commitRes->assertStatus(201);
        $saved = Question::findOrFail($commitRes->json('data.question_ids.0'));
        $this->assertSame('system', $saved->scope);
    }

    public function test_bulk_commit_rolls_back_transaction_if_any_question_is_invalid(): void
    {
        $teacher = User::factory()->create(['role' => 'teacher']);
        $subject = Subject::create(['name' => 'Vật lý', 'class_level' => '10']);

        $res = $this->withHeaders($this->authHeader($teacher))
            ->postJson('/api/ai/questions/bulk-commit', [
                'subject_id' => $subject->id,
                'questions' => [
                    [
                        'type' => 'mcq',
                        'content' => 'Câu hợp lệ',
                        'data' => [
                            'options' => [['id' => 'a', 'text' => 'Đúng'], ['id' => 'b', 'text' => 'Sai']],
                            'correct_answers' => ['a'],
                        ],
                    ],
                    [
                        'type' => 'mcq',
                        'content' => 'Câu lỗi thiếu options',
                        'data' => [
                            'options' => [],
                            'correct_answers' => ['a'],
                        ],
                    ],
                ],
            ]);

        $res->assertStatus(422);
        $this->assertSame(0, Question::count());
    }
}

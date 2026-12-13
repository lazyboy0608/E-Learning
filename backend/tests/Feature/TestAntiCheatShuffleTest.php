<?php

namespace Tests\Feature;

use App\Models\Question;
use App\Models\Subject;
use App\Models\Test;
use App\Models\TestQuestion;
use App\Models\User;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TestAntiCheatShuffleTest extends TestCase
{
    use RefreshDatabase;

    private function authHeader(User $user): array
    {
        $token = app(JwtService::class)->generateAccessToken($user);
        return ['Authorization' => 'Bearer ' . $token];
    }

    public function test_start_exam_hides_correct_answers_with_shuffle_enabled_and_grades_accurately(): void
    {
        $teacher = User::factory()->create(['role' => 'teacher']);
        $student = User::factory()->create(['role' => 'student']);
        $subject = Subject::create(['name' => 'Tiếng Anh', 'class_level' => '12']);

        $mcqSingle = Question::create([
            'subject_id' => $subject->id,
            'type' => 'mcq',
            'content' => 'Single choice question',
            'data' => [
                'options' => [
                    ['id' => 'a', 'text' => 'Opt A'],
                    ['id' => 'b', 'text' => 'Opt B'],
                    ['id' => 'c', 'text' => 'Opt C'],
                    ['id' => 'd', 'text' => 'Opt D'],
                ],
                'correct_answers' => ['b'],
            ],
            'created_by' => $teacher->id,
            'scope' => 'class',
        ]);

        $mcqMulti = Question::create([
            'subject_id' => $subject->id,
            'type' => 'mcq',
            'content' => 'Multi choice question',
            'data' => [
                'options' => [
                    ['id' => 'a', 'text' => 'M1'],
                    ['id' => 'b', 'text' => 'M2'],
                    ['id' => 'c', 'text' => 'M3'],
                ],
                'correct_answers' => ['a', 'c'],
            ],
            'created_by' => $teacher->id,
            'scope' => 'class',
        ]);

        $fillBlank = Question::create([
            'subject_id' => $subject->id,
            'type' => 'fill_blank',
            'content' => 'She __BLANK_1__ home.',
            'data' => ['correct_answers' => ['goes']],
            'created_by' => $teacher->id,
            'scope' => 'class',
        ]);

        $test = Test::create([
            'title' => 'Kiểm tra đảo câu & đảo đáp án',
            'subject_id' => $subject->id,
            'created_by' => $teacher->id,
            'scope' => 'system',
            'access_type' => 'public_code',
            'test_code' => 'SHUF01',
            'is_active' => true,
            'duration' => 15,
            'max_attempts' => 3,
            'shuffle_questions' => true,
            'shuffle_options' => true,
        ]);

        foreach ([$mcqSingle, $mcqMulti, $fillBlank] as $idx => $q) {
            TestQuestion::create([
                'test_id' => $test->id,
                'question_id' => $q->id,
                'order_index' => $idx + 1,
                'score' => 1,
            ]);
        }

        // 1. Start exam -> must NOT leak correct_answers
        $startRes = $this->withHeaders($this->authHeader($student))
            ->postJson("/api/tests/{$test->id}/start");

        $startRes->assertStatus(200);
        $questions = $startRes->json('data.questions');
        $this->assertCount(3, $questions);

        foreach ($questions as $q) {
            $this->assertArrayNotHasKey('correct_answers', $q['data']);
            $this->assertArrayNotHasKey('correct_answer', $q['data']);
            $this->assertArrayNotHasKey('correct_matches', $q['data']);

            if ($q['id'] === $mcqSingle->id) {
                $this->assertFalse($q['data']['is_multiple']);
            }
            if ($q['id'] === $mcqMulti->id) {
                $this->assertTrue($q['data']['is_multiple']);
            }
        }

        // 2. Submit correct answers -> grading must still score 100%
        $attemptId = $startRes->json('data.attempt_id');
        $this->assertNotNull($attemptId);

        $submitRes = $this->withHeaders($this->authHeader($student))
            ->postJson("/api/tests/{$test->id}/submit", [
                'attempt_id' => $attemptId,
                'answers' => [
                    $mcqSingle->id => ['b'],
                    $mcqMulti->id => ['a', 'c'],
                    $fillBlank->id => ['goes'],
                ],
            ]);

        $submitRes->assertStatus(200);
        $this->assertEquals(100, $submitRes->json('data.score'));
        $this->assertEquals(3, $submitRes->json('data.total_correct'));
    }
}

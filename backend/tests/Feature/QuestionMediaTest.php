<?php

namespace Tests\Feature;

use App\Models\Question;
use App\Models\Subject;
use App\Models\User;
use App\Services\JwtService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class QuestionMediaTest extends TestCase
{
    use RefreshDatabase;

    private function authHeader(User $user): array
    {
        $token = app(JwtService::class)->generateAccessToken($user);
        return ['Authorization' => 'Bearer ' . $token];
    }

    public function test_teacher_can_upload_image_audio_video_and_student_can_stream_with_range(): void
    {
        Storage::fake('public');
        config(['filesystems.disks.s3.bucket' => '', 'filesystems.disks.s3.key' => '']);

        $teacher = User::factory()->create(['role' => 'teacher']);
        $student = User::factory()->create(['role' => 'student']);

        // 1. Upload image
        $imgFile = UploadedFile::fake()->image('geometry.png', 200, 200);
        $imgRes = $this->withHeaders($this->authHeader($teacher))
            ->post('/api/questions/media', ['type' => 'image', 'file' => $imgFile]);

        $imgRes->assertStatus(201);
        $imgUrl = $imgRes->json('data.url');
        $this->assertStringContainsString('/api/questions/media/image/', $imgUrl);

        // 2. Upload audio
        $audioFile = UploadedFile::fake()->create('listening.mp3', 100, 'audio/mpeg');
        $audioRes = $this->withHeaders($this->authHeader($teacher))
            ->post('/api/questions/media', ['type' => 'audio', 'file' => $audioFile]);

        $audioRes->assertStatus(201);
        $audioUrl = $audioRes->json('data.url');
        $this->assertStringContainsString('/api/questions/media/audio/', $audioUrl);

        // 3. Upload video (write real bytes so Range request can seek)
        $videoFile = UploadedFile::fake()->createWithContent('lesson.mp4', str_repeat('0123456789', 50));
        $videoRes = $this->withHeaders($this->authHeader($teacher))
            ->post('/api/questions/media', ['type' => 'video', 'file' => $videoFile]);

        $videoRes->assertStatus(201);
        $videoUrl = $videoRes->json('data.url');
        $this->assertStringContainsString('/api/questions/media/video/', $videoUrl);

        // 4. Student can stream image (200 OK) and video with HTTP Range (206 Partial Content)
        $imgPath = parse_url($imgUrl, PHP_URL_PATH);
        $streamImg = $this->withHeaders($this->authHeader($student))->get($imgPath);
        $streamImg->assertStatus(200);
        $this->assertSame('image/png', $streamImg->headers->get('Content-Type'));
        $this->assertSame('bytes', $streamImg->headers->get('Accept-Ranges'));

        $videoPath = parse_url($videoUrl, PHP_URL_PATH);
        $streamRange = $this->withHeaders(array_merge($this->authHeader($student), [
            'Range' => 'bytes=0-9',
        ]))->get($videoPath);
        $streamRange->assertStatus(206);
        $this->assertSame('bytes 0-9/500', $streamRange->headers->get('Content-Range'));
        $this->assertSame('10', $streamRange->headers->get('Content-Length'));
    }

    public function test_student_cannot_upload_question_media_and_invalid_mime_is_rejected(): void
    {
        Storage::fake('public');
        $teacher = User::factory()->create(['role' => 'teacher']);
        $student = User::factory()->create(['role' => 'student']);

        $file = UploadedFile::fake()->image('hack.png');
        $this->withHeaders($this->authHeader($student))
            ->post('/api/questions/media', ['type' => 'image', 'file' => $file])
            ->assertStatus(403);

        $badFile = UploadedFile::fake()->create('script.pdf', 50, 'application/pdf');
        $this->withHeaders($this->authHeader($teacher))
            ->postJson('/api/questions/media', ['type' => 'image', 'file' => $badFile])
            ->assertStatus(422);
    }

    public function test_teacher_can_create_update_and_clear_question_media(): void
    {
        $teacher = User::factory()->create(['role' => 'teacher']);
        $subject = Subject::create(['name' => 'Tiếng Anh', 'class_level' => '5']);

        $createRes = $this->withHeaders($this->authHeader($teacher))
            ->postJson('/api/teacher/questions', [
                'subject_id' => $subject->id,
                'type' => 'mcq',
                'content' => 'Listen and choose the correct picture.',
                'media_image' => 'http://localhost:8000/api/questions/media/image/test-pic.png',
                'media_audio' => 'http://localhost:8000/api/questions/media/audio/test-audio.mp3',
                'media_video' => 'https://youtu.be/dQw4w9WgXcQ',
                'data' => [
                    'options' => [
                        ['id' => 'a', 'text' => 'Picture A'],
                        ['id' => 'b', 'text' => 'Picture B'],
                    ],
                    'correct_answers' => ['a'],
                ],
            ]);

        $createRes->assertStatus(201);
        $questionId = $createRes->json('data.id');
        $this->assertSame('http://localhost:8000/api/questions/media/image/test-pic.png', $createRes->json('data.media_image'));
        $this->assertSame('http://localhost:8000/api/questions/media/audio/test-audio.mp3', $createRes->json('data.media_audio'));
        $this->assertSame('https://youtu.be/dQw4w9WgXcQ', $createRes->json('data.media_video'));

        // Clear media_audio and media_video to null
        $updateRes = $this->withHeaders($this->authHeader($teacher))
            ->putJson("/api/teacher/questions/{$questionId}", [
                'media_audio' => null,
                'media_video' => null,
            ]);

        $updateRes->assertStatus(200);
        $this->assertSame('http://localhost:8000/api/questions/media/image/test-pic.png', $updateRes->json('data.media_image'));
        $this->assertNull($updateRes->json('data.media_audio'));
        $this->assertNull($updateRes->json('data.media_video'));

        $fresh = Question::findOrFail($questionId);
        $this->assertNull($fresh->media_audio);
        $this->assertNull($fresh->media_video);
    }
}

<?php

namespace App\Http\Controllers;

use App\Http\Requests\Class\StoreClassRequest;
use App\Http\Requests\Class\UpdateClassRequest;
use App\Http\Requests\Class\JoinClassRequest;
use App\Http\Requests\Class\AddMemberRequest;
use App\Http\Requests\Class\StoreMaterialRequest;
use App\Http\Requests\Class\AssignTestRequest;
use App\Http\Requests\Class\AssignPracticeRequest;
use App\Http\Resources\ClassMaterialResource;
use App\Services\ClassService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ClassController extends Controller
{
    public function __construct(
        private readonly ClassService $classService
    ) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = $request->only(['search']);

        $classes = $this->classService->getAllClasses($filters, $user->id);

        return $this->successResponse(
            \App\Http\Resources\ClassResource::collection($classes),
            'Lấy danh sách lớp học thành công'
        );
    }

    public function search(Request $request): JsonResponse
    {
        $classes = $this->classService->searchClasses((string) $request->query('q', ''));

        return $this->successResponse(
            \App\Http\Resources\ClassResource::collection($classes),
            'Tìm kiếm lớp học thành công'
        );
    }

    public function show(int $classId): JsonResponse
    {
        $class = $this->classService->getClassDetail($classId);

        if (!$class) {
            return $this->errorResponse('Lớp học không tồn tại.', 404);
        }

        return $this->successResponse(
            new \App\Http\Resources\ClassResource($class),
            'Lấy chi tiết lớp học thành công'
        );
    }

    public function store(StoreClassRequest $request): JsonResponse
    {
        $user = $request->user();

        $class = $this->classService->createClass(
            $user->id,
            $request->validated()
        );

        return $this->successResponse(
            new \App\Http\Resources\ClassResource($class),
            'Tao lớp học thành công.',
            201
        );
    }

    public function update(UpdateClassRequest $request, int $classId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền chỉnh sửa lớp học này.', 403);
        }

        try {
            $class = $this->classService->updateClass($classId, $request->validated());

            return $this->successResponse(
                new \App\Http\Resources\ClassResource($class),
                'Cập nhật lớp học thành công.'
            );
        } catch (\Exception $e) {
            return $this->errorResponse($e->getMessage(), 400);
        }
    }

    public function destroy(Request $request, int $classId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền xóa lớp học này.', 403);
        }

        $this->classService->deleteClass($classId);

        return $this->successResponse(null, 'Xóa lớp học thành công.');
    }

    public function join(JoinClassRequest $request): JsonResponse
    {
        $user = $request->user();

        $result = $this->classService->joinClass(
            $user->id,
            $request->input('class_code')
        );

        if (!$result['success']) {
            return $this->errorResponse($result['message'], 400);
        }

        return $this->successResponse(
            new \App\Http\Resources\ClassResource($result['class']),
            $result['message']
        );
    }

    public function leave(Request $request, int $classId): JsonResponse
    {
        $user = $request->user();

        $result = $this->classService->leaveClass($user->id, $classId);

        if (!$result['success']) {
            return $this->errorResponse($result['message'], 400);
        }

        return $this->successResponse(null, $result['message']);
    }

    public function students(int $classId): JsonResponse
    {
        $students = $this->classService->getStudents($classId);

        return $this->successResponse(
            \App\Http\Resources\UserResource::collection($students),
            'Lấy danh sách học sinh thành công'
        );
    }

    public function addStudent(AddMemberRequest $request, int $classId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền thêm học sinh.', 403);
        }

        $result = $this->classService->addStudent($classId, $request->input('user_id'));

        if (!$result['success']) {
            return $this->errorResponse($result['message'], 400);
        }

        return $this->successResponse(null, $result['message']);
    }

    public function removeStudent(Request $request, int $classId, int $userId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền xóa học sinh.', 403);
        }

        $result = $this->classService->removeStudent($classId, $userId);

        if (!$result['success']) {
            return $this->errorResponse($result['message'], 400);
        }

        return $this->successResponse(null, $result['message']);
    }

    public function teachers(int $classId): JsonResponse
    {
        $teachers = $this->classService->getTeachers($classId);

        return $this->successResponse(
            \App\Http\Resources\UserResource::collection($teachers),
            'Lấy danh sách giáo viên thành công'
        );
    }

    public function addTeacher(AddMemberRequest $request, int $classId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền thêm giáo viên.', 403);
        }

        $result = $this->classService->addTeacher($classId, $request->input('user_id'));

        if (!$result['success']) {
            return $this->errorResponse($result['message'], 400);
        }

        return $this->successResponse(null, $result['message']);
    }

    public function removeTeacher(Request $request, int $classId, int $userId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền xóa giáo viên.', 403);
        }

        $result = $this->classService->removeTeacher($classId, $userId);

        if (!$result['success']) {
            return $this->errorResponse($result['message'], 400);
        }

        return $this->successResponse(null, $result['message']);
    }

    public function materials(int $classId): JsonResponse
    {
        $materials = $this->classService->getMaterials($classId);

        return $this->successResponse(
            ClassMaterialResource::collection($materials),
            'Lấy danh sách tài liệu thành công'
        );
    }

    public function storeMaterial(StoreMaterialRequest $request, int $classId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền thêm tài liệu.', 403);
        }

        $material = $this->classService->addMaterial($classId, $request->validated(), $request->file('file'));

        return $this->successResponse(
            new ClassMaterialResource($material),
            'Thêm tài liệu thành công.',
            201
        );
    }

    public function removeMaterial(Request $request, int $classId, int $materialId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền xóa tài liệu.', 403);
        }

        $this->classService->removeMaterial($classId, $materialId);

        return $this->successResponse(null, 'Xóa tài liệu thành công.');
    }

    public function tests(int $classId): JsonResponse
    {
        $tests = $this->classService->getTests($classId);

        return $this->successResponse(
            \App\Http\Resources\TestResource::collection($tests),
            'Lấy danh sách bài test của lớp học thành công'
        );
    }

    public function assignTest(AssignTestRequest $request, int $classId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền gán bài kiểm tra.', 403);
        }

        $result = $this->classService->assignTest($classId, $request->input('test_id'));

        if (!$result['success']) {
            return $this->errorResponse($result['message'], 400);
        }

        return $this->successResponse(null, $result['message']);
    }

    public function removeTest(Request $request, int $classId, int $testId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền xóa bài kiểm tra.', 403);
        }

        $this->classService->removeTest($classId, $testId);

        return $this->successResponse(null, 'Xóa bài kiểm tra thành công.');
    }

    public function practices(int $classId): JsonResponse
    {
        $practices = $this->classService->getPractices($classId);

        return $this->successResponse($practices, 'Lấy danh sách bài ôn tập thành công');
    }

    public function assignPractice(AssignPracticeRequest $request, int $classId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền gán bài ôn tập.', 403);
        }

        $result = $this->classService->assignPractice($classId, $request->input('practice_id'));

        if (!$result['success']) {
            return $this->errorResponse($result['message'], 400);
        }

        return $this->successResponse(null, $result['message']);
    }

    public function removePractice(Request $request, int $classId, int $practiceId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền xóa bài ôn tập.', 403);
        }

        $this->classService->removePractice($classId, $practiceId);

        return $this->successResponse(null, 'Xóa bài ôn tập thành công.');
    }

    public function announcements(Request $request, int $classId): JsonResponse
    {
        $user = $request->user();

        if ($user->role !== 'admin' && !$this->classService->canAccessClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền truy cập thông báo của lớp học này.', 403);
        }

        $perPage = (int) $request->input('per_page', 20);
        $announcements = $this->classService->getAnnouncements($classId, $perPage);

        // Chuyển đổi các file_url cũ trỏ trực tiếp MinIO sang proxy URL sạch
        $materialIds = collect($announcements->items())
            ->where('type', 'material')
            ->pluck('data.material_id')
            ->filter()
            ->unique()
            ->values();

        if ($materialIds->isNotEmpty()) {
            $materialsMap = \App\Models\ClassMaterial::whereIn('id', $materialIds)->get()->keyBy('id');
            foreach ($announcements->items() as $item) {
                $matId = $item->data['material_id'] ?? null;
                if ($item->type === 'material' && $matId && isset($materialsMap[$matId])) {
                    $data = $item->data;
                    $data['file_url'] = $materialsMap[$matId]->getPublicViewUrl();
                    $item->data = $data;
                }
            }
        }

        return $this->successResponse($announcements, 'Lấy danh sách thông báo thành công.');
    }

    public function viewMaterial(Request $request, int $materialId, ?string $filename = null)
    {
        $user = $request->user();
        $material = \App\Models\ClassMaterial::findOrFail($materialId);

        if ($user->role !== 'admin' && !$this->classService->canAccessClass($user->id, $material->class_id)) {
            return $this->errorResponse('Bạn không có quyền xem tài liệu này.', 403);
        }

        $fileUrl = $material->file_url;
        if (!$fileUrl) {
            return $this->errorResponse('Tài liệu không tồn tại.', 404);
        }

        if (!$material->isStoredFile()) {
            return redirect()->away($fileUrl);
        }

        $bucket = config('filesystems.disks.s3.bucket');
        $parsedPath = parse_url($fileUrl, PHP_URL_PATH) ?: '';
        $disk = null;
        $storagePath = null;

        if ($bucket && str_contains($parsedPath, $bucket . '/')) {
            $disk = 's3';
            $storagePath = substr($parsedPath, strpos($parsedPath, $bucket . '/') + strlen($bucket) + 1);
        } elseif (str_contains($parsedPath, '/storage/')) {
            $storagePath = substr($parsedPath, strpos($parsedPath, '/storage/') + strlen('/storage/'));
            $disk = \Illuminate\Support\Facades\Storage::disk('public')->exists($storagePath) ? 'public' : 's3';
        }

        if (!$disk || !$storagePath || !\Illuminate\Support\Facades\Storage::disk($disk)->exists($storagePath)) {
            return $this->errorResponse('Không tìm thấy tệp tài liệu trên hệ thống lưu trữ.', 404);
        }

        $displayName = $material->original_name ?: ($material->title ? \Illuminate\Support\Str::slug($material->title) . '.pdf' : 'tai-lieu.pdf');
        $displayName = basename(str_replace(['/', '\\'], '-', $displayName));
        $asciiName = \Illuminate\Support\Str::ascii($displayName);
        $mimeType = \Illuminate\Support\Facades\Storage::disk($disk)->mimeType($storagePath) ?: 'application/pdf';

        $stream = \Illuminate\Support\Facades\Storage::disk($disk)->readStream($storagePath);
        if (!$stream) {
            return $this->errorResponse('Không thể đọc tệp tài liệu.', 500);
        }

        $disposition = $request->boolean('download') ? 'attachment' : 'inline';

        return response()->stream(function () use ($stream) {
            fpassthru($stream);
            if (is_resource($stream)) {
                fclose($stream);
            }
        }, 200, [
            'Content-Type' => $mimeType,
            'Content-Disposition' => $disposition . '; filename="' . addslashes($asciiName) . '"; filename*=UTF-8\'\'' . rawurlencode($displayName),
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, max-age=3600',
        ]);
    }

    public function storeAnnouncement(Request $request, int $classId): JsonResponse
    {
        $user = $request->user();

        if (!$this->classService->canManageClass($user->id, $classId)) {
            return $this->errorResponse('Bạn không có quyền đăng thông báo cho lớp học này.', 403);
        }

        $validated = $request->validate([
            'title'   => 'required|string|max:255',
            'content' => 'required|string|max:2000',
            'type'    => 'nullable|string|in:custom,material,test,practice,student_joined',
            'data'    => 'nullable|array',
        ]);

        $announcement = $this->classService->createAnnouncement($classId, $validated, $user->id);

        return $this->successResponse($announcement, 'Đăng thông báo thành công.', 201);
    }
}

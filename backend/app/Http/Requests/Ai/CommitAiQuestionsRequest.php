<?php

namespace App\Http\Requests\Ai;

use Illuminate\Foundation\Http\FormRequest;

class CommitAiQuestionsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return in_array($this->user()?->role, ['teacher', 'admin'], true);
    }

    public function rules(): array
    {
        return [
            'subject_id' => ['required', 'integer', 'exists:subjects,id'],
            'questions' => ['required', 'array', 'min:1', 'max:100'],
            'questions.*.type' => ['required', 'string', 'in:mcq,fill_blank,matching,table_fill'],
            'questions.*.content' => ['required', 'string', 'max:5000'],
            'questions.*.data' => ['required', 'array'],
            'questions.*.explanation' => ['nullable', 'string', 'max:2000'],
            'questions.*.media_image' => ['nullable', 'string', 'max:500'],
            'questions.*.media_audio' => ['nullable', 'string', 'max:500'],
            'questions.*.media_video' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function messages(): array
    {
        return [
            'subject_id.required' => 'Vui lòng chọn môn học để lưu câu hỏi.',
            'questions.required' => 'Danh sách câu hỏi không được để trống.',
            'questions.min' => 'Vui lòng chọn ít nhất 1 câu hỏi để lưu.',
        ];
    }
}

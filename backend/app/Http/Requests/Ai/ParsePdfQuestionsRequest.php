<?php

namespace App\Http\Requests\Ai;

use Illuminate\Foundation\Http\FormRequest;

class ParsePdfQuestionsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return in_array($this->user()?->role, ['teacher', 'admin'], true);
    }

    public function rules(): array
    {
        return [
            'file' => ['required', 'file', 'mimes:pdf', 'max:20480'],
            'subject_id' => ['nullable', 'integer', 'exists:subjects,id'],
            'use_ocr_markdown' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'file.required' => 'Vui lòng chọn tệp PDF đề thi.',
            'file.mimes' => 'Chỉ hỗ trợ tệp định dạng PDF.',
            'file.max' => 'Dung lượng tệp PDF tối đa là 20MB.',
        ];
    }
}

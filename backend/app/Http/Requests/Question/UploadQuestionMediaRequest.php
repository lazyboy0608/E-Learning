<?php

namespace App\Http\Requests\Question;

use Illuminate\Foundation\Http\FormRequest;

class UploadQuestionMediaRequest extends FormRequest
{
    public function authorize(): bool
    {
        return in_array($this->user()?->role, ['teacher', 'admin'], true);
    }

    public function rules(): array
    {
        $type = $this->input('type');

        $fileRules = match ($type) {
            'image' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,gif', 'max:5120'],
            'audio' => ['required', 'file', 'mimes:mp3,wav,ogg,m4a,aac', 'max:20480'],
            'video' => ['required', 'file', 'mimes:mp4,webm,ogv,ogg', 'max:51200'],
            default => ['required', 'file'],
        };

        return [
            'type' => ['required', 'string', 'in:image,audio,video'],
            'file' => $fileRules,
        ];
    }

    public function messages(): array
    {
        return [
            'type.required' => 'Vui lòng chọn loại media (image, audio, video).',
            'type.in' => 'Loại media không hợp lệ. Chỉ chấp nhận image, audio hoặc video.',
            'file.required' => 'Vui lòng chọn tệp để tải lên.',
            'file.mimes' => 'Định dạng tệp không được hỗ trợ cho loại media đã chọn.',
            'file.max' => 'Dung lượng tệp vượt quá giới hạn cho phép (Ảnh ≤ 5MB, Audio ≤ 20MB, Video ≤ 50MB).',
        ];
    }
}

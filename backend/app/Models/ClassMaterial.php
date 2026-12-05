<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ClassMaterial extends Model
{
    use HasFactory;

    protected $table = 'class_materials';

    protected $fillable = [
        'class_id',
        'title',
        'description',
        'file_url',
        'type',
        'file_size',
        'original_name',
    ];

    protected $appends = [
        'formatted_size',
    ];

    public function getFormattedSizeAttribute(): ?string
    {
        if (!$this->file_size) {
            return null;
        }

        $units = ['B', 'KB', 'MB', 'GB'];
        $bytes = max($this->file_size, 0);
        $pow = floor(($bytes ? log($bytes) : 0) / log(1024));
        $pow = min($pow, count($units) - 1);
        $bytes /= pow(1024, $pow);

        return round($bytes, 1) . ' ' . $units[$pow];
    }

    public function class(): BelongsTo
    {
        return $this->belongsTo(ClassModel::class, 'class_id');
    }

    public function isStoredFile(): bool
    {
        if (empty($this->file_url)) {
            return false;
        }

        $parsedPath = parse_url($this->file_url, PHP_URL_PATH) ?: '';
        $bucket = config('filesystems.disks.s3.bucket');

        return ($bucket && str_contains($parsedPath, $bucket . '/'))
            || str_contains($parsedPath, '/storage/');
    }

    public function getPublicViewUrl(): string
    {
        if (!$this->isStoredFile()) {
            return (string) $this->file_url;
        }

        $filename = $this->original_name ?: ($this->title ? \Illuminate\Support\Str::slug($this->title) . '.pdf' : 'tai-lieu.pdf');
        $filename = basename(str_replace(['/', '\\'], '-', $filename));
        $baseUrl = rtrim(request()?->getSchemeAndHttpHost() ?: config('app.url'), '/');

        return "{$baseUrl}/api/materials/{$this->id}/file/" . rawurlencode($filename);
    }
}

<?php

namespace App\Helpers;

use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class MediaCleanupHelper
{
    /**
     * Delete a stored media file by its proxy URL, S3 URL, /storage/ URL, or relative path.
     */
    public static function deleteLocalFile(?string $url): void
    {
        if (empty($url)) {
            return;
        }

        try {
            $relativePath = null;
            $parsedPath = parse_url($url, PHP_URL_PATH) ?: $url;

            // 1. Proxy URL: /api/questions/media/{type}/{filename}
            if (preg_match('~/api/questions/media/(image|audio|video)/([^/?#]+)$~', $parsedPath, $matches)) {
                $relativePath = 'questions/' . $matches[1] . 's/' . basename($matches[2]);
            } elseif (Str::contains($url, '/storage/')) {
                // 2. Public disk URL: .../storage/{relativePath}
                $relativePath = Str::after($url, '/storage/');
            } else {
                $bucket = config('filesystems.disks.s3.bucket');
                if ($bucket && str_contains($parsedPath, $bucket . '/')) {
                    $relativePath = substr($parsedPath, strpos($parsedPath, $bucket . '/') + strlen($bucket) + 1);
                } elseif (!Str::startsWith($url, ['http://', 'https://'])) {
                    $relativePath = ltrim($url, '/');
                }
            }

            if (empty($relativePath)) {
                return;
            }

            if (Storage::disk('public')->exists($relativePath)) {
                Storage::disk('public')->delete($relativePath);
                \Log::info("Deleted public disk file: " . $relativePath);
            }

            if (!empty(config('filesystems.disks.s3.bucket')) && !empty(config('filesystems.disks.s3.key'))) {
                try {
                    if (Storage::disk('s3')->exists($relativePath)) {
                        Storage::disk('s3')->delete($relativePath);
                        \Log::info("Deleted S3/MinIO file: " . $relativePath);
                    }
                } catch (\Throwable $e) {
                    \Log::warning("Failed to delete S3/MinIO file {$relativePath}: " . $e->getMessage());
                }
            }
        } catch (\Exception $e) {
            \Log::error("Failed to delete media file {$url}: " . $e->getMessage());
        }
    }
}

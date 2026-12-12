<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        if (app()->configurationIsCached() && config('database.default') !== 'sqlite') {
            throw new \RuntimeException(
                'Config is cached against non-sqlite DB (' . config('database.default') . '). Run "php artisan config:clear" before running tests.'
            );
        }
    }
}

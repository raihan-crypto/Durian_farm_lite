<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Purge expired BMKG cache rows and legacy Google Weather records hourly.
Schedule::command('durian:prune-weather')->hourly()->withoutOverlapping();

// Proactive twice-daily BMKG forecast sync (opt-in, default false) aligned with BMKG 2x/day updates.
Schedule::command('durian:sync-weather')
    ->twiceDaily(1, 13)
    ->withoutOverlapping()
    ->when(fn (): bool => (bool) config('durian.weather.proactive_sync_enabled', false));

Schedule::command('durian:prune-soft-deleted')->daily();
Schedule::command('sanctum:prune-expired --hours=24')->daily();

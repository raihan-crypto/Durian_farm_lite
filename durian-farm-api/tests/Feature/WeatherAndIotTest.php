<?php

namespace Tests\Feature;

use App\Jobs\FetchGardenWeatherJob;
use App\Models\AuditLog;
use App\Models\Block;
use App\Models\Garden;
use App\Models\GardenOwner;
use App\Models\IotDevice;
use App\Models\MonitoringArea;
use App\Models\Owner;
use App\Models\Role;
use App\Models\User;
use App\Models\Village;
use App\Models\WeatherRecord;
use App\Services\BmkgWeatherProvider;
use App\Services\WeatherService;
use Database\Seeders\RbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request as HttpClientRequest;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class WeatherAndIotTest extends TestCase
{
    use RefreshDatabase;

    protected User $adminUser;

    protected string $adminToken;

    protected Village $village;

    protected Block $block;

    protected Garden $garden;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacSeeder::class);

        RateLimiter::clear('weather:bmkg:upstream_rate_limit');

        config([
            'durian.weather.provider' => 'bmkg',
            'durian.weather.bmkg.base_url' => 'https://www.bmkg.go.id/publik/cuaca',
            'durian.weather.bmkg.rate_limit_per_minute' => 45,
            'durian.weather.cache_ttl_minutes' => 360,
            'durian.weather.retry_times' => 0,
        ]);

        $superAdminRole = Role::where('name', 'super_admin')->firstOrFail();
        $this->adminUser = User::create([
            'name' => 'Admin Cuaca IoT',
            'email' => 'admin.weather@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $this->adminUser->roles()->attach($superAdminRole->id);
        $this->adminToken = $this->adminUser->createToken('admin-token')->plainTextToken;

        $this->village = Village::create([
            'name' => 'Baseh',
            'reference_code' => '33.02.23.2009',
            'district' => 'Kedungbanteng',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
            'latitude' => -7.3486965,
            'longitude' => 109.1852789,
            'coordinate_source' => 'Titik kantor Desa (peta)',
        ]);
        $this->block = Block::create(['village_id' => $this->village->id, 'name' => 'Blok Cuaca']);
        $this->garden = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Desa Baseh',
        ]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        RateLimiter::clear('weather:bmkg:upstream_rate_limit');
        parent::tearDown();
    }

    /**
     * Realistic BMKG Open Data JSON fixture mirroring `https://www.bmkg.go.id/publik/cuaca/{adm4}`.
     *
     * @return array<string, mixed>
     */
    protected function bmkgForecastFixture(
        string $adm4 = '33.02.23.2009',
        string $desa = 'Baseh',
        string $condition = 'Hujan Ringan',
        float $temp = 24.0,
    ): array {
        return [
            'lokasi' => [
                'adm1' => substr($adm4, 0, 2),
                'adm2' => substr($adm4, 0, 5),
                'adm3' => substr($adm4, 0, 8),
                'adm4' => $adm4,
                'provinsi' => 'Jawa Tengah',
                'kotkab' => 'Banyumas',
                'kecamatan' => 'Kedungbanteng',
                'desa' => $desa,
                'lon' => 109.1852789579,
                'lat' => -7.348696516,
                'timezone' => 'Asia/Jakarta',
            ],
            'data' => [
                [
                    'lokasi' => [
                        'adm4' => $adm4,
                        'desa' => $desa,
                        'timezone' => 'Asia/Jakarta',
                    ],
                    'cuaca' => [
                        [
                            [
                                'datetime' => '2026-12-15T05:00:00Z',
                                'utc_datetime' => '2026-12-15 05:00:00',
                                'local_datetime' => '2026-12-15 12:00:00',
                                't' => $temp,
                                'tcc' => 88,
                                'tp' => 1.4,
                                'weather' => 60,
                                'weather_desc' => $condition,
                                'weather_desc_en' => 'Light Rain',
                                'wd' => 'SW',
                                'ws' => 7.2,
                                'hu' => 84,
                                'vs_text' => '> 10 km',
                                'analysis_date' => '2026-12-15T00:00:00',
                            ],
                            [
                                'datetime' => '2026-12-15T11:00:00Z',
                                'utc_datetime' => '2026-12-15 11:00:00',
                                'local_datetime' => '2026-12-15 18:00:00',
                                't' => $temp - 3.0,
                                'tcc' => 92,
                                'tp' => 0.4,
                                'weather' => 3,
                                'weather_desc' => 'Berawan',
                                'weather_desc_en' => 'Mostly Cloudy',
                                'wd' => 'W',
                                'ws' => 5.0,
                                'hu' => 91,
                                'vs_text' => '> 8 km',
                                'analysis_date' => '2026-12-15T00:00:00',
                            ],
                        ],
                        [
                            [
                                'datetime' => '2026-12-16T05:00:00Z',
                                'utc_datetime' => '2026-12-16 05:00:00',
                                'local_datetime' => '2026-12-16 12:00:00',
                                't' => 28.5,
                                'tcc' => 45,
                                'tp' => 0.0,
                                'weather' => 1,
                                'weather_desc' => 'Cerah Berawan',
                                'weather_desc_en' => 'Partly Cloudy',
                                'wd' => 'NW',
                                'ws' => 6.4,
                                'hu' => 72,
                                'vs_text' => '> 10 km',
                                'analysis_date' => '2026-12-15T00:00:00',
                            ],
                        ],
                        [
                            [
                                'datetime' => '2026-12-17T05:00:00Z',
                                'utc_datetime' => '2026-12-17 05:00:00',
                                'local_datetime' => '2026-12-17 12:00:00',
                                't' => 26.0,
                                'tcc' => 80,
                                'tp' => 3.5,
                                'weather' => 61,
                                'weather_desc' => 'Hujan Sedang',
                                'weather_desc_en' => 'Moderate Rain',
                                'wd' => 'S',
                                'ws' => 10.1,
                                'hu' => 86,
                                'vs_text' => '7 km',
                                'analysis_date' => '2026-12-15T00:00:00',
                            ],
                        ],
                    ],
                ],
            ],
        ];
    }

    public function test_super_admin_manages_village_map_coordinates_independently_of_bmkg_weather(): void
    {
        $petaniRole = Role::where('name', 'petani')->firstOrFail();
        $petani = User::create([
            'name' => 'Petani Non Admin',
            'email' => 'petani.coords@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $petani->roles()->attach($petaniRole->id);
        $petaniToken = $petani->createToken('durian-farm-web')->plainTextToken;

        $village = Village::create([
            'name' => 'Desa Peta Mandiri',
            'reference_code' => '33.02.23.2004',
            'district' => 'Kedungbanteng',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
        ]);

        // 1. Petani is strictly forbidden from mutating Village coordinates
        $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->putJson("/api/v1/villages/{$village->id}/coordinates", [
                'latitude' => -7.35,
                'longitude' => 109.18,
            ])
            ->assertStatus(403);

        // 2. Partial & out-of-range coordinates are rejected (422)
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->putJson("/api/v1/villages/{$village->id}/coordinates", [
                'latitude' => -7.35,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['longitude']);

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->putJson("/api/v1/villages/{$village->id}/coordinates", [
                'latitude' => 95.0,
                'longitude' => 200.0,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['latitude', 'longitude']);

        // 3. Super Admin saves valid representative map coordinates and audit log records it
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->putJson("/api/v1/villages/{$village->id}/coordinates", [
                'latitude' => -7.3512345,
                'longitude' => 109.1823456,
                'coordinate_source' => 'Titik tengah kantor Desa',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.has_weather_coordinates', true)
            ->assertJsonPath('data.has_bmkg_code', true)
            ->assertJsonPath('data.reference_code', '33.02.23.2004')
            ->assertJsonPath('data.coordinate_source', 'Titik tengah kantor Desa');

        $audit = AuditLog::where('table_name', 'villages')
            ->where('record_id', $village->id)
            ->where('action', 'updated')
            ->latest('created_at')
            ->first();
        $this->assertNotNull($audit);
        $this->assertSame('Titik tengah kantor Desa', $audit->new_values['coordinate_source'] ?? null);

        // 4. Super Admin can delete map coordinates cleanly
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->deleteJson("/api/v1/villages/{$village->id}/coordinates")
            ->assertStatus(200)
            ->assertJsonPath('data.has_weather_coordinates', false)
            ->assertJsonPath('data.latitude', null)
            ->assertJsonPath('data.longitude', null);
    }

    public function test_bmkg_weather_uses_village_adm4_shares_cache_returns_3_day_forecast_and_hides_precision_coords_from_petani(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-15T05:15:00Z'));

        $secondGarden = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Kedua Baseh',
        ]);

        // Even if village has NO coordinates, BMKG weather still works using verified adm4 code!
        $this->village->update(['latitude' => null, 'longitude' => null, 'coordinate_source' => null]);

        $petaniRole = Role::where('name', 'petani')->firstOrFail();
        $petani = User::create([
            'name' => 'Petani Baseh',
            'email' => 'petani.baseh@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $petani->roles()->attach($petaniRole->id);
        $owner = Owner::create([
            'user_id' => $petani->id,
            'owner_type' => 'individual',
            'name' => 'Petani Baseh',
        ]);
        GardenOwner::create(['garden_id' => $this->garden->id, 'owner_id' => $owner->id]);
        GardenOwner::create(['garden_id' => $secondGarden->id, 'owner_id' => $owner->id]);
        $petaniToken = $petani->createToken('durian-farm-web')->plainTextToken;

        Http::fake([
            'https://www.bmkg.go.id/publik/cuaca/33.02.23.2009' => Http::response(
                $this->bmkgForecastFixture('33.02.23.2009', 'Baseh', 'Hujan Ringan', 24.0),
                200,
            ),
        ]);

        // 1. Petani requests latest forecast for Garden 1 -> calls BMKG using village.reference_code (adm4)
        $latest1 = $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->getJson("/api/v1/weather/latest?garden_id={$this->garden->id}&latitude=-1.0&longitude=100.0&adm4=31.71.03.1001");

        $latest1->assertStatus(200)
            ->assertJsonPath('data.source', BmkgWeatherProvider::SOURCE_NAME)
            ->assertJsonPath('data.attribution', BmkgWeatherProvider::ATTRIBUTION_TEXT)
            ->assertJsonPath('data.location_source', 'village_bmkg')
            ->assertJsonPath('data.location_label', WeatherService::VILLAGE_LOCATION_LABEL)
            ->assertJsonPath('data.is_realtime', false)
            ->assertJsonPath('data.village.id', $this->village->id)
            ->assertJsonPath('data.village.name', 'Baseh')
            ->assertJsonPath('data.village.reference_code', '33.02.23.2009')
            ->assertJsonPath('data.weather_condition', 'Hujan Ringan')
            ->assertJsonPath('data.temperature_c', 24)
            ->assertJsonPath('data.humidity_percent', 84)
            ->assertJsonPath('data.wind_direction', 'SW')
            ->assertJsonPath('data.cloud_cover_percent', 88)
            ->assertJsonPath('data.analysis_date', '2026-12-15T00:00:00.000000Z')
            ->assertJsonPath('data.local_datetime', '2026-12-15 12:00:00')
            ->assertJsonPath('data.cached', false);

        // Must NEVER expose GPS coordinates on weather payload
        $this->assertArrayNotHasKey('latitude', $latest1->json('data'));
        $this->assertArrayNotHasKey('longitude', $latest1->json('data'));

        // Ephemeral record never stores raw BMKG payload
        $stored = WeatherRecord::where('garden_id', $this->garden->id)->firstOrFail();
        $this->assertSame(BmkgWeatherProvider::SOURCE_NAME, $stored->source);
        $this->assertNull($stored->raw_data);

        // 2. Forecast 3 days for Garden 1 hits the SAME village BMKG cache (0 extra upstream calls!)
        $forecast1 = $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->getJson("/api/v1/weather/forecast?garden_id={$this->garden->id}&days=3");

        $forecast1->assertStatus(200)
            ->assertJsonPath('data.provider', BmkgWeatherProvider::SOURCE_NAME)
            ->assertJsonPath('data.attribution', BmkgWeatherProvider::ATTRIBUTION_TEXT)
            ->assertJsonPath('data.location_source', 'village_bmkg')
            ->assertJsonPath('data.location_label', WeatherService::VILLAGE_LOCATION_LABEL)
            ->assertJsonPath('data.is_realtime', false)
            ->assertJsonPath('data.cached', true)
            ->assertJsonCount(3, 'data.days')
            ->assertJsonPath('data.days.0.date', '2026-12-15')
            ->assertJsonPath('data.days.1.date', '2026-12-16')
            ->assertJsonPath('data.days.2.date', '2026-12-17');

        // 3. Garden 2 in the SAME Village shares the cached BMKG bundle (still only 1 upstream call total!)
        $latest2 = $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->getJson("/api/v1/weather/latest?garden_id={$secondGarden->id}");

        $latest2->assertStatus(200)
            ->assertJsonPath('data.cached', true)
            ->assertJsonPath('data.garden.id', $secondGarden->id)
            ->assertJsonPath('data.village.id', $this->village->id);

        // Exactly ONE upstream HTTP call to BMKG for 33.02.23.2009 (client's arbitrary adm4 & lat/lng ignored)
        Http::assertSentCount(1);
        Http::assertSent(fn (HttpClientRequest $req): bool => $req->url() === 'https://www.bmkg.go.id/publik/cuaca/33.02.23.2009');
        Http::assertNotSent(fn (HttpClientRequest $req): bool => str_contains($req->url(), 'googleapis.com') || str_contains($req->url(), '31.71.03.1001'));

        // 4. Village map coordinates remain hidden from Petani even when set later
        $this->village->update(['latitude' => -7.3486965, 'longitude' => 109.1852789]);
        $gardenDetail = $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->getJson("/api/v1/gardens/{$this->garden->id}");
        $gardenDetail->assertStatus(200);
        $this->assertArrayNotHasKey('latitude', $gardenDetail->json('data.block.village') ?? []);
        $this->assertArrayNotHasKey('longitude', $gardenDetail->json('data.block.village') ?? []);
    }

    public function test_missing_malformed_unknown_and_mismatched_bmkg_codes_fail_honestly_without_fallback(): void
    {
        // 1. Village without reference_code — even if village, garden, and monitoring area have coordinates!
        $villageNoCode = Village::create([
            'name' => 'Desa Tanpa Kode',
            'reference_code' => null,
            'district' => 'Cikidang',
            'regency' => 'Sukabumi',
            'province' => 'Jawa Barat',
            'latitude' => -6.917,
            'longitude' => 106.619,
        ]);
        $blockNoCode = Block::create(['village_id' => $villageNoCode->id, 'name' => 'Blok Tanpa Kode']);
        $gardenNoCode = Garden::create([
            'block_id' => $blockNoCode->id,
            'name' => 'Kebun Koordinat Tapi Tanpa Kode BMKG',
            'latitude' => -6.917,
            'longitude' => 106.619,
        ]);
        MonitoringArea::create([
            'garden_id' => $gardenNoCode->id,
            'name' => 'Area Sensor',
            'latitude' => -6.918,
            'longitude' => 106.620,
        ]);

        // 2. Village with malformed reference_code (not level-IV XX.XX.XX.XXXX)
        $villageBadFormat = Village::create([
            'name' => 'Desa Kode Salah Format',
            'reference_code' => '33.02',
            'district' => 'Kemranjen',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
        ]);
        $blockBadFormat = Block::create(['village_id' => $villageBadFormat->id, 'name' => 'Blok Format']);
        $gardenBadFormat = Garden::create(['block_id' => $blockBadFormat->id, 'name' => 'Kebun Format']);

        // 3. Village with valid format code that BMKG returns 404 for -> 422 weather_bmkg_code_not_found
        $villageUnknown = Village::create([
            'name' => 'Desa Tidak Dikenal BMKG',
            'reference_code' => '99.99.99.9999',
            'district' => 'Uji',
            'regency' => 'Uji',
            'province' => 'Uji',
        ]);
        $blockUnknown = Block::create(['village_id' => $villageUnknown->id, 'name' => 'Blok Unknown']);
        $gardenUnknown = Garden::create(['block_id' => $blockUnknown->id, 'name' => 'Kebun Unknown']);

        // 4. Village where BMKG returns mismatched lokasi.adm4 -> 422 weather_bmkg_code_mismatch
        $villageMismatch = Village::create([
            'name' => 'Desa Mismatch',
            'reference_code' => '33.02.23.2008',
            'district' => 'Kedungbanteng',
            'regency' => 'Kabupaten Banyumas',
            'province' => 'Jawa Tengah',
        ]);
        $blockMismatch = Block::create(['village_id' => $villageMismatch->id, 'name' => 'Blok Mismatch']);
        $gardenMismatch = Garden::create(['block_id' => $blockMismatch->id, 'name' => 'Kebun Mismatch']);

        Http::fake([
            'https://www.bmkg.go.id/publik/cuaca/99.99.99.9999' => Http::response(['message' => 'Not Found'], 404),
            'https://www.bmkg.go.id/publik/cuaca/33.02.23.2008' => Http::response(
                $this->bmkgForecastFixture('31.71.03.1001', 'Desa Salah'),
                200,
            ),
        ]);

        // Missing & malformed codes must never trigger ANY upstream HTTP call
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/weather/latest?garden_id={$gardenNoCode->id}")
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'weather_bmkg_code_missing');

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/weather/forecast?garden_id={$gardenBadFormat->id}")
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'weather_bmkg_code_missing');

        Http::assertNothingSent();

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/weather/latest?garden_id={$gardenUnknown->id}")
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'weather_bmkg_code_not_found');

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/weather/latest?garden_id={$gardenMismatch->id}")
            ->assertStatus(422)
            ->assertJsonPath('error_code', 'weather_bmkg_code_mismatch');
    }

    public function test_moving_garden_to_another_village_and_changing_reference_code_invalidates_stale_cache(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-15T05:15:00Z'));

        $villageB = Village::create([
            'name' => 'Alue Batee',
            'reference_code' => '11.05.07.2004',
            'district' => 'Arongan Lambalek',
            'regency' => 'Kabupaten Aceh Barat',
            'province' => 'Aceh',
        ]);
        $blockB = Block::create(['village_id' => $villageB->id, 'name' => 'Blok Aceh']);

        Http::fake([
            'https://www.bmkg.go.id/publik/cuaca/33.02.23.2009' => Http::response(
                $this->bmkgForecastFixture('33.02.23.2009', 'Baseh', 'Cerah', 30.0),
                200,
            ),
            'https://www.bmkg.go.id/publik/cuaca/11.05.07.2004' => Http::response(
                $this->bmkgForecastFixture('11.05.07.2004', 'Alue Batee', 'Hujan Lebat', 22.5),
                200,
            ),
            'https://www.bmkg.go.id/publik/cuaca/11.05.07.2002' => Http::response(
                $this->bmkgForecastFixture('11.05.07.2002', 'Alue Bagok', 'Berawan Tebal', 25.0),
                200,
            ),
        ]);

        // 1. Prime cache on Village A (Baseh)
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/weather/latest?garden_id={$this->garden->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.village.name', 'Baseh')
            ->assertJsonPath('data.weather_condition', 'Cerah');

        // 2. Move garden to Village B -> immediately queries 11.05.07.2004, no stale Village A cache
        $this->garden->update(['block_id' => $blockB->id]);

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/weather/latest?garden_id={$this->garden->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.village.name', 'Alue Batee')
            ->assertJsonPath('data.village.reference_code', '11.05.07.2004')
            ->assertJsonPath('data.weather_condition', 'Hujan Lebat')
            ->assertJsonPath('data.cached', false);

        // 3. Updating Village B's reference_code invalidates Village B cache immediately
        $villageB->update(['reference_code' => '11.05.07.2002']);

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/weather/latest?garden_id={$this->garden->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.village.reference_code', '11.05.07.2002')
            ->assertJsonPath('data.weather_condition', 'Berawan Tebal')
            ->assertJsonPath('data.cached', false);

        // 4. Changing map coordinates on Village B does NOT clear BMKG weather cache
        $villageB->update(['latitude' => 4.367145, 'longitude' => 95.971768]);

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/weather/latest?garden_id={$this->garden->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.cached', true);
    }

    public function test_bmkg_handles_empty_response_timeout_http_429_internal_rate_limit_and_scope_protection(): void
    {
        $petaniRole = Role::where('name', 'petani')->firstOrFail();
        $petani = User::create([
            'name' => 'Petani Terbatas',
            'email' => 'petani.scope@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $petani->roles()->attach($petaniRole->id);
        $owner = Owner::create([
            'user_id' => $petani->id,
            'owner_type' => 'individual',
            'name' => 'Petani Terbatas',
        ]);
        $ownGarden = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Milik Petani',
        ]);
        GardenOwner::create(['garden_id' => $ownGarden->id, 'owner_id' => $owner->id]);
        $petaniToken = $petani->createToken('durian-farm-web')->plainTextToken;

        // 1. Scope protection: Petani cannot read weather for another garden (403)
        $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->getJson("/api/v1/weather/latest?garden_id={$this->garden->id}")
            ->assertStatus(403);

        // 2..4. Empty BMKG response -> Timeout -> HTTP 429 in deterministic sequence
        $attempt = 0;
        Http::fake(function () use (&$attempt) {
            $attempt++;
            if ($attempt === 1) {
                return Http::response(['lokasi' => ['adm4' => '33.02.23.2009'], 'data' => []], 200);
            }
            if ($attempt === 2) {
                throw new ConnectionException('BMKG connection timed out');
            }

            return Http::response(['message' => 'Too Many Requests'], 429);
        });

        $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->getJson("/api/v1/weather/latest?garden_id={$ownGarden->id}")
            ->assertStatus(404)
            ->assertJsonPath('error_code', 'weather_unavailable');

        $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->getJson("/api/v1/weather/latest?garden_id={$ownGarden->id}&refresh=1")
            ->assertStatus(504)
            ->assertJsonPath('error_code', 'weather_timeout');

        $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->getJson("/api/v1/weather/latest?garden_id={$ownGarden->id}&refresh=1")
            ->assertStatus(429)
            ->assertJsonPath('error_code', 'weather_rate_limited');
        Http::assertNotSent(fn (HttpClientRequest $req): bool => str_contains($req->url(), 'googleapis.com') || str_contains($req->url(), 'open-meteo.com'));

        // 5. Internal conservative rate limiter below BMKG 60 req/min/IP blocks excess requests
        config(['durian.weather.bmkg.rate_limit_per_minute' => 1]);
        RateLimiter::clear('weather:bmkg:upstream_rate_limit');
        RateLimiter::hit('weather:bmkg:upstream_rate_limit', 60);

        $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->getJson("/api/v1/weather/latest?garden_id={$ownGarden->id}&refresh=1")
            ->assertStatus(429)
            ->assertJsonPath('error_code', 'weather_rate_limited');
    }

    public function test_prune_weather_removes_legacy_google_and_expired_bmkg_rows_and_preserves_domain_records(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-15T10:00:00Z'));

        // Legacy Google row (must be purged immediately!)
        $legacyGoogle = new WeatherRecord([
            'garden_id' => $this->garden->id,
            'recorded_at' => Carbon::now(),
            'temperature_c' => 29.0,
            'weather_condition' => 'Cerah',
            'source' => WeatherService::LEGACY_GOOGLE_SOURCE,
            'raw_data' => null,
        ]);
        $legacyGoogle->created_at = Carbon::now()->subMinutes(5);
        $legacyGoogle->save();

        // Expired BMKG row (> 360 min TTL)
        $expiredBmkg = new WeatherRecord([
            'garden_id' => $this->garden->id,
            'recorded_at' => Carbon::now()->subHours(8),
            'temperature_c' => 26.0,
            'weather_condition' => 'Berawan',
            'source' => BmkgWeatherProvider::SOURCE_NAME,
            'raw_data' => null,
        ]);
        $expiredBmkg->created_at = Carbon::now()->subMinutes(365);
        $expiredBmkg->save();

        // Non-provider manual/domain record (must be preserved!)
        $manualRecord = new WeatherRecord([
            'garden_id' => $this->garden->id,
            'recorded_at' => Carbon::now()->subDays(2),
            'temperature_c' => 27.5,
            'weather_condition' => 'Catatan Lapangan',
            'source' => 'manual',
            'raw_data' => null,
        ]);
        $manualRecord->created_at = Carbon::now()->subDays(2);
        $manualRecord->save();

        Artisan::call('durian:prune-weather');

        $this->assertSame(0, WeatherRecord::where('source', WeatherService::LEGACY_GOOGLE_SOURCE)->count());
        $this->assertSame(0, WeatherRecord::where('source', BmkgWeatherProvider::SOURCE_NAME)->count());
        $this->assertSame(1, WeatherRecord::where('source', 'manual')->count());

        // Queued fetch dispatches job properly
        Queue::fake();
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/weather/fetch', ['queue' => true])
            ->assertStatus(202);
        Queue::assertPushed(FetchGardenWeatherJob::class);
    }

    public function test_can_manage_monitoring_areas_iot_devices_and_ingest_authenticated_telemetry(): void
    {
        config(['durian.iot.ingest_key' => 'secret-iot-key-2026']);

        $areaResp = $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/monitoring-areas', [
                'garden_id' => $this->garden->id,
                'name' => 'Zona Sensor Utara',
                'latitude' => -6.917,
                'longitude' => 107.619,
            ]);
        $areaResp->assertStatus(201);
        $areaId = $areaResp->json('data.id');

        $deviceResp = $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/iot-devices', [
                'monitoring_area_id' => $areaId,
                'device_code' => 'SENS-DURIAN-01',
                'device_name' => 'Sensor Tanah & Iklim #1',
                'device_type' => 'soil_weather_combo',
                'manufacturer' => 'AgriSense',
            ]);
        $deviceResp->assertStatus(201)->assertJsonPath('data.status', 'active');
        $deviceId = $deviceResp->json('data.id');

        $this->withHeader('X-IoT-Ingest-Key', 'wrong-key')
            ->postJson('/api/v1/iot/telemetry', [
                'device_code' => 'SENS-DURIAN-01',
                'temperature_c' => 27.5,
            ])
            ->assertStatus(401);

        $this->withHeader('X-IoT-Ingest-Key', 'secret-iot-key-2026')
            ->postJson('/api/v1/iot/telemetry', [
                'device_code' => 'SENS-DURIAN-01',
                'temperature_c' => 27.5,
                'humidity_percent' => 81.2,
                'soil_moisture_percent' => 48.5,
                'battery_percent' => 94.0,
                'additional_data' => ['rssi' => -65],
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.device_id', $deviceId);

        $this->assertNotNull(IotDevice::findOrFail($deviceId)->last_seen_at);

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/iot-devices/{$deviceId}/telemetry")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data.items');

        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->deleteJson("/api/v1/monitoring-areas/{$areaId}")
            ->assertStatus(422);
    }
}

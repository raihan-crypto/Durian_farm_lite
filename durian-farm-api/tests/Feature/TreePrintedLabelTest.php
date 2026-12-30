<?php

namespace Tests\Feature;

use App\Models\Block;
use App\Models\DurianVariety;
use App\Models\Farmer;
use App\Models\Garden;
use App\Models\GardenFarmer;
use App\Models\Role;
use App\Models\Tree;
use App\Models\User;
use App\Models\Village;
use App\Services\TreeIdentityNumberService;
use Database\Seeders\RbacSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class TreePrintedLabelTest extends TestCase
{
    use RefreshDatabase;

    protected User $adminUser;

    protected string $adminToken;

    protected Village $village;

    protected Block $block;

    protected DurianVariety $varietyMk;

    protected DurianVariety $varietyBw;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RbacSeeder::class);

        $superAdminRole = Role::where('name', 'super_admin')->firstOrFail();
        $this->adminUser = User::create([
            'name' => 'Admin Label',
            'email' => 'admin.label@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $this->adminUser->roles()->attach($superAdminRole->id);
        $this->adminToken = $this->adminUser->createToken('admin-label-token')->plainTextToken;

        $this->village = Village::create([
            'name' => 'Desa Label',
            'district' => 'Kemranjen',
            'regency' => 'Banyumas',
            'province' => 'Jawa Tengah',
            'village_code' => '06.05',
        ]);
        $this->block = Block::where('village_id', $this->village->id)->first()
            ?? Block::create([
                'village_id' => $this->village->id,
                'name' => 'Blok Label',
                'approval_status' => 'approved',
            ]);
        $this->varietyMk = DurianVariety::create([
            'code' => 'MK',
            'name' => 'Musang King',
            'is_active' => true,
        ]);
        $this->varietyBw = DurianVariety::create([
            'code' => 'BW',
            'name' => 'Bawor',
            'is_active' => true,
        ]);
    }

    public function test_garden_label_code_encoding_and_formatting(): void
    {
        $this->assertSame('A', TreeIdentityNumberService::encodeGardenLabelCode(1));
        $this->assertSame('B', TreeIdentityNumberService::encodeGardenLabelCode(2));
        $this->assertSame('Z', TreeIdentityNumberService::encodeGardenLabelCode(26));
        $this->assertSame('AA', TreeIdentityNumberService::encodeGardenLabelCode(27));
        $this->assertSame('AZ', TreeIdentityNumberService::encodeGardenLabelCode(52));
        $this->assertSame('BA', TreeIdentityNumberService::encodeGardenLabelCode(53));

        $this->assertSame('V55', TreeIdentityNumberService::formatPrintLabelCode('V', 55));
        $this->assertSame('VV55', TreeIdentityNumberService::formatPrintLabelCode('vv', 55));
        $this->assertSame('VVV55', TreeIdentityNumberService::formatPrintLabelCode('vvv', 55));
        $this->assertSame('P07', TreeIdentityNumberService::formatPrintLabelCode('p', 7));
        $this->assertSame('A01', TreeIdentityNumberService::formatPrintLabelCode('A', 1));
        $this->assertSame('B99', TreeIdentityNumberService::formatPrintLabelCode('B', 99));
        $this->assertNull(TreeIdentityNumberService::formatPrintLabelCode('B', 100));
        $this->assertNull(TreeIdentityNumberService::formatPrintLabelCode('ABCD', 1));
        $this->assertNull(TreeIdentityNumberService::formatPrintLabelCode(null, 1));
        $this->assertNull(TreeIdentityNumberService::formatPrintLabelCode('', 1));
        $this->assertNull(TreeIdentityNumberService::formatPrintLabelCode('A', null));
        $this->assertNull(TreeIdentityNumberService::formatPrintLabelCode('A', 0));
    }

    public function test_short_label_code_sequence_non_reuse_and_move_without_changing_qr_token(): void
    {
        // Garden A (even works with block_id = null) and Garden B
        $gardenA = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Pertama',
            'status' => 'active',
        ]);
        $gardenB = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Kedua',
            'status' => 'active',
        ]);
        $lightGarden = Garden::create([
            'block_id' => null,
            'name' => 'Kebun Ringan Tanpa Blok',
            'status' => 'active',
        ]);

        $this->assertSame('A', $gardenA->label_code);
        $this->assertSame('B', $gardenB->label_code);
        $this->assertSame('C', $lightGarden->label_code);

        // 1. Create two trees in Garden A -> A01, A02
        $resA1 = $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/trees', [
                'garden_id' => $gardenA->id,
                'variety_id' => $this->varietyMk->id,
                'planted_at' => '2021-01-10',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.garden_tree_sequence', 1)
            ->assertJsonPath('data.print_label_code', 'A01');

        $treeA1Id = $resA1->json('data.id');
        $qrTokenA1 = $resA1->json('data.qr_code.public_token');
        $this->assertNotEmpty($qrTokenA1);

        // 2. Soft-delete A01 and create next tree in Garden A -> MUST be A02 (never reuse A01)
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->deleteJson("/api/v1/trees/{$treeA1Id}")
            ->assertStatus(200);

        $resA2 = $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/trees', [
                'garden_id' => $gardenA->id,
                'variety_id' => $this->varietyMk->id,
                'planting_age_months' => 36,
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.garden_tree_sequence', 2)
            ->assertJsonPath('data.print_label_code', 'A02');

        $treeA2Id = $resA2->json('data.id');
        $qrTokenA2 = $resA2->json('data.qr_code.public_token');

        // 3. Create first tree in Garden B -> B01
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/trees', [
                'garden_id' => $gardenB->id,
                'variety_id' => $this->varietyMk->id,
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.print_label_code', 'B01');

        // 4. Updating variety and planting age does NOT change print_label_code or QR token
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->putJson("/api/v1/trees/{$treeA2Id}", [
                'garden_id' => $gardenA->id,
                'variety_id' => $this->varietyBw->id,
                'planting_age_months' => 48,
                'tree_name' => 'Pohon Uji Ganti Varietas',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.print_label_code', 'A02')
            ->assertJsonPath('data.qr_code.public_token', $qrTokenA2);

        // 5. Moving tree A02 into Garden B allocates B02 (no collision with B01), preserves ID & QR token
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->putJson("/api/v1/trees/{$treeA2Id}", [
                'garden_id' => $gardenB->id,
                'variety_id' => $this->varietyBw->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.id', $treeA2Id)
            ->assertJsonPath('data.garden_tree_sequence', 2)
            ->assertJsonPath('data.print_label_code', 'B02')
            ->assertJsonPath('data.qr_code.public_token', $qrTokenA2);

        // 6. Creating another tree in Garden A still does NOT reuse 02 -> gets A03
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/trees', [
                'garden_id' => $gardenA->id,
                'variety_id' => $this->varietyMk->id,
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.print_label_code', 'A03');

        // 7. Single QR endpoint returns updated print_label_code while keeping the original token valid
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->getJson("/api/v1/trees/{$treeA2Id}/qr-code?include_svg=1")
            ->assertStatus(200)
            ->assertJsonPath('data.public_token', $qrTokenA2)
            ->assertJsonPath('data.print_label_code', 'B02');

        $this->getJson("/api/v1/public/trees/{$qrTokenA2}")
            ->assertStatus(200)
            ->assertJsonPath('data.garden.name', 'Kebun Kedua');
    }

    public function test_batch_qr_endpoint_returns_print_label_code_for_admin_and_scoped_petani(): void
    {
        $gardenA = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Petani A',
            'status' => 'active',
        ]);
        $gardenB = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Lain B',
            'status' => 'active',
        ]);

        $treeA1 = Tree::create([
            'garden_id' => $gardenA->id,
            'variety_id' => $this->varietyMk->id,
            'status' => 'active',
        ]);
        $treeA2 = Tree::create([
            'garden_id' => $gardenA->id,
            'variety_id' => $this->varietyBw->id,
            'status' => 'active',
        ]);
        Tree::create([
            'garden_id' => $gardenB->id,
            'variety_id' => $this->varietyMk->id,
            'status' => 'active',
        ]);

        $petaniRole = Role::where('name', 'petani')->firstOrFail();
        $petaniUser = User::create([
            'name' => 'Petani Label',
            'email' => 'petani.label@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $petaniUser->roles()->attach($petaniRole->id);
        $farmer = Farmer::create([
            'user_id' => $petaniUser->id,
            'name' => 'Petani Label',
            'is_active' => true,
        ]);
        GardenFarmer::create([
            'garden_id' => $gardenA->id,
            'farmer_id' => $farmer->id,
            'is_active' => true,
        ]);
        $petaniToken = $petaniUser->createToken('petani-label-token')->plainTextToken;

        // Petani printing scoped Garden A gets ordered A01, A02 with inline SVG
        $petaniBatch = $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->postJson('/api/v1/trees/qr-codes/batch', [
                'mode' => 'ensure',
                'garden_id' => $gardenA->id,
                'include_svg' => true,
            ])
            ->assertStatus(200)
            ->assertJsonCount(2, 'data.items')
            ->assertJsonPath('data.items.0.tree_id', $treeA1->id)
            ->assertJsonPath('data.items.0.print_label_code', 'A01')
            ->assertJsonPath('data.items.1.tree_id', $treeA2->id)
            ->assertJsonPath('data.items.1.print_label_code', 'A02');

        $this->assertStringContainsString('<svg', (string) $petaniBatch->json('data.items.0.svg'));

        // Petani remains blocked on unscoped Garden B
        $this->withHeader('Authorization', 'Bearer '.$petaniToken)
            ->postJson('/api/v1/trees/qr-codes/batch', [
                'mode' => 'ensure',
                'garden_id' => $gardenB->id,
                'include_svg' => true,
            ])
            ->assertStatus(403);

        // Super Admin can print across both gardens with distinct short codes
        auth('sanctum')->forgetUser();
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/trees/qr-codes/batch', [
                'mode' => 'ensure',
                'include_svg' => true,
            ])
            ->assertStatus(200)
            ->assertJsonCount(3, 'data.items');
    }

    public function test_personal_garden_label_prefix_allows_duplicates_across_gardens_and_preserves_tree_identity_and_qr(): void
    {
        $petaniRole = Role::where('name', 'petani')->firstOrFail();

        $user1 = User::create([
            'name' => 'Petani Satu',
            'email' => 'petani1.prefix@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $user1->roles()->attach($petaniRole->id);
        $owner1 = \App\Models\Owner::create([
            'user_id' => $user1->id,
            'owner_type' => 'individual',
            'name' => 'Petani Satu',
        ]);
        $token1 = $user1->createToken('p1')->plainTextToken;

        $user2 = User::create([
            'name' => 'Petani Dua',
            'email' => 'petani2.prefix@durianfarm.test',
            'password' => Hash::make('password123'),
            'is_active' => true,
        ]);
        $user2->roles()->attach($petaniRole->id);
        $owner2 = \App\Models\Owner::create([
            'user_id' => $user2->id,
            'owner_type' => 'individual',
            'name' => 'Petani Dua',
        ]);
        $token2 = $user2->createToken('p2')->plainTextToken;

        $garden1 = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Petani Satu',
            'label_code' => 'X',
            'area_m2' => 2500,
            'status' => 'active',
        ]);
        \App\Models\GardenOwner::create([
            'garden_id' => $garden1->id,
            'owner_id' => $owner1->id,
            'ownership_percentage' => 100,
        ]);

        $garden2 = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Petani Dua',
            'label_code' => 'Z',
            'area_m2' => 3000,
            'status' => 'active',
        ]);
        \App\Models\GardenOwner::create([
            'garden_id' => $garden2->id,
            'owner_id' => $owner2->id,
            'ownership_percentage' => 100,
        ]);

        $tree1 = Tree::create([
            'garden_id' => $garden1->id,
            'variety_id' => $this->varietyMk->id,
            'status' => 'active',
        ]);
        $tree2 = Tree::create([
            'garden_id' => $garden2->id,
            'variety_id' => $this->varietyMk->id,
            'status' => 'active',
        ]);

        $qrService = app(\App\Services\TreeQrCodeService::class);
        $qr1 = $qrService->ensureForTree($tree1);
        $qr2 = $qrService->ensureForTree($tree2);

        $origIdentity1 = $tree1->tree_identity_number;
        $origToken1 = $qr1->public_token;

        // Invalid prefixes (>3 chars or non-letters) rejected
        $this->withHeader('Authorization', 'Bearer '.$token1)
            ->putJson("/api/v1/gardens/{$garden1->id}", [
                'name' => $garden1->name,
                'block_id' => $this->block->id,
                'area_m2' => 2500,
                'label_code' => 'A-12',
            ])
            ->assertStatus(422);

        $this->withHeader('Authorization', 'Bearer '.$token1)
            ->putJson("/api/v1/gardens/{$garden1->id}", [
                'name' => $garden1->name,
                'block_id' => $this->block->id,
                'area_m2' => 2500,
                'label_code' => 'ABCD',
            ])
            ->assertStatus(422);

        // Both Petani Satu and Petani Dua can set the SAME personal 1-3 letter prefix "VVV"
        $this->withHeader('Authorization', 'Bearer '.$token1)
            ->putJson("/api/v1/gardens/{$garden1->id}", [
                'name' => $garden1->name,
                'block_id' => $this->block->id,
                'area_m2' => 2500,
                'label_code' => 'vvv',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.label_code', 'VVV');

        auth('sanctum')->forgetUser();
        $this->withHeader('Authorization', 'Bearer '.$token2)
            ->putJson("/api/v1/gardens/{$garden2->id}", [
                'name' => $garden2->name,
                'block_id' => $this->block->id,
                'area_m2' => 3000,
                'label_code' => 'VVV',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.label_code', 'VVV');

        $tree1->refresh();
        $tree2->refresh();
        $this->assertSame('VVV01', $tree1->printLabelCode());
        $this->assertSame('VVV01', $tree2->printLabelCode());
        $this->assertNotSame($tree1->id, $tree2->id);
        $this->assertSame($origIdentity1, $tree1->tree_identity_number);
        $this->assertSame($origToken1, $qr1->fresh()->public_token);

        // Sequence > 99 does not crash tree creation/sync, and omits print_label_code rather than emitting a 3rd digit
        \Illuminate\Support\Facades\DB::table('code_sequences')->updateOrInsert(
            ['scope_key' => 'tree_in_garden:'.$garden1->id],
            ['last_number' => 99, 'updated_at' => now()]
        );
        auth('sanctum')->forgetUser();
        $this->withHeader('Authorization', 'Bearer '.$this->adminToken)
            ->postJson('/api/v1/trees', [
                'garden_id' => $garden1->id,
                'variety_id' => $this->varietyMk->id,
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.garden_tree_sequence', 100)
            ->assertJsonPath('data.print_label_code', null);

        // Old QR tokens still resolve cleanly to their respective distinct trees
        $this->getJson("/api/v1/public/trees/{$qr1->public_token}")
            ->assertStatus(200)
            ->assertJsonPath('data.garden.name', 'Kebun Petani Satu');
        $this->getJson("/api/v1/public/trees/{$qr2->public_token}")
            ->assertStatus(200)
            ->assertJsonPath('data.garden.name', 'Kebun Petani Dua');
    }

    public function test_qr_render_uses_high_ecc_and_at_least_four_modules_quiet_zone(): void
    {
        $garden = Garden::create([
            'block_id' => $this->block->id,
            'name' => 'Kebun Uji QR',
            'status' => 'active',
        ]);
        $tree = Tree::create([
            'garden_id' => $garden->id,
            'variety_id' => $this->varietyMk->id,
            'status' => 'active',
        ]);

        $qrService = app(\App\Services\TreeQrCodeService::class);
        $qrCode = $qrService->ensureForTree($tree);
        $svgResult = $qrService->render($qrCode, 'svg', 300);
        $matrix = $svgResult->getMatrix();

        $this->assertGreaterThanOrEqual(4 * $matrix->getBlockSize(), $matrix->getMarginLeft());
        $this->assertGreaterThanOrEqual(4 * $matrix->getBlockSize(), $matrix->getMarginRight());
        $this->assertGreaterThanOrEqual(0.90, \App\Services\TreeQrCodeService::MODULE_FILL_RATIO);
        $this->assertLessThanOrEqual(0.94, \App\Services\TreeQrCodeService::MODULE_FILL_RATIO);
        $this->assertGreaterThanOrEqual(0.15, \App\Services\TreeQrCodeService::MODULE_CORNER_RADIUS_RATIO);
        $this->assertLessThanOrEqual(0.25, \App\Services\TreeQrCodeService::MODULE_CORNER_RADIUS_RATIO);
        $svg = $svgResult->getString();
        $this->assertStringContainsString('<svg', $svg);
        $this->assertSame(2, substr_count($svg, '<path '));
        $this->assertStringContainsString('A', $svg);
        $this->assertStringContainsString('<rect', $svg);
        $this->assertStringContainsString('<image', $svg);
        $this->assertStringContainsString('data:image/png;base64,', $svg);

        $this->assertSame(1, preg_match('/<image[^>]*width="(\d+)"[^>]*height="(\d+)"/', $svg, $matches));
        $logoW = (int) $matches[1];
        $logoH = (int) $matches[2];
        $maxWidthAllowed = (int) ceil($matrix->getInnerSize() * 0.15);
        $maxHeightAllowed = (int) ceil($matrix->getInnerSize() * 0.22);
        $this->assertGreaterThanOrEqual((int) floor($matrix->getInnerSize() * 0.12), $logoW);
        $this->assertLessThanOrEqual($maxWidthAllowed, $logoW);
        $this->assertLessThanOrEqual($maxHeightAllowed, $logoH);

        $pngResult = $qrService->render($qrCode, 'png', 300);
        $this->assertSame('image/png', $pngResult->getMimeType());
        $pngIm = @imagecreatefromstring($pngResult->getString());
        $this->assertNotFalse($pngIm);
        $cornerRgba = imagecolorsforindex($pngIm, imagecolorat($pngIm, 0, 0));
        $this->assertSame(0, $cornerRgba['alpha']);
        $this->assertGreaterThanOrEqual(245, $cornerRgba['red']);
        $this->assertGreaterThanOrEqual(245, $cornerRgba['green']);
        $this->assertGreaterThanOrEqual(245, $cornerRgba['blue']);

        // Center region behind logo must be opaque white with the red Telkom University mark rendered
        $centerX = intdiv(imagesx($pngIm), 2);
        $centerY = intdiv(imagesy($pngIm), 2);
        $centerRgba = imagecolorsforindex($pngIm, imagecolorat($pngIm, $centerX, $centerY));
        $this->assertSame(0, $centerRgba['alpha']);
        $this->assertGreaterThanOrEqual(245, $centerRgba['red']);
        $this->assertGreaterThanOrEqual(245, $centerRgba['green']);
        $this->assertGreaterThanOrEqual(245, $centerRgba['blue']);

        $foundRedLogoPixel = false;
        for ($y = $centerY - 25; $y <= $centerY + 25 && ! $foundRedLogoPixel; $y++) {
            for ($x = $centerX - 25; $x <= $centerX + 25; $x++) {
                $px = imagecolorsforindex($pngIm, imagecolorat($pngIm, $x, $y));
                if ($px['red'] >= 150 && $px['green'] <= 80 && $px['blue'] <= 80) {
                    $foundRedLogoPixel = true;
                    break;
                }
            }
        }
        $this->assertTrue($foundRedLogoPixel, 'Expected Telkom University red glyph pixels in center of QR PNG.');
        imagedestroy($pngIm);
    }
}

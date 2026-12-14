<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('harvest_sales')) {
            Schema::create('harvest_sales', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('garden_id');
                $table->date('sale_date');
                $table->enum('status', ['draft', 'confirmed', 'void'])->default('confirmed');
                $table->string('reference_no', 80)->nullable();
                $table->string('buyer_name', 150)->nullable();
                $table->text('notes')->nullable();
                $table->decimal('total_gross_idr', 15, 2)->default(0);
                $table->uuid('recorded_by')->nullable();
                $table->timestamp('confirmed_at')->nullable();
                $table->timestamp('voided_at')->nullable();
                $table->timestamps();
                $table->softDeletes();

                $table->foreign('garden_id')->references('id')->on('gardens')->cascadeOnDelete();
                $table->foreign('recorded_by')->references('id')->on('users')->nullOnDelete();
                $table->index(['garden_id', 'status', 'sale_date'], 'idx_harvest_sales_garden_status_date');
            });
        }

        if (! Schema::hasTable('harvest_sale_items')) {
            Schema::create('harvest_sale_items', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('sale_id');
                $table->uuid('harvest_record_id');
                $table->uuid('harvest_detail_id')->nullable();
                $table->uuid('tree_id');
                $table->enum('unit', ['kg', 'buah']);
                $table->decimal('quantity_sold', 12, 3);
                $table->decimal('unit_price_idr', 15, 2);
                $table->decimal('line_total_idr', 15, 2);
                $table->timestamps();

                $table->foreign('sale_id')->references('id')->on('harvest_sales')->cascadeOnDelete();
                $table->foreign('harvest_record_id')->references('id')->on('harvest_records')->restrictOnDelete();
                $table->foreign('harvest_detail_id')->references('id')->on('harvest_details')->restrictOnDelete();
                $table->foreign('tree_id')->references('id')->on('trees')->restrictOnDelete();
                $table->index(['harvest_record_id', 'unit'], 'idx_sale_items_record_unit');
                $table->index(['harvest_detail_id', 'unit'], 'idx_sale_items_detail_unit');
            });
        }

        // Seed least-privilege sales permissions for super_admin, admin, and petani
        $now = now();
        $salesPerms = [
            'sales.view' => 'Melihat transaksi penjualan dan ringkasan revenue bruto',
            'sales.record' => 'Mencatat transaksi penjualan hasil panen',
            'sales.manage' => 'Mengelola dan membatalkan transaksi penjualan',
        ];

        $permIds = [];
        foreach ($salesPerms as $name => $desc) {
            $existing = DB::table('permissions')->where('name', $name)->first();
            if ($existing) {
                $permIds[$name] = $existing->id;
            } else {
                $id = (string) Str::uuid();
                DB::table('permissions')->insert([
                    'id' => $id,
                    'name' => $name,
                    'description' => $desc,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                $permIds[$name] = $id;
            }
        }

        $roles = DB::table('roles')
            ->whereIn('name', ['super_admin', 'admin', 'petani'])
            ->pluck('id', 'name');

        foreach ($roles as $roleId) {
            foreach ($permIds as $permId) {
                DB::table('role_permissions')->insertOrIgnore([
                    'role_id' => $roleId,
                    'permission_id' => $permId,
                ]);
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('harvest_sale_items');
        Schema::dropIfExists('harvest_sales');

        $permIds = DB::table('permissions')
            ->whereIn('name', ['sales.view', 'sales.record', 'sales.manage'])
            ->pluck('id');
        if ($permIds->isNotEmpty()) {
            DB::table('role_permissions')->whereIn('permission_id', $permIds)->delete();
            DB::table('permissions')->whereIn('id', $permIds)->delete();
        }
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('care_activities')) {
            Schema::create('care_activities', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->string('activity_type', 30)->index();
                $table->uuid('garden_id')->index();
                $table->uuid('tree_id')->nullable()->index();
                $table->dateTime('activity_date')->index();
                $table->string('method', 100)->nullable();
                $table->decimal('amount', 12, 3)->nullable();
                $table->string('unit', 30)->nullable();
                $table->text('dosage_notes')->nullable();
                $table->text('notes')->nullable();
                $table->uuid('recorded_by')->nullable()->index();
                $table->timestamps();
                $table->softDeletes();

                $table->index(['garden_id', 'activity_type', 'activity_date'], 'idx_care_garden_type_date');
                $table->foreign('garden_id')->references('id')->on('gardens')->restrictOnDelete();
                $table->foreign('tree_id')->references('id')->on('trees')->nullOnDelete();
                $table->foreign('recorded_by')->references('id')->on('users')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('care_activity_items')) {
            Schema::create('care_activity_items', function (Blueprint $table) {
                $table->uuid('id')->primary();
                $table->uuid('care_activity_id')->index();
                $table->uuid('product_id')->index();
                $table->decimal('quantity', 12, 3);
                $table->string('unit', 30)->nullable();
                $table->text('notes')->nullable();
                $table->timestamps();

                $table->foreign('care_activity_id')->references('id')->on('care_activities')->cascadeOnDelete();
                $table->foreign('product_id')->references('id')->on('agricultural_products')->restrictOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('care_activity_items');
        Schema::dropIfExists('care_activities');
    }
};

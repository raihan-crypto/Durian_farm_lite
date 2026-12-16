import '../core/app_theme.dart';
import '../../data/models/models.dart';
import 'package:material_ui/material_ui.dart';

String? formatValidAreaM2(double? areaM2) {
  if (areaM2 == null || areaM2.isNaN || !areaM2.isFinite || areaM2 <= 0) {
    return null;
  }
  final hasFraction = (areaM2 - areaM2.roundToDouble()).abs() > 0.01;
  final raw = hasFraction ? areaM2.toStringAsFixed(2) : areaM2.round().toString();
  final parts = raw.split('.');
  final intPart = parts[0].replaceAllMapped(
    RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'),
    (m) => '${m[1]}.',
  );
  if (parts.length > 1) {
    return '$intPart,${parts[1]} m²';
  }
  return '$intPart m²';
}

String? formatPlantingAge(String? plantedAt, {DateTime? now}) {
  if (plantedAt == null || plantedAt.trim().isEmpty) return null;
  final parsed = DateTime.tryParse(plantedAt.trim());
  if (parsed == null) return null;

  final today = now ?? DateTime.now();
  final totalMonths =
      (today.year - parsed.year) * 12 + (today.month - parsed.month);
  if (totalMonths < 0) return 'Belum ditanam';
  if (totalMonths == 0) return 'Baru tanam (< 1 bulan)';
  final years = totalMonths ~/ 12;
  final months = totalMonths % 12;
  if (years > 0 && months > 0) return '$years thn $months bln';
  if (years > 0) return '$years tahun';
  return '$months bulan';
}

String formatIndonesianDateShort(String? iso) {
  if (iso == null || iso.trim().isEmpty) return 'Belum tercatat';
  final parsed = DateTime.tryParse(iso.trim());
  if (parsed == null) return iso;
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  final d = parsed.day.toString().padLeft(2, '0');
  final m = months[parsed.month - 1];
  return '$d $m ${parsed.year}';
}

String formatTreeStatusLabel(String status) {
  return switch (status.toLowerCase()) {
    'active' => 'Aktif',
    'maintenance' => 'Perawatan',
    'sick' => 'Sakit',
    'harvest' => 'Panen',
    'inactive' => 'Nonaktif',
    'dead' => 'Mati',
    _ => status,
  };
}

Color treeStatusForeground(BuildContext context, String status) {
  final semantic = context.semanticColors;
  final scheme = Theme.of(context).colorScheme;
  return switch (status.toLowerCase()) {
    'active' || 'harvest' => semantic.onSuccessContainer,
    'maintenance' => semantic.onWarningContainer,
    'sick' || 'dead' => scheme.onErrorContainer,
    _ => scheme.onSurfaceVariant,
  };
}

Color treeStatusBackground(BuildContext context, String status) {
  final semantic = context.semanticColors;
  final scheme = Theme.of(context).colorScheme;
  return switch (status.toLowerCase()) {
    'active' || 'harvest' => semantic.successContainer,
    'maintenance' => semantic.warningContainer,
    'sick' || 'dead' => scheme.errorContainer,
    _ => scheme.surfaceContainerHighest,
  };
}

IconData treeStatusIcon(String status) {
  return switch (status.toLowerCase()) {
    'active' => Icons.check_circle_outline,
    'maintenance' => Icons.build_circle_outlined,
    'sick' || 'dead' => Icons.warning_amber_rounded,
    'harvest' => Icons.agriculture_outlined,
    _ => Icons.pause_circle_outline,
  };
}

String formatSyncEntityLabel(String entityType) {
  return switch (entityType) {
    'tree_measurement' => 'Pengukuran Pohon',
    'watering' => 'Penyiraman',
    'fertilization' => 'Pemupukan',
    'pruning' => 'Pruning',
    'spraying' => 'Penyemprotan',
    'flowering' => 'Pembungaan',
    'fruit_development' => 'Perkembangan Buah',
    'harvest_record' => 'Catatan Panen',
    _ => entityType,
  };
}

String formatSyncStatusLabel(LocalSyncStatus status) {
  return switch (status) {
    LocalSyncStatus.pending => 'Menunggu sinkronisasi',
    LocalSyncStatus.syncing => 'Menyinkronkan',
    LocalSyncStatus.synced => 'Tersinkron',
    LocalSyncStatus.failed => 'Gagal',
    LocalSyncStatus.conflict => 'Konflik',
  };
}

IconData syncStatusIcon(LocalSyncStatus status) {
  return switch (status) {
    LocalSyncStatus.pending => Icons.schedule,
    LocalSyncStatus.syncing => Icons.sync,
    LocalSyncStatus.synced => Icons.check_circle_outline,
    LocalSyncStatus.failed => Icons.error_outline,
    LocalSyncStatus.conflict => Icons.warning_amber_rounded,
  };
}

String formatPhotoQueueStatusLabel(LocalSyncStatus status) {
  return switch (status) {
    LocalSyncStatus.pending => 'Menunggu unggah foto',
    LocalSyncStatus.syncing => 'Mengunggah foto',
    LocalSyncStatus.synced => 'Foto terunggah',
    LocalSyncStatus.failed => 'Gagal unggah foto',
    LocalSyncStatus.conflict => 'Konflik unggah foto',
  };
}

import 'package:material_ui/material_ui.dart';
import '../../../data/models/models.dart';
import '../../core/app_theme.dart';
import '../../core/field_formatters.dart';
import '../dashboard/dashboard_view_model.dart';

class SyncQueueScreen extends StatefulWidget {
  const SyncQueueScreen({
    super.key,
    required this.viewModel,
    this.embedded = false,
  });

  final DashboardViewModel viewModel;
  final bool embedded;

  @override
  State<SyncQueueScreen> createState() => _SyncQueueScreenState();
}

class _SyncQueueScreenState extends State<SyncQueueScreen> {
  LocalSyncStatus? _statusFilter;

  (Color fg, Color bg) _statusPalette(
    BuildContext context,
    LocalSyncStatus status,
  ) {
    final semantic = context.semanticColors;
    final scheme = Theme.of(context).colorScheme;
    return switch (status) {
      LocalSyncStatus.synced => (semantic.onSuccessContainer, semantic.successContainer),
      LocalSyncStatus.pending => (semantic.onWarningContainer, semantic.warningContainer),
      LocalSyncStatus.syncing => (semantic.onInfoContainer, semantic.infoContainer),
      LocalSyncStatus.conflict => (semantic.warning, semantic.warningContainer),
      LocalSyncStatus.failed => (scheme.onErrorContainer, scheme.errorContainer),
    };
  }

  String _summarizePayload(SyncQueueItem item) {
    final p = item.payload;
    final parts = <String>[];
    final date = p['activity_date'] ??
        p['measured_at'] ??
        p['flowering_date'] ??
        p['observation_date'];
    if (date is String && date.isNotEmpty) {
      parts.add('Tanggal: ${formatIndonesianDateShort(date)}');
    }
    final notes = p['notes'];
    if (notes is String && notes.trim().isNotEmpty) {
      parts.add('Catatan: ${notes.trim()}');
    }
    if (parts.isEmpty) {
      return 'Dibuat: ${formatIndonesianDateShort(item.createdAt)}';
    }
    return parts.join(' · ');
  }

  String _fileBasename(String path) {
    final normalized = path.replaceAll('\\', '/');
    final idx = normalized.lastIndexOf('/');
    return idx >= 0 ? normalized.substring(idx + 1) : normalized;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final semantic = context.semanticColors;
    final viewModel = widget.viewModel;

    final filteredQueue = _statusFilter == null
        ? viewModel.queue
        : viewModel.queue.where((item) => item.status == _statusFilter).toList();

    final isErrorStatus = viewModel.hasLocalReadError ||
        viewModel.permissionDenied ||
        viewModel.syncState == DashboardSyncState.failed;

    final children = <Widget>[
      Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Antrean Kirim ke Server',
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: isErrorStatus
                          ? theme.colorScheme.errorContainer
                          : semantic.warningContainer,
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      '${viewModel.pendingCount} Menunggu',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: isErrorStatus
                            ? theme.colorScheme.onErrorContainer
                            : semantic.onWarningContainer,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                'Catatan di bawah tersimpan di HP dan siap dikirim ke server.',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 12),
              FilledButton.icon(
                onPressed: viewModel.isSyncing ? null : viewModel.syncNow,
                icon: const Icon(Icons.cloud_sync_outlined),
                label: Text(
                  viewModel.isSyncing
                      ? 'Menyinkronkan...'
                      : (viewModel.pendingCount > 0
                          ? 'Ulangi Kirim Semua'
                          : 'Sinkronkan Sekarang'),
                ),
              ),
            ],
          ),
        ),
      ),
      if (viewModel.statusMessage != null &&
          viewModel.statusMessage!.isNotEmpty) ...[
        const SizedBox(height: 12),
        Card(
          color: isErrorStatus
              ? theme.colorScheme.errorContainer
              : semantic.infoContainer,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Text(
              viewModel.statusMessage!,
              style: TextStyle(
                color: isErrorStatus
                    ? theme.colorScheme.onErrorContainer
                    : semantic.onInfoContainer,
              ),
            ),
          ),
        ),
      ],
      const SizedBox(height: 16),
      Text(
        'Antrean Aktivitas (${viewModel.hasLocalReadError && viewModel.queue.isEmpty ? "Belum terbaca" : viewModel.queue.length})',
        style: theme.textTheme.titleMedium?.copyWith(
          fontWeight: FontWeight.bold,
        ),
      ),
      const SizedBox(height: 8),
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: [
            ChoiceChip(
              materialTapTargetSize: MaterialTapTargetSize.padded,
              label: const Text('Semua'),
              selected: _statusFilter == null,
              onSelected: (_) => setState(() => _statusFilter = null),
            ),
            const SizedBox(width: 8),
            ChoiceChip(
              materialTapTargetSize: MaterialTapTargetSize.padded,
              label: const Text('Menunggu'),
              selected: _statusFilter == LocalSyncStatus.pending,
              onSelected: (_) =>
                  setState(() => _statusFilter = LocalSyncStatus.pending),
            ),
            const SizedBox(width: 8),
            ChoiceChip(
              materialTapTargetSize: MaterialTapTargetSize.padded,
              label: const Text('Tersinkron'),
              selected: _statusFilter == LocalSyncStatus.synced,
              onSelected: (_) =>
                  setState(() => _statusFilter = LocalSyncStatus.synced),
            ),
            const SizedBox(width: 8),
            ChoiceChip(
              materialTapTargetSize: MaterialTapTargetSize.padded,
              label: const Text('Gagal'),
              selected: _statusFilter == LocalSyncStatus.failed,
              onSelected: (_) =>
                  setState(() => _statusFilter = LocalSyncStatus.failed),
            ),
            const SizedBox(width: 8),
            ChoiceChip(
              materialTapTargetSize: MaterialTapTargetSize.padded,
              label: const Text('Konflik'),
              selected: _statusFilter == LocalSyncStatus.conflict,
              onSelected: (_) =>
                  setState(() => _statusFilter = LocalSyncStatus.conflict),
            ),
          ],
        ),
      ),
      const SizedBox(height: 10),
      if (viewModel.isInitialLoading)
        const Card(
          child: Padding(
            padding: EdgeInsets.all(16),
            child: Row(
              children: [
                SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
                SizedBox(width: 12),
                Expanded(child: Text('Memuat antrean lokal...')),
              ],
            ),
          ),
        )
      else if (viewModel.hasLocalReadError && viewModel.queue.isEmpty)
        Card(
          color: theme.colorScheme.errorContainer,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Gagal membaca antrean lokal dari penyimpanan perangkat.',
                  style: TextStyle(
                    fontWeight: FontWeight.w600,
                    color: theme.colorScheme.onErrorContainer,
                  ),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed:
                      viewModel.isLoading ? null : viewModel.refreshLocalData,
                  icon: const Icon(Icons.refresh),
                  label: const Text('Coba lagi'),
                ),
              ],
            ),
          ),
        )
      else if (filteredQueue.isEmpty)
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Text(
              viewModel.queue.isEmpty
                  ? 'Belum ada aktivitas lokal tercatat.'
                  : 'Tidak ada antrean dengan status ini.',
              style: TextStyle(color: theme.colorScheme.onSurfaceVariant),
            ),
          ),
        )
      else
        ...filteredQueue.map((item) {
          final (fg, bg) = _statusPalette(context, item.status);
          final label = formatSyncStatusLabel(item.status);
          final canRetry = item.status == LocalSyncStatus.failed ||
              item.status == LocalSyncStatus.pending;

          return Card(
            margin: const EdgeInsets.only(bottom: 8),
            child: ExpansionTile(
              leading: CircleAvatar(
                backgroundColor: bg,
                child: Icon(syncStatusIcon(item.status), color: fg, size: 20),
              ),
              title: Text(
                formatSyncEntityLabel(item.entityType),
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              subtitle: Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: bg,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        label,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: fg,
                        ),
                      ),
                    ),
                    Text(
                      formatIndonesianDateShort(item.createdAt),
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
              expandedCrossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _summarizePayload(item),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                if (item.errorMessage != null &&
                    item.errorMessage!.trim().isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: theme.colorScheme.errorContainer,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      item.errorMessage!,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onErrorContainer,
                      ),
                    ),
                  ),
                ],
                if (item.status == LocalSyncStatus.conflict) ...[
                  const SizedBox(height: 8),
                  Text(
                    'Konflik data terdeteksi dengan versi server. Periksa catatan atau hubungi admin sebelum mengirim ulang.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: semantic.warning,
                    ),
                  ),
                ],
                if (canRetry) ...[
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed:
                        viewModel.isSyncing ? null : viewModel.syncNow,
                    icon: const Icon(Icons.refresh, size: 18),
                    label: const Text('Coba Sinkronkan Lagi'),
                  ),
                ],
              ],
            ),
          );
        }),
      if (viewModel.photoQueue.isNotEmpty) ...[
        const SizedBox(height: 16),
        Text(
          'Antrean Foto (${viewModel.photoQueue.length})',
          style: theme.textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.bold,
          ),
        ),
        const SizedBox(height: 8),
        ...viewModel.photoQueue.map((photo) {
          final (fg, bg) = _statusPalette(context, photo.status);
          return Card(
            margin: const EdgeInsets.only(bottom: 8),
            child: ListTile(
              leading: CircleAvatar(
                backgroundColor: bg,
                child: Icon(Icons.photo_outlined, color: fg, size: 20),
              ),
              title: Text(formatSyncEntityLabel(photo.activityType)),
              subtitle: Text(
                photo.errorMessage != null && photo.errorMessage!.isNotEmpty
                    ? '${formatPhotoQueueStatusLabel(photo.status)} · ${photo.errorMessage}'
                    : '${formatPhotoQueueStatusLabel(photo.status)} · ${_fileBasename(photo.localFilePath)}',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          );
        }),
      ],
    ];

    if (widget.embedded) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      );
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: children,
    );
  }
}

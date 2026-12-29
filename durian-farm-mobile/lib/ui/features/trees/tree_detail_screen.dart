import 'package:material_ui/material_ui.dart';
import '../../../data/models/models.dart';
import '../../../data/repositories/offline_sync_repository.dart';
import '../../core/app_theme.dart';
import '../../core/field_formatters.dart';
import '../activities/activity_form_screen.dart';

class TreeDetailScreen extends StatefulWidget {
  const TreeDetailScreen({
    super.key,
    required this.tree,
    required this.syncRepository,
    required this.onActivityRecorded,
  });

  final LocalTree tree;
  final OfflineSyncRepository syncRepository;
  final VoidCallback onActivityRecorded;

  @override
  State<TreeDetailScreen> createState() => _TreeDetailScreenState();
}

class _TreeDetailScreenState extends State<TreeDetailScreen> {
  List<SyncQueueItem> _localTreeHistory = const [];
  bool _loadingHistory = true;

  @override
  void initState() {
    super.initState();
    _loadLocalHistory();
  }

  Future<void> _loadLocalHistory() async {
    try {
      final queue = await widget.syncRepository.getSyncQueue();
      final filtered = queue
          .where((item) => item.payload['tree_id'] == widget.tree.id)
          .toList();
      if (mounted) {
        setState(() {
          _localTreeHistory = filtered;
          _loadingHistory = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _loadingHistory = false);
      }
    }
  }

  Future<void> _openForm(BuildContext context, FieldActivityKind kind) async {
    final saved = await Navigator.of(context).push<bool>(
      MaterialPageRoute<bool>(
        builder: (_) => ActivityFormScreen(
          tree: widget.tree,
          kind: kind,
          syncRepository: widget.syncRepository,
        ),
      ),
    );
    if (saved == true) {
      widget.onActivityRecorded();
      await _loadLocalHistory();
    }
  }

  Future<void> _showPickActivitySheet(
    BuildContext context,
    List<(IconData, String, FieldActivityKind)> actionDefs,
  ) async {
    final theme = Theme.of(context);
    final tree = widget.tree;
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheetCtx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Pilih Jenis Catatan',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${tree.gardenName ?? 'Kebun'} · ${tree.treeCode}',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
                const SizedBox(height: 12),
                ...actionDefs.map(
                  (item) => Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      leading: Icon(item.$1, color: theme.colorScheme.primary),
                      title: Text(
                        item.$2,
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () {
                        Navigator.of(sheetCtx).pop();
                        _openForm(context, item.$3);
                      },
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final semantic = context.semanticColors;
    final tree = widget.tree;
    final hasTreeName =
        tree.treeName != null && tree.treeName!.trim().isNotEmpty;
    final displayTitle = hasTreeName ? tree.treeName! : tree.treeCode;
    final ageLabel = formatPlantingAge(tree.plantedAt);
    final isMissingPlantingData =
        tree.plantedAt == null || tree.varietyId == null;
    final statusFg = treeStatusForeground(context, tree.status);
    final statusBg = treeStatusBackground(context, tree.status);

    final actionDefs = [
      (Icons.straighten, 'Pengukuran', FieldActivityKind.measurement),
      (Icons.science_outlined, 'Pemupukan', FieldActivityKind.fertilization),
      (Icons.water_drop_outlined, 'Penyemprotan', FieldActivityKind.spraying),
      (Icons.local_florist_outlined, 'Pembungaan', FieldActivityKind.flowering),
      (
        Icons.spa_outlined,
        'Perkembangan Buah',
        FieldActivityKind.fruitDevelopment,
      ),
      (Icons.agriculture_outlined, 'Panen Pohon', FieldActivityKind.harvest),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(displayTitle),
            if (tree.gardenName != null && tree.gardenName!.isNotEmpty)
              Text(
                tree.gardenName!,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
          ],
        ),
      ),
      body: SafeArea(
        top: false,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: statusBg,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(
                                treeStatusIcon(tree.status),
                                size: 15,
                                color: statusFg,
                              ),
                              const SizedBox(width: 5),
                              Text(
                                formatTreeStatusLabel(tree.status),
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                  color: statusFg,
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (isMissingPlantingData)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: semantic.warningContainer,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.warning_amber_rounded,
                                  size: 15,
                                  color: semantic.onWarningContainer,
                                ),
                                const SizedBox(width: 5),
                                Text(
                                  'Data tanam belum lengkap',
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: semantic.onWarningContainer,
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Text(
                      displayTitle,
                      style: theme.textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    const SizedBox(height: 10),
                    _InfoRow(label: 'Kode Label', value: tree.treeCode),
                    _InfoRow(
                      label: 'Varietas',
                      value: tree.varietyName ?? 'Belum ditentukan',
                    ),
                    _InfoRow(
                      label: 'Kebun',
                      value: tree.gardenName ?? 'Belum tercatat',
                    ),
                    _InfoRow(
                      label: 'Tanggal Tanam',
                      value: tree.plantedAt != null
                          ? formatIndonesianDateShort(tree.plantedAt)
                          : 'Belum tercatat',
                    ),
                    _InfoRow(
                      label: 'Perkiraan Umur',
                      value: ageLabel ?? 'Belum tersedia',
                    ),
                    if (tree.notes != null && tree.notes!.isNotEmpty)
                      _InfoRow(label: 'Catatan', value: tree.notes!),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
            FilledButton.icon(
              onPressed: () => _showPickActivitySheet(context, actionDefs),
              icon: const Icon(Icons.edit_note),
              label: const Text('Catat Kegiatan untuk Pohon Ini'),
            ),
            const SizedBox(height: 18),
            Text(
              'Pilih Langsung Jenis Catatan',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              'Setiap catatan baru menambah histori dan tersimpan aman di perangkat sebelum disinkronkan.',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(height: 10),
            LayoutBuilder(
              builder: (context, constraints) {
                final textScale = MediaQuery.textScalerOf(context).scale(1);
                final singleCol =
                    constraints.maxWidth < 340 || textScale > 1.35;
                final spacing = 10.0;
                final cardWidth = singleCol
                    ? constraints.maxWidth
                    : (constraints.maxWidth - spacing) / 2;

                return Wrap(
                  spacing: spacing,
                  runSpacing: spacing,
                  children: actionDefs
                      .map(
                        (item) => SizedBox(
                          width: cardWidth,
                          child: _ActionTile(
                            icon: item.$1,
                            label: item.$2,
                            onTap: () => _openForm(context, item.$3),
                          ),
                        ),
                      )
                      .toList(),
                );
              },
            ),
            const SizedBox(height: 20),
            Text(
              'Catatan Lokal di Perangkat',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 8),
            if (_loadingHistory)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(14),
                  child: Row(
                    children: [
                      SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                      SizedBox(width: 10),
                      Text('Memuat catatan lokal pohon...'),
                    ],
                  ),
                ),
              )
            else if (_localTreeHistory.isEmpty)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Text(
                    'Belum ada catatan baru untuk pohon ini di antrean perangkat.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                ),
              )
            else
              ..._localTreeHistory.take(8).map((item) {
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    leading: Icon(
                      syncStatusIcon(item.status),
                      color: item.status == LocalSyncStatus.failed
                          ? theme.colorScheme.error
                          : theme.colorScheme.primary,
                    ),
                    title: Text(formatSyncEntityLabel(item.entityType)),
                    subtitle: Text(
                      '${formatSyncStatusLabel(item.status)} · ${formatIndonesianDateShort(item.createdAt)}',
                    ),
                  ),
                );
              }),
          ],
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 124,
            child: Text(
              label,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(fontWeight: FontWeight.w600),
            ),
          ),
        ],
      ),
    );
  }
}

class _ActionTile extends StatelessWidget {
  const _ActionTile({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 84),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(icon, color: theme.colorScheme.primary, size: 26),
                const SizedBox(height: 8),
                Text(
                  label,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

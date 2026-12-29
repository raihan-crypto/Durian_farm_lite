import 'dart:async';
import 'package:material_ui/material_ui.dart';
import '../../../data/local/database_factory_initializer.dart';
import '../../../data/models/models.dart';
import '../../../data/repositories/offline_sync_repository.dart';
import '../../core/app_theme.dart';
import '../../core/field_formatters.dart';
import 'tree_detail_screen.dart';

class TreeListScreen extends StatefulWidget {
  const TreeListScreen({
    super.key,
    required this.syncRepository,
    required this.onActivityRecorded,
    this.initialGardenId,
    this.showGardenFilterChips = true,
  });

  final OfflineSyncRepository syncRepository;
  final VoidCallback onActivityRecorded;
  final String? initialGardenId;
  final bool showGardenFilterChips;

  @override
  State<TreeListScreen> createState() => _TreeListScreenState();
}

class _TreeListScreenState extends State<TreeListScreen> {
  final _searchController = TextEditingController();
  Timer? _debounceTimer;
  List<LocalGarden> _gardens = const [];
  List<LocalTree> _trees = const [];
  String? _selectedGardenId;
  String? _lastSyncAt;
  String? _readErrorMessage;
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _selectedGardenId = widget.initialGardenId;
    _loadData();
  }

  @override
  void didUpdateWidget(covariant TreeListScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialGardenId != widget.initialGardenId) {
      _selectedGardenId = widget.initialGardenId;
      _loadData();
    }
  }

  @override
  void dispose() {
    _debounceTimer?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadData([String? query]) async {
    setState(() {
      _isLoading = true;
      _readErrorMessage = null;
    });

    try {
      final effectiveQuery = query ?? _searchController.text;
      final gardens = await widget.syncRepository.getGardens();
      final trees = await widget.syncRepository.getTrees(
        search: effectiveQuery,
        gardenId: _selectedGardenId,
      );
      final lastSyncAt = await widget.syncRepository.getLastSyncAt();

      if (mounted) {
        setState(() {
          _gardens = gardens;
          _trees = trees;
          _lastSyncAt = lastSyncAt;
          _isLoading = false;
        });
      }
    } on LocalDatabaseException catch (e) {
      debugPrint(
        'TreeListScreen LocalDatabaseException: ${e.technicalDetail ?? e.userMessage}',
      );
      if (mounted) {
        setState(() {
          _readErrorMessage = e.userMessage;
          _isLoading = false;
        });
      }
    } catch (e) {
      debugPrint('TreeListScreen load error: $e');
      if (mounted) {
        setState(() {
          _readErrorMessage =
              'Data pohon lokal belum dapat dibaca dari penyimpanan perangkat.';
          _isLoading = false;
        });
      }
    }
  }

  String _emptyMessage() {
    final hasQuery = _searchController.text.trim().isNotEmpty;
    if (hasQuery || _selectedGardenId != null) {
      return 'Tidak ada pohon yang cocok dengan pencarian atau kebun yang dipilih.';
    }
    if (_lastSyncAt == null && _gardens.isEmpty) {
      return 'Belum disinkronkan. Buka Beranda lalu tekan "Sinkronkan Sekarang" untuk memuat data pohon.';
    }
    return 'Belum ada data pohon dalam cakupan kebun akun Anda.';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final semantic = context.semanticColors;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 12, 12, 6),
          child: TextField(
            controller: _searchController,
            decoration: InputDecoration(
              labelText: 'Cari pohon',
              hintText: 'Nama pohon, kode label, atau varietas',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: _searchController.text.isNotEmpty
                  ? IconButton(
                      tooltip: 'Hapus pencarian',
                      icon: const Icon(Icons.clear),
                      onPressed: () {
                        _searchController.clear();
                        _loadData('');
                      },
                    )
                  : null,
            ),
            onChanged: (val) {
              setState(() {});
              _debounceTimer?.cancel();
              _debounceTimer = Timer(const Duration(milliseconds: 80), () {
                _loadData(val);
              });
            },
          ),
        ),
        if (widget.showGardenFilterChips && _gardens.isNotEmpty)
          ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 48),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
              child: Row(
                children: [
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      materialTapTargetSize: MaterialTapTargetSize.padded,
                      label: const Text('Semua Kebun'),
                      selected: _selectedGardenId == null,
                      onSelected: (_) {
                        setState(() => _selectedGardenId = null);
                        _loadData();
                      },
                    ),
                  ),
                  ..._gardens.map(
                    (garden) => Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        materialTapTargetSize: MaterialTapTargetSize.padded,
                        label: Text('${garden.name} (${garden.treeCount})'),
                        selected: _selectedGardenId == garden.id,
                        onSelected: (_) {
                          setState(() => _selectedGardenId = garden.id);
                          _loadData();
                        },
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 6),
        Expanded(
          child: _isLoading
              ? const Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      CircularProgressIndicator(),
                      SizedBox(height: 12),
                      Text('Memuat data pohon dari penyimpanan lokal...'),
                    ],
                  ),
                )
              : _readErrorMessage != null && _trees.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Card(
                          color: theme.colorScheme.errorContainer,
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.storage_outlined,
                                  size: 32,
                                  color: theme.colorScheme.onErrorContainer,
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  'Gagal membaca data pohon lokal',
                                  style: theme.textTheme.titleSmall?.copyWith(
                                    fontWeight: FontWeight.bold,
                                    color: theme.colorScheme.onErrorContainer,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  _readErrorMessage!,
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    color: theme.colorScheme.onErrorContainer,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                OutlinedButton.icon(
                                  onPressed: () => _loadData(),
                                  icon: const Icon(Icons.refresh),
                                  label: const Text('Coba lagi'),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    )
                  : _trees.isEmpty
                      ? RefreshIndicator(
                          onRefresh: _loadData,
                          child: ListView(
                            padding: const EdgeInsets.all(24),
                            children: [
                              const SizedBox(height: 48),
                              Icon(
                                Icons.park_outlined,
                                size: 44,
                                color: theme.colorScheme.onSurfaceVariant,
                              ),
                              const SizedBox(height: 12),
                              Text(
                                _emptyMessage(),
                                textAlign: TextAlign.center,
                                style: theme.textTheme.bodyMedium,
                              ),
                              if (_searchController.text.isNotEmpty ||
                                  _selectedGardenId != null) ...[
                                const SizedBox(height: 14),
                                Center(
                                  child: OutlinedButton(
                                    onPressed: () {
                                      setState(() {
                                        _searchController.clear();
                                        _selectedGardenId = null;
                                      });
                                      _loadData('');
                                    },
                                    child: const Text('Hapus pencarian & filter'),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        )
                      : RefreshIndicator(
                          onRefresh: _loadData,
                          child: ListView.builder(
                            padding: const EdgeInsets.fromLTRB(12, 0, 12, 16),
                            itemCount: _trees.length,
                            itemBuilder: (context, index) {
                              final tree = _trees[index];
                              final hasTreeName = tree.treeName != null &&
                                  tree.treeName!.trim().isNotEmpty;
                              final displayTitle = hasTreeName
                                  ? '${tree.treeCode} — ${tree.treeName!}'
                                  : tree.treeCode;
                              final ageLabel = formatPlantingAge(tree.plantedAt);
                              final isMissingPlantingData =
                                  tree.plantedAt == null ||
                                      tree.varietyId == null;
                              final statusFg =
                                  treeStatusForeground(context, tree.status);
                              final statusBg =
                                  treeStatusBackground(context, tree.status);

                              return Card(
                                margin: const EdgeInsets.only(bottom: 8),
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(10),
                                  onTap: () async {
                                    await Navigator.of(context).push(
                                      MaterialPageRoute<void>(
                                        builder: (_) => TreeDetailScreen(
                                          tree: tree,
                                          syncRepository:
                                              widget.syncRepository,
                                          onActivityRecorded:
                                              widget.onActivityRecorded,
                                        ),
                                      ),
                                    );
                                  },
                                  child: Padding(
                                    padding: const EdgeInsets.all(14),
                                    child: Row(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Container(
                                          width: 40,
                                          height: 40,
                                          decoration: BoxDecoration(
                                            color:
                                                theme.colorScheme.primaryContainer,
                                            borderRadius:
                                                BorderRadius.circular(8),
                                          ),
                                          child: Icon(
                                            Icons.park_outlined,
                                            color: theme.colorScheme
                                                .onPrimaryContainer,
                                          ),
                                        ),
                                        const SizedBox(width: 12),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment:
                                                CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                displayTitle,
                                                style: theme
                                                    .textTheme.titleSmall
                                                    ?.copyWith(
                                                  fontWeight: FontWeight.bold,
                                                ),
                                              ),
                                              const SizedBox(height: 2),
                                              Text(
                                                [
                                                  tree.varietyName ??
                                                      'Varietas belum tercatat',
                                                  if (tree.gardenName != null &&
                                                      tree.gardenName!
                                                          .isNotEmpty)
                                                    tree.gardenName!,
                                                  ?ageLabel,
                                                  'Kode ${tree.treeCode}',
                                                ].join(' · '),
                                                style: theme.textTheme.bodySmall
                                                    ?.copyWith(
                                                  color: theme.colorScheme
                                                      .onSurfaceVariant,
                                                ),
                                              ),
                                              const SizedBox(height: 8),
                                              Wrap(
                                                spacing: 6,
                                                runSpacing: 6,
                                                children: [
                                                  Container(
                                                    padding: const EdgeInsets
                                                        .symmetric(
                                                      horizontal: 8,
                                                      vertical: 3,
                                                    ),
                                                    decoration: BoxDecoration(
                                                      color: statusBg,
                                                      borderRadius:
                                                          BorderRadius.circular(
                                                        999,
                                                      ),
                                                    ),
                                                    child: Row(
                                                      mainAxisSize:
                                                          MainAxisSize.min,
                                                      children: [
                                                        Icon(
                                                          treeStatusIcon(
                                                            tree.status,
                                                          ),
                                                          size: 13,
                                                          color: statusFg,
                                                        ),
                                                        const SizedBox(width: 4),
                                                        Text(
                                                          formatTreeStatusLabel(
                                                            tree.status,
                                                          ),
                                                          style: TextStyle(
                                                            fontSize: 12,
                                                            fontWeight:
                                                                FontWeight.w600,
                                                            color: statusFg,
                                                          ),
                                                        ),
                                                      ],
                                                    ),
                                                  ),
                                                  if (isMissingPlantingData)
                                                    Container(
                                                      padding: const EdgeInsets
                                                          .symmetric(
                                                        horizontal: 8,
                                                        vertical: 3,
                                                      ),
                                                      decoration: BoxDecoration(
                                                        color: semantic
                                                            .warningContainer,
                                                        borderRadius:
                                                            BorderRadius
                                                                .circular(999),
                                                      ),
                                                      child: Row(
                                                        mainAxisSize:
                                                            MainAxisSize.min,
                                                        children: [
                                                          Icon(
                                                            Icons
                                                                .warning_amber_rounded,
                                                            size: 13,
                                                            color: semantic
                                                                .onWarningContainer,
                                                          ),
                                                          const SizedBox(
                                                            width: 4,
                                                          ),
                                                          Text(
                                                            'Data tanam belum lengkap',
                                                            style: TextStyle(
                                                              fontSize: 12,
                                                              fontWeight:
                                                                  FontWeight
                                                                      .w600,
                                                              color: semantic
                                                                  .onWarningContainer,
                                                            ),
                                                          ),
                                                        ],
                                                      ),
                                                    ),
                                                ],
                                              ),
                                            ],
                                          ),
                                        ),
                                        const SizedBox(width: 6),
                                        Icon(
                                          Icons.chevron_right,
                                          color: theme
                                              .colorScheme.onSurfaceVariant,
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              );
                            },
                          ),
                        ),
        ),
      ],
    );
  }
}

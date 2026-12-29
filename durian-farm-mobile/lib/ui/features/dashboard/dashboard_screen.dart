import 'package:material_ui/material_ui.dart';
import '../../../data/models/models.dart';
import '../../../data/repositories/auth_repository.dart';
import '../../../data/repositories/offline_sync_repository.dart';
import '../../core/app_theme.dart';
import '../../core/field_formatters.dart';
import '../../core/field_ledger_widgets.dart';
import '../activities/activity_form_screen.dart';
import '../qr/qr_scanner_screen.dart';
import '../sync/sync_queue_screen.dart';
import '../trees/tree_list_screen.dart';
import 'dashboard_view_model.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({
    super.key,
    required this.session,
    required this.authRepository,
    required this.syncRepository,
    required this.onLogout,
    this.initialSyncError,
    this.themeMode = ThemeMode.system,
    this.onThemeModeChanged,
  });

  final AuthSession session;
  final AuthRepository authRepository;
  final OfflineSyncRepository syncRepository;
  final VoidCallback onLogout;
  final String? initialSyncError;
  final ThemeMode themeMode;
  final ValueChanged<ThemeMode>? onThemeModeChanged;

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  late final DashboardViewModel _viewModel;
  final _gardenSearchController = TextEditingController();

  int _selectedIndex = 0;
  String? _selectedGardenFilterId;

  FieldActivityKind _catatKind = FieldActivityKind.measurement;
  String? _catatTreeId;

  @override
  void initState() {
    super.initState();
    _viewModel = DashboardViewModel(syncRepository: widget.syncRepository);
    _viewModel.initialize(initialError: widget.initialSyncError);
  }

  @override
  void dispose() {
    _gardenSearchController.dispose();
    _viewModel.dispose();
    super.dispose();
  }

  LocalGarden? _resolveActiveGarden() {
    if (_viewModel.gardens.isEmpty) return null;
    if (_selectedGardenFilterId != null) {
      for (final g in _viewModel.gardens) {
        if (g.id == _selectedGardenFilterId) return g;
      }
    }
    return _viewModel.gardens.first;
  }

  String _appBarTitle() {
    return switch (_selectedIndex) {
      0 => 'Durian Farm Lapangan',
      1 => _selectedGardenFilterId != null && _resolveActiveGarden() != null
          ? 'Pohon · ${_resolveActiveGarden()!.name}'
          : 'Daftar Pohon',
      2 => 'Scan QR & Cari Kode',
      3 => 'Antrean Kirim Data',
      _ => 'Durian Farm Lapangan',
    };
  }

  Future<void> _handleLogout(BuildContext context) async {
    final theme = Theme.of(context);
    final semantic = context.semanticColors;
    final pendingActivities = _viewModel.pendingCount;
    final pendingPhotos = _viewModel.photoQueue
        .where(
          (p) =>
              p.status == LocalSyncStatus.pending ||
              p.status == LocalSyncStatus.failed,
        )
        .length;
    final totalPending = pendingActivities + pendingPhotos;

    final shouldLogout = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (dialogCtx) => AlertDialog(
        icon: Icon(
          totalPending > 0
              ? Icons.warning_amber_rounded
              : Icons.help_outline_rounded,
          size: 40,
          color: totalPending > 0 ? semantic.warning : semantic.info,
        ),
        title: Text(
          totalPending > 0
              ? 'Peringatan: Data Belum Disinkronkan'
              : 'Konfirmasi Keluar',
          style: const TextStyle(fontWeight: FontWeight.bold),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (totalPending > 0) ...[
              Text(
                'Terdapat $pendingActivities aktivitas dan $pendingPhotos foto yang belum tersinkronisasi ke server.',
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 10),
              Text(
                'Data Anda tetap tersimpan aman di perangkat ini dan tidak akan dihapus. Anda dapat melanjutkan sinkronisasi saat masuk kembali.',
                style: theme.textTheme.bodyMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 10),
              const Text('Apakah Anda tetap ingin keluar dari akun sekarang?'),
            ] else ...[
              const Text('Apakah Anda yakin ingin keluar dari akun Anda?'),
            ],
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogCtx).pop(false),
            child: const Text('Batal'),
          ),
          FilledButton(
            style: totalPending > 0
                ? FilledButton.styleFrom(
                    backgroundColor: semantic.warning,
                    foregroundColor: semantic.onWarning,
                  )
                : null,
            onPressed: () => Navigator.of(dialogCtx).pop(true),
            child: Text(totalPending > 0 ? 'Tetap Keluar' : 'Keluar'),
          ),
        ],
      ),
    );

    if (shouldLogout == true && mounted) {
      await widget.authRepository.logout();
      widget.onLogout();
    }
  }

  @override
  Widget build(BuildContext context) {
    final semantic = context.semanticColors;

    return ListenableBuilder(
      listenable: _viewModel,
      builder: (context, _) {
        final pages = [
          _buildHomeTab(context),
          _buildTreesTab(context),
          QrScannerScreen(
            embedded: true,
            syncRepository: widget.syncRepository,
            onActivityRecorded: _viewModel.refreshLocalData,
          ),
          _buildKirimTab(context),
        ];

        final chipBg = _viewModel.isOnline
            ? semantic.successContainer
            : semantic.warningContainer;
        final chipFg = _viewModel.isOnline
            ? semantic.onSuccessContainer
            : semantic.onWarningContainer;
        final statusLabel = _viewModel.pendingCount > 0
            ? '${_viewModel.isOnline ? 'Online' : 'Offline'} · ${_viewModel.pendingCount} di HP'
            : (_viewModel.isOnline ? 'Online' : 'Offline');

        return Scaffold(
          appBar: AppBar(
            title: FieldBrandTitle(title: _appBarTitle()),
            actions: [
              FieldStatusPill(
                label: statusLabel,
                icon: _viewModel.isOnline
                    ? Icons.wifi_outlined
                    : Icons.wifi_off_outlined,
                foreground: chipFg,
                background: chipBg,
              ),
              IconButton(
                tooltip: 'Profil & Pengaturan',
                icon: const Icon(Icons.account_circle_outlined),
                onPressed: () => _showProfileSheet(context),
              ),
            ],
          ),
          body: pages[_selectedIndex],
          bottomNavigationBar: NavigationBar(
            selectedIndex: _selectedIndex,
            onDestinationSelected: (idx) => setState(() {
              _selectedIndex = idx;
            }),
            destinations: [
              const NavigationDestination(
                icon: Icon(Icons.home_outlined),
                selectedIcon: Icon(Icons.home),
                label: 'Beranda',
              ),
              const NavigationDestination(
                icon: Icon(Icons.park_outlined),
                selectedIcon: Icon(Icons.park),
                label: 'Pohon',
              ),
              const NavigationDestination(
                icon: Icon(Icons.qr_code_scanner_outlined),
                selectedIcon: Icon(Icons.qr_code_scanner),
                label: 'Scan QR',
              ),
              NavigationDestination(
                icon: Badge(
                  isLabelVisible: _viewModel.pendingCount > 0,
                  label: Text('${_viewModel.pendingCount}'),
                  child: const Icon(Icons.sync_outlined),
                ),
                selectedIcon: Badge(
                  isLabelVisible: _viewModel.pendingCount > 0,
                  label: Text('${_viewModel.pendingCount}'),
                  child: const Icon(Icons.sync),
                ),
                label: 'Kirim',
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildHomeTab(BuildContext context) {
    final theme = Theme.of(context);
    final semantic = context.semanticColors;
    final activeGarden = _resolveActiveGarden();

    return RefreshIndicator(
      onRefresh: _viewModel.syncNow,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (activeGarden != null) ...[
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          'Kebun Tugas Aktif',
                          style: theme.textTheme.labelLarge?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const Spacer(),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: semantic.successContainer,
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Text(
                            'Aktif',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: semantic.onSuccessContainer,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(
                      activeGarden.name,
                      style: theme.textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      [
                        if (activeGarden.villageName != null &&
                            activeGarden.villageName!.isNotEmpty)
                          activeGarden.villageName!,
                        if (activeGarden.blockName != null &&
                            activeGarden.blockName!.isNotEmpty)
                          activeGarden.blockName!,
                        '${activeGarden.treeCount} pohon',
                        ?formatValidAreaM2(activeGarden.areaM2),
                      ].join(' · '),
                      style: theme.textTheme.bodyMedium?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    if (_viewModel.gardens.length > 1) ...[
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: () => _showGardenPickerSheet(context),
                        icon: const Icon(Icons.swap_horiz_rounded),
                        label: const Text('Ganti Kebun Tugas'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
          ],
          Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  onPressed: () => setState(() => _selectedIndex = 2),
                  icon: const Icon(Icons.qr_code_scanner),
                  label: const Text('Scan QR Pohon'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: () => _showCatatSheet(context),
                  icon: const Icon(Icons.edit_note),
                  label: const Text('Catat Perawatan / Panen'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  FieldSectionHeader(
                    title: 'Status Catatan di HP',
                    trailing: _viewModel.pendingCount > 0
                        ? FieldStatusPill(
                            label: '${_viewModel.pendingCount} di HP',
                            icon: Icons.offline_pin_outlined,
                            foreground: semantic.onWarningContainer,
                            background: semantic.warningContainer,
                          )
                        : null,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Halo, ${widget.session.userName} · ${widget.session.userEmail}',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  if (_viewModel.lastSyncAt != null) ...[
                    const SizedBox(height: 4),
                    Text(
                      'Sinkron terakhir: ${formatIndonesianDateShort(_viewModel.lastSyncAt)}',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  _SyncStatusBanner(
                    state: _viewModel.syncState,
                    message: _viewModel.statusMessage,
                    hasStaleLocalData: _viewModel.hasStaleLocalData,
                  ),
                  if (_viewModel.sessionExpired) ...[
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      onPressed: () async {
                        await widget.authRepository.logout();
                        if (mounted) {
                          widget.onLogout();
                        }
                      },
                      icon: const Icon(Icons.login),
                      label: const Text('Masuk Ulang (Data Perangkat Tetap Aman)'),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 10,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed:
                            _viewModel.isSyncing ? null : _viewModel.syncNow,
                        icon: _viewModel.isSyncing
                            ? SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: theme.colorScheme.primary,
                                ),
                              )
                            : const Icon(Icons.sync),
                        label: Text(
                          _viewModel.isSyncing
                              ? 'Menyinkronkan...'
                              : (_viewModel.syncState ==
                                          DashboardSyncState.failed ||
                                      _viewModel.syncState ==
                                          DashboardSyncState.localReadError
                                  ? 'Coba Lagi'
                                  : 'Sinkronkan'),
                        ),
                      ),
                      if (_viewModel.pendingCount > 0)
                        TextButton.icon(
                          onPressed: () => setState(() => _selectedIndex = 3),
                          icon: const Icon(Icons.arrow_forward, size: 18),
                          label: const Text('Buka Antrean Kirim'),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          LayoutBuilder(
            builder: (context, constraints) {
              final textScale = MediaQuery.textScalerOf(context).scale(1);
              final isStacked = constraints.maxWidth < 340 || textScale > 1.35;
              final statItems = [
                (
                  'Kebun Aktif',
                  _viewModel.isInitialLoading
                      ? '...'
                      : (_viewModel.hasLocalReadError &&
                              _viewModel.gardens.isEmpty
                          ? 'Belum terbaca'
                          : '${_viewModel.gardens.length}'),
                  Icons.forest_outlined,
                ),
                (
                  'Pohon Lokal',
                  _viewModel.isInitialLoading
                      ? '...'
                      : (_viewModel.hasLocalReadError &&
                              _viewModel.trees.isEmpty
                          ? 'Belum terbaca'
                          : '${_viewModel.trees.length}'),
                  Icons.park_outlined,
                ),
                (
                  'Antrean Kirim',
                  _viewModel.isInitialLoading
                      ? '...'
                      : (_viewModel.hasLocalReadError &&
                              _viewModel.queue.isEmpty
                          ? 'Belum terbaca'
                          : '${_viewModel.pendingCount}'),
                  Icons.cloud_upload_outlined,
                ),
              ];

              if (isStacked) {
                return Column(
                  children: statItems
                      .map(
                        (s) => Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: _StatCard(
                            label: s.$1,
                            value: s.$2,
                            icon: s.$3,
                            horizontal: true,
                          ),
                        ),
                      )
                      .toList(),
                );
              }

              return Row(
                children: [
                  Expanded(
                    child: _StatCard(
                      label: statItems[0].$1,
                      value: statItems[0].$2,
                      icon: statItems[0].$3,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _StatCard(
                      label: statItems[1].$1,
                      value: statItems[1].$2,
                      icon: statItems[1].$3,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _StatCard(
                      label: statItems[2].$1,
                      value: statItems[2].$2,
                      icon: statItems[2].$3,
                    ),
                  ),
                ],
              );
            },
          ),
          const SizedBox(height: 16),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Kebun Penugasan Anda',
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.bold,
                ),
              ),
              if (_viewModel.gardens.isNotEmpty)
                TextButton(
                  onPressed: () => setState(() {
                    _selectedGardenFilterId = null;
                    _selectedIndex = 1;
                  }),
                  child: const Text('Lihat semua'),
                ),
            ],
          ),
          const SizedBox(height: 6),
          if (_viewModel.isInitialLoading)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(20),
                child: Row(
                  children: [
                    SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    ),
                    SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        'Memuat data kebun dan pohon dari penyimpanan lokal...',
                      ),
                    ),
                  ],
                ),
              ),
            )
          else if (_viewModel.hasLocalReadError && _viewModel.gardens.isEmpty)
            Card(
              color: theme.colorScheme.errorContainer,
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.storage_outlined,
                          color: theme.colorScheme.onErrorContainer,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Data lokal belum dapat dibaca',
                            style: theme.textTheme.titleSmall?.copyWith(
                              fontWeight: FontWeight.bold,
                              color: theme.colorScheme.onErrorContainer,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _viewModel.statusMessage ??
                          'Penyimpanan lokal belum tersedia. Coba muat ulang data.',
                      style: TextStyle(
                        color: theme.colorScheme.onErrorContainer,
                      ),
                    ),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      onPressed:
                          _viewModel.isLoading ? null : _viewModel.refreshLocalData,
                      icon: const Icon(Icons.refresh),
                      label: const Text('Coba lagi'),
                    ),
                  ],
                ),
              ),
            )
          else if (_viewModel.permissionDenied && _viewModel.gardens.isEmpty)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Text(
                  'Akun Anda (${widget.session.roles.isEmpty ? "tanpa role" : widget.session.roles.join(", ")}) belum memiliki izin sinkronisasi. Hubungi admin untuk memeriksa izin akun Anda.',
                ),
              ),
            )
          else if (_viewModel.gardens.isEmpty &&
              _viewModel.syncState == DashboardSyncState.emptyScope)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(16),
                child: Text(
                  'Belum ada kebun dalam cakupan akun Anda. Minta admin memeriksa penugasan kebun/blok atau relasi kepemilikan Anda.',
                ),
              ),
            )
          else if (_viewModel.gardens.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(16),
                child: Text(
                  'Belum disinkronkan. Tekan "Sinkronkan" saat terhubung ke server untuk memuat kebun penugasan.',
                ),
              ),
            )
          else
            ..._viewModel.gardens.map((garden) => _buildGardenCard(context, garden)),
        ],
      ),
    );
  }

  Widget _buildGardenCard(BuildContext context, LocalGarden garden) {
    final theme = Theme.of(context);
    final areaText = formatValidAreaM2(garden.areaM2);
    final metaParts = <String>[
      if (garden.blockName != null && garden.blockName!.isNotEmpty)
        garden.blockName!,
      if (garden.villageName != null && garden.villageName!.isNotEmpty)
        garden.villageName!,
      '${garden.treeCount} pohon',
    ];

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
        leading: Container(
          width: 40,
          height: 40,
          decoration: BoxDecoration(
            color: theme.colorScheme.primaryContainer,
            borderRadius: BorderRadius.circular(8),
          ),
          child: Icon(
            Icons.forest_outlined,
            color: theme.colorScheme.onPrimaryContainer,
          ),
        ),
        title: Text(
          garden.name,
          style: const TextStyle(fontWeight: FontWeight.w600),
        ),
        subtitle: Text(
          [
            ...metaParts,
            areaText ?? 'Luas belum tersedia',
          ].join(' · '),
        ),
        trailing: Icon(
          Icons.chevron_right,
          color: theme.colorScheme.onSurfaceVariant,
        ),
        onTap: () => setState(() {
          _selectedGardenFilterId = garden.id;
          _selectedIndex = 1;
        }),
      ),
    );
  }

  Widget _buildTreesTab(BuildContext context) {
    final theme = Theme.of(context);
    final activeGarden = _selectedGardenFilterId != null
        ? _resolveActiveGarden()
        : null;

    return Column(
      children: [
        if (activeGarden != null)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.fromLTRB(16, 10, 12, 10),
            decoration: BoxDecoration(
              color: theme.colorScheme.surfaceContainerHigh,
              border: Border(
                bottom: BorderSide(color: context.semanticColors.divider),
              ),
            ),
            child: Row(
              children: [
                Icon(
                  Icons.forest_outlined,
                  size: 18,
                  color: theme.colorScheme.primary,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    activeGarden.name,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                TextButton(
                  onPressed: () => setState(() => _selectedGardenFilterId = null),
                  child: const Text('Semua Kebun'),
                ),
              ],
            ),
          ),
        Expanded(
          child: TreeListScreen(
            syncRepository: widget.syncRepository,
            onActivityRecorded: _viewModel.refreshLocalData,
            initialGardenId: _selectedGardenFilterId,
            showGardenFilterChips: _selectedGardenFilterId == null,
          ),
        ),
      ],
    );
  }

  Future<void> _showGardenPickerSheet(BuildContext context) async {
    final theme = Theme.of(context);
    final semantic = context.semanticColors;
    final activeGarden = _resolveActiveGarden();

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
                  'Pilih Kebun Tugas',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 12),
                Flexible(
                  child: ListView.separated(
                    shrinkWrap: true,
                    itemCount: _viewModel.gardens.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 8),
                    itemBuilder: (_, index) {
                      final garden = _viewModel.gardens[index];
                      final isSelected = activeGarden?.id == garden.id;
                      return Card(
                        color: isSelected
                            ? theme.colorScheme.primaryContainer.withValues(
                                alpha: 0.35,
                              )
                            : null,
                        child: ListTile(
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 6,
                          ),
                          title: Text(
                            garden.name,
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          subtitle: Text(
                            [
                              if (garden.villageName != null &&
                                  garden.villageName!.isNotEmpty)
                                garden.villageName!,
                              if (garden.blockName != null &&
                                  garden.blockName!.isNotEmpty)
                                garden.blockName!,
                              '${garden.treeCount} Pohon',
                            ].join(' · '),
                          ),
                          trailing: isSelected
                              ? Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 4,
                                  ),
                                  decoration: BoxDecoration(
                                    color: semantic.successContainer,
                                    borderRadius: BorderRadius.circular(6),
                                  ),
                                  child: Text(
                                    'Dipilih',
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w700,
                                      color: semantic.onSuccessContainer,
                                    ),
                                  ),
                                )
                              : const Icon(Icons.chevron_right),
                          onTap: () {
                            setState(() {
                              _selectedGardenFilterId = garden.id;
                              _catatTreeId = null;
                            });
                            Navigator.of(sheetCtx).pop();
                          },
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Future<void> _showCatatSheet(BuildContext context) async {
    final gardens = _viewModel.gardens;
    if (gardens.isEmpty || _viewModel.trees.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Belum ada kebun atau pohon yang tersinkron di perangkat. Lakukan sinkronisasi terlebih dahulu.',
          ),
        ),
      );
      return;
    }

    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheetCtx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            final theme = Theme.of(ctx);
            final selectedGardenId =
                _selectedGardenFilterId ?? gardens.first.id;
            final treesInScope = _viewModel.trees
                .where((t) => t.gardenId == selectedGardenId)
                .toList();

            LocalTree? activeTree;
            if (treesInScope.isNotEmpty) {
              for (final t in treesInScope) {
                if (t.id == _catatTreeId) {
                  activeTree = t;
                  break;
                }
              }
              activeTree ??= treesInScope.first;
            }

            return SafeArea(
              child: Padding(
                padding: EdgeInsets.fromLTRB(
                  16,
                  4,
                  16,
                  16 + MediaQuery.viewInsetsOf(ctx).bottom,
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Catat Aktivitas & Panen',
                      style: theme.textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Pilih kebun, jenis catatan, dan pohon. Data disimpan aman di HP meskipun offline.',
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.onSurfaceVariant,
                      ),
                    ),
                    const SizedBox(height: 14),
                    DropdownButtonFormField<String>(
                      initialValue: selectedGardenId,
                      decoration: const InputDecoration(
                        labelText: 'Konteks Kebun',
                      ),
                      items: gardens
                          .map(
                            (g) => DropdownMenuItem(
                              value: g.id,
                              child: Text(g.name),
                            ),
                          )
                          .toList(),
                      onChanged: (val) {
                        setState(() {
                          _selectedGardenFilterId = val;
                          _catatTreeId = null;
                        });
                        setSheetState(() {});
                      },
                    ),
                    const SizedBox(height: 12),
                    DropdownButtonFormField<FieldActivityKind>(
                      initialValue: _catatKind,
                      decoration: const InputDecoration(
                        labelText: 'Jenis Catatan',
                      ),
                      items: const [
                        DropdownMenuItem(
                          value: FieldActivityKind.measurement,
                          child: Text('Pengukuran Pohon'),
                        ),
                        DropdownMenuItem(
                          value: FieldActivityKind.fertilization,
                          child: Text('Pemupukan'),
                        ),
                        DropdownMenuItem(
                          value: FieldActivityKind.spraying,
                          child: Text('Penyemprotan'),
                        ),
                        DropdownMenuItem(
                          value: FieldActivityKind.flowering,
                          child: Text('Pembungaan'),
                        ),
                        DropdownMenuItem(
                          value: FieldActivityKind.fruitDevelopment,
                          child: Text('Perkembangan Buah'),
                        ),
                        DropdownMenuItem(
                          value: FieldActivityKind.harvest,
                          child: Text('Panen Pohon'),
                        ),
                      ],
                      onChanged: (val) {
                        if (val != null) {
                          setState(() => _catatKind = val);
                          setSheetState(() {});
                        }
                      },
                    ),
                    const SizedBox(height: 12),
                    if (treesInScope.isEmpty)
                      Text(
                        'Kebun ini belum memiliki pohon lokal tercatat.',
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      )
                    else ...[
                      DropdownButtonFormField<String>(
                        initialValue: activeTree?.id,
                        decoration: const InputDecoration(
                          labelText: 'Pilih Pohon',
                        ),
                        items: treesInScope.map((t) {
                          final label =
                              (t.treeName != null &&
                                      t.treeName!.trim().isNotEmpty)
                                  ? '${t.treeName} (${t.treeCode})'
                                  : t.treeCode;
                          return DropdownMenuItem(
                            value: t.id,
                            child: Text(label),
                          );
                        }).toList(),
                        onChanged: (val) {
                          setState(() => _catatTreeId = val);
                          setSheetState(() {});
                        },
                      ),
                      const SizedBox(height: 16),
                      FilledButton.icon(
                        onPressed: activeTree == null
                            ? null
                            : () async {
                                Navigator.of(sheetCtx).pop();
                                final saved =
                                    await Navigator.of(context).push<bool>(
                                  MaterialPageRoute<bool>(
                                    builder: (_) => ActivityFormScreen(
                                      tree: activeTree!,
                                      kind: _catatKind,
                                      syncRepository: widget.syncRepository,
                                    ),
                                  ),
                                );
                                if (saved == true) {
                                  _viewModel.refreshLocalData();
                                }
                              },
                        icon: const Icon(Icons.arrow_forward),
                        label: const Text('Buka Form Pencatatan'),
                      ),
                    ],
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  Future<void> _showProfileSheet(BuildContext context) async {
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheetCtx) {
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
            child: _buildProfileCard(
              sheetCtx,
              onCloseBeforeLogout: () => Navigator.of(sheetCtx).pop(),
            ),
          ),
        );
      },
    );
  }

  Widget _buildProfileCard(
    BuildContext context, {
    VoidCallback? onCloseBeforeLogout,
  }) {
    final theme = Theme.of(context);
    final semantic = context.semanticColors;
    final pendingCount = _viewModel.pendingCount;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Profil Petugas & Tampilan',
              style: theme.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 10),
            Text(
              widget.session.userName,
              style: theme.textTheme.titleSmall?.copyWith(
                fontWeight: FontWeight.w700,
              ),
            ),
            Text(
              '${widget.session.userEmail} · ${widget.session.roles.isEmpty ? "petani" : widget.session.roles.join(", ")}',
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
            if (pendingCount > 0) ...[
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: semantic.warningContainer,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  'Catatan Belum Terkirim: $pendingCount di HP. Kirim catatan ke server sebelum keluar agar tidak tertinggal.',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: semantic.onWarningContainer,
                  ),
                ),
              ),
            ],
            if (widget.onThemeModeChanged != null) ...[
              const SizedBox(height: 14),
              Text(
                'Tema Aplikasi',
                style: theme.textTheme.bodySmall?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 8),
              SegmentedButton<ThemeMode>(
                segments: const [
                  ButtonSegment(
                    value: ThemeMode.system,
                    label: Text('Sistem'),
                  ),
                  ButtonSegment(
                    value: ThemeMode.light,
                    label: Text('Terang'),
                  ),
                  ButtonSegment(
                    value: ThemeMode.dark,
                    label: Text('Gelap'),
                  ),
                ],
                selected: {widget.themeMode},
                onSelectionChanged: (sel) {
                  if (sel.isNotEmpty) {
                    widget.onThemeModeChanged!(sel.first);
                  }
                },
              ),
            ],
            const SizedBox(height: 16),
            OutlinedButton.icon(
              onPressed: () {
                onCloseBeforeLogout?.call();
                _handleLogout(this.context);
              },
              icon: const Icon(Icons.logout),
              label: const Text('Keluar dari Akun'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildKirimTab(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        SyncQueueScreen(
          viewModel: _viewModel,
          embedded: true,
        ),
        const SizedBox(height: 20),
        _buildProfileCard(context),
      ],
    );
  }
}

class _SyncStatusBanner extends StatelessWidget {
  const _SyncStatusBanner({
    required this.state,
    required this.message,
    required this.hasStaleLocalData,
  });

  final DashboardSyncState state;
  final String? message;
  final bool hasStaleLocalData;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final semantic = context.semanticColors;

    final (IconData icon, String label, Color fg, Color bg) = switch (state) {
      DashboardSyncState.synced => (
          Icons.check_circle_outline,
          'Tersinkron',
          semantic.onSuccessContainer,
          semantic.successContainer,
        ),
      DashboardSyncState.syncing => (
          Icons.sync,
          'Menyinkronkan',
          semantic.onInfoContainer,
          semantic.infoContainer,
        ),
      DashboardSyncState.notSynced => (
          Icons.cloud_off_outlined,
          'Belum disinkronkan',
          theme.colorScheme.onSurfaceVariant,
          theme.colorScheme.surfaceContainerHighest,
        ),
      DashboardSyncState.emptyScope => (
          Icons.info_outline,
          'Belum ada kebun dalam cakupan akun',
          semantic.onWarningContainer,
          semantic.warningContainer,
        ),
      DashboardSyncState.conflict => (
          Icons.warning_amber_rounded,
          'Konflik',
          semantic.onWarningContainer,
          semantic.warningContainer,
        ),
      DashboardSyncState.permissionDenied => (
          Icons.lock_outline,
          'Izin ditolak',
          theme.colorScheme.onErrorContainer,
          theme.colorScheme.errorContainer,
        ),
      DashboardSyncState.localReadError => (
          Icons.storage_outlined,
          'Data lokal tidak dapat dibaca',
          theme.colorScheme.onErrorContainer,
          theme.colorScheme.errorContainer,
        ),
      DashboardSyncState.sessionExpired => (
          Icons.key_off_outlined,
          'Sesi berakhir',
          theme.colorScheme.onErrorContainer,
          theme.colorScheme.errorContainer,
        ),
      DashboardSyncState.failed => (
          Icons.error_outline,
          'Gagal',
          theme.colorScheme.onErrorContainer,
          theme.colorScheme.errorContainer,
        ),
    };

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: fg.withValues(alpha: 0.25)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 18, color: fg),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  label,
                  style: TextStyle(
                    color: fg,
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
              ),
              if (hasStaleLocalData)
                Text(
                  'Data lama',
                  style: TextStyle(
                    color: fg,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
            ],
          ),
          if (message != null && message!.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              message!,
              style: TextStyle(
                color: fg,
                fontSize: 13,
                fontWeight: FontWeight.w500,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({
    required this.label,
    required this.value,
    required this.icon,
    this.horizontal = false,
  });

  final String label;
  final String value;
  final IconData icon;
  final bool horizontal;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (horizontal) {
      return Card(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          child: Row(
            children: [
              Icon(icon, color: theme.colorScheme.primary),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  label,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: theme.colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
              Text(
                value,
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.bold,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
        child: Column(
          children: [
            Icon(icon, color: theme.colorScheme.primary),
            const SizedBox(height: 6),
            Text(
              value,
              style: theme.textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              label,
              textAlign: TextAlign.center,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: theme.textTheme.bodySmall?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

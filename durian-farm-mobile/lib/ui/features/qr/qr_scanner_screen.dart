import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../../../data/local/database_factory_initializer.dart';
import '../../../data/repositories/offline_sync_repository.dart';
import '../trees/tree_detail_screen.dart';

class QrScannerScreen extends StatefulWidget {
  const QrScannerScreen({
    super.key,
    required this.syncRepository,
    required this.onActivityRecorded,
    this.embedded = false,
  });

  final OfflineSyncRepository syncRepository;
  final VoidCallback onActivityRecorded;
  final bool embedded;

  @override
  State<QrScannerScreen> createState() => _QrScannerScreenState();
}

class _QrScannerScreenState extends State<QrScannerScreen> {
  final _manualController = TextEditingController();
  final _manualFocusNode = FocusNode();
  bool _cameraActive = false;
  bool _handlingScan = false;

  @override
  void dispose() {
    _manualController.dispose();
    _manualFocusNode.dispose();
    super.dispose();
  }

  Future<void> _lookupAndOpen(String rawValue) async {
    if (_handlingScan || rawValue.trim().isEmpty) return;
    _handlingScan = true;

    try {
      final tree = await widget.syncRepository.findTreeByQrOrCode(rawValue);
      if (!mounted) return;

      if (tree == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Pohon tidak ditemukan di data perangkat. Lakukan sinkronisasi terlebih dahulu.',
            ),
          ),
        );
        return;
      }

      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => TreeDetailScreen(
            tree: tree,
            syncRepository: widget.syncRepository,
            onActivityRecorded: widget.onActivityRecorded,
          ),
        ),
      );
    } on LocalDatabaseException catch (e) {
      debugPrint(
        'QrScannerScreen LocalDatabaseException: ${e.technicalDetail ?? e.userMessage}',
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal membaca data lokal: ${e.userMessage}')),
        );
      }
    } catch (e) {
      debugPrint('QrScannerScreen lookup error: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Gagal membaca data pohon dari penyimpanan lokal perangkat.',
            ),
          ),
        );
      }
    } finally {
      _handlingScan = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;

    final content = SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(16, 16, 16, 20 + bottomInset),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Card(
            clipBehavior: Clip.antiAlias,
            child: _cameraActive
                ? Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      SizedBox(
                        height: 260,
                        child: MobileScanner(
                          onDetect: (capture) {
                            final raw = capture.barcodes.firstOrNull?.rawValue;
                            if (raw != null) {
                              _lookupAndOpen(raw);
                            }
                          },
                          errorBuilder: (context, error, _) {
                            return Padding(
                              padding: const EdgeInsets.all(20),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    Icons.no_photography_outlined,
                                    size: 40,
                                    color: theme.colorScheme.error,
                                  ),
                                  const SizedBox(height: 10),
                                  Text(
                                    'Kamera tidak dapat diakses',
                                    style: theme.textTheme.titleSmall?.copyWith(
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    'Periksa izin kamera di pengaturan perangkat atau gunakan pencarian kode pohon manual di bawah.',
                                    textAlign: TextAlign.center,
                                    style: theme.textTheme.bodySmall?.copyWith(
                                      color: theme.colorScheme.onSurfaceVariant,
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  OutlinedButton(
                                    onPressed: () {
                                      setState(() => _cameraActive = false);
                                      _manualFocusNode.requestFocus();
                                    },
                                    child: const Text(
                                      'Tutup Kamera & Ketik Manual',
                                    ),
                                  ),
                                ],
                              ),
                            );
                          },
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
                        child: OutlinedButton.icon(
                          onPressed: () =>
                              setState(() => _cameraActive = false),
                          icon: const Icon(Icons.videocam_off_outlined),
                          label: const Text('Matikan Kamera'),
                        ),
                      ),
                    ],
                  )
                : Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      children: [
                        Container(
                          width: 64,
                          height: 64,
                          decoration: BoxDecoration(
                            color: theme.colorScheme.primaryContainer,
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Icon(
                            Icons.qr_code_scanner,
                            size: 36,
                            color: theme.colorScheme.primary,
                          ),
                        ),
                        const SizedBox(height: 14),
                        Text(
                          'Arahkan kamera ke label QR pada batang pohon',
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 6),
                        Text(
                          'Aplikasi membutuhkan izin kamera hanya saat memindai QR. Bekerja offline dengan data pohon tersinkron.',
                          textAlign: TextAlign.center,
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: theme.colorScheme.onSurfaceVariant,
                          ),
                        ),
                        const SizedBox(height: 16),
                        SizedBox(
                          width: double.infinity,
                          child: FilledButton.icon(
                            onPressed: () =>
                                setState(() => _cameraActive = true),
                            icon: const Icon(Icons.camera_alt_outlined),
                            label: const Text('Aktifkan Kamera'),
                          ),
                        ),
                      ],
                    ),
                  ),
          ),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Atau Ketik Kode Pohon Manual',
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Jika QR kotor atau kamera tidak tersedia, masukkan kode pohon atau token QR secara manual.',
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: theme.colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _manualController,
                    focusNode: _manualFocusNode,
                    textInputAction: TextInputAction.search,
                    decoration: InputDecoration(
                      labelText: 'Kode Pohon atau Token QR',
                      hintText: 'Contoh: MK-B2-014',
                      suffixIcon: IconButton(
                        tooltip: 'Cari pohon berdasarkan kode',
                        onPressed: () =>
                            _lookupAndOpen(_manualController.text),
                        icon: const Icon(Icons.search),
                      ),
                    ),
                    onSubmitted: _lookupAndOpen,
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: () => _lookupAndOpen(_manualController.text),
                    icon: const Icon(Icons.search),
                    label: const Text('Cari Kode Pohon'),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );

    if (widget.embedded) {
      return SafeArea(top: false, child: content);
    }

    return Scaffold(
      appBar: AppBar(title: const Text('Scan QR & Cari Kode')),
      body: SafeArea(top: false, child: content),
    );
  }
}

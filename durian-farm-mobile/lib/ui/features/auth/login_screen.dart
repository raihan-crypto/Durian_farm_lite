import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import '../../../data/local/database_factory_initializer.dart';
import '../../../data/models/models.dart';
import '../../../data/repositories/auth_repository.dart';
import '../../../data/repositories/offline_sync_repository.dart';
import '../../../data/services/api_client.dart';
import '../../core/app_theme.dart';
import '../../core/field_ledger_widgets.dart';

typedef LoginSuccessCallback = void Function(
  AuthSession session, {
  String? bootstrapError,
});

class LoginScreen extends StatefulWidget {
  const LoginScreen({
    super.key,
    required this.authRepository,
    required this.syncRepository,
    required this.onLoginSuccess,
    this.databaseInitError,
  });

  final AuthRepository authRepository;
  final OfflineSyncRepository syncRepository;
  final LoginSuccessCallback onLoginSuccess;
  final String? databaseInitError;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _baseUrlController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _isLoading = false;
  bool _obscurePassword = true;
  bool _showConnectionSettings = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadDefaultBaseUrl();
  }

  Future<void> _loadDefaultBaseUrl() async {
    final savedUrl = await widget.authRepository.getBaseUrl();
    if (mounted) {
      _baseUrlController.text = savedUrl;
    }
  }

  @override
  void dispose() {
    _baseUrlController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_baseUrlController.text.trim().isEmpty) {
      if (kReleaseMode) {
        setState(
          () => _errorMessage =
              'Alamat server belum dikonfigurasi. Hubungi pengelola aplikasi.',
        );
        return;
      }
      setState(() => _showConnectionSettings = true);
    }
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      final session = await widget.authRepository.login(
        baseUrl: _baseUrlController.text,
        email: _emailController.text.trim(),
        password: _passwordController.text,
      );

      // Immediately pull offline bootstrap data (OFFLINE_SYNC_CONTRACT §2 & §5.3).
      // Bootstrap failure does not invalidate a valid login session, but must be
      // surfaced honestly on the dashboard with a retry action.
      String? bootstrapError;
      try {
        await widget.syncRepository.bootstrapFromServer();
      } on ApiException catch (e) {
        if (e.statusCode == 403) {
          bootstrapError = 'Izin ditolak (403): Akun Anda tidak memiliki izin sinkronisasi. Hubungi admin untuk memeriksa izin akun.';
        } else if (e.statusCode == 401) {
          bootstrapError = 'Sesi login berakhir (401). Silakan login kembali untuk memuat data awal.';
        } else {
          bootstrapError =
              'Gagal memuat data awal dari server (${e.statusCode}): ${e.message}';
        }
      } on LocalDatabaseException catch (e) {
        bootstrapError = e.userMessage;
      } on SocketException {
        bootstrapError = 'Data awal belum berhasil dimuat karena koneksi ke server terputus. Tekan "Coba lagi" di beranda.';
      } catch (e) {
        debugPrint('Bootstrap error after login: $e');
        bootstrapError = 'Data awal belum berhasil dimuat. Tekan "Coba lagi" di beranda untuk menyinkronkan.';
      }

      if (mounted) {
        widget.onLoginSuccess(session, bootstrapError: bootstrapError);
      }
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = e.message;
        });
      }
    } on SocketException {
      if (mounted) {
        final target = _baseUrlController.text.trim();
        setState(() {
          _errorMessage = target.contains('10.0.2.2')
              ? 'Tidak dapat terhubung ke server API ($target). Alamat 10.0.2.2 hanya untuk Emulator Android; untuk HP fisik via USB gunakan http://127.0.0.1:8000 (jalankan adb reverse tcp:8000 tcp:8000).'
              : 'Tidak dapat terhubung ke server API ($target). Pastikan server Laravel aktif di port 8000 dan koneksi/USB reverse sudah terpasang.';
        });
      }
    } on http.ClientException {
      if (mounted) {
        final target = _baseUrlController.text.trim();
        setState(() {
          _errorMessage = target.contains('10.0.2.2')
              ? 'Gagal menghubungi server API ($target). Untuk HP fisik via USB gunakan http://127.0.0.1:8000 (dengan adb reverse tcp:8000 tcp:8000).'
              : 'Gagal menghubungi server API ($target). Periksa koneksi jaringan dan Server URL API.';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = e.toString();
        });
      }
    } finally {
      if (mounted) {
        setState(() {
          _isLoading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final semantic = context.semanticColors;

    return Scaffold(
      appBar: AppBar(
        title: const FieldBrandTitle(title: 'Masuk Petugas'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: FieldStatusPill(
              label: 'Offline-First',
              icon: Icons.offline_pin_outlined,
              foreground: semantic.onSuccessContainer,
              background: semantic.successContainer,
            ),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Container(
                                width: 48,
                                height: 48,
                                decoration: BoxDecoration(
                                  color: theme.colorScheme.primaryContainer,
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Icon(
                                  Icons.eco_rounded,
                                  size: 28,
                                  color: theme.colorScheme.primary,
                                ),
                              ),
                              const SizedBox(width: 14),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'Durian Farm Lapangan',
                                      style:
                                          theme.textTheme.titleLarge?.copyWith(
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      'Catatan kebun tetap jalan meski tanpa sinyal',
                                      style:
                                          theme.textTheme.bodyMedium?.copyWith(
                                        color:
                                            theme.colorScheme.onSurfaceVariant,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          if (widget.databaseInitError != null &&
                              widget.databaseInitError!.isNotEmpty) ...[
                            const SizedBox(height: 16),
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: theme.colorScheme.errorContainer,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Icon(
                                    Icons.warning_amber_rounded,
                                    color: theme.colorScheme.onErrorContainer,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      widget.databaseInitError!,
                                      style: TextStyle(
                                        fontSize: 13,
                                        color:
                                            theme.colorScheme.onErrorContainer,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                          const SizedBox(height: 24),
                          TextFormField(
                            controller: _emailController,
                            keyboardType: TextInputType.emailAddress,
                            textInputAction: TextInputAction.next,
                            autocorrect: false,
                            enableSuggestions: false,
                            decoration: const InputDecoration(
                              labelText: 'Email',
                              hintText: 'petugas@durianfarm.id',
                              prefixIcon: Icon(Icons.email_outlined),
                            ),
                            validator: (v) => (v == null || !v.contains('@'))
                                ? 'Masukkan email yang valid'
                                : null,
                          ),
                          const SizedBox(height: 16),
                          TextFormField(
                            controller: _passwordController,
                            obscureText: _obscurePassword,
                            textInputAction: TextInputAction.done,
                            onFieldSubmitted: (_) {
                              if (!_isLoading) _submit();
                            },
                            decoration: InputDecoration(
                              labelText: 'Kata Sandi',
                              prefixIcon: const Icon(Icons.lock_outline),
                              suffixIcon: IconButton(
                                tooltip: _obscurePassword
                                    ? 'Tampilkan kata sandi'
                                    : 'Sembunyikan kata sandi',
                                onPressed: () => setState(
                                  () => _obscurePassword = !_obscurePassword,
                                ),
                                icon: Icon(
                                  _obscurePassword
                                      ? Icons.visibility_outlined
                                      : Icons.visibility_off_outlined,
                                ),
                              ),
                            ),
                            validator: (v) => (v == null || v.isEmpty)
                                ? 'Kata sandi wajib diisi'
                                : null,
                          ),
                          if (_errorMessage != null) ...[
                            const SizedBox(height: 14),
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: theme.colorScheme.errorContainer,
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Icon(
                                    Icons.error_outline,
                                    size: 18,
                                    color: theme.colorScheme.onErrorContainer,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _errorMessage!,
                                      style: TextStyle(
                                        fontSize: 13,
                                        color:
                                            theme.colorScheme.onErrorContainer,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                          const SizedBox(height: 20),
                          FilledButton.icon(
                            onPressed: _isLoading ? null : _submit,
                            icon: _isLoading
                                ? SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: theme.colorScheme.onPrimary,
                                    ),
                                  )
                                : const Icon(Icons.login),
                            label: Text(
                              _isLoading
                                  ? 'Memproses...'
                                  : 'Masuk ke Aplikasi',
                            ),
                          ),
                          if (!kReleaseMode) ...[
                            const SizedBox(height: 16),
                            Divider(color: semantic.divider),
                            const SizedBox(height: 4),
                            Theme(
                              data: theme.copyWith(
                                dividerColor: Colors.transparent,
                              ),
                              child: ExpansionTile(
                                key: ValueKey(
                                  'conn-exp-$_showConnectionSettings',
                                ),
                                initiallyExpanded: _showConnectionSettings,
                                onExpansionChanged: (open) => setState(
                                  () => _showConnectionSettings = open,
                                ),
                                tilePadding: EdgeInsets.zero,
                                leading: Icon(
                                  Icons.dns_outlined,
                                  size: 20,
                                  color: theme.colorScheme.onSurfaceVariant,
                                ),
                                title: Text(
                                  'Pengaturan Koneksi Server',
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    color: theme.colorScheme.onSurfaceVariant,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                                childrenPadding: const EdgeInsets.only(top: 8),
                                children: [
                                  TextFormField(
                                    controller: _baseUrlController,
                                    keyboardType: TextInputType.url,
                                    textInputAction: TextInputAction.next,
                                    autocorrect: false,
                                    decoration: const InputDecoration(
                                      labelText: 'Server URL API',
                                      hintText: 'http://127.0.0.1:8000',
                                      prefixIcon: Icon(Icons.dns_outlined),
                                    ),
                                    validator: (v) =>
                                        (v == null || v.trim().isEmpty)
                                        ? 'Server URL wajib diisi'
                                        : null,
                                  ),
                                  if (kDebugMode) ...[
                                    const SizedBox(height: 8),
                                    Wrap(
                                      spacing: 8,
                                      runSpacing: 4,
                                      children: [
                                        ActionChip(
                                          label: const Text(
                                            'HP USB (127.0.0.1)',
                                          ),
                                          onPressed: () => setState(() {
                                            _baseUrlController.text =
                                                'http://127.0.0.1:8000';
                                          }),
                                        ),
                                        ActionChip(
                                          label: const Text(
                                            'Emulator (10.0.2.2)',
                                          ),
                                          onPressed: () => setState(() {
                                            _baseUrlController.text =
                                                'http://10.0.2.2:8000';
                                          }),
                                        ),
                                      ],
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

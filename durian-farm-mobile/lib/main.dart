import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'data/local/database_factory_initializer.dart';
import 'data/local/local_database.dart';
import 'data/models/models.dart';
import 'data/repositories/auth_repository.dart';
import 'data/repositories/offline_sync_repository.dart';
import 'data/services/api_client.dart';
import 'data/services/session_storage.dart';
import 'ui/core/app_theme.dart';
import 'ui/features/auth/login_screen.dart';
import 'ui/features/dashboard/dashboard_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  String? initError;
  try {
    initializeDatabaseFactory();
  } catch (e) {
    initError = e.toString();
  }
  runApp(DurianFarmApp(databaseInitError: initError));
}

class DurianFarmApp extends StatefulWidget {
  const DurianFarmApp({super.key, this.databaseInitError});

  final String? databaseInitError;

  @override
  State<DurianFarmApp> createState() => _DurianFarmAppState();
}

class _DurianFarmAppState extends State<DurianFarmApp> {
  late final LocalDatabase _localDatabase;
  late final ApiClient _apiClient;
  late final SessionStorage _sessionStorage;
  late final AuthRepository _authRepository;
  late final OfflineSyncRepository _syncRepository;

  AuthSession? _session;
  String? _initialSyncError;
  bool _restoring = true;
  ThemeMode _themeMode = ThemeMode.system;

  static const _themePrefKey = 'durian_mobile_theme_mode';

  @override
  void initState() {
    super.initState();
    _initialSyncError = widget.databaseInitError;
    _localDatabase = LocalDatabase();
    _apiClient = ApiClient();
    _sessionStorage = SessionStorage();
    _authRepository = AuthRepository(
      apiClient: _apiClient,
      sessionStorage: _sessionStorage,
      localDatabase: _localDatabase,
    );
    _syncRepository = OfflineSyncRepository(
      localDatabase: _localDatabase,
      apiClient: _apiClient,
      sessionStorage: _sessionStorage,
    );
    _loadThemePreference();
    _restoreSession();
  }

  Future<void> _loadThemePreference() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_themePrefKey);
      if (!mounted) return;
      setState(() {
        _themeMode = switch (raw) {
          'light' => ThemeMode.light,
          'dark' => ThemeMode.dark,
          _ => ThemeMode.system,
        };
      });
    } catch (_) {
      // Ignore theme preference errors gracefully.
    }
  }

  Future<void> _updateThemeMode(ThemeMode next) async {
    setState(() => _themeMode = next);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_themePrefKey, next.name);
    } catch (_) {
      // Ignore storage failures silently.
    }
  }

  Future<void> _restoreSession() async {
    final saved = await _authRepository.restoreSession();
    if (mounted) {
      setState(() {
        _session = saved;
        _restoring = false;
      });
    }
    if (saved != null) {
      try {
        await _syncRepository.recoverInterruptedOnStartup();
      } catch (e) {
        debugPrint('Startup lease recovery error: $e');
        if (mounted && _initialSyncError == null) {
          setState(() {
            _initialSyncError = e.toString();
          });
        }
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Durian Farm Mobile',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: _themeMode,
      home: _restoring
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : _session == null
              ? LoginScreen(
                  authRepository: _authRepository,
                  syncRepository: _syncRepository,
                  databaseInitError: widget.databaseInitError,
                  onLoginSuccess: (session, {String? bootstrapError}) =>
                      setState(() {
                    _session = session;
                    _initialSyncError =
                        bootstrapError ?? widget.databaseInitError;
                  }),
                )
              : DashboardScreen(
                  session: _session!,
                  authRepository: _authRepository,
                  syncRepository: _syncRepository,
                  initialSyncError: _initialSyncError,
                  themeMode: _themeMode,
                  onThemeModeChanged: _updateThemeMode,
                  onLogout: () => setState(() {
                    _session = null;
                    _initialSyncError = widget.databaseInitError;
                  }),
                ),
    );
  }
}

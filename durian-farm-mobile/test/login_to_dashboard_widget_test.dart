import 'dart:convert';
import 'package:durian_farm_mobile/data/local/local_database.dart';
import 'package:durian_farm_mobile/data/models/models.dart';
import 'package:durian_farm_mobile/data/repositories/auth_repository.dart';
import 'package:durian_farm_mobile/data/repositories/offline_sync_repository.dart';
import 'package:durian_farm_mobile/data/services/api_client.dart';
import 'package:durian_farm_mobile/data/services/session_storage.dart';
import 'package:durian_farm_mobile/ui/features/auth/login_screen.dart';
import 'package:durian_farm_mobile/ui/features/dashboard/dashboard_screen.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

void main() {
  const connectivityMethodChannel =
      MethodChannel('dev.fluttercommunity.plus/connectivity');
  const connectivityEventChannel =
      MethodChannel('dev.fluttercommunity.plus/connectivity_status');

  setUpAll(() {
    TestWidgetsFlutterBinding.ensureInitialized();
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfi;
  });

  setUp(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(connectivityMethodChannel, (call) async {
      if (call.method == 'check') {
        return <String>['wifi'];
      }
      return null;
    });
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(connectivityEventChannel, (call) async {
      return null;
    });
  });

  tearDown(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(connectivityMethodChannel, null);
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(connectivityEventChannel, null);
  });

  testWidgets(
    'authenticates via LoginScreen and navigates into DashboardScreen with synced data',
    (WidgetTester tester) async {
      SharedPreferences.setMockInitialValues({});
      final vault = InMemorySecureVault();
      final sessionStorage = SessionStorage(vault: vault);
      final localDb = LocalDatabase(databasePathOverride: inMemoryDatabasePath);

      final mockHttp = MockClient((request) async {
        if (request.url.path == '/api/v1/auth/login') {
          return http.Response(
            jsonEncode({
              'success': true,
              'message': 'Login berhasil',
              'data': {
                'token': 'test-sanctum-token',
                'token_type': 'Bearer',
                'user': {
                  'id': 'usr-super-1',
                  'name': 'Super Administrator',
                  'email': 'superadmin@durianfarm.test',
                },
                'roles': ['super_admin'],
              },
            }),
            200,
          );
        }

        if (request.url.path == '/api/v1/sync/bootstrap') {
          return http.Response(
            jsonEncode({
              'success': true,
              'message': 'Bootstrap berhasil',
              'data': {
                'server_time': '2026-11-25T16:00:00Z',
                'villages': [
                  {
                    'id': 'vil-1',
                    'name': 'Desa Cikidang',
                    'updated_at': '2026-11-25T00:00:00Z',
                  },
                ],
                'blocks': [
                  {
                    'id': 'blk-1',
                    'village_id': 'vil-1',
                    'name': 'Blok A',
                    'updated_at': '2026-11-25T00:00:00Z',
                  },
                ],
                'gardens': [
                  {
                    'id': 'grd-1',
                    'block_id': 'blk-1',
                    'name': 'Kebun Durian Bukit Makmur',
                    'area_m2': 25000,
                    'area_hectares': 2.5,
                    'updated_at': '2026-11-25T00:00:00Z',
                  },
                ],
                'durian_varieties': [
                  {
                    'id': 'var-1',
                    'code': 'MK',
                    'name': 'Musang King',
                    'updated_at': '2026-11-25T00:00:00Z',
                  },
                ],
                'product_categories': [],
                'agricultural_products': [],
                'trees': [
                  {
                    'id': 'tree-1',
                    'garden_id': 'grd-1',
                    'variety_id': 'var-1',
                    'tree_code': 'MK-001',
                    'tree_name': 'Pohon Musang King Inti 1',
                    'status': 'active',
                    'updated_at': '2026-11-25T00:00:00Z',
                  },
                ],
                'harvest_seasons': [],
                'harvest_sessions': [],
              },
            }),
            200,
          );
        }

        return http.Response(jsonEncode({'success': true, 'data': {}}), 200);
      });

      final apiClient = ApiClient(httpClient: mockHttp);
      final authRepository = AuthRepository(
        apiClient: apiClient,
        sessionStorage: sessionStorage,
        localDatabase: localDb,
      );
      final syncRepository = OfflineSyncRepository(
        localDatabase: localDb,
        apiClient: apiClient,
        sessionStorage: sessionStorage,
      );

      AuthSession? activeSession;

      await tester.pumpWidget(
        MaterialApp(
          home: StatefulBuilder(
            builder: (context, setState) {
              if (activeSession == null) {
                return LoginScreen(
                  authRepository: authRepository,
                  syncRepository: syncRepository,
                  onLoginSuccess: (s, {String? bootstrapError}) =>
                      setState(() => activeSession = s),
                );
              }
              return DashboardScreen(
                session: activeSession!,
                authRepository: authRepository,
                syncRepository: syncRepository,
                onLogout: () => setState(() => activeSession = null),
              );
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      final fields = find.byType(TextFormField);
      expect(fields, findsNWidgets(2));

      await tester.enterText(fields.at(0), 'superadmin@durianfarm.test');
      await tester.enterText(fields.at(1), 'DemoPassword123!');

      // Trigger login -> bootstrap -> DashboardScreen mount -> local SQLite load
      await tester.ensureVisible(find.text('Masuk ke Aplikasi'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Masuk ke Aplikasi'));
      for (var i = 0; i < 6; i++) {
        await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 100)),
        );
        await tester.pump();
      }
      await tester.pumpAndSettle();

      expect(
        find.textContaining('Halo, Super Administrator'),
        findsOneWidget,
      );
      expect(
        find.textContaining('superadmin@durianfarm.test'),
        findsOneWidget,
      );
      expect(find.text('Kebun Durian Bukit Makmur'), findsWidgets);
      expect(find.textContaining('25.000 m²'), findsOneWidget);
      expect(find.text('Beranda'), findsOneWidget);
      expect(find.text('Pohon'), findsOneWidget);
      expect(find.text('Scan QR'), findsOneWidget);
      expect(find.text('Kirim'), findsOneWidget);
    },
  );
}

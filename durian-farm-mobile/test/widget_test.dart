import 'package:durian_farm_mobile/main.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets('shows login screen when no auth session is stored', (
    WidgetTester tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});

    await tester.pumpWidget(const DurianFarmApp());
    await tester.pumpAndSettle();

    expect(find.text('Durian Farm Lapangan'), findsOneWidget);
    expect(find.text('Masuk ke Aplikasi'), findsOneWidget);
  });
}

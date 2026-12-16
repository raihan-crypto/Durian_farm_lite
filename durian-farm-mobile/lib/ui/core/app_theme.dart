import 'package:material_ui/material_ui.dart';

/// Semantic colors matching DESIGN_SPEC.md §7.1 (Botanical Field Ledger)
/// for Light and Dark themes with verified WCAG 2.2 AA contrast.
@immutable
class AppSemanticColors extends ThemeExtension<AppSemanticColors> {
  const AppSemanticColors({
    required this.success,
    required this.onSuccess,
    required this.successContainer,
    required this.onSuccessContainer,
    required this.warning,
    required this.onWarning,
    required this.warningContainer,
    required this.onWarningContainer,
    required this.info,
    required this.onInfo,
    required this.infoContainer,
    required this.onInfoContainer,
    required this.divider,
  });

  final Color success;
  final Color onSuccess;
  final Color successContainer;
  final Color onSuccessContainer;

  final Color warning;
  final Color onWarning;
  final Color warningContainer;
  final Color onWarningContainer;

  final Color info;
  final Color onInfo;
  final Color infoContainer;
  final Color onInfoContainer;

  final Color divider;

  static const light = AppSemanticColors(
    success: Color(0xFF285E3B),
    onSuccess: Color(0xFFFFFFFF),
    successContainer: Color(0xFFE7F2EB),
    onSuccessContainer: Color(0xFF163822),
    warning: Color(0xFF785312),
    onWarning: Color(0xFFFFFFFF),
    warningContainer: Color(0xFFF8F0DC),
    onWarningContainer: Color(0xFF473007),
    info: Color(0xFF2C5875),
    onInfo: Color(0xFFFFFFFF),
    infoContainer: Color(0xFFE8F1F7),
    onInfoContainer: Color(0xFF173549),
    divider: Color(0xFFE2E4DC),
  );

  static const dark = AppSemanticColors(
    success: Color(0xFF92C9A4),
    onSuccess: Color(0xFF102819),
    successContainer: Color(0xFF1D3324),
    onSuccessContainer: Color(0xFFD5EEDD),
    warning: Color(0xFFE5C478),
    onWarning: Color(0xFF2E1E04),
    warningContainer: Color(0xFF332915),
    onWarningContainer: Color(0xFFF5E3B8),
    info: Color(0xFF98C4E0),
    onInfo: Color(0xFF102636),
    infoContainer: Color(0xFF1B2E3B),
    onInfoContainer: Color(0xFFD6E9F5),
    divider: Color(0xFF2A332C),
  );

  @override
  AppSemanticColors copyWith({
    Color? success,
    Color? onSuccess,
    Color? successContainer,
    Color? onSuccessContainer,
    Color? warning,
    Color? onWarning,
    Color? warningContainer,
    Color? onWarningContainer,
    Color? info,
    Color? onInfo,
    Color? infoContainer,
    Color? onInfoContainer,
    Color? divider,
  }) {
    return AppSemanticColors(
      success: success ?? this.success,
      onSuccess: onSuccess ?? this.onSuccess,
      successContainer: successContainer ?? this.successContainer,
      onSuccessContainer: onSuccessContainer ?? this.onSuccessContainer,
      warning: warning ?? this.warning,
      onWarning: onWarning ?? this.onWarning,
      warningContainer: warningContainer ?? this.warningContainer,
      onWarningContainer: onWarningContainer ?? this.onWarningContainer,
      info: info ?? this.info,
      onInfo: onInfo ?? this.onInfo,
      infoContainer: infoContainer ?? this.infoContainer,
      onInfoContainer: onInfoContainer ?? this.onInfoContainer,
      divider: divider ?? this.divider,
    );
  }

  @override
  AppSemanticColors lerp(ThemeExtension<AppSemanticColors>? other, double t) {
    if (other is! AppSemanticColors) return this;
    return AppSemanticColors(
      success: Color.lerp(success, other.success, t) ?? success,
      onSuccess: Color.lerp(onSuccess, other.onSuccess, t) ?? onSuccess,
      successContainer:
          Color.lerp(successContainer, other.successContainer, t) ??
              successContainer,
      onSuccessContainer:
          Color.lerp(onSuccessContainer, other.onSuccessContainer, t) ??
              onSuccessContainer,
      warning: Color.lerp(warning, other.warning, t) ?? warning,
      onWarning: Color.lerp(onWarning, other.onWarning, t) ?? onWarning,
      warningContainer:
          Color.lerp(warningContainer, other.warningContainer, t) ??
              warningContainer,
      onWarningContainer:
          Color.lerp(onWarningContainer, other.onWarningContainer, t) ??
              onWarningContainer,
      info: Color.lerp(info, other.info, t) ?? info,
      onInfo: Color.lerp(onInfo, other.onInfo, t) ?? onInfo,
      infoContainer:
          Color.lerp(infoContainer, other.infoContainer, t) ?? infoContainer,
      onInfoContainer: Color.lerp(onInfoContainer, other.onInfoContainer, t) ??
          onInfoContainer,
      divider: Color.lerp(divider, other.divider, t) ?? divider,
    );
  }
}

class AppTheme {
  static const Color primaryLight = Color(0xFF2B593F);
  static const Color primaryDark = Color(0xFF8FC09E);

  static ThemeData light() {
    const scheme = ColorScheme(
      brightness: Brightness.light,
      primary: primaryLight,
      onPrimary: Color(0xFFFFFFFF),
      primaryContainer: Color(0xFFE6EFE9),
      onPrimaryContainer: Color(0xFF18201A),
      secondary: Color(0xFF4E5A50),
      onSecondary: Color(0xFFFFFFFF),
      secondaryContainer: Color(0xFFEFEFE9),
      onSecondaryContainer: Color(0xFF18201A),
      tertiary: Color(0xFF2C5875),
      onTertiary: Color(0xFFFFFFFF),
      error: Color(0xFF9E362F),
      onError: Color(0xFFFFFFFF),
      errorContainer: Color(0xFFFBECEB),
      onErrorContainer: Color(0xFF5C1A16),
      surface: Color(0xFFFFFFFF),
      onSurface: Color(0xFF18201A),
      surfaceContainerLowest: Color(0xFFFFFFFF),
      surfaceContainerLow: Color(0xFFF7F6F2),
      surfaceContainer: Color(0xFFF7F6F2),
      surfaceContainerHigh: Color(0xFFEFEFE9),
      surfaceContainerHighest: Color(0xFFEFEFE9),
      onSurfaceVariant: Color(0xFF4E5A50),
      outline: Color(0xFF727E74),
      outlineVariant: Color(0xFFE2E4DC),
    );

    return _buildTheme(
      scheme: scheme,
      scaffoldBg: const Color(0xFFF7F6F2),
      semantic: AppSemanticColors.light,
    );
  }

  static ThemeData dark() {
    const scheme = ColorScheme(
      brightness: Brightness.dark,
      primary: primaryDark,
      onPrimary: Color(0xFF102819),
      primaryContainer: Color(0xFF1E2D23),
      onPrimaryContainer: Color(0xFFECEFE9),
      secondary: Color(0xFFA8B3AA),
      onSecondary: Color(0xFF121613),
      secondaryContainer: Color(0xFF212923),
      onSecondaryContainer: Color(0xFFECEFE9),
      tertiary: Color(0xFF98C4E0),
      onTertiary: Color(0xFF102636),
      error: Color(0xFFF29E95),
      onError: Color(0xFF3D120F),
      errorContainer: Color(0xFF3D1C19),
      onErrorContainer: Color(0xFFFAD8D4),
      surface: Color(0xFF191F1B),
      onSurface: Color(0xFFECEFE9),
      surfaceContainerLowest: Color(0xFF121613),
      surfaceContainerLow: Color(0xFF191F1B),
      surfaceContainer: Color(0xFF191F1B),
      surfaceContainerHigh: Color(0xFF212923),
      surfaceContainerHighest: Color(0xFF212923),
      onSurfaceVariant: Color(0xFFA8B3AA),
      outline: Color(0xFF869489),
      outlineVariant: Color(0xFF2A332C),
    );

    return _buildTheme(
      scheme: scheme,
      scaffoldBg: const Color(0xFF121613),
      semantic: AppSemanticColors.dark,
    );
  }

  static ThemeData _buildTheme({
    required ColorScheme scheme,
    required Color scaffoldBg,
    required AppSemanticColors semantic,
  }) {
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: scaffoldBg,
      extensions: [semantic],
      appBarTheme: AppBarTheme(
        backgroundColor: scheme.surface,
        foregroundColor: scheme.onSurface,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: Border(
          bottom: BorderSide(color: semantic.divider),
        ),
      ),
      cardTheme: CardThemeData(
        elevation: 0,
        color: scheme.surface,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
          side: BorderSide(color: semantic.divider),
        ),
      ),
      dividerTheme: DividerThemeData(
        color: semantic.divider,
        thickness: 1,
        space: 1,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: scheme.surface,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: scheme.outline),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: scheme.outline),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(8),
          borderSide: BorderSide(color: scheme.primary, width: 2),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(48, 48),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(48, 48),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(8),
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          minimumSize: const Size(48, 48),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        ),
      ),
      iconButtonTheme: IconButtonThemeData(
        style: IconButton.styleFrom(
          minimumSize: const Size(48, 48),
          tapTargetSize: MaterialTapTargetSize.padded,
        ),
      ),
      chipTheme: ChipThemeData(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(8),
        ),
        side: BorderSide(color: semantic.divider),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: scheme.surface,
        surfaceTintColor: Colors.transparent,
        indicatorColor: scheme.primaryContainer,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
      ),
    );
  }
}

extension AppSemanticContext on BuildContext {
  AppSemanticColors get semanticColors =>
      Theme.of(this).extension<AppSemanticColors>() ?? AppSemanticColors.light;
}

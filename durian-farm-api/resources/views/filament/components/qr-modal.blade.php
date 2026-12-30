@php
    $printLabelCode = $tree->printLabelCode();
    $codePrefix = '';
    $codeNumber = '';
    if ($printLabelCode && preg_match('/^([A-Za-z]{1,8})(\d{2,})$/', $printLabelCode, $m)) {
        $codePrefix = strtoupper($m[1]);
        $codeNumber = $m[2];
    }
    $prefixFontSize = strlen($codePrefix) >= 3 ? '2.15rem' : (strlen($codePrefix) === 2 ? '2.6rem' : '2.9rem');
@endphp
<div class="flex flex-col items-center justify-center p-4 text-center space-y-4">
    <div style="width: 100%; overflow-x: auto; display: flex;">
        <div
            style="
                margin-inline: auto;
                flex-shrink: 0;
                width: clamp(276px, 100%, 360px);
                aspect-ratio: 85.6 / 53.98;
                padding: 0 14px;
                background: #ffffff;
                color: #000000;
                border: 1.5px solid #18201a;
                border-radius: 8px;
                display: flex;
                flex-direction: row;
                align-items: center;
                justify-content: center;
                gap: 5px;
            "
            aria-label="Pratinjau label fisik pohon"
        >
            <div style="width: 50.23%; aspect-ratio: 1 / 1; flex-shrink: 0; background: #ffffff;">
                {!! $svg !!}
            </div>
            @if ($codePrefix !== '' && $codeNumber !== '')
                <div
                    style="
                        margin: 0;
                        min-width: 63px;
                        color: #000000;
                        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
                        font-weight: 800;
                        line-height: 0.84;
                        display: inline-flex;
                        flex-direction: column;
                        align-items: center;
                        justify-content: center;
                        text-align: center;
                        gap: 2px;
                    "
                    aria-label="Kode label {{ $printLabelCode }}"
                >
                    <span style="font-size: {{ $prefixFontSize }}; letter-spacing: 0.03em; white-space: nowrap;">{{ $codePrefix }}</span>
                    <span style="font-size: 3.9rem; font-variant-numeric: tabular-nums; white-space: nowrap;">{{ $codeNumber }}</span>
                </div>
            @else
                <p
                    style="
                        margin: 0;
                        color: #000000;
                        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
                        font-size: 2rem;
                        font-weight: 800;
                        line-height: 1;
                        white-space: nowrap;
                    "
                >
                    {{ $printLabelCode ?: '—' }}
                </p>
            @endif
        </div>
    </div>

    <div>
        <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">
            {{ $tree->tree_code }} - {{ $tree->tree_name ?? 'Pohon Durian' }}
        </h3>
        <p class="text-xs text-gray-500 mt-1">
            Label Fisik: {{ $printLabelCode ?? 'Belum tersedia' }} | Kebun: {{ $tree->garden->name ?? '-' }} | Varietas: {{ $tree->variety->name ?? '-' }}
        </p>
    </div>

    <div class="w-full bg-gray-50 dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700 text-left">
        <label class="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">URL Publik QR Code:</label>
        <div class="flex items-center space-x-2">
            <input type="text" readonly value="{{ $url }}" class="w-full text-xs bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded px-2 py-1 text-gray-700 dark:text-gray-300 font-mono select-all">
        </div>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
        <a href="{{ $url }}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors shadow-sm">
            <svg class="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
            Buka Halaman Publik
        </a>

        <a href="/api/v1/trees/{{ $tree->id }}/qr-code/image?format=png&download=1" download="qr-{{ $tree->tree_code }}.png" class="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors shadow-sm">
            <svg class="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
            Unduh Gambar PNG
        </a>
    </div>
</div>

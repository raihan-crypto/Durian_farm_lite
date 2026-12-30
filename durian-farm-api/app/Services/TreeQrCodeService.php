<?php

namespace App\Services;

use App\Models\Tree;
use App\Models\TreeQrCode;
use BaconQrCode\Encoder\Encoder;
use Endroid\QrCode\Bacon\ErrorCorrectionLevelConverter;
use Endroid\QrCode\Builder\Builder;
use Endroid\QrCode\ErrorCorrectionLevel;
use Endroid\QrCode\RoundBlockSizeMode;
use Endroid\QrCode\Writer\PngWriter;
use Endroid\QrCode\Writer\Result\GdResult;
use Endroid\QrCode\Writer\Result\ResultInterface;
use Endroid\QrCode\Writer\SvgWriter;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

class TreeQrCodeService
{
    /**
     * Length of the random, non-guessable public token (SRS 10.1 point 3).
     */
    public const TOKEN_LENGTH = 40;

    /**
     * Check whether a token has a valid public token format before touching the database.
     */
    public function isValidTokenFormat(string $token): bool
    {
        return (bool) preg_match('/^[A-Za-z0-9]{'.self::TOKEN_LENGTH.'}$/', $token);
    }

    /**
     * Build the public URL that is encoded inside the QR Code.
     */
    public function publicUrl(string $token): string
    {
        $baseUrl = rtrim((string) config('app.url'), '/');
        $prefix = trim((string) config('durian.public_tree.path_prefix', 't'), '/');

        return "{$baseUrl}/{$prefix}/{$token}";
    }

    /**
     * Get the existing QR Code of a tree or create the first one atomically.
     */
    public function ensureForTree(Tree $tree): TreeQrCode
    {
        $existing = TreeQrCode::query()->where('tree_id', $tree->id)->first();

        if ($existing) {
            return $existing;
        }

        $token = $this->generateUniqueToken();

        try {
            return TreeQrCode::firstOrCreate(
                ['tree_id' => $tree->id],
                [
                    'public_token' => $token,
                    'qr_code' => $this->publicUrl($token),
                    'generated_at' => now(),
                    'is_active' => true,
                ]
            );
        } catch (UniqueConstraintViolationException) {
            return TreeQrCode::query()->where('tree_id', $tree->id)->firstOrFail();
        }
    }

    /**
     * Replace the token of a QR Code. The previous token immediately stops working (SRS 10.1 point 6).
     */
    public function regenerate(TreeQrCode $qrCode): TreeQrCode
    {
        $token = $this->generateUniqueToken();

        $qrCode->update([
            'public_token' => $token,
            'qr_code' => $this->publicUrl($token),
            'generated_at' => now(),
            'is_active' => true,
        ]);

        return $qrCode->refresh();
    }

    /**
     * Per-request cache of trimmed raster logo PNG bytes + dimensions keyed by path.
     *
     * @var array<string, array{bytes: string, src_width: int, src_height: int, mime: string}>
     */
    protected array $trimmedLogoCache = [];

    /**
     * Render the QR Code image as SVG or PNG with ECC Level H, >= 4-module quiet zone,
     * and centered authorized Telkom University logo when available.
     */
    public function render(TreeQrCode $qrCode, string $format = 'svg', int $size = 300): ResultInterface
    {
        $writer = $format === 'png' ? new PngWriter : new SvgWriter;
        [$innerSize, $margin, $blockSize] = $this->computeQuietZoneDimensions((string) $qrCode->qr_code, $size);
        $logoInfo = $this->resolveAuthorizedLogo($innerSize);

        $result = (new Builder(
            writer: $writer,
            data: $qrCode->qr_code,
            errorCorrectionLevel: ErrorCorrectionLevel::High,
            size: $innerSize,
            margin: $margin,
            roundBlockSizeMode: RoundBlockSizeMode::Margin,
        ))->build();

        if ($logoInfo !== null) {
            if ($format === 'png' && $result instanceof GdResult && $logoInfo['mime'] !== 'image/svg+xml') {
                return $this->embedLogoIntoPngResult($result, $logoInfo, $blockSize);
            }

            if ($format === 'svg') {
                return $this->embedLogoIntoSvgResult($result, $logoInfo, $blockSize);
            }
        }

        return $result;
    }

    /**
     * Compute integer module-aligned inner size and 4-module quiet zone margin.
     *
     * @return array{0: int, 1: int, 2: int}
     */
    protected function computeQuietZoneDimensions(string $data, int $requestedSize): array
    {
        $baconEcc = ErrorCorrectionLevelConverter::convertToBaconErrorCorrectionLevel(ErrorCorrectionLevel::High);
        $blockCount = Encoder::encode($data, $baconEcc, 'UTF-8')->getMatrix()->getWidth();
        $blockSize = max(2, (int) floor($requestedSize / max(1, $blockCount)));
        $innerSize = $blockSize * $blockCount;
        $margin = $blockSize * 4;

        return [$innerSize, $margin, $blockSize];
    }

    /**
     * Resolve the authorized Telkom University logo file if present on disk,
     * trimming transparent edge margins and sizing <= 15% width / <= 22% height of inner QR.
     *
     * @return array{path: string, width: int, height: int, mime: string, bytes: string}|null
     */
    protected function resolveAuthorizedLogo(int $innerSize): ?array
    {
        $configuredPath = (string) config('durian.qr_label.logo_path', '');
        $candidates = array_filter([
            $configuredPath,
            resource_path('assets/telkom-university-logo.svg'),
            resource_path('assets/telkom-university-logo.png'),
        ]);

        $logoPath = null;
        foreach ($candidates as $candidate) {
            if (is_file($candidate) && is_readable($candidate)) {
                $logoPath = $candidate;
                break;
            }
        }

        if ($logoPath === null) {
            return null;
        }

        $maxWidth = max(8, (int) floor($innerSize * 0.15));
        $maxHeight = max(12, (int) floor($innerSize * 0.22));
        $ext = strtolower(pathinfo($logoPath, PATHINFO_EXTENSION));
        if ($ext === 'svg') {
            $rawBytes = @file_get_contents($logoPath);
            if ($rawBytes === false || $rawBytes === '') {
                return null;
            }

            return [
                'path' => $logoPath,
                'width' => $maxWidth,
                'height' => $maxWidth,
                'mime' => 'image/svg+xml',
                'bytes' => $rawBytes,
            ];
        }

        $raster = $this->loadNormalizedRasterLogo($logoPath);
        if ($raster === null) {
            return null;
        }

        $srcW = (float) $raster['src_width'];
        $srcH = (float) $raster['src_height'];
        $scale = min($maxWidth / $srcW, $maxHeight / $srcH);

        return [
            'path' => $logoPath,
            'width' => max(8, (int) round($srcW * $scale)),
            'height' => max(8, (int) round($srcH * $scale)),
            'mime' => $raster['mime'],
            'bytes' => $raster['bytes'],
        ];
    }

    /**
     * Load a raster logo, crop empty transparent edges without altering artwork,
     * and encode clean PNG bytes so SVG and GD outputs work identically.
     *
     * @return array{bytes: string, src_width: int, src_height: int, mime: string}|null
     */
    protected function loadNormalizedRasterLogo(string $logoPath): ?array
    {
        $cacheKey = $logoPath.':'.(@filemtime($logoPath) ?: 0);
        if (isset($this->trimmedLogoCache[$cacheKey])) {
            return $this->trimmedLogoCache[$cacheKey];
        }

        $rawBytes = @file_get_contents($logoPath);
        if ($rawBytes === false || $rawBytes === '') {
            return null;
        }

        if (extension_loaded('gd')) {
            $src = @imagecreatefromstring($rawBytes);
            if ($src !== false) {
                $w = imagesx($src);
                $h = imagesy($src);
                [$minX, $minY, $maxX, $maxY] = [$w, $h, -1, -1];

                for ($y = 0; $y < $h; $y++) {
                    for ($x = 0; $x < $w; $x++) {
                        $alpha = (imagecolorat($src, $x, $y) >> 24) & 0x7F;
                        if ($alpha < 120) {
                            $minX = min($minX, $x);
                            $maxX = max($maxX, $x);
                            $minY = min($minY, $y);
                            $maxY = max($maxY, $y);
                        }
                    }
                }

                $cropX = $maxX >= $minX ? $minX : 0;
                $cropY = $maxY >= $minY ? $minY : 0;
                $cropW = $maxX >= $minX ? ($maxX - $minX + 1) : $w;
                $cropH = $maxY >= $minY ? ($maxY - $minY + 1) : $h;

                $cropped = imagecreatetruecolor($cropW, $cropH);
                if ($cropped !== false) {
                    imagealphablending($cropped, false);
                    imagesavealpha($cropped, true);
                    $transparent = imagecolorallocatealpha($cropped, 255, 255, 255, 127);
                    imagefill($cropped, 0, 0, $transparent);
                    imagecopy($cropped, $src, 0, 0, $cropX, $cropY, $cropW, $cropH);

                    ob_start();
                    imagepng($cropped);
                    $pngBytes = ob_get_clean();
                    imagedestroy($cropped);
                    imagedestroy($src);

                    if (is_string($pngBytes) && $pngBytes !== '') {
                        return $this->trimmedLogoCache[$cacheKey] = [
                            'bytes' => $pngBytes,
                            'src_width' => $cropW,
                            'src_height' => $cropH,
                            'mime' => 'image/png',
                        ];
                    }
                } else {
                    imagedestroy($src);
                }
            }
        }

        $info = @getimagesize($logoPath);
        if (! is_array($info) || empty($info[0]) || empty($info[1])) {
            return null;
        }

        return $this->trimmedLogoCache[$cacheKey] = [
            'bytes' => $rawBytes,
            'src_width' => (int) $info[0],
            'src_height' => (int) $info[1],
            'mime' => (string) ($info['mime'] ?? 'image/png'),
        ];
    }

    /**
     * Compute centered square white backdrop and logo image coordinates shared by PNG and SVG renderers.
     *
     * @param  array{path: string, width: int, height: int, mime: string, bytes: string}  $logoInfo
     * @return array{rect_x: int, rect_y: int, rect_side: int, img_x: int, img_y: int}
     */
    protected function computeLogoBackdropRect(array $logoInfo, int $outerSize, int $blockSize): array
    {
        $pad = max(3, (int) round($blockSize * 0.9));
        $rectSide = max($logoInfo['width'], $logoInfo['height']) + ($pad * 2);

        return [
            'rect_x' => (int) round(($outerSize - $rectSide) / 2),
            'rect_y' => (int) round(($outerSize - $rectSide) / 2),
            'rect_side' => $rectSide,
            'img_x' => (int) round(($outerSize - $logoInfo['width']) / 2),
            'img_y' => (int) round(($outerSize - $logoInfo['height']) / 2),
        ];
    }

    /**
     * Draw a solid white backing behind the centered logo on PNG output (no transparent punchout hole).
     *
     * @param  array{path: string, width: int, height: int, mime: string, bytes: string}  $logoInfo
     */
    protected function embedLogoIntoPngResult(GdResult $result, array $logoInfo, int $blockSize): ResultInterface
    {
        $logoIm = @imagecreatefromstring($logoInfo['bytes']);
        if ($logoIm === false) {
            return $result;
        }

        $targetImage = $result->getImage();
        $outerSize = $result->getMatrix()->getOuterSize();
        $box = $this->computeLogoBackdropRect($logoInfo, $outerSize, $blockSize);

        $white = imagecolorallocate($targetImage, 255, 255, 255);
        if ($white !== false) {
            imagefilledrectangle(
                $targetImage,
                $box['rect_x'],
                $box['rect_y'],
                $box['rect_x'] + $box['rect_side'] - 1,
                $box['rect_y'] + $box['rect_side'] - 1,
                $white
            );
        }

        imagealphablending($targetImage, true);
        imagecopyresampled(
            $targetImage,
            $logoIm,
            $box['img_x'],
            $box['img_y'],
            0,
            0,
            $logoInfo['width'],
            $logoInfo['height'],
            imagesx($logoIm),
            imagesy($logoIm)
        );
        imagedestroy($logoIm);

        return $result;
    }

    /**
     * Embed the centered logo with a clean white backing rect inside SVG output.
     *
     * @param  array{path: string, width: int, height: int, mime: string, bytes: string}  $logoInfo
     */
    protected function embedLogoIntoSvgResult(ResultInterface $result, array $logoInfo, int $blockSize): ResultInterface
    {
        $rawBytes = $logoInfo['bytes'];
        if ($rawBytes === '') {
            return $result;
        }

        $outerSize = $result->getMatrix()->getOuterSize();
        $box = $this->computeLogoBackdropRect($logoInfo, $outerSize, $blockSize);
        $dataUri = 'data:'.$logoInfo['mime'].';base64,'.base64_encode($rawBytes);

        $overlay = sprintf(
            '<rect x="%d" y="%d" width="%d" height="%d" rx="2" fill="#ffffff"/>'.
            '<image x="%d" y="%d" width="%d" height="%d" preserveAspectRatio="xMidYMid meet" href="%s"/>',
            $box['rect_x'],
            $box['rect_y'],
            $box['rect_side'],
            $box['rect_side'],
            $box['img_x'],
            $box['img_y'],
            $logoInfo['width'],
            $logoInfo['height'],
            htmlspecialchars($dataUri, ENT_QUOTES, 'UTF-8')
        );

        $svg = str_replace('</svg>', $overlay.'</svg>', $result->getString());

        return new class($result, $svg) implements ResultInterface
        {
            public function __construct(
                protected ResultInterface $inner,
                protected string $svg,
            ) {}

            public function getMatrix(): \Endroid\QrCode\Matrix\MatrixInterface
            {
                return $this->inner->getMatrix();
            }

            public function getString(): string
            {
                return $this->svg;
            }

            public function getDataUri(): string
            {
                return 'data:image/svg+xml;base64,'.base64_encode($this->svg);
            }

            public function saveToFile(string $path): void
            {
                file_put_contents($path, $this->svg);
            }

            public function getMimeType(): string
            {
                return $this->inner->getMimeType();
            }
        };
    }

    /**
     * Render and cache the QR Code image bytes + MIME type keyed by token, format, size, and logo state.
     *
     * @return array{content: string, mime_type: string}
     */
    public function renderCached(TreeQrCode $qrCode, string $format = 'svg', int $size = 300): array
    {
        $logoInfo = $this->resolveAuthorizedLogo($size);
        $logoSig = $logoInfo !== null ? md5_file($logoInfo['path']) ?: 'logo' : 'nologo';

        $cacheKey = sprintf(
            'durian:qr_image:v4:%s:%s:%d:%s:%s',
            $qrCode->public_token,
            $format,
            $size,
            md5((string) $qrCode->qr_code),
            $logoSig
        );

        return Cache::remember($cacheKey, 86400, function () use ($qrCode, $format, $size): array {
            $result = $this->render($qrCode, $format, $size);

            return [
                'content' => $result->getString(),
                'mime_type' => $result->getMimeType(),
            ];
        });
    }

    /**
     * Generate a random token that is not yet used by another QR Code.
     */
    protected function generateUniqueToken(): string
    {
        do {
            $token = Str::random(self::TOKEN_LENGTH);
        } while (TreeQrCode::query()->where('public_token', $token)->exists());

        return $token;
    }
}

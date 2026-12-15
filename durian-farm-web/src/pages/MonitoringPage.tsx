import { useCallback, useEffect, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { AdminLayout } from '../components/AdminLayout';
import type {
  GardenItem,
  IotDeviceItem,
  WeatherForecastPayload,
  WeatherRecordItem,
} from '../types/api';
import { formatDateId, formatDecimalId, formatNumberId } from '../utils/format';

interface MonitoringPageProps {
  onNavigate: (path: string) => void;
}

const BMKG_WEATHER_ATTRIBUTION = 'Sumber: BMKG';

export function MonitoringPage({ onNavigate }: MonitoringPageProps) {
  const [tab, setTab] = useState<'weather' | 'iot'>('weather');
  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [selectedGardenId, setSelectedGardenId] = useState('');
  const [weather, setWeather] = useState<WeatherRecordItem | null>(null);
  const [forecast, setForecast] = useState<WeatherForecastPayload | null>(null);
  const [locationMissing, setLocationMissing] = useState(false);
  const [devices, setDevices] = useState<IotDeviceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .gardens({ per_page: 100 }, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        const list = res?.items ?? [];
        setGardens(list);
        if (list.length === 1) {
          setSelectedGardenId(list[0].id);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setLocationMissing(false);
      try {
        if (tab === 'weather') {
          if (!selectedGardenId) {
            setWeather(null);
            setForecast(null);
            setLoading(false);
            return;
          }
          const [currentSettled, forecastSettled] = await Promise.allSettled([
            apiClient.weatherLatest(selectedGardenId, signal),
            apiClient.weatherForecast(selectedGardenId, 3, signal),
          ]);
          if (signal?.aborted) return;

          const currentErr = currentSettled.status === 'rejected' ? currentSettled.reason : null;
          const forecastErr = forecastSettled.status === 'rejected' ? forecastSettled.reason : null;
          const currentData = currentSettled.status === 'fulfilled' ? currentSettled.value : null;
          const forecastData = forecastSettled.status === 'fulfilled' ? forecastSettled.value : null;

          const missingCodes = new Set([
            'weather_bmkg_code_missing',
            'weather_bmkg_code_not_found',
            'weather_bmkg_code_mismatch',
            'weather_location_missing',
          ]);
          const isMissingLoc =
            (currentErr instanceof ApiError &&
              (missingCodes.has(currentErr.errorCode ?? '') || currentErr.status === 422)) ||
            (forecastErr instanceof ApiError &&
              (missingCodes.has(forecastErr.errorCode ?? '') || forecastErr.status === 422));

          if (isMissingLoc && !currentData && !forecastData) {
            setWeather(null);
            setForecast(null);
            setLocationMissing(true);
            return;
          }

          if (currentData || (forecastData && forecastData.days?.length > 0)) {
            setWeather(currentData);
            setForecast(forecastData && forecastData.days?.length > 0 ? forecastData : null);
            return;
          }

          setWeather(null);
          setForecast(null);
          const primaryErr = currentErr ?? forecastErr;
          if (primaryErr instanceof ApiError && primaryErr.status === 404) {
            return;
          }
          if (primaryErr) {
            setError(
              primaryErr instanceof ApiError
                ? primaryErr.message
                : 'Data cuaca lokasi gagal dimuat.',
            );
          }
        } else {
          const res = await apiClient.iotDevices({ per_page: 50 }, signal);
          if (!signal?.aborted) setDevices(res?.items ?? []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setError(err instanceof ApiError ? err.message : 'Data pemantauan gagal dimuat.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [tab, selectedGardenId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const conditionText = weather?.weather_condition || weather?.condition || null;
  const humidityVal = weather?.humidity_percent ?? weather?.humidity_pct ?? null;
  const updatedTime = weather?.recorded_at || weather?.fetched_at || weather?.created_at || null;
  const selectedGarden = gardens.find((g) => g.id === selectedGardenId) ?? null;
  const villageName =
    weather?.village?.name ||
    forecast?.village?.name ||
    selectedGarden?.block?.village?.name ||
    null;
  const locationLabel =
    weather?.location_label || forecast?.location_label || 'Prakiraan BMKG tingkat Desa';
  const attribution =
    weather?.attribution || forecast?.attribution || BMKG_WEATHER_ATTRIBUTION;

  return (
    <AdminLayout
      activePage="monitoring"
      breadcrumbTitle="Cuaca & IoT"
      onNavigate={onNavigate}
    >
      <section className="card">
        <div className="page-header-row">
          <div>
            <h1 className="page-title">Cuaca &amp; Perangkat IoT</h1>
            <p className="text-body text-secondary">
              Pemantauan cuaca lokasi kebun dan status telemetri sensor tanpa kontrol perangkat
              fisik.
            </p>
          </div>
          {tab === 'weather' && gardens.length > 1 && (
            <select
              aria-label="Pilih lokasi kebun"
              className="field-input filter-select"
              value={selectedGardenId}
              onChange={(e) => setSelectedGardenId(e.target.value)}
            >
              <option value="">Pilih kebun ({formatNumberId(gardens.length)})…</option>
              {gardens.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="tab-strip" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'weather'}
            className={tab === 'weather' ? 'tab-btn is-active' : 'tab-btn'}
            onClick={() => setTab('weather')}
          >
            Cuaca Terkini
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'iot'}
            className={tab === 'iot' ? 'tab-btn is-active' : 'tab-btn'}
            onClick={() => setTab('iot')}
          >
            Perangkat IoT
          </button>
        </div>

        {error && (
          <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <span>{error}</span>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadData()}
              >
                Coba lagi
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <p className="text-body text-secondary" style={{ marginTop: 20 }}>
            Memuat data pemantauan…
          </p>
        ) : tab === 'weather' ? (
          !selectedGardenId ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Pilih lokasi kebun terlebih dahulu</strong>
              <p>
                {gardens.length === 0
                  ? 'Belum ada kebun dalam cakupan akun Anda.'
                  : 'Gunakan pilihan kebun di atas untuk melihat cuaca lokasi yang sesuai.'}
              </p>
            </div>
          ) : locationMissing ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Kode wilayah BMKG belum tersedia</strong>
              <p>
                Kode wilayah administratif tingkat IV (BMKG) untuk{' '}
                {villageName ? `Desa ${villageName}` : 'Desa kebun ini'} belum tersedia atau belum
                cocok. Prakiraan cuaca BMKG tidak menggunakan koordinat atau nama tebakan.
              </p>
            </div>
          ) : !weather && !forecast ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Data prakiraan belum tersedia</strong>
              <p>Belum ada data prakiraan BMKG untuk Desa kebun ini.</p>
            </div>
          ) : (
            <div style={{ marginTop: 20, display: 'grid', gap: 16 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <p className="text-sm text-secondary" style={{ margin: 0 }}>
                  {selectedGarden?.name ?? weather?.garden?.name ?? 'Kebun'}
                  {villageName ? ` · Desa ${villageName}` : ''}
                </p>
                <span className="status-badge status-badge--info">
                  <span>{locationLabel}</span>
                </span>
              </div>
              {weather && (
                <div className="meta-grid">
                  {conditionText && (
                    <div className="meta-tile">
                      <span className="meta-tile-label">Prakiraan Periode Terdekat</span>
                      <span className="meta-tile-value">{conditionText}</span>
                    </div>
                  )}
                  {weather.temperature_c != null && (
                    <div className="meta-tile">
                      <span className="meta-tile-label">Suhu</span>
                      <span className="meta-tile-value">
                        {formatDecimalId(weather.temperature_c)} °C
                      </span>
                    </div>
                  )}
                  {humidityVal != null && (
                    <div className="meta-tile">
                      <span className="meta-tile-label">Kelembapan</span>
                      <span className="meta-tile-value">{formatDecimalId(humidityVal)} %</span>
                    </div>
                  )}
                  {weather.rainfall_mm != null && (
                    <div className="meta-tile">
                      <span className="meta-tile-label">Curah Hujan</span>
                      <span className="meta-tile-value">
                        {formatDecimalId(weather.rainfall_mm)} mm
                      </span>
                    </div>
                  )}
                  {weather.wind_speed != null && (
                    <div className="meta-tile">
                      <span className="meta-tile-label">Kecepatan Angin</span>
                      <span className="meta-tile-value">
                        {formatDecimalId(weather.wind_speed)} {weather.wind_speed_unit || 'km/jam'}
                        {weather.wind_direction ? ` (${weather.wind_direction})` : ''}
                      </span>
                    </div>
                  )}
                  {(weather.local_datetime || updatedTime) && (
                    <div className="meta-tile">
                      <span className="meta-tile-label">Waktu Prakiraan Lokal</span>
                      <span className="meta-tile-value">
                        {weather.local_datetime
                          ? weather.local_datetime.slice(0, 16)
                          : formatDateId(updatedTime!)}
                      </span>
                      {weather.cached && <span className="meta-tile-sub">Data cache</span>}
                    </div>
                  )}
                </div>
              )}

              {forecast && forecast.days.length > 0 && (
                <div className="weather-forecast-section">
                  <div className="weather-forecast-head">
                    <h2 className="text-sm" style={{ margin: 0, fontWeight: 600 }}>
                      Prakiraan {formatNumberId(forecast.days.length)} Hari
                    </h2>
                  </div>
                  <div className="weather-forecast-grid">
                    {forecast.days.slice(0, 3).map((day) => (
                      <div key={day.date} className="weather-forecast-day">
                        <span className="weather-forecast-date">{formatDateId(day.date)}</span>
                        {day.weather_condition && (
                          <span className="weather-forecast-cond">{day.weather_condition}</span>
                        )}
                        {(day.temperature_min_c != null || day.temperature_max_c != null) && (
                          <span className="weather-forecast-temp">
                            {day.temperature_min_c != null
                              ? `${formatDecimalId(day.temperature_min_c)} °C`
                              : '—'}
                            {' – '}
                            {day.temperature_max_c != null
                              ? `${formatDecimalId(day.temperature_max_c)} °C`
                              : '—'}
                          </span>
                        )}
                        {day.precipitation_sum_mm != null && (
                          <span className="weather-forecast-meta">
                            Curah hujan: {formatDecimalId(day.precipitation_sum_mm)} mm
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="weather-attribution-bar">
                <span className="weather-attribution-text">{attribution}</span>
              </div>
            </div>
          )
        ) : devices.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            <strong>Belum ada perangkat IoT terdaftar</strong>
            <p>Perangkat sensor yang didaftarkan pada area pemantauan akan muncul di sini.</p>
          </div>
        ) : (
          <div className="table-wrap" style={{ marginTop: 20 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Perangkat</th>
                  <th scope="col">Area Pemantauan</th>
                  <th scope="col">Status</th>
                  <th scope="col">Terakhir Terlihat</th>
                </tr>
              </thead>
              <tbody>
                {devices.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.name}</strong>
                      {d.device_code && (
                        <div className="text-sm text-secondary">Kode: {d.device_code}</div>
                      )}
                    </td>
                    <td>{d.monitoring_area?.name ?? 'Belum tersedia'}</td>
                    <td>
                      <span
                        className={
                          d.status === 'active'
                            ? 'status-badge status-badge--success'
                            : 'status-badge'
                        }
                      >
                        <span>{d.status === 'active' ? 'Aktif' : 'Tidak aktif'}</span>
                      </span>
                    </td>
                    <td>{d.last_seen_at ? formatDateId(d.last_seen_at) : 'Belum tersedia'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminLayout>
  );
}

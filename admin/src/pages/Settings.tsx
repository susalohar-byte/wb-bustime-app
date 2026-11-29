import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/errors';
import { formatDateTime } from '../lib/util';
import type { AppConfig } from '../lib/types';
import { ErrorBox, Loading, PageHeader, Spinner } from '../components/States';
import { useConfirm } from '../components/Confirm';
import { useToast } from '../components/Toast';

type Editable = Omit<AppConfig, 'id' | 'data_version' | 'updated_at'>;
type TextKey = { [K in keyof Editable]: Editable[K] extends string | null ? K : never }[keyof Editable];
type BoolKey = { [K in keyof Editable]: Editable[K] extends boolean ? K : never }[keyof Editable];
type NumKey = { [K in keyof Editable]: Editable[K] extends number ? K : never }[keyof Editable];

const TEXT_KEYS: TextKey[] = [
  'admob_android_app_id',
  'admob_ios_app_id',
  'banner_android',
  'interstitial_android',
  'app_open_android',
  'rewarded_android',
  'banner_ios',
  'interstitial_ios',
  'app_open_ios',
  'rewarded_ios',
  'announcement',
  'announcement_bn',
  'update_url',
  'maintenance_message',
  'privacy_url',
  'terms_url',
  'contact_email',
  'share_text',
];

const TEST_IDS: Partial<Record<TextKey, string>> = {
  banner_android: 'ca-app-pub-3940256099942544/6300978111',
  interstitial_android: 'ca-app-pub-3940256099942544/1033173712',
  app_open_android: 'ca-app-pub-3940256099942544/9257395921',
  rewarded_android: 'ca-app-pub-3940256099942544/5224354917',
  banner_ios: 'ca-app-pub-3940256099942544/2934735716',
  interstitial_ios: 'ca-app-pub-3940256099942544/4411468910',
  app_open_ios: 'ca-app-pub-3940256099942544/5575463023',
  rewarded_ios: 'ca-app-pub-3940256099942544/1712485313',
};

const AD_UNIT_RE = /^ca-app-pub-\d{16}\/\d{10}$/;
const APP_ID_RE = /^ca-app-pub-\d{16}~\d{10}$/;

function Section({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="card settings-section">
      <div className="settings-head">
        <h2 className="card-title">{title}</h2>
        {description && <div className="muted small">{description}</div>}
      </div>
      <div className="form-grid">{children}</div>
    </section>
  );
}

export function SettingsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const [form, setForm] = useState<Editable | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const { data, error: err } = await supabase.from('app_config').select('*').eq('id', 1).maybeSingle();
    if (err) return setError(errorMessage(err));
    if (!data) return setError('No app_config row (id = 1) found. Re-run supabase/schema.sql, which inserts it.');
    const c = data as AppConfig;
    setCfg(c);
    const { id: _i, data_version: _d, updated_at: _u, ...rest } = c;
    void _i;
    void _d;
    void _u;
    setForm(rest);
    setDirty(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  if (error) return <ErrorBox message={error} onRetry={() => void load()} />;
  if (!form || !cfg) return <Loading />;

  const setText = (k: TextKey, v: string) => {
    setForm({ ...form, [k]: v });
    setDirty(true);
  };
  const setBool = (k: BoolKey, v: boolean) => {
    setForm({ ...form, [k]: v });
    setDirty(true);
  };
  const setNum = (k: NumKey, v: string) => {
    setForm({ ...form, [k]: v === '' ? Number.NaN : Number(v) });
    setDirty(true);
  };

  const T = ({ k, label, placeholder, hint, span, mono, type = 'text' }: { k: TextKey; label: string; placeholder?: string; hint?: ReactNode; span?: boolean; mono?: boolean; type?: string }) => (
    <label className={`field ${span ? 'span-2' : ''}`}>
      <span>{label}</span>
      <input type={type} className={mono ? 'mono' : ''} value={form[k] ?? ''} placeholder={placeholder} onChange={(e) => setText(k, e.target.value)} />
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
  const B = ({ k, label, hint }: { k: BoolKey; label: string; hint?: string }) => (
    <label className="toggle-row">
      <span className="switch">
        <input type="checkbox" checked={form[k]} onChange={(e) => setBool(k, e.target.checked)} />
        <span />
      </span>
      <span>
        {label}
        {hint && <small className="hint block">{hint}</small>}
      </span>
    </label>
  );
  const N = ({ k, label, hint, min }: { k: NumKey; label: string; hint?: string; min: number }) => (
    <label className="field">
      <span>{label}</span>
      <input type="number" min={min} step={1} value={Number.isNaN(form[k]) ? '' : form[k]} onChange={(e) => setNum(k, e.target.value)} />
      {hint && <small className="hint">{hint}</small>}
    </label>
  );

  const fillTestIds = () => {
    setForm({ ...form, ...TEST_IDS });
    setDirty(true);
    toast.info('Google test ad unit IDs filled in — remember to Save. Replace them with your real IDs before release.');
  };

  const validate = (): string | null => {
    const checkInt = (k: NumKey, min: number, label: string) =>
      !Number.isInteger(form[k]) || form[k] < min ? `${label} must be a whole number ≥ ${min}.` : null;
    const e =
      checkInt('interstitial_every_n', 1, 'Interstitial every N') ??
      checkInt('interstitial_min_gap_sec', 0, 'Interstitial minimum gap') ??
      checkInt('min_version_code', 1, 'Minimum version code') ??
      checkInt('latest_version_code', 1, 'Latest version code');
    if (e) return e;
    if (form.min_version_code > form.latest_version_code) return 'Minimum version code cannot be greater than the latest version code.';
    for (const k of ['admob_android_app_id', 'admob_ios_app_id'] as const) {
      const v = (form[k] ?? '').trim();
      if (v && !APP_ID_RE.test(v)) return `${k}: an AdMob App ID looks like ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY (with a ~).`;
    }
    for (const k of Object.keys(TEST_IDS) as TextKey[]) {
      const v = (form[k] ?? '').trim();
      if (v && !AD_UNIT_RE.test(v)) return `${k}: an ad unit ID looks like ca-app-pub-XXXXXXXXXXXXXXXX/YYYYYYYYYY (with a /).`;
    }
    const email = (form.contact_email ?? '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Contact email is not valid.';
    for (const k of ['update_url', 'privacy_url', 'terms_url'] as const) {
      const v = (form[k] ?? '').trim();
      if (v && !/^(https?:\/\/|market:\/\/|itms-apps:\/\/)/i.test(v)) return `${k} should start with https:// (or market:// / itms-apps://).`;
    }
    if (form.ads_enabled && !form.banner_android && !form.banner_ios && !form.interstitial_android && !form.interstitial_ios)
      return 'Ads are enabled but no ad unit IDs are set.';
    return null;
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    const v = validate();
    if (v) {
      setSaveError(v);
      toast.error(v);
      return;
    }
    const payload: Record<string, unknown> = { ...form };
    for (const k of TEXT_KEYS) {
      const val = (form[k] ?? '').trim();
      payload[k] = val === '' ? null : val;
    }
    setSaving(true);
    const { data, error: err } = await supabase.from('app_config').update(payload).eq('id', 1).select().single();
    setSaving(false);
    if (err) {
      const m = errorMessage(err);
      setSaveError(m);
      toast.error(m);
      return;
    }
    setCfg(data as AppConfig);
    setDirty(false);
    toast.success('Settings saved — apps pick them up on next launch');
  };

  const bumpVersion = async () => {
    const ok = await confirm({
      title: 'Force data refresh?',
      message: 'Increase data_version so every app re-downloads the timetable on next launch. (Edits to stops/routes/trips already do this automatically.)',
      confirmText: 'Bump version',
      danger: false,
    });
    if (!ok) return;
    const { data, error: err } = await supabase
      .from('app_config')
      .update({ data_version: cfg.data_version + 1 })
      .eq('id', 1)
      .select('data_version, updated_at')
      .single();
    if (err) return toast.error(errorMessage(err));
    const d = data as { data_version: number; updated_at: string };
    setCfg({ ...cfg, ...d });
    toast.success(`data_version is now ${d.data_version}`);
  };

  return (
    <form onSubmit={save}>
      <PageHeader
        title="App settings"
        subtitle={
          <>
            Controls the mobile app remotely · data_version <strong>{cfg.data_version}</strong> · last saved {formatDateTime(cfg.updated_at)}
          </>
        }
        actions={
          <>
            <button type="button" className="btn" onClick={() => void bumpVersion()}>
              Force data refresh
            </button>
            <button className="btn btn-primary" disabled={saving}>
              {saving && <Spinner small />} Save settings
            </button>
          </>
        }
      />
      {saveError && <div className="alert alert-error">{saveError}</div>}

      <Section
        title="AdMob"
        description="Ad unit IDs are read by the app at runtime. Use Google's test IDs during development to avoid policy violations."
      >
        <div className="span-2 row gap wrap">
          {B({ k: 'ads_enabled', label: 'Ads enabled', hint: 'Master switch — when off, the app shows no ads at all.' })}
          <span className="spacer" />
          <button type="button" className="btn btn-sm" onClick={fillTestIds}>
            Use Google test IDs
          </button>
        </div>
        <div className="alert alert-warn span-2">
          <div>
            <strong>Important:</strong> the AdMob <em>App ID</em> (with a <code>~</code>) must ALSO be set in the mobile app's{' '}
            <code>app.json</code> (react-native-google-mobile-ads <code>android_app_id</code> / <code>ios_app_id</code>) before building. Changing
            it here alone does nothing for an installed app — it is stored for reference only.
          </div>
        </div>
        {T({ k: 'admob_android_app_id', label: 'Android App ID', placeholder: 'ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY', mono: true })}
        {T({ k: 'admob_ios_app_id', label: 'iOS App ID', placeholder: 'ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY', mono: true })}

        <h3 className="subhead span-2">Android ad units</h3>
        {T({ k: 'banner_android', label: 'Banner', placeholder: 'ca-app-pub-…/…', mono: true })}
        {T({ k: 'interstitial_android', label: 'Interstitial', placeholder: 'ca-app-pub-…/…', mono: true })}
        {T({ k: 'app_open_android', label: 'App open', placeholder: 'ca-app-pub-…/…', mono: true })}
        {T({ k: 'rewarded_android', label: 'Rewarded', placeholder: 'ca-app-pub-…/…', mono: true })}

        <h3 className="subhead span-2">iOS ad units</h3>
        {T({ k: 'banner_ios', label: 'Banner', placeholder: 'ca-app-pub-…/…', mono: true })}
        {T({ k: 'interstitial_ios', label: 'Interstitial', placeholder: 'ca-app-pub-…/…', mono: true })}
        {T({ k: 'app_open_ios', label: 'App open', placeholder: 'ca-app-pub-…/…', mono: true })}
        {T({ k: 'rewarded_ios', label: 'Rewarded', placeholder: 'ca-app-pub-…/…', mono: true })}

        <h3 className="subhead span-2">Placements</h3>
        <div className="toggle-grid span-2">
          {B({ k: 'show_banner_home', label: 'Banner on Home' })}
          {B({ k: 'show_banner_results', label: 'Banner on Search results' })}
          {B({ k: 'show_banner_trip', label: 'Banner on Trip details' })}
          {B({ k: 'show_banner_stop', label: 'Banner on Stop departures' })}
          {B({ k: 'app_open_enabled', label: 'App-open ad', hint: 'Shown when the app returns from background.' })}
        </div>
        {N({ k: 'interstitial_every_n', label: 'Interstitial every N actions', min: 1, hint: 'e.g. 3 = show after every 3rd search/trip open.' })}
        {N({ k: 'interstitial_min_gap_sec', label: 'Min. seconds between interstitials', min: 0 })}
      </Section>

      <Section title="Announcement" description="A banner message shown at the top of the app's home screen.">
        <div className="span-2">
          {B({ k: 'announcement_active', label: 'Show announcement' })}
        </div>
        <label className="field">
          <span>Message (English)</span>
          <textarea rows={3} value={form.announcement ?? ''} onChange={(e) => setText('announcement', e.target.value)} />
        </label>
        <label className="field">
          <span>Message (Bengali)</span>
          <textarea rows={3} lang="bn" value={form.announcement_bn ?? ''} onChange={(e) => setText('announcement_bn', e.target.value)} />
        </label>
      </Section>

      <Section
        title="App update"
        description="Version codes are the Android versionCode / iOS build number. Users below the minimum are forced to update; below the latest see an optional prompt."
      >
        {N({ k: 'min_version_code', label: 'Minimum version code (force update)', min: 1 })}
        {N({ k: 'latest_version_code', label: 'Latest version code (soft prompt)', min: 1 })}
        {T({ k: 'update_url', label: 'Update URL', placeholder: 'https://play.google.com/store/apps/details?id=…', span: true })}
      </Section>

      <Section title="Maintenance" description="Blocks the app with a message — use during big data changes or outages.">
        <div className="span-2">
          {B({ k: 'maintenance_mode', label: 'Maintenance mode', hint: 'When on, users only see the maintenance message.' })}
        </div>
        <label className="field span-2">
          <span>Maintenance message</span>
          <textarea rows={2} value={form.maintenance_message ?? ''} onChange={(e) => setText('maintenance_message', e.target.value)} />
        </label>
      </Section>

      <Section title="Links & sharing">
        {T({ k: 'privacy_url', label: 'Privacy policy URL', placeholder: 'https://…' })}
        {T({ k: 'terms_url', label: 'Terms URL', placeholder: 'https://…' })}
        {T({ k: 'contact_email', label: 'Contact email', placeholder: 'support@example.com', type: 'email' })}
        <div />
        <label className="field span-2">
          <span>Share text</span>
          <textarea rows={2} value={form.share_text ?? ''} onChange={(e) => setText('share_text', e.target.value)} />
          <small className="hint">Used when a user shares the app. The store link is appended by the app.</small>
        </label>
      </Section>

      <div className="sticky-save">
        <span className="muted small">{dirty ? 'You have unsaved changes.' : 'All changes saved.'}</span>
        <button className="btn btn-primary" disabled={saving}>
          {saving && <Spinner small />} Save settings
        </button>
      </div>
    </form>
  );
}

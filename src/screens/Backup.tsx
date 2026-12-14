import { useEffect, useState } from 'react';
import { all, requestPersistence } from '../lib/db';
import { exportBackup, importBackup, saveBackup } from '../lib/backup';
import { useLive } from '../lib/hooks';
import { todayKey } from '../lib/dates';
import { back } from '../lib/router';
import { Busy, toast } from '../components/ui';

export function Backup() {
  const looks = useLive(() => all('looks'), []) ?? [];
  const items = useLive(() => all('items'), []) ?? [];
  const [busy, setBusy] = useState<string | null>(null);
  const [usage, setUsage] = useState<string | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);

  useEffect(() => {
    navigator.storage?.estimate?.().then((e) => e.usage != null && setUsage(`${(e.usage / 1048576).toFixed(1)} MB`));
    navigator.storage?.persisted?.().then(setPersisted);
  }, [looks.length, items.length]);

  async function doExport() {
    setBusy('Preparing backup');
    try {
      await saveBackup(await exportBackup(), `worn-backup-${todayKey()}.zip`);
    } catch {
      toast('Backup failed. Try again.');
    } finally {
      setBusy(null);
    }
  }

  function doImport() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,application/zip';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      if (!confirm('Restore this backup? Everything currently in the app will be replaced.')) return;
      setBusy('Restoring');
      try {
        const r = await importBackup(file);
        toast(`Restored ${r.looks} looks and ${r.items} items.`);
      } catch (e) {
        toast((e as Error).message || 'Could not restore this file.');
      } finally {
        setBusy(null);
      }
    };
    input.click();
  }

  return (
    <div className="screen no-tabs">
      <header className="pad nav-text" style={{ paddingTop: 42 }}>
        <button onClick={() => back('/insights')} style={{ padding: '14px 0' }}>‹ Back</button>
      </header>
      <h1 className="serif pad title-l" style={{ marginTop: 4 }}>Backup <i>&amp; restore</i></h1>
      <p className="pad" style={{ fontSize: 15, lineHeight: 1.5, marginTop: 16 }}>
        Your diary lives only on this phone. Nothing is uploaded anywhere. Save a backup now and then, to Files or iCloud Drive, so a lost or reset phone does not take your looks with it.
      </p>
      <dl className="pad" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 16px', marginTop: 6, borderTop: '0.5px solid var(--line)', paddingTop: 10, marginLeft: 24, marginRight: 24, paddingLeft: 0, paddingRight: 0 }}>
        <div><dt className="meta">LOOKS</dt><dd style={{ margin: '3px 0 0', fontSize: 14 }}>{looks.length}</dd></div>
        <div><dt className="meta">ITEMS</dt><dd style={{ margin: '3px 0 0', fontSize: 14 }}>{items.length}</dd></div>
        <div><dt className="meta">STORAGE USED</dt><dd style={{ margin: '3px 0 0', fontSize: 14 }}>{usage ?? '—'}</dd></div>
        <div>
          <dt className="meta">PROTECTED FROM CLEAN-UP</dt>
          <dd style={{ margin: '3px 0 0', fontSize: 14 }}>
            {persisted ? 'Yes' : <button className="underline" onClick={() => requestPersistence().then(setPersisted)}>Not yet — ask</button>}
          </dd>
        </div>
      </dl>
      <p className="pad muted" style={{ fontSize: 13, lineHeight: 1.5, marginTop: 16 }}>
        On iPhone, add the app to the Home Screen (Share → Add to Home Screen). Safari can clear data of websites you have not opened for a while, but not of installed apps.
      </p>
      <div className="actions two">
        <button className="btn btn-outline" onClick={doImport}>Restore</button>
        <button className="btn btn-primary" onClick={doExport}>Save backup</button>
      </div>
      {busy && <Busy label={busy} />}
    </div>
  );
}

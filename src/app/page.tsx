'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { readProjectFile } from '../adapters/files/read-project-file';
import { LocalStorageProjectRepository } from '../adapters/persistence/local-storage-repository';
import { setShowWelcomeOnStartup, showWelcomeOnStartup } from '../adapters/persistence/startup-preference';
import { BrowserClock, BrowserIdGenerator } from '../adapters/runtime/browser-ports';
import { PureFileImportPort } from '../application/workbench-service';
import { importProjectBytes, MAX_PROJECT_FILE_BYTES } from '../application/import-project';
import { DesktopDialog } from '../components/bpwin/dialogs/DialogFrame';
import { ModelMartConnectionNotice } from '../components/bpwin/dialogs/ModelMartDialog';
import { RootNotationOptions } from '../components/bpwin/dialogs/RootNotationOptions';
import { createEmptyBpwinProject, type RootNotation } from '../core/engine/factory';
import { projectIdSchema } from '../core/schema/common/ids';
import type { ProjectSummary } from '../core/schema/persistence/repository';
import type { ProjectDocument } from '../core/schema/project';
import { formatOpenFileError, formatRepoError } from '../i18n/catalog';
import { StartupDesktop } from './StartupDesktop';
import styles from './startup.module.css';

export default function HomePage() {
  const router = useRouter();
  const [recent, setRecent] = useState<ProjectSummary[]>([]);
  const [error, setError] = useState('');
  const [locale, setLocale] = useState<'ru' | 'en'>('ru');
  const [visible, setVisible] = useState(false);
  const [show, setShow] = useState(true);
  const [create, setCreate] = useState(true);
  const [name, setName] = useState('');
  const [notation, setNotation] = useState<RootNotation>('IDEF0');
  const [step, setStep] = useState<'start' | 'properties' | 'modelMart'>('start');
  const [author, setAuthor] = useState('');
  const [selected, setSelected] = useState('');
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const ru = locale === 'ru';
  const defaultName = ru ? 'Новая модель' : 'New Model';
  const item = recent.find((entry) => entry.id === selected);
  const open = (query: string) => router.push('/editor/?' + query + '&lang=' + locale);

  useEffect(() => {
    let active = true;
    const startup = showWelcomeOnStartup();
    const explicit = new URLSearchParams(window.location.search).get('welcome') === '1';
    void new LocalStorageProjectRepository().list().then((result) => {
      if (!active) return;
      setShow(startup);
      setVisible(startup || explicit);
      if (result.ok) setRecent(result.value);
      else setError(formatRepoError(result.error, 'ru'));
    });
    return () => { active = false; };
  }, []);

  async function save(doc: ProjectDocument) {
    const repo = new LocalStorageProjectRepository();
    let result = await repo.save(doc, null);
    if (!result.ok && result.error === 'conflict') {
      const id = projectIdSchema.parse(new BrowserIdGenerator().nextId('project'));
      result = await repo.save({ ...doc, id }, null);
    }
    if (result.ok) open('project=' + encodeURIComponent(result.value.id));
    else setError(formatRepoError(result.error, locale));
  }

  async function launch(file?: File) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (file) {
        const bytes = await readProjectFile(file, MAX_PROJECT_FILE_BYTES);
        const imported = bytes.ok ? await importProjectBytes(file.name, bytes.value, {
          ids: new BrowserIdGenerator(), clock: new BrowserClock(), json: new PureFileImportPort(),
        }) : bytes;
        if (imported.ok) await save(imported.value);
        else setError(formatOpenFileError(imported.error, locale));
      } else if (create) {
        await save(createEmptyBpwinProject({
          title: name.trim() || defaultName,
          notation,
          author: author.trim(),
          purpose: '',
          viewpoint: '',
          rootActivityName: '',
          frameTemplate: ru ? 'kit-ru' : 'kit-en',
          nowIso: new BrowserClock().nowIso(),
          ids: new BrowserIdGenerator(),
        }));
      } else if (item) {
        open('project=' + encodeURIComponent(item.id));
      } else {
        fileInput.current?.click();
      }
    } catch {
      setError(ru ? 'Не удалось открыть модель. Проверьте файл и доступ к хранилищу браузера.' : 'Cannot open the model. Check the file and browser storage.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(entry: ProjectSummary) {
    if (!window.confirm(ru ? 'Удалить модель «' + entry.title + '»?' : 'Delete “' + entry.title + '”?')) return;
    const result = await new LocalStorageProjectRepository().remove(entry.id, entry.revision);
    if (!result.ok) return setError(formatRepoError(result.error, locale));
    setRecent((items) => items.filter((row) => row.id !== entry.id));
    setSelected('');
  }

  return (
    <main className={styles.desktop} lang={locale}>
      <StartupDesktop locale={locale}
        onStart={(shouldCreate) => {
          setStep('start');
          setCreate(shouldCreate);
          setVisible(true);
        }}
        onConnect={() => {
          setStep('modelMart');
          setVisible(true);
        }}
      />
      {!visible ? null : step === 'properties' ? (
        <DesktopDialog key="properties" title={ru ? 'Свойства новых моделей' : 'Properties for New Models'}
          locale={locale} widthClass="w-[504px]" onClose={() => setStep('start')} testId="startup-model-properties">
          <div className={styles.content}>
            <section className={styles.general}>
              <h2>{ru ? 'Общие' : 'General'}</h2>
              <div>
                <label>{ru ? 'Автор' : 'Author'}
                  <input data-initial-focus className="bpwin-sunken" value={author} onChange={(e) => setAuthor(e.target.value)} />
                </label>
              </div>
            </section>
            {error && <p role="alert">{error}</p>}
            <div className={styles.actions}>
              <button type="button" className="bpwin-btn" data-default disabled={busy}
                data-testid="startup-confirm-new-model" onClick={() => void launch()}>{ru ? 'ОК' : 'OK'}</button>
              <button type="button" className="bpwin-btn" onClick={() => setStep('start')}>{ru ? 'Отмена' : 'Cancel'}</button>
            </div>
          </div>
        </DesktopDialog>
      ) : step === 'modelMart' ? (
        <DesktopDialog key="model-mart" title={ru ? 'Подключение к ModelMart' : 'ModelMart Connection Manager'}
          locale={locale} widthClass="w-[430px]" onClose={() => setStep('start')}>
          <ModelMartConnectionNotice locale={locale} onClose={() => setStep('start')} />
        </DesktopDialog>
      ) : (
        <DesktopDialog key="start" title="BPwin" locale={locale} widthClass="w-[300px]"
          onClose={() => setVisible(false)} testId="startup-dialog">
          <div className={styles.content}>
            <fieldset>
              <legend>{ru ? 'Выберите действие' : 'Choose an action'}</legend>
              <label><input type="radio" name="action" checked={create} onChange={() => setCreate(true)} />
                {ru ? 'Создать модель' : 'Create model'}</label>
              <div className={styles.indent}>
                <label>{ru ? 'Имя' : 'Name'}
                  <input data-initial-focus className="bpwin-sunken" disabled={!create}
                    value={name} placeholder={defaultName} onChange={(e) => setName(e.target.value)} />
                </label>
                <RootNotationOptions locale={locale} value={notation} onChange={setNotation} disabled={!create} />
              </div>
              <label><input type="radio" name="action" checked={!create} onChange={() => setCreate(false)} />
                {ru ? 'Открыть модель' : 'Open model'}</label>
              {!create && <div className={styles.indent}>
                <select aria-label={ru ? 'Источник модели' : 'Model source'} value={selected}
                  onChange={(e) => setSelected(e.target.value)} className="bpwin-sunken w-full">
                  <option value="">{ru ? 'Выбрать файл…' : 'Browse…'}</option>
                  {recent.map((entry) => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
                </select>
                {item && <button className="bpwin-btn px-2" onClick={() => void remove(item)}>{ru ? 'Удалить…' : 'Delete…'}</button>}
              </div>}
              <button type="button" className={styles.mart} onClick={() => setStep('modelMart')}>
                {ru ? 'Открыть из ModelMart…' : 'Open from ModelMart…'}
              </button>
            </fieldset>
            <label><input type="checkbox" checked={show} onChange={(e) => {
              if (setShowWelcomeOnStartup(e.target.checked)) setShow(e.target.checked);
              else setError(ru ? 'Не удалось сохранить настройку.' : 'Cannot save preference.');
            }} />{ru ? 'Показывать при запуске' : 'Display on startup'}</label>
            <div className={styles.actions}>
              <button className="bpwin-btn" data-default disabled={busy}
                data-testid={create ? 'launch-new-model' : 'launch-import-btn'}
                onClick={() => {
                  if (create) {
                    setError('');
                    setStep('properties');
                  } else {
                    void launch();
                  }
                }}>
                {ru ? 'ОК' : 'OK'}
              </button>
              <button className="bpwin-btn" onClick={() => setVisible(false)}>{ru ? 'Отмена' : 'Cancel'}</button>
              <button className="bpwin-btn" aria-expanded={help} onClick={() => setHelp(!help)}>{ru ? 'Справка' : 'Help'}</button>
            </div>
            {help && <p>{ru ? 'В разделе «Открыть модель» можно загрузить файл или выбрать модель, сохранённую в этом браузере.' : 'Select Open model to import a file or open a project saved in this browser.'}</p>}
            {error && <p role="alert">{error}</p>}
            <div className={styles.links}>
              <button data-testid="launch-demo-model" onClick={() => open('demo=1')}>{ru ? 'Учебный пример' : 'Sample model'}</button>
              <button onClick={() => setLocale(ru ? 'en' : 'ru')}>{ru ? 'English' : 'Русский'}</button>
            </div>
            <input data-testid="startup-import-file" ref={fileInput} hidden type="file" accept=".json,.bpw.json,.bp1,.idl,.bpx,.xml" onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void launch(file);
            }} />
          </div>
        </DesktopDialog>
      )}
    </main>
  );
}

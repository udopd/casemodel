import { NativeToolGlyph } from '../components/bpwin/NativeToolGlyph';
import type { Locale } from '../core/schema/common/primitives';
import styles from './startup.module.css';

export function StartupDesktop({ locale, onStart, onConnect }: {
  locale: Locale;
  onStart: (create: boolean) => void;
  onConnect: () => void;
}) {
  const ru = locale === 'ru';
  return (
    <div className={styles.shell}>
      <header className={styles.windowTitle}>
        <span className={styles.appIcon} aria-hidden="true" />
        Computer Associates BPwin
      </header>
      <div className={styles.menubar}>
        <button type="button" className="bpwin-tool-btn" onClick={() => onStart(true)}>
          {ru ? 'Создать или открыть модель…' : 'Create or open a model…'}
        </button>
        <button type="button" className="bpwin-tool-btn" onClick={onConnect}>ModelMart</button>
      </div>
      <div className={styles.toolband} aria-hidden="true">
        {[0, 1, 2, 3, 5, 6, 7, 8, 9].map((cell) => (
          <NativeToolGlyph key={cell} toolbar="modeling" cell={cell} />
        ))}
      </div>
      <div className={styles.toolband}>
        <button type="button" className="bpwin-tool-btn" title={ru ? 'Создать модель' : 'New model'} onClick={() => onStart(true)}>
          <NativeToolGlyph toolbar="standard" cell={0} />
        </button>
        <button type="button" className="bpwin-tool-btn" title={ru ? 'Открыть модель' : 'Open model'} onClick={() => onStart(false)}>
          <NativeToolGlyph toolbar="standard" cell={1} />
        </button>
        <button type="button" className="bpwin-tool-btn" title={ru ? 'Сохранить' : 'Save'} disabled>
          <NativeToolGlyph toolbar="standard" cell={2} />
        </button>
      </div>
      <div className={styles.workspace} aria-hidden="true">
        <div className={styles.emptyExplorer} />
      </div>
      <footer className={styles.status}>{ru ? 'Готово' : 'Ready'}</footer>
    </div>
  );
}

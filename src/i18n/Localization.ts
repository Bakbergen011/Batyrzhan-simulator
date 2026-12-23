import { Language } from '../core/Types';
import { kk } from './kk';
import { ru } from './ru';

export class Localization {
  private lang: Language = 'kk';
  private listeners = new Set<() => void>();

  getLanguage(): Language {
    return this.lang;
  }

  setLanguage(lang: Language): void {
    if (this.lang === lang) return;
    this.lang = lang;
    for (const fn of this.listeners) fn();
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  t(key: string): string {
    const dict = this.lang === 'kk' ? kk : ru;
    return dict[key] ?? kk[key] ?? key;
  }
}

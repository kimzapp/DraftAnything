import { android, isAndroid } from './android.ts';
import { decodeBridgeText, encodeBridgeText } from './bridge-text.ts';

export function pickDocument(kind: 'csv' | 'json'): Promise<string | null> {
  if (isAndroid) return android.openDocument({ kind }).then(result => 'text' in result ? decodeBridgeText(result.text) : null);
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = kind === 'csv' ? '.csv,.tsv,text/csv,text/tab-separated-values' : '.json,application/json';
    input.oncancel = () => resolve(null);
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const limit = kind === 'csv' ? 10 : 256;
      if (file.size > limit * 1024 * 1024) return reject(new Error(`File tối đa ${limit} MB.`));
      void file.text().then(resolve, reject);
    };
    input.click();
  });
}

export async function saveDocument(name: string, text: string, mime: string): Promise<boolean> {
  if (isAndroid) return !(await android.saveDocument({ name, text: await encodeBridgeText(text), mime: mime.split(';')[0] })).canceled;
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

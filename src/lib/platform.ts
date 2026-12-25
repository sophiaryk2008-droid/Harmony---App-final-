// Кроссплатформенное сохранение файлов: Tauri (Windows / Android) и обычный браузер.
export const isTauri = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export interface SaveResult {
  ok: boolean;
  cancelled?: boolean;
  message: string;
}

function browserDownload(bytes: Uint8Array, filename: string, mime: string): SaveResult {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
  return { ok: true, message: `Файл «${filename}» отправлен на скачивание.` };
}

export async function saveBinary(data: ArrayBuffer, filename: string, mime: string, ext: string): Promise<SaveResult> {
  const bytes = new Uint8Array(data);
  if (isTauri()) {
    try {
      const { save } = await import('@tauri-apps/plugin-dialog');
      const { writeFile } = await import('@tauri-apps/plugin-fs');
      const path = await save({ defaultPath: filename, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
      if (!path) return { ok: false, cancelled: true, message: 'Сохранение отменено.' };
      await writeFile(path, bytes);
      return { ok: true, message: 'Файл сохранён.' };
    } catch (e1) {
      try {
        // запасной путь (например, Android без диалога сохранения): папка «Загрузки»
        const fs = await import('@tauri-apps/plugin-fs');
        await fs.writeFile(filename, bytes, { baseDir: fs.BaseDirectory.Download });
        return { ok: true, message: `Файл «${filename}» сохранён в папку «Загрузки».` };
      } catch (e2) {
        try {
          const fs = await import('@tauri-apps/plugin-fs');
          await fs.writeFile(filename, bytes, { baseDir: fs.BaseDirectory.Document });
          return { ok: true, message: `Файл «${filename}» сохранён в папку «Документы».` };
        } catch {
          void e1;
          void e2;
          return browserDownload(bytes, filename, mime);
        }
      }
    }
  }
  return browserDownload(bytes, filename, mime);
}

import { Injectable, inject } from '@angular/core';
import { rejectedRequest } from './tab-request';
import { SupabaseService } from './supabase.service';

const BUCKET = 'pet-photos';
const MAX_SIZE = 5 * 1024 * 1024;
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

@Injectable({ providedIn: 'root' })
export class PetPhotosService {
  private readonly supabase = inject(SupabaseService).client;

  preparePath(petId: string, file: File): string {
    const extension = EXTENSIONS[file.type];
    if (!extension || file.size === 0 || file.size > MAX_SIZE)
      throw new Error('Usa una imagen JPG, PNG o WebP de hasta 5 MiB.');
    return `${petId}/${crypto.randomUUID()}.${extension}`;
  }

  async signedUrl(path: string | null): Promise<string | null> {
    if (!path)
      return null;
    const { data, error } = await this.supabase.storage.from(BUCKET).createSignedUrl(path, 300);
    if (error)
      throw error;
    return data.signedUrl;
  }

  async replace(petId: string, previousPath: string | null, file: File): Promise<{path: string; cleanupFailed: boolean}> {
    const path = this.preparePath(petId, file);
    const { error: uploadError } = await this.supabase.storage.from(BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false, cacheControl: '300' });
    if (uploadError)
      throw uploadError;
    const { data, error: updateError } = await this.supabase.from('pets').update({ photo_url: path }).eq('id', petId).select('photo_url').single();
    if (updateError || data?.photo_url !== path) {
      if (rejectedRequest(updateError)) {
        await this.supabase.storage.from(BUCKET).remove([path]);
        throw updateError;
      }
      // Una respuesta perdida puede llegar antes de que la escritura sea visible.
      // Solo una confirmación positiva permite retirar la foto anterior.
      const current = await this.supabase.from('pets').select('photo_url').eq('id', petId).single();
      if (current.error || current.data?.photo_url !== path) {
        throw new Error('No se pudo confirmar la foto. Recarga la ficha antes de volver a subirla.');
      }
    }
    const cleanupFailed = !!previousPath && previousPath !== path && !await this.deleteFile(previousPath);
    return {path, cleanupFailed};
  }

  async remove(petId: string, path: string): Promise<{cleanupFailed: boolean}> {
    const { data, error } = await this.supabase.from('pets').update({ photo_url: null })
      .eq('id', petId).eq('photo_url', path).select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('No se pudo confirmar la foto actual. Recarga la ficha antes de retirarla.');
    return {cleanupFailed: !await this.deleteFile(path)};
  }

  private async deleteFile(path: string): Promise<boolean> {
    try {
      const { error } = await this.supabase.storage.from(BUCKET).remove([path]);
      return !error;
    } catch {
      return false;
    }
  }
}

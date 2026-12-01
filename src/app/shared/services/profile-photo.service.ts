import { Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;

export function avatarInitials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] ?? '').join('').toUpperCase() || '?';
}

@Injectable({ providedIn: 'root' })
export class ProfilePhotoService {
  private readonly photo = signal<{ userId: string; url: string } | null>(null);
  private readonly sessionReady: Promise<void>;
  private userId: string | null = null;
  private revision = 0;

  constructor(private readonly supabase: SupabaseService) {
    this.sessionReady = new Promise(resolve => {
      this.supabase.client.auth.onAuthStateChange((_event, session) => {
        this.setAccount(session?.user.id ?? null);
        resolve();
      });
    });
  }

  urlFor(userId: string): string | null {
    const photo = this.photo();
    return photo?.userId === userId ? photo.url : null;
  }

  async load(userId: string): Promise<void> {
    await this.sessionReady;
    if (this.userId !== userId || this.urlFor(userId)) return;
    const revision = this.revision;
    const { data } = await this.bucket.download(this.path(userId), {}, { cache: 'no-store' });
    if (data && this.userId === userId && this.revision === revision && !this.urlFor(userId)) {
      this.setPhoto(userId, data);
    }
  }

  async preview(file: File): Promise<string> {
    if (!ACCEPTED_TYPES.includes(file.type)) throw new Error('Elige una imagen JPG, PNG o WebP.');
    if (!file.size || file.size > MAX_BYTES) throw new Error('La imagen debe pesar como máximo 5 MB.');
    try {
      const image = await createImageBitmap(file);
      image.close();
    } catch {
      throw new Error('El archivo no se pudo abrir como imagen.');
    }
    return URL.createObjectURL(file);
  }

  async save(userId: string, file: File): Promise<void> {
    await this.sessionReady;
    const { error } = await this.bucket.upload(this.path(userId), file, {
      upsert: true,
      contentType: file.type,
      cacheControl: '0',
    });
    if (error) throw error;
    if (this.userId === userId) {
      this.revision++;
      this.setPhoto(userId, file);
    }
  }

  async remove(userId: string): Promise<void> {
    await this.sessionReady;
    const { error } = await this.bucket.remove([this.path(userId)]);
    if (error) throw error;
    if (this.userId === userId) {
      this.revision++;
      this.setPhoto(userId, null);
    }
  }

  private get bucket() {
    return this.supabase.client.storage.from('profile-photos');
  }

  private path(userId: string): string {
    if (!userId || this.userId !== userId) throw new Error('No hay una sesión activa.');
    return `${userId}/avatar`;
  }

  private setAccount(userId: string | null): void {
    if (this.userId === userId) return;
    this.userId = userId;
    this.revision++;
    this.setPhoto('', null);
  }

  private setPhoto(userId: string, image: Blob | null): void {
    const previous = this.photo();
    this.photo.set(image ? { userId, url: URL.createObjectURL(image) } : null);
    if (previous) URL.revokeObjectURL(previous.url);
  }
}

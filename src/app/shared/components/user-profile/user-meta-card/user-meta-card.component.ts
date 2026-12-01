import { ChangeDetectorRef, Component, DestroyRef, OnInit, signal } from '@angular/core';
import { ModalService } from '../../../services/modal.service';
import { ProfilesService } from '../../../services/profiles.service';
import { avatarInitials, ProfilePhotoService } from '../../../services/profile-photo.service';
import { InputFieldComponent } from '../../form/input/input-field.component';

import { ModalComponent } from '../../ui/modal/modal.component';
import { ButtonComponent } from '../../ui/button/button.component';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-user-meta-card',
  imports: [
    ModalComponent,
    InputFieldComponent,
    ButtonComponent,
    FormsModule,
  ],
  templateUrl: './user-meta-card.component.html',
  styles: ``
})
export class UserMetaCardComponent implements OnInit {

  constructor(
    public modal: ModalService,
    private readonly profilesService: ProfilesService,
    private readonly changeDetectorRef: ChangeDetectorRef,
    readonly photos: ProfilePhotoService,
    private readonly destroyRef: DestroyRef,
  ) {
    destroyRef.onDestroy(() => this.clearPhotoPreview());
  }

  readonly accountId = signal('');
  readonly photoPreview = signal<string | null>(null);
  readonly photoBusy = signal(false);
  readonly photoError = signal('');
  readonly photoNotice = signal('');
  private selectedPhoto: File | null = null;

  isInfoModalOpen = false;
  isSaving = false;
  errorMessage = '';
  accessMethod = '';

  user = {
    firstName: '',
    lastName: '',
    email: '',
    active: true,
  };

  get fullName(): string {
    const name = `${this.user.firstName} ${this.user.lastName}`.trim();
    return name || this.user.email || 'Sin nombre';
  }

  get initials(): string {
    return avatarInitials(`${this.user.firstName} ${this.user.lastName}`.trim() || this.user.email);
  }

  async ngOnInit() {
    try {
      const account = await this.profilesService.getCurrent();
      this.user.email = account.email;
      this.user.firstName = account.profile?.first_name ?? account.metadata.first_name ?? '';
      this.user.lastName = account.profile?.last_name ?? account.metadata.last_name ?? '';
      this.user.active = account.profile?.active ?? true;
      this.accessMethod = account.providerLabel;
      this.accountId.set(account.profile?.active ? account.userId : '');
      this.changeDetectorRef.detectChanges();
      if (this.accountId()) void this.photos.load(account.userId).catch(() => {});
    } catch (error) {
      console.error('No se pudo cargar el perfil.', error);
      this.errorMessage = error instanceof Error
        ? error.message
        : 'No se pudo cargar el perfil.';
    }
  }

  async selectPhoto(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.photoBusy()) return;
    this.clearPhotoPreview();
    this.photoError.set('');
    this.photoNotice.set('');
    this.photoBusy.set(true);
    try {
      const preview = await this.photos.preview(file);
      if (this.destroyRef.destroyed) {
        URL.revokeObjectURL(preview);
        return;
      }
      this.selectedPhoto = file;
      this.photoPreview.set(preview);
    } catch (error) {
      this.photoError.set(error instanceof Error ? error.message : 'No se pudo abrir la imagen.');
    } finally {
      this.photoBusy.set(false);
    }
  }

  clearPhotoPreview(): void {
    const preview = this.photoPreview();
    if (preview) URL.revokeObjectURL(preview);
    this.selectedPhoto = null;
    this.photoPreview.set(null);
  }

  async savePhoto(): Promise<void> {
    if (this.selectedPhoto) await this.persistPhoto(this.selectedPhoto);
  }

  async removePhoto(): Promise<void> {
    await this.persistPhoto(null);
  }

  private async persistPhoto(file: File | null): Promise<void> {
    const userId = this.accountId();
    if (!userId || this.photoBusy()) return;
    this.photoBusy.set(true);
    this.photoError.set('');
    this.photoNotice.set('');
    try {
      if (file) await this.photos.save(userId, file);
      else await this.photos.remove(userId);
      this.clearPhotoPreview();
      this.photoNotice.set(file ? 'Foto de perfil guardada.' : 'Foto de perfil eliminada.');
    } catch {
      this.photoError.set(file ? 'No se pudo guardar la foto. Inténtalo de nuevo.' : 'No se pudo quitar la foto. Inténtalo de nuevo.');
    } finally {
      this.photoBusy.set(false);
    }
  }

  openInfoModal() {
    this.errorMessage = '';
    this.isInfoModalOpen = true;
  }

  closeInfoModal() {
    this.isInfoModalOpen = false;
    this.errorMessage = '';
  }

  async handleInfoSave() {
    if (this.isSaving) return;
    this.isSaving = true;
    this.errorMessage = '';
    try {
      await this.profilesService.update({
        first_name: this.user.firstName.trim(),
        last_name: this.user.lastName.trim(),
      });
      this.closeInfoModal();
      this.changeDetectorRef.detectChanges();
    } catch (error) {
      console.error('No se pudo guardar el perfil.', error);
      this.errorMessage = error instanceof Error
        ? error.message
        : 'No se pudo guardar el perfil.';
    } finally {
      this.isSaving = false;
      this.changeDetectorRef.detectChanges();
    }
  }
}

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProfilePhotoService } from '../../../services/profile-photo.service';
import { ProfilesService } from '../../../services/profiles.service';
import { UserMetaCardComponent } from './user-meta-card.component';

describe('Foto en Mi perfil', () => {
  it('previsualiza la selección, permite reintentar y vuelve a las iniciales al quitar la foto', async () => {
    const savedPhoto = signal('/images/user/owner.png');
    const save = jasmine.createSpy().and.rejectWith(new Error('Storage no disponible'));
    const remove = jasmine.createSpy().and.callFake(async () => savedPhoto.set(''));
    const preview = jasmine.createSpy().and.callFake(async (file: File) => URL.createObjectURL(file));
    TestBed.configureTestingModule({
      imports: [UserMetaCardComponent],
      providers: [
        { provide: ProfilePhotoService, useValue: { urlFor: savedPhoto, load: async () => {}, preview, save, remove } },
        { provide: ProfilesService, useValue: { getCurrent: async () => ({
          userId: 'perfil', email: 'ana@example.test', profile: { first_name: 'Ana', last_name: 'Valdez', active: true },
          metadata: {}, providerLabel: 'Correo y contraseña',
        }) } },
      ],
    });

    const fixture = TestBed.createComponent(UserMetaCardComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const file = new File(['imagen simulada'], 'avatar.png', { type: 'image/png' });
    const files = new DataTransfer();
    files.items.add(file);
    const input = page.querySelector<HTMLInputElement>('input[type=file]')!;
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(page.querySelector('img')?.alt).toBe('Vista previa de tu foto');

    const click = async (label: string) => {
      [...page.querySelectorAll('button')].find(button => button.textContent?.trim() === label)!.click();
      await fixture.whenStable();
    };
    await click('Guardar foto');
    expect(page.querySelector('[role=alert]')?.textContent).toContain('Inténtalo de nuevo');
    expect(page.querySelector('img')?.alt).toBe('Vista previa de tu foto');
    expect(savedPhoto()).toBe('/images/user/owner.png');

    save.and.callFake(async () => savedPhoto.set('/images/user/owner.png?actualizada'));
    await click('Guardar foto');
    expect(save).toHaveBeenCalledWith('perfil', file);
    expect(page.querySelector('img')?.getAttribute('src')).toBe('/images/user/owner.png?actualizada');

    await click('Quitar foto');
    expect(remove).toHaveBeenCalledWith('perfil');
    expect(page.querySelector('img')).toBeNull();
    expect(page.textContent).toContain('AV');
  });
});

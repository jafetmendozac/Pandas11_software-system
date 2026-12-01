import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { UserDropdownComponent } from './user-dropdown.component';
import { ProfilesService } from '../../../services/profiles.service';
import { SupabaseService } from '../../../services/supabase.service';
import { ProfilePhotoService } from '../../../services/profile-photo.service';

describe('Nombre de la cuenta en el encabezado', () => {
  it('muestra los nombres y actualiza el avatar al cambiar la foto', async () => {
    const photo = signal<string | null>(null);
    const getCurrent = jasmine.createSpy().and.resolveTo({
      userId: 'ana',
      email: 'ana@example.test',
      profile: { first_name: 'Ana', last_name: 'Valdez' },
      metadata: {},
    });
    TestBed.configureTestingModule({
      imports: [UserDropdownComponent],
      providers: [
        { provide: ProfilesService, useValue: { getCurrent } },
        { provide: SupabaseService, useValue: {} },
        { provide: ProfilePhotoService, useValue: { urlFor: (id: string) => id === 'ana' ? photo() : null, load: async () => {} } },
        { provide: Router, useValue: {} },
      ],
    });

    const fixture = TestBed.createComponent(UserDropdownComponent);
    fixture.ngZone?.runOutsideAngular(() => fixture.detectChanges());
    fixture.autoDetectChanges();
    await fixture.whenStable();

    expect(getCurrent).toHaveBeenCalledTimes(1);
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button.dropdown-toggle');
    expect(button.textContent).toContain('Ana Valdez');
    expect(button.textContent).toContain('AV');
    photo.set('/images/user/owner.png');
    await fixture.whenStable();
    expect(button.querySelector('img')?.getAttribute('src')).toBe('/images/user/owner.png');
    photo.set(null);
    await fixture.whenStable();
    expect(button.querySelector('img')).toBeNull();
    expect(button.textContent).toContain('AV');
  });
});

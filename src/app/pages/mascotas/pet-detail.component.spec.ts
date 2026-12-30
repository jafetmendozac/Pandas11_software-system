import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { MascotasService } from '../../shared/services/mascotas.service';
import { PetPhotosService } from '../../shared/services/pet-photos.service';
import { RecordsService } from '../../shared/services/records.service';
import { PetDetailComponent } from './pet-detail.component';

const route = (id: string | null, fromClient: string | null = null) => ({
  snapshot: {
    paramMap: { get: (key: string) => key === 'id' ? id : null },
    queryParamMap: { get: (key: string) => key === 'q' ? 'Luna' : key === 'page' ? '2' : key === 'size' ? '20' : key === 'archived' ? '1' : key === 'fromClient' ? fromClient : null },
  },
});

describe('PetDetailComponent', () => {
  const pet = { id: 'pet-1', client_id: 'client-1', name: 'Luna', breed_name: 'Poodle', pet_size: 'SMALL', weight_kg: 4.5, allergies: true, bites: false, active: true, client_name: 'Ana Pérez' };

  beforeEach(() => TestBed.configureTestingModule({
    imports: [PetDetailComponent],
    providers: [
      provideRouter([]),
      { provide: AuthorizationService, useValue: { has: (permission: string) => permission === 'dewormings.read' } },
      { provide: RecordsService, useValue: { dewormings: jasmine.createSpy().and.resolveTo([]), note: jasmine.createSpy().and.resolveTo(null) } },
      { provide: PetPhotosService, useValue: { signedUrl: jasmine.createSpy().and.resolveTo(null), replace: jasmine.createSpy(), remove: jasmine.createSpy() } },
    ],
  }));

  it('conserva la ruta guardada y borra la vista anterior si fallan limpieza y firma', async () => {
    const active = route(pet.id);
    active.snapshot.queryParamMap.get = () => null;
    TestBed.overrideProvider(ActivatedRoute, {useValue:active});
    TestBed.overrideProvider(AuthorizationService, {useValue:{has: () => true}});
    TestBed.overrideProvider(MascotasService, {useValue:{get:async () => ({...pet,photo_url:'vieja',photo_signed_url:'anterior'})}});
    const remove = jasmine.createSpy().and.resolveTo({cleanupFailed:true});
    TestBed.overrideProvider(PetPhotosService, {useValue:{
      replace:async () => ({path:'nueva',cleanupFailed:true}),
      signedUrl:async () => { throw new Error('Red'); }, remove,
    }});
    const view = TestBed.createComponent(PetDetailComponent).componentInstance;
    await view.ngOnInit();
    await view.selectPhoto({target:{files:[new File(['a'],'a.jpg')]}} as unknown as Event);
    expect(view.pet?.photo_url).toBe('nueva');
    expect(view.pet?.photo_signed_url).toBeNull();
    expect(view.photoNotice).toContain('guardada');
    expect(view.photoError).toContain('archivo anterior');
    expect(view.photoError).toContain('vista previa');
    await view.removePhoto();
    expect(remove).toHaveBeenCalledOnceWith(pet.id, 'nueva');
    expect(view.pet?.photo_url).toBeNull();
    expect(view.photoError).toContain('desvinculado');
  });

  it('carga la mascota de la ruta y presenta un retorno con el contexto del listado', async () => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: route('pet-1') });
    const pets = { get: jasmine.createSpy().and.resolveTo(pet) };
    TestBed.overrideProvider(MascotasService, { useValue: pets });
    const fixture = TestBed.createComponent(PetDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(pets.get).toHaveBeenCalledWith('pet-1', true);
    expect(fixture.nativeElement.textContent).toContain('Mascota de Ana Pérez');
    expect(fixture.nativeElement.textContent).toContain('Alergias');
    expect(fixture.nativeElement.querySelectorAll('dt').length).toBe(6);
    expect(fixture.nativeElement.textContent).toContain('Antecedentes');
    expect(fixture.componentInstance.returnQueryParams).toEqual({ q: 'Luna', page: '2', size: '20', archived: '1' });
  });

  it('no revela datos cuando la mascota no está disponible', async () => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: route('missing') });
    TestBed.overrideProvider(MascotasService, { useValue: { get: jasmine.createSpy().and.resolveTo(null) } });
    const fixture = TestBed.createComponent(PetDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('La mascota no existe o no tienes permiso para verla.');
    expect(fixture.nativeElement.textContent).not.toContain('Mascota de Ana Pérez');
  });

  it('vuelve a la ficha de cliente cuando se abrió desde ella', () => {
    TestBed.overrideProvider(ActivatedRoute, { useValue: route('pet-1', 'client-1') });
    TestBed.overrideProvider(MascotasService, { useValue: { get: jasmine.createSpy() } });
    const fixture = TestBed.createComponent(PetDetailComponent);

    expect(fixture.componentInstance.returnPath).toEqual(['/clientes', 'client-1']);
    expect(fixture.componentInstance.returnLabel).toBe('Volver a la ficha del cliente');
  });
  it('traduce el tamaño extra grande en la ficha de personal', async () => {
    TestBed.overrideProvider(ActivatedRoute, {useValue:route('pet-1')});
    TestBed.overrideProvider(MascotasService, {useValue:{get:async()=>({...pet,pet_size:'EXTRA_LARGE'})}});
    const fixture = TestBed.createComponent(PetDetailComponent);
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Grande - extra');
    expect(fixture.nativeElement.textContent).not.toContain('EXTRA_LARGE');
  });
});

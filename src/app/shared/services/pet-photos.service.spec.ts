import { TestBed } from '@angular/core/testing';
import { PetPhotosService } from './pet-photos.service';
import { SupabaseService } from './supabase.service';

describe('Fotos privadas de mascotas', () => {
  const file = new File(['prueba'], 'foto.jpg', {type:'image/jpeg'});
  const path = 'mascota/nueva.jpg';
  const old = 'mascota/anterior.jpg';
  let photos: PetPhotosService;
  let remove: jasmine.Spy;
  let single: jasmine.Spy;

  beforeEach(() => {
    remove = jasmine.createSpy('remove').and.resolveTo({error:null});
    single = jasmine.createSpy('single');
    const table = {update: () => table, select: () => table, eq: () => table, single};
    const bucket = {upload: async () => ({error:null}), remove};
    const client = {from: () => table, storage: {from: () => bucket}};
    TestBed.configureTestingModule({providers:[{provide:SupabaseService, useValue:{client}}]});
    photos = TestBed.inject(PetPhotosService);
    spyOn(photos, 'preparePath').and.returnValue(path);
  });

  it('recupera una escritura confirmada después de perder la respuesta', async () => {
    single.and.returnValues(Promise.resolve({error:{code:'', message:'Red'}}),
      Promise.resolve({data:{photo_url:path}}));
    expect(await photos.replace('mascota', old, file)).toBe(path);
    expect(remove).toHaveBeenCalledOnceWith([old]);
  });

  it('preserva ambas fotos si la lectura falla o la escritura todavía no es visible', async () => {
    for (const result of [{error:{message:'Red'}}, {data:{photo_url:old}}]) {
      single.and.returnValues(Promise.resolve({data:null}), Promise.resolve(result));
      await expectAsync(photos.replace('mascota', old, file)).toBeRejectedWithError(/Recarga la ficha/);
    }
    expect(remove).not.toHaveBeenCalled();
  });

  it('retira únicamente la nueva ante un rechazo explícito de la escritura', async () => {
    const error = {code:'42501',message:'Sin permiso'};
    single.and.resolveTo({error});
    await expectAsync(photos.replace('mascota', old, file)).toBeRejectedWith(error);
    expect(remove).toHaveBeenCalledOnceWith([path]);
  });
});

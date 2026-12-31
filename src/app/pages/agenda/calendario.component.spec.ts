import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FullCalendarComponent } from '@fullcalendar/angular';
import { provideRouter } from '@angular/router';
import { CalendarioComponent } from './calendario.component';
import { AppointmentsService } from '../../shared/services/appointments.service';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { ClientesService, Client } from '../../shared/services/clientes.service';
import { MascotasService } from '../../shared/services/mascotas.service';
import { EmpleadosService } from '../../shared/services/empleados.service';
import { ServiciosService } from '../../shared/services/servicios.service';
import { TarifasService } from '../../shared/services/tarifas.service';
import { Appointment, DraftItem, ReservationAvailability } from '../../shared/services/appointment.models';
const draft=():DraftItem=>({key:'key',pet_id:'pet',service_id:'service',pet_name:'Perro',service_name:'Baño',price:'50.25',duration_minutes:60,specialist:false,notes:'',weight_kg_at_visit:null,start:'2030-07-29T08:00',stages:[{stage:'SERVICE',employee_id:'e',minutes:60}],quoting:false,quoteRevision:0});
const appointment:Appointment={id:'a',client_id:'c',client_name:'Cliente',starts_at:'2030-07-29T13:00:00Z',ends_at:'2030-07-29T14:00:00Z',version:1,total_price:'50.25',deposit_required:'0',pickup_fee:'0',pickup_type:'NONE',source:'INTERNAL',status:'CONFIRMED',client_notes:'nota pública',cancel_reason:null,created_by:'owner',needs_attention:false,items:[{id:'i',pet_id:'pet',pet_name:'<img src=x onerror=alert(1)>',service_id:'service',service_name:'Baño',price:'50.25',duration_minutes:60,requires_specialist_snapshot:false,notes:null,weight_kg_at_visit:null,stages:[{id:'stage',item_id:'i',stage:'SERVICE',employee_id:'e',employee_name:'Empleado',starts_at:'2030-07-29T13:00:00Z',ends_at:'2030-07-29T14:00:00Z'}]}]};
describe('Agenda interna: permisos, formulario y concurrencia visual',()=>{
 let api:{range:jasmine.Spy;get:jasmine.Spy;save:jasmine.Spy;createWithPlannedEnd:jasmine.Spy;adjustPlannedEnd:jasmine.Spy;availability:jasmine.Spy;internal:jasmine.Spy;transition:jasmine.Spy;saveInternal:jasmine.Spy};let auth:{has:jasmine.Spy};
 beforeEach(()=>{
  api={range:jasmine.createSpy().and.resolveTo([]),get:jasmine.createSpy().and.resolveTo(appointment),save:jasmine.createSpy().and.resolveTo(appointment),createWithPlannedEnd:jasmine.createSpy().and.resolveTo(appointment),adjustPlannedEnd:jasmine.createSpy().and.resolveTo(appointment),availability:jasmine.createSpy().and.resolveTo({can_start_service:true,interval_covered:true,reasons:[]}),internal:jasmine.createSpy().and.resolveTo({notes:'Privado'}),transition:jasmine.createSpy(),saveInternal:jasmine.createSpy()};auth={has:jasmine.createSpy().and.returnValue(true)};
  TestBed.configureTestingModule({imports:[CalendarioComponent],providers:[provideRouter([]),{provide:AppointmentsService,useValue:api},{provide:AuthorizationService,useValue:auth},{provide:ClientesService,useValue:{getAll:async()=>[{id:'c',first_name:'Cliente'}]}},{provide:MascotasService,useValue:{getAll:async()=>[]}},{provide:EmpleadosService,useValue:{getAll:async()=>[{id:'e',employee_name:'Empleado',active:true,profile_active:true,skill_level:'ALL_SERVICES'}]}},{provide:ServiciosService,useValue:{getAll:async()=>[],allowedAddons:async()=>[]}},{provide:TarifasService,useValue:{quote:async()=>({})}}]});
 });
 const fixture=async()=>{const f=TestBed.createComponent(CalendarioComponent);f.detectChanges();for(let n=0;n<10&&f.componentInstance.optionsLoading();n++)await Promise.resolve();f.detectChanges();expect(f.componentInstance.optionsLoading()).toBeFalse();return f;};
 it('retira el horario habilitado si falla una segunda consulta', async () => {
   const f = await fixture();
   const c = f.componentInstance;
   await c.openAppointment('a');
   await c.checkAvailability();
   expect(c.availabilityLabel(c.items()[0], 0, 'e')).toContain('Horario habilitado');
   api.availability.and.rejectWith(new Error('Sin conexión'));
   await c.checkAvailability();
   f.detectChanges();
   expect(c.formError()).toBe('Sin conexión');
   expect(f.nativeElement.textContent).not.toContain('Horario habilitado');
   expect(c.checks()).toEqual({});
 });
 it('invalida la comprobación previa al rechazar una reserva', async () => {
   const f = await fixture();
   const c = f.componentInstance;
   c.openNew();
   c.clientId = 'c';
   c.items.set([draft()]);
   c.touch();
   await c.checkAvailability();
   expect(c.availabilitySummary()).toBeTruthy();
   api.save.and.rejectWith(new Error('Empleado ocupado'));
   await c.save();
   expect(c.formError()).toBe('Empleado ocupado');
   expect(c.availabilitySummary()).toBe('');
   expect(c.checks()).toEqual({});
 });
 it('STAFF consulta pero no tiene acciones de escritura ni puede ejecutar callbacks',async()=>{
  auth.has.and.callFake((p:string)=>p.endsWith('.read'));
  const f=await fixture();await f.componentInstance.openAppointment('a');f.detectChanges();await Promise.resolve();f.detectChanges();
  expect(f.componentInstance.canEdit).toBeFalse();expect(f.nativeElement.textContent).not.toContain('Guardar cita');expect((f.nativeElement.querySelectorAll('textarea')[1] as HTMLTextAreaElement).value).toBe('Privado');
  expect(f.nativeElement.textContent).not.toContain('Añadir cita +');
  expect((f.nativeElement.querySelectorAll('textarea')[1] as HTMLTextAreaElement).readOnly).toBeTrue();
  await f.componentInstance.save();await f.componentInstance.transition('CANCELLED');await f.componentInstance.saveInternal();expect(api.save).not.toHaveBeenCalled();expect(api.transition).not.toHaveBeenCalled();expect(api.saveInternal).not.toHaveBeenCalled();
 });
 it('mantiene el formulario ante rechazo de solapamiento y evita doble envío',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';c.items.set([draft()]);api.save.and.rejectWith(new Error('Empleado ocupado'));
  await c.save();expect(c.isOpen()).toBeTrue();expect(c.items()[0].start).toBe('2030-07-29T08:00');expect(c.formError()).toBe('Empleado ocupado');
  let finish!:(a:Appointment)=>void;api.save.and.callFake(()=>new Promise(r=>finish=r));const pending=c.save();await c.save();expect(api.save).toHaveBeenCalledTimes(2);finish(appointment);await pending;f.detectChanges();
  expect(c.internalLoaded).toBeTrue();expect(c.isOpen()).toBeFalse();expect(c.notice()).toBe('Cita creada correctamente.');
  await c.openAppointment('a');f.detectChanges();expect(f.nativeElement.textContent).toContain('Editar cita');
 });
 it('crea con fin previsto elegido en una sola operación y conserva el formulario si falla',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';c.items.set([draft()]);
  f.detectChanges();
  expect(f.nativeElement.querySelector('input[id^="new-planned-end-"]')).not.toBeNull();
  expect(f.nativeElement.textContent).toContain('Hora prevista de término');
  c.setNewPlannedEndTime('09:30');await c.save();
  expect(api.createWithPlannedEnd).toHaveBeenCalledOnceWith(jasmine.any(Object),'2030-07-29T09:30');
  const chosen=api.createWithPlannedEnd.calls.mostRecent().args[0];
  expect(chosen.items[0].planned_duration_minutes).toBe(90);
  expect(chosen.items[0].stages[0].ends_local).toBe('2030-07-29T09:30:00');
  expect(api.save).not.toHaveBeenCalled();expect(c.isOpen()).toBeFalse();
  c.openNew();c.clientId='c';c.items.set([draft()]);c.setNewPlannedEndTime('09:30');
  api.createWithPlannedEnd.and.rejectWith(new Error('Horario ocupado'));await c.save();
  expect(c.isOpen()).toBeTrue();expect(c.current()).toBeNull();expect(c.formError()).toBe('Horario ocupado');
 });
 it('muestra la fecha seleccionada junto a las horas de inicio y término',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew('2030-07-29T08:00:00');c.clientId='c';c.items.set([draft()]);f.detectChanges();
  expect(f.nativeElement.textContent).toContain('Fecha de atención: lunes, 29 de julio de 2030');
  const root=f.nativeElement as HTMLElement;
  const start=root.querySelector<HTMLInputElement>('input[id^="time-"]');
  const end=root.querySelector<HTMLInputElement>('input[id^="new-planned-end-"]');
  expect(start).not.toBeNull();expect(end).not.toBeNull();
  expect(start!.closest('app-time-picker')?.parentElement).toBe(end!.closest('app-time-picker')?.parentElement);
 });
 it('consulta y guarda el intervalo elegido para principal y adicional',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';
  c.services.set([{id:'service',name:'Baño',kind:'MAIN'} as never,{id:'med',name:'Medicado',kind:'ADD_ON'} as never]);
  const bath=draft();bath.start='2030-07-29T21:10';bath.duration_minutes=90;bath.stages=[{stage:'SERVICE',employee_id:'e',minutes:90}];
  const med={...draft(),key:'med',service_id:'med',service_name:'Medicado',price:'5',duration_minutes:15,start:'2030-07-29T22:40',stages:[{stage:'SERVICE' as const,employee_id:'e',minutes:15}]};
  c.items.set([bath,med]);c.setNewPlannedEndTime('21:55');
  await c.checkAvailability();
  expect(api.availability.calls.allArgs().map(args=>[args[0].starts_local,args[0].ends_local])).toEqual([
   ['2030-07-29T21:10','2030-07-29T21:40:00'],['2030-07-29T21:40:00','2030-07-29T21:55:00']]);
  await c.save();
  const payload=api.createWithPlannedEnd.calls.mostRecent().args[0];
  expect(payload.items.map((item:{planned_duration_minutes?:number})=>item.planned_duration_minutes)).toEqual([30,undefined]);
  expect(payload.items[1].stages[0].ends_local).toBe('2030-07-29T21:55:00');
 });
 it('conserva el trabajador al añadir y cotizar un servicio después de seleccionarlo',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';
  c.pets.set([{id:'pet',client_id:'c',name:'Perro',pet_size:'TOY'} as never]);
  c.services.set([{id:'service',name:'Baño',kind:'MAIN'} as never,{id:'med',name:'Medicado',kind:'ADD_ON'} as never]);
  c.addonPairs.set([{main_id:'service',addon_id:'med'}]);
  c.items.set([draft()]);
  spyOn(TestBed.inject(TarifasService),'quote').and.resolveTo({price:'5',max_price:'15',duration_minutes:15} as never);
  c.setGroupServices(c.petGroups()[0],['service','med']);
  for(let n=0;n<8;n++)await Promise.resolve();
  expect(c.items()[1].quoting).toBeFalse();
  expect(c.items().map(item=>item.stages[0].employee_id)).toEqual(['e','e']);
  expect(c.groupEmployeeId(c.petGroups()[0])).toBe('e');
  c.setNewPlannedEndTime('08:20');await c.checkAvailability();
  expect(c.availabilitySummary()).toContain('Disponibilidad comprobada');
  await c.save();
  expect(api.createWithPlannedEnd).toHaveBeenCalled();
  expect(api.createWithPlannedEnd.calls.mostRecent().args[0].items.every((item:{stages:Array<{employee_id:string}>})=>item.stages.every(stage=>stage.employee_id==='e'))).toBeTrue();
 });
 it('no presenta disponibilidad aprobada si falta un trabajador en un servicio',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';
  const missing={...draft(),key:'med',service_id:'med',stages:[{stage:'SERVICE' as const,employee_id:'',minutes:15}]};
  c.items.set([draft(),missing]);
  expect(c.groupEmployeeId(c.petGroups()[0])).toBe('');
  c.setNewPlannedEndTime('08:20');await c.checkAvailability();
  expect(api.availability).not.toHaveBeenCalled();
  expect(c.availabilitySummary()).toBe('');
  expect(c.formError()).toContain('Selecciona un trabajador');
  await c.save();
  expect(api.createWithPlannedEnd).not.toHaveBeenCalled();
  expect(c.formError()).toContain('Selecciona un trabajador');
 });
 it('comprueba solo al trabajador asignado y omite los horarios de otros empleados',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';c.items.set([draft()]);
  c.employees.set([{id:'e',employee_name:'Diego',skill_level:'ALL_SERVICES'} as never,{id:'e2',employee_name:'María',skill_level:'ALL_SERVICES'} as never]);
  api.availability.and.callFake(async (interval:{employee_id:string})=>({can_start_service:interval.employee_id==='e',interval_covered:interval.employee_id==='e',reasons:interval.employee_id==='e'?[]:['NO_COVERAGE']}));
  await c.checkAvailability();
  expect(api.availability).toHaveBeenCalledTimes(1);
  expect(api.availability.calls.mostRecent().args[0].employee_id).toBe('e');
  expect(c.availabilitySummary()).toContain('trabajador seleccionado');
  expect(c.availabilitySummary()).not.toContain('María');
 });
 it('toma la fecha del inicio cuando la cotización terminaría al día siguiente',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';
  c.services.set([{id:'service',name:'Baño',kind:'MAIN'} as never]);
  const bath=draft();bath.start='2030-07-29T23:00';bath.duration_minutes=120;bath.stages=[{stage:'SERVICE',employee_id:'e',minutes:120}];
  c.items.set([bath]);c.setNewPlannedEndTime('23:30');await c.save();
  expect(api.createWithPlannedEnd.calls.mostRecent().args[1]).toBe('2030-07-29T23:30');
 });
 it('no bloquea en el formulario un inicio nocturno por una hora fija',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();const item=draft();item.start='2030-07-31T20:10:00';c.items.set([item]);
  c.validateNewItem();f.detectChanges();
  expect(c.newItemValid()).toBeTrue();expect(c.newItemError()).toBe('');
 });
 it('guarda inicio y fin juntos sin cambiar el precio y conserva la ficha si falla',async()=>{
  const f=await fixture();const c=f.componentInstance;await c.openAppointment('a');
  f.detectChanges();expect(f.nativeElement.textContent).toContain('Horario de la cita');
  expect(f.nativeElement.querySelector('#schedule-start-time')).not.toBeNull();
  expect(f.nativeElement.querySelector('#planned-end-time')).not.toBeNull();
  expect(f.nativeElement.textContent).not.toContain('Ajustar fin previsto');
  c.scheduleStartTime='08:10';c.plannedEndTime='10:30';const adjusted={...appointment,starts_at:'2030-07-29T13:10:00Z',ends_at:'2030-07-29T15:30:00Z',version:2,items:[{...appointment.items[0],planned_duration_minutes:140}]};
  await c.save();expect(api.save).not.toHaveBeenCalled();expect(c.formError()).toContain('Guardar horario');
  api.save.and.resolveTo(adjusted);await c.saveSchedule();
  const payload=api.save.calls.mostRecent().args[0];
  expect(api.save.calls.mostRecent().args[1]).toBe(appointment);
  expect(payload.items[0].stages[0].starts_local).toBe('2030-07-29T08:10');
  expect(payload.items[0].stages[0].ends_local).toBe('2030-07-29T10:30:00');
  expect(c.current()?.ends_at).toBe(adjusted.ends_at);expect(c.current()?.total_price).toBe(appointment.total_price);
  expect(c.isOpen()).toBeTrue();
  api.save.and.rejectWith(new Error('Horario ocupado'));c.plannedEndTime='11:00';await c.saveSchedule();
  expect(c.current()?.ends_at).toBe(adjusted.ends_at);expect(c.adjustError()).toBe('Horario ocupado');
  c.touch();await c.saveSchedule();expect(api.save).toHaveBeenCalledTimes(2);expect(c.adjustError()).toContain('Guarda primero');
 });
 it('descarta una comprobación antigua si cambian los tiempos',async()=>{
  const f=await fixture();const c=f.componentInstance;c.items.set([draft()]);let resolve!:(r:ReservationAvailability)=>void;api.availability.and.callFake(()=>new Promise(r=>resolve=r));
  const pending=c.checkAvailability();c.items()[0].start='2030-07-29T12:00';c.touch();resolve({can_start_service:true,interval_covered:true,reasons:[],windows:[],notice:''});await pending;
  expect(c.checks()).toEqual({});expect(c.checking()).toBeFalse();
 });
 it('espera a terminar las cotizaciones antes de consultar disponibilidad',async()=>{
  const f=await fixture();const c=f.componentInstance;const item=draft();item.quoting=true;c.items.set([item]);
  await c.checkAvailability();expect(api.availability).not.toHaveBeenCalled();expect(c.checking()).toBeFalse();
 });
 it('carga etapas históricas y notas separadas; no publica HTML en títulos del calendario',async()=>{
  const f=await fixture();const c=f.componentInstance;await c.openAppointment('a');f.detectChanges();
  expect(c.items()[0].id).toBe('i');expect(c.internalNotes).toBe('Privado');
  expect(f.nativeElement.querySelector('img[src="x"]')).toBeNull();
  const renderer=c.options().eventContent as (arg:unknown)=>{domNodes:HTMLElement[]};const result=renderer({event:{title:'<img src=x onerror=alert(1)>'}});
  expect(result.domNodes[0].querySelector('img')).toBeNull();expect(result.domNodes[0].textContent).toContain('<img');
  const week=renderer({view:{type:'timeGridWeek',title:''},event:{title:'Detalle completo',extendedProps:{petName:'Zeus'}},timeText:'09:00'});
  expect(week.domNodes[0].textContent).toContain('Zeus');expect(week.domNodes[0].textContent).not.toContain('Detalle completo');
  expect(c.options().timeZone).toBe('America/Lima');expect(c.options().slotMaxTime).toBe('24:00:00');expect(c.options().slotEventOverlap).toBeFalse();
 });
 it('muestra el nombre y precio de un servicio antiguo eliminado sin permitir reprogramarlo',async()=>{
  const historical={...appointment,items:[{...appointment.items[0],service_id:null,service_name:'Servicio antiguo',price:'41.50'}]};
  api.get.and.resolveTo(historical);
  const f=await fixture();await f.componentInstance.openAppointment('a');f.detectChanges();
  expect(f.componentInstance.canEdit).toBeFalse();
  expect(f.nativeElement.textContent).toContain('Servicio antiguo');
  expect(f.nativeElement.textContent).toContain('41.50');
  expect(f.nativeElement.textContent).toContain('servicios retirados del catálogo');
 });
 it('una carga de ficha fallida no se convierte en un alta con datos anteriores',async()=>{
  const f=await fixture();api.get.and.rejectWith(new Error('Cita inexistente'));await f.componentInstance.openAppointment('missing');
  expect(f.componentInstance.canEdit).toBeFalse();expect(f.componentInstance.clientId).toBe('');expect(f.componentInstance.formError()).toBe('Cita inexistente');
 });
 it('solo ofrece especialista para corte y no inventa reparto al activar relevo',async()=>{
  const f=await fixture();const c=f.componentInstance;const i=draft();i.service_id=c.bathCutServiceId;i.specialist=true;i.duration_minutes=120;c.items.set([i]);c.split(i,true);
  expect(i.stages.map(s=>s.minutes)).toEqual([null,null]);
  c.employees.set([{id:'assistant',skill_level:'ASSISTANT'} as never,{id:'specialist',skill_level:'ALL_SERVICES'} as never]);
  expect(c.candidates(i,1).map(e=>e.id)).toEqual(['specialist']);expect(c.candidates(i,0).length).toBe(2);
 });
 it('navega las vistas de plantilla con FullCalendar real y conserva etapas después18 sin recargas repetidas',async()=>{
  const late={...appointment,starts_at:'2030-07-29T23:00:00Z',ends_at:'2030-07-30T00:00:00Z',items:[{...appointment.items[0],stages:[{...appointment.items[0].stages[0],starts_at:'2030-07-29T23:00:00Z',ends_at:'2030-07-30T00:00:00Z'}]}]};
  api.range.and.resolveTo([late]);const f=await fixture();
  const calendar=f.debugElement.query(By.directive(FullCalendarComponent)).componentInstance as FullCalendarComponent;
  const c=f.componentInstance;
  expect(calendar.getApi().view.type).toBe('dayGridMonth');
  c.changeView('multiMonthYear');f.detectChanges();
  expect(calendar.getApi().view.type).toBe('multiMonthYear');
  c.changeView('timeGridDay');f.detectChanges();
  expect(calendar.getApi().view.type).toBe('timeGridDay');
  c.changeView('timeGridWeek');calendar.getApi().gotoDate('2030-07-29');
  for(let n=0;n<10;n++)await Promise.resolve();f.detectChanges();
  await Promise.resolve();f.detectChanges();
  expect(c.calendarTitle()).toBe(calendar.getApi().view.title);
  expect((f.nativeElement.querySelector('button[aria-label="Vista del calendario"]') as HTMLButtonElement).textContent?.trim()).toBe('Semana');
  const requests=api.range.calls.count();
  await new Promise<void>(resolve=>setTimeout(resolve,0));f.detectChanges();
  expect(f.nativeElement.querySelector('full-calendar').textContent).toContain('<img src=x onerror=alert(1)>');
  expect(f.nativeElement.querySelector('full-calendar img')).toBeNull();
  expect(f.nativeElement.querySelector('full-calendar .event-fc-color')).not.toBeNull();
  expect(api.range.calls.count()).toBe(requests);
  (f.nativeElement.querySelector('full-calendar .event-fc-color') as HTMLElement).click();
  await Promise.resolve();expect(api.get).toHaveBeenCalledWith('a');
  c.close();const oldStart=calendar.getApi().view.activeStart;
  c.navigate('next');expect(calendar.getApi().view.activeStart).not.toEqual(oldStart);
  c.navigate('prev');expect(calendar.getApi().view.activeStart).toEqual(oldStart);
 });

 it('separa el día por empleados y conserva filtros, apertura y selección de horas',async()=>{
  const f=await fixture();const c=f.componentInstance;
  c.employees.set([{id:'e',employee_name:'Empleado',active:true,profile_active:true,skill_level:'ALL_SERVICES'} as never,{id:'e2',employee_name:'Diego',active:true,profile_active:true,skill_level:'ALL_SERVICES'} as never]);
  const calendar=f.debugElement.query(By.directive(FullCalendarComponent)).componentInstance as FullCalendarComponent;
  c.changeView('timeGridDay');calendar.getApi().gotoDate('2030-07-29');
  for(let n=0;n<10;n++)await Promise.resolve();
  const first={...appointment.items[0],stages:[{...appointment.items[0].stages[0],stage:'BATH' as const}]};
  const second={...appointment.items[0],id:'i2',service_name:'Corte',stages:[{...appointment.items[0].stages[0],id:'stage2',item_id:'i2',stage:'CUT' as const,employee_id:'e2',employee_name:'Diego',starts_at:'2030-07-29T14:00:00Z',ends_at:'2030-07-29T15:00:00Z'}]};
  c.rows.set([{...appointment,items:[first,second]}]);f.detectChanges();
  const region=f.nativeElement.querySelector('[aria-label="Agenda del día por empleado"]') as HTMLElement;
  expect(region).not.toBeNull();
  expect(Array.from(region.querySelectorAll('h3')).map(header=>header.textContent?.trim())).toEqual(['Empleado','Diego']);
  expect(c.dayColumns().map(column=>column.events.map(event=>event.id))).toEqual([['stage'],['stage2']]);
  (region.querySelector('button[aria-label*="09:00–10:00"]') as HTMLButtonElement).click();
  await Promise.resolve();expect(api.get).toHaveBeenCalledWith('a');
  c.close();
  (region.querySelector('button[aria-label="Añadir cita para Diego a las 08:00"]') as HTMLButtonElement).click();
  c.clientId='c';c.addItem();
  expect(c.items()[0].start).toBe('2030-07-29T08:00:00');
  expect(c.items()[0].stages[0].employee_id).toBe('e2');
  c.close();c.setEmployeeFilter('e2');f.detectChanges();
  expect(Array.from(region.querySelectorAll('h3')).map(header=>header.textContent?.trim())).toEqual(['Diego']);
  c.navigate('next');for(let n=0;n<10;n++)await Promise.resolve();
  expect(c.dayDate()).toBe('2030-07-30');
 });
 it('apila etapas breves consecutivas sin que sus tarjetas se tapen en Día',async()=>{
  const f=await fixture();const c=f.componentInstance;
  const calendar=f.debugElement.query(By.directive(FullCalendarComponent)).componentInstance as FullCalendarComponent;
  c.changeView('timeGridDay');calendar.getApi().gotoDate('2030-07-29');
  for(let n=0;n<10;n++)await Promise.resolve();
  c.rows.set([[5,11],[13,15],[15,17]].map(([start,end],index)=>({...appointment,id:`appointment-${index}`,items:[{...appointment.items[0],id:`item-${index}`,stages:[{...appointment.items[0].stages[0],id:`stage-${index}`,starts_at:`2030-07-29T17:${String(start).padStart(2,'0')}:00Z`,ends_at:`2030-07-29T17:${String(end).padStart(2,'0')}:00Z`}]}]})));
  const events=c.dayColumns()[0].events;
  expect(events.length).toBe(3);
  for(let index=1;index<events.length;index++)expect(events[index].top).toBeGreaterThanOrEqual(events[index-1].top+events[index-1].height+2);
 });
 it('muestra una sola tarjeta para servicios consecutivos de la misma cita y trabajador',async()=>{
  const f=await fixture();const c=f.componentInstance;
  const calendar=f.debugElement.query(By.directive(FullCalendarComponent)).componentInstance as FullCalendarComponent;
  c.changeView('timeGridDay');calendar.getApi().gotoDate('2030-07-29');
  for(let n=0;n<10;n++)await Promise.resolve();
  const items=[[0,11],[11,14],[14,17],[17,20]].map(([start,end],index)=>({...appointment.items[0],id:`item-${index}`,service_name:`Servicio ${index+1}`,stages:[{...appointment.items[0].stages[0],id:`stage-${index}`,starts_at:`2030-07-29T14:${String(start).padStart(2,'0')}:00Z`,ends_at:`2030-07-29T14:${String(end).padStart(2,'0')}:00Z`}]}));
  c.rows.set([{...appointment,items}]);
  const events=c.dayColumns()[0].events;
  expect(events.length).toBe(1);
  expect(events[0].time).toBe('09:00–09:20');
  expect(events[0].subtitle).toContain('4 servicios');
 });

 it('permite borrar una búsqueda sin perder los otros filtros de agenda', async () => {
  const f = await fixture();
  const c = f.componentInstance;
  c.setEmployeeFilter('e');
  c.search = 'Luna';
  f.detectChanges();
  const root = f.nativeElement as HTMLElement;
  const search = root.querySelector<HTMLInputElement>('input[type="search"]')!;
  expect(search.labels?.[0]?.textContent).toContain('Cliente o mascota');
  root.querySelector<HTMLButtonElement>('button[aria-label="Limpiar búsqueda"]')!.click();
  expect(c.search).toBe('');
  expect(c.employeeFilter).toBe('e');
  expect(document.activeElement).toBe(search);
 });

 it('permite cambiar vista y filtros con los selectores compartidos',async()=>{
  const f=await fixture();const c=f.componentInstance;
  const choose=(label:string,option:string)=>{
   const trigger=f.nativeElement.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
   expect(trigger).not.toBeNull();trigger.click();f.detectChanges();
   const list=trigger.closest('app-custom-select');
   const choice=Array.from(list?.querySelectorAll<HTMLButtonElement>('button[role="option"]')??[]).find(button=>button.textContent?.trim()===option);
   expect(choice).toBeDefined();choice!.click();f.detectChanges();
  };
  choose('Vista del calendario','Día');
  expect(c.currentView()).toBe('timeGridDay');
  choose('Filtrar por empleado','Empleado');
  expect(c.employeeFilter).toBe('e');expect(api.range.calls.mostRecent().args[2]).toBe('e');
  choose('Filtrar por estado','Programada');
  expect(c.statusFilter).toBe('CONFIRMED');expect(api.range.calls.allArgs().some(args=>args[3]==='CONFIRMED')).toBeTrue();expect(api.range.calls.allArgs().some(args=>args[3]==='IN_PROGRESS')).toBeTrue();
  choose('Filtrar por empleado','Todos');choose('Filtrar por estado','Todos');
  expect(c.employeeFilter).toBe('');expect(c.statusFilter).toBe('');
  expect(api.range.calls.mostRecent().args[2]).toBeNull();expect(api.range.calls.mostRecent().args[3]).toBeNull();
 });

 it('cambia cada vista con una sola activación y marca la vista activa',async()=>{
  const f=await fixture();
  const root:HTMLElement=f.nativeElement;
  const views=root.querySelector('[role="group"][aria-label="Vista del calendario"]')!;
  const buttons=Array.from(views.querySelectorAll('button'));
  expect(buttons.map(button=>button.textContent?.trim())).toEqual(['Mes','Año','Semana','Día']);
  for(const [index,key] of ['multiMonthYear','timeGridWeek','timeGridDay','dayGridMonth'].entries()){
   const button=buttons[(index+1)%buttons.length];
   button.click();f.detectChanges();
   expect(f.componentInstance.currentView()).toBe(key);
   expect(views.querySelector('button[aria-pressed="true"]')).toBe(button);
  }
 });

 it('abre la fecha con un toque breve y descarta un gesto de desplazamiento',async()=>{
  const matchMedia = window.matchMedia.bind(window);
  spyOn(window,'matchMedia').and.callFake(query=>matchMedia(query==='(pointer: coarse)' ? 'all' : query));
  const f=await fixture();
  const c=f.componentInstance;
  const calendar=f.debugElement.query(By.directive(FullCalendarComponent)).componentInstance as FullCalendarComponent;
  calendar.getApi().gotoDate('2030-07-29');
  f.detectChanges();
  await new Promise<void>(resolve=>setTimeout(resolve,0));
  const target=(f.nativeElement as HTMLElement).querySelector<HTMLElement>('full-calendar [role="gridcell"][data-date="2030-07-29"]')!;
  target.scrollIntoView({block:'center'});
  await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
  const rect=target.getBoundingClientRect();
  const x=rect.left+rect.width/2;
  const y=rect.top+rect.height/2;
  const point=new Touch({identifier:1,target,clientX:x,clientY:y,pageX:x+window.scrollX,pageY:y+window.scrollY});
  const touch=(type:string)=>{
   const event=new TouchEvent(type,{bubbles:true,changedTouches:[point],touches:type==='touchstart'?[point]:[]});
   Object.defineProperties(event,{pageX:{value:point.pageX},pageY:{value:point.pageY}});
   target.dispatchEvent(event);
  };
  const settle=async()=>{await new Promise<void>(resolve=>setTimeout(resolve,0));f.detectChanges();};
  const open=spyOn(c,'openNew').and.callThrough();

  touch('touchstart');
  document.dispatchEvent(new Event('scroll'));
  touch('touchend');
  await settle();
  expect(open).not.toHaveBeenCalled();

  touch('touchstart');
  touch('touchcancel');
  await settle();
  expect(open).not.toHaveBeenCalled();

  touch('touchstart');
  touch('touchend');
  await settle();
  expect(open).toHaveBeenCalledOnceWith('2030-07-29T07:00:00');
  expect(c.isOpen()).toBeTrue();
  c.close();f.detectChanges();

  auth.has.and.callFake(permission=>permission==='appointments.read');
  touch('touchstart');
  touch('touchend');
  await settle();
  expect(c.isOpen()).toBeFalse();
 });

 for(const status of ['COMPLETED','CANCELLED'] as const){
  it(`consulta una cita pasada ${status} desde el calendario y conserva su detalle sin editarla`,async()=>{
   const historical:Appointment={...appointment,status,starts_at:'2020-07-28T13:00:00Z',ends_at:'2020-07-28T14:00:00Z',cancel_reason:status==='CANCELLED'?'Cancelación sintética de aceptación':null,
    items:[{...appointment.items[0],stages:[{...appointment.items[0].stages[0],starts_at:'2020-07-28T13:00:00Z',ends_at:'2020-07-28T14:00:00Z'}]}]};
   api.range.and.resolveTo([historical]);api.get.and.resolveTo(historical);
   const f=await fixture();const c=f.componentInstance;
   const calendar=f.debugElement.query(By.directive(FullCalendarComponent)).componentInstance as FullCalendarComponent;
   c.statusFilter=status;calendar.getApi().gotoDate('2020-07-28');
   for(let n=0;n<10;n++)await Promise.resolve();f.detectChanges();
   await new Promise<void>(resolve=>setTimeout(resolve,0));f.detectChanges();
   expect(api.range.calls.allArgs().some(args=>args[3]===status)).toBeTrue();
   expect(f.nativeElement.querySelector('full-calendar').textContent).toContain(c.statuses[status]);
   const event=f.nativeElement.querySelector('full-calendar .event-fc-color') as HTMLElement;
   expect(event).not.toBeNull();event.click();
   for(let n=0;n<10;n++)await Promise.resolve();f.detectChanges();
   expect(c.current()).toEqual(historical);expect(c.canEdit).toBeFalse();
   expect(c.items()[0].price).toBe('50.25');expect(c.items()[0].duration_minutes).toBe(60);
   expect(c.items()[0].stages[0].employee_id).toBe('e');
   if(status==='CANCELLED')expect(f.nativeElement.textContent).toContain(historical.cancel_reason);
   await c.save();expect(api.save).not.toHaveBeenCalled();
   c.close();await c.openAppointment(historical.id);f.detectChanges();
   expect(c.current()).toEqual(historical);expect(api.get).toHaveBeenCalledTimes(2);
  });
 }

 it('seleccionar un día sin hora en mes conserva una fecha local válida para el formulario',async()=>{
  const f=await fixture();const calendar=f.debugElement.query(By.directive(FullCalendarComponent)).componentInstance as FullCalendarComponent;
  calendar.getApi().select('2030-07-29','2030-07-30');f.detectChanges();
  expect(f.componentInstance.isOpen()).toBeTrue();
  const c=f.componentInstance;c.clientId='c';c.addItem();
  expect(c.items()[0].start).toBe('2030-07-29T07:00:00');
  c.pets.set([{id:'pet',client_id:'c',name:'Perro',pet_size:'TOY'} as never]);
  c.setGroupPet(c.petGroups()[0],'pet');f.detectChanges();
  expect(f.nativeElement.textContent).toContain('Hora de inicio');
  expect(f.nativeElement.textContent).not.toContain('Fecha de la atención');
  c.setItemTime(c.items()[0],'09:30:00');
  expect(c.items()[0].start).toBe('2030-07-29T09:30:00');
 });

 it('una cotización fallida de un servicio retirado no contamina el nuevo formulario',async()=>{
  const f=await fixture();const c=f.componentInstance;const i=draft();c.items.set([i]);
  c.pets.set([{id:'pet',client_id:'c',pet_size:'TOY',breed_id:'00000000-0000-4000-8000-000000000001',name:'Perro'} as never]);
  c.services.set([{id:'service',name:'Baño',requires_specialist:false} as never]);
  let reject!:(error:Error)=>void;spyOn(TestBed.inject(TarifasService),'quote').and.callFake(()=>new Promise((_resolve,r)=>reject=r));
  const previous=c.quote(i);c.items.set([]);c.touch();reject(new Error('Cotización anterior denegada'));await previous;
  expect(c.formError()).toBe('');expect(c.items()).toEqual([]);
 });

 it('selecciona dos servicios en una sola tarjeta y envía ambos para la misma mascota',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew('2030-07-29T08:00:00');
  c.pets.set([{id:'pet',client_id:'c',name:'Perro',pet_size:'TOY',breed_id:null} as never]);
  c.services.set([{id:'service',name:'Baño',kind:'MAIN',requires_specialist:false},{id:'corte',name:'Corte',kind:'ADD_ON',requires_specialist:false}] as never);
  c.addonPairs.set([{main_id:'service',addon_id:'corte'}]);
  spyOn(TestBed.inject(TarifasService),'quote').and.callFake(async(id:string)=>({price:'50.25',max_price:'50.25',duration_minutes:id==='service'?60:30} as never));
  c.setClient('c');
  expect(c.petGroups().length).toBe(1);expect(c.items()[0].start).toBe('2030-07-29T08:00:00');
  c.addItem();expect(c.petGroups().length).toBe(1);
  c.setGroupPet(c.petGroups()[0],'pet');f.detectChanges();
  const root=f.nativeElement as HTMLElement;const trigger=root.querySelector<HTMLButtonElement>('button[aria-label="Selecciona un servicio"]');
  expect(trigger).not.toBeNull();trigger!.click();f.detectChanges();
  trigger!.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));f.detectChanges();
  expect(c.isOpen()).toBeTrue();expect(trigger!.getAttribute('aria-expanded')).toBe('false');
  trigger!.click();f.detectChanges();
  const choose=(name:string)=>{const options=Array.from(root.querySelectorAll<HTMLButtonElement>('app-multi-select button[role="option"]'));const choice=options.find(button=>button.textContent?.trim()===name);expect(choice).toBeDefined();choice!.click();f.detectChanges();};
  choose('Baño · Principal');choose('Corte · Adicional');
  for(let n=0;n<8;n++)await Promise.resolve();f.detectChanges();
  expect(root.querySelectorAll('form fieldset > section').length).toBe(1);
  expect(c.items().map(item=>item.pet_id)).toEqual(['pet','pet']);
  expect(c.items()[1].start).toBe('2030-07-29T09:00:00');
  c.setGroupEmployee(c.petGroups()[0],'e');
  expect(c.items().every(item=>item.stages[0].employee_id==='e')).toBeTrue();
  await c.save();
  const saved=api.save.calls.mostRecent().args[0];
  expect(saved.items.map((item:{service_id:string})=>item.service_id)).toEqual(['service','corte']);
  expect(saved.items[1].stages[0].starts_local).toBe('2030-07-29T09:00:00');
 });
 it('rechaza dos principales y un adicional incompatible antes de guardar',async()=>{
  const f=await fixture();const c=f.componentInstance;c.clientId='c';
  c.pets.set([{id:'pet',client_id:'c',name:'Perro',pet_size:'TOY'} as never]);
  c.services.set([
   {id:'service',name:'Baño',kind:'MAIN'},
   {id:'corte',name:'Corte',kind:'MAIN'},
   {id:'med',name:'Medicado',kind:'ADD_ON',can_sell_alone:false},
  ] as never);
  c.items.set([draft()]);
  c.setGroupServices(c.petGroups()[0],['service','corte']);
  expect(c.items().length).toBe(1);expect(c.formError()).toContain('solo un servicio principal');
  c.setGroupServices(c.petGroups()[0],['service','med']);
  expect(c.items().length).toBe(1);expect(c.formError()).toContain('no puede combinarse');
 });
 it('acepta ambos baños medicados con Baño y corte y mantiene incompatible Corte estético',async()=>{
  const f=await fixture();const c=f.componentInstance;c.clientId='c';
  c.pets.set([{id:'pet',client_id:'c',name:'Perro',pet_size:'TOY'} as never]);
  c.services.set([
   {id:'bath-cut',name:'Baño y corte',kind:'MAIN',requires_specialist:true},
   {id:'cut',name:'Corte estético',kind:'MAIN',requires_specialist:true},
   {id:'med-parasites',name:'Baño medicado para parásitos externos',kind:'ADD_ON',can_sell_alone:false},
   {id:'med-skin',name:'Baño medicado para piel delicada',kind:'ADD_ON',can_sell_alone:false},
  ] as never);
  c.addonPairs.set([{main_id:'bath-cut',addon_id:'med-parasites'},{main_id:'bath-cut',addon_id:'med-skin'}]);
  const item=draft();item.service_id='bath-cut';c.items.set([item]);
  const group=c.petGroups()[0];
  c.setGroupServices(group,['bath-cut','med-parasites','med-skin']);
  expect(c.selectedServices(c.petGroups()[0])).toEqual(['bath-cut','med-parasites','med-skin']);
  expect(c.formError()).toBe('');
  c.setGroupServices(c.petGroups()[0],['cut','med-parasites']);
  expect(c.selectedServices(c.petGroups()[0])).toEqual(['bath-cut','med-parasites','med-skin']);
  expect(c.formError()).toContain('no puede combinarse');
 });
 it('autocompleta el mínimo del rango y permite cambiar el precio final',async()=>{
  const f=await fixture();const c=f.componentInstance;c.clientId='c';
  const item=draft();c.items.set([item]);
  c.pets.set([{id:'pet',client_id:'c',name:'Perro',pet_size:'TOY'} as never]);
  c.services.set([{id:'service',name:'Baño',kind:'MAIN',requires_specialist:false} as never]);
  spyOn(TestBed.inject(TarifasService),'quote').and.resolveTo({price:'40.00',max_price:'45.00',duration_minutes:60} as never);
  await c.quote(item);
  expect(item.price).toBe('40.00');expect(item.min_price).toBe('40.00');expect(item.max_price).toBe('45.00');
  c.setItemPrice(item,'43.00');expect(item.price).toBe('43.00');
 });
 it('limpia el aviso de precio al terminar la cotización de Corte de uñas',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';
  c.pets.set([{id:'pet',client_id:'c',name:'Perro',pet_size:'TOY'} as never]);
  c.services.set([{id:'service',name:'Baño',kind:'MAIN',requires_specialist:false} as never,{id:c.nailCutServiceId,name:'Corte de uñas',kind:'ADD_ON',requires_specialist:false} as never]);
  c.addonPairs.set([{main_id:'service',addon_id:c.nailCutServiceId}]);
  c.items.set([draft()]);
  spyOn(TestBed.inject(TarifasService),'quote').and.resolveTo({price:'5.00',max_price:'5.00',duration_minutes:10} as never);
  c.setGroupServices(c.petGroups()[0],['service',c.nailCutServiceId]);
  for(let n=0;n<8;n++)await Promise.resolve();
  expect(c.items()[1].price).toBe('5.00');
  expect(c.newItemError()).toBe('');
  expect(c.newItemValid()).toBeTrue();
 });
 it('muestra solo nombre y precio final en cada servicio incluido',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';
  c.items.set([{...draft(),price:'40.00',min_price:'40.00',max_price:'45.00'}]);f.detectChanges();
  const included=()=>f.nativeElement.querySelector('section.mt-4.overflow-hidden') as HTMLElement;
  expect(included().textContent).toContain('Baño');
  expect(included().textContent).toContain('Precio final (S/ 40.00–45.00)');
  expect(included().textContent).not.toContain('Duración cotizada');
  expect(included().textContent).not.toContain('Precio definido');
  expect(included().querySelector('input[inputmode="decimal"]')).not.toBeNull();
  c.items.set([{...draft(),price:'5.00',min_price:'5.00',max_price:'5.00'}]);f.detectChanges();
  expect(included().textContent).toContain('Precio final (S/ 5.00)');
  expect(included().querySelector('input[inputmode="decimal"]')).not.toBeNull();
  c.setItemPrice(c.items()[0],'7.50');
  expect(c.items()[0].price).toBe('7.50');
  c.items.set([{...draft(),service_id:c.nailCutServiceId,service_name:'Corte de uñas',price:'5.00',min_price:'5.00',max_price:'5.00'}]);f.detectChanges();
  expect(included().querySelector('input[inputmode="decimal"]')).toBeNull();
  c.setItemPrice(c.items()[0],'7.50');
  expect(c.items()[0].price).toBe('5.00');
 });
 it('pide asignar tamaño a la mascota antes de cotizar una cita',async()=>{
  const f=await fixture();const c=f.componentInstance;c.clientId='c';
  const item=draft();c.items.set([item]);
  c.pets.set([{id:'pet',client_id:'c',name:'Perro',pet_size:null} as never]);
  c.services.set([{id:'service',name:'Baño',kind:'MAIN'} as never]);
  const quote=spyOn(TestBed.inject(TarifasService),'quote');
  await c.quote(item);
  expect(quote).not.toHaveBeenCalled();
  expect(c.formError()).toContain('cinco tamaños');
 });

 it('reinicia una sola tarjeta al cambiar de cliente',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew('2030-07-29T08:00:00');
  c.setClient('c');expect(c.items().length).toBe(1);expect(c.petGroups().length).toBe(1);
  c.setClient('');expect(c.items()).toEqual([]);
  c.setClient('c');expect(c.items().length).toBe(1);expect(c.petGroups().length).toBe(1);
 });

 it('incluye el WhatsApp en las opciones del cliente',async()=>{
  const f=await fixture();const c=f.componentInstance;
  c.clients.set([
   {id:'one',first_name:'Ana',last_name:'López',whatsapp:'+51 999-111-222',phone:null} as Client,
   {id:'two',first_name:'Luis',last_name:'Pérez',whatsapp:'988333444',phone:null} as Client,
  ]);
    expect(c.clientOptions()).toEqual([{value:'one',label:'Ana López · +51 999-111-222'},{value:'two',label:'Luis Pérez · 988333444'}]);
 });

 it('espera la duración anterior aunque las cotizaciones terminen en distinto orden',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew('2030-07-29T08:00:00');c.clientId='c';
  c.pets.set([{id:'pet',client_id:'c',name:'Perro',pet_size:'TOY',breed_id:null} as never]);
  c.services.set([{id:'service',name:'Baño',kind:'MAIN',requires_specialist:false},{id:'corte',name:'Corte',kind:'ADD_ON',requires_specialist:false}] as never);
  c.addonPairs.set([{main_id:'service',addon_id:'corte'}]);
  const resolvers:Record<string,(result:never)=>void>={};
  spyOn(TestBed.inject(TarifasService),'quote').and.callFake((id:string)=>new Promise(resolve=>{resolvers[id]=resolve;}));
  c.addItem();c.setGroupPet(c.petGroups()[0],'pet');
  c.setGroupServices(c.petGroups()[0],['service']);c.setGroupServices(c.petGroups()[0],['service','corte']);
  resolvers['corte']({price:'20',max_price:'20',duration_minutes:30} as never);for(let n=0;n<4;n++)await Promise.resolve();
  expect(c.items()[1].start).toBe('');
  resolvers['service']({price:'50',max_price:'50',duration_minutes:60} as never);for(let n=0;n<4;n++)await Promise.resolve();
  expect(c.items()[1].start).toBe('2030-07-29T09:00:00');
  c.setItemTime(c.items()[0],'10:00:00');expect(c.items()[1].start).toBe('2030-07-29T11:00:00');
  c.setItemTime(c.items()[1],'12:00:00');c.setItemTime(c.items()[0],'09:00:00');
  expect(c.items()[1].start).toBe('2030-07-29T10:00:00');
 });

 it('mantiene una sola mascota y permite varios servicios para ella',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';
  const first=draft();const second={...draft(),key:'other',service_id:'corte',service_name:'Corte',id:'item-2',price:'73.25'};
  c.items.set([{...first,id:'item-1'},second]);f.detectChanges();
  expect(c.petGroups().length).toBe(1);expect(c.selectedServices(c.petGroups()[0])).toEqual(['service','corte']);
  c.addItem();f.detectChanges();expect(c.petGroups().length).toBe(1);
  expect((f.nativeElement as HTMLElement).textContent).not.toContain('Añadir mascota');
 });

 it('recupera el servicio guardado y su tarifa al desmarcarlo y volverlo a marcar',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';
  const saved={...draft(),id:'item-1',price:'73.25'};
  const existing={...appointment,items:[{...appointment.items[0],id:'item-1',price:'73.25'}]};
  c.current.set(existing);c.items.set([saved]);c.services.set([]);c.scheduleStartTime=c.itemTimeFromInstant(existing.starts_at);c.plannedEndTime=c.itemTimeFromInstant(existing.ends_at);
  const quote=spyOn(TestBed.inject(TarifasService),'quote');
  c.setGroupServices(c.petGroups()[0],[]);
  expect(c.items()[0].service_id).toBe('');
  expect(c.serviceOptions(c.petGroups()[0]).map(option=>option.value)).toContain('service');
  c.setGroupServices(c.petGroups()[0],['service']);
  expect(c.items()[0].id).toBe('item-1');expect(c.items()[0].price).toBe('73.25');
  expect(quote).not.toHaveBeenCalled();
  await c.save();expect(api.save.calls.mostRecent().args[0].items[0].id).toBe('item-1');
  expect(api.save.calls.mostRecent().args[1]).toBe(existing);
 });

 it('conserva una cita histórica con varias mascotas en modo no reprogramable',async()=>{
  const second={...appointment.items[0],id:'i-2',pet_id:'pet-2',pet_name:'Otro perro',stages:[{...appointment.items[0].stages[0],id:'stage-2',item_id:'i-2'}]};
  const historical={...appointment,items:[appointment.items[0],second]};
  api.get.and.resolveTo(historical);
  const f=await fixture();const c=f.componentInstance;await c.openAppointment('a');f.detectChanges();
  expect(c.historicalMultiPet).toBeTrue();expect(c.canEdit).toBeFalse();expect(c.items().length).toBe(2);
  expect((f.nativeElement as HTMLElement).textContent).toContain('cita histórica contiene varias mascotas');
  expect((f.nativeElement as HTMLElement).textContent).toContain('Cancelar reserva');
  await c.save();expect(api.save).not.toHaveBeenCalled();
 });

 it('sincroniza la hora de inicio con el valor de Lima y conserva el día',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';const i=draft();i.start='2030-07-29T08:15:27';c.items.set([i]);f.detectChanges();
  const time=f.nativeElement.querySelector('#time-key') as HTMLInputElement;
  expect(f.nativeElement.querySelector('#date-key')).toBeNull();expect(time.value).toBe('08:15:27');
  const timePicker=(time as HTMLInputElement & {_flatpickr:{setDate:(value:string,trigger:boolean)=>void}})._flatpickr;
  timePicker.setDate('09:20:35',true);f.detectChanges();
  expect(i.start).toBe('2030-07-29T09:20:35');expect(time.value).toBe('09:20:35');
 });

 it('abre el selector de hora por encima del modal',async()=>{
  const f=await fixture();const c=f.componentInstance;c.openNew();c.clientId='c';c.items.set([draft()]);f.detectChanges();
  const time=f.nativeElement.querySelector('#time-key') as HTMLInputElement;
  time.click();
  const timePopup=document.querySelector<HTMLElement>('.flatpickr-calendar.open');
  expect(timePopup).not.toBeNull();
  expect(Number(getComputedStyle(timePopup!).zIndex)).toBeGreaterThan(99999);
  c.pending.set(true);f.detectChanges();
  expect(document.querySelector('.flatpickr-calendar.open')).toBeNull();
 });

 it('protege las notas y el horario pendientes antes de finalizar o cancelar', async () => {
  const f=await fixture(); const c=f.componentInstance;
  await c.openAppointment('a');
  c.notes='Nota sin guardar'; c.touch(); f.detectChanges();
  const complete=[...(f.nativeElement as HTMLElement).querySelectorAll('button')].find(b=>b.textContent?.includes('Marcar atendida'));
  expect(complete?.disabled).toBeTrue();
  await c.transition('COMPLETED'); expect(c.notes).toBe('Nota sin guardar');
  await c.openAppointment('a'); c.plannedEndTime='09:30'; c.cancelReason='Prueba';
  await c.transition('CANCELLED'); expect(api.transition).not.toHaveBeenCalled();
  c.plannedEndTime='09:00';
  api.transition.and.resolveTo({...appointment,status:'COMPLETED'});
  await c.transition('COMPLETED'); expect(api.transition).toHaveBeenCalledTimes(1);
 });
 it('permite crear al cerrar una ficha que sigue cargando e ignora la respuesta tardía', async () => {
  const f=await fixture(); const c=f.componentInstance;
  let finish!: (value: Appointment) => void;
  api.get.and.returnValue(new Promise(resolve=>finish=resolve));
  const pending=c.openAppointment('a');
  expect(c.detailLoading()).toBeTrue();
  c.close(); c.openNew(); c.notes='Nueva'; f.detectChanges();
  expect(c.detailLoading()).toBeFalse();
  expect(f.nativeElement.querySelector('app-modal form')).not.toBeNull();
  finish(appointment); await pending; f.detectChanges();
  expect(c.current()).toBeNull(); expect(c.notes).toBe('Nueva');
  expect(f.nativeElement.textContent).not.toContain('Cargando ficha');
 });
 it('permite editar solo la nota y comprobar disponibilidad en una ficha recién abierta', async () => {
  const f=await fixture(); const c=f.componentInstance;
  await c.openAppointment('a'); f.detectChanges();
  expect(c.newItemValid()).toBeTrue();
  c.notes='Nota actualizada'; c.touch(); f.detectChanges();
  const buttons=[...(f.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('form button')];
  for(const label of ['Editar cita','Comprobar disponibilidad']){
   expect(buttons.find(button=>button.textContent?.trim()===label)?.disabled).toBeFalse();
  }
  await c.save();
  expect(api.save.calls.mostRecent().args[0].client_notes).toBe('Nota actualizada');
  c.openNew(); expect(c.newItemValid()).toBeFalse();
 });
 it('valida las asignaciones por etapa en una cita ya creada con relevo', async () => {
  const f=await fixture(); const c=f.componentInstance;
  await c.openAppointment('a');
  const item=c.items()[0];
  c.employees.update(rows=>[...rows,{id:'otro',employee_name:'Especialista',skill_level:'ALL_SERVICES'} as never]);
  item.stages=[{stage:'BATH', employee_id:'e', minutes:30}, {stage:'CUT', employee_id:'otro', minutes:30}];
  c.touch(); expect(c.newItemValid()).toBeTrue();
  c.setEmployee(item,1,null); expect(c.newItemValid()).toBeFalse();
 });
 it('guarda primero los servicios y conserva el horario para confirmarlo con la nueva versión', async () => {
  const f=await fixture(); const c=f.componentInstance;
  const extra={...appointment.items[0], id:'extra', service_id:'extra', duration_minutes:15,
    stages:[{...appointment.items[0].stages[0], id:'s2', item_id:'extra', starts_at:appointment.ends_at, ends_at:'2030-07-29T14:15:00Z'}]};
  api.get.and.resolveTo({...appointment, ends_at:extra.stages[0].ends_at, items:[appointment.items[0],extra]});
  await c.openAppointment('a');
  c.setGroupServices(c.petGroups()[0],['service']);
  c.plannedEndTime='09:30'; f.detectChanges();
  const buttons=[...(f.nativeElement as HTMLElement).querySelectorAll('button')];
  expect(buttons.find(b=>b.textContent?.trim()==='Guardar horario')?.disabled).toBeTrue();
  expect(buttons.find(b=>b.textContent?.trim()==='Guardar cambios de la cita')?.disabled).toBeFalse();
  const updated={...appointment, version:2};
  api.save.and.resolveTo(updated);
  await c.save();
  expect(api.save.calls.first().args[0].items.length).toBe(1);
  expect(c.current()).toBe(updated); expect(c.isOpen()).toBeTrue();
  expect(c.plannedEndTime).toBe('09:30'); expect(c.notice()).toContain('Guardar horario');
  api.save.and.rejectWith(new Error('Conflicto')); await c.saveSchedule();
  expect(c.plannedEndTime).toBe('09:30'); expect(c.current()).toBe(updated);
  api.save.and.resolveTo({...updated, version:3, ends_at:'2030-07-29T14:30:00Z'});
  await c.saveSchedule();
  expect(api.save.calls.mostRecent().args[1]).toBe(updated);
  expect(api.save.calls.mostRecent().args[0].items[0].stages[0].ends_local).toBe('2030-07-29T09:30:00');
  expect(c.hasUnsavedChanges).toBeFalse();
 });
 it('valida la fecha civil de Lima sin convertir la medianoche del navegador a UTC', async () => {
  const f=await fixture(); const c=f.componentInstance;
  const item=draft(); c.items.set([item]);
  item.start='2027-01-04T08:00'; c.validateNewItem();
  expect(c.newItemValid()).toBeTrue();
  item.start='2027-01-10T08:00'; c.validateNewItem();
  expect(c.newItemValid()).toBeFalse(); expect(c.newItemError()).toContain('lunes a sábado');
  item.start='2027-02-30T08:00'; c.validateNewItem();
  expect(c.newItemValid()).toBeFalse(); expect(c.newItemError()).toContain('fecha válida');
 });
 it('mantiene los segundos de Lima al mostrar, comprobar y guardar un horario', async () => {
  const starts_at='2030-07-29T13:00:30Z', ends_at='2030-07-29T14:00:30Z';
  const item=appointment.items[0];
  const saved={...appointment,starts_at,ends_at,items:[{...item,stages:[{...item.stages[0],starts_at,ends_at}]}]};
  api.get.and.resolveTo(saved);
  api.save.and.resolveTo(saved);
  const f=await fixture(); const c=f.componentInstance;
  await c.openAppointment('a'); f.detectChanges();
  expect(f.nativeElement.querySelector('input#schedule-start-time').value).toBe('08:00:30');
  expect(f.nativeElement.querySelector('input#planned-end-time').value).toBe('09:00:30');
  await c.checkAvailability();
  await c.saveSchedule();
  const checked=api.availability.calls.first().args[0];
  expect(checked.starts_local).toBe('2030-07-29T08:00:30');
  expect(checked.ends_local).toBe('2030-07-29T09:00:30');
  expect(api.save.calls.first().args[0].items[0].stages[0]).toEqual(checked);
  expect(c.scheduleChanged).toBeFalse();
  c.editSchedule('plannedEndTime','09:15:30');
  await c.saveSchedule();
  expect(api.save.calls.mostRecent().args[0].items[0].stages[0].ends_local).toBe('2030-07-29T09:15:30');
 });
 it('comprueba el horario editado y retira la aprobación si el servidor lo rechaza', async () => {
  const c=(await fixture()).componentInstance; await c.openAppointment('a');
  await c.checkAvailability();
  c.editSchedule('scheduleStartTime','08:10'); c.editSchedule('plannedEndTime','09:30');
  expect(c.availabilitySummary()).toBe(''); expect(c.formChanged).toBeFalse();
  await c.checkAvailability();
  const interval=api.availability.calls.mostRecent().args[0];
  expect(interval.starts_local).toBe('2030-07-29T08:10');
  expect(interval.ends_local).toBe('2030-07-29T09:30:00');
  api.save.and.rejectWith(new Error('Sin disponibilidad')); await c.saveSchedule();
  expect(api.save.calls.first().args[0].items[0].stages[0]).toEqual(interval);
  expect(c.availabilitySummary()).toBe(''); expect(c.adjustError()).toBe('Sin disponibilidad');
 });
 it('ignora disponibilidad en vuelo al editar solo la hora', async () => {
  const c=(await fixture()).componentInstance; await c.openAppointment('a');
  const pending=c.checkAvailability();
  c.editSchedule('plannedEndTime','09:30'); await pending;
  expect(c.availabilitySummary()).toBe(''); expect(c.checks()).toEqual({});
 });
 it('no arrastra la aprobación de disponibilidad al consultar otra cita', async () => {
  const c=(await fixture()).componentInstance;
  await c.openAppointment('a'); await c.checkAvailability();
  expect(c.availabilitySummary()).toContain('Disponibilidad comprobada');
  c.close(); api.get.and.resolveTo({...appointment,id:'b',client_id:'otro'});
  await c.openAppointment('b');
  expect(c.availabilitySummary()).toBe('');
  expect(c.checks()).toEqual({});
  expect(api.availability).toHaveBeenCalledTimes(1);
 });
 it('actualiza el fin confirmado al añadir un servicio con una nota interna pendiente', async () => {
  const f=await fixture(); const c=f.componentInstance;
  await c.openAppointment('a');
  const extra={...draft(),key:'extra',service_id:'extra',duration_minutes:15,start:'2030-07-29T09:00:00'};
  extra.stages[0].minutes=15;
  c.items.update(rows=>[...rows,extra]); c.touch(); c.internalNotes='Observación de prueba';
  const ends_at='2030-07-29T14:15:00Z';
  const updated={...appointment,version:2,ends_at,items:[appointment.items[0],{
    ...appointment.items[0],id:'extra',service_id:'extra',duration_minutes:15,
    stages:[{...appointment.items[0].stages[0],id:'s2',item_id:'extra',starts_at:appointment.ends_at,ends_at}]}]};
  api.save.and.resolveTo(updated);
  await c.save(); f.detectChanges();
  expect(c.isOpen()).toBeTrue();
  expect(c.plannedEndTime).toBe('09:15');
  expect(c.scheduleChanged).toBeFalse();
  api.saveInternal.and.resolveTo({...updated,version:3});
  await c.saveInternal();
  expect(c.hasUnsavedChanges).toBeFalse();
  await c.checkAvailability();
  expect(api.availability.calls.mostRecent().args[0].ends_local).toBe('2030-07-29T09:15:00');
 });
 it('mantiene abierta la nota interna al guardar otros cambios y usa la nueva versión', async () => {
  const f=await fixture(); const c=f.componentInstance;
  await c.openAppointment('a');
  c.notes='Pública'; c.touch(); c.internalNotes='Solo personal';
  const updated={...appointment,client_notes:'Pública',version:2};
  api.save.and.resolveTo(updated); await c.save(); f.detectChanges();
  expect(c.isOpen()).toBeTrue(); expect(c.internalChanged).toBeTrue();
  expect(f.nativeElement.textContent).toContain('Observación interna sin guardar');
  expect(JSON.stringify(api.save.calls.first().args[0])).not.toContain('Solo personal');
  expect(api.saveInternal).not.toHaveBeenCalled();
  await c.transition('COMPLETED'); expect(api.transition).not.toHaveBeenCalled();
  api.saveInternal.and.resolveTo({...updated,version:3});
  await c.saveInternal();
  expect(api.saveInternal).toHaveBeenCalledOnceWith(updated,'Solo personal');
  expect(c.hasUnsavedChanges).toBeFalse();
 });
 it('descarta al asistente sugerido al cotizar baño y corte completos desde Día', async () => {
  const f=await fixture(); const c=f.componentInstance;
  c.employees.update(rows=>[...rows,{id:'assist',employee_name:'Asistente',skill_level:'ASSISTANT'} as never]);
  c.services.set([{id:c.bathCutServiceId,kind:'MAIN',name:'Baño y corte',requires_specialist:true} as never]);
  c.pets.set([{id:'pet',client_id:'c',name:'Luna',pet_size:'TOY'} as never]);
  spyOn(TestBed.inject(TarifasService),'quote').and.resolveTo({price:'50',max_price:'50',duration_minutes:60} as never);
  c.openNew('2030-07-29T08:00:00','assist');
  c.setClient('c'); c.setGroupPet(c.petGroups()[0],'pet');
  expect(c.groupEmployeeId(c.petGroups()[0])).toBe('assist');
  c.setGroupServices(c.petGroups()[0],[c.bathCutServiceId]);
  await Promise.resolve(); f.detectChanges();
  const group=c.petGroups()[0];
  expect(c.groupEmployeeId(group)).toBe('');
  expect(c.newItemValid()).toBeFalse();
  expect([...(f.nativeElement as HTMLElement).querySelectorAll('button')]
    .find(b=>b.textContent?.trim()==='Crear cita')?.disabled).toBeTrue();
  c.setGroupEmployee(group,'assist');
  expect(c.groupEmployeeId(group)).toBe('');
  group.items[0].stages[0].employee_id='assist';
  await c.checkAvailability(); await c.save();
  expect(api.availability).not.toHaveBeenCalled(); expect(api.save).not.toHaveBeenCalled();
  c.setGroupEmployee(group,'e');
  expect(c.newItemValid()).toBeTrue();
  await c.save();
  expect(api.save.calls.first().args[0].items[0].stages[0].employee_id).toBe('e');
 });
 it('asigna el baño a un asistente y el corte a un especialista con minutos consecutivos', async () => {
  const f=await fixture(); const c=f.componentInstance;
  c.openNew(); c.clientId='c';
  const item={...draft(),specialist:true,service_id:c.bathCutServiceId,service_name:'Baño y corte'};
  c.services.set([{id:item.service_id,kind:'MAIN',name:item.service_name,requires_specialist:true} as never]);
  c.employees.update(rows=>[...rows,{id:'assist',employee_name:'Asistente',skill_level:'ASSISTANT'} as never]);
  c.items.set([item]); c.touch(); f.detectChanges();
  const root=f.nativeElement as HTMLElement;
  const split=[...root.querySelectorAll('button')].find(button=>button.textContent?.trim()==='Asignar baño y corte por separado')!;
  split.click(); f.detectChanges();
  expect(c.newItemValid()).toBeFalse();
  expect(item.stages.map(stage=>stage.minutes)).toEqual([null,null]);
  const bath=root.querySelector<HTMLButtonElement>('button[aria-label^="Trabajador de Baño"]')!;
  bath.click(); f.detectChanges();
  const assistant=[...root.querySelectorAll<HTMLButtonElement>('[role="option"]')].find(option=>option.textContent?.includes('Asistente'))!;
  assistant.click(); f.detectChanges();
  expect(item.stages[0].employee_id).toBe('assist');
  expect(c.employeeOptions(item,1).some(option=>option.value==='assist')).toBeFalse();
  const minutes=[...root.querySelectorAll<HTMLInputElement>('input[id^="minutes-"]')];
  const set=(index:number,value:string)=>{minutes[index].value=value; minutes[index].dispatchEvent(new Event('input')); f.detectChanges();};
  set(0,'20'); set(1,'39'); await c.checkAvailability(); await c.save();
  expect(api.save).not.toHaveBeenCalled(); expect(api.availability).not.toHaveBeenCalled();
  expect(c.formError()).toContain('60 min');
  set(1,'40'); expect(c.newItemValid()).toBeTrue();
  c.setNewPlannedEndTime('09:30'); await c.checkAvailability(); await c.save();
  const stages=api.createWithPlannedEnd.calls.first().args[0].items[0].stages;
  expect(stages).toEqual(api.availability.calls.allArgs().map(args=>args[0]));
  expect(stages[0].employee_id).toBe('assist'); expect(stages[1].employee_id).toBe('e');
  expect(stages[0].ends_local).toBe('2030-07-29T08:30:00');
  expect(stages[1].starts_local).toBe(stages[0].ends_local);
  expect(stages[1].ends_local).toBe('2030-07-29T09:30:00');
  expect(api.availability.calls.allArgs().map(args=>args[1])).toEqual([false,true]);
 });
 it('limita el relevo al servicio combinado y conserva la duración prevista al volver a unirlo', async () => {
  const f=await fixture(); const c=f.componentInstance;
  const item={...appointment.items[0],requires_specialist_snapshot:true,service_name:'Corte estético'};
  api.get.and.resolveTo({...appointment,items:[item]});
  await c.openAppointment('a'); f.detectChanges();
  expect(f.nativeElement.textContent).not.toContain('Asignar baño y corte por separado');
  c.split(c.items()[0],true); expect(c.items()[0].stages.length).toBe(1);
  api.get.and.resolveTo({...appointment,items:[{...item,service_id:c.bathCutServiceId,planned_duration_minutes:80}]});
  await c.openAppointment('a'); const combined=c.items()[0];
  c.split(combined,true); c.split(combined,false);
  expect(combined.stages).toEqual([{employee_id:'e',stage:'SERVICE',minutes:80}]);
 });
 it('conserva el relevo al añadir un adicional y requiere su propia asignación', async () => {
  const c=(await fixture()).componentInstance; c.openNew(); c.clientId='c';
  const main={...draft(),specialist:true,service_id:c.bathCutServiceId,service_name:'Baño y corte'};
  c.items.set([main]); c.employees.update(rows=>[...rows,{id:'h',skill_level:'ASSISTANT'} as never]);
  c.services.set([{id:main.service_id,kind:'MAIN',name:main.service_name,requires_specialist:true},
    {id:'med',kind:'ADD_ON',name:'Medicado',requires_specialist:false}] as never);
  c.addonPairs.set([{main_id:main.service_id,addon_id:'med'}]);
  c.pets.set([{id:'pet',client_id:'c',name:'Luna',pet_size:'TOY'} as never]);
  spyOn(TestBed.inject(TarifasService),'quote').and.resolveTo({price:'5',max_price:'15',duration_minutes:15} as never);
  c.split(main,true); c.setMinutes(main,0,20); c.setMinutes(main,1,40);
  c.setEmployee(main,0,'h'); c.setEmployee(main,1,'h');
  expect(main.stages[1].employee_id).toBe('e');
  c.setGroupServices(c.petGroups()[0],[main.service_id,'med']); await Promise.resolve();
  await c.save(); expect(api.save).not.toHaveBeenCalled();
  expect(c.formError()).toContain('cada etapa');
  c.setEmployee(c.items()[1],0,'e'); await c.save();
  const payload=api.save.calls.first().args[0];
  expect(payload.items[0].stages[0].employee_id).toBe('h');
  expect(payload.items[1].stages[0].starts_local).toBe(payload.items[0].stages[1].ends_local);
 });
 it('presenta una única cruz de cierre y enfoca el diálogo de cita', async () => {
   const f = await fixture();
   f.componentInstance.openNew(); f.detectChanges();
   TestBed.tick();
   await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
   const modal = f.nativeElement.querySelector('app-modal [role=dialog]');
   expect(modal.getAttribute('aria-label')).toBe('Nueva cita interna');
   expect(modal.querySelectorAll('button.absolute, [aria-label="Cerrar formulario"]').length).toBe(1);
   expect(modal.contains(document.activeElement)).toBeTrue();
 });
});

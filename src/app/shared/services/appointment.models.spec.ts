import { appointmentInput, addLocalMinutes, draftItem, DraftItem, limaInstant, localLima, planDraftItems, stageInputs } from './appointment.models';
function item():DraftItem{return {key:'key',pet_id:'pet',service_id:'service',pet_name:'Perro',service_name:'Baño y corte',price:'100.10',duration_minutes:120,specialist:true,notes:'nota',weight_kg_at_visit:null,start:'2030-07-29T17:00',quoting:false,quoteRevision:0,stages:[{stage:'BATH',employee_id:'assistant',minutes:60},{stage:'CUT',employee_id:'specialist',minutes:60}]};}
describe('Contrato de agenda: snapshots y tiempos',()=>{
 it('convierte Lima sin depender de la zona del navegador ni perder el día UTC',()=>{
  expect(limaInstant('2030-07-29T19:00')).toBe('2030-07-30T00:00:00Z');
  expect(localLima('2030-07-30T00:00:00Z')).toBe('2030-07-29T19:00:00');
 });
 it('genera baño y corte consecutivos después17 con empleados distintos',()=>{
  const stages=stageInputs(item());expect(stages[1].starts_local).toBe('2030-07-29T18:00:00');expect(stages[1].ends_local).toBe('2030-07-29T19:00:00');
  expect(stages.map(s=>s.employee_id)).toEqual(['assistant','specialist']);
 });
 it('envía el precio elegido, mientras el servidor controla duración, habilidad y origen',()=>{
  const payload=appointmentInput('client','nota',[item()]);
  expect(Object.keys(payload).sort()).toEqual(['client_id','client_notes','items']);
  expect(Object.keys(payload.items[0]).sort()).toEqual(['notes','pet_id','price','service_id','stages','weight_kg_at_visit']);
 });
 it('rechaza reparto incompleto, minutos fraccionarios y ausencia de trabajador',()=>{
  const i=item();i.stages[0].minutes=30;expect(()=>stageInputs(i)).toThrow();
  i.stages[0].minutes=60.5;expect(()=>stageInputs(i)).toThrow();
  i.stages[0].minutes=60;i.stages[1].employee_id='';expect(()=>stageInputs(i)).toThrow();
 });
 it('mantiene ID y duración del snapshot al volver a editar',()=>{
  const i=draftItem({id:'item',pet_id:'pet',service_id:'service',pet_name:'P',service_name:'S',price:'9007199254740993.25',duration_minutes:60,requires_specialist_snapshot:false,notes:null,weight_kg_at_visit:null,stages:[{id:'stage',item_id:'item',employee_id:'e',employee_name:'E',stage:'SERVICE',starts_at:'2030-07-29T22:00:00Z',ends_at:'2030-07-29T23:00:00Z'}]});
  expect(i.price).toBe('9007199254740993.25');expect(i.stages[0].minutes).toBe(60);
  expect(appointmentInput('c','',[i]).items[0].id).toBe('item');
 });
 it('no acepta alta sin items o mientras se cotiza un servicio',()=>{
  expect(()=>appointmentInput('c','',[])).toThrow();const i=item();i.quoting=true;expect(()=>appointmentInput('c','',[i])).toThrow();
  expect(()=>addLocalMinutes('2030-07-29T08:00',1.5)).toThrow();
 });
 it('permite servicios distintos para una mascota y rechaza repetir el mismo',()=>{
  const first=item();const second={...item(),key:'otro',service_id:'otro-servicio',start:'2030-07-29T19:00:00'};
  expect(appointmentInput('c','',[first,second]).items.map(i=>i.pet_id)).toEqual(['pet','pet']);
  second.service_id=first.service_id;
  expect(()=>appointmentInput('c','',[first,second])).toThrowError('Este servicio ya se agregó para la misma mascota.');
 });
 it('rechaza combinar mascotas distintas en una cita',()=>{
  const first=item();const second={...item(),key:'otro',pet_id:'otra-mascota',service_id:'otro-servicio',start:'2030-07-29T19:00:00'};
  expect(()=>appointmentInput('c','',[first,second])).toThrowError('Una cita solo puede incluir una mascota.');
 });
 it('exige fecha y hora completas antes de construir las etapas',()=>{
  const i=item();i.start='2030-07-29T';
  expect(()=>stageInputs(i)).toThrowError('Indica fecha y hora de inicio para cada servicio.');
 });
 it('prioriza el fin elegido para cualquier combinación y conserva los minutos cotizados',()=>{
  const bath={...item(),service_id:'bath',duration_minutes:90,start:'2030-07-29T21:10',stages:[{stage:'SERVICE' as const,employee_id:'specialist',minutes:90}]};
  const medicated={...item(),key:'med',service_id:'med',duration_minutes:15,start:'2030-07-29T22:40',stages:[{stage:'SERVICE' as const,employee_id:'specialist',minutes:15}]};
  const planned=planDraftItems([bath,medicated],'2030-07-29T21:55','bath');
  expect(planned.map(i=>i.stages[0].minutes)).toEqual([30,15]);
  expect(planned[1].start).toBe('2030-07-29T21:40:00');
  expect(stageInputs(planned[1])[0].ends_local).toBe('2030-07-29T21:55:00');
  expect(appointmentInput('c','',planned).items[0].planned_duration_minutes).toBe(30);
  expect(appointmentInput('c','',planned).items[1].planned_duration_minutes).toBeUndefined();
  expect(bath.duration_minutes).toBe(90);expect(medicated.duration_minutes).toBe(15);
  const solo=planDraftItems([{...medicated,start:'2030-07-29T21:10'}],'2030-07-29T21:20',null);
  expect(solo[0].planned_duration_minutes).toBe(10);
 });
 it('reparte una reducción extrema entre todas las etapas sin dejar minutos nulos',()=>{
  const main=item();
  const addon={...item(),key:'extra',service_id:'extra',duration_minutes:15,stages:[{stage:'SERVICE' as const,employee_id:'specialist',minutes:15}]};
  const planned=planDraftItems([main,addon],'2030-07-29T17:03','service');
  expect(planned.flatMap(i=>i.stages.map(s=>s.minutes))).toEqual([1,1,1]);
  expect(()=>planDraftItems([main,addon],'2030-07-29T17:02','service')).toThrowError('La duración prevista necesita al menos un minuto por etapa.');
 });
 it('usa el mismo fin con baño y corte dividido y varios adicionales',()=>{
  const main=item();
  const add1={...item(),key:'add-1',service_id:'add-1',duration_minutes:15,stages:[{stage:'SERVICE' as const,employee_id:'assistant',minutes:15}]};
  const add2={...item(),key:'add-2',service_id:'add-2',duration_minutes:10,stages:[{stage:'SERVICE' as const,employee_id:'assistant',minutes:10}]};
  const planned=planDraftItems([main,add1,add2],'2030-07-29T17:50','service');
  expect(planned.map(i=>i.stages.reduce((sum,stage)=>sum+(stage.minutes??0),0))).toEqual([25,15,10]);
  expect(planned[0].stages.map(s=>s.minutes)).toEqual([13,12]);
  expect(stageInputs(planned[2])[0].ends_local).toBe('2030-07-29T17:50:00');
 });
});

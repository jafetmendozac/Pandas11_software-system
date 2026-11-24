import { Temporal } from 'temporal-polyfill';
export type AppointmentStatus='REQUESTED'|'PENDING'|'CONFIRMED'|'IN_PROGRESS'|'COMPLETED'|'CANCELLED'|'NO_SHOW';
export type StageKind='SERVICE'|'BATH'|'CUT';
export type PickupType='PICKUP_ONLY'|'DROPOFF_ONLY'|'BOTH'|'NONE';
export interface AppointmentStage {id:string;item_id:string;employee_id:string;employee_name:string;stage:StageKind;starts_at:string;ends_at:string;}
export interface AppointmentItem {id:string;pet_id:string;service_id:string|null;pet_name:string;service_name:string;price:string;duration_minutes:number;planned_duration_minutes?:number|null;requires_specialist_snapshot:boolean;notes:string|null;weight_kg_at_visit:number|null;stages:AppointmentStage[];}
export interface Appointment {id:string;client_id:string;client_name:string;starts_at:string;ends_at:string;status:AppointmentStatus;source:'INTERNAL'|'ONLINE';version:number;total_price:string;deposit_required:string;pickup_fee:string;pickup_type:PickupType;client_notes:string|null;cancel_reason:string|null;created_by:string;needs_attention:boolean;items:AppointmentItem[];}
export interface StageInput {employee_id:string;stage:StageKind;starts_local:string;ends_local:string;}
export interface ItemInput {id?:string;pet_id:string;service_id:string;price?:string;notes:string;weight_kg_at_visit:number|null;planned_duration_minutes?:number;stages:StageInput[];}
export interface AppointmentInput {client_id:string;client_notes:string;items:ItemInput[];}
export interface ReservationAvailability {windows:{starts_at:string;ends_at:string}[];interval_covered:boolean|null;can_start_service:boolean|null;reasons:string[];notice:string;}
export interface AppointmentNote {notes:string|null;updated_by:string;updated_at:string;}
export interface DraftStage {stage:StageKind;employee_id:string;minutes:number|null;}
export interface DraftItem {key:string;id?:string;pet_id:string;service_id:string;pet_name:string;service_name:string;price:string;min_price?:string;max_price?:string;duration_minutes:number;planned_duration_minutes?:number|null;specialist:boolean;notes:string;weight_kg_at_visit:number|null;start:string;stages:DraftStage[];quoting:boolean;quoteRevision:number;}
export const STATUS_LABELS:Record<AppointmentStatus,string>={REQUESTED:'Solicitada',PENDING:'Pendiente',CONFIRMED:'Programada',IN_PROGRESS:'Programada',COMPLETED:'Atendida',CANCELLED:'Cancelada',NO_SHOW:'Cancelada'};
export const STAGE_LABELS:Record<StageKind,string>={SERVICE:'Servicio completo',BATH:'Baño',CUT:'Corte'};
export const PICKUP_TYPE_LABELS:Record<PickupType,string>={PICKUP_ONLY:'Solo recojo',DROPOFF_ONLY:'Solo regreso',BOTH:'Recojo y regreso',NONE:'Sin transporte'};
export function localLima(instant:string):string{return Temporal.Instant.from(instant).toZonedDateTimeISO('America/Lima').toPlainDateTime().toString({smallestUnit:'second'});}
export function addLocalMinutes(start:string,minutes:number):string {
 if(!Number.isSafeInteger(minutes)||minutes<0)throw new Error('Indica minutos enteros positivos.');
 return Temporal.PlainDateTime.from(start).add({minutes}).toString({smallestUnit:'second'});
}
function distributeMinutes(weights:number[],total:number):number[]{
 if(total<weights.length)throw new Error('La duración prevista necesita al menos un minuto por etapa.');
 const remaining=total-weights.length;
 const weightSum=weights.reduce((sum,weight)=>sum+weight,0);
 const shares=weights.map(weight=>remaining*weight/weightSum);
 const result=shares.map(share=>1+Math.floor(share));
 let extra=total-result.reduce((sum,minutes)=>sum+minutes,0);
 const order=shares.map((share,index)=>({index,fraction:share-Math.floor(share)}))
  .sort((a,b)=>b.fraction-a.fraction||a.index-b.index);
 for(const {index} of order){if(extra--<=0)break;result[index]++;}
 return result;
}
/** Reserva el intervalo elegido; conserva la duración cotizada de cada servicio como snapshot. */
export function planDraftItems(items:DraftItem[],endsLocal:string,mainServiceId:string|null):DraftItem[]{
 if(!items.length||!items[0].start)throw new Error('Completa la hora de inicio de la atención.');
 const start=Temporal.PlainDateTime.from(items[0].start);
 const end=Temporal.PlainDateTime.from(endsLocal);
 const total=end.since(start).total('minutes');
 if(start.toPlainDate().toString()!==end.toPlainDate().toString()||!Number.isSafeInteger(total)||total<=0)
  throw new Error('La hora prevista debe ser posterior al inicio y estar en el mismo día, en minutos completos.');
 const weights=items.flatMap(item=>item.stages.map(stage=>stage.minutes));
 if(weights.some(minutes=>minutes===null||!Number.isSafeInteger(minutes)||minutes<=0))
  throw new Error('Completa los minutos de cada servicio antes de elegir el fin previsto.');
 const quoted=weights as number[];
 if(total<quoted.length)throw new Error('La duración prevista necesita al menos un minuto por etapa.');
 const mainIndex=items.findIndex(item=>item.service_id===mainServiceId);
 const addonMinutes=items.reduce((sum,item,index)=>index===mainIndex?sum:sum+item.stages.reduce((part,stage)=>part+(stage.minutes??0),0),0);
 let planned:number[];
 if(mainIndex>=0&&total-addonMinutes>=items[mainIndex].stages.length){
  const first=items.slice(0,mainIndex).reduce((sum,item)=>sum+item.stages.length,0);
  const count=items[mainIndex].stages.length;
  planned=[...quoted];planned.splice(first,count,...distributeMinutes(quoted.slice(first,first+count),total-addonMinutes));
 }else planned=distributeMinutes(quoted,total);
 let cursor=items[0].start;let offset=0;
 return items.map(item=>{
  const stages=item.stages.map(stage=>({...stage,minutes:planned[offset++]}));
  const minutes=stages.reduce((sum,stage)=>sum+stage.minutes,0);
  const result={...item,start:cursor,stages,planned_duration_minutes:minutes===item.duration_minutes?null:minutes};
  cursor=addLocalMinutes(cursor,minutes);
  return result;
 });
}
export function limaInstant(local:string):string {return Temporal.PlainDateTime.from(local).toZonedDateTime('America/Lima').toInstant().toString();}
export function stageInputs(item:DraftItem):StageInput[]{
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(item.start))throw new Error('Indica fecha y hora de inicio para cada servicio.');
 let cursor=item.start;
 const stages=item.stages.map(s=>{
  if(!s.employee_id||s.minutes===null||!Number.isSafeInteger(s.minutes)||s.minutes<=0)throw new Error('Completa trabajador y minutos positivos de cada etapa.');
  const end=addLocalMinutes(cursor,s.minutes);const row={employee_id:s.employee_id,stage:s.stage,starts_local:cursor,ends_local:end};cursor=end;return row;
 });
 if(item.stages.reduce((sum,s)=>sum+(s.minutes??0),0)!==(item.planned_duration_minutes??item.duration_minutes))throw new Error('Las etapas deben sumar la duración prevista del servicio.');
 return stages;
}
export function appointmentInput(clientId:string,notes:string,items:DraftItem[]):AppointmentInput {
 if(!clientId||!items.length)throw new Error('Selecciona cliente y añade servicios por mascota.');
 const petIds=new Set(items.map(item=>item.pet_id).filter(Boolean));
 if(petIds.size!==1||items.some(item=>!item.pet_id))throw new Error('Una cita solo puede incluir una mascota.');
 const combinations=new Set<string>();
 return {client_id:clientId,client_notes:notes,items:items.map(i=>{
  if(!i.pet_id||!i.service_id||i.quoting||i.duration_minutes<=0)throw new Error('Completa la mascota y el servicio cotizado.');
  const combination=`${i.pet_id}:${i.service_id}`;
  if(combinations.has(combination))throw new Error('Este servicio ya se agregó para la misma mascota.');
  combinations.add(combination);
  return {...(i.id?{id:i.id}:{price:i.price}),pet_id:i.pet_id,service_id:i.service_id,notes:i.notes,weight_kg_at_visit:i.weight_kg_at_visit,...(!i.id&&i.planned_duration_minutes!==undefined&&i.planned_duration_minutes!==null&&i.planned_duration_minutes!==i.duration_minutes?{planned_duration_minutes:i.planned_duration_minutes}:{}),stages:stageInputs(i)};
 })};
}
export function draftItem(item:AppointmentItem):DraftItem {
 return {key:item.id,id:item.id,pet_id:item.pet_id,service_id:item.service_id??'',pet_name:item.pet_name,service_name:item.service_name,price:item.price,duration_minutes:item.duration_minutes,planned_duration_minutes:item.planned_duration_minutes,specialist:item.requires_specialist_snapshot,notes:item.notes??'',weight_kg_at_visit:item.weight_kg_at_visit,start:localLima(item.stages[0].starts_at),quoting:false,quoteRevision:0,stages:item.stages.map(s=>({stage:s.stage,employee_id:s.employee_id,minutes:Temporal.Instant.from(s.ends_at).since(Temporal.Instant.from(s.starts_at)).total('minutes')}))};
}

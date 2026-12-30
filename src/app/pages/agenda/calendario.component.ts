import { Component, OnDestroy, OnInit, ViewChild, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { FullCalendarComponent, FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions, EventInput } from 'fullcalendar';
import timeGridPlugin from 'fullcalendar/timegrid';
import dayGridPlugin from 'fullcalendar/daygrid';
import multiMonthPlugin from 'fullcalendar/multimonth';
import interactionPlugin from 'fullcalendar/interaction';
import themePlugin from 'fullcalendar/themes/classic';
import esLocale from 'fullcalendar/locales/es';
import { Temporal } from 'temporal-polyfill';
import { ModalComponent } from '../../shared/components/ui/modal/modal.component';
import { PageBreadcrumbComponent } from '../../shared/components/common/page-breadcrumb/page-breadcrumb.component';
import { AppointmentsService } from '../../shared/services/appointments.service';
import { AuthorizationService } from '../../shared/services/authorization.service';
import { ClientesService, Client } from '../../shared/services/clientes.service';
import { MascotasService, Pet } from '../../shared/services/mascotas.service';
import { EmpleadosService, Employee } from '../../shared/services/empleados.service';
import { ServiciosService, Service } from '../../shared/services/servicios.service';
import { TarifasService } from '../../shared/services/tarifas.service';
import { decimalLabel } from '../../shared/services/service-pricing.models';
import { workError, limaDateTime } from '../../shared/services/work-calendar.service';
import { Appointment, AppointmentStatus, DraftItem, ReservationAvailability, STATUS_LABELS, STAGE_LABELS, StageInput, addLocalMinutes, appointmentInput, draftItem, localLima, planDraftItems, stageInputs } from '../../shared/services/appointment.models';
import { calendarAppearance } from './calendar-appearance';
import { CustomSelectComponent, CustomSelectOption } from '../../shared/components/form/custom-select/custom-select.component';
import { InputFieldComponent } from '../../shared/components/form/input/input-field.component';
import { TextAreaComponent } from '../../shared/components/form/input/text-area.component';
import { TimePickerComponent } from '../../shared/components/form/time-picker/time-picker.component';
import { MultiSelectComponent, Option as MultiSelectOption } from '../../shared/components/form/multi-select/multi-select.component';

interface PetGroup { key:string; pet_id:string; pet_name:string; items:DraftItem[]; }
interface EmployeeDayEvent { id:string; appointmentId:string; title:string; subtitle:string; time:string; top:number; height:number; startMinute:number; endMinute:number; status:AppointmentStatus; needsAttention:boolean; }
interface EmployeeDayColumn { id:string; name:string; events:EmployeeDayEvent[]; }

@Component({selector:'app-calendario',standalone:true,imports:[RouterLink,FormsModule,FullCalendarModule,ModalComponent,PageBreadcrumbComponent,CustomSelectComponent,MultiSelectComponent,InputFieldComponent,TextAreaComponent,TimePickerComponent],templateUrl:'./calendario.component.html'})
export class CalendarioComponent implements OnInit,OnDestroy {
 @ViewChild(FullCalendarComponent) private calendar?:FullCalendarComponent;
 readonly viewOptions=[{key:'dayGridMonth',label:'Mes'},{key:'multiMonthYear',label:'Año'},{key:'timeGridWeek',label:'Semana'},{key:'timeGridDay',label:'Día'}] as const;
 readonly viewSelectOptions:CustomSelectOption[]=this.viewOptions.map(view=>({value:view.key,label:view.label}));
 readonly statusSelectOptions:CustomSelectOption[]=[{value:'',label:'Todos'},...(['CONFIRMED','COMPLETED','CANCELLED'] as const).map(status=>({value:status,label:STATUS_LABELS[status]}))];
 readonly calendarTitle=signal('');
 readonly currentView=signal('dayGridMonth');
 readonly daySlots=Array.from({length:48},(_,index)=>index);
 readonly authorization=inject(AuthorizationService);
 private readonly appointments=inject(AppointmentsService);
 private readonly clientService=inject(ClientesService);private readonly petService=inject(MascotasService);
 private readonly employeeService=inject(EmpleadosService);private readonly serviceCatalogue=inject(ServiciosService);private readonly pricing=inject(TarifasService);
 readonly clients=signal<Client[]>([]);readonly pets=signal<Pet[]>([]);readonly employees=signal<Employee[]>([]);readonly services=signal<Service[]>([]);
 readonly addonPairs=signal<Array<{addon_id:string;main_id:string}>>([]);
 // Servicio combinado del catálogo aprobado. Corte estético e higiénico no incluyen baño.
 readonly bathCutServiceId='d0400000-0000-4000-8000-000000000313';
 readonly nailCutServiceId='d0400000-0000-4000-8000-000000000319';
 readonly rows=signal<Appointment[]>([]);readonly loading=signal(false);readonly optionsLoading=signal(true);readonly error=signal('');
 readonly isOpen=signal(false);readonly detailLoading=signal(false);readonly detailFailed=signal(false);readonly pending=signal(false);readonly formError=signal('');readonly notice=signal('');readonly adjustError=signal('');
 readonly current=signal<Appointment|null>(null);readonly items=signal<DraftItem[]>([]);readonly checking=signal(false);
 readonly checks=signal<Record<string,ReservationAvailability>>({});readonly options=signal<CalendarOptions>({});
readonly money=decimalLabel;readonly label=limaDateTime;readonly statuses=STATUS_LABELS;readonly stages=STAGE_LABELS;
readonly newItemError=signal('');readonly newItemValid=signal(false);
readonly availabilitySummary=signal('');
plannedEndTime='';scheduleStartTime='';newPlannedEndTime='';newPlannedEndEdited=false;clientId='';notes='';internalNotes='';internalLoaded=false;cancelReason='';employeeFilter='';statusFilter:AppointmentStatus|''='';search='';
 private savedInternalNotes = '';
 get internalChanged(): boolean {
  return this.internalLoaded && this.internalNotes !== this.savedInternalNotes;
 }
 private revision=0;private formRevision=0;private savedFormRevision=0;private detailRevision=0;private rangeFrom='';private rangeUntil='';private suggestedStart='';private suggestedEmployeeId='';
 private readonly dateFormatter=new Intl.DateTimeFormat('es-PE',{dateStyle:'full',timeZone:'UTC'});
 private readonly automaticStarts=new Set<string>();
 private readonly removedItems=new Map<string,DraftItem>();
 get historicalMultiPet():boolean{return !!this.current()&&new Set(this.current()!.items.map(item=>item.pet_id)).size>1;}
 get canEdit():boolean{return !this.detailFailed()&&!this.historicalMultiPet&&
  !this.current()?.items.some(item=>item.service_id===null)&&this.authorization.has('appointments.manage')&&
  (!this.current()||this.current()?.status==='CONFIRMED');}
 async ngOnInit():Promise<void>{
  this.options.set({...calendarAppearance,plugins:[themePlugin,dayGridPlugin,multiMonthPlugin,timeGridPlugin,interactionPlugin],initialView:'dayGridMonth',locale:esLocale,timeZone:'America/Lima',direction:document.documentElement.dir==='rtl'?'rtl':'ltr',allDaySlot:false,
   headerToolbar:false,slotMinTime:'00:00:00',slotMaxTime:'24:00:00',height:'auto',slotEventOverlap:false,
   selectable:this.authorization.has('appointments.manage')&&!window.matchMedia('(pointer: coarse)').matches,selectMinDistance:5,editable:false,events:[],
   dateClick:info=>{
    if(info.jsEvent.type!=='touchcancel')this.openCalendarSlot(info.dateStr);
   },
   select:info=>{
    if(!info.jsEvent?.type.startsWith('touch'))this.openCalendarSlot(info.startStr);
   },
   datesSet:info=>{this.calendarTitle.set(info.view.title);this.currentView.set(info.view.type);if(this.rangeFrom===info.startStr&&this.rangeUntil===info.endStr)return;this.rangeFrom=info.startStr;this.rangeUntil=info.endStr;void this.loadRange();},
   eventClick:info=>{const id=info.event.extendedProps['appointmentId'];if(typeof id==='string')void this.openAppointment(id);},
   eventContent:info=>{
    // Tarjetas TailAdmin con nombres no confiables siempre como texto, nunca HTML.
    const status=info.event.extendedProps?.['status'];
    const attention=info.event.extendedProps?.['needsAttention'];
    const tone=attention||status==='IN_PROGRESS'?'warning':status==='COMPLETED'?'success':status==='CANCELLED'||status==='NO_SHOW'?'danger':'primary';
    const palette={
     primary:{card:'border-brand-100 bg-brand-50 dark:border-brand-500/20 dark:bg-brand-500/15',dot:'bg-brand-500',text:'text-brand-700 dark:text-brand-400'},
     success:{card:'border-success-100 bg-success-50 dark:border-success-500/20 dark:bg-success-500/15',dot:'bg-success-500',text:'text-success-700 dark:text-success-400'},
     warning:{card:'border-orange-100 bg-orange-50 dark:border-orange-500/20 dark:bg-orange-500/15',dot:'bg-orange-500',text:'text-orange-700 dark:text-orange-400'},
     danger:{card:'border-error-100 bg-error-50 dark:border-error-500/20 dark:bg-error-500/15',dot:'bg-error-500',text:'text-error-700 dark:text-error-400'},
    }[tone];
    const timed=info.view?.type.startsWith('timeGrid');
    const card=document.createElement('div');card.className=`event-fc-color flex w-full overflow-hidden rounded-lg border p-1.5 ${timed?'h-full flex-col':'items-center gap-2'} ${palette.card}`;
    card.title=info.event.title;
    const dot=document.createElement('span');dot.className=`h-2 w-2 shrink-0 rounded-full ${palette.dot}`;dot.setAttribute('aria-hidden','true');
    const title=document.createElement('span');title.className=`fc-event-title min-w-0 truncate text-xs font-medium ${palette.text}`;title.textContent=info.view?.type==='timeGridWeek'?String(info.event.extendedProps?.['petName']??info.event.title):info.event.title;
    const line=document.createElement('div');line.className='flex min-w-0 items-center gap-1.5';line.append(dot,title);
    card.append(line);
    if(info.timeText){const time=document.createElement('span');time.className=`fc-event-time shrink-0 text-xs ${palette.text}`;time.textContent=info.timeText;card.append(time);}
    return {domNodes:[card]};
   }
  });
  try{
   const [clients,pets,employees,services,pairs]=await Promise.all([this.clientService.getAll(),this.petService.getAll(),this.employeeService.getAll(),this.serviceCatalogue.getAll(),this.serviceCatalogue.allowedAddons()]);
   this.addonPairs.set(pairs);
   this.clients.set(clients);this.pets.set(pets.filter(p=>p.active&&!p.deleted_at&&!p.death_date));this.employees.set(employees.filter(e=>e.active&&e.profile_active));this.services.set(services.filter(s=>s.active));
  }catch(error){this.error.set(workError(error));}finally{this.optionsLoading.set(false);}
 }
 navigate(direction:'prev'|'next'|'today'):void{this.calendar?.getApi()[direction]();}
 private openCalendarSlot(date:string):void{
  if(this.isOpen())return;
  this.openNew(date.includes('T')?date.slice(0,19):`${date}T07:00:00`);
 }
 changeView(view:string):void{
  if(!this.viewOptions.some(option=>option.key===view))return;
  const wasEmployeeDay=this.currentView()==='timeGridDay';
  this.calendar?.getApi().changeView(view);
  if(wasEmployeeDay&&view!=='timeGridDay')requestAnimationFrame(()=>this.calendar?.getApi().render());
 }
 selectView(value:string|number|null):void{this.changeView(String(value??''));}
 employeeFilterOptions():CustomSelectOption[]{return [{value:'',label:'Todos'},...this.employees().map(e=>({value:e.id,label:e.employee_name}))];}
 setEmployeeFilter(value:string|number|null):void{this.employeeFilter=String(value??'');void this.loadRange();}
 setStatusFilter(value:string|number|null):void{
  const status=String(value??'');
  if(!this.statusSelectOptions.some(option=>option.value===status))return;
  this.statusFilter=status as AppointmentStatus|'';void this.loadRange();
 }
 ngOnDestroy():void{this.revision++;this.formRevision++;this.detailRevision++;}
 async loadRange():Promise<void>{
  if(!this.rangeFrom||!this.rangeUntil)return;const revision=++this.revision;this.loading.set(true);this.error.set('');
  try{const statuses: (AppointmentStatus|null)[]=this.statusFilter==='CONFIRMED'?['CONFIRMED','IN_PROGRESS']:this.statusFilter==='CANCELLED'?['CANCELLED','NO_SHOW']:[this.statusFilter||null];const groups=await Promise.all(statuses.map(status=>this.appointments.range(this.rangeFrom,this.rangeUntil,this.employeeFilter||null,status,this.search)));if(revision===this.revision){this.rows.set(groups.flat());this.refreshEvents();}}
  catch(error){if(revision===this.revision)this.error.set(workError(error));}finally{if(revision===this.revision)this.loading.set(false);}
 }
 private refreshEvents():void{
  const events:EventInput[]=[];
  for(const a of this.rows())for(const i of a.items)for(const s of i.stages){
   if(this.employeeFilter&&s.employee_id!==this.employeeFilter)continue;
   events.push({id:s.id,start:s.starts_at,end:s.ends_at,title:`${i.pet_name} · ${i.service_name} · ${this.stages[s.stage]} · ${s.employee_name} · ${a.client_name} (${this.statuses[a.status]})${a.needs_attention?' — Revisar disponibilidad':''}`,extendedProps:{appointmentId:a.id,status:a.status,needsAttention:a.needs_attention,petName:i.pet_name},classNames:a.status==='CANCELLED'||a.status==='NO_SHOW'?['opacity-50']:[]});
  }
  this.options.update(o=>({...o,events}));
 }
 dayDate():string{return this.rangeFrom.slice(0,10);}
 daySlotTime(index:number):string{return `${String(Math.floor(index/2)).padStart(2,'0')}:${index%2?'30':'00'}`;}
 dayEventClasses(event:EmployeeDayEvent):string{
  if(event.needsAttention||event.status==='IN_PROGRESS')return 'border-orange-100 bg-orange-50 text-orange-700 dark:border-orange-500/20 dark:bg-orange-500/15 dark:text-orange-400';
  if(event.status==='COMPLETED')return 'border-success-100 bg-success-50 text-success-700 dark:border-success-500/20 dark:bg-success-500/15 dark:text-success-400';
  if(event.status==='CANCELLED'||event.status==='NO_SHOW')return 'border-error-100 bg-error-50 text-error-700 opacity-60 dark:border-error-500/20 dark:bg-error-500/15 dark:text-error-400';
  return 'border-brand-100 bg-brand-50 text-brand-700 dark:border-brand-500/20 dark:bg-brand-500/15 dark:text-brand-400';
 }
 dayColumns():EmployeeDayColumn[]{
  const date=this.dayDate();
  const columns=new Map<string,EmployeeDayColumn>();
  for(const employee of this.employees())if(!this.employeeFilter||employee.id===this.employeeFilter)
   columns.set(employee.id,{id:employee.id,name:employee.employee_name,events:[]});
  for(const appointment of this.rows())for(const item of appointment.items)for(const stage of item.stages){
   if(this.employeeFilter&&stage.employee_id!==this.employeeFilter)continue;
   const start=this.label(stage.starts_at),end=this.label(stage.ends_at);
   if(start.slice(0,10)!==date)continue;
   const startMinute=Number(start.slice(11,13))*60+Number(start.slice(14,16));
   const endMinute=end.slice(0,10)===date?Number(end.slice(11,13))*60+Number(end.slice(14,16)):1440;
   if(endMinute<=startMinute)continue;
   let column=columns.get(stage.employee_id);
   if(!column){column={id:stage.employee_id,name:stage.employee_name,events:[]};columns.set(stage.employee_id,column);}
   const petNames=[...new Set(appointment.items.map(row=>row.pet_name))].join(', ');
   column.events.push({id:stage.id,appointmentId:appointment.id,title:petNames,subtitle:`${appointment.client_name} · ${appointment.items.length} ${appointment.items.length===1?'servicio':'servicios'}`,time:`${start.slice(11,16)}–${end.slice(11,16)}`,top:startMinute*128/60,height:Math.max(28,(endMinute-startMinute)*128/60-4),startMinute,endMinute,status:appointment.status,needsAttention:appointment.needs_attention});
  }
  for(const column of columns.values()){
   column.events.sort((a,b)=>a.startMinute-b.startMinute||a.endMinute-b.endMinute||a.id.localeCompare(b.id));
   const grouped:EmployeeDayEvent[]=[];
   for(const event of column.events){
    const previous=grouped.at(-1);
    if(previous&&previous.appointmentId===event.appointmentId&&previous.endMinute===event.startMinute){
     previous.endMinute=event.endMinute;
     previous.time=`${previous.time.slice(0,5)}–${event.time.slice(-5)}`;
     previous.height=Math.max(28,(previous.endMinute-previous.startMinute)*128/60-4);
    }else grouped.push(event);
   }
   column.events=grouped;
   let visualBottom=0;
   for(const event of column.events){
    event.top=Math.max(event.top,visualBottom+2);
    visualBottom=event.top+event.height;
   }
  }
  return [...columns.values()];
 }
 openDaySlot(index:number,employeeId:string):void{this.openNew(`${this.dayDate()}T${this.daySlotTime(index)}:00`,employeeId);}
 private nextStart():string{
  let time=Temporal.Now.zonedDateTimeISO('America/Lima').toPlainDateTime().round({smallestUnit:'hour',roundingMode:'ceil'});
  if(time.dayOfWeek===7)time=time.add({days:1});
  return time.toString({smallestUnit:'second'});
 }
 openNew(start?:string,employeeId=''):void{
  if(!this.authorization.has('appointments.manage')||this.pending()||this.optionsLoading())return;
  this.notice.set('');this.newPlannedEndEdited=false;this.newPlannedEndTime='';this.detailRevision++;this.detailLoading.set(false);this.automaticStarts.clear();this.removedItems.clear();this.detailFailed.set(false);this.current.set(null);this.clientId='';this.notes='';this.internalNotes='';this.internalLoaded=false;this.cancelReason='';this.items.set([]);this.suggestedStart=start||this.nextStart();this.suggestedEmployeeId=employeeId;this.touch();this.isOpen.set(true);
 }
 async openAppointment(id:string):Promise<void>{
  if(this.pending())return;this.notice.set('');this.adjustError.set('');const revision=++this.detailRevision;this.automaticStarts.clear();this.removedItems.clear();this.formRevision++;this.resetAvailability();this.detailFailed.set(false);this.clientId='';this.notes='';this.internalNotes='';this.detailLoading.set(true);this.formError.set('');this.isOpen.set(true);this.current.set(null);this.items.set([]);this.internalLoaded=false;
  try{
   const a=await this.appointments.get(id);if(revision!==this.detailRevision)return;
   this.current.set(a);this.syncSchedule(a);this.clientId=a.client_id;this.notes=a.client_notes??'';this.cancelReason='';this.items.set(a.items.map(draftItem));this.checks.set({});this.savedFormRevision=this.formRevision;
   this.validateNewItem();
   if(this.authorization.has('appointment_internal.read')){const note=await this.appointments.internal(id);if(revision===this.detailRevision){this.internalNotes=note?.notes??'';this.savedInternalNotes=this.internalNotes;this.internalLoaded=true;}}
  }catch(error){if(revision===this.detailRevision){this.detailFailed.set(true);this.formError.set(workError(error));}}finally{if(revision===this.detailRevision)this.detailLoading.set(false);}
 }
 close():void{if(this.pending())return;this.detailRevision++;this.detailLoading.set(false);this.formRevision++;this.isOpen.set(false);this.resetAvailability();}
 touch():void{this.formRevision++;this.formError.set('');this.checks.set({});this.availabilitySummary.set('');this.checking.set(false);this.items.update(rows=>[...rows]);this.validateNewItem();}
 changeClient():void{this.resetNewPlannedEnd();this.automaticStarts.clear();this.removedItems.clear();this.items.set([]);this.touch();}
 filteredPets():Pet[]{return this.pets().filter(p=>p.client_id===this.clientId);}
 clientOptions():CustomSelectOption[]{return this.clients().map(c=>({value:c.id,label:`${c.first_name} ${c.last_name??''} · ${c.whatsapp||c.phone||'Sin WhatsApp'}`.trim()}));}
 petGroups():PetGroup[]{
  const groups:PetGroup[]=[];const byPet=new Map<string,PetGroup>();
  for(const item of this.items()){
   const id=item.pet_id||`pending:${item.key}`;let group=byPet.get(id);
   if(!group){group={key:id,pet_id:item.pet_id,pet_name:item.pet_name,items:[]};byPet.set(id,group);groups.push(group);}
   group.items.push(item);
  }
  return groups;
 }
 petOptions(group:PetGroup):CustomSelectOption[]{
  const options:CustomSelectOption[]=this.filteredPets().map(p=>({value:p.id,label:p.name,disabled:this.items().some(i=>!group.items.includes(i)&&i.pet_id===p.id)}));
  if(group.pet_id&&!options.some(option=>option.value===group.pet_id))options.unshift({value:group.pet_id,label:group.pet_name||'Mascota no disponible',disabled:true});
  return options;
 }
 serviceOptions(group:PetGroup):MultiSelectOption[]{
  const options:MultiSelectOption[]=this.services().map(s=>({value:s.id,text:`${s.name} · ${s.kind==='MAIN'?'Principal':s.can_sell_alone?'Adicional o solo':'Adicional'}`}));
  for(const item of group.items)if(item.service_id&&!options.some(option=>option.value===item.service_id))options.push({value:item.service_id,text:item.service_name||'Servicio no disponible'});
  for(const item of this.removedItems.values())if(item.pet_id===group.pet_id&&!options.some(option=>option.value===item.service_id))options.push({value:item.service_id,text:item.service_name||'Servicio anterior'});
  return options;
 }
 selectedServices(group:PetGroup):string[]{return group.items.map(item=>item.service_id).filter(Boolean);}
 byStage(group: PetGroup): boolean {
  return !!this.current() || group.items.some(item => item.stages.length > 1);
 }
 private assignmentError(group: PetGroup): string {
  if (!this.byStage(group) && !this.groupEmployeeId(group)) return 'Selecciona un trabajador para todos los servicios.';
  for (const item of group.items) {
   if (!item.stages.length || item.stages.some(stage => !stage.employee_id)) return 'Selecciona un trabajador para cada etapa.';
   if (item.stages.some((stage, index) => !this.candidates(item, index).some(e => e.id === stage.employee_id))) {
    return 'Selecciona un trabajador habilitado para cada servicio o etapa.';
   }
   if (item.stages.length > 1) {
    const duration = item.planned_duration_minutes ?? item.duration_minutes;
    if (item.stages.some(stage => !Number.isSafeInteger(stage.minutes) || (stage.minutes ?? 0) <= 0)
      || item.stages.reduce((total, stage) => total + (stage.minutes ?? 0), 0) !== duration) {
     return `Indica minutos enteros positivos para baño y corte que sumen ${duration} min.`;
    }
   }
  }
  return '';
 }
 private plannedItems(): DraftItem[] {
  const current = this.current();
  if (current && this.scheduleChanged) return this.plannedSchedule(current);
  if (!current && this.newPlannedEndEdited) return this.plannedItemsForNewEnd(this.petGroups()[0]);
  return this.items();
 }
 stageSchedule(item: DraftItem, index: number): string {
  try {
   const service = this.plannedItems().find(candidate => candidate.key === item.key);
   const interval = service && this.interval(service, index);
   return interval ? interval.starts_local.slice(11,16) + ' – ' + interval.ends_local.slice(11,16) : '';
  } catch { return ''; }
 }
 groupEmployeeId(group:PetGroup):string{
  const ids=group.items.flatMap(item=>item.stages.map(stage=>stage.employee_id));
  return ids.length>0&&ids[0]!==''&&ids.every(id=>id===ids[0])?ids[0]:'';
 }
 groupEmployeeOptions(group:PetGroup):CustomSelectOption[]{
  const candidates=this.employees().filter(employee=>group.items.every(item=>item.stages.every((_,index)=>this.candidates(item,index).some(candidate=>candidate.id===employee.id))));
  return candidates.map(employee=>{
   const states=group.items.flatMap(item=>item.stages.map((stage,index)=>this.checks()[this.checkKey(item,index,employee.id)]));
   const checked=states.filter((state):state is ReservationAvailability=>!!state);
   const unavailable=checked.length>0&&checked.some(state=>state.can_start_service===false);
   const label=checked.length===0?'Sin verificar':unavailable?'No habilitado':checked.every(state=>state.can_start_service===true)?'Horario habilitado':'Sin verificar';
   return {value:employee.id,label:`${employee.employee_name} · ${label}`,disabled:unavailable};
  });
 }
setGroupEmployee(group:PetGroup,value:string|number|null):void{
  if(!this.canEdit)return;
  const employeeId=String(value??'');
  if (employeeId && !this.groupEmployeeOptions(group).some(option => option.value === employeeId)) return;
  for(const item of group.items)for(const stage of item.stages)stage.employee_id=employeeId;
  this.touch();
}
  groupDuration(group:PetGroup):number{return group.items.reduce((total,item)=>total+(item.planned_duration_minutes??item.duration_minutes??0),0);}
  groupTotalPrice(group:PetGroup):string{
   const cents=group.items.filter(item=>!!item.service_id||!!item.id).reduce((sum,item)=>{
    const match=/^(\d+)(?:\.(\d{1,2}))?$/.exec(item.price);
    return sum+(match?BigInt(match[1])*100n+BigInt((match[2]??'').padEnd(2,'0')):0n);
   },0n);
   return `${cents/100n}.${String(cents%100n).padStart(2,'0')}`;
  }
  formatPrice(value:string|number|null|undefined):string{const amount=Number(value??0);try{return this.money(String(value??0));}catch{return amount.toFixed(2);}}
 groupInterval(group:PetGroup):StageInput|null{
  const first=group.items.find(item=>item.service_id||item.id);const minutes=this.groupDuration(group);
  if(!first?.start||!minutes||group.items.some(item=>item.quoting))return null;
  try{return {stage:'SERVICE',employee_id:this.groupEmployeeId(group),starts_local:first.start,ends_local:addLocalMinutes(first.start,minutes)};}catch{return null;}
 }
 newPlannedEndValue(group:PetGroup):string{return this.newPlannedEndEdited?this.newPlannedEndTime:(this.groupInterval(group)?.ends_local.slice(11,16)??'');}
 newPlannedDuration(group:PetGroup):number|null{
  if(!this.newPlannedEndEdited)return this.groupDuration(group);
  try{return this.plannedItemsForNewEnd(group).reduce((sum,item)=>sum+item.stages.reduce((part,stage)=>part+(stage.minutes??0),0),0);}catch{return null;}
 }
 private plannedItemsForNewEnd(group:PetGroup):DraftItem[]{
  const interval=this.groupInterval(group);
  if(!interval||!this.newPlannedEndTime)throw new Error('Completa los servicios y la hora prevista.');
  const mainId=group.items.find(item=>this.services().some(service=>service.id===item.service_id&&service.kind==='MAIN'))?.service_id??null;
  return planDraftItems(group.items,`${interval.starts_local.slice(0,11)}${this.newPlannedEndTime}`,mainId);
 }
 setNewPlannedEndTime(value:string):void{this.newPlannedEndTime=value;this.newPlannedEndEdited=true;this.touch();}
 private resetNewPlannedEnd():void{this.newPlannedEndTime='';this.newPlannedEndEdited=false;}
 validateNewItem():void{
  this.newItemError.set('');this.newItemValid.set(false);
  const group=this.petGroups().find(g=>g.items.some(item=>!!item.service_id&&!!item.start));
  if(!group){return;}
  const first=group.items.find(item=>item.service_id&&item.start);
  if(!first){return;}
  const date=first.start.split('T')[0]??'';const time=first.start.split('T')[1]??'';
  if(!date){this.newItemError.set('Selecciona la fecha de la atención.');return;}
  if(!time){this.newItemError.set('Selecciona la hora de inicio.');return;}
  // La fecha ya corresponde a Lima. Interpretar medianoche en el navegador puede cambiar el día.
  let limaDay: number;
  try { limaDay = Temporal.PlainDate.from(date).dayOfWeek; }
  catch { this.newItemError.set('Indica una fecha válida.'); return; }
  if(limaDay===7){this.newItemError.set('El local solo abre de lunes a sábado.');return;}
  if(!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)){this.newItemError.set('Indica una hora de inicio válida.');return;}
  const assignmentError = this.assignmentError(group);
  if (assignmentError) { this.newItemError.set(assignmentError); return; }
  if(group.items.some(item=>item.service_id&&!item.id&&(item.quoting||item.duration_minutes<=0)))return;
  if(group.items.some(item=>item.service_id&&!item.id&&item.duration_minutes>0&&!item.quoting&&(!/^\d+(?:\.\d{1,2})?$/.test(item.price)||
    (item.service_id===this.nailCutServiceId&&Number(item.price)!==Number(item.min_price))||
    (item.min_price!==item.max_price&&(Number(item.price)<Number(item.min_price)||Number(item.price)>Number(item.max_price)))))){
    this.newItemError.set('Revisa el precio final: respeta los rangos y el precio fijo de Corte de uñas.');return;
  }
  this.newItemValid.set(true);
 }
 employeeOptions(item:DraftItem,index:number):CustomSelectOption[]{
  const stage=item.stages[index], candidates=this.candidates(item,index);
  const rows:CustomSelectOption[]=candidates.map(e=>({value:e.id,label:`${e.employee_name} · ${this.availabilityLabel(item,index,e.id)}`,disabled:this.unavailable(item,index,e.id)}));
  if(stage.employee_id&&!candidates.some(e=>e.id===stage.employee_id))rows.unshift({value:stage.employee_id,label:`${this.assignedName(item,index)} · No habilitado`,disabled:true});
  return rows;
 }
 setClient(value:string|number|null):void{this.clientId=String(value??'');this.changeClient();if(this.clientId)this.addItem();}
 setGroupPet(group:PetGroup,value:string|number|null):void{
  if(!this.canEdit||group.items.some(item=>!!item.id))return;
  this.resetNewPlannedEnd();
  const id=String(value??''),pet=this.filteredPets().find(p=>p.id===id);
  if(!pet||this.items().some(item=>!group.items.includes(item)&&item.pet_id===id))return;
  for(const item of group.items){item.pet_id=id;item.pet_name=pet.name;void this.quote(item);}
 }
 setGroupServices(group:PetGroup,selected:string[]):void{
  if(!this.canEdit||!group.pet_id)return;
  const assignedEmployeeId=this.groupEmployeeId(group);
  this.resetNewPlannedEnd();
  const all=this.items(),live=group.items.filter(item=>all.includes(item));if(!live.length)return;
  const allowed=new Set(this.serviceOptions(group).map(option=>option.value));
  const ids=[...new Set(selected)].filter(id=>allowed.has(id)),wanted=new Set(ids);
  const selectedServices=ids.map(id=>this.services().find(service=>service.id===id)).filter((service):service is Service=>!!service);
  const mains=selectedServices.filter(service=>service.kind==='MAIN');
  if(mains.length>1){this.formError.set('Elige solo un servicio principal.');return;}
  if(mains.length===0&&selectedServices.length>0&&
    (selectedServices.length!==1||!selectedServices[0].can_sell_alone)){
    this.formError.set('Elige primero un servicio principal o una prestación que pueda venderse sola.');return;
  }
  if(mains.length===1&&selectedServices.some(service=>service.kind==='ADD_ON'&&
    !this.addonPairs().some(pair=>pair.main_id===mains[0].id&&pair.addon_id===service.id))){
    this.formError.set('Ese adicional no puede combinarse con el servicio principal elegido.');return;
  }
  this.formError.set('');
  ids.sort((a,b)=>(this.services().find(s=>s.id===a)?.kind==='MAIN'?-1:0)-(this.services().find(s=>s.id===b)?.kind==='MAIN'?-1:0));
  const kept=live.filter(item=>!!item.service_id&&wanted.has(item.service_id));
  for(const item of live)if(item.id&&item.service_id&&!wanted.has(item.service_id))this.removedItems.set(`${item.pet_id}:${item.service_id}`,item);
  let placeholder=live.find(item=>!item.id&&!item.service_id);
  const added:DraftItem[]=[];
  for(const id of ids){
   if(kept.some(item=>item.service_id===id))continue;
   const key=`${group.pet_id}:${id}`,restored=this.removedItems.get(key);
   if(restored){this.removedItems.delete(key);kept.push(restored);continue;}
   const item=placeholder??this.newItem(group.pet_id,'');
   if(!placeholder)this.automaticStarts.add(item.key);
   if(assignedEmployeeId)for(const stage of item.stages)stage.employee_id=assignedEmployeeId;
   placeholder=undefined;item.service_id=id;item.service_name=this.services().find(service=>service.id===id)?.name??'';item.pet_name=group.pet_name;added.push(item);
  }
  const next=[...kept,...added];
  if(next.every(item=>!item.id))next.sort((a,b)=>
    Number(this.services().find(service=>service.id===a.service_id)?.kind!=='MAIN')-
    Number(this.services().find(service=>service.id===b.service_id)?.kind!=='MAIN'));
  if(!next.length){const empty=placeholder??this.newItem(group.pet_id,live[0].start);empty.pet_name=group.pet_name;next.push(empty);}
  for(const item of live)if(!next.includes(item))this.automaticStarts.delete(item.key);
  const first=all.findIndex(item=>live.includes(item));
  this.items.set([...all.slice(0,first).filter(item=>!live.includes(item)),...next,...all.slice(first).filter(item=>!live.includes(item))]);
  this.reflowPet(group.pet_id);this.touch();
  for(const item of added)void this.quote(item);
 }
 setEmployee(item: DraftItem, index: number, value: string | number | null): void {
  if (!this.canEdit || this.pending()) return;
  const id = String(value ?? '');
  if (id && !this.candidates(item, index).some(employee => employee.id === id)) return;
  item.stages[index].employee_id = id;
  this.touch();
 }
 setMinutes(item: DraftItem, index: number, value: string | number): void {
  if (!this.canEdit || this.pending() || item.stages.length !== 2) return;
  item.stages[index].minutes = value === '' ? null : Number(value);
  this.touch();
 }
 itemDate(item:DraftItem):string{return item.start.split('T')[0]??'';}
 appointmentDate(item:DraftItem):string{
  const date=this.itemDate(item);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return 'Selecciona un día en el calendario';
  return this.dateFormatter.format(new Date(`${date}T12:00:00Z`));
 }
 itemTime(item:DraftItem):string{return item.start.split('T')[1]??'';}
 setItemTime(item:DraftItem,time:string):void{const date=this.itemDate(item);if(!date){this.formError.set('Selecciona un día en el calendario.');return;}this.resetNewPlannedEnd();item.start=`${date}T${time}`;this.reflowPet(item.pet_id);this.touch();}
 private newItem(petId:string,start:string):DraftItem{return {key:crypto.randomUUID(),pet_id:petId,service_id:'',pet_name:this.pets().find(p=>p.id===petId)?.name??'',service_name:'',price:'0',max_price:'0',duration_minutes:0,specialist:false,notes:'',weight_kg_at_visit:null,start,stages:[{stage:'SERVICE',employee_id:this.suggestedEmployeeId,minutes:null}],quoting:false,quoteRevision:0};}
 addItem():void{
  if(!this.canEdit||!this.clientId||this.petGroups().length>0)return;
  this.items.update(rows=>[...rows,this.newItem('',this.suggestedStart||this.nextStart())]);this.touch();
 }
 private reflowPet(petId:string):void{
  if(!petId)return;let ready=true;let cursor='';
  for(const [index,item] of this.items().filter(i=>i.pet_id===petId&&i.service_id).entries()){
   if(index>0)item.start=ready?cursor:'';
   if(!item.start||!item.duration_minutes||item.quoting){ready=false;continue;}
   try{cursor=addLocalMinutes(item.start,item.planned_duration_minutes??item.duration_minutes);}catch{ready=false;}
  }
 }
 async quote(item:DraftItem):Promise<void>{
  if(item.id||!this.canEdit)return;const token=++item.quoteRevision;this.touch();item.price='';item.min_price=undefined;item.max_price=undefined;item.duration_minutes=0;item.quoting=true;this.reflowPet(item.pet_id);this.items.update(rows=>[...rows]);
  const pet=this.pets().find(p=>p.id===item.pet_id),service=this.services().find(s=>s.id===item.service_id);
  if(!pet||!service){item.quoting=false;this.reflowPet(item.pet_id);this.items.update(rows=>[...rows]);return;}
  if(!pet.pet_size){item.quoting=false;this.formError.set('Asigna a la mascota uno de los cinco tamaños antes de crear la cita.');this.reflowPet(item.pet_id);this.items.update(rows=>[...rows]);return;}
  try{
   const q=await this.pricing.quote(service.id,pet.pet_size);
   if(item.quoteRevision!==token||!this.items().includes(item))return;
   item.price=q.price;item.min_price=q.price;item.max_price=q.max_price;item.duration_minutes=q.duration_minutes;item.specialist=service.requires_specialist;item.pet_name=pet.name;item.service_name=service.name;
   const suggested = item.stages[0]?.employee_id;
   item.stages=[{stage:'SERVICE',employee_id:'',minutes:q.duration_minutes}];
   if (suggested && this.candidates(item, 0).some(employee => employee.id === suggested)) {
    item.stages[0].employee_id = suggested;
   }
  }catch(error){if(item.quoteRevision===token&&this.items().includes(item))this.formError.set(workError(error));}
  finally{if(item.quoteRevision===token&&this.items().includes(item)){this.resetNewPlannedEnd();item.quoting=false;this.reflowPet(item.pet_id);this.items.update(rows=>[...rows]);this.validateNewItem();}}
 }
 setItemPrice(item:DraftItem,value:string|number):void{
  if(!this.canEdit||item.id||item.service_id===this.nailCutServiceId)return;
  item.price=String(value);this.touch();
 }
 split(item: DraftItem, enabled: boolean): void {
  if (!this.canEdit || this.pending() || item.quoting || !item.specialist) return;
  if (enabled && item.service_id !== this.bathCutServiceId) return;
  const specialist = item.stages.at(-1)?.employee_id ?? '';
  const qualified = this.employees().some(employee => employee.id === specialist && employee.skill_level === 'ALL_SERVICES');
  item.stages = enabled
    ? [{stage:'BATH', employee_id:item.stages[0]?.employee_id ?? '', minutes:null},
       {stage:'CUT', employee_id:qualified ? specialist : '', minutes:null}]
    : [{stage:'SERVICE', employee_id:qualified ? specialist : '', minutes:item.planned_duration_minutes ?? item.duration_minutes}];
  this.touch();
 }
 interval(item:DraftItem,index:number):StageInput|null{
  try{
   let cursor=item.start;
   for(let n=0;n<=index;n++){
    const s=item.stages[n];if(s.minutes===null||!Number.isInteger(s.minutes)||s.minutes<=0)return null;
    const end=addLocalMinutes(cursor,s.minutes);
    if(n===index)return {stage:s.stage,employee_id:s.employee_id,starts_local:cursor,ends_local:end};cursor=end;
   }
  }catch{return null;}return null;
 }
 continuation(item:DraftItem,index:number):boolean{return index>0||this.items().some(i=>i!==item&&i.pet_id===item.pet_id&&i.start<item.start);}
 candidates(item:DraftItem,index:number):Employee[]{
  const specialist=item.stages[index].stage==='CUT'||(item.stages[index].stage==='SERVICE'&&item.specialist);
  return this.employees().filter(e=>!specialist||e.skill_level==='ALL_SERVICES');
 }
 assignedName(item:DraftItem,index:number):string{return this.current()?.items.find(i=>i.id===item.id)?.stages.find(s=>s.stage===item.stages[index].stage)?.employee_name??'Trabajador no habilitado';}
 checkKey(item:DraftItem,index:number,employeeId:string):string{return `${item.key}:${index}:${employeeId}`;}
 availabilityLabel(item:DraftItem,index:number,id:string):string{
  const r=this.checks()[this.checkKey(item,index,id)];return !r?'Sin verificar':r.can_start_service?'Horario habilitado':'No habilitado';
 }
 availabilityReasonLabel(reason:string):string{
  return ({BUSY:'Ya tiene una cita en ese horario',NO_COVERAGE:'No tiene turno o cobertura laboral para toda la atención',INVALID_START:'El inicio está fuera del horario habilitado',OUTSIDE_WORKING_HOURS:'El intervalo no está cubierto por su turno',BLOCKED:'Tiene una ausencia o bloqueo en ese horario',CLOSED:'El local está cerrado',NO_SHIFT:'No tiene turno en esa fecha',LATE_START:'El inicio está fuera del horario permitido',SKILL_REQUIRED:'No tiene la habilidad requerida',INACTIVE_EMPLOYEE:'El empleado está inactivo',INACTIVE_PROFILE:'La cuenta vinculada está inactiva'} as Record<string,string>)[reason]??'No está habilitado para ese horario';
 }
 unavailable(item:DraftItem,index:number,id:string):boolean{const r=this.checks()[this.checkKey(item,index,id)];return !!r&&!r.can_start_service;}
 async checkAvailability():Promise<void>{
  if(!this.canEdit||this.pending()||this.checking()||this.items().some(item=>item.quoting))return;
  const revision=this.formRevision;
  const scheduleRevision=this.scheduleRevision;
  const active=()=>revision===this.formRevision && scheduleRevision===this.scheduleRevision;
  this.checking.set(true);
  this.formError.set('');
  this.availabilitySummary.set('');
  const result:Record<string,ReservationAvailability>={};
  try{
   for (const group of this.petGroups()) {
    const error = this.assignmentError(group);
    if (error) throw new Error(error);
   }
   const checkedItems = this.plannedItems();
   await Promise.all(checkedItems.flatMap(item=>item.stages.flatMap((stage,index)=>{
    const interval=this.interval(item,index);
    if(!interval)throw new Error('Completa fechas y minutos para consultar disponibilidad.');
    if(!stage.employee_id)throw new Error('Selecciona un trabajador para todos los servicios antes de comprobar disponibilidad.');
    const employee=this.employees().find(candidate=>candidate.id===stage.employee_id);
    if(!employee||!this.candidates(item,index).some(candidate=>candidate.id===employee.id))throw new Error('El trabajador elegido no está habilitado para una de las etapas.');
    return [this.appointments.availability({...interval,employee_id:employee.id},stage.stage==='CUT'||(stage.stage==='SERVICE'&&item.specialist),this.current()?.id??null,index>0||checkedItems.some(other=>other.key!==item.key&&other.pet_id===item.pet_id&&other.start<item.start)).then(availability=>{result[this.checkKey(item,index,employee.id)]=availability;})];
   })));
   if(active()){
    this.checks.set(result);
    const conflictLines:string[]=[];
    for(const item of this.items()){
     for(let index=0;index<item.stages.length;index++){
      const employee=this.employees().find(candidate=>candidate.id===item.stages[index].employee_id);
      if(employee){
       const availability=result[this.checkKey(item,index,employee.id)];
       if(!availability||availability.can_start_service!==false)continue;
       const reason=availability.reasons[0];
       conflictLines.push(`${employee.employee_name}: ${this.availabilityReasonLabel(reason)}`);
      }
     }
    }
    const unique=[...new Set(conflictLines)];
    const approved = checkedItems.some(item => item.stages.length > 1)
      ? 'Disponibilidad comprobada para cada etapa y trabajador.'
      : 'Disponibilidad comprobada: el trabajador seleccionado está habilitado para este horario.';
    this.availabilitySummary.set(unique.length ? 'No disponible — ' + unique.join('. ') + '.' : approved);
   }
  }catch(error){
   if(active())this.formError.set(workError(error));
  }finally{
   if(active())this.checking.set(false);
  }
 }
 async save():Promise<void>{
  if(!this.canEdit||this.pending()||this.detailLoading())return;
  this.formError.set('');
  try{
   const wasNew=!this.current();const group=this.petGroups()[0];const estimatedInterval=group?this.groupInterval(group):null;const estimatedEnd=estimatedInterval?.ends_local;
   const keepSchedule = this.scheduleChanged;
   if(keepSchedule && !this.formChanged)throw new Error('Confirma los cambios con el botón «Guardar horario».');
   const assignmentError = group && this.assignmentError(group);
   if (assignmentError) throw new Error(assignmentError);
   if(wasNew&&this.newPlannedEndEdited&&!this.newPlannedEndTime)throw new Error('Indica la hora prevista de término.');
   const chosenEnd=estimatedInterval&&this.newPlannedEndEdited?`${estimatedInterval.starts_local.slice(0,11)}${this.newPlannedEndTime}`:null;
   const customized=wasNew&&!!estimatedEnd&&!!chosenEnd&&chosenEnd!==estimatedEnd.slice(0,16);
   const items=customized&&group?this.plannedItemsForNewEnd(group):this.items();
   const payload=appointmentInput(this.clientId,this.notes,items);this.pending.set(true);
   const a=customized?await this.appointments.createWithPlannedEnd(payload,chosenEnd!):await this.appointments.save(payload,this.current());
   if(wasNew){this.internalLoaded=this.authorization.has('appointment_internal.read');this.internalNotes='';this.savedInternalNotes='';}
   this.automaticStarts.clear(); this.removedItems.clear();
   this.current.set(a); this.items.set(a.items.map(draftItem));
   if (!keepSchedule) this.syncSchedule(a);
   this.savedFormRevision = ++this.formRevision;
   this.resetAvailability(); this.adjustError.set('');
   this.validateNewItem();
   await this.loadRange();
   // HUC-04. El segundo guardado debe usar la versión devuelta por el primero.
   if (keepSchedule && this.scheduleChanged) {
    this.notice.set('Cambios de la cita guardados. Revisa las horas y pulsa «Guardar horario» para confirmarlas.');
    return;
   }
   if (this.internalChanged) {
    this.notice.set('Cita actualizada. Pulsa «Guardar observación interna» para conservar también la nota privada.');
    return;
   }
   this.notice.set(wasNew?'Cita creada correctamente.':'Cita actualizada correctamente.');
   this.isOpen.set(false);
  }catch(error){this.formError.set(workError(error));}finally{this.pending.set(false);}
 }
 private syncSchedule(a: Appointment): void {
  this.scheduleStartTime = this.itemTimeFromInstant(a.starts_at);
  this.plannedEndTime = this.itemTimeFromInstant(a.ends_at);
 }
 itemTimeFromInstant(instant: string): string {
  const time = localLima(instant).slice(11);
  return time.endsWith(':00') ? time.slice(0, 5) : time;
 }
 get scheduleHasSeconds(): boolean {
  const a = this.current();
  return !!a && this.itemTimeFromInstant(a.starts_at).length === 8;
 }
 private scheduleRevision = 0;
 private resetAvailability(): void {
  this.scheduleRevision++;
  this.availabilitySummary.set('');
  this.checks.set({});
  this.checking.set(false);
 }
 editSchedule(field: 'scheduleStartTime' | 'plannedEndTime', value: string): void {
  this[field] = value;
  this.adjustError.set('');
  this.resetAvailability();
 }
 private plannedSchedule(a: Appointment): DraftItem[] {
  const date = limaDateTime(a.starts_at).slice(0,10);
  const time = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
  if (!time.test(this.scheduleStartTime) || !time.test(this.plannedEndTime)) throw new Error('Indica horas válidas de inicio y término.');
  const ordered = [...this.items()].sort((x,y) => x.start.localeCompare(y.start));
  if (!ordered.length) throw new Error('La cita no tiene servicios para programar.');
  const start = `${date}T${this.scheduleStartTime}`;
  return planDraftItems([{...ordered[0], start}, ...ordered.slice(1)], `${date}T${this.plannedEndTime}`, null);
 }
 async saveSchedule():Promise<void>{
  const a=this.current();if(!a||!this.canEdit||this.pending())return;
  if(this.formChanged){this.adjustError.set('Guarda primero los otros cambios de la cita.');return;}
  this.adjustError.set('');this.formError.set('');this.pending.set(true);
  try{
   this.resetAvailability();
   const adjusted = this.plannedItems();
   const saved=await this.appointments.save(appointmentInput(this.clientId,this.notes,adjusted),a);
   this.current.set(saved);this.items.set(saved.items.map(draftItem));this.syncSchedule(saved);this.validateNewItem();this.notice.set('Horario actualizado.');this.formRevision++;this.savedFormRevision=this.formRevision;await this.loadRange();
  }
  catch(error){this.adjustError.set(workError(error));}finally{this.pending.set(false);}
 }
 get formChanged(): boolean {
  return !!this.current() && this.formRevision !== this.savedFormRevision;
 }
 get scheduleChanged(): boolean {
  const a = this.current();
  return !!a && (this.scheduleStartTime !== this.itemTimeFromInstant(a.starts_at) ||
    this.plannedEndTime !== this.itemTimeFromInstant(a.ends_at));
 }
 get hasUnsavedChanges(): boolean {
  return this.formChanged || this.scheduleChanged || this.internalChanged;
 }
 async transition(target:AppointmentStatus):Promise<void>{
  const a=this.current();if(!a||this.pending()||!this.authorization.has(target==='CANCELLED'?'appointments.cancel':'appointments.status'))return;
  if(this.detailLoading() || this.hasUnsavedChanges) return;
  this.formError.set('');this.pending.set(true);
  try{const saved=await this.appointments.transition(a,target,this.cancelReason);this.automaticStarts.clear();this.removedItems.clear();this.current.set(saved);this.items.set(saved.items.map(draftItem));this.notes=saved.client_notes??'';this.savedFormRevision=++this.formRevision;this.resetAvailability();await this.loadRange();}
  catch(error){this.formError.set(workError(error));}finally{this.pending.set(false);}
 }
 async saveInternal():Promise<void>{
  const a=this.current();if(!a||this.pending()||!this.internalLoaded||!this.authorization.has('appointment_internal.manage'))return;
  this.formError.set('');this.pending.set(true);
  try {
   const notes = this.internalNotes;
   this.current.set(await this.appointments.saveInternal(a, notes));
   this.savedInternalNotes = notes;
   this.notice.set('Observación interna guardada.');
   await this.loadRange();
  }
  catch(error){this.formError.set(workError(error));}finally{this.pending.set(false);}
 }
}

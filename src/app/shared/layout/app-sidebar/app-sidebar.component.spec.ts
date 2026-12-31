import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { AppSidebarComponent } from './app-sidebar.component';
import { SalesService } from '../../services/sales.service';
import { AuthorizationService } from '../../services/authorization.service';
import { SidebarService } from '../../services/sidebar.service';
import { firstValueFrom } from 'rxjs';
@Component({template: ''})
class EmptyPage {}
describe('Menú de agenda por permiso',()=>{
 let allowed:Set<string>;
 let roleCode:string;
 beforeEach(()=>{allowed=new Set(['panel.access']);roleCode='STAFF';TestBed.configureTestingModule({imports:[AppSidebarComponent],providers:[provideRouter([{path:'calendario',component:EmptyPage},{path:'clientes',component:EmptyPage}]),{provide:SalesService,useValue:{search:async()=>({rows:[],total:0})}},{provide:AuthorizationService,useValue:{has:(p:string)=>allowed.has(p),hasInSelectedRole:(p:string)=>allowed.has(p),selectedRole:()=>({code:roleCode,permissions:[...allowed]})}}]});});
 it('muestra reportes solo a OWNER o ADMIN con permiso de analítica',()=>{
  allowed.add('analytics.read');
  const c=TestBed.createComponent(AppSidebarComponent).componentInstance;
  expect(c.visibleNavItems.some(item=>item.path==='/reportes')).toBeFalse();
  roleCode='ADMIN';
  expect(c.visibleNavItems.some(item=>item.path==='/reportes')).toBeTrue();
 });
 it('oculta Calendario y el grupo vacío Citas si falta appointments.read',()=>{
  const c=TestBed.createComponent(AppSidebarComponent).componentInstance;
  expect(c.visibleNavItems.some(item=>item.subItems?.some(s=>s.path==='/calendario'))).toBeFalse();
  expect(c.visibleNavItems.some(item=>item.name==='Citas')).toBeFalse();
  expect(c.visibleNavItems.some(item=>item.path==='/calendar')).toBeFalse();
 });
 it('STAFF con lectura ve Citas y conserva otros subitems autorizados',()=>{
  allowed.add('appointments.read');const c=TestBed.createComponent(AppSidebarComponent).componentInstance;
  expect(c.visibleNavItems.some(item=>item.subItems?.some(s=>s.path==='/calendario'))).toBeTrue();
  expect(c.visibleNavItems.some(item=>item.subItems?.some(s=>s.path==='/panel'))).toBeTrue();
 });
 it('ordena las páginas de trabajo y oculta ejemplos',()=>{
  allowed.add('appointments.read'); allowed.add('clients.read');
  const names=TestBed.createComponent(AppSidebarComponent).componentInstance.visibleNavItems.map(item=>item.name);
  expect(names.indexOf('Inicio')).toBeLessThan(names.indexOf('Citas'));
  expect(names.indexOf('Citas')).toBeLessThan(names.indexOf('Clientes'));
  expect(names).not.toContain('Forms');
  expect(names).not.toContain('Charts');
 });
 it('unifica servicios y tarifas en una sola entrada',()=>{
  allowed.add('services.read'); allowed.add('service_prices.read');
  const items=TestBed.createComponent(AppSidebarComponent).componentInstance.visibleNavItems;
  expect(items.filter(item=>item.path==='/servicios-y-tarifas').map(item=>item.name)).toEqual(['Servicios y tarifas']);
  expect(items.some(item=>item.path==='/servicios')).toBeFalse();
  expect(items.some(item=>item.path==='/tarifas')).toBeFalse();
 });
 it('oculta Configuración en la vista Cliente aunque la cuenta tenga acceso al panel',()=>{
  const auth=TestBed.inject(AuthorizationService);
  spyOn(auth,'hasInSelectedRole').and.callFake((permission:string)=>permission!=='panel.access');
  const c=TestBed.createComponent(AppSidebarComponent).componentInstance;
  expect(auth.has('panel.access')).toBeTrue();
  expect(c.visibleNavItems.some(item=>item.path==='/configuracion')).toBeFalse();
 });
 it('reutiliza el sidebar para CLIENT con solo sus tres rutas',async()=>{
  allowed.clear();
  const fixture=TestBed.createComponent(AppSidebarComponent);
  fixture.componentInstance.mode='client';
  fixture.detectChanges();
  const root=fixture.nativeElement as HTMLElement;
  const links=Array.from(root.querySelectorAll<HTMLAnchorElement>('nav a'));
  expect(links.map(link=>link.getAttribute('href'))).toEqual(['/mi-perfil','/mis-datos','/catalogo']);
  expect(root.querySelector('aside > div a')?.getAttribute('href')).toBe('/mi-perfil');
  const sidebar=TestBed.inject(SidebarService);
  sidebar.setMobileOpen(true); fixture.detectChanges();
  links[0].click();
  expect(await firstValueFrom(sidebar.isMobileOpen$)).toBeFalse();
 });
 it('solo resalta el grupo de la ruta actual y cierra el anterior al navegar',async()=>{
  allowed.add('appointments.read'); allowed.add('clients.read');
  const fixture=TestBed.createComponent(AppSidebarComponent);
  fixture.detectChanges();
  const sidebar=fixture.componentInstance;
  const router=TestBed.inject(Router);
  await router.navigateByUrl('/calendario'); fixture.detectChanges();
  const citas=sidebar.visibleNavItems.find(item=>item.name==='Citas')!;
  expect(sidebar.isGroupActive(citas)).toBeTrue();
  expect(sidebar.openSubmenu).toBe(sidebar.submenuKey('main',citas));
  await router.navigateByUrl('/clientes'); fixture.detectChanges();
  expect(sidebar.isGroupActive(citas)).toBeFalse();
  expect(sidebar.openSubmenu).toBeNull();
  sidebar.toggleSubmenu('main',citas);
  expect(sidebar.isGroupActive(citas)).toBeFalse();
 });
 it('solo admite foco en el lateral móvil abierto y en grupos desplegados', () => {
   const f = TestBed.createComponent(AppSidebarComponent);
   const sidebar = TestBed.inject(SidebarService);
   sidebar.isDesktop.set(false);
   f.detectChanges();
   const aside = f.nativeElement.querySelector('aside');
   expect(aside.inert).toBeTrue();
   sidebar.setMobileOpen(true); f.detectChanges(); TestBed.tick();
   expect(aside.inert).toBeFalse();
   expect(aside.querySelector('nav .menu-item')).toBe(document.activeElement);
   sidebar.setMobileOpen(false); f.detectChanges();
   expect(aside.inert).toBeTrue();
   sidebar.isDesktop.set(true); f.detectChanges();
   expect(aside.inert).toBeFalse();
 });
});

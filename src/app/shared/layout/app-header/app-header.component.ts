import { Component, HostListener, Input, inject, ViewChild, ElementRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { pairwise } from 'rxjs';
import { SidebarService } from '../../services/sidebar.service';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { ThemeToggleButtonComponent } from '../../components/common/theme-toggle/theme-toggle-button.component';
import { UserDropdownComponent } from '../../components/header/user-dropdown/user-dropdown.component';
import { CustomSelectComponent } from '../../components/form/custom-select/custom-select.component';
import { AuthorizationService } from '../../services/authorization.service';

@Component({
  selector: 'app-header',
  imports: [
    CommonModule,
    RouterModule,
    ThemeToggleButtonComponent,
    UserDropdownComponent,
    CustomSelectComponent,
  ],
  templateUrl: './app-header.component.html',
})
export class AppHeaderComponent {
  private readonly router = inject(Router);
  @Input() homePath = '/panel';
  @Input() profileLink = '/profile';
  isApplicationMenuOpen = false;
  readonly isMobileOpen$;

  @ViewChild('sidebarToggle') private sidebarToggle?: ElementRef<HTMLButtonElement>;
  @ViewChild('accountToggle') private accountToggle?: ElementRef<HTMLButtonElement>;
  get isDesktop() { return this.sidebarService.isDesktop; }

  constructor(public sidebarService: SidebarService, public authorization: AuthorizationService) {
    this.isMobileOpen$ = this.sidebarService.isMobileOpen$;
    this.isMobileOpen$.pipe(pairwise(), takeUntilDestroyed()).subscribe(([wasOpen, open]) => {
      if (wasOpen && !open && !this.isDesktop() && !this.isApplicationMenuOpen) {
        this.sidebarToggle?.nativeElement.focus({ preventScroll: true });
      }
    });
  }

  handleToggle() {
    if (this.isDesktop()) {
      this.sidebarService.toggleExpanded();
    } else {
      this.isApplicationMenuOpen = false;
      this.sidebarService.toggleMobileOpen();
    }
  }

  toggleApplicationMenu() {
    this.isApplicationMenuOpen = !this.isApplicationMenuOpen;
    if (this.isApplicationMenuOpen) this.sidebarService.setMobileOpen(false);
  }

  selectRole(roleId: string): void {
    this.authorization.selectRole(roleId);
    const role = this.authorization.roles().find(item => item.role_id === roleId);
    if (role) void this.router.navigateByUrl(role.code === 'CLIENT' ? '/mi-perfil' : '/panel');
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isApplicationMenuOpen) this.accountToggle?.nativeElement.focus();
    this.sidebarService.setMobileOpen(false);
    this.isApplicationMenuOpen = false;
  }

  @HostListener('window:resize')
  onResize(): void {
    const isDesktop = window.innerWidth >= 1280;
    this.isDesktop.set(isDesktop);
    if (isDesktop) {
      this.sidebarService.setMobileOpen(false);
      this.isApplicationMenuOpen = false;
    }
  }
}

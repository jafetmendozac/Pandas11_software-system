import { AfterViewInit, Directive, ElementRef, EventEmitter, Input, OnDestroy, Output, inject } from '@angular/core';

/** Mantiene el panel dentro del diálogo en el DOM, por encima de sus áreas con scroll. */
@Directive({
  selector: '[appAnchoredPanel]',
  standalone: true,
  host: { popover: 'manual', class: 'pandas-panel' },
})
export class AnchoredPanelDirective implements AfterViewInit, OnDestroy {
  @Input({ required: true }) appAnchoredPanel!: HTMLElement;
  @Input() panelWidth?: number;
  @Output() outside = new EventEmitter<void>();

  private panel = inject(ElementRef<HTMLElement>).nativeElement;
  private listeners = new AbortController();

  ngAfterViewInit(): void {
    const options = { capture: true, signal: this.listeners.signal };
    this.panel.showPopover?.();
    this.position();
    window.addEventListener('resize', this.position, options);
    window.visualViewport?.addEventListener('resize', this.position, options);
    document.addEventListener('scroll', this.position, options);
    document.addEventListener('pointerdown', this.dismiss, options);
    document.addEventListener('focusin', this.dismiss, options);
  }

  private dismiss = (event: Event) => {
    const path = event.composedPath();
    if (!path.includes(this.panel) && !path.includes(this.appAnchoredPanel)) this.outside.emit();
  };

  private position = (event?: Event) => {
    if (event?.target instanceof Node && this.panel.contains(event.target)) return;
    const anchor = this.appAnchoredPanel.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const bottom = top + (viewport?.height ?? window.innerHeight);
    if (event && (anchor.bottom < top || anchor.top > bottom)) {
      this.outside.emit();
      return;
    }
    const gap = 6;
    const width = Math.min(this.panelWidth ?? Math.max(anchor.width, 200), document.documentElement.clientWidth - 24);
    const left = getComputedStyle(this.appAnchoredPanel).direction === 'rtl' ? anchor.right - width : anchor.left;
    const above = anchor.top - top - gap;
    const below = bottom - anchor.bottom - gap;
    const up = below < 300 && above > below;
    const space = (up ? above : below) - 12;
    const height = Math.min(this.panelWidth ? 440 : 320, bottom - top - 24, Math.max(200, space));
    const origin = up ? anchor.top - gap : anchor.bottom + gap;
    const y = up ? Math.max(top + height + 12, origin) : Math.min(bottom - height - 12, origin);
    Object.assign(this.panel.style, {
      width: width + 'px',
      maxHeight: height + 'px',
      left: Math.max(12, Math.min(left, document.documentElement.clientWidth - width - 12)) + 'px',
      top: y + 'px',
      transform: up ? 'translateY(-100%)' : '',
    });
  };

  ngOnDestroy(): void {
    this.listeners.abort();
  }
}

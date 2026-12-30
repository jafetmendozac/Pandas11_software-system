import { A11yModule } from '@angular/cdk/a11y';
import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-home-flyer-dialog',
  standalone: true,
  imports: [A11yModule],
  templateUrl: './home-flyer-dialog.component.html',
  styleUrl: './home-flyer-dialog.component.css',
})
export class HomeFlyerDialogComponent {
  @Input({ required: true }) imageUrl!: string;
  @Input({ required: true }) alt!: string;
  @Output() dismissed = new EventEmitter<void>();
}

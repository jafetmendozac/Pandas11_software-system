import { A11yModule } from '@angular/cdk/a11y';
import { Component, EventEmitter, Output } from '@angular/core';

@Component({
  selector: 'app-home-welcome',
  standalone: true,
  imports: [A11yModule],
  templateUrl: './home-welcome.component.html',
  styleUrl: './home-welcome.component.css',
})
export class HomeWelcomeComponent {
  @Output() skipped = new EventEmitter<void>();
}

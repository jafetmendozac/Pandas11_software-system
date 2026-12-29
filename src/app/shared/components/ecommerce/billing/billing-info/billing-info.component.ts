import { CustomSelectComponent } from '../../../form/custom-select/custom-select.component';
import { Component } from '@angular/core';
import { ModalComponent } from '../../../ui/modal/modal.component';
import { ButtonComponent } from '../../../ui/button/button.component';

@Component({
  selector: 'app-billing-info',
  imports: [
    CustomSelectComponent,
    ModalComponent,
    ButtonComponent,
  ],
  templateUrl: './billing-info.component.html',
  host: {
    class: 'rounded-2xl border border-gray-200 bg-white xl:w-2/6 dark:border-gray-800 dark:bg-white/[0.03]',
  },
})
export class BillingInfoComponent {
  readonly countryOptions = ['USA', 'UK', 'BD', 'EU', 'ID'].map(value => ({ value, label: value }));
  readonly cityOptions = ['New York', 'Tokyo', 'Chicago', 'Los Angeles', 'Berlin'].map(value => ({ value, label: value }));

  isOpen = false;

  openModal() {
    this.isOpen = true;
  }

  closeModal() {
    this.isOpen = false;
  }

  handleSave ()  {
    // Handle save logic here
    console.log("Saving changes...");
    this.closeModal();
  };
}

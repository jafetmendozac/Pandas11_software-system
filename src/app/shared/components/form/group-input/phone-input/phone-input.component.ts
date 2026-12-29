import { CustomSelectComponent } from '../../custom-select/custom-select.component';
import { CommonModule } from '@angular/common';
import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';

export interface CountryCode {
  code: string;
  label: string;
}

@Component({
  selector: 'app-phone-input',
  imports: [
    CustomSelectComponent,
    CommonModule,
  ],
  templateUrl: './phone-input.component.html',
  styles: ``
})
export class PhoneInputComponent {

  @Input() countries: CountryCode[] = [];
  @Input() placeholder: string = '+1 (555) 000-0000';
  @Input() selectPosition: 'start' | 'end' = 'start';
  @Output() phoneChange = new EventEmitter<string>();

  selectedCountry: string = '';
  phoneNumber: string = '';

  countryCodes: { [key: string]: string } = {};

  ngOnInit() {
    if (this.countries.length > 0) {
      this.selectedCountry = this.countries[0].code;
      this.countryCodes = this.countries.reduce(
        (acc, { code, label }) => ({ ...acc, [code]: label }),
        {}
      );
      this.phoneNumber = this.countryCodes[this.selectedCountry] || '';
    }
  }

  get countryOptions() {
    return this.countries.map(country => ({ value: country.code, label: country.code }));
  }

  handleCountryChange(newCountry: string) {
    this.selectedCountry = newCountry;
    this.phoneNumber = this.countryCodes[newCountry] || '';
    this.phoneChange.emit(this.phoneNumber);
  }

  handlePhoneNumberChange(event: Event) {
    const newPhoneNumber = (event.target as HTMLInputElement).value;
    this.phoneNumber = newPhoneNumber;
    this.phoneChange.emit(newPhoneNumber);
  }
}

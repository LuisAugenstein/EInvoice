import { Component, computed, input, output, signal } from '@angular/core';
import type { CreateInvoiceRequest, Customer } from '../../../shared/einvoice-api';
import { i18n } from '../../../shared/i18n';
import { DatePickerComponent } from '../date-picker/date-picker';
import type { PositionForm } from '../models';
import { PositionRowComponent } from '../position-row/position-row';
import { SelectDropdownComponent } from '../select-dropdown/select-dropdown';
import {
  isValidPositionName,
  isValidPrice,
  isValidQuantity,
  parsePrice,
  parseQuantity,
} from '../validation';

function todayIsoDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

@Component({
  selector: 'app-invoice-form',
  imports: [PositionRowComponent, SelectDropdownComponent, DatePickerComponent],
  styles: [':host { display: flex; flex: 1; min-height: 0; flex-direction: column; }'],
  templateUrl: './invoice-form.html',
})
export class InvoiceFormComponent {
  protected readonly i18n = i18n;

  readonly customers = input.required<Customer[]>();
  readonly creating = input(false);
  readonly create = output<CreateInvoiceRequest>();

  protected readonly invoiceNumberSuffix = signal('');
  private nextPositionId = 1;

  protected readonly invoiceDate = signal(todayIsoDate());
  protected readonly selectedCustomerName = signal('');
  protected readonly positions = signal<PositionForm[]>([this.createEmptyPosition()]);

  protected readonly yearPrefix = new Date().getFullYear().toString().slice(-2);

  protected readonly customerOptions = computed(() =>
    this.customers().map((customer) => ({ value: customer.name, label: customer.name })),
  );

  protected readonly selectedCustomer = computed<Customer | null>(() => {
    const name = this.selectedCustomerName();
    return this.customers().find((customer) => customer.name === name) ?? null;
  });

  protected readonly invoiceNumber = computed<number | null>(() => {
    const raw = this.invoiceNumberSuffix().trim();
    if (!/^\d{1,3}$/.test(raw)) {
      return null;
    }
    return Number(`${this.yearPrefix}${raw.padStart(3, '0')}`);
  });

  protected readonly positionsValid = computed(() =>
    this.positions().every(
      (position) =>
        isValidPositionName(position.name) &&
        isValidQuantity(position.quantity) &&
        isValidPrice(position.netUnitPrice),
    ),
  );

  protected readonly canCreate = computed(
    () =>
      !this.creating() &&
      this.selectedCustomer() !== null &&
      this.invoiceNumber() !== null &&
      this.positionsValid(),
  );

  protected readonly createDisabledReason = computed<string | null>(() => {
    if (this.creating()) {
      return null;
    }
    const reasons: string[] = [];
    if (this.selectedCustomer() === null) {
      reasons.push(i18n.validation.customerRequired);
    }
    if (this.invoiceNumber() === null) {
      reasons.push(i18n.validation.invoiceNumberRequired);
    }
    if (!this.positionsValid()) {
      reasons.push(i18n.validation.positionsInvalid);
    }
    return reasons.length > 0 ? reasons.join(' ') : null;
  });

  public reset(): void {
    this.selectedCustomerName.set('');
    this.invoiceNumberSuffix.set('');
    this.invoiceDate.set(todayIsoDate());
    this.positions.set([this.createEmptyPosition()]);
  }

  private createEmptyPosition(): PositionForm {
    return {
      id: this.nextPositionId++,
      name: '',
      quantity: '0',
      netUnitPrice: '0',
    };
  }

  protected onInvoiceNumberInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 3);
    input.value = digits;
    this.invoiceNumberSuffix.set(digits);
  }

  protected addPosition(): void {
    const prefix = this.selectedCustomer()?.positionPrefix ?? '';
    this.positions.update((positions) => [
      ...positions,
      {
        id: this.nextPositionId++,
        name: prefix,
        quantity: '0',
        netUnitPrice: '0',
      },
    ]);
  }

  protected removePosition(id: number): void {
    this.positions.update((positions) =>
      positions.length <= 1 ? positions : positions.filter((position) => position.id !== id),
    );
  }

  protected onPositionNameChange(id: number, name: string): void {
    this.updatePosition(id, { name });
  }

  protected onPositionQuantityChange(id: number, quantity: string): void {
    this.updatePosition(id, { quantity });
  }

  protected onPositionPriceChange(id: number, netUnitPrice: string): void {
    this.updatePosition(id, { netUnitPrice });
  }

  private updatePosition(id: number, patch: Partial<Omit<PositionForm, 'id'>>): void {
    this.positions.update((positions) =>
      positions.map((position) => (position.id === id ? { ...position, ...patch } : position)),
    );
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    const customer = this.selectedCustomer();
    const invoiceNumber = this.invoiceNumber();
    if (!customer || invoiceNumber === null || this.creating()) {
      return;
    }

    const positions = this.positions().map(({ name, quantity, netUnitPrice }) => ({
      name,
      quantity: parseQuantity(quantity) ?? 0,
      netUnitPrice: parsePrice(netUnitPrice) ?? 0,
    }));

    this.create.emit({
      invoiceNumber,
      invoiceDate: this.invoiceDate(),
      customerName: customer.name,
      positions,
    });
  }
}

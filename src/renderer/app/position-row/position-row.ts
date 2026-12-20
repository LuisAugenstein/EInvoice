import { Component, computed, input, output, signal } from '@angular/core';
import { i18n } from '../../../shared/i18n';
import type { PositionForm } from '../models';
import { isValidPositionName, isValidPrice, isValidQuantity } from '../validation';

@Component({
  selector: 'app-position-row',
  imports: [],
  styles: [':host { display: block; }'],
  templateUrl: './position-row.html',
})
export class PositionRowComponent {
  protected readonly i18n = i18n;

  readonly position = input.required<PositionForm>();
  readonly index = input.required<number>();
  readonly canRemove = input(true);

  readonly nameChange = output<string>();
  readonly quantityChange = output<string>();
  readonly priceChange = output<string>();
  readonly remove = output<void>();

  private readonly nameTouched = signal(false);
  private readonly quantityTouched = signal(false);
  private readonly priceTouched = signal(false);

  protected readonly nameError = computed(() =>
    this.nameTouched() && !isValidPositionName(this.position().name)
      ? i18n.validation.positionName
      : null,
  );

  protected readonly quantityError = computed(() =>
    this.quantityTouched() && !isValidQuantity(this.position().quantity)
      ? i18n.validation.quantity
      : null,
  );

  protected readonly priceError = computed(() =>
    this.priceTouched() && !isValidPrice(this.position().netUnitPrice)
      ? i18n.validation.price
      : null,
  );

  protected onNameInput(event: Event): void {
    this.nameTouched.set(true);
    this.nameChange.emit((event.target as HTMLInputElement).value);
  }

  protected onNameBlur(): void {
    this.nameTouched.set(true);
  }

  protected onQuantityKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.key.length === 1 && !/\d/.test(event.key)) {
      event.preventDefault();
    }
  }

  protected onQuantityInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = input.value.replace(/[^\d]/g, '');
    if (input.value !== sanitized) {
      input.value = sanitized;
    }
    this.quantityTouched.set(true);
    this.quantityChange.emit(sanitized);
  }

  protected onQuantityBlur(): void {
    this.quantityTouched.set(true);
  }

  protected onPriceKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.key.length === 1 && !/[\d.,]/.test(event.key)) {
      event.preventDefault();
    }
  }

  protected onPriceInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const sanitized = input.value.replace(/[^\d.,]/g, '');
    if (input.value !== sanitized) {
      input.value = sanitized;
    }
    this.priceTouched.set(true);
    this.priceChange.emit(sanitized);
  }

  protected onPriceBlur(): void {
    this.priceTouched.set(true);
  }
}

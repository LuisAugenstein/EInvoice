import { Component, DestroyRef, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { i18n } from '../../../shared/i18n';

export interface SelectOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-select-dropdown',
  imports: [],
  styles: [':host { display: block; }'],
  templateUrl: './select-dropdown.html',
})
export class SelectDropdownComponent {
  protected readonly i18n = i18n;

  readonly label = input.required<string>();
  readonly triggerId = input.required<string>();
  readonly options = input.required<SelectOption[]>();
  readonly value = input.required<string>();
  readonly placeholder = input.required<string>();
  readonly valueChange = output<string>();

  protected readonly open = signal(false);
  protected readonly listboxId = computed(() => `${this.triggerId()}-listbox`);
  protected readonly selectedLabel = computed(
    () => this.options().find((option) => option.value === this.value())?.label ?? '',
  );

  private readonly elementRef = inject(ElementRef<HTMLElement>);

  constructor() {
    const destroyRef = inject(DestroyRef);
    const onDocumentClick = (event: MouseEvent) => {
      if (this.open() && !this.elementRef.nativeElement.contains(event.target as Node)) {
        this.open.set(false);
      }
    };
    const onDocumentKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && this.open()) {
        this.open.set(false);
      }
    };
    document.addEventListener('click', onDocumentClick);
    document.addEventListener('keydown', onDocumentKeydown);
    destroyRef.onDestroy(() => {
      document.removeEventListener('click', onDocumentClick);
      document.removeEventListener('keydown', onDocumentKeydown);
    });
  }

  protected toggle(): void {
    this.open.update((open) => !open);
  }

  protected select(value: string): void {
    this.valueChange.emit(value);
    this.open.set(false);
  }
}

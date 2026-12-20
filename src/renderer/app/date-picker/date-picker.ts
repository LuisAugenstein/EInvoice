import { Component, DestroyRef, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { i18n } from '../../../shared/i18n';

interface CalendarDay {
  date: Date;
  iso: string;
  day: number;
}

function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatGermanDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}.${month}.${date.getFullYear()}`;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

@Component({
  selector: 'app-date-picker',
  imports: [],
  styles: [':host { display: block; }'],
  templateUrl: './date-picker.html',
})
export class DatePickerComponent {
  protected readonly i18n = i18n;

  readonly label = input.required<string>();
  readonly inputId = input.required<string>();
  readonly value = input.required<string>();
  readonly valueChange = output<string>();

  protected readonly open = signal(false);
  protected readonly viewYear = signal(new Date().getFullYear());
  protected readonly viewMonth = signal(new Date().getMonth());

  protected readonly displayValue = computed(() => {
    const date = parseIsoDate(this.value());
    return date ? formatGermanDate(date) : '';
  });

  protected readonly monthLabel = computed(() =>
    new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' }).format(
      new Date(this.viewYear(), this.viewMonth(), 1),
    ),
  );

  protected readonly days = computed<(CalendarDay | null)[]>(() => {
    const year = this.viewYear();
    const month = this.viewMonth();
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (CalendarDay | null)[] = [];

    for (let i = 0; i < offset; i++) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day);
      cells.push({ date, iso: toIsoDate(date), day });
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  });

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
    if (!this.open()) {
      const base = parseIsoDate(this.value()) ?? new Date();
      this.viewYear.set(base.getFullYear());
      this.viewMonth.set(base.getMonth());
    }
    this.open.update((open) => !open);
  }

  protected previousMonth(): void {
    let month = this.viewMonth() - 1;
    let year = this.viewYear();
    if (month < 0) {
      month = 11;
      year--;
    }
    this.viewYear.set(year);
    this.viewMonth.set(month);
  }

  protected nextMonth(): void {
    let month = this.viewMonth() + 1;
    let year = this.viewYear();
    if (month > 11) {
      month = 0;
      year++;
    }
    this.viewYear.set(year);
    this.viewMonth.set(month);
  }

  protected isSelected(iso: string): boolean {
    return iso === this.value();
  }

  protected isToday(date: Date): boolean {
    return isSameDay(date, new Date());
  }

  protected dayClasses(day: CalendarDay): string {
    const base =
      'flex h-8 w-full cursor-pointer items-center justify-center rounded-lg text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60';
    if (this.isSelected(day.iso)) {
      return `${base} bg-emerald-500 font-semibold text-emerald-950`;
    }
    const todayClasses = this.isToday(day.date) ? ' ring-1 ring-app-accent-soft-border' : '';
    return `${base} text-app-fg hover:bg-app-accent-soft-bg hover:text-app-accent-soft-fg${todayClasses}`;
  }

  protected selectDay(iso: string): void {
    this.valueChange.emit(iso);
    this.open.set(false);
  }

  protected selectToday(): void {
    this.valueChange.emit(toIsoDate(new Date()));
    this.open.set(false);
  }
}

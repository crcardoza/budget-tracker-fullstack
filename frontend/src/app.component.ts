import { AutoCompleteModule } from 'primeng/autocomplete';
import { PrimeNG } from 'primeng/config';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { BudgetEntry, BudgetSummary, EntryType, localDate } from './models';

import { hosted, preference, remember, spanish } from './language';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, DatePickerModule, SelectModule, AutoCompleteModule],
  templateUrl: './app.component.html'
})
export class AppComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);
  private refreshVersion = 0;
  readonly month = signal(localDate().slice(0, 7));
  readonly entries = signal<BudgetEntry[]>([]);
  readonly summary = signal<BudgetSummary>({income: 0, expenses: 0, balance: 0, count: 0, categories: []});
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly search = signal('');
  readonly filterType = signal('ALL');
  readonly editing = signal<BudgetEntry | null>(null);
  readonly categories = ['Food', 'Housing', 'Transport', 'Health', 'Entertainment', 'Work', 'Other'];
  readonly suggestions = signal<string[]>([]);
  suggestCategories(query: string): void {
    const prefix = query.trim().toLocaleLowerCase();
    this.suggestions.set(this.categories.map(key => this.sample(key))
      .filter(text => text.toLocaleLowerCase().includes(prefix)));
  }

  readonly form = this.fb.nonNullable.group({
    type: ['EXPENSE' as EntryType, Validators.required],
    description: ['', [Validators.required, Validators.maxLength(120), Validators.pattern(/\S/)]],
    category: ['Food', [Validators.required, Validators.maxLength(40), Validators.pattern(/\S/)]],
    amount: ['', [Validators.required, Validators.pattern(/^\d{1,7}(\.\d{1,2})?$/), Validators.min(0.01), Validators.max(9999999.99)]],
    date: [localDate(), [Validators.required, Validators.pattern(/^(19|20)\d{2}-\d{2}-\d{2}$|^2100-\d{2}-\d{2}$/)]]
  });
  readonly filteredEntries = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.entries().filter(entry =>
      (this.filterType() === 'ALL' || entry.type === this.filterType()) &&
      (!query || (entry.description + ' ' + entry.category + ' ' + this.sample(entry.description) + ' ' + this.sample(entry.category)).toLowerCase().includes(query)));
  });
  readonly categoryBars = computed(() => this.summary().categories.map(item => ({
    ...item,
    percentage: this.summary().expenses > 0 ? Math.round(item.amount / this.summary().expenses * 100) : 0
  })));

  readonly es = signal(preference() === 'es');
  private readonly prime = inject(PrimeNG);
  private readonly original = {...this.prime.translation};
  private readonly calendarLocale = effect(()=>{
    this.prime.setTranslation(this.es()?{
      dayNames:'domingo lunes martes miércoles jueves viernes sábado'.split(' '),
      dayNamesShort:'dom lun mar mié jue vie sáb'.split(' '),
      dayNamesMin:'Do Lu Ma Mi Ju Vi Sá'.split(' '),
      monthNames:'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' '),
      monthNamesShort:'ene feb mar abr may jun jul ago sep oct nov dic'.split(' '),
      firstDayOfWeek:1,today:'Hoy',clear:'Borrar',chooseDate:'Elegir fecha',chooseMonth:'Elegir mes',
      chooseYear:'Elegir año',prevMonth:'Mes anterior',nextMonth:'Mes siguiente',
      prevYear:'Año anterior',nextYear:'Año siguiente',emptyMessage:'Sin resultados',searchMessage:'{0} resultados disponibles',emptySearchMessage:'Sin coincidencias',
      aria:{...this.original.aria,selectAll:'Seleccionar todo',unselectAll:'Desmarcar todo'}
    }:this.original);
  });
  readonly start = new Date(1900,0,1);
  readonly end = new Date(2100,11,31);
  readonly viewing = computed(() => new Date(this.month()+'-01T12:00:00'));
  readonly types = computed(() => [
    {label:this.t('Expense'), value:'EXPENSE'}, {label:this.t('Income'), value:'INCOME'}
  ]);
  readonly filters = computed(() => [
    {label:this.t('All types'),value:'ALL'}, this.types()[1], {label:this.t('Expenses'),value:'EXPENSE'}
  ]);
  private readonly demo: Record<string, string> = {
    'Local workspace': '30-minute demo',
    'Your data stays in your local database.': 'Use sample data only. No account needed.',
    'Track what comes in, understand what goes out.': '30-minute demo. Try sample data or add fictional entries.',
    'A local portfolio application. USD accounting. No bank connections.':
      'Temporary demo. Use fictional data only. USD accounting. No bank connections.'
  };

  t(key: string): string {
    const label = hosted && Object.hasOwn(this.demo, key) ? this.demo[key] : key;
    return this.es() && Object.hasOwn(spanish, label) ? spanish[label] : label;
  }

  sample(text: string): string {
    return this.categories.includes(text) || ['Monthly salary', 'Freelance project', 'Apartment rent',
      'Weekly groceries', 'Bus pass'].includes(text) ? this.t(text) : text;
  }

  dateText(date: string): string {
    return new Intl.DateTimeFormat(this.es() ? 'es-US' : 'en-US', {dateStyle: 'medium', timeZone: 'UTC'}).format(new Date(date));
  }

  toggleLanguage(): void {
    const language = this.es() ? 'en' : 'es';
    remember(language);
    this.applyLanguage(language);
  }

  @HostListener('window:pageshow')
  @HostListener('window:focus')
  syncLanguage(): void {
    this.applyLanguage(preference());
  }

  private applyLanguage(language: string): void {
    this.es.set(language === 'es');
    document.documentElement.lang = language;
    document.title = this.t('Ledger — Personal Budget');
    if (!this.editing() && this.form.controls.category.pristine) {
      this.form.controls.category.setValue(this.t('Food'));
    }
  }

  ngOnInit(): void {
    this.syncLanguage();
    void this.refresh();
  }

  async refresh(): Promise<void> {
    const version = ++this.refreshVersion;
    const month = this.month();
    this.loading.set(true);
    this.error.set('');
    try {
      const [entries, summary] = await Promise.all([
        firstValueFrom(this.http.get<BudgetEntry[]>('/api/transactions', {params: {month}})),
        firstValueFrom(this.http.get<BudgetSummary>('/api/summary', {params: {month}}))
      ]);
      if (version === this.refreshVersion) {
        this.entries.set(entries);
        this.summary.set(summary);
      }
    } catch (error: unknown) {
      if (version === this.refreshVersion) {
        this.error.set(this.describeError(error));
        this.entries.set([]);
        this.summary.set({income: 0, expenses: 0, balance: 0, count: 0, categories: []});
      }
    } finally {
      if (version === this.refreshVersion) this.loading.set(false);
    }
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) return;
    const payload = this.form.getRawValue();
    const current = this.editing();
    if (!current && this.form.controls.category.pristine) payload.category = 'Food';
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      if (current) await firstValueFrom(this.http.put('/api/transactions/' + current.id, payload));
      else await firstValueFrom(this.http.post('/api/transactions', payload));
      this.month.set(payload.date.slice(0, 7));
      this.cancelEdit();
      await this.refresh();
      this.notice.set(current ? 'Transaction updated.' : 'Transaction added.');
    } catch (error: unknown) {
      this.error.set(this.describeError(error));
    } finally {
      this.saving.set(false);
    }
  }

  startEdit(entry: BudgetEntry): void {
    this.editing.set(entry);
    this.form.reset({type: entry.type, description: entry.description, category: entry.category,
      amount: entry.amount.toFixed(2), date: entry.date});
    this.error.set('');
    document.getElementById('entry-form')?.scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  cancelEdit(): void {
    this.editing.set(null);
    this.form.reset({type: 'EXPENSE', description: '', category: this.t('Food'), amount: '', date: localDate()});
  }

  async remove(entry: BudgetEntry): Promise<void> {
    if (this.saving() || !window.confirm(this.es() ? '¿Eliminar «' + this.sample(entry.description) + '»? Esta acción es irreversible.' : 'Delete "' + entry.description + '"? This cannot be undone.')) return;
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await firstValueFrom(this.http.delete('/api/transactions/' + entry.id));
      if (this.editing()?.id === entry.id) this.cancelEdit();
      await this.refresh();
      this.notice.set('Transaction deleted.');
    } catch (error: unknown) {
      this.error.set(this.describeError(error));
    } finally {
      this.saving.set(false);
    }
  }

  async loadDemo(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.notice.set('');
    this.error.set('');
    try {
      const entries = await firstValueFrom(this.http.post<BudgetEntry[]>('/api/demo', {confirm: true}));
      this.month.set(entries[0]?.date.slice(0, 7) ?? localDate().slice(0, 7));
      await this.refresh();
      this.notice.set('Sample ledger loaded. All amounts are fictional.');
    } catch (error: unknown) {
      this.error.set(this.describeError(error));
    } finally {
      this.saving.set(false);
    }
  }

  changeMonth(date: Date | null): void {
    if (!date) return;
    this.month.set(date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0'));
    this.notice.set('');
    void this.refresh();
  }

  changeSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  invalid(field: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }

  private describeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0 || error.status === 502 || error.status === 504) {
        return 'The API is unavailable. Check that the backend is running, then retry.';
      }
      const detail = error.error?.detail;
      if (typeof detail === 'string' && Object.hasOwn(spanish, detail)) return detail;
      return 'The request could not be completed. Please check your entries.';
    }
    return 'Something went wrong. Please retry.';
  }
}

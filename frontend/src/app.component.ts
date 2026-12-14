import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { BudgetEntry, BudgetSummary, EntryType, localDate } from './models';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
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
      (!query || (entry.description + ' ' + entry.category).toLowerCase().includes(query)));
  });
  readonly categoryBars = computed(() => this.summary().categories.map(item => ({
    ...item,
    percentage: this.summary().expenses > 0 ? Math.round(item.amount / this.summary().expenses * 100) : 0
  })));

  ngOnInit(): void {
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
    this.form.reset({type: 'EXPENSE', description: '', category: 'Food', amount: '', date: localDate()});
  }

  async remove(entry: BudgetEntry): Promise<void> {
    if (this.saving() || !window.confirm('Delete "' + entry.description + '"? This cannot be undone.')) return;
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

  changeMonth(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (!value) return;
    this.month.set(value);
    this.notice.set('');
    void this.refresh();
  }

  changeSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  changeType(event: Event): void {
    this.filterType.set((event.target as HTMLSelectElement).value);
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
      return error.error?.detail ?? 'The request could not be completed. Please check your entries.';
    }
    return 'Something went wrong. Please retry.';
  }
}

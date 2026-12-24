import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { FirebaseStore } from '../services/firebase-store';

@Component({
  selector: 'app-search-panel',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="theme-card p-6 space-y-6">
      <div>
        <h2 class="text-lg font-bold text-[var(--text-primary)]">Ask Your Contract (Semantic Search)</h2>
        <p class="text-sm text-[var(--text-secondary)] mt-1">
          Ask natural-language questions against any saved contract. Answers are retrieved from the top matching clauses using embeddings.
        </p>
      </div>

      <form [formGroup]="form" (ngSubmit)="runSearch()" class="space-y-4 max-w-2xl">
        <label class="flex flex-col gap-1.5 text-sm font-medium text-[var(--text-primary)]">
          <span>Select contract</span>
          <select
            formControlName="contractId"
            class="theme-input px-3 py-2 text-sm"
          >
            <option value="">Choose a contract...</option>
            @for (doc of store.contracts(); track doc.id) {
              <option [value]="doc.id">{{ doc.filename }} ({{ doc.uploadDate }})</option>
            }
          </select>
        </label>

        <label class="flex flex-col gap-1.5 text-sm font-medium text-[var(--text-primary)]">
          <span>Your question</span>
          <input
            type="text"
            formControlName="query"
            placeholder="e.g. What are the termination notice requirements?"
            class="theme-input px-3 py-2 text-sm"
          />
        </label>

        <button
          type="submit"
          [disabled]="store.searching()"
          class="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <mat-icon>search</mat-icon>
          <span>{{ store.searching() ? 'Searching...' : 'Search Document' }}</span>
        </button>
      </form>

      @if (store.searching()) {
        <p class="text-sm rounded-lg px-3 py-2 bg-[var(--accent-soft)] text-[var(--accent-text)]">
          Searching contract clauses and preparing your answer... You can switch tabs and come back anytime.
        </p>
      }

      @if (store.searchError()) {
        <p class="text-sm rounded-lg px-3 py-2 bg-[var(--risk-high-soft)] text-[var(--risk-high)]">{{ store.searchError() }}</p>
      }

      @if (store.searchAnswer()) {
        <div class="pt-5 border-t border-[var(--border)] space-y-4">
          <h3 class="text-base font-bold text-[var(--text-primary)]">Answer</h3>
          <p class="text-sm text-[var(--text-primary)] leading-relaxed whitespace-pre-wrap">{{ store.searchAnswer() }}</p>

          @if (store.searchSources().length > 0) {
            <div class="pt-3">
              <h4 class="text-xs font-semibold text-[var(--text-muted)] mb-2">Matched Excerpts</h4>
              <div class="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                @for (src of store.searchSources(); track src.chunk_index) {
                  <div class="py-3">
                    <div class="text-xs font-mono-num text-[var(--text-muted)] mb-1">
                      Chunk {{ src.chunk_index }} · Similarity {{ src.similarity }}
                    </div>
                    <p class="text-sm text-[var(--text-body)] whitespace-pre-wrap">{{ src.excerpt }}</p>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class SearchPanel {
  readonly store = inject(FirebaseStore);

  readonly form = new FormGroup({
    contractId: new FormControl(this.store.searchContractId(), {
      nonNullable: true,
      validators: [Validators.required],
    }),
    query: new FormControl(this.store.searchQuery(), {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  constructor() {
    this.form.controls.contractId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((val) => this.store.searchContractId.set(val));

    this.form.controls.query.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((val) => this.store.searchQuery.set(val));

    effect(() => {
      const list = this.store.contracts();
      const active = this.store.activeContract();
      const current = this.form.controls.contractId.value;
      if (!current || !list.some((c) => c.id === current)) {
        const preferred =
          active && list.some((c) => c.id === active.id)
            ? active.id
            : list[0]?.id ?? '';
        if (preferred && preferred !== current) {
          this.form.controls.contractId.setValue(preferred);
        }
      }
    });
  }

  async runSearch(): Promise<void> {
    await this.store.runSemanticSearch(
      this.form.controls.contractId.value,
      this.form.controls.query.value
    );
  }
}

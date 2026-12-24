import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { FirebaseStore } from '../services/firebase-store';

@Component({
  selector: 'app-reports-panel',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="theme-card p-6 space-y-5 max-w-2xl">
      <div>
        <h2 class="text-lg font-bold text-[var(--text-primary)]">Export Reports</h2>
        <p class="text-sm text-[var(--text-secondary)] mt-1">
          Download a structured report containing the executive summary, contract details, risk assessment, and recommended actions.
        </p>
      </div>

      <form [formGroup]="form" (ngSubmit)="download()" class="space-y-4">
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

        <div class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-[var(--text-primary)]">Format</span>
          <div class="inline-flex gap-1 p-1 bg-[var(--surface-subtle)] rounded-lg w-fit">
            <button
              type="button"
              (click)="store.reportFormat.set('PDF')"
              class="px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer"
              [class.theme-segment-active]="store.reportFormat() === 'PDF'"
              [class.theme-segment-idle]="store.reportFormat() !== 'PDF'"
            >
              PDF
            </button>
            <button
              type="button"
              (click)="store.reportFormat.set('DOCX')"
              class="px-4 py-1.5 text-xs font-semibold rounded-md cursor-pointer"
              [class.theme-segment-active]="store.reportFormat() === 'DOCX'"
              [class.theme-segment-idle]="store.reportFormat() !== 'DOCX'"
            >
              DOCX
            </button>
          </div>
        </div>

        <button
          type="submit"
          [disabled]="store.reportExporting()"
          class="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <mat-icon>download</mat-icon>
          <span>{{ store.reportExporting() ? 'Generating...' : 'Download ' + store.reportFormat() + ' Report' }}</span>
        </button>
      </form>

      @if (store.reportStatus()) {
        <p
          class="text-sm rounded-lg px-3 py-2"
          [class.alert-error]="store.reportError()"
          [class.alert-accent]="!store.reportError()"
        >
          {{ store.reportStatus() }}
        </p>
      }
    </div>
  `,
})
export class ReportsPanel {
  readonly store = inject(FirebaseStore);

  readonly form = new FormGroup({
    contractId: new FormControl(this.store.reportContractId(), {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  constructor() {
    this.form.controls.contractId.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((val) => this.store.reportContractId.set(val));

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

  async download(): Promise<void> {
    await this.store.exportSelectedReport(
      this.form.controls.contractId.value,
      this.store.reportFormat()
    );
  }
}

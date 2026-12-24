import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FirebaseStore } from '../services/firebase-store';

@Component({
  selector: 'app-analyze-panel',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="theme-card p-6">
        <h2 class="text-lg font-bold text-[var(--text-primary)]">Upload &amp; Analyze Contract</h2>
        <p class="text-sm text-[var(--text-secondary)] mt-1">
          Upload a PDF, DOCX, or TXT contract to extract clauses, calculate a weighted risk score, summarize obligations, and save it to Firestore.
        </p>

        <label
          for="contract-file-input"
          class="mt-5 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center cursor-pointer"
          [class.dropzone-active]="dragActive()"
          [class.dropzone-idle]="!dragActive()"
          (dragover)="onDragOver($event)"
          (dragleave)="dragActive.set(false)"
          (drop)="onDrop($event)"
        >
          <input
            id="contract-file-input"
            type="file"
            accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            class="sr-only"
            (change)="onFileSelected($event)"
          />
          <mat-icon class="text-[var(--accent-text)]">upload_file</mat-icon>
          <span class="text-sm font-semibold text-[var(--text-primary)]">
            {{ store.selectedFile()?.name || 'Choose a contract file or drag and drop' }}
          </span>
          <span class="text-xs text-[var(--text-muted)]">
            @if (store.selectedFile(); as f) {
              {{ formatFileSize(f.size) }} · Ready to analyze
            } @else {
              Supports PDF, DOCX, and TXT up to 20 MB
            }
          </span>
        </label>

        <div class="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            [disabled]="store.analyzing() || !store.selectedFile()"
            (click)="analyze()"
            class="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <mat-icon>fact_check</mat-icon>
            <span>{{ store.analyzing() ? 'Analyzing contract...' : 'Analyze Contract' }}</span>
          </button>
        </div>

        @if (store.analysisStatus()) {
          <p
            class="mt-4 text-sm rounded-lg px-3 py-2"
            [class.alert-error]="store.analysisError()"
            [class.alert-accent]="!store.analysisError()"
          >
            {{ store.analysisStatus() }}
          </p>
        }
      </div>

      @if (store.activeContract(); as doc) {
        <!-- Contract details -->
        <div class="theme-card p-6">
          <div class="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <h2 class="text-lg font-bold text-[var(--text-primary)]">Contract Details</h2>
            <p class="text-xs font-mono-num text-[var(--text-muted)]">
              {{ doc.id }} · {{ doc.filename }} · {{ doc.uploadDate }} · {{ doc.chunkCount }} chunks
            </p>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-sm border-collapse">
              <tbody class="divide-y divide-[var(--border)]">
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[var(--text-secondary)] w-52 align-top">Contract Type</td>
                  <td class="py-2.5 text-[var(--text-primary)]">{{ doc.contractType }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[var(--text-secondary)] align-top">Parties Involved</td>
                  <td class="py-2.5 text-[var(--text-primary)]">
                    {{ doc.partiesInvolved.length ? doc.partiesInvolved.join(', ') : 'Not specified' }}
                  </td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[var(--text-secondary)] align-top">Effective Date</td>
                  <td class="py-2.5 text-[var(--text-primary)] font-mono-num">{{ doc.effectiveDate }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[var(--text-secondary)] align-top">Expiry Date</td>
                  <td class="py-2.5 text-[var(--text-primary)] font-mono-num">{{ doc.expiryDate }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[var(--text-secondary)] align-top">Payment Terms</td>
                  <td class="py-2.5 text-[var(--text-primary)]">{{ doc.paymentTerms }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[var(--text-secondary)] align-top">Renewal Clause</td>
                  <td class="py-2.5 text-[var(--text-primary)]">{{ doc.renewalClause }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[var(--text-secondary)] align-top">Confidentiality</td>
                  <td class="py-2.5 text-[var(--text-primary)]">{{ doc.confidentialityClause }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[var(--text-secondary)] align-top">Termination</td>
                  <td class="py-2.5 text-[var(--text-primary)]">{{ doc.terminationClause }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          @if (doc.responsibilities.length > 0) {
            <div class="mt-5 pt-4 border-t border-[var(--border)]">
              <h3 class="text-sm font-semibold text-[var(--text-primary)] mb-2">Responsibilities</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[var(--text-body)]">
                @for (item of doc.responsibilities; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
          }
        </div>

        <!-- Risk assessment -->
        <div class="theme-card p-6">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 class="text-lg font-bold text-[var(--text-primary)]">Risk Assessment</h2>
            <span
              class="text-sm font-semibold font-mono-num"
              [class.risk-high]="doc.riskScore >= 60"
              [class.risk-med]="doc.riskScore >= 30 && doc.riskScore < 60"
              [class.risk-low]="doc.riskScore < 30"
            >
              Overall Score: {{ doc.riskScore }}/100 ({{ riskLabel(doc.riskScore) }})
            </span>
          </div>

          @if (doc.risks.length === 0) {
            <p class="text-sm text-[var(--risk-low)]">No significant risks detected in this contract.</p>
          } @else {
            <div class="divide-y divide-[var(--border)]">
              @for (risk of doc.risks; track risk.title) {
                <div class="py-4 first:pt-0 last:pb-0 flex flex-col gap-1.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="text-sm">
                      <span
                        class="font-semibold"
                        [class.risk-high]="risk.severity === 'High'"
                        [class.risk-med]="risk.severity === 'Medium'"
                        [class.risk-low]="risk.severity === 'Low'"
                      >
                        {{ risk.severity }}
                      </span>
                      <span class="text-[var(--divider-dot)] mx-1.5" aria-hidden="true">·</span>
                      <span class="font-semibold text-[var(--text-primary)]">{{ risk.title }}</span>
                      <span class="text-[var(--divider-dot)] mx-1.5" aria-hidden="true">·</span>
                      <span class="text-[var(--text-muted)]">{{ risk.risk_type }}</span>
                    </div>
                    <span class="text-xs font-mono-num text-[var(--text-muted)]">
                      Confidence {{ risk.confidence_score }}%
                    </span>
                  </div>
                  <p class="text-sm text-[var(--text-body)]">{{ risk.explanation }}</p>
                </div>
              }
            </div>
          }
        </div>

        <!-- Executive summary -->
        <div class="theme-card p-6">
          <h2 class="text-lg font-bold text-[var(--text-primary)] mb-2">Executive Summary</h2>
          <p class="text-sm text-[var(--text-body)] leading-relaxed">{{ doc.executiveSummary }}</p>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6 pt-5 border-t border-[var(--border)]">
            <div>
              <h3 class="text-sm font-semibold text-[var(--text-primary)] mb-2">Key Obligations</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[var(--text-body)]">
                @for (item of doc.keyObligations; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
            <div>
              <h3 class="text-sm font-semibold text-[var(--text-primary)] mb-2">Important Dates</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[var(--text-body)]">
                @for (item of doc.importantDates; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
            <div>
              <h3 class="text-sm font-semibold text-[var(--text-primary)] mb-2">Important Clauses</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[var(--text-body)]">
                @for (item of doc.importantClauses; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
            <div>
              <h3 class="text-sm font-semibold text-[var(--text-primary)] mb-2">Recommended Actions</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[var(--text-body)]">
                @for (item of doc.recommendedActions; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class AnalyzePanel {
  readonly store = inject(FirebaseStore);

  readonly dragActive = signal(false);

  onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0] ?? null;
    this.store.selectedFile.set(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragActive.set(false);
    const file = event.dataTransfer?.files?.[0] ?? null;
    if (file) {
      this.store.selectedFile.set(file);
    }
  }

  formatFileSize(bytes: number): string {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  riskLabel(score: number): string {
    if (score >= 60) return 'High risk';
    if (score >= 30) return 'Medium risk';
    return 'Low risk';
  }

  async analyze(): Promise<void> {
    await this.store.analyzeSelectedFile();
  }
}

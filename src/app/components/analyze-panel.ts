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
      <div class="bg-white border border-[#E5E7EB] rounded-xl p-6">
        <h2 class="text-lg font-bold text-[#0F172A]">Upload &amp; Analyze Contract</h2>
        <p class="text-sm text-[#475569] mt-1">
          Upload a PDF, DOCX, or TXT contract to extract clauses, calculate a weighted risk score, summarize obligations, and save it to Firestore.
        </p>

        <label
          for="contract-file-input"
          class="mt-5 flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center cursor-pointer"
          [class.border-[#0F6B50]]="dragActive()"
          [class.bg-[#ECF7F3]]="dragActive()"
          [class.border-[#CBD5E1]]="!dragActive()"
          [class.bg-[#FAFBFD]]="!dragActive()"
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
          <mat-icon class="text-[#0F6B50]">upload_file</mat-icon>
          <span class="text-sm font-semibold text-[#0F172A]">
            {{ store.selectedFile()?.name || 'Choose a contract file or drag and drop' }}
          </span>
          <span class="text-xs text-[#64748B]">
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
            class="inline-flex items-center gap-2 rounded-lg bg-[#0F6B50] hover:bg-[#0B533E] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <mat-icon>fact_check</mat-icon>
            <span>{{ store.analyzing() ? 'Analyzing contract...' : 'Analyze Contract' }}</span>
          </button>
        </div>

        @if (store.analysisStatus()) {
          <p
            class="mt-4 text-sm rounded-lg px-3 py-2"
            [class.bg-[#FEF2F2]]="store.analysisError()"
            [class.text-[#B91C1C]]="store.analysisError()"
            [class.bg-[#ECF7F3]]="!store.analysisError()"
            [class.text-[#0F6B50]]="!store.analysisError()"
          >
            {{ store.analysisStatus() }}
          </p>
        }
      </div>

      @if (store.activeContract(); as doc) {
        <!-- Contract details -->
        <div class="bg-white border border-[#E5E7EB] rounded-xl p-6">
          <div class="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <h2 class="text-lg font-bold text-[#0F172A]">Contract Details</h2>
            <p class="text-xs font-mono-num text-[#64748B]">
              {{ doc.id }} · {{ doc.filename }} · {{ doc.uploadDate }} · {{ doc.chunkCount }} chunks
            </p>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-sm border-collapse">
              <tbody class="divide-y divide-[#E5E7EB]">
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[#475569] w-52 align-top">Contract Type</td>
                  <td class="py-2.5 text-[#0F172A]">{{ doc.contractType }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[#475569] align-top">Parties Involved</td>
                  <td class="py-2.5 text-[#0F172A]">
                    {{ doc.partiesInvolved.length ? doc.partiesInvolved.join(', ') : 'Not specified' }}
                  </td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[#475569] align-top">Effective Date</td>
                  <td class="py-2.5 text-[#0F172A] font-mono-num">{{ doc.effectiveDate }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[#475569] align-top">Expiry Date</td>
                  <td class="py-2.5 text-[#0F172A] font-mono-num">{{ doc.expiryDate }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[#475569] align-top">Payment Terms</td>
                  <td class="py-2.5 text-[#0F172A]">{{ doc.paymentTerms }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[#475569] align-top">Renewal Clause</td>
                  <td class="py-2.5 text-[#0F172A]">{{ doc.renewalClause }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[#475569] align-top">Confidentiality</td>
                  <td class="py-2.5 text-[#0F172A]">{{ doc.confidentialityClause }}</td>
                </tr>
                <tr>
                  <td class="py-2.5 pr-4 font-semibold text-[#475569] align-top">Termination</td>
                  <td class="py-2.5 text-[#0F172A]">{{ doc.terminationClause }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          @if (doc.responsibilities.length > 0) {
            <div class="mt-5 pt-4 border-t border-[#E5E7EB]">
              <h3 class="text-sm font-semibold text-[#0F172A] mb-2">Responsibilities</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[#334155]">
                @for (item of doc.responsibilities; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
          }
        </div>

        <!-- Risk assessment -->
        <div class="bg-white border border-[#E5E7EB] rounded-xl p-6">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 class="text-lg font-bold text-[#0F172A]">Risk Assessment</h2>
            <span
              class="text-sm font-semibold font-mono-num"
              [class.text-[#B91C1C]]="doc.riskScore >= 60"
              [class.text-[#B45309]]="doc.riskScore >= 30 && doc.riskScore < 60"
              [class.text-[#15803D]]="doc.riskScore < 30"
            >
              Overall Score: {{ doc.riskScore }}/100 ({{ riskLabel(doc.riskScore) }})
            </span>
          </div>

          @if (doc.risks.length === 0) {
            <p class="text-sm text-[#15803D]">No significant risks detected in this contract.</p>
          } @else {
            <div class="divide-y divide-[#E5E7EB]">
              @for (risk of doc.risks; track risk.title) {
                <div class="py-4 first:pt-0 last:pb-0 flex flex-col gap-1.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="text-sm">
                      <span
                        class="font-semibold"
                        [class.text-[#B91C1C]]="risk.severity === 'High'"
                        [class.text-[#B45309]]="risk.severity === 'Medium'"
                        [class.text-[#15803D]]="risk.severity === 'Low'"
                      >
                        {{ risk.severity }}
                      </span>
                      <span class="text-[#94A3B8] mx-1.5" aria-hidden="true">·</span>
                      <span class="font-semibold text-[#0F172A]">{{ risk.title }}</span>
                      <span class="text-[#94A3B8] mx-1.5" aria-hidden="true">·</span>
                      <span class="text-[#64748B]">{{ risk.risk_type }}</span>
                    </div>
                    <span class="text-xs font-mono-num text-[#64748B]">
                      Confidence {{ risk.confidence_score }}%
                    </span>
                  </div>
                  <p class="text-sm text-[#334155]">{{ risk.explanation }}</p>
                </div>
              }
            </div>
          }
        </div>

        <!-- Executive summary -->
        <div class="bg-white border border-[#E5E7EB] rounded-xl p-6">
          <h2 class="text-lg font-bold text-[#0F172A] mb-2">Executive Summary</h2>
          <p class="text-sm text-[#334155] leading-relaxed">{{ doc.executiveSummary }}</p>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6 pt-5 border-t border-[#E5E7EB]">
            <div>
              <h3 class="text-sm font-semibold text-[#0F172A] mb-2">Key Obligations</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[#334155]">
                @for (item of doc.keyObligations; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
            <div>
              <h3 class="text-sm font-semibold text-[#0F172A] mb-2">Important Dates</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[#334155]">
                @for (item of doc.importantDates; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
            <div>
              <h3 class="text-sm font-semibold text-[#0F172A] mb-2">Important Clauses</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[#334155]">
                @for (item of doc.importantClauses; track item) {
                  <li>{{ item }}</li>
                }
              </ul>
            </div>
            <div>
              <h3 class="text-sm font-semibold text-[#0F172A] mb-2">Recommended Actions</h3>
              <ul class="list-disc pl-5 space-y-1 text-sm text-[#334155]">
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

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { FirebaseStore } from '../services/firebase-store';
import type { ContractRecord } from '../../types';

@Component({
  selector: 'app-history-panel',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bg-white border border-[#E5E7EB] rounded-xl p-6 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold text-[#0F172A]">Contract History</h2>
          <p class="text-sm text-[#475569]">All analyzed documents saved to your Firestore account.</p>
        </div>
        <button
          type="button"
          (click)="store.loadContracts()"
          class="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap shrink-0"
        >
          <mat-icon>refresh</mat-icon>
          <span>Refresh</span>
        </button>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <input
          type="search"
          [formControl]="searchControl"
          (input)="searchTerm.set(searchControl.value)"
          placeholder="Filter by filename or type..."
          class="flex-1 min-w-[220px] rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#0F172A]"
        />
        <div class="flex items-center gap-1 p-1 bg-[#F1F5F9] rounded-lg">
          @for (level of levels; track level) {
            <button
              type="button"
              (click)="riskFilter.set(level)"
              class="px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap shrink-0"
              [class.bg-white]="riskFilter() === level"
              [class.text-[#0F172A]]="riskFilter() === level"
              [class.shadow-xs]="riskFilter() === level"
              [class.text-[#475569]]="riskFilter() !== level"
            >
              {{ level }}
            </button>
          }
        </div>
      </div>

      @if (store.loadingContracts()) {
        <div class="space-y-2">
          <div class="h-10 rounded bg-[#F1F5F9] animate-pulse"></div>
          <div class="h-10 rounded bg-[#F1F5F9] animate-pulse"></div>
        </div>
      } @else if (filteredContracts().length === 0) {
        <p class="text-sm text-[#64748B] py-8 text-center">
          No matching contracts found. Upload a contract in Analyze Contract to get started.
        </p>
      } @else {
        <div class="overflow-x-auto">
          <table class="w-full text-sm border-collapse">
            <thead>
              <tr class="border-b border-[#E5E7EB] text-left text-xs font-semibold text-[#64748B]">
                <th class="py-2.5 pr-4">Filename</th>
                <th class="py-2.5 pr-4">Type</th>
                <th class="py-2.5 pr-4">Date</th>
                <th class="py-2.5 pr-4 text-right">Risk Score</th>
                <th class="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#E5E7EB]">
              @for (doc of filteredContracts(); track doc.id) {
                <tr class="hover:bg-[#FAFBFD]">
                  <td class="py-3 pr-4 font-medium text-[#0F172A]">{{ doc.filename }}</td>
                  <td class="py-3 pr-4 text-[#475569]">{{ doc.contractType }}</td>
                  <td class="py-3 pr-4 font-mono-num text-xs text-[#64748B]">{{ doc.uploadDate }}</td>
                  <td class="py-3 pr-4 text-right font-mono-num font-semibold"
                      [class.text-[#B91C1C]]="doc.riskScore >= 60"
                      [class.text-[#B45309]]="doc.riskScore >= 30 && doc.riskScore < 60"
                      [class.text-[#15803D]]="doc.riskScore < 30">
                    {{ doc.riskScore }}/100
                  </td>
                  <td class="py-3 text-right">
                    <div class="inline-flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        (click)="viewContract.emit(doc)"
                        class="text-[#0F172A] font-medium hover:text-[#0F6B50] cursor-pointer whitespace-nowrap"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        (click)="remove(doc)"
                        class="text-[#B91C1C] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class HistoryPanel {
  readonly store = inject(FirebaseStore);

  readonly viewContract = output<ContractRecord>();

  readonly levels: Array<'All' | 'High' | 'Medium' | 'Low'> = ['All', 'High', 'Medium', 'Low'];
  readonly searchControl = new FormControl('', { nonNullable: true });
  readonly searchTerm = signal('');
  readonly riskFilter = signal<'All' | 'High' | 'Medium' | 'Low'>('All');

  readonly filteredContracts = computed(() => {
    const q = this.searchTerm().trim().toLowerCase();
    const filter = this.riskFilter();

    return this.store.contracts().filter((doc) => {
      if (filter === 'High' && doc.riskScore < 60) return false;
      if (filter === 'Medium' && (doc.riskScore < 30 || doc.riskScore >= 60)) return false;
      if (filter === 'Low' && doc.riskScore >= 30) return false;
      if (!q) return true;
      return (
        doc.filename.toLowerCase().includes(q) ||
        doc.contractType.toLowerCase().includes(q) ||
        doc.id.toLowerCase().includes(q)
      );
    });
  });

  async remove(doc: ContractRecord): Promise<void> {
    await this.store.deleteContract(doc.id);
  }
}

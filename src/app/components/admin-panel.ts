import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FirebaseStore } from '../services/firebase-store';
import type { ContractRecord, UserProfile } from '../../types';

@Component({
  selector: 'app-admin-panel',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-lg font-bold text-[#0F172A]">Admin Overview</h2>
          <p class="text-sm text-[#475569]">Firestore user accounts and system-wide processing logs.</p>
        </div>
        <button
          type="button"
          (click)="load()"
          [disabled]="loading()"
          class="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap shrink-0"
        >
          <mat-icon>refresh</mat-icon>
          <span>{{ loading() ? 'Loading...' : 'Load Stats' }}</span>
        </button>
      </div>

      @if (!store.isAdmin()) {
        <div class="bg-white border border-[#E5E7EB] rounded-xl p-6 text-sm text-[#B91C1C]">
          Access denied. Admin role is required to view system-wide Firestore statistics.
        </div>
      } @else {
        @if (errorMessage()) {
          <p class="text-sm rounded-lg px-3 py-2 bg-[#FEF2F2] text-[#B91C1C]">{{ errorMessage() }}</p>
        }

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="bg-white border border-[#E5E7EB] rounded-xl p-5">
            <div class="text-xs font-medium text-[#64748B]">Registered Users</div>
            <div class="text-2xl font-bold font-mono-num text-[#0F172A] mt-1">{{ totalUsers() }}</div>
          </div>
          <div class="bg-white border border-[#E5E7EB] rounded-xl p-5">
            <div class="text-xs font-medium text-[#64748B]">Processed Contracts</div>
            <div class="text-2xl font-bold font-mono-num text-[#0F172A] mt-1">{{ totalContracts() }}</div>
          </div>
        </div>

        @if (users().length > 0) {
          <div class="bg-white border border-[#E5E7EB] rounded-xl p-6">
            <h3 class="text-base font-bold text-[#0F172A] mb-3">Registered Users</h3>
            <div class="divide-y divide-[#E5E7EB]">
              @for (u of users(); track u.uid) {
                <div class="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <span class="font-medium text-[#0F172A]">{{ u.displayName }}</span>
                    @if (u.email) {
                      <span class="text-[#94A3B8] mx-1.5" aria-hidden="true">·</span>
                      <span class="text-[#475569]">{{ u.email }}</span>
                    }
                  </div>
                  <span class="text-xs font-mono-num text-[#64748B]">{{ u.role }}</span>
                </div>
              }
            </div>
          </div>
        }

        @if (contracts().length > 0) {
          <div class="bg-white border border-[#E5E7EB] rounded-xl p-6">
            <h3 class="text-base font-bold text-[#0F172A] mb-3">Processing Log</h3>
            <div class="divide-y divide-[#E5E7EB]">
              @for (c of contracts(); track c.id) {
                <div class="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <span class="font-medium text-[#0F172A]">{{ c.filename }}</span>
                    <span class="text-[#94A3B8] mx-1.5" aria-hidden="true">·</span>
                    <span class="text-[#64748B]">{{ c.uploadedBy }}</span>
                  </div>
                  <span class="text-xs font-mono-num text-[#64748B]">
                    {{ c.uploadDate }} · Risk {{ c.riskScore }}/100
                  </span>
                </div>
              }
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class AdminPanel {
  readonly store = inject(FirebaseStore);

  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly totalUsers = signal(0);
  readonly totalContracts = signal(0);
  readonly users = signal<UserProfile[]>([]);
  readonly contracts = signal<ContractRecord[]>([]);

  async load(): Promise<void> {
    if (!this.store.isAdmin()) return;
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const stats = await this.store.loadAdminStats();
      this.totalUsers.set(stats.totalUsers);
      this.totalContracts.set(stats.totalContracts);
      this.users.set(stats.users);
      this.contracts.set(stats.contracts);
    } catch (err) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Unable to load admin stats.');
    } finally {
      this.loading.set(false);
    }
  }
}

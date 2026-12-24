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
          <h2 class="text-lg font-bold text-[var(--text-primary)]">Admin Overview</h2>
          <p class="text-sm text-[var(--text-secondary)]">Firestore user accounts and system-wide processing logs.</p>
        </div>
        <button
          type="button"
          (click)="load()"
          [disabled]="loading()"
          class="theme-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
        >
          <mat-icon>refresh</mat-icon>
          <span>{{ loading() ? 'Loading...' : 'Load Stats' }}</span>
        </button>
      </div>

      @if (!store.isAdmin()) {
        <div class="theme-card p-6 text-sm text-[var(--risk-high)]">
          Access denied. Admin role is required to view system-wide Firestore statistics.
        </div>
      } @else {
        @if (errorMessage()) {
          <p class="text-sm rounded-lg px-3 py-2 bg-[var(--risk-high-soft)] text-[var(--risk-high)]">{{ errorMessage() }}</p>
        }

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div class="theme-card p-5">
            <div class="text-xs font-medium text-[var(--text-muted)]">Registered Users</div>
            <div class="text-2xl font-bold font-mono-num text-[var(--text-primary)] mt-1">{{ totalUsers() }}</div>
          </div>
          <div class="theme-card p-5">
            <div class="text-xs font-medium text-[var(--text-muted)]">Processed Contracts</div>
            <div class="text-2xl font-bold font-mono-num text-[var(--text-primary)] mt-1">{{ totalContracts() }}</div>
          </div>
        </div>

        @if (users().length > 0) {
          <div class="theme-card p-6">
            <h3 class="text-base font-bold text-[var(--text-primary)] mb-3">Registered Users</h3>
            <div class="divide-y divide-[var(--border)]">
              @for (u of users(); track u.uid) {
                <div class="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <span class="font-medium text-[var(--text-primary)]">{{ u.displayName }}</span>
                    @if (u.email) {
                      <span class="text-[var(--divider-dot)] mx-1.5" aria-hidden="true">·</span>
                      <span class="text-[var(--text-secondary)]">{{ u.email }}</span>
                    }
                  </div>
                  <span class="text-xs font-mono-num text-[var(--text-muted)]">{{ u.role }}</span>
                </div>
              }
            </div>
          </div>
        }

        @if (contracts().length > 0) {
          <div class="theme-card p-6">
            <h3 class="text-base font-bold text-[var(--text-primary)] mb-3">Processing Log</h3>
            <div class="divide-y divide-[var(--border)]">
              @for (c of contracts(); track c.id) {
                <div class="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <span class="font-medium text-[var(--text-primary)]">{{ c.filename }}</span>
                    <span class="text-[var(--divider-dot)] mx-1.5" aria-hidden="true">·</span>
                    <span class="text-[var(--text-muted)]">{{ c.uploadedBy }}</span>
                  </div>
                  <span class="text-xs font-mono-num text-[var(--text-muted)]">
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

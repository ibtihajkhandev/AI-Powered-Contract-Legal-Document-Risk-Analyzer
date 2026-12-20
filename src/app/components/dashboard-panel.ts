import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FirebaseStore } from '../services/firebase-store';

@Component({
  selector: 'app-dashboard-panel',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="space-y-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-lg font-bold text-[#0F172A]">Insights Dashboard</h2>
          <p class="text-sm text-[#475569]">Live metrics aggregated from your Firestore contracts.</p>
        </div>
        <button
          type="button"
          (click)="refresh()"
          class="inline-flex items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap shrink-0"
        >
          <mat-icon>refresh</mat-icon>
          <span>Refresh</span>
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <div class="text-xs font-medium text-[#64748B]">Contracts Analyzed</div>
          <div class="text-2xl font-bold font-mono-num text-[#0F172A] mt-1">{{ totalContracts() }}</div>
        </div>
        <div class="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <div class="text-xs font-medium text-[#64748B]">Average Risk Score</div>
          <div class="text-2xl font-bold font-mono-num text-[#0F172A] mt-1">{{ avgRisk() }}/100</div>
        </div>
        <div class="bg-white border border-[#E5E7EB] rounded-xl p-5">
          <div class="text-xs font-medium text-[#64748B]">High-Risk Contracts</div>
          <div class="text-2xl font-bold font-mono-num text-[#B91C1C] mt-1">{{ highRiskCount() }}</div>
        </div>
      </div>

      <div class="bg-white border border-[#E5E7EB] rounded-xl p-6">
        <h3 class="text-base font-bold text-[#0F172A] mb-4">Frequently Detected Risk Types</h3>
        @if (topRisks().length === 0) {
          <p class="text-sm text-[#64748B]">
            No risk patterns yet. Analyze a contract to see aggregate risk trends here.
          </p>
        } @else {
          <div class="space-y-4">
            @for (item of topRisks(); track item.type) {
              <div class="space-y-1.5">
                <div class="flex items-center justify-between text-sm">
                  <span class="font-medium text-[#0F172A]">{{ item.type }}</span>
                  <span class="font-mono-num text-[#475569]">{{ item.count }}</span>
                </div>
                <div class="h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div
                    class="h-full bg-[#0F6B50] rounded-full"
                    [style.width.%]="item.pct"
                  ></div>
                </div>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class DashboardPanel {
  readonly store = inject(FirebaseStore);

  readonly totalContracts = computed(() => this.store.contracts().length);

  readonly avgRisk = computed(() => {
    const list = this.store.contracts();
    if (!list.length) return 0;
    const sum = list.reduce((acc, doc) => acc + (Number(doc.riskScore) || 0), 0);
    return Math.round((sum / list.length) * 10) / 10;
  });

  readonly highRiskCount = computed(
    () => this.store.contracts().filter((doc) => doc.riskScore >= 60).length
  );

  readonly topRisks = computed(() => {
    const counts = new Map<string, number>();
    for (const doc of this.store.contracts()) {
      for (const risk of doc.risks ?? []) {
        const key = risk.risk_type || 'Unknown';
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries())
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
    const max = sorted[0]?.count || 1;
    return sorted.map((item) => ({
      ...item,
      pct: Math.max(8, Math.round((item.count / max) * 100)),
    }));
  });

  refresh(): void {
    void this.store.loadContracts();
  }
}

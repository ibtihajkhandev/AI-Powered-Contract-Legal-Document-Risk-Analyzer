import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { FirebaseStore } from './services/firebase-store';
import { AnalyzePanel } from './components/analyze-panel';
import { SearchPanel } from './components/search-panel';
import { DashboardPanel } from './components/dashboard-panel';
import { HistoryPanel } from './components/history-panel';
import { ReportsPanel } from './components/reports-panel';
import { AdminPanel } from './components/admin-panel';
import type { ContractRecord } from '../types';

type ViewKey =
  | 'analyze'
  | 'search'
  | 'dashboard'
  | 'history'
  | 'reports'
  | 'admin';

interface NavItem {
  key: ViewKey;
  label: string;
  icon: string;
  adminOnly?: boolean;
}

@Component({
  selector: 'app-root',
  imports: [
    MatIconModule,
    AnalyzePanel,
    SearchPanel,
    DashboardPanel,
    HistoryPanel,
    ReportsPanel,
    AdminPanel,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!store.authReady()) {
      <div class="min-h-screen flex items-center justify-center bg-[#F7F8FA] text-sm text-[#475569]">
        Loading workspace...
      </div>
    } @else if (!store.isAuthenticated()) {
      <!-- Sign-in screen -->
      <div class="min-h-screen bg-[#F7F8FA] flex flex-col">
        <header class="border-b border-[#E5E7EB] bg-white px-6 py-4 flex items-center justify-between gap-8">
          <span class="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0" style="font-family: var(--font-display)">
            Contract Risk Analyzer
          </span>
          <button
            type="button"
            (click)="signIn()"
            [disabled]="store.signingIn()"
            class="inline-flex items-center gap-2 rounded-lg bg-[#0F6B50] hover:bg-[#0B533E] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-4 py-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <mat-icon>login</mat-icon>
            <span>{{ store.signingIn() ? 'Signing in...' : 'Sign in' }}</span>
          </button>
        </header>

        <main class="flex-1 flex items-center justify-center px-6 py-16">
          <div class="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div class="lg:col-span-7 space-y-4">
              <p class="text-xs font-medium text-[#0F6B50]">Personal Legal Document Workspace</p>
              <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] leading-tight">
                Analyze contracts and identify risks in seconds
              </h1>
              <p class="text-base text-[#475569] max-w-xl leading-relaxed">
                Upload PDF, DOCX, or TXT agreements to extract clauses, score risks, search terms with semantic RAG, and export PDF or DOCX reports.
              </p>
              <div class="flex flex-wrap items-center gap-3 text-sm text-[#64748B] pt-2">
                <span>Contract analysis</span>
                <span aria-hidden="true">·</span>
                <span>Risk scoring</span>
                <span aria-hidden="true">·</span>
                <span>Semantic search</span>
                <span aria-hidden="true">·</span>
                <span>PDF &amp; DOCX export</span>
              </div>
            </div>

            <div class="lg:col-span-5 bg-white border border-[#E5E7EB] rounded-xl p-7 space-y-5">
              <div>
                <h2 class="text-xl font-bold text-[#0F172A]">Sign in to continue</h2>
                <p class="text-sm text-[#475569] mt-1">
                  Choose your access level and sign in with your Google account via Firebase Authentication.
                </p>
              </div>

              <!-- Two access options: User Access & Admin Access -->
              <div class="space-y-2">
                <span class="text-xs font-semibold text-[#475569]">Access Option</span>
                <div class="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                  <button
                    type="button"
                    (click)="loginMode.set('user')"
                    class="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
                    [class.bg-white]="loginMode() === 'user'"
                    [class.text-[#0F172A]]="loginMode() === 'user'"
                    [class.shadow-xs]="loginMode() === 'user'"
                    [class.text-[#475569]]="loginMode() !== 'user'"
                  >
                    <mat-icon>person</mat-icon>
                    <span>User Access</span>
                  </button>
                  <button
                    type="button"
                    (click)="loginMode.set('admin')"
                    class="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
                    [class.bg-white]="loginMode() === 'admin'"
                    [class.text-[#0F172A]]="loginMode() === 'admin'"
                    [class.shadow-xs]="loginMode() === 'admin'"
                    [class.text-[#475569]]="loginMode() !== 'admin'"
                  >
                    <mat-icon>admin_panel_settings</mat-icon>
                    <span>Admin Access</span>
                  </button>
                </div>
                <p class="text-xs text-[#64748B]">
                  @if (loginMode() === 'admin') {
                    Full access including the Admin Panel (verified admin account required).
                  } @else {
                    Standard access to upload contracts, search clauses, view dashboard, history, and export reports.
                  }
                </p>
              </div>

              <button
                type="button"
                (click)="signIn()"
                [disabled]="store.signingIn()"
                class="w-full inline-flex items-center justify-center gap-2.5 rounded-lg bg-[#0F6B50] hover:bg-[#0B533E] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-4 py-3 cursor-pointer"
              >
                <mat-icon>account_circle</mat-icon>
                <span>
                  @if (store.signingIn()) {
                    Opening Google Sign-In...
                  } @else {
                    {{ loginMode() === 'admin' ? 'Sign in with Admin Access' : 'Sign in with User Access' }}
                  }
                </span>
              </button>

              @if (store.authError()) {
                <div class="text-xs rounded-lg px-3 py-2.5 bg-[#FEF2F2] text-[#B91C1C] space-y-1.5">
                  <p>{{ store.authError() }}</p>
                  <a
                    href="./"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1 font-semibold underline hover:opacity-80"
                  >
                    <span>Open app in a new tab</span>
                    <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">open_in_new</mat-icon>
                  </a>
                </div>
              }
            </div>
          </div>
        </main>
      </div>
    } @else {
      <!-- Authenticated Workspace -->
      <div class="min-h-screen bg-[#F7F8FA] flex flex-col lg:flex-row">
        <!-- Sidebar -->
        <aside class="lg:w-64 lg:shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-[#E5E7EB] flex flex-col">
          <div class="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between gap-2">
            <span class="text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0" style="font-family: var(--font-display)">
              Contract Risk Analyzer
            </span>
          </div>

          <nav class="p-3 flex lg:flex-col gap-1 overflow-x-auto" aria-label="Workspace navigation">
            @for (item of visibleNavItems(); track item.key) {
              <button
                type="button"
                (click)="activeView.set(item.key)"
                class="inline-flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer text-left"
                [class.bg-[#ECF7F3]]="activeView() === item.key"
                [class.text-[#0F6B50]]="activeView() === item.key"
                [class.text-[#475569]]="activeView() !== item.key"
                [class.hover:bg-[#F1F5F9]]="activeView() !== item.key"
              >
                <mat-icon>{{ item.icon }}</mat-icon>
                <span>{{ item.label }}</span>
              </button>
            }
          </nav>

          <div class="hidden lg:flex mt-auto p-4 border-t border-[#E5E7EB] flex-col gap-3">
            <div class="min-w-0">
              <div class="text-sm font-semibold text-[#0F172A] truncate">
                {{ store.profile()?.displayName || store.user()?.displayName || 'Account' }}
              </div>
              <div class="text-xs text-[#64748B] truncate">
                {{ store.user()?.email }}
              </div>
              <div class="text-xs text-[#0F6B50] font-medium mt-0.5">
                {{ store.showingAdminAccess() ? 'Admin Access' : 'User Access' }}
              </div>
            </div>

            @if (store.isAdmin()) {
              <div class="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] rounded-lg">
                <button
                  type="button"
                  (click)="switchAccessMode('user')"
                  class="px-2 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
                  [class.bg-white]="store.accessMode() === 'user'"
                  [class.text-[#0F172A]]="store.accessMode() === 'user'"
                  [class.shadow-xs]="store.accessMode() === 'user'"
                  [class.text-[#475569]]="store.accessMode() !== 'user'"
                >
                  User
                </button>
                <button
                  type="button"
                  (click)="switchAccessMode('admin')"
                  class="px-2 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
                  [class.bg-white]="store.accessMode() === 'admin'"
                  [class.text-[#0F172A]]="store.accessMode() === 'admin'"
                  [class.shadow-xs]="store.accessMode() === 'admin'"
                  [class.text-[#475569]]="store.accessMode() !== 'admin'"
                >
                  Admin
                </button>
              </div>
            }

            <button
              type="button"
              (click)="signOut()"
              class="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D1D5DB] bg-white hover:bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A] cursor-pointer whitespace-nowrap"
            >
              <mat-icon>logout</mat-icon>
              <span>Sign out</span>
            </button>
          </div>
        </aside>

        <!-- Main content -->
        <div class="flex-1 min-w-0 flex flex-col">
          <header class="bg-white border-b border-[#E5E7EB] px-6 py-4 flex items-center justify-between gap-4">
            <h1 class="text-lg font-bold text-[#0F172A] truncate">
              {{ activeTitle() }}
            </h1>

            <div class="flex items-center gap-3 shrink-0">
              <button
                type="button"
                (click)="signOut()"
                class="lg:hidden inline-flex items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A] cursor-pointer whitespace-nowrap"
              >
                <mat-icon>logout</mat-icon>
                <span>Sign out</span>
              </button>
            </div>
          </header>

          @if (store.authError()) {
            <div class="px-5 sm:px-7 pt-5 max-w-[1200px] w-full mx-auto">
              <p class="text-sm rounded-lg px-4 py-2.5 bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]">
                {{ store.authError() }}
              </p>
            </div>
          }

          <main class="flex-1 p-5 sm:p-7 max-w-[1200px] w-full mx-auto">
            @switch (activeView()) {
              @case ('analyze') {
                <app-analyze-panel />
              }
              @case ('search') {
                <app-search-panel />
              }
              @case ('dashboard') {
                <app-dashboard-panel />
              }
              @case ('history') {
                <app-history-panel
                  (viewContract)="openContract($event)"
                />
              }
              @case ('reports') {
                <app-reports-panel />
              }
              @case ('admin') {
                <app-admin-panel />
              }
            }
          </main>
        </div>
      </div>
    }
  `,
})
export class App {
  readonly store = inject(FirebaseStore);

  private readonly navItems: NavItem[] = [
    { key: 'analyze', label: 'Analyze Contract', icon: 'description' },
    { key: 'search', label: 'Ask Document', icon: 'search' },
    { key: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { key: 'history', label: 'History', icon: 'history' },
    { key: 'reports', label: 'Reports', icon: 'download' },
    { key: 'admin', label: 'Admin Panel', icon: 'admin_panel_settings', adminOnly: true },
  ];

  readonly loginMode = signal<'user' | 'admin'>('user');
  readonly activeView = signal<ViewKey>('analyze');

  readonly visibleNavItems = computed(() =>
    this.navItems.filter((item) => !item.adminOnly || this.store.showingAdminAccess())
  );

  readonly activeTitle = computed(() => {
    const match = this.navItems.find((item) => item.key === this.activeView());
    return match?.label ?? 'Contract Risk Analyzer';
  });

  async signIn(): Promise<void> {
    try {
      await this.store.signInWithGoogle(this.loginMode());
      if (this.loginMode() === 'admin' && this.store.isAdmin()) {
        this.activeView.set('admin');
      } else {
        this.activeView.set('analyze');
      }
    } catch {
      // authError signal already captures the error message
    }
  }

  switchAccessMode(mode: 'user' | 'admin'): void {
    this.store.accessMode.set(mode);
    if (mode === 'user' && this.activeView() === 'admin') {
      this.activeView.set('analyze');
    } else if (mode === 'admin') {
      this.activeView.set('admin');
    }
  }

  async signOut(): Promise<void> {
    await this.store.signOutUser();
    this.activeView.set('analyze');
  }

  openContract(contract: ContractRecord): void {
    this.store.setActiveContract(contract);
    this.activeView.set('analyze');
  }
}

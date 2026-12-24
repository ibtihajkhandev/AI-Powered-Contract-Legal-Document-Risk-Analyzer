import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { FirebaseStore } from './services/firebase-store';
import { Theme } from './services/theme';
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

type AuthFormMode = 'signin' | 'signup' | 'reset';

interface NavItem {
  key: ViewKey;
  label: string;
  icon: string;
  adminOnly?: boolean;
}

@Component({
  selector: 'app-root',
  imports: [
    ReactiveFormsModule,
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
      <div class="min-h-screen flex items-center justify-center bg-[var(--canvas)] text-sm text-[var(--text-secondary)]">
        Loading workspace...
      </div>
    } @else if (!store.isAuthenticated()) {
      <!-- Sign-in screen -->
      <div class="min-h-screen bg-[var(--canvas)] flex flex-col">
        <header class="border-b border-[var(--border)] bg-[var(--surface)] px-6 py-4 flex items-center justify-between gap-4">
          <span class="text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0" style="font-family: var(--font-display)">
            Contract Risk Analyzer
          </span>

          <div class="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              (click)="theme.toggle()"
              [attr.aria-label]="theme.isDark() ? 'Switch to light theme' : 'Switch to dark theme'"
              class="theme-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <mat-icon>{{ theme.isDark() ? 'light_mode' : 'dark_mode' }}</mat-icon>
              <span class="hidden sm:inline">{{ theme.isDark() ? 'Light' : 'Dark' }}</span>
            </button>

            <button
              type="button"
              (click)="signInWithGoogle()"
              [disabled]="store.signingIn()"
              class="inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-4 py-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <mat-icon>login</mat-icon>
              <span>{{ store.signingIn() ? 'Please wait...' : 'Google Sign in' }}</span>
            </button>
          </div>
        </header>

        <main class="flex-1 flex items-center justify-center px-6 py-12 sm:py-16">
          <div class="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div class="lg:col-span-6 space-y-4">
              <p class="text-xs font-semibold tracking-wide uppercase text-[var(--accent-text)]">
                Personal Legal Document Workspace
              </p>
              <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)] leading-tight">
                Analyze contracts and identify risks in seconds
              </h1>
              <p class="text-base text-[var(--text-secondary)] max-w-xl leading-relaxed">
                Upload PDF, DOCX, or TXT agreements to extract clauses, score risks, search terms with semantic RAG, and export PDF or DOCX reports.
              </p>
              <div class="flex flex-wrap items-center gap-3 text-sm text-[var(--text-muted)] pt-2">
                <span>Contract analysis</span>
                <span aria-hidden="true">·</span>
                <span>Risk scoring</span>
                <span aria-hidden="true">·</span>
                <span>Semantic search</span>
                <span aria-hidden="true">·</span>
                <span>PDF &amp; DOCX export</span>
              </div>
            </div>

            <div class="lg:col-span-6 theme-card p-6 sm:p-7 space-y-5">
              <div>
                <h2 class="text-xl font-bold text-[var(--text-primary)]">
                  @switch (authMode()) {
                    @case ('signup') { Create your account }
                    @case ('reset') { Reset your password }
                    @default { Sign in to continue }
                  }
                </h2>
                <p class="text-sm text-[var(--text-secondary)] mt-1">
                  @switch (authMode()) {
                    @case ('signup') {
                      Register with email and password, or continue with Google.
                    }
                    @case ('reset') {
                      Enter your registered email and we will send a password reset link.
                    }
                    @default {
                      Sign in with email &amp; password or your Google account.
                    }
                  }
                </p>
              </div>

              <!-- Two access options: User Access & Admin Access -->
              @if (authMode() !== 'reset') {
                <div class="space-y-2">
                  <span class="text-xs font-semibold text-[var(--text-secondary)]">Access Option</span>
                  <div class="grid grid-cols-2 gap-1 p-1 bg-[var(--surface-subtle)] rounded-lg">
                    <button
                      type="button"
                      (click)="loginMode.set('user')"
                      class="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
                      [class.theme-segment-active]="loginMode() === 'user'"
                      [class.theme-segment-idle]="loginMode() !== 'user'"
                    >
                      <mat-icon>person</mat-icon>
                      <span>User Access</span>
                    </button>
                    <button
                      type="button"
                      (click)="loginMode.set('admin')"
                      class="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
                      [class.theme-segment-active]="loginMode() === 'admin'"
                      [class.theme-segment-idle]="loginMode() !== 'admin'"
                    >
                      <mat-icon>admin_panel_settings</mat-icon>
                      <span>Admin Access</span>
                    </button>
                  </div>
                  <p class="text-xs text-[var(--text-muted)]">
                    @if (loginMode() === 'admin') {
                      Full access including the Admin Panel (verified admin account required).
                    } @else {
                      Standard access to upload contracts, search clauses, view dashboard, history, and export reports.
                    }
                  </p>
                </div>
              }

              @switch (authMode()) {
                @case ('reset') {
                  <form [formGroup]="resetForm" (ngSubmit)="submitReset()" class="space-y-4">
                    <label class="flex flex-col gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                      <span>Email address</span>
                      <input
                        type="email"
                        formControlName="email"
                        autocomplete="email"
                        placeholder="you@example.com"
                        class="theme-input px-3 py-2.5 text-sm w-full"
                      />
                    </label>

                    <button
                      type="submit"
                      [disabled]="store.signingIn()"
                      class="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-4 py-2.5 cursor-pointer"
                    >
                      <mat-icon>mail</mat-icon>
                      <span>{{ store.signingIn() ? 'Sending link...' : 'Send Reset Link' }}</span>
                    </button>

                    <div class="text-center pt-1">
                      <button
                        type="button"
                        (click)="switchAuthMode('signin')"
                        class="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                      >
                        <mat-icon class="!text-[16px] !w-[16px] !h-[16px]">arrow_back</mat-icon>
                        <span>Back to sign in</span>
                      </button>
                    </div>
                  </form>
                }
                @case ('signup') {
                  <form [formGroup]="signupForm" (ngSubmit)="submitSignup()" class="space-y-3.5">
                    <label class="flex flex-col gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                      <span>Full name</span>
                      <input
                        type="text"
                        formControlName="name"
                        autocomplete="name"
                        placeholder="Your name"
                        class="theme-input px-3 py-2.5 text-sm w-full"
                      />
                    </label>

                    <label class="flex flex-col gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                      <span>Email address</span>
                      <input
                        type="email"
                        formControlName="email"
                        autocomplete="email"
                        placeholder="you@example.com"
                        class="theme-input px-3 py-2.5 text-sm w-full"
                      />
                    </label>

                    <label class="flex flex-col gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                      <span>Password</span>
                      <div class="relative">
                        <input
                          [type]="showPassword() ? 'text' : 'password'"
                          formControlName="password"
                          autocomplete="new-password"
                          placeholder="At least 6 characters"
                          class="theme-input px-3 py-2.5 pr-10 text-sm w-full"
                        />
                        <button
                          type="button"
                          (click)="showPassword.set(!showPassword())"
                          [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                          class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <mat-icon>{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
                        </button>
                      </div>
                    </label>

                    <button
                      type="submit"
                      [disabled]="store.signingIn()"
                      class="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-4 py-2.5 cursor-pointer"
                    >
                      <mat-icon>person_add</mat-icon>
                      <span>{{ store.signingIn() ? 'Creating account...' : 'Create Account' }}</span>
                    </button>
                  </form>

                  <div class="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                    <div class="flex-1 h-px bg-[var(--border)]"></div>
                    <span>or</span>
                    <div class="flex-1 h-px bg-[var(--border)]"></div>
                  </div>

                  <button
                    type="button"
                    (click)="signInWithGoogle()"
                    [disabled]="store.signingIn()"
                    class="w-full theme-btn-secondary inline-flex items-center justify-center gap-2 rounded-lg disabled:opacity-60 disabled:cursor-not-allowed text-sm font-semibold px-4 py-2.5 cursor-pointer"
                  >
                    <mat-icon>account_circle</mat-icon>
                    <span>Continue with Google</span>
                  </button>

                  <p class="text-center text-xs text-[var(--text-secondary)]">
                    Already have an account?
                    <button
                      type="button"
                      (click)="switchAuthMode('signin')"
                      class="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer ml-1"
                    >
                      Sign in
                    </button>
                  </p>
                }
                @default {
                  <form [formGroup]="signinForm" (ngSubmit)="submitSignin()" class="space-y-3.5">
                    <label class="flex flex-col gap-1.5 text-sm font-medium text-[var(--text-primary)]">
                      <span>Email address</span>
                      <input
                        type="email"
                        formControlName="email"
                        autocomplete="email"
                        placeholder="you@example.com"
                        class="theme-input px-3 py-2.5 text-sm w-full"
                      />
                    </label>

                    <div class="flex flex-col gap-1.5">
                      <div class="flex items-center justify-between gap-2">
                        <label for="signin-password" class="text-sm font-medium text-[var(--text-primary)]">
                          Password
                        </label>
                        <button
                          type="button"
                          (click)="switchAuthMode('reset')"
                          class="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div class="relative">
                        <input
                          id="signin-password"
                          [type]="showPassword() ? 'text' : 'password'"
                          formControlName="password"
                          autocomplete="current-password"
                          placeholder="Enter your password"
                          class="theme-input px-3 py-2.5 pr-10 text-sm w-full"
                        />
                        <button
                          type="button"
                          (click)="showPassword.set(!showPassword())"
                          [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                          class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <mat-icon>{{ showPassword() ? 'visibility_off' : 'visibility' }}</mat-icon>
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      [disabled]="store.signingIn()"
                      class="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-4 py-2.5 cursor-pointer"
                    >
                      <mat-icon>login</mat-icon>
                      <span>
                        @if (store.signingIn()) {
                          Signing in...
                        } @else {
                          {{ loginMode() === 'admin' ? 'Sign in with Admin Access' : 'Sign in with User Access' }}
                        }
                      </span>
                    </button>
                  </form>

                  <div class="flex items-center gap-3 text-xs text-[var(--text-muted)]">
                    <div class="flex-1 h-px bg-[var(--border)]"></div>
                    <span>or</span>
                    <div class="flex-1 h-px bg-[var(--border)]"></div>
                  </div>

                  <button
                    type="button"
                    (click)="signInWithGoogle()"
                    [disabled]="store.signingIn()"
                    class="w-full theme-btn-secondary inline-flex items-center justify-center gap-2 rounded-lg disabled:opacity-60 disabled:cursor-not-allowed text-sm font-semibold px-4 py-2.5 cursor-pointer"
                  >
                    <mat-icon>account_circle</mat-icon>
                    <span>Continue with Google</span>
                  </button>

                  <p class="text-center text-xs text-[var(--text-secondary)]">
                    New here?
                    <button
                      type="button"
                      (click)="switchAuthMode('signup')"
                      class="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer ml-1"
                    >
                      Create an account
                    </button>
                  </p>
                }
              }

              @if (store.authNotice()) {
                <div class="text-xs rounded-lg px-3 py-2.5 bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-start gap-2">
                  <mat-icon class="!text-[16px] !w-[16px] !h-[16px] mt-0.5">check_circle</mat-icon>
                  <p>{{ store.authNotice() }}</p>
                </div>
              }

              @if (store.authError()) {
                <div class="text-xs rounded-lg px-3 py-2.5 bg-[var(--risk-high-soft)] text-[var(--risk-high)] space-y-1.5">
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
      <div class="min-h-screen bg-[var(--canvas)] flex flex-col lg:flex-row">
        <!-- Sidebar -->
        <aside class="lg:w-64 lg:shrink-0 bg-[var(--surface)] border-b lg:border-b-0 lg:border-r border-[var(--border)] flex flex-col">
          <div class="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-2">
            <span class="text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0" style="font-family: var(--font-display)">
              Contract Risk Analyzer
            </span>
          </div>

          <nav class="p-3 flex lg:flex-col gap-1 overflow-x-auto" aria-label="Workspace navigation">
            @for (item of visibleNavItems(); track item.key) {
              <button
                type="button"
                (click)="activeView.set(item.key)"
                class="inline-flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer text-left"
                [class.nav-item-active]="activeView() === item.key"
                [class.nav-item-idle]="activeView() !== item.key"
              >
                <mat-icon>{{ item.icon }}</mat-icon>
                <span>{{ item.label }}</span>
              </button>
            }
          </nav>

          <div class="hidden lg:flex mt-auto p-4 border-t border-[var(--border)] flex-col gap-3">
            <div class="min-w-0">
              <div class="text-sm font-semibold text-[var(--text-primary)] truncate">
                {{ store.profile()?.displayName || store.user()?.displayName || 'Account' }}
              </div>
              <div class="text-xs text-[var(--text-muted)] truncate">
                {{ store.user()?.email }}
              </div>
              <div class="text-xs text-[var(--accent-text)] font-medium mt-0.5">
                {{ store.showingAdminAccess() ? 'Admin Access' : 'User Access' }}
              </div>
            </div>

            @if (store.isAdmin()) {
              <div class="grid grid-cols-2 gap-1 p-1 bg-[var(--surface-subtle)] rounded-lg">
                <button
                  type="button"
                  (click)="switchAccessMode('user')"
                  class="px-2 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
                  [class.theme-segment-active]="store.accessMode() === 'user'"
                  [class.theme-segment-idle]="store.accessMode() !== 'user'"
                >
                  User
                </button>
                <button
                  type="button"
                  (click)="switchAccessMode('admin')"
                  class="px-2 py-1 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap"
                  [class.theme-segment-active]="store.accessMode() === 'admin'"
                  [class.theme-segment-idle]="store.accessMode() !== 'admin'"
                >
                  Admin
                </button>
              </div>
            }

            <button
              type="button"
              (click)="signOut()"
              class="theme-btn-secondary inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <mat-icon>logout</mat-icon>
              <span>Sign out</span>
            </button>
          </div>
        </aside>

        <!-- Main content -->
        <div class="flex-1 min-w-0 flex flex-col">
          <header class="bg-[var(--surface)] border-b border-[var(--border)] px-6 py-4 flex items-center justify-between gap-4">
            <h1 class="text-lg font-bold text-[var(--text-primary)] truncate">
              {{ activeTitle() }}
            </h1>

            <div class="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                (click)="theme.toggle()"
                [attr.aria-label]="theme.isDark() ? 'Switch to light theme' : 'Switch to dark theme'"
                class="theme-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                <mat-icon>{{ theme.isDark() ? 'light_mode' : 'dark_mode' }}</mat-icon>
                <span class="hidden sm:inline">{{ theme.isDark() ? 'Light mode' : 'Dark mode' }}</span>
              </button>

              <button
                type="button"
                (click)="signOut()"
                class="lg:hidden theme-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                <mat-icon>logout</mat-icon>
                <span>Sign out</span>
              </button>
            </div>
          </header>

          @if (store.needsEmailVerification()) {
            <div class="px-5 sm:px-7 pt-5 max-w-[1200px] w-full mx-auto">
              <div class="text-sm rounded-lg px-4 py-3 bg-[var(--risk-med-soft)] border border-[var(--risk-med-border)] text-[var(--risk-med-text)] flex flex-wrap items-center justify-between gap-3">
                <span>
                  Please verify your email address (check inbox/spam) to save contracts to cloud Firestore.
                </span>
                <div class="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    (click)="store.resendVerificationEmail()"
                    [disabled]="store.verificationSending()"
                    class="theme-btn-secondary inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">mail</mat-icon>
                    <span>{{ store.verificationSending() ? 'Sending...' : 'Resend link' }}</span>
                  </button>
                  <button
                    type="button"
                    (click)="store.refreshVerificationStatus()"
                    class="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white px-2.5 py-1 text-xs font-semibold cursor-pointer"
                  >
                    <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">refresh</mat-icon>
                    <span>I verified</span>
                  </button>
                </div>
              </div>
            </div>
          }

          @if (store.authNotice()) {
            <div class="px-5 sm:px-7 pt-5 max-w-[1200px] w-full mx-auto">
              <p class="text-sm rounded-lg px-4 py-2.5 alert-accent">
                {{ store.authNotice() }}
              </p>
            </div>
          }

          @if (store.authError()) {
            <div class="px-5 sm:px-7 pt-5 max-w-[1200px] w-full mx-auto">
              <p class="text-sm rounded-lg px-4 py-2.5 bg-[var(--risk-med-soft)] border border-[var(--risk-med-border)] text-[var(--risk-med-text)]">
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
  readonly theme = inject(Theme);

  private readonly navItems: NavItem[] = [
    { key: 'analyze', label: 'Analyze Contract', icon: 'description' },
    { key: 'search', label: 'Ask Document', icon: 'search' },
    { key: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { key: 'history', label: 'History', icon: 'history' },
    { key: 'reports', label: 'Reports', icon: 'download' },
    { key: 'admin', label: 'Admin Panel', icon: 'admin_panel_settings', adminOnly: true },
  ];

  readonly loginMode = signal<'user' | 'admin'>('user');
  readonly authMode = signal<AuthFormMode>('signin');
  readonly showPassword = signal<boolean>(false);
  readonly activeView = signal<ViewKey>('analyze');

  readonly signinForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  readonly signupForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(6)],
    }),
  });

  readonly resetForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
  });

  readonly visibleNavItems = computed(() =>
    this.navItems.filter((item) => !item.adminOnly || this.store.showingAdminAccess())
  );

  readonly activeTitle = computed(() => {
    const match = this.navItems.find((item) => item.key === this.activeView());
    return match?.label ?? 'Contract Risk Analyzer';
  });

  switchAuthMode(mode: AuthFormMode): void {
    this.store.clearAuthMessages();
    this.showPassword.set(false);
    if (mode === 'reset') {
      const typedEmail = this.signinForm.controls.email.value.trim();
      if (typedEmail && !this.resetForm.controls.email.value.trim()) {
        this.resetForm.controls.email.setValue(typedEmail);
      }
    }
    this.authMode.set(mode);
  }

  async submitSignin(): Promise<void> {
    if (this.signinForm.invalid) {
      this.store.authError.set('Please enter a valid email address and password.');
      return;
    }
    try {
      await this.store.signInWithEmail(
        this.signinForm.controls.email.value,
        this.signinForm.controls.password.value,
        this.loginMode()
      );
      this.navigateAfterAuth();
    } catch {
      // authError signal already captures the error message
    }
  }

  async submitSignup(): Promise<void> {
    if (this.signupForm.invalid) {
      this.store.authError.set(
        'Please enter your name, a valid email address, and a password with at least 6 characters.'
      );
      return;
    }
    try {
      await this.store.registerWithEmail(
        this.signupForm.controls.name.value,
        this.signupForm.controls.email.value,
        this.signupForm.controls.password.value,
        this.loginMode()
      );
      this.navigateAfterAuth();
    } catch {
      // authError signal already captures the error message
    }
  }

  async submitReset(): Promise<void> {
    if (this.resetForm.invalid) {
      this.store.authError.set('Please enter a valid email address.');
      return;
    }
    try {
      await this.store.sendPasswordReset(this.resetForm.controls.email.value);
    } catch {
      // authError signal already captures the error message
    }
  }

  async signInWithGoogle(): Promise<void> {
    try {
      await this.store.signInWithGoogle(this.loginMode());
      this.navigateAfterAuth();
    } catch {
      // authError signal already captures the error message
    }
  }

  private navigateAfterAuth(): void {
    if (this.loginMode() === 'admin' && this.store.isAdmin()) {
      this.activeView.set('admin');
    } else {
      this.activeView.set('analyze');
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
    this.authMode.set('signin');
    this.activeView.set('analyze');
  }

  openContract(contract: ContractRecord): void {
    this.store.setActiveContract(contract);
    this.activeView.set('analyze');
  }
}

import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { Api } from './api';
import firebaseConfig from '../../../firebase-config.json';
import type {
  AnalyzeApiResponse,
  ContractRecord,
  SearchSource,
  UserProfile,
} from '../../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const ACTIVE_CONTRACT_STORAGE_KEY = 'contract_analyzer_active_id';

const safeIdRegex = /[^a-zA-Z0-9_\-]/g;

function clampString(value: unknown, maxLen: number): string {
  return String(value ?? '').slice(0, maxLen);
}

function clampStringArray(values: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(values)) return [];
  return values.slice(0, maxItems).map((item) => clampString(item, maxLen));
}

@Injectable({ providedIn: 'root' })
export class FirebaseStore {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly api = inject(Api);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private app: FirebaseApp | null = null;
  private auth: Auth | null = null;
  private db: Firestore | null = null;
  private googleProvider: GoogleAuthProvider | null = null;
  private pendingDisplayName: string | null = null;
  private profileSyncInFlight: Promise<void> | null = null;

  readonly user = signal<User | null>(null);
  readonly profile = signal<UserProfile | null>(null);
  readonly authReady = signal<boolean>(false);
  readonly signingIn = signal<boolean>(false);
  readonly authError = signal<string | null>(null);
  readonly authNotice = signal<string | null>(null);
  readonly verificationSending = signal<boolean>(false);
  readonly contracts = signal<ContractRecord[]>([]);
  readonly loadingContracts = signal<boolean>(false);
  readonly accessMode = signal<'user' | 'admin'>('user');

  // Persisted across tab switches so Analyze Contract never loses state
  readonly activeContract = signal<ContractRecord | null>(null);
  readonly selectedFile = signal<File | null>(null);
  readonly analyzing = signal<boolean>(false);
  readonly analysisStatus = signal<string>('');
  readonly analysisError = signal<boolean>(false);

  // Persisted across tab switches so Ask Document keeps draft, progress, and answers
  readonly searchContractId = signal<string>('');
  readonly searchQuery = signal<string>('');
  readonly searching = signal<boolean>(false);
  readonly searchError = signal<string>('');
  readonly searchAnswer = signal<string>('');
  readonly searchSources = signal<SearchSource[]>([]);

  // Persisted across tab switches so Reports keeps selection and export progress
  readonly reportContractId = signal<string>('');
  readonly reportFormat = signal<'PDF' | 'DOCX'>('PDF');
  readonly reportExporting = signal<boolean>(false);
  readonly reportStatus = signal<string>('');
  readonly reportError = signal<boolean>(false);

  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly needsEmailVerification = computed(() => {
    const u = this.user();
    return Boolean(u && !u.emailVerified);
  });
  readonly isAdmin = computed(() => {
    const u = this.user();
    const p = this.profile();
    if (!u || !u.emailVerified) return false;
    return p?.role === 'admin';
  });
  readonly showingAdminAccess = computed(
    () => this.isAdmin() && this.accessMode() === 'admin'
  );

  constructor() {
    if (this.isBrowser) {
      this.initialize();
    } else {
      this.authReady.set(true);
    }
  }

  private initialize(): void {
    try {
      this.app = getApps().length ? getApp() : initializeApp(firebaseConfig);
      const dbId = (firebaseConfig.firestoreDatabaseId ?? '').trim();
      this.db =
        dbId && dbId !== '(default)'
          ? getFirestore(this.app, dbId)
          : getFirestore(this.app);
      this.auth = getAuth(this.app);
      this.googleProvider = new GoogleAuthProvider();
      this.googleProvider.setCustomParameters({ prompt: 'select_account' });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to initialize Firebase.';
      console.error('Firebase initialization failed:', err);
      this.authError.set(message);
      this.authReady.set(true);
      return;
    }

    void this.testConnection();

    // Ensure the sign-in page still appears if Firebase Auth is slow or blocked
    const readyTimer = setTimeout(() => {
      if (!this.authReady()) {
        this.authReady.set(true);
      }
    }, 3000);

    const unsubscribe = onAuthStateChanged(
      this.auth,
      async (firebaseUser) => {
        clearTimeout(readyTimer);
        this.user.set(firebaseUser);
        this.signingIn.set(false);
        this.authReady.set(true);

        if (firebaseUser) {
          this.authError.set(null);
          try {
            await this.ensureUserProfile(firebaseUser, this.pendingDisplayName ?? undefined);
            this.pendingDisplayName = null;
            if (firebaseUser.emailVerified) {
              await this.loadContracts();
            }
            if (this.accessMode() === 'admin' && !this.isAdmin()) {
              this.accessMode.set('user');
              this.authError.set(
                'This account does not have Admin Access. Signed in with User Access instead.'
              );
            }
          } catch (err) {
            console.error('Failed to sync signed-in user data:', err);
          }
        } else {
          this.pendingDisplayName = null;
          this.profile.set(null);
          this.contracts.set([]);
          this.clearAnalysisState();
        }
      },
      (err) => {
        clearTimeout(readyTimer);
        console.error('Firebase Auth listener error:', err);
        this.authError.set(err.message || 'Authentication error occurred.');
        this.authReady.set(true);
      }
    );

    this.destroyRef.onDestroy(() => {
      clearTimeout(readyTimer);
      unsubscribe();
    });
  }

  private async testConnection(): Promise<void> {
    if (!this.db) return;
    try {
      await getDocFromServer(doc(this.db, 'test', 'connection'));
    } catch (error) {
      if (error instanceof Error && error.message.includes('the client is offline')) {
        console.error('Please check your Firebase configuration.');
      }
    }
  }

  private handleFirestoreError(
    error: unknown,
    operationType: OperationType,
    path: string | null
  ): never {
    const current = this.auth?.currentUser;
    const errInfo: FirestoreErrorInfo = {
      error: error instanceof Error ? error.message : String(error),
      authInfo: {
        userId: current?.uid,
        email: current?.email,
        emailVerified: current?.emailVerified,
        isAnonymous: current?.isAnonymous,
        tenantId: current?.tenantId,
        providerInfo:
          current?.providerData?.map((provider) => ({
            providerId: provider.providerId,
            email: provider.email,
          })) || [],
      },
      operationType,
      path,
    };
    console.error('Firestore Error: ', JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
  }

  private mapAuthError(err: unknown, fallback: string): string {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    switch (code) {
      case 'auth/popup-closed-by-user':
        return 'Sign-in popup was closed before completing login. Please try again, allow popups, or open this app in a new browser tab.';
      case 'auth/popup-blocked':
        return 'Your browser blocked the sign-in popup. Please allow popups for this site or open the app in a new browser tab and try again.';
      case 'auth/cancelled-popup-request':
        return 'Another sign-in popup was already open. Please wait a moment and click Sign in once.';
      case 'auth/unauthorized-domain':
        return 'This domain is not authorized in Firebase Authentication. Add this app domain under Authentication > Settings > Authorized domains in the Firebase console.';
      case 'auth/configuration-not-found':
        return 'Firebase Authentication is not enabled yet for this project. Open Firebase Console > Authentication > Get Started, enable your sign-in providers, and add this domain under Authorized domains.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication > Sign-in method > Email/Password.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid email or password. Double-check your details or use Forgot password to reset it.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/email-already-in-use':
        return 'An account already exists with this email. Try signing in or reset your password.';
      case 'auth/weak-password':
        return 'Password is too weak. Please choose at least 6 characters.';
      case 'auth/too-many-requests':
        return 'Too many attempts. Please wait a few minutes and try again.';
      case 'auth/network-request-failed':
        return 'Network error. Please check your internet connection and try again.';
      default:
        return err instanceof Error ? err.message : fallback;
    }
  }

  clearAuthMessages(): void {
    this.authError.set(null);
    this.authNotice.set(null);
  }

  async signInWithGoogle(mode: 'user' | 'admin' = 'user'): Promise<void> {
    if (!this.auth || !this.googleProvider) {
      this.authError.set('Firebase Authentication is not initialized. Please refresh the page.');
      return;
    }
    if (this.signingIn()) {
      return;
    }
    this.clearAuthMessages();
    this.accessMode.set(mode);
    this.signingIn.set(true);
    try {
      await signInWithPopup(this.auth, this.googleProvider);
    } catch (err) {
      this.authError.set(this.mapAuthError(err, 'Unable to sign in with Google.'));
      throw err;
    } finally {
      this.signingIn.set(false);
    }
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(message)), ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async signInWithEmail(
    email: string,
    password: string,
    mode: 'user' | 'admin' = 'user'
  ): Promise<void> {
    if (!this.auth) {
      this.authError.set('Firebase Authentication is not initialized. Please refresh the page.');
      return;
    }
    if (this.signingIn()) return;
    this.clearAuthMessages();
    this.accessMode.set(mode);
    this.signingIn.set(true);
    try {
      await this.withTimeout(
        signInWithEmailAndPassword(this.auth, email.trim(), password),
        15000,
        'Sign-in timed out. Please check your internet connection and try again.'
      );
    } catch (err) {
      this.authError.set(this.mapAuthError(err, 'Unable to sign in with email and password.'));
      throw err;
    } finally {
      this.signingIn.set(false);
    }
  }

  async registerWithEmail(
    displayName: string,
    email: string,
    password: string,
    mode: 'user' | 'admin' = 'user'
  ): Promise<void> {
    if (!this.auth) {
      this.authError.set('Firebase Authentication is not initialized. Please refresh the page.');
      return;
    }
    if (this.signingIn()) return;
    this.clearAuthMessages();
    this.accessMode.set(mode);
    const cleanName = displayName.trim();
    this.pendingDisplayName = cleanName || null;
    this.signingIn.set(true);
    try {
      const cred = await this.withTimeout(
        createUserWithEmailAndPassword(this.auth, email.trim(), password),
        15000,
        'Account creation timed out. Please check your internet connection and verify Email/Password is enabled in Firebase Authentication.'
      );
      if (cleanName) {
        void updateProfile(cred.user, { displayName: cleanName }).catch(() => {
          // Non-fatal; pendingDisplayName already sets local profile state
        });
      }
      if (!cred.user.emailVerified) {
        void sendEmailVerification(cred.user)
          .then(() => {
            this.authNotice.set(
              `Account created! A verification link was sent to ${cred.user.email}. Verify your email to save contracts to Firestore.`
            );
          })
          .catch(() => {
            // Non-fatal; user can resend verification from the workspace banner
          });
      }
    } catch (err) {
      this.pendingDisplayName = null;
      this.authError.set(this.mapAuthError(err, 'Unable to create your account.'));
      throw err;
    } finally {
      this.signingIn.set(false);
    }
  }

  async sendPasswordReset(email: string): Promise<void> {
    if (!this.auth) {
      this.authError.set('Firebase Authentication is not initialized. Please refresh the page.');
      return;
    }
    if (this.signingIn()) return;
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      this.authError.set('Please enter your email address first.');
      return;
    }
    this.clearAuthMessages();
    this.signingIn.set(true);
    try {
      await this.withTimeout(
        sendPasswordResetEmail(this.auth, cleanEmail),
        15000,
        'Password reset request timed out. Please check your internet connection and try again.'
      );
      this.authNotice.set(
        `If an account exists for ${cleanEmail}, a password reset link has been sent. Please check your inbox and spam folder.`
      );
    } catch (err) {
      this.authError.set(this.mapAuthError(err, 'Unable to send password reset email.'));
      throw err;
    } finally {
      this.signingIn.set(false);
    }
  }

  async resendVerificationEmail(): Promise<void> {
    const current = this.auth?.currentUser;
    if (!current || current.emailVerified || this.verificationSending()) return;
    this.clearAuthMessages();
    this.verificationSending.set(true);
    try {
      await this.withTimeout(
        sendEmailVerification(current),
        15000,
        'Could not send verification email right now. Please try again.'
      );
      this.authNotice.set(
        `Verification link sent to ${current.email}. Please check your inbox and spam folder.`
      );
    } catch (err) {
      this.authError.set(this.mapAuthError(err, 'Unable to send verification email.'));
    } finally {
      this.verificationSending.set(false);
    }
  }

  async refreshVerificationStatus(): Promise<void> {
    const current = this.auth?.currentUser;
    if (!current) return;
    this.clearAuthMessages();
    try {
      await current.reload();
      await current.getIdToken(true);
      this.user.set(current);
      if (current.emailVerified) {
        await this.ensureUserProfile(current);
        await this.loadContracts();
        this.authNotice.set('Email verified! Cloud saving is now enabled.');
      } else {
        this.authError.set('Your email is not verified yet. Please click the link in your inbox and try again.');
      }
    } catch (err) {
      this.authError.set(this.mapAuthError(err, 'Unable to refresh verification status.'));
    }
  }

  async signOutUser(): Promise<void> {
    if (!this.auth) return;
    this.pendingDisplayName = null;
    this.accessMode.set('user');
    this.clearAuthMessages();
    this.clearAnalysisState();
    await signOut(this.auth);
  }

  setActiveContract(contract: ContractRecord | null): void {
    this.activeContract.set(contract);
    if (!this.isBrowser) return;
    try {
      if (contract) {
        localStorage.setItem(ACTIVE_CONTRACT_STORAGE_KEY, contract.id);
      } else {
        localStorage.removeItem(ACTIVE_CONTRACT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota/privacy errors
    }
  }

  private clearAnalysisState(): void {
    this.selectedFile.set(null);
    this.analyzing.set(false);
    this.analysisStatus.set('');
    this.analysisError.set(false);
    this.setActiveContract(null);

    this.searchContractId.set('');
    this.searchQuery.set('');
    this.searching.set(false);
    this.searchError.set('');
    this.searchAnswer.set('');
    this.searchSources.set([]);

    this.reportContractId.set('');
    this.reportFormat.set('PDF');
    this.reportExporting.set(false);
    this.reportStatus.set('');
    this.reportError.set(false);
  }

  private readSavedActiveContractId(): string | null {
    if (!this.isBrowser) return null;
    try {
      return localStorage.getItem(ACTIVE_CONTRACT_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private buildContractPayload(result: AnalyzeApiResponse, ownerId: string, uploadedBy: string): ContractRecord {
    const safeId = result.id.replace(safeIdRegex, '').slice(0, 64) || `doc_${Date.now()}`;
    const sanitizedRisks = (result.risks ?? []).slice(0, 30).map((r) => ({
      risk_type: clampString(r.risk_type, 80),
      title: clampString(r.title, 200),
      explanation: clampString(r.explanation, 1000),
      severity: (['Low', 'Medium', 'High'].includes(r.severity) ? r.severity : 'Low') as
        | 'Low'
        | 'Medium'
        | 'High',
      confidence_score: Math.max(0, Math.min(100, Math.round(Number(r.confidence_score) || 0))),
    }));

    return {
      id: safeId,
      ownerId,
      filename: clampString(result.filename || 'contract.txt', 200),
      uploadedBy: clampString(uploadedBy, 100),
      uploadDate: clampString(result.uploadDate, 40),
      contractType: clampString(result.analysis?.contract_type || 'Not specified', 120),
      partiesInvolved: clampStringArray(result.analysis?.parties_involved, 20, 120),
      effectiveDate: clampString(result.analysis?.effective_date || 'Not specified', 100),
      expiryDate: clampString(result.analysis?.expiry_date || 'Not specified', 100),
      paymentTerms: clampString(result.analysis?.payment_terms || 'Not specified', 1000),
      renewalClause: clampString(result.analysis?.renewal_clause || 'Not specified', 1000),
      confidentialityClause: clampString(
        result.analysis?.confidentiality_clause || 'Not specified',
        1000
      ),
      terminationClause: clampString(result.analysis?.termination_clause || 'Not specified', 1000),
      responsibilities: clampStringArray(result.analysis?.responsibilities, 30, 300),
      risks: sanitizedRisks,
      riskScore: Math.max(0, Math.min(100, Math.round((Number(result.riskScore) || 0) * 10) / 10)),
      executiveSummary: clampString(result.summary?.executive_summary || '', 2000),
      keyObligations: clampStringArray(result.summary?.key_obligations, 30, 300),
      importantDates: clampStringArray(result.summary?.important_dates, 30, 200),
      importantClauses: clampStringArray(result.summary?.important_clauses, 30, 300),
      recommendedActions: clampStringArray(result.summary?.recommended_actions, 30, 300),
      rawText: clampString(result.rawText || '', 15000),
      chunkCount: Math.max(0, Math.min(500, Math.round(Number(result.chunkCount) || 0))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }

  async analyzeSelectedFile(): Promise<void> {
    const file = this.selectedFile();
    if (!file || this.analyzing()) return;

    this.analyzing.set(true);
    this.analysisError.set(false);
    this.analysisStatus.set('Extracting text, analyzing clauses, detecting risks, and summarizing...');

    try {
      const apiResult = await this.api.analyzeFile(file);
      const currentUser = this.user();
      const previewRecord = this.buildContractPayload(
        apiResult,
        currentUser?.uid || 'local',
        currentUser?.displayName || currentUser?.email || 'User'
      );
      // Show result immediately even if Firestore persistence fails
      this.setActiveContract(previewRecord);

      try {
        const saved = await this.saveContract(apiResult);
        this.setActiveContract(saved);
        this.analysisStatus.set(`Saved ${saved.filename} to Firestore.`);
      } catch (saveErr) {
        this.analysisError.set(true);
        const msg = saveErr instanceof Error ? saveErr.message : 'Unable to save to Firestore.';
        this.analysisStatus.set(`Analysis complete, but could not save to Firestore: ${msg}`);
      }
    } catch (err) {
      this.analysisError.set(true);
      this.analysisStatus.set(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      this.analyzing.set(false);
    }
  }

  async runSemanticSearch(contractId: string, queryText: string): Promise<void> {
    if (this.searching()) return;

    const cleanId = contractId.trim();
    const cleanQuery = queryText.trim();
    this.searchContractId.set(cleanId);
    this.searchQuery.set(cleanQuery);

    if (!cleanId) {
      this.searchError.set('Please select a contract first.');
      return;
    }
    if (!cleanQuery) {
      this.searchError.set('Please enter a question.');
      return;
    }

    const docItem = this.contracts().find((c) => c.id === cleanId);
    if (!docItem) {
      this.searchError.set('Contract not found.');
      return;
    }

    this.searching.set(true);
    this.searchError.set('');
    this.searchAnswer.set('');
    this.searchSources.set([]);

    try {
      const res = await this.api.semanticSearch(docItem.id, docItem.rawText, cleanQuery);
      this.searchAnswer.set(res.answer);
      this.searchSources.set(res.sources);
    } catch (err) {
      this.searchError.set(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      this.searching.set(false);
    }
  }

  async exportSelectedReport(contractId: string, format: 'PDF' | 'DOCX'): Promise<void> {
    if (this.reportExporting()) return;

    this.reportContractId.set(contractId);
    this.reportFormat.set(format);

    const docItem = this.contracts().find((c) => c.id === contractId);
    if (!docItem) {
      this.reportError.set(true);
      this.reportStatus.set('Please select a contract first.');
      return;
    }

    this.reportExporting.set(true);
    this.reportError.set(false);
    this.reportStatus.set(`Generating ${format} report...`);

    try {
      const blob = await this.api.exportReport(docItem, format);
      const baseName = docItem.filename.replace(/\.[^.]+$/, '');
      const ext = format.toLowerCase();
      if (this.isBrowser) {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${baseName}_report.${ext}`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      }
      this.reportStatus.set(`${format} report downloaded.`);
    } catch (err) {
      this.reportError.set(true);
      this.reportStatus.set(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      this.reportExporting.set(false);
    }
  }

  private async ensureUserProfile(firebaseUser: User, preferredName?: string): Promise<void> {
    const fallbackName = clampString(
      preferredName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'User',
      100
    );
    const email = firebaseUser.email ? clampString(firebaseUser.email, 254) : '';
    const photoURL = firebaseUser.photoURL ? clampString(firebaseUser.photoURL, 500) : '';

    // Skip Firestore profile write until email is verified (matches security rules)
    if (!this.db || !firebaseUser.emailVerified) {
      this.profile.set({
        uid: firebaseUser.uid,
        displayName: fallbackName,
        email,
        photoURL,
        role: 'user',
      });
      return;
    }

    if (this.profileSyncInFlight) {
      return this.profileSyncInFlight;
    }

    const path = `users/${firebaseUser.uid}`;
    const ref = doc(this.db, 'users', firebaseUser.uid);
    let op = OperationType.GET;

    this.profileSyncInFlight = (async () => {
      try {
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          op = OperationType.CREATE;
          const newProfile = {
            uid: firebaseUser.uid,
            displayName: fallbackName,
            email,
            photoURL,
            role: 'user' as const,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(ref, newProfile);
          this.profile.set({
            uid: firebaseUser.uid,
            displayName: fallbackName,
            email,
            photoURL,
            role: 'user',
          });
        } else {
          op = OperationType.UPDATE;
          const existing = snap.data() as UserProfile;
          await updateDoc(ref, {
            displayName: fallbackName,
            email,
            photoURL,
            updatedAt: serverTimestamp(),
          });
          this.profile.set({
            ...existing,
            displayName: fallbackName,
            email,
            photoURL,
          });
        }
      } catch (error) {
        this.handleFirestoreError(error, op, path);
      } finally {
        this.profileSyncInFlight = null;
      }
    })();

    return this.profileSyncInFlight;
  }

  async loadContracts(): Promise<void> {
    const uid = this.user()?.uid;
    if (!this.db || !uid) return;
    this.loadingContracts.set(true);
    const path = 'contracts';
    try {
      const q = query(
        collection(this.db, path),
        where('ownerId', '==', uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const items = snap.docs.map((d) => d.data() as ContractRecord);
      items.sort((a, b) => (b.uploadDate || '').localeCompare(a.uploadDate || ''));
      this.contracts.set(items);
      const currentActive = this.activeContract();
      if (!currentActive && items.length > 0) {
        const savedId = this.readSavedActiveContractId();
        const match = savedId ? items.find((c) => c.id === savedId) : undefined;
        this.setActiveContract(match ?? items[0] ?? null);
      } else if (currentActive) {
        const refreshed = items.find((c) => c.id === currentActive.id);
        if (refreshed) {
          this.activeContract.set(refreshed);
        }
      }
    } catch (error) {
      this.handleFirestoreError(error, OperationType.LIST, path);
    } finally {
      this.loadingContracts.set(false);
    }
  }

  async saveContract(result: AnalyzeApiResponse): Promise<ContractRecord> {
    const currentUser = this.user();
    if (!this.db || !currentUser) {
      throw new Error('Please sign in to save analyzed contracts.');
    }

    const payload = this.buildContractPayload(
      result,
      currentUser.uid,
      currentUser.displayName || currentUser.email || 'User'
    );
    const safeId = payload.id;
    const path = `contracts/${safeId}`;

    try {
      await setDoc(doc(this.db, 'contracts', safeId), payload);
      this.contracts.update((prev) => [payload, ...prev.filter((c) => c.id !== safeId)]);
      return payload;
    } catch (error) {
      this.handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  async deleteContract(contractId: string): Promise<void> {
    if (!this.db) return;
    const path = `contracts/${contractId}`;
    try {
      await deleteDoc(doc(this.db, 'contracts', contractId));
      this.contracts.update((prev) => prev.filter((c) => c.id !== contractId));
      if (this.activeContract()?.id === contractId) {
        this.setActiveContract(null);
      }
      if (this.searchContractId() === contractId) {
        this.searchContractId.set('');
        this.searchAnswer.set('');
        this.searchSources.set([]);
      }
      if (this.reportContractId() === contractId) {
        this.reportContractId.set('');
      }
    } catch (error) {
      this.handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  async loadAdminStats(): Promise<{
    totalUsers: number;
    totalContracts: number;
    users: UserProfile[];
    contracts: ContractRecord[];
  }> {
    if (!this.db || !this.isAdmin()) {
      throw new Error('Access denied. Admin role required.');
    }
    let failedPath = 'admin_stats:users';
    try {
      const usersSnap = await getDocs(query(collection(this.db, 'users'), limit(100)));
      failedPath = 'admin_stats:contracts';
      const contractsSnap = await getDocs(query(collection(this.db, 'contracts'), limit(100)));
      const users = usersSnap.docs.map((d) => d.data() as UserProfile);
      const contracts = contractsSnap.docs.map((d) => d.data() as ContractRecord);
      contracts.sort((a, b) => (b.uploadDate || '').localeCompare(a.uploadDate || ''));
      return {
        totalUsers: users.length,
        totalContracts: contracts.length,
        users,
        contracts,
      };
    } catch (error) {
      this.handleFirestoreError(error, OperationType.LIST, failedPath);
    }
  }
}

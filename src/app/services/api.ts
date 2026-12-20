import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type {
  AnalyzeApiResponse,
  ContractRecord,
  SearchSource,
} from '../../types';

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  private extractError(err: unknown): string {
    if (err instanceof HttpErrorResponse) {
      const bodyError = err.error && typeof err.error === 'object' ? err.error.error : null;
      if (typeof bodyError === 'string' && bodyError.length > 0) {
        return bodyError;
      }
      return err.message || `Request failed (${err.status})`;
    }
    if (err instanceof Error) return err.message;
    return String(err);
  }

  async analyzeFile(file: File): Promise<AnalyzeApiResponse> {
    const formData = new FormData();
    formData.append('file', file);
    try {
      return await firstValueFrom(this.http.post<AnalyzeApiResponse>('/api/analyze', formData));
    } catch (err) {
      throw new Error(this.extractError(err));
    }
  }

  async semanticSearch(
    contractId: string,
    rawText: string,
    query: string
  ): Promise<{ answer: string; sources: SearchSource[] }> {
    try {
      return await firstValueFrom(
        this.http.post<{ answer: string; sources: SearchSource[] }>('/api/search', {
          contractId,
          rawText,
          query,
        })
      );
    } catch (err) {
      throw new Error(this.extractError(err));
    }
  }

  async exportReport(doc: ContractRecord, format: 'PDF' | 'DOCX'): Promise<Blob> {
    try {
      return await firstValueFrom(
        this.http.post(
          '/api/reports/export',
          { doc, format },
          { responseType: 'blob' }
        )
      );
    } catch (err) {
      throw new Error(this.extractError(err));
    }
  }
}

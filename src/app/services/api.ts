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
      if (err.status === 0) {
        return 'Connection to /api/analyze was interrupted or the server is unreachable. Please check your internet connection, keep this tab open while analyzing, and try again.';
      }
      if (err.status === 502 || err.status === 503 || err.status === 504) {
        return `Server is temporarily busy or restarting (${err.status}). Please wait a few seconds and try again.`;
      }
      return err.message || `Request failed (${err.status})`;
    }
    if (err instanceof Error) return err.message;
    return String(err);
  }

  private async readFileAsBlob(file: File): Promise<Blob> {
    // Reading bytes upfront avoids mobile browser failures with cloud/Drive file handles
    const bytes = await file.arrayBuffer();
    return new Blob([bytes], { type: file.type || 'application/octet-stream' });
  }

  async analyzeFile(file: File): Promise<AnalyzeApiResponse> {
    const maxAttempts = 2;
    let lastError: unknown;

    let blob: Blob;
    try {
      blob = await this.readFileAsBlob(file);
    } catch {
      throw new Error(
        'Could not read the selected file on this device. Please save it locally and try uploading again.'
      );
    }

    const safeName = file.name || 'contract.pdf';

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const formData = new FormData();
      formData.append('file', blob, safeName);
      try {
        return await firstValueFrom(this.http.post<AnalyzeApiResponse>('/api/analyze', formData));
      } catch (err) {
        lastError = err;
        const isNetworkDrop = err instanceof HttpErrorResponse && err.status === 0;
        if (!isNetworkDrop || attempt === maxAttempts) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    throw new Error(this.extractError(lastError));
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

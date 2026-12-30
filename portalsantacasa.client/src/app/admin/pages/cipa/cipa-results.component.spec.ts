import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { CipaService } from '../../../core/services/cipa.service';
import { CipaResults } from '../../../models/cipa.model';
import { CipaResultsComponent } from './cipa-results.component';

describe('CipaResultsComponent', () => {
  const getResults = vi.fn();
  const finalResult: CipaResults = {
    election: { id: 7, title: 'CIPA 2026', startsAtUtc: '2026-12-22T13:00:00Z', endsAtUtc: '2026-12-22T14:00:00Z',
      status: 'closed', candidateCount: 3, voteCount: 6 },
    serverTime: '2026-12-22T14:00:00Z',
    candidates: [3, 3, 0].map((voteCount, id) => ({ id, voteCount, name: 'Pessoa ' + id, position: 'Cargo', photoUrl: '' }))
  };

  beforeEach(() => {
    getResults.mockReset();
    TestBed.configureTestingModule({ imports: [CipaResultsComponent, RouterTestingModule], providers: [
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ electionId: '7' })) } },
      { provide: CipaService, useValue: { getResults } }
    ] });
  });
  afterEach(() => vi.useRealTimers());

  it('shows tied positions and final counts, including candidates with no votes', () => {
    getResults.mockReturnValue(of(finalResult));
    const fixture = TestBed.createComponent(CipaResultsComponent);
    fixture.detectChanges();
    expect(getResults).toHaveBeenCalledWith(7);
    expect(fixture.nativeElement.textContent).toContain('Resultado final');
    expect(fixture.nativeElement.textContent).toContain('Empate na primeira posição');
    expect(fixture.componentInstance.ranking.map(row => row.rank)).toEqual([1, 1, 3]);
    expect(fixture.componentInstance.ranking.map(row => row.percentage)).toEqual([50, 50, 0]);
    expect(fixture.nativeElement.querySelectorAll('.top-result')).toHaveLength(2);
    expect(fixture.nativeElement.querySelectorAll('.count')[2].textContent).toContain('0 votos');
  });

  it('refreshes at the closing time and stops polling after final results', () => {
    vi.useFakeTimers();
    getResults.mockReturnValueOnce(of({
      ...finalResult, serverTime: '2026-12-22T13:59:59Z', election: { ...finalResult.election, status: 'open', voteCount: 0 },
      candidates: finalResult.candidates.map(c => ({ ...c, voteCount: 0 }))
    })).mockReturnValue(of(finalResult));
    const fixture = TestBed.createComponent(CipaResultsComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Apuração parcial');
    expect(fixture.nativeElement.textContent).toContain('Nenhum voto registrado');
    expect(fixture.componentInstance.ranking.every(row => row.rank === null && row.percentage === 0)).toBe(true);
    vi.advanceTimersByTime(1000);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Resultado final');
    vi.advanceTimersByTime(60000);
    expect(getResults).toHaveBeenCalledTimes(2);
  });

  it('allows recovery after a failed request', () => {
    getResults.mockReturnValueOnce(throwError(() => ({ status: 503 }))).mockReturnValue(of(finalResult));
    const fixture = TestBed.createComponent(CipaResultsComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Resultado final');
  });
});

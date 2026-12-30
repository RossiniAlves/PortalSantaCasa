import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, expand, finalize, of, startWith, Subject, switchMap, timer } from 'rxjs';
import { CipaService, cipaErrorMessage } from '../../../core/services/cipa.service';
import { CipaAdminCandidate, CipaResults, formatCipaDate } from '../../../models/cipa.model';

interface RankedCandidate extends CipaAdminCandidate {
  rank: number | null;
  percentage: number;
}

@Component({
  selector: 'app-cipa-results',
  imports: [RouterLink],
  templateUrl: './cipa-results.component.html',
  styleUrl: './cipa-results.component.css'
})
export class CipaResultsComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly refresh = new Subject<void>();
  readonly formatDate = formatCipaDate;
  readonly percentageFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  readonly brokenPhotos = new Set<number>();
  results: CipaResults | null = null;
  ranking: RankedCandidate[] = [];
  loading = true;
  errorMessage = '';

  constructor(private route: ActivatedRoute, readonly service: CipaService) {}

  ngOnInit(): void {
    this.route.paramMap.pipe(
      switchMap(params => {
        const id = Number(params.get('electionId'));
        this.results = null;
        this.ranking = [];
        this.brokenPhotos.clear();
        if (!Number.isInteger(id) || id <= 0) {
          this.errorMessage = 'Votação inválida.';
          this.loading = false;
          return EMPTY;
        }
        return this.refresh.pipe(startWith(undefined), switchMap(() =>
          this.fetch(id).pipe(expand(result => {
            if (result?.election.status !== 'open') return EMPTY;
            const remaining = Date.parse(result.election.endsAtUtc) - Date.parse(result.serverTime);
            return timer(Math.max(250, Math.min(15000, remaining))).pipe(switchMap(() => this.fetch(id)));
          }))
        ));
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(result => {
      if (!result) return;
      this.results = result;
      let rank = 0;
      this.ranking = result.candidates.map((candidate, index) => {
        if (index === 0 || candidate.voteCount !== result.candidates[index - 1].voteCount) rank = index + 1;
        return {
          ...candidate, rank: result.election.voteCount ? rank : null,
          percentage: result.election.voteCount ? 100 * candidate.voteCount / result.election.voteCount : 0
        };
      });
    });
  }

  private fetch(id: number) {
    this.loading = true;
    this.errorMessage = '';
    return this.service.getResults(id).pipe(
      catchError((error: HttpErrorResponse) => {
        this.errorMessage = cipaErrorMessage(error, 'Não foi possível atualizar a apuração. Tente novamente.');
        this.results = null;
        this.ranking = [];
        return of(null);
      }),
      finalize(() => this.loading = false)
    );
  }
}

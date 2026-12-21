export type FreshnessState = 'aggiornato' | 'in_attesa' | 'non_aggiornato';

export interface FreshnessConfig {
  expectedIntervalDays: number;
  graceDays: number;
  label: string; // solo per log/debug, non per la UI
}

export const FRESHNESS_CONFIG: Record<string, FreshnessConfig> = {
  // Carburanti: pubblicazione settimanale su giorno fisso. Grace di 3
  // giorni copre un possibile ritardo occasionale della fonte.
  eu_weekly_oil_bulletin: { expectedIntervalDays: 7, graceDays: 3, label: 'Bollettino UE (settimanale)' },
  eia_us: { expectedIntervalDays: 7, graceDays: 3, label: 'EIA USA (settimanale)' },

  // MIMIT (Fase 4): il CSV si aggiorna ogni giorno (dato comunicato il
  // giorno prima). Grace di 2 giorni, più stretto delle fonti settimanali
  // sopra perché una cadenza giornaliera che salta un giorno è già un
  // segnale, non un weekend di mercati chiusi.
  mimit: { expectedIntervalDays: 1, graceDays: 2, label: 'MIMIT (giornaliero)' },

  // BFS Svizzera (blocco D): media MENSILE, datata al primo del mese e
  // pubblicata nei primi giorni del mese dopo. Il dato di agosto (1/8) esce
  // il 3/9 e resta il più recente fino ai primi di ottobre, cioè fino a ~63
  // giorni dopo la sua data: per questo 62 giorni sono ancora "aggiornato".
  // Grace di 10 giorni per una pubblicazione che slitta.
  bfs_lik: { expectedIntervalDays: 62, graceDays: 10, label: 'BFS Svizzera (mensile)' },

  // IMF PortWatch (traffico marittimo, 24 set 2026): righe GIORNALIERE
  // pubblicate una volta a settimana, di norma il martedì, con i dati fino
  // alla domenica precedente (il 24/9 l'ultimo giorno era il 20/9). Subito
  // prima dell'uscita successiva il dato più recente ha quindi circa 9
  // giorni: sono ancora "aggiornato". 4 di tolleranza per un'uscita che
  // slitta, come per l'energia (8 + 4).
  imf_portwatch: {
    expectedIntervalDays: 9,
    graceDays: 4,
    label: 'IMF PortWatch (giornaliero, pubblicato ogni settimana)',
  },

  // ISTAT, indice NIC (inflazione, 24 set 2026): dato MENSILE datato al
  // primo del mese, pubblicato in via definitiva verso metà del mese dopo
  // (agosto 2026 uscito il 16/9). Il mese successivo esce un mese più
  // tardi: subito prima, il dato più recente ha circa 76 giorni (1/8 →
  // 16/10). 77 sono quindi ancora "aggiornato"; 10 di tolleranza per un
  // calendario che slitta (es. le uscite di agosto).
  istat_nic: { expectedIntervalDays: 77, graceDays: 10, label: 'ISTAT NIC (mensile)' },

  // Eurostat, prezzi di luce e gas per le famiglie (17 dic 2026): dato
  // SEMESTRALE datato al primo giorno del semestre (S1 → 1 gen, S2 → 1 lug)
  // e pubblicato con un ritardo LUNGO: 2026-S1 (1/1) è uscito il 19/10/2026,
  // cioè 291 giorni dopo la sua data. Il semestre successivo esce 6 mesi
  // dopo (~182 giorni): subito prima della sua uscita il dato più recente
  // ha quindi circa 291 + 182 = 473 giorni ed è ancora il funzionamento
  // normale, non un ritardo. 475 giorni = quel ciclo; 45 di tolleranza per
  // un'uscita che slitta (il cron quotidiano porta il dato appena esce).
  // Oltre i 520 giorni c'è davvero qualcosa che non va.
  eurostat_energy: { expectedIntervalDays: 475, graceDays: 45, label: 'Eurostat energia famiglie (semestrale)' },

};

export type FreshnessState = 'aggiornato' | 'in_attesa' | 'non_aggiornato';

export interface FreshnessConfig {
  expectedIntervalDays: number;
  graceDays: number;
  label: string; // solo per log/debug, non per la UI
}

export const FRESHNESS_CONFIG: Record<string, FreshnessConfig> = {
  // Energia: il dato è GIORNALIERO ma la fonte originale (EIA, prezzi
  // spot) lo PUBBLICA UNA VOLTA A SETTIMANA. Verificato il 15 set 2026
  // sulla pagina EIA: release del 10/9 con dati fino al 9/9 (WTI 97,26,
  // Brent 109,51 — gli stessi valori del sito), prossima release il 16/9.
  // Quindi un ultimo dato di 6-7 giorni prima è il funzionamento normale,
  // non un ritardo. Fino a questa data la configurazione era 1 + 3 giorni
  // e il sito segnava "non aggiornato" per quasi tutta la settimana.
  // 8 giorni = una settimana fra una release e l'altra + il giro del cron;
  // 4 di tolleranza per una release che slitta (festività USA).
  'alpha_vantage:WTI': { expectedIntervalDays: 8, graceDays: 4, label: 'WTI (giornaliero, pubblicato ogni settimana)' },
  'alpha_vantage:BRENT': { expectedIntervalDays: 8, graceDays: 4, label: 'Brent (giornaliero, pubblicato ogni settimana)' },
  'alpha_vantage:NATURAL_GAS': { expectedIntervalDays: 8, graceDays: 4, label: 'Gas naturale (giornaliero, pubblicato ogni settimana)' },

  // Metalli e agricole: interval=daily richiesto dal fetcher ma ignorato
  // dall'API (questi endpoint supportano solo Monthly/Quarterly/Annual,
  // confermato dalla documentazione Alpha Vantage).
  //
  // Il valore è una MEDIA MENSILE datata al primo del mese, e arriva con
  // un ritardo lungo. Verificato il 15 set 2026 interrogando Alpha Vantage
  // per tutte e sette: il dato più recente alla fonte è LUGLIO 2026
  // (datato 1/7, 76 giorni prima) — lo stesso che abbiamo in database.
  // Con la vecchia soglia (30 + 10 giorni) il sito segnava "non
  // aggiornato" una serie perfettamente allineata alla fonte.
  // 80 giorni coprono il ciclo normale (il mese successivo esce circa due
  // mesi e mezzo dopo la data del precedente); 15 di tolleranza per
  // un'uscita che slitta. Oltre i 95 giorni c'è davvero qualcosa che non va.
  'alpha_vantage:COPPER': { expectedIntervalDays: 80, graceDays: 15, label: 'Rame (mensile)' },
  'alpha_vantage:ALUMINUM': { expectedIntervalDays: 80, graceDays: 15, label: 'Alluminio (mensile)' },
  'alpha_vantage:WHEAT': { expectedIntervalDays: 80, graceDays: 15, label: 'Grano (mensile)' },
  'alpha_vantage:CORN': { expectedIntervalDays: 80, graceDays: 15, label: 'Mais (mensile)' },
  'alpha_vantage:COTTON': { expectedIntervalDays: 80, graceDays: 15, label: 'Cotone (mensile)' },
  'alpha_vantage:SUGAR': { expectedIntervalDays: 80, graceDays: 15, label: 'Zucchero (mensile)' },
  'alpha_vantage:COFFEE': { expectedIntervalDays: 80, graceDays: 15, label: 'Caffè (mensile)' },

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

  // GME, PUN elettricità (17 dic 2026): media GIORNALIERA datata al giorno
  // stesso; il PUN di D+1 esce nel pomeriggio di D, e il cron delle 18 UTC
  // salva già «domani». Con il cron che gira il dato più recente è quindi
  // di oggi o di domani (età ≤ 1 giorno dalla mezzanotte). 1 giorno + 2 di
  // tolleranza: un giorno di cron saltato è «in attesa», da 3 giorni in
  // poi è davvero «non aggiornato». Nessuna pausa nel fine settimana: il
  // mercato elettrico pubblica sette giorni su sette.
  gme_pun: { expectedIntervalDays: 1, graceDays: 2, label: 'GME PUN elettricità (giornaliero)' },

  // GME, indice IGI del gas al PSV (17 dic 2026): giornaliero, un valore
  // per OGNI giorno di calendario (sabato e domenica ripetono il prodotto
  // weekend, verificato su luglio 2023 e novembre 2026), pubblicato la sera
  // stessa (sessione 17:15–17:30). Il cron delle 17 UTC può girare prima
  // della pubblicazione del giorno: il dato più recente è allora quello di
  // ieri, e per un cron mancato è di due giorni fa. 2 giorni = quel caso
  // normale; 3 di tolleranza per festività o ritardi della fonte (lunedì
  // dopo un weekend lungo o un ponte).
  gme_igi: { expectedIntervalDays: 2, graceDays: 3, label: 'GME IGI gas (giornaliero)' },
};

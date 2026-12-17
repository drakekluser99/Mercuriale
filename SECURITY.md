# Sicurezza

Questo file sostituisce il modello predefinito di GitHub, che elencava versioni
inesistenti (5.x, 4.x) e non indicava come contattare nessuno.

## Cosa è esposto

Mercuriale pubblica dati in sola lettura e non ha login: non raccoglie dati
personali, non accetta upload e non ha sessioni. Le superfici raggiungibili da
internet sono:

- le route `/api/cron/*`, protette da un segreto condiviso (`CRON_SECRET`) con
  confronto a tempo costante; senza segreto la richiesta viene rifiutata;
- le API pubbliche di lettura (`/api/data`, `/api/history`), senza dati personali.

## Versioni supportate

Non ci sono release numerate: il sito viene distribuito a ogni merge su `main`,
quindi in produzione c'è sempre l'ultimo commit. Il numero `version` in
`package.json` non identifica una release pubblica.

## Segnalare un problema

Scrivi a **drakekluser99@gmail.com** con oggetto "Sicurezza Mercuriale",
indicando se puoi i passi per riprodurre il problema.

- Rispondo appena possibile, di norma entro pochi giorni.
- Se il problema riguarda dati o disponibilità, chiudo l'esposizione prima di
  rispondere nel dettaglio.
- Se la segnalazione è valida pubblico la correzione e, se vuoi, ti cito come
  segnalatore.

Non c'è un programma di bug bounty e non ci sono premi in denaro.

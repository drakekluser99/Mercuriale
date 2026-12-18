# Fonti di Mercuriale: su quale base si pubblicano

Regola permanente: **su Mercuriale non entra nessun dato nuovo se manca l'approvazione esplicita di Yuri
o se la fonte non è libera.** «Libera» significa licenza aperta, open data con attribuzione, oppure
consenso scritto che consenta il riuso pubblico. Poter leggere una fonte non significa poterla
ripubblicare: prima di aggiungere una fonte si legge licenza e disclaimer, si scrive in questa pagina
(e nella PR) su quale base si pubblica, e si aspetta l'ok di Yuri.

## Verificate

### Eurostat — pagina `/energia` (luce e gas per le famiglie) · dal 17/12/2026

- **Cosa si pubblica**: prezzi semestrali dell'elettricità (`nrg_pc_204`) e del gas (`nrg_pc_202`) per i
  consumatori domestici, fascia «consumo medio», in €/kWh, con e senza imposte; la «media UE27» è un
  aggregato di Eurostat, non un calcolo nostro.
- **Base**: *Copyright notice and free re-use of data* di Eurostat
  (https://ec.europa.eu/eurostat/web/main/help/copyright-notice, letta il 18/12/2026). Il riuso dei dati
  statistici «for commercial or non-commercial purposes is authorised provided the source is
  acknowledged»; i contenuti editoriali sono CC BY 4.0. La stessa pagina chiede di dichiarare eventuali
  modifiche e di includere una nota di non responsabilità di Eurostat.
- **Come si adempie**: la nota di fonte in pagina cita Eurostat, i due dataset e la fascia; dice che la
  media UE27 è di Eurostat e non nostra; dichiara che il riuso è autorizzato con citazione della fonte e
  che Eurostat non è responsabile dell'uso che ne facciamo.
- **Nota**: Eurostat esclude dal permesso i materiali di terzi, i loghi e i marchi. Non usiamo né loghi
  né immagini di Eurostat.

## Da verificare prima di considerarle a posto

Queste fonti sono già pubblicate con la citazione della fonte, ma la licenza non è ancora stata letta e
documentata come sopra. Ognuna va verificata prima di aggiungere altri dati dalla stessa fonte, e l'esito
va scritto qui:

| Fonte | Dove | Cosa manca |
|---|---|---|
| Commissione Europea — Bollettino Petrolifero Settimanale | `/europa` | leggere la politica di riuso della Commissione e come va citata |
| EIA (agenzia americana dell'energia) | carburanti USA | licenza e condizioni d'uso pubblicate dall'EIA |
| MIMIT | prezzi carburanti in Italia | base di pubblicazione dei dati aperti del Ministero |
| ISTAT | indice NIC dell'inflazione | licenza dei dati aperti ISTAT e obbligo di citazione |
| Alpha Vantage | materie prime | termini del piano gratuito: cosa consente la ridistribuzione |
| IMF PortWatch | traffico marittimo | licenza dei dati e condizioni di riuso |
| BFS (Svizzera) | prezzi carburanti CH | licenza già citata in pagina come OPEN-BY: da confermare nel dettaglio |
| BCE | cambi di riferimento | condizioni d'uso dei tassi pubblicati dalla BCE |

## Rimosse

### GME — PUN (elettricità) e IGI (gas) · rimossa il 18/12/2026

Pubblicata dal 17/12/2026 e rimossa il giorno dopo: il GME ha chiesto per email di togliere i propri dati
dal sito, che erano pubblicati senza autorizzazione scritta mentre la richiesta di consenso era ancora
aperta. Dettagli e cronologia: `/opt/data/mercuriale-gme/` (copia del thread e delle pagine com'erano).

**Lezione**: la richiesta di consenso non è un consenso. Una fonte che richiede autorizzazione scritta
non si pubblica «intanto che aspetto la risposta».
